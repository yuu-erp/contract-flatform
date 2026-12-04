// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {console2} from "forge-std/Script.sol";
import {VmSafe} from "forge-std/Vm.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {DeployModule} from "./DeployModule.s.sol";
import {ModuleCatalog} from "./ModuleCatalog.sol";
import {Registry} from "../src/kernel/registry/Registry.sol";
import {NetCatalog} from "../src/modules/net/NetCatalog.sol";
import {NetSessions} from "../src/modules/net/NetSessions.sol";
import {NetActivity} from "../src/modules/net/NetActivity.sol";

/// @notice Cắm module NET (T3, docs/modules/net.md) vào hệ đã deploy theo quy trình F4 (`DeployModule`):
///         deploy proxy `NetCatalog` + `NetSessions` + `NetActivity` → cập nhật danh mục quyền NET ở Registry → khai ba
///         contract → giấy phép Ledger cho `NetSessions` (WalletSpend | SaleRefund, trần 500.000 xu) → writer
///         `net_sessions` (NetSessions), `net_app_runs` + `net_uptime` (NetActivity, ADR 0037) → `NetCatalog.setSessions`.
///         Ghi `netCatalog*` / `netSessions*` / `netActivity*` vào `deployments/platform-<chainid>.json`.
///         Env: `PRIVATE_KEY` (PLATFORM_OWNER). Người dùng tự chạy `make deploy-net`; `make deploy-local` gọi cho anvil.
contract DeployNet is DeployModule {
    uint8 internal constant NET_ID = 1;
    uint8 internal constant NET_POSTER_KINDS = 0x24; // WalletSpend | SaleRefund
    uint128 internal constant NET_MAX_AMOUNT = 500_000; // net.md mục 11, Q5

    /// @dev Địa chỉ nền tảng NET cần (ngoài `Platform`).
    struct Deps {
        address access;
        address branches;
        address permission;
        address delegate;
        address users;
        address resource;
    }

    struct Deployed {
        address catalogProxy;
        address catalogImpl;
        address sessionsProxy;
        address sessionsImpl;
        address activityProxy;
        address activityImpl;
    }

    function deploy(address owner, Platform memory p, Deps memory d) public returns (Deployed memory out) {
        out.catalogImpl = address(new NetCatalog());
        out.catalogProxy = address(
            new ERC1967Proxy(
                out.catalogImpl,
                abi.encodeCall(NetCatalog.initialize, (d.access, d.branches, d.permission, d.delegate, d.resource))
            )
        );
        out.sessionsImpl = address(new NetSessions());
        out.sessionsProxy = address(
            new ERC1967Proxy(
                out.sessionsImpl,
                abi.encodeCall(
                    NetSessions.initialize,
                    (
                        d.access,
                        NetSessions.Deps({
                            branches: d.branches,
                            permission: d.permission,
                            delegate: d.delegate,
                            users: d.users,
                            resource: d.resource,
                            catalog: out.catalogProxy,
                            ledger: p.ledger,
                            history: p.history
                        })
                    )
                )
            )
        );

        out.activityImpl = address(new NetActivity());
        out.activityProxy = address(
            new ERC1967Proxy(
                out.activityImpl,
                abi.encodeCall(
                    NetActivity.initialize,
                    (
                        d.access,
                        NetActivity.Deps({
                            branches: d.branches,
                            permission: d.permission,
                            delegate: d.delegate,
                            resource: d.resource,
                            catalog: out.catalogProxy,
                            sessions: out.sessionsProxy,
                            history: p.history
                        })
                    )
                )
            )
        );

        Registry r = Registry(p.registry);
        _plug(owner, p, _spec(out, r.FLAG_SALES() | r.FLAG_TAX_INCLUSIVE_ONLY()));
        if (!_broadcasting) vm.prank(owner);
        NetCatalog(out.catalogProxy).setSessions(out.sessionsProxy);
    }

    function _spec(Deployed memory out, uint16 flags) internal pure returns (ModuleSpec memory s) {
        s.id = NET_ID;
        s.name = "net";
        s.flags = flags; // bán hàng, giá bắt buộc gồm thuế (giống ModuleCatalog)
        s.permValid = ModuleCatalog.NET_PERMS;
        s.permManagerOnly = ModuleCatalog.NET_MANAGER_ONLY;
        s.contracts = new address[](3);
        s.contracts[0] = out.catalogProxy;
        s.contracts[1] = out.sessionsProxy;
        s.contracts[2] = out.activityProxy;
        s.posters = new Poster[](1);
        s.posters[0] = Poster(out.sessionsProxy, NET_POSTER_KINDS, NET_MAX_AMOUNT);
        s.writers = new Writer[](2);
        s.writers[0].contractAddr = out.sessionsProxy;
        s.writers[0].kinds = new string[](1);
        s.writers[0].kinds[0] = "net_sessions";
        s.writers[1].contractAddr = out.activityProxy;
        s.writers[1].kinds = new string[](2);
        s.writers[1].kinds[0] = "net_app_runs";
        s.writers[1].kinds[1] = "net_uptime";
    }

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        (Platform memory p, string memory path) = _platformFromFile();
        string memory json = vm.readFile(path);
        bool isDryRun = vm.isContext(VmSafe.ForgeContext.ScriptDryRun);
        if (vm.keyExistsJson(json, ".netSessionsProxy")) {
            address existingSessions = vm.parseJsonAddress(json, ".netSessionsProxy");
            (bool known, uint8 mid) = Registry(p.registry).moduleOf(existingSessions);
            if (existingSessions.code.length != 0 && known && mid == NET_ID) revert("netSessionsProxy da deploy that");
        }
        if (!vm.keyExistsJson(json, ".resourceProxy")) revert("chay make deploy-resource truoc");
        Deps memory d = Deps({
            access: vm.parseJsonAddress(json, ".accessProxy"),
            branches: vm.parseJsonAddress(json, ".branchesProxy"),
            permission: vm.parseJsonAddress(json, ".permissionProxy"),
            delegate: vm.parseJsonAddress(json, ".delegateProxy"),
            users: vm.parseJsonAddress(json, ".usersProxy"),
            resource: vm.parseJsonAddress(json, ".resourceProxy")
        });

        _broadcasting = true;
        vm.startBroadcast(pk);
        Deployed memory out = deploy(vm.addr(pk), p, d);
        vm.stopBroadcast();
        _broadcasting = false;

        if (!isDryRun) {
            vm.writeJson(vm.toString(out.catalogProxy), path, ".netCatalogProxy");
            vm.writeJson(vm.toString(out.catalogImpl), path, ".netCatalogImpl");
            vm.writeJson(vm.toString(out.sessionsProxy), path, ".netSessionsProxy");
            vm.writeJson(vm.toString(out.sessionsImpl), path, ".netSessionsImpl");
            vm.writeJson(vm.toString(out.activityProxy), path, ".netActivityProxy");
            vm.writeJson(vm.toString(out.activityImpl), path, ".netActivityImpl");
            console2.log("wrote", path);
        }
        console2.log("netCatalogProxy", out.catalogProxy);
        console2.log("netSessionsProxy", out.sessionsProxy);
        console2.log("netActivityProxy", out.activityProxy);
    }
}
