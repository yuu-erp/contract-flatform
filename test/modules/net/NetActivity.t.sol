// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {NetFixture} from "./NetFixture.sol";
import {INetActivity} from "../../../src/interfaces/INetActivity.sol";
import {INetCatalog} from "../../../src/interfaces/INetCatalog.sol";
import {IHistoryIndex} from "../../../src/interfaces/IHistoryIndex.sol";
import {IRegistry} from "../../../src/interfaces/IRegistry.sol";
import {IResource} from "../../../src/interfaces/IResource.sol";

/// @notice NetActivity (ADR 0037, docs/modules/net.md mục 12): hiện diện máy, danh mục ứng dụng, ứng dụng cài,
///         lần chạy ứng dụng. Mỗi chuyển trạng thái của ba máy trạng thái có ít nhất một test; lịch sử kiểm qua FullDB.
contract NetActivityTest is NetFixture {
    uint64 internal lol;
    uint64 internal chrome;

    function setUp() public override {
        super.setUp();
        vm.startPrank(branchManager);
        lol = activity.createApp(b1, INetActivity.AppKind.Game, "League of Legends", "MOBA", "Riot");
        chrome = activity.createApp(b1, INetActivity.AppKind.App, "Chrome", "Browser", "Google");
        vm.stopPrank();
    }

    // ─── Tiện ích ───────────────────────────────────────────────────────

    function _ids(uint64 x) internal pure returns (uint64[] memory out) {
        out = new uint64[](1);
        out[0] = x;
    }

    function _none() internal pure returns (uint64[] memory) {
        return new uint64[](0);
    }

    function _install(uint64 appId) internal {
        vm.prank(pc1);
        activity.setInstalled(dev1, _ids(appId), _none());
    }

    function _search(string memory kind, uint64 deviceId) internal view returns (IHistoryIndex.Page memory) {
        IHistoryIndex.Query memory q;
        q.filters = new IHistoryIndex.Term[](1);
        q.filters[0] = IHistoryIndex.Term("D", vm.toString(uint256(deviceId)));
        q.sortSlot = 0;
        q.ascending = true;
        q.limit = 100;
        return historyIndex.search(a, kind, q);
    }

    function _runs(uint64 deviceId) internal view returns (INetActivity.RunRecord[] memory out) {
        IHistoryIndex.Page memory p = _search("net_app_runs", deviceId);
        out = new INetActivity.RunRecord[](p.data.length);
        for (uint256 i; i < p.data.length; ++i) {
            out[i] = abi.decode(p.data[i], (INetActivity.RunRecord));
        }
    }

    function _uptimes(uint64 deviceId) internal view returns (INetActivity.UptimeRecord[] memory out) {
        IHistoryIndex.Page memory p = _search("net_uptime", deviceId);
        out = new INetActivity.UptimeRecord[](p.data.length);
        for (uint256 i; i < p.data.length; ++i) {
            out[i] = abi.decode(p.data[i], (INetActivity.UptimeRecord));
        }
    }

    // ─── Hiện diện: Offline → Online → Offline ──────────────────────────

    function test_presence_pingOpensPeriod_shutdownCloses() public {
        INetActivity.PresenceView memory v = activity.presenceOf(dev1);
        assertFalse(v.online);
        assertEq(v.onlineSince, 0);

        uint64 t0 = uint64(block.timestamp);
        vm.expectEmit(address(activity));
        emit INetActivity.StationOnline(1, b1, dev1, t0);
        vm.prank(pc1);
        activity.ping(dev1);
        v = activity.presenceOf(dev1);
        assertTrue(v.online);
        assertEq(v.onlineSince, t0);
        assertEq(v.lastSeen, t0);

        // Online → Online: ping giữ đợt bật, chỉ dời lastSeen.
        vm.warp(t0 + 4 minutes);
        vm.prank(pc1);
        activity.ping(dev1);
        v = activity.presenceOf(dev1);
        assertEq(v.onlineSince, t0);
        assertEq(v.lastSeen, t0 + 4 minutes);

        vm.warp(t0 + 1 hours);
        vm.prank(pc1);
        activity.ping(dev1); // vẫn trong TTL? không: im 56 phút → đóng đợt cũ (Stale), mở đợt mới
        vm.warp(t0 + 1 hours + 2 minutes);
        vm.expectEmit(address(activity));
        emit INetActivity.StationOffline(
            1, b1, dev1, t0 + 1 hours, t0 + 1 hours + 2 minutes, INetActivity.OfflineReason.Shutdown
        );
        vm.prank(pc1);
        activity.shutdown(dev1);
        v = activity.presenceOf(dev1);
        assertFalse(v.online);
        assertEq(v.onlineSince, 0);
        assertEq(v.lastSeen, t0 + 1 hours + 2 minutes);

        INetActivity.UptimeRecord[] memory u = _uptimes(dev1);
        assertEq(u.length, 2);
        assertEq(u[0].onlineSince, t0);
        assertEq(u[0].offlineAt, t0 + 4 minutes);
        assertEq(uint8(u[0].reason), uint8(INetActivity.OfflineReason.Stale));
        assertEq(u[1].onlineSince, t0 + 1 hours);
        assertEq(u[1].offlineAt, t0 + 1 hours + 2 minutes);
        assertEq(uint8(u[1].reason), uint8(INetActivity.OfflineReason.Shutdown));
        assertEq(u[1].agentId, a);
        assertEq(u[1].branchId, b1);
    }

    function test_presence_expiresAfterTtl_closeStaleByAnyone() public {
        vm.prank(pc1);
        activity.ping(dev1);
        uint64 t0 = uint64(block.timestamp);

        vm.warp(t0 + 5 minutes); // đúng TTL: còn online
        assertTrue(activity.presenceOf(dev1).online);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.NotStale.selector, dev1));
        activity.closeStale(dev1);

        vm.warp(t0 + 5 minutes + 1);
        assertFalse(activity.presenceOf(dev1).online);
        vm.prank(stranger);
        activity.closeStale(dev1);
        INetActivity.UptimeRecord[] memory u = _uptimes(dev1);
        assertEq(u.length, 1);
        assertEq(u[0].offlineAt, t0);
        assertEq(uint8(u[0].reason), uint8(INetActivity.OfflineReason.Stale));

        // Offline: closeStale / shutdown không còn gì để đóng.
        vm.expectRevert(abi.encodeWithSelector(INetActivity.NotOnline.selector, dev1));
        activity.closeStale(dev1);
        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.NotOnline.selector, dev1));
        activity.shutdown(dev1);
    }

    function test_presence_shutdownAfterSilence_recordsStale() public {
        vm.prank(pc1);
        activity.ping(dev1);
        uint64 t0 = uint64(block.timestamp);
        vm.warp(t0 + 20 minutes);
        vm.prank(pc1);
        activity.shutdown(dev1);
        INetActivity.UptimeRecord[] memory u = _uptimes(dev1);
        assertEq(u.length, 1);
        assertEq(u[0].offlineAt, t0);
        assertEq(uint8(u[0].reason), uint8(INetActivity.OfflineReason.Stale));
        assertFalse(activity.presenceOf(dev1).online);
    }

    /// @dev Đang có phiên NET: `NetSessions.heartbeat` là tín hiệu sống, máy không phải ping NetActivity.
    function test_presence_sessionHeartbeatKeepsOnline() public {
        _fund(teo, b1, 100_000);
        vm.prank(pc1);
        activity.ping(dev1);
        uint64 t0 = uint64(block.timestamp);
        _play(pc1, dev1);
        for (uint256 i = 1; i <= 4; ++i) {
            vm.warp(t0 + i * 3 minutes);
            vm.prank(pc1);
            net.heartbeat(dev1);
        }
        vm.warp(t0 + 14 minutes);
        INetActivity.PresenceView memory v = activity.presenceOf(dev1);
        assertTrue(v.online);
        assertEq(v.lastSeen, t0 + 12 minutes);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.NotStale.selector, dev1));
        activity.closeStale(dev1);
        // Ping kế tiếp không đóng đợt bật dù lastSeen của NetActivity đã cũ.
        vm.prank(pc1);
        activity.ping(dev1);
        assertEq(activity.presenceOf(dev1).onlineSince, t0);
        assertEq(_uptimes(dev1).length, 0);
    }

    function test_presence_rejectsWrongCaller_retiredStation_pausedNet() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(IResource.UnknownSigner.selector, stranger));
        activity.ping(dev1);

        (uint64 dev2, address pc2) = _device(b1, "PC-02");
        vm.prank(branchManager);
        catalog.addStation(dev2, zoneStd, "STD-02", bytes32(0));
        vm.prank(pc2);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.NotStationOf.selector, dev1, pc2));
        activity.ping(dev1);

        // Thiết bị chưa thêm vào phòng máy.
        (uint64 dev3, address pc3) = _device(b1, "PC-03");
        vm.prank(pc3);
        vm.expectRevert(abi.encodeWithSelector(INetCatalog.UnknownStation.selector, dev3));
        activity.ping(dev3);

        vm.prank(branchManager);
        catalog.setStationState(dev2, INetCatalog.StationState.Retired);
        vm.prank(pc2);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.StationRetired.selector, dev2));
        activity.ping(dev2);

        vm.prank(platformAdmin);
        modules.setModuleStatus(NET_ID, IRegistry.ModuleStatus.Paused, "su co");
        vm.prank(pc1);
        vm.expectRevert(
            abi.encodeWithSelector(IRegistry.ModuleNotActive.selector, NET_ID, IRegistry.ModuleStatus.Paused)
        );
        activity.ping(dev1);
    }

    function test_presenceBatch_capped() public {
        vm.prank(pc1);
        activity.ping(dev1);
        uint64[] memory ids = new uint64[](2);
        ids[0] = dev1;
        ids[1] = 999;
        INetActivity.PresenceView[] memory v = activity.presenceBatch(ids);
        assertTrue(v[0].online);
        assertFalse(v[1].online);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.BatchTooLarge.selector, 100));
        activity.presenceBatch(new uint64[](101));
    }

    // ─── Danh mục ứng dụng ──────────────────────────────────────────────

    function test_catalog_createUpdateDeactivate() public {
        INetActivity.App memory app = activity.getApp(lol);
        assertEq(app.branchId, b1);
        assertEq(app.name, "League of Legends");
        assertEq(app.category, "MOBA");
        assertEq(app.publisher, "Riot");
        assertEq(uint8(app.kind), uint8(INetActivity.AppKind.Game));
        assertTrue(app.active);
        assertEq(app.createdAt, block.timestamp);
        assertEq(activity.appIdByName(b1, "League of Legends"), lol);
        assertEq(activity.appCountOf(b1), 2);
        assertEq(activity.appsOf(b1, 1, 10)[0], chrome);

        vm.startPrank(branchManager);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.AppExists.selector, b1, lol));
        activity.createApp(b1, INetActivity.AppKind.Game, "League of Legends", "", "");
        vm.expectRevert(INetActivity.InvalidKind.selector);
        activity.createApp(b1, INetActivity.AppKind.None, "X", "", "");
        vm.expectRevert(INetActivity.InvalidName.selector);
        activity.createApp(b1, INetActivity.AppKind.Game, "", "", "");
        vm.expectRevert(INetActivity.InvalidName.selector);
        activity.createApp(b1, INetActivity.AppKind.Game, "X", "123456789012345678901234567890123", "");

        activity.updateApp(lol, INetActivity.AppKind.Game, "MOBA 5v5", "Riot Games");
        activity.setAppActive(lol, false);
        vm.stopPrank();
        app = activity.getApp(lol);
        assertEq(app.category, "MOBA 5v5");
        assertEq(app.publisher, "Riot Games");
        assertFalse(app.active);

        vm.expectRevert(abi.encodeWithSelector(INetActivity.UnknownApp.selector, 999));
        activity.setAppActive(999, true);
    }

    /// @dev Quyền NET 5 chỉ Manager: Staff, người lạ không sửa được danh mục.
    function test_catalog_onlyManager() public {
        vm.prank(staff);
        vm.expectRevert();
        activity.createApp(b1, INetActivity.AppKind.Game, "Valorant", "", "");
        vm.prank(stranger);
        vm.expectRevert();
        activity.setAppActive(lol, false);
    }

    function test_catalog_stationRegistersIdempotent() public {
        vm.prank(pc1);
        uint64 id = activity.registerApp(dev1, INetActivity.AppKind.Game, "Valorant", "FPS", "Riot");
        assertEq(activity.getApp(id).name, "Valorant");
        vm.prank(pc1);
        assertEq(activity.registerApp(dev1, INetActivity.AppKind.App, "Valorant", "", ""), id);
        assertEq(activity.appCountOf(b1), 3);
        assertTrue(activity.presenceOf(dev1).online); // gửi giao dịch = còn sống
    }

    function test_catalog_capPerBranch() public {
        vm.startPrank(branchManager);
        for (uint256 i = 2; i < 128; ++i) {
            activity.createApp(b1, INetActivity.AppKind.Game, vm.toString(i), "", "");
        }
        vm.expectRevert(abi.encodeWithSelector(INetActivity.TooManyApps.selector, b1));
        activity.createApp(b1, INetActivity.AppKind.Game, "128", "", "");
        vm.stopPrank();
        assertEq(activity.appsOf(b1, 0, 500).length, 100); // trang tối đa MAX_PAGE
    }

    // ─── Ứng dụng cài trên máy ──────────────────────────────────────────

    function test_installed_syncAddRemove() public {
        uint64[] memory both = new uint64[](2);
        both[0] = lol;
        both[1] = chrome;
        vm.prank(pc1);
        activity.setInstalled(dev1, both, _none());
        assertEq(activity.installedCountOf(dev1), 2);
        assertTrue(activity.isInstalled(dev1, lol));
        assertEq(activity.getApp(lol).installs, 1);

        // Lặp lại: bỏ qua phần đã đúng trạng thái.
        vm.prank(pc1);
        activity.setInstalled(dev1, both, _ids(999));
        assertEq(activity.installedCountOf(dev1), 2);

        vm.prank(pc1);
        activity.setInstalled(dev1, _none(), _ids(lol));
        assertFalse(activity.isInstalled(dev1, lol));
        assertEq(activity.getApp(lol).installs, 0);
        uint64[] memory left = activity.installedOf(dev1, 0, 10);
        assertEq(left.length, 1);
        assertEq(left[0], chrome);
    }

    function test_installed_rejects() public {
        vm.prank(branchManager);
        activity.setAppActive(chrome, false);
        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.AppInactive.selector, chrome));
        activity.setInstalled(dev1, _ids(chrome), _none());

        vm.prank(agentOwner);
        uint64 other = activity.createApp(b2, INetActivity.AppKind.Game, "Dota 2", "", "");
        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.WrongBranch.selector, b1, b2));
        activity.setInstalled(dev1, _ids(other), _none());

        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.UnknownApp.selector, 999));
        activity.setInstalled(dev1, _ids(999), _none());

        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.BatchTooLarge.selector, 32));
        activity.setInstalled(dev1, new uint64[](33), _none());

        _install(lol);
        vm.prank(pc1);
        uint64 runId = activity.appStarted(dev1, lol);
        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.AppRunning.selector, dev1, lol, runId));
        activity.setInstalled(dev1, _none(), _ids(lol));
    }

    // ─── Lần chạy ứng dụng: Running → Closed ────────────────────────────

    function test_run_startStop_recordsFullDB() public {
        _install(lol);
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        uint64 sid = net.sessionOfDevice(dev1);
        uint64 t0 = uint64(block.timestamp);

        vm.expectEmit(address(activity));
        emit INetActivity.AppStarted(1, 1, b1, dev1, lol, sid, teo);
        vm.prank(pc1);
        uint64 runId = activity.appStarted(dev1, lol);
        INetActivity.Run memory r = activity.getRun(runId);
        assertEq(r.deviceId, dev1);
        assertEq(r.appId, lol);
        assertEq(r.sessionId, sid);
        assertEq(r.account, teo);
        assertEq(activity.runOfApp(dev1, lol), runId);
        assertEq(activity.runsOf(dev1).length, 1);
        assertEq(activity.presenceOf(dev1).runs, 1);

        vm.warp(t0 + 4 minutes);
        vm.prank(pc1);
        activity.appStopped(dev1, lol);
        assertEq(activity.runOfApp(dev1, lol), 0);
        assertEq(activity.runsOf(dev1).length, 0);
        assertEq(activity.getRun(runId).deviceId, 0); // đã xoá khỏi storage

        INetActivity.RunRecord[] memory rec = _runs(dev1);
        assertEq(rec.length, 1);
        assertEq(rec[0].runId, runId);
        assertEq(rec[0].agentId, a);
        assertEq(rec[0].branchId, b1);
        assertEq(rec[0].appId, lol);
        assertEq(rec[0].sessionId, sid);
        assertEq(rec[0].account, teo);
        assertEq(rec[0].startedAt, t0);
        assertEq(rec[0].endedAt, t0 + 4 minutes);
        assertEq(uint8(rec[0].reason), uint8(INetActivity.RunEnd.Closed));
    }

    function test_run_withoutSession_noAccount() public {
        _install(chrome);
        vm.prank(pc1);
        uint64 runId = activity.appStarted(dev1, chrome);
        assertEq(activity.getRun(runId).sessionId, 0);
        assertEq(activity.getRun(runId).account, address(0));
        vm.prank(pc1);
        activity.appStopped(dev1, chrome);
        assertEq(_runs(dev1)[0].account, address(0));
    }

    function test_run_rejects() public {
        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.NotInstalled.selector, dev1, lol));
        activity.appStarted(dev1, lol);

        _install(lol);
        vm.prank(pc1);
        uint64 runId = activity.appStarted(dev1, lol);
        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.AppRunning.selector, dev1, lol, runId));
        activity.appStarted(dev1, lol);

        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.NoRun.selector, dev1, chrome));
        activity.appStopped(dev1, chrome);

        vm.prank(branchManager);
        activity.setAppActive(lol, false);
        vm.prank(pc1);
        activity.appStopped(dev1, lol); // tắt ứng dụng không chặn đóng lần chạy đang mở
        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetActivity.AppInactive.selector, lol));
        activity.appStarted(dev1, lol);
    }

    function test_run_capPerStation() public {
        uint64[] memory apps = new uint64[](9);
        vm.startPrank(branchManager);
        for (uint256 i; i < 9; ++i) {
            apps[i] = activity.createApp(b1, INetActivity.AppKind.App, string.concat("app", vm.toString(i)), "", "");
        }
        vm.stopPrank();
        vm.startPrank(pc1);
        activity.setInstalled(dev1, apps, _none());
        for (uint256 i; i < 8; ++i) {
            activity.appStarted(dev1, apps[i]);
        }
        vm.expectRevert(abi.encodeWithSelector(INetActivity.TooManyRuns.selector, dev1));
        activity.appStarted(dev1, apps[8]);
        // Đóng lần chạy ở giữa danh sách: swap-pop giữ đúng các lần còn lại.
        activity.appStopped(dev1, apps[2]);
        vm.stopPrank();
        uint64[] memory left = activity.runsOf(dev1);
        assertEq(left.length, 7);
        for (uint256 i; i < left.length; ++i) {
            assertTrue(activity.getRun(left[i]).appId != apps[2]);
        }
    }

    function test_run_shutdownClosesAll() public {
        uint64[] memory both = new uint64[](2);
        both[0] = lol;
        both[1] = chrome;
        vm.startPrank(pc1);
        activity.setInstalled(dev1, both, _none());
        activity.appStarted(dev1, lol);
        activity.appStarted(dev1, chrome);
        for (uint256 i; i < 10; ++i) {
            vm.warp(block.timestamp + 3 minutes);
            activity.ping(dev1);
        }
        activity.shutdown(dev1);
        vm.stopPrank();
        INetActivity.RunRecord[] memory rec = _runs(dev1);
        assertEq(rec.length, 2);
        for (uint256 i; i < 2; ++i) {
            assertEq(uint8(rec[i].reason), uint8(INetActivity.RunEnd.Shutdown));
            assertEq(rec[i].endedAt - rec[i].startedAt, 30 minutes);
        }
        assertEq(activity.runsOf(dev1).length, 0);
    }

    function test_run_staleClosesAtLastSeen_stopAfterIsNoop() public {
        _install(lol);
        vm.prank(pc1);
        activity.appStarted(dev1, lol);
        uint64 t0 = uint64(block.timestamp);
        vm.warp(t0 + 2 minutes);
        vm.prank(pc1);
        activity.ping(dev1);

        // Mạng rớt 15 phút, máy quay lại báo đóng game: lần chạy đã đóng Stale ở lần thấy cuối.
        vm.warp(t0 + 17 minutes);
        vm.prank(pc1);
        activity.appStopped(dev1, lol);
        INetActivity.RunRecord[] memory rec = _runs(dev1);
        assertEq(rec.length, 1);
        assertEq(rec[0].endedAt, t0 + 2 minutes);
        assertEq(uint8(rec[0].reason), uint8(INetActivity.RunEnd.Stale));
        INetActivity.PresenceView memory v = activity.presenceOf(dev1);
        assertTrue(v.online);
        assertEq(v.onlineSince, t0 + 17 minutes); // đợt bật mới
        assertEq(_uptimes(dev1).length, 1);
    }

    function test_run_closeStaleClosesRuns() public {
        _install(lol);
        vm.prank(pc1);
        activity.appStarted(dev1, lol);
        uint64 t0 = uint64(block.timestamp);
        vm.warp(t0 + 1 hours);
        vm.prank(stranger);
        activity.closeStale(dev1);
        INetActivity.RunRecord[] memory rec = _runs(dev1);
        assertEq(rec.length, 1);
        assertEq(rec[0].endedAt, t0);
        assertEq(uint8(rec[0].reason), uint8(INetActivity.RunEnd.Stale));
        assertEq(activity.runOfApp(dev1, lol), 0);
    }

    // ─── Gas (ngân sách: docs/modules/net.md mục 12) ────────────────────

    function test_gas_pingWarm() public {
        vm.prank(pc1);
        activity.ping(dev1);
        vm.warp(block.timestamp + 2 minutes);
        vm.prank(pc1);
        uint256 g = gasleft();
        activity.ping(dev1);
        g -= gasleft();
        assertLt(g, 150_000);
    }

    function test_gas_appStartedStopped() public {
        _install(lol);
        vm.prank(pc1);
        uint256 g = gasleft();
        activity.appStarted(dev1, lol);
        g -= gasleft();
        assertLt(g, 300_000);
        vm.warp(block.timestamp + 1 minutes);
        vm.prank(pc1);
        g = gasleft();
        activity.appStopped(dev1, lol);
        g -= gasleft();
        assertLt(g, 1_500_000);
    }
}
