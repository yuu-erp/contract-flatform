// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {PlatformFixture} from "../utils/PlatformFixture.sol";
import {DeployNet} from "../../script/DeployNet.s.sol";
import {DeployModule} from "../../script/DeployModule.s.sol";
import {NetCatalog} from "../../src/modules/net/NetCatalog.sol";
import {NetSessions} from "../../src/modules/net/NetSessions.sol";
import {NetActivity} from "../../src/modules/net/NetActivity.sol";
import {INetActivity} from "../../src/interfaces/INetActivity.sol";
import {IRegistry} from "../../src/interfaces/IRegistry.sol";
import {ILedger} from "../../src/interfaces/ILedger.sol";
import {IAgentUserRegistry} from "../../src/interfaces/IAgentUserRegistry.sol";

/// @notice `DeployNet` cắm NET vào hệ đang chạy; sau đó chủ agent dựng phòng máy, khách chơi được ngay.
contract DeployNetTest is PlatformFixture {
    function test_deployNet_plugsAndPlays() public {
        DeployModule.Platform memory p = DeployModule.Platform({
            registry: address(modules), history: address(historyIndex), ledger: address(ledger)
        });
        DeployNet.Deps memory deps = DeployNet.Deps({
            access: address(access),
            branches: address(branches),
            permission: address(permission),
            delegate: address(delegate),
            users: address(users),
            resource: address(resource)
        });
        DeployNet script = new DeployNet();
        DeployNet.Deployed memory d = script.deploy(platformOwner, p, deps);
        NetCatalog catalog = NetCatalog(d.catalogProxy);
        NetSessions net = NetSessions(d.sessionsProxy);

        IRegistry.Module memory m = modules.getModule(1);
        assertEq(m.permValid, 0xFF);
        assertEq(m.permManagerOnly, 0xE0);
        (bool known, uint8 id) = modules.moduleOf(d.sessionsProxy);
        assertTrue(known && id == 1);
        (known, id) = modules.moduleOf(d.catalogProxy);
        assertTrue(known && id == 1);
        ILedger.License memory lic = ledger.licenseOf(d.sessionsProxy);
        assertEq(lic.moduleId, 1);
        assertEq(lic.maxAmount, 500_000);
        assertTrue(historyIndex.canWrite(d.sessionsProxy, "net_sessions"));
        assertEq(catalog.sessions(), d.sessionsProxy);
        NetActivity activity = NetActivity(d.activityProxy);
        (known, id) = modules.moduleOf(d.activityProxy);
        assertTrue(known && id == 1);
        assertTrue(historyIndex.canWrite(d.activityProxy, "net_app_runs"));
        assertTrue(historyIndex.canWrite(d.activityProxy, "net_uptime"));

        // Diễn tập: đăng ký máy → khu → khách mở máy → heartbeat → đóng.
        uint64 a = _createAgent(agentOwner);
        uint64 b = _createBranch(a, "n.vn", NET);
        address pc = makeAddr("pc");
        address khach = makeAddr("khach");
        vm.startPrank(agentOwner);
        sales.setAgentPaymentMethods(a, 15);
        uint64 dev = resource.registerDevice(b, 1, pc, "PC-01");
        uint64 zone = catalog.createZone(b, "Standard", 6000);
        catalog.addStation(dev, zone, "STD-01", bytes32(0));
        desk.registerCustomer(
            b,
            khach,
            "khach",
            IAgentUserRegistry.UserProfile({displayName: "Khach", fullName: "", phone: "", birthday: "", note: ""})
        );
        vm.stopPrank();
        poster.topup(ILedger.Ctx(keccak256("t"), b, address(0xCA5), 0), khach, 1, 10_000);
        vm.prank(agentOwner);
        net.startByStaff(dev, khach);
        vm.warp(block.timestamp + 10 minutes);
        vm.prank(pc);
        net.heartbeat(dev);
        vm.prank(pc);
        uint64 game = activity.registerApp(dev, INetActivity.AppKind.Game, "Valorant", "FPS", "Riot");
        uint64[] memory add = new uint64[](1);
        add[0] = game;
        vm.prank(pc);
        activity.setInstalled(dev, add, new uint64[](0));
        vm.prank(pc);
        activity.appStarted(dev, game);
        vm.prank(pc);
        activity.shutdown(dev);
        vm.prank(pc);
        net.stop(dev);
        assertEq(ledger.balanceOf(a, khach), 9000);
        assertEq(activity.runsOf(dev).length, 0);
    }
}
