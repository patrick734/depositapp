// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title Deposits
 * @notice Security deposits held by a contract instead of by either side. A holder (someone renting out a room or a
 *         camera, taking a booking, or starting a trade) asks for a deposit: an amount of HYPE or a token, an end date,
 *         and the most they may ever claim from it (`maxClaimBps`). The payer locks it. Until the end date nobody can
 *         take it; the holder can only release it in full early.
 *
 *         After the end date the holder has `window` to settle: return it in full, or claim up to the cap with a
 *         reason, the rest going back to the payer. If the holder doesn't settle in time, anyone can return it in full
 *         to the payer. So the money goes back by default, and a holder can never take more than the cap.
 *
 *         A request can name its payer or let anyone pay it, and can set a date by which it must be paid. Payments
 *         that can't be delivered wait in the contract for their wallet and can only be withdrawn to it.
 *
 *         The fee (`feeBps` when the deposit was asked for, 0.5% at launch, at most 2%) is taken only from what a
 *         holder claims in HYPE, and goes to the fee vault. Refunds and token deposits carry no fee. The contract owner
 *         can change only the fee for deposits asked for afterwards.
 */
contract Deposits is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum State {
        Requested,
        Held,
        Done,
        Cancelled
    }

    struct Deposit {
        address holder; // asked for it; receives what's claimed
        address payer; // address(0) until paid if anyone may pay
        address token; // address(0) = HYPE
        uint128 amount;
        uint128 claimed; // what the holder took when it was settled
        uint40 createdAt;
        uint40 payBy; // 0 = until the end date
        uint40 endsAt; // the holder can settle from then
        uint40 paidAt;
        uint40 settledAt; // settled, returned or cancelled
        uint32 window; // how long after endsAt the holder has to settle
        uint16 maxClaimBps; // the most the holder may claim, in basis points of the amount
        uint16 feeBps; // fixed when it's asked for
        State state;
        string memo; // what it's for
        string reason; // why the holder claimed what they did
    }

    uint16 public constant BPS = 10_000;
    uint16 public constant MAX_FEE_BPS = 200;
    uint256 public constant MAX_TERM = 365 days;
    uint32 public constant MIN_WINDOW = 1 days;
    uint32 public constant MAX_WINDOW = 30 days;
    uint256 public constant MAX_TEXT = 140;
    address public constant HYPE = address(0);
    /// Gas given to a wallet receiving HYPE when a deposit is settled. Wallets that need more withdraw it instead.
    uint256 public constant PUSH_GAS = 50_000;

    address payable public immutable feeVault;
    uint16 public feeBps;

    Deposit[] private _deposits;
    mapping(address holder => uint256[]) private _heldBy;
    mapping(address payer => uint256[]) private _paidBy;

    mapping(address wallet => mapping(address token => uint256)) public owed;

    event Requested(
        uint256 indexed id,
        address indexed holder,
        address indexed payer,
        address token,
        uint256 amount,
        uint16 maxClaimBps,
        uint256 payBy,
        uint256 endsAt,
        uint32 window,
        uint16 feeBps,
        string memo
    );
    event DepositPaid(uint256 indexed id, address indexed payer);
    event Cancelled(uint256 indexed id);
    event Settled(
        uint256 indexed id, address indexed by, uint256 claimed, uint256 fee, uint256 returned, string reason
    );
    event Paid(address indexed wallet, address indexed token, uint256 amount, bool delivered);
    event Withdrawn(address indexed wallet, address indexed token, uint256 amount);
    event FeeSet(uint16 feeBps);

    error InvalidConfig();
    error BadDeposit();
    error BadTerms();
    error BadText();
    error BadAmount();
    error NotAllowed();
    error NotNow();
    error TooMuch();
    error NothingOwed();
    error TransferFailed();

    constructor(address owner_, address payable feeVault_, uint16 feeBps_) Ownable(owner_) {
        if (feeVault_ == address(0)) revert InvalidConfig();
        feeVault = feeVault_;
        _setFee(feeBps_);
    }

    // ------------------------------------------------------------------ asking

    /// @notice Asks for a deposit. `payer` address(0) lets anyone pay it. `payBy` 0 means it can be paid until
    ///         `endsAt`. The holder may later claim at most `maxClaimBps` of it (10,000 = all of it).
    function request(
        address payer,
        address token,
        uint128 amount,
        uint16 maxClaimBps,
        uint40 payBy,
        uint40 endsAt,
        uint32 window,
        string calldata memo
    ) external returns (uint256 id) {
        if (amount == 0) revert BadAmount();
        if (payer == msg.sender || (token != HYPE && token.code.length == 0)) revert BadTerms();
        if (maxClaimBps == 0 || maxClaimBps > BPS) revert BadTerms();
        if (endsAt <= block.timestamp || endsAt > block.timestamp + MAX_TERM) revert BadTerms();
        if (payBy != 0 && (payBy <= block.timestamp || payBy > endsAt)) revert BadTerms();
        if (window < MIN_WINDOW || window > MAX_WINDOW) revert BadTerms();
        uint256 n = bytes(memo).length;
        if (n == 0 || n > MAX_TEXT) revert BadText();

        id = _deposits.length;
        Deposit storage d = _deposits.push();
        d.holder = msg.sender;
        d.payer = payer;
        d.token = token;
        d.amount = amount;
        d.createdAt = uint40(block.timestamp);
        d.payBy = payBy;
        d.endsAt = endsAt;
        d.window = window;
        d.maxClaimBps = maxClaimBps;
        d.feeBps = feeBps;
        d.memo = memo;
        _heldBy[msg.sender].push(id);
        if (payer != address(0)) _paidBy[payer].push(id);
        _announce(id);
    }

    /// @notice Pays a requested deposit: send the HYPE with the call, or approve the token first. The exact amount.
    function pay(uint256 id) external payable nonReentrant {
        Deposit storage d = _get(id);
        if (d.state != State.Requested) revert NotNow();
        if (block.timestamp >= (d.payBy == 0 ? d.endsAt : d.payBy)) revert NotNow();
        if (msg.sender == d.holder) revert NotAllowed();
        if (d.payer == address(0)) {
            d.payer = msg.sender;
            _paidBy[msg.sender].push(id);
        } else if (msg.sender != d.payer) {
            revert NotAllowed();
        }
        d.state = State.Held;
        d.paidAt = uint40(block.timestamp);
        _take(d.token, d.amount);
        emit DepositPaid(id, msg.sender);
    }

    /// @notice The holder withdraws a request nobody has paid yet.
    function cancel(uint256 id) external {
        Deposit storage d = _get(id);
        if (msg.sender != d.holder) revert NotAllowed();
        if (d.state != State.Requested) revert NotNow();
        d.state = State.Cancelled;
        d.settledAt = uint40(block.timestamp);
        emit Cancelled(id);
    }

    // ---------------------------------------------------------------- settling

    /// @notice The holder returns the whole deposit to the payer, any time while it's held.
    function release(uint256 id) external nonReentrant {
        Deposit storage d = _get(id);
        if (msg.sender != d.holder) revert NotAllowed();
        if (d.state != State.Held) revert NotNow();
        _settle(id, d, 0, "");
    }

    /// @notice After the end date and before the window closes, the holder keeps `claim` (at most the cap; a reason is
    ///         required if it's above zero) and the rest goes back to the payer.
    function settle(uint256 id, uint128 claim, string calldata reason) external nonReentrant {
        Deposit storage d = _get(id);
        if (msg.sender != d.holder) revert NotAllowed();
        if (d.state != State.Held) revert NotNow();
        if (block.timestamp < d.endsAt || block.timestamp >= uint256(d.endsAt) + d.window) revert NotNow();
        if (claim > maxClaim(id)) revert TooMuch();
        uint256 n = bytes(reason).length;
        if (n > MAX_TEXT || (claim > 0 && n == 0)) revert BadText();
        _settle(id, d, claim, reason);
    }

    /// @notice Once the holder's window has closed without a settlement, anyone can return the whole deposit to the
    ///         payer.
    function refund(uint256 id) external nonReentrant {
        Deposit storage d = _get(id);
        if (d.state != State.Held) revert NotNow();
        if (block.timestamp < uint256(d.endsAt) + d.window) revert NotNow();
        _settle(id, d, 0, "");
    }

    /// @notice Withdraws what's waiting for `wallet` (payments its wallet didn't accept), to that wallet.
    function withdraw(address wallet, address[] calldata tokens) external nonReentrant {
        bool any;
        for (uint256 i; i < tokens.length; ++i) {
            uint256 amount = owed[wallet][tokens[i]];
            if (amount == 0) continue;
            owed[wallet][tokens[i]] = 0;
            if (!_tryTransfer(tokens[i], wallet, amount)) revert TransferFailed();
            emit Withdrawn(wallet, tokens[i], amount);
            any = true;
        }
        if (!any) revert NothingOwed();
    }

    // -------------------------------------------------------------------- reads

    function depositCount() external view returns (uint256) {
        return _deposits.length;
    }

    function getDeposit(uint256 id) public view returns (Deposit memory) {
        return _get(id);
    }

    function getDeposits(uint256[] calldata ids) external view returns (Deposit[] memory out) {
        out = new Deposit[](ids.length);
        for (uint256 i; i < ids.length; ++i) {
            out[i] = _get(ids[i]);
        }
    }

    /// @notice Deposits a wallet asked for.
    function heldBy(address holder) external view returns (uint256[] memory) {
        return _heldBy[holder];
    }

    /// @notice Deposits a wallet was asked to pay or paid.
    function paidBy(address payer) external view returns (uint256[] memory) {
        return _paidBy[payer];
    }

    /// @notice The most the holder may claim from a deposit.
    function maxClaim(uint256 id) public view returns (uint128) {
        Deposit storage d = _get(id);
        return uint128(uint256(d.amount) * d.maxClaimBps / BPS);
    }

    function owedMany(address wallet, address[] calldata tokens) external view returns (uint256[] memory out) {
        out = new uint256[](tokens.length);
        for (uint256 i; i < tokens.length; ++i) {
            out[i] = owed[wallet][tokens[i]];
        }
    }

    // -------------------------------------------------------------------- owner

    /// @notice Changes the fee for deposits asked for from now on. Existing ones keep theirs.
    function setFee(uint16 feeBps_) external onlyOwner {
        _setFee(feeBps_);
    }

    // ----------------------------------------------------------------- internal

    function _get(uint256 id) private view returns (Deposit storage) {
        if (id >= _deposits.length) revert BadDeposit();
        return _deposits[id];
    }

    function _announce(uint256 id) private {
        Deposit storage d = _deposits[id];
        emit Requested(
            id, d.holder, d.payer, d.token, d.amount, d.maxClaimBps, d.payBy, d.endsAt, d.window, d.feeBps, d.memo
        );
    }

    function _settle(uint256 id, Deposit storage d, uint128 claim, string memory reason) private {
        d.state = State.Done;
        d.claimed = claim;
        d.settledAt = uint40(block.timestamp);
        d.reason = reason;
        uint256 fee = d.token == HYPE ? uint256(claim) * d.feeBps / BPS : 0;
        uint256 back = uint256(d.amount) - claim;
        if (fee > 0) {
            (bool ok,) = feeVault.call{value: fee}("");
            if (!ok) revert TransferFailed();
        }
        _pay(d.holder, d.token, claim - fee);
        _pay(d.payer, d.token, back);
        emit Settled(id, msg.sender, claim, fee, back, reason);
    }

    function _take(address token, uint256 amount) private {
        if (token == HYPE) {
            if (msg.value != amount) revert BadAmount();
        } else {
            if (msg.value != 0) revert BadAmount();
            uint256 before = IERC20(token).balanceOf(address(this));
            IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
            // A token that takes a cut in transit would leave the deposit short of what both sides agreed.
            if (IERC20(token).balanceOf(address(this)) - before != amount) revert BadAmount();
        }
    }

    /// Tries to deliver; if the wallet won't take it, it waits in `owed` for them. HYPE is sent with limited gas and
    /// without copying what the wallet returns, so neither side's wallet can stop a settlement.
    function _pay(address to, address token, uint256 amount) private {
        if (amount == 0) return;
        bool ok;
        if (token == HYPE) {
            assembly ("memory-safe") {
                ok := call(PUSH_GAS, to, amount, 0, 0, 0, 0)
            }
        } else {
            ok = _tryTransfer(token, to, amount);
        }
        if (!ok) owed[to][token] += amount;
        emit Paid(to, token, amount, ok);
    }

    function _tryTransfer(address token, address to, uint256 amount) private returns (bool ok) {
        if (token == HYPE) {
            (ok,) = to.call{value: amount}("");
            return ok;
        }
        bytes memory ret;
        (ok, ret) = token.call(abi.encodeCall(IERC20.transfer, (to, amount)));
        return ok && (ret.length == 0 ? token.code.length != 0 : abi.decode(ret, (bool)));
    }

    function _setFee(uint16 feeBps_) private {
        if (feeBps_ > MAX_FEE_BPS) revert InvalidConfig();
        feeBps = feeBps_;
        emit FeeSet(feeBps_);
    }
}
