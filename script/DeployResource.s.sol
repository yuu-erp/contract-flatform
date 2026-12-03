// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {Resource} from "../src/shared/resource/Resource.sol";

/// @notice Thêm Resource (T2, ADR 0036) vào hệ đã deploy: deploy proxy, ghi `resourceProxy` / `resourceImpl`
///         vào `deployments/platform-<chainid>.json`. **Chạy sau** `make deploy-users` (cần DelegateRegistry).
///         Env: `PRIVATE_KEY`. Người dùng tự chạy `make deploy-resource`. Không hard-code khoá.
contract DeployResource is Script {
    function deploy(address access, address branches, address agentAccess, address delegate, address registry)
        public
        returns (address proxy, address impl)
    {
        impl = address(new Resource());
        proxy = address(
            new ERC1967Proxy(
                impl, abi.encodeCall(Resource.initialize, (access, branches, agentAccess, delegate, registry))
            )
        );
    }

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        string memory path = string.concat("deployments/platform-", vm.toString(block.chainid), ".json");
        string memory json = vm.readFile(path);
        if (vm.keyExistsJson(json, ".resourceProxy")) revert("resourceProxy da co trong file deploy");
        if (!vm.keyExistsJson(json, ".delegateProxy")) revert("chay make deploy-users truoc");
        address access = vm.parseJsonAddress(json, ".accessProxy");
        address branches = vm.parseJsonAddress(json, ".branchesProxy");
        address agentAccess = vm.parseJsonAddress(json, ".agentAccessProxy");
        address delegate = vm.parseJsonAddress(json, ".delegateProxy");
        address registry = vm.parseJsonAddress(json, ".registryProxy");

        vm.startBroadcast(pk);
        (address proxy, address impl) = deploy(access, branches, agentAccess, delegate, registry);
        vm.stopBroadcast();

        vm.writeJson(vm.toString(proxy), path, ".resourceProxy");
        vm.writeJson(vm.toString(impl), path, ".resourceImpl");
        console2.log("resourceProxy", proxy);
        console2.log("wrote", path);
    }
}
