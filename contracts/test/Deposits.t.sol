// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {DepositsFeeVault} from "../src/DepositsFeeVault.sol";
import {Deposits} from "../src/Deposits.sol";

contract Coin is ERC20 {
    constructor() ERC20("Coin", "COIN") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// Keeps 1% of every transfer.
contract TaxCoin is ERC20 {
    constructor() ERC20("Tax", "TAX") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 tax = value / 100;
            super._update(from, address(0xdead), tax);
            value -= tax;
        }
        super._update(from, to, value);
    }
}

/// A wallet that is a contract: it can refuse HYPE, or burn all the gas it's given.
contract Wallet {
    Deposits ds;
    uint256 public mode; // 0 accept, 1 refuse, 2 burn gas

    constructor(Deposits ds_) {
        ds = ds_;
    }

    function setMode(uint256 m) external {
        mode = m;
    }

    function request(uint128 amount, uint40 endsAt) external returns (uint256) {
        return ds.request(address(0), address(0), amount, 10_000, 0, endsAt, 1 days, "gear");
    }

    function pay(uint256 id) external payable {
        ds.pay{value: msg.value}(id);
    }

    function settle(uint256 id, uint128 claim) external {
        ds.settle(id, claim, "damage");
    }

    receive() external payable {
        if (mode == 1) revert("no");
        if (mode == 2) {
            while (true) {}
        }
    }
}

contract DepositsTest is Test {
    DepositsFeeVault vault;
    Deposits ds;
    Coin coin;

    address owner = makeAddr("owner");
    address host = makeAddr("host");
    address guest = makeAddr("guest");
    address stranger = makeAddr("stranger");

    uint32 constant DAY = 1 days;

    function setUp() public {
        vault = new DepositsFeeVault(owner, owner);
        ds = new Deposits(owner, payable(address(vault)), 50);
        coin = new Coin();
        vm.deal(guest, 100 ether);
        vm.deal(stranger, 100 ether);
    }

    function _ask(address payer, uint128 amount, uint16 cap) internal returns (uint256 id) {
        vm.prank(host);
        id = ds.request(payer, address(0), amount, cap, 0, uint40(block.timestamp + 7 days), 3 * DAY, "Room, 7 nights");
    }

    function test_heldUntilTheEndThenReleased() public {
        uint256 id = _ask(guest, 10 ether, 3000);
        assertEq(ds.paidBy(guest)[0], id);
        assertEq(ds.heldBy(host)[0], id);
        vm.prank(guest);
        ds.pay{value: 10 ether}(id);
        assertEq(address(ds).balance, 10 ether);
        assertEq(uint256(ds.getDeposit(id).state), uint256(Deposits.State.Held));

        // Nobody can settle or refund before the end; the payer can't take it back.
        vm.prank(host);
        vm.expectRevert(Deposits.NotNow.selector);
        ds.settle(id, 1 ether, "early");
        vm.expectRevert(Deposits.NotNow.selector);
        ds.refund(id);
        vm.prank(guest);
        vm.expectRevert(Deposits.NotAllowed.selector);
        ds.release(id);

        // The holder can release it in full any time.
        vm.prank(host);
        ds.release(id);
        assertEq(guest.balance, 100 ether);
        assertEq(address(ds).balance, 0);
        assertEq(uint256(ds.getDeposit(id).state), uint256(Deposits.State.Done));
        vm.prank(host);
        vm.expectRevert(Deposits.NotNow.selector);
        ds.release(id);
    }

    function test_claimUpToTheCapWithAReason() public {
        uint256 id = _ask(guest, 10 ether, 3000);
        assertEq(ds.maxClaim(id), 3 ether);
        vm.prank(guest);
        ds.pay{value: 10 ether}(id);
        vm.warp(block.timestamp + 7 days);
        vm.startPrank(host);
        vm.expectRevert(Deposits.TooMuch.selector);
        ds.settle(id, 3 ether + 1, "too much");
        vm.expectRevert(Deposits.BadText.selector);
        ds.settle(id, 1 ether, "");
        vm.expectRevert(Deposits.BadText.selector);
        ds.settle(id, 1 ether, string(new bytes(141)));
        ds.settle(id, 3 ether, "Broken lamp and cleaning");
        vm.stopPrank();
        assertEq(host.balance, 2.985 ether);
        assertEq(address(vault).balance, 0.015 ether);
        assertEq(guest.balance, 97 ether);
        assertEq(address(ds).balance, 0);
        Deposits.Deposit memory d = ds.getDeposit(id);
        assertEq(d.claimed, 3 ether);
        assertEq(d.reason, "Broken lamp and cleaning");
    }

    function test_settlingNothingNeedsNoReason() public {
        uint256 id = _ask(guest, 10 ether, 3000);
        vm.prank(guest);
        ds.pay{value: 10 ether}(id);
        vm.warp(block.timestamp + 7 days);
        vm.prank(host);
        ds.settle(id, 0, "");
        assertEq(guest.balance, 100 ether);
        assertEq(address(vault).balance, 0);
    }

    function test_afterTheWindowAnyoneReturnsIt() public {
        uint256 id = _ask(guest, 10 ether, 10_000);
        vm.prank(guest);
        ds.pay{value: 10 ether}(id);
        vm.warp(block.timestamp + 10 days - 1);
        vm.prank(stranger);
        vm.expectRevert(Deposits.NotNow.selector);
        ds.refund(id);
        vm.warp(block.timestamp + 1);
        vm.prank(host);
        vm.expectRevert(Deposits.NotNow.selector);
        ds.settle(id, 1 ether, "late");
        vm.prank(stranger);
        ds.refund(id);
        assertEq(guest.balance, 100 ether);
        assertEq(host.balance, 0);
    }

    function test_openRequestsCanBePaidByAnyone() public {
        uint256 id = _ask(address(0), 5 ether, 5000);
        assertEq(ds.getDeposit(id).payer, address(0));
        vm.deal(host, 10 ether);
        vm.prank(host);
        vm.expectRevert(Deposits.NotAllowed.selector);
        ds.pay{value: 5 ether}(id);
        vm.prank(stranger);
        ds.pay{value: 5 ether}(id);
        assertEq(ds.getDeposit(id).payer, stranger);
        assertEq(ds.paidBy(stranger)[0], id);
        vm.prank(guest);
        vm.expectRevert(Deposits.NotNow.selector);
        ds.pay{value: 5 ether}(id);
    }

    function test_payRules() public {
        uint256 id = _ask(guest, 5 ether, 5000);
        vm.prank(stranger);
        vm.expectRevert(Deposits.NotAllowed.selector);
        ds.pay{value: 5 ether}(id);
        vm.startPrank(guest);
        vm.expectRevert(Deposits.BadAmount.selector);
        ds.pay{value: 4 ether}(id);
        vm.expectRevert(Deposits.BadDeposit.selector);
        ds.pay{value: 5 ether}(99);
        vm.stopPrank();

        // A pay-by date.
        vm.prank(host);
        uint256 id2 = ds.request(
            guest,
            address(0),
            1 ether,
            5000,
            uint40(block.timestamp + 1 days),
            uint40(block.timestamp + 7 days),
            DAY,
            "Booking"
        );
        vm.warp(block.timestamp + 1 days);
        vm.prank(guest);
        vm.expectRevert(Deposits.NotNow.selector);
        ds.pay{value: 1 ether}(id2);
        // Without one, it can be paid until the end date only.
        vm.warp(block.timestamp + 6 days);
        vm.prank(guest);
        vm.expectRevert(Deposits.NotNow.selector);
        ds.pay{value: 5 ether}(id);
    }

    function test_cancelRules() public {
        uint256 id = _ask(guest, 5 ether, 5000);
        vm.prank(guest);
        vm.expectRevert(Deposits.NotAllowed.selector);
        ds.cancel(id);
        vm.warp(block.timestamp + 1 hours);
        vm.prank(host);
        ds.cancel(id);
        assertEq(ds.getDeposit(id).settledAt, block.timestamp);
        vm.prank(guest);
        vm.expectRevert(Deposits.NotNow.selector);
        ds.pay{value: 5 ether}(id);

        id = _ask(guest, 5 ether, 5000);
        vm.prank(guest);
        ds.pay{value: 5 ether}(id);
        vm.prank(host);
        vm.expectRevert(Deposits.NotNow.selector);
        ds.cancel(id);
    }

    function test_requestRules() public {
        uint40 end = uint40(block.timestamp + 7 days);
        vm.startPrank(host);
        vm.expectRevert(Deposits.BadAmount.selector);
        ds.request(guest, address(0), 0, 5000, 0, end, DAY, "x");
        vm.expectRevert(Deposits.BadTerms.selector);
        ds.request(host, address(0), 1, 5000, 0, end, DAY, "x");
        vm.expectRevert(Deposits.BadTerms.selector);
        ds.request(guest, stranger, 1, 5000, 0, end, DAY, "x"); // not a token
        vm.expectRevert(Deposits.BadTerms.selector);
        ds.request(guest, address(0), 1, 0, 0, end, DAY, "x");
        vm.expectRevert(Deposits.BadTerms.selector);
        ds.request(guest, address(0), 1, 10_001, 0, end, DAY, "x");
        vm.expectRevert(Deposits.BadTerms.selector);
        ds.request(guest, address(0), 1, 5000, 0, uint40(block.timestamp), DAY, "x");
        vm.expectRevert(Deposits.BadTerms.selector);
        ds.request(guest, address(0), 1, 5000, 0, uint40(block.timestamp + 366 days), DAY, "x");
        vm.expectRevert(Deposits.BadTerms.selector);
        ds.request(guest, address(0), 1, 5000, uint40(block.timestamp), end, DAY, "x");
        vm.expectRevert(Deposits.BadTerms.selector);
        ds.request(guest, address(0), 1, 5000, end + 1, end, DAY, "x");
        vm.expectRevert(Deposits.BadTerms.selector);
        ds.request(guest, address(0), 1, 5000, 0, end, DAY - 1, "x");
        vm.expectRevert(Deposits.BadTerms.selector);
        ds.request(guest, address(0), 1, 5000, 0, end, 30 * DAY + 1, "x");
        vm.expectRevert(Deposits.BadText.selector);
        ds.request(guest, address(0), 1, 5000, 0, end, DAY, "");
        vm.expectRevert(Deposits.BadText.selector);
        ds.request(guest, address(0), 1, 5000, 0, end, DAY, string(new bytes(141)));
        ds.request(guest, address(0), 1, 10_000, end, end, 30 * DAY, string(new bytes(140)));
        vm.stopPrank();
        assertEq(ds.depositCount(), 1);
    }

    function test_tokenDepositsHaveNoFee() public {
        coin.mint(guest, 1000e18);
        vm.prank(host);
        uint256 id = ds.request(guest, address(coin), 1000e18, 2000, 0, uint40(block.timestamp + 2 days), DAY, "Camera");
        vm.startPrank(guest);
        vm.expectRevert(); // not approved
        ds.pay(id);
        coin.approve(address(ds), 1000e18);
        vm.expectRevert(Deposits.BadAmount.selector); // HYPE sent with a token deposit
        ds.pay{value: 1}(id);
        ds.pay(id);
        vm.stopPrank();
        vm.warp(block.timestamp + 2 days);
        vm.prank(host);
        ds.settle(id, 200e18, "Scratched lens");
        assertEq(coin.balanceOf(host), 200e18);
        assertEq(coin.balanceOf(guest), 800e18);
        assertEq(address(vault).balance, 0);
    }

    function test_taxedTokenIsRefused() public {
        TaxCoin tax = new TaxCoin();
        tax.mint(guest, 100e18);
        vm.prank(host);
        uint256 id = ds.request(guest, address(tax), 100e18, 2000, 0, uint40(block.timestamp + 2 days), DAY, "Taxed");
        vm.startPrank(guest);
        tax.approve(address(ds), 100e18);
        vm.expectRevert(Deposits.BadAmount.selector);
        ds.pay(id);
        vm.stopPrank();
    }

    function test_walletsThatRefuseOrBurnGasCantBlockASettlement() public {
        Wallet h = new Wallet(ds);
        Wallet g = new Wallet(ds);
        uint256 id = h.request(10 ether, uint40(block.timestamp + 1 days));
        g.pay{value: 10 ether}(id);
        vm.warp(block.timestamp + 1 days);
        h.setMode(1);
        g.setMode(2);
        h.settle(id, 4 ether);
        // Both payments wait for their wallets.
        assertEq(ds.owed(address(h), address(0)), 3.98 ether);
        assertEq(ds.owed(address(g), address(0)), 6 ether);
        assertEq(address(vault).balance, 0.02 ether);
        address[] memory t = new address[](1);
        vm.expectRevert(Deposits.TransferFailed.selector);
        ds.withdraw(address(h), t);
        h.setMode(0);
        g.setMode(0);
        ds.withdraw(address(h), t);
        ds.withdraw(address(g), t);
        assertEq(address(h).balance, 3.98 ether);
        assertEq(address(g).balance, 6 ether);
        vm.expectRevert(Deposits.NothingOwed.selector);
        ds.withdraw(address(g), t);
        assertEq(address(ds).balance, 0);
    }

    function test_feeIsFixedPerDeposit() public {
        uint256 a = _ask(guest, 10 ether, 10_000);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        ds.setFee(0);
        vm.prank(owner);
        vm.expectRevert(Deposits.InvalidConfig.selector);
        ds.setFee(201);
        vm.prank(owner);
        ds.setFee(200);
        uint256 b = _ask(guest, 10 ether, 10_000);
        assertEq(ds.getDeposit(a).feeBps, 50);
        assertEq(ds.getDeposit(b).feeBps, 200);
        vm.startPrank(guest);
        ds.pay{value: 10 ether}(a);
        ds.pay{value: 10 ether}(b);
        vm.stopPrank();
        vm.warp(block.timestamp + 7 days);
        vm.startPrank(host);
        ds.settle(a, 10 ether, "all");
        ds.settle(b, 10 ether, "all");
        vm.stopPrank();
        assertEq(address(vault).balance, 0.05 ether + 0.2 ether);
        vm.prank(stranger);
        vault.withdraw();
        assertEq(owner.balance, 0.25 ether);
    }

    function testFuzz_everythingAddsUp(uint96 amount, uint16 cap, uint96 claim, uint16 fee, bool late) public {
        amount = uint96(bound(amount, 1, type(uint96).max));
        cap = uint16(bound(cap, 1, 10_000));
        fee = uint16(bound(fee, 0, 200));
        vm.prank(owner);
        ds.setFee(fee);
        uint256 id = _ask(guest, amount, cap);
        vm.deal(guest, amount);
        vm.prank(guest);
        ds.pay{value: amount}(id);
        uint256 max = uint256(amount) * cap / 10_000;
        claim = uint96(bound(claim, 0, max));
        vm.warp(block.timestamp + (late ? 10 days : 7 days));
        if (late) {
            ds.refund(id);
            claim = 0;
        } else {
            vm.prank(host);
            ds.settle(id, claim, "reason");
        }
        uint256 f = uint256(claim) * fee / 10_000;
        assertEq(host.balance, claim - f);
        assertEq(address(vault).balance, f);
        assertEq(guest.balance, uint256(amount) - claim);
        assertEq(address(ds).balance, 0);
    }
}
