// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {OlabsLaunchpad} from "../src/OlabsLaunchpad.sol";
import {OlabsRouter} from "../src/OlabsRouter.sol";

/// Usage is in README.md. Reads OWNER, TREASURY and pairs.json.
contract Deploy is Script {
    address constant CREATE2 = 0x4e59b44847b379578588920cA78FbF26c0B4956C;

    function run() external returns (OlabsLaunchpad pad, OlabsRouter router) {
        address owner = vm.envAddress("OWNER");
        address treasury = vm.envAddress("TREASURY");
        string memory json = vm.readFile("pairs.json");
        IPoolManager manager = IPoolManager(vm.parseJsonAddress(json, ".poolManager"));
        require(address(manager).code.length != 0, "Uniswap v4 is not on this network");
        address[] memory pairs = vm.parseJsonAddressArray(json, ".pairs");
        address[] memory underlyings = vm.parseJsonAddressArray(json, ".underlyings");
        uint256 fee = vm.parseJsonUint(json, ".launchFeeWei");

        bytes memory init = abi.encodePacked(
            type(OlabsLaunchpad).creationCode, abi.encode(manager, owner, treasury, fee, pairs, underlyings)
        );
        bytes32 hash = keccak256(init);
        uint256 salt;
        address at;
        // The address must end in the bits that tell Uniswap which hooks to call.
        for (;; salt++) {
            at = vm.computeCreate2Address(bytes32(salt), hash, CREATE2);
            if (uint160(at) & 0x3fff == 0x2840 && at.code.length == 0) break;
        }

        vm.startBroadcast();
        pad = new OlabsLaunchpad{salt: bytes32(salt)}(manager, owner, treasury, fee, pairs, underlyings);
        router = new OlabsRouter(manager, pad);
        vm.stopBroadcast();
        require(address(pad) == at, "address mismatch");
        console2.log("launchpad", address(pad));
        console2.log("router", address(router));
        console2.log("startBlock", block.number);
    }
}
