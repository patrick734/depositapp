// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test, console2} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {DepositsFeeVault} from "../src/DepositsFeeVault.sol";
import {Deposits} from "../src/Deposits.sol";

interface IJointly {
    function create(string calldata name, address[] calldata members, uint8 threshold) external returns (address);
}

interface IJointWallet {
    function proposeCall(address to, uint256 value, bytes calldata data, uint256 life, string calldata note)
        external
        returns (uint256);
    function approve(uint256 id, bool run) external;
}

/// On a fork of Elysium: a HYPE deposit whose holder is a live Jointly shared wallet (it asks for the deposit and
/// settles it through contract-call proposals), and a $ROOM deposit returned after the holder's window closed.
/// Skipped unless ELYSIUM_RPC_URL is set.
///   ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract DepositsFork -vv
contract DepositsForkTest is Test {
    address constant ROOM = 0x431387f7f22370553B15cC561cD325CFd0b70ac1;
    IJointly constant JOINTLY = IJointly(0x89D9d5288fD0e095cc9785a5B93DA0FCA05725B7);

    function setUp() public {
        string memory url = vm.envOr("ELYSIUM_RPC_URL", string(""));
        if (bytes(url).length == 0) vm.skip(true);
        vm.createSelectFork(url);
    }

    function _run(IJointWallet w, address a, address b, address to, bytes memory data) internal {
        vm.prank(a);
        uint256 id = w.proposeCall(to, 0, data, 1 days, "");
        vm.prank(b);
        w.approve(id, true);
    }

    function test_deposits() public {
        DepositsFeeVault vault = new DepositsFeeVault(address(this), makeAddr("treasury"));
        Deposits ds = new Deposits(address(this), payable(address(vault)), 50);

        // A 2-of-2 Jointly wallet rents out a flat and asks for a 10 HYPE deposit, at most 40% claimable.
        address[] memory m = new address[](2);
        (address ana, address ben, address guest) = (makeAddr("ana"), makeAddr("ben"), makeAddr("guest"));
        (m[0], m[1]) = (ana, ben);
        IJointWallet w = IJointWallet(JOINTLY.create("Flat", m, 2));
        uint40 end = uint40(block.timestamp + 5 days);
        _run(
            w,
            ana,
            ben,
            address(ds),
            abi.encodeCall(Deposits.request, (guest, address(0), 10 ether, 4000, 0, end, 3 days, "Flat, 5 nights"))
        );
        uint256 id = ds.depositCount() - 1;
        assertEq(ds.getDeposit(id).holder, address(w));

        vm.deal(guest, 20 ether);
        vm.prank(guest);
        ds.pay{value: 10 ether}(id);

        // After checkout the wallet claims 2 HYPE for a broken chair.
        vm.warp(end);
        _run(w, ben, ana, address(ds), abi.encodeCall(Deposits.settle, (id, 2 ether, "Broken chair")));
        assertEq(address(w).balance, 1.99 ether);
        assertEq(address(vault).balance, 0.01 ether);
        assertEq(guest.balance, 18 ether);
        assertEq(address(ds).balance, 0);
        console2.log("shared wallet got (HYPE e18):", address(w).balance);

        // A $ROOM deposit whose holder never settles: anyone returns it in full after the window.
        address shop = makeAddr("shop");
        address renter = makeAddr("renter");
        vm.prank(shop);
        uint256 rid = ds.request(
            renter, ROOM, 500_000 ether, 10_000, 0, uint40(block.timestamp + 2 days), 1 days, "Camera rental"
        );
        deal(ROOM, renter, 500_000 ether);
        vm.startPrank(renter);
        IERC20(ROOM).approve(address(ds), type(uint256).max);
        ds.pay(rid);
        vm.stopPrank();
        vm.warp(block.timestamp + 3 days);
        vm.prank(makeAddr("anyone"));
        ds.refund(rid);
        assertEq(IERC20(ROOM).balanceOf(renter), 500_000 ether);
        assertEq(IERC20(ROOM).balanceOf(address(ds)), 0);
    }
}
