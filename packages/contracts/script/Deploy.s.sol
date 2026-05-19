// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import {LTFactory} from "../src/LTFactory.sol";
import {FactoryV2} from "../src/FactoryV2.sol";

/// @notice Deploys LTFactory + FactoryV2 (LT-based) to Base mainnet with live Avantis addresses.
/// Two contracts because the combined runtime bytecode exceeds the EIP-170 24576-byte limit.
contract Deploy is Script {
    // Avantis Base mainnet
    address constant AVANTIS_TRADING     = 0x44914408af82bC9983bbb330e3578E1105e11d4e;
    address constant AVANTIS_STORAGE     = 0x8a311D7048c35985aa31C131B9A13e03a5f7422d;
    address constant AVANTIS_PAIR_INFOS  = 0x81F22d0Cc22977c91bEfE648C9fddf1f2bd977e5;
    address constant USDC_BASE           = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    address constant UNI_V2_ROUTER_BASE  = 0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24;

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address feeRecipient = vm.envOr("PROTOCOL_FEE_RECIPIENT", vm.addr(pk));
        address keeperEOA    = vm.envAddress("KEEPER_EOA");

        vm.startBroadcast(pk);
        LTFactory ltf = new LTFactory(
            USDC_BASE,
            AVANTIS_TRADING,
            AVANTIS_STORAGE,
            AVANTIS_PAIR_INFOS,
            keeperEOA
        );
        FactoryV2 factory = new FactoryV2(
            USDC_BASE,
            UNI_V2_ROUTER_BASE,
            address(ltf),
            feeRecipient
        );
        // Whitelist the keeper EOA as a migrator so the bot can auto-migrate
        // graduated curves without being owner.
        factory.setMigrator(keeperEOA, true);
        vm.stopBroadcast();
        console2.log("LTFactory deployed:", address(ltf));
        console2.log("FactoryV2 deployed:", address(factory));
        console2.log("keeperEOA:", keeperEOA);
        console2.log("protocolFeeRecipient:", feeRecipient);
    }
}
