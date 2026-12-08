// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {DepositsFeeVault} from "../src/DepositsFeeVault.sol";
import {Deposits} from "../src/Deposits.sol";

/**
 * Deploys Deposits on Elysium mainnet: the fee vault and the deposits contract. The fee on HYPE that holders claim is
 * FEE_BPS (0.5%).
 *
 *   forge script script/Deploy.s.sol --rpc-url <elysium rpc> --broadcast --account <keystore>
 */
contract Deploy is Script {
    function run() external returns (DepositsFeeVault vault, Deposits deposits) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) {
            revert("Not Elysium mainnet (chain 99901)");
        }
        vm.startBroadcast();
        address owner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", owner);
        vault = new DepositsFeeVault(owner, treasury);
        deposits = new Deposits(owner, payable(address(vault)), uint16(vm.envOr("FEE_BPS", uint256(50))));
        vm.stopBroadcast();
        console2.log("DepositsFeeVault:", address(vault));
        console2.log("Deposits:        ", address(deposits));
        console2.log("Owner:", owner, "Treasury:", treasury);
        console2.log("Deployed at block (approx):", block.number);
    }
}
