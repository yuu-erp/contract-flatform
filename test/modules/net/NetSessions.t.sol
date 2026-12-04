// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {NetFixture} from "./NetFixture.sol";
import {INetSessions} from "../../../src/interfaces/INetSessions.sol";
import {INetCatalog} from "../../../src/interfaces/INetCatalog.sol";
import {IPermission} from "../../../src/interfaces/IPermission.sol";
import {IResource} from "../../../src/interfaces/IResource.sol";
import {ILedger} from "../../../src/interfaces/ILedger.sol";
import {IHookEvents} from "../../../src/interfaces/ILoyaltyHook.sol";
import {IHistoryIndex} from "../../../src/interfaces/IHistoryIndex.sol";

contract RevertingHook {
    fallback() external {
        revert("loyalty chet");
    }
}

contract RecordingHook {
    uint128 public lastAmount;
    address public lastAccount;

    function onSpend(uint8, uint64, uint64, address account, uint8, bytes32, uint128 amount) external {
        lastAccount = account;
        lastAmount = amount;
    }
}

/// @notice Phiên chơi NET: mở (khách ký / nhân viên), tính tiền theo phút, hết tiền, máy treo, chuyển máy, hoàn tiền.
///         Giá khu Standard 10.000 xu/giờ → 1 phút = 166,67 xu; phần xu lẻ giữ trong phiên và cộng vào lần tính sau.
contract NetSessionsTest is NetFixture {
    function _sid() internal view returns (uint64) {
        return net.sessionOfDevice(dev1);
    }

    function _netGross() internal view returns (uint256) {
        uint32 d = ledger.dayOf(b1, block.timestamp);
        return ledger.moduleRollup(1, a, NET_ID, d, d)[0][0];
    }

    // ─── Mở phiên ───────────────────────────────────────────────────────

    function test_startByCustomer_signedOnStation() public {
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        INetSessions.Session memory s = net.getSession(_sid());
        assertEq(s.account, teo);
        assertEq(s.deviceId, dev1);
        assertEq(net.sessionOfAccount(a, teo), _sid());
        assertTrue(catalog.getStation(dev1).inUse);
        assertEq(net.nonceOf(a, teo), 1);
    }

    function test_startByCustomer_rejects() public {
        _fund(teo, b1, 100_000);
        uint256 deadline = block.timestamp + 5 minutes;
        bytes memory sig = _playSig(teoKey, dev1, teo, deadline);

        // không phải khoá của máy
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(IResource.UnknownSigner.selector, stranger));
        net.startByCustomer(dev1, teo, deadline, sig);

        // người ký không phải khách
        bytes memory bad = _playSig(0xBAD, dev1, teo, deadline);
        vm.prank(pc1);
        vm.expectRevert(INetSessions.InvalidSignature.selector);
        net.startByCustomer(dev1, teo, deadline, bad);

        // máy đang bảo trì
        vm.prank(branchManager);
        catalog.setStationState(dev1, INetCatalog.StationState.Maintenance);
        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetSessions.StationNotIdle.selector, dev1));
        net.startByCustomer(dev1, teo, deadline, sig);
    }

    function test_startByCustomer_expiredAndReplayedSignature() public {
        _fund(teo, b1, 100_000);
        uint256 deadline = block.timestamp + 5 minutes;
        bytes memory sig = _playSig(teoKey, dev1, teo, deadline);
        vm.warp(deadline + 1);
        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetSessions.SignatureExpired.selector, deadline));
        net.startByCustomer(dev1, teo, deadline, sig);

        deadline = block.timestamp + 5 minutes;
        sig = _playSig(teoKey, dev1, teo, deadline);
        vm.prank(pc1);
        net.startByCustomer(dev1, teo, deadline, sig);
        vm.prank(pc1);
        net.stop(dev1);
        // nonce đã tăng → chữ ký cũ không dùng lại được
        vm.prank(pc1);
        vm.expectRevert(INetSessions.InvalidSignature.selector);
        net.startByCustomer(dev1, teo, deadline, sig);
    }

    function test_start_needsBalanceForOneMinute() public {
        _fund(teo, b1, 100); // < 166 xu
        uint256 deadline = block.timestamp + 5 minutes;
        bytes memory sig = _playSig(teoKey, dev1, teo, deadline);
        vm.prank(pc1);
        vm.expectRevert(abi.encodeWithSelector(INetSessions.InsufficientBalance.selector, uint128(100), uint128(166)));
        net.startByCustomer(dev1, teo, deadline, sig);
    }

    function test_oneSessionPerAccount() public {
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        (uint64 dev2, address pc2) = _device(b1, "pc2");
        vm.prank(branchManager);
        catalog.addStation(dev2, zoneStd, "STD-02", bytes32(0));
        uint256 deadline = block.timestamp + 5 minutes;
        bytes memory sig = _playSig(teoKey, dev2, teo, deadline);
        uint64 busy = _sid();
        vm.prank(pc2);
        vm.expectRevert(abi.encodeWithSelector(INetSessions.AccountBusy.selector, a, teo, busy));
        net.startByCustomer(dev2, teo, deadline, sig);
    }

    function test_startByStaff_needsNetPermission() public {
        _fund(teo, b1, 100_000);
        vm.prank(staff);
        vm.expectRevert(abi.encodeWithSelector(IPermission.NoPermission.selector, b1, staff, NET_ID, uint8(0)));
        net.startByStaff(dev1, teo);
        vm.prank(branchManager);
        net.startByStaff(dev1, teo);
        assertEq(net.getSession(_sid()).account, teo);
    }

    function test_blockedCustomerCannotPlay() public {
        _fund(teo, b1, 100_000);
        vm.prank(branchManager);
        desk.setCustomerBlocked(b1, teo, true, "gian lan");
        vm.prank(branchManager);
        vm.expectRevert(abi.encodeWithSelector(INetSessions.UserNotActive.selector, a, teo));
        net.startByStaff(dev1, teo);
    }

    // ─── Tính tiền ──────────────────────────────────────────────────────

    function test_heartbeat_chargesWholeMinutes_carriesSeconds() public {
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        uint64 start = net.getSession(_sid()).startedAt;

        vm.warp(block.timestamp + 5 minutes + 30);
        vm.prank(pc1);
        net.heartbeat(dev1);
        INetSessions.Session memory s = net.getSession(_sid());
        assertEq(s.chargedUntil, start + 5 minutes, "30 giay le de lai");
        assertEq(s.charged, 833); // 5 × 10.000 / 60
        assertEq(ledger.balanceOf(a, teo), 100_000 - 833);

        vm.warp(block.timestamp + 30);
        vm.prank(pc1);
        net.heartbeat(dev1);
        s = net.getSession(_sid());
        assertEq(s.chargedUntil, start + 6 minutes);
        assertEq(s.charged, 1000, "6 phut = 1.000: phan xu le 0,33 cua lan truoc duoc cong");
        assertEq(_netGross(), s.charged, "doanh thu NET o Ledger = tong da tru");
        assertEq(s.chargedMinutes, 6);
    }

    /// @dev ADR 0037: bản ghi `net_sessions` có số giây đã tính tiền; phần bỏ qua do MAX_CHUNK không tính vào.
    function test_closedRecord_chargedSeconds_excludesSkippedChunk() public {
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        vm.warp(block.timestamp + 25 minutes); // chỉ tính 10 phút, 15 phút bỏ qua
        vm.prank(pc1);
        net.heartbeat(dev1);
        vm.warp(block.timestamp + 2 minutes + 10);
        vm.prank(pc1);
        net.stop(dev1);
        IHistoryIndex.Query memory q;
        q.filters = new IHistoryIndex.Term[](1);
        q.filters[0] = IHistoryIndex.Term("D", vm.toString(uint256(dev1)));
        q.sortSlot = -1;
        q.limit = 10;
        IHistoryIndex.Page memory p = historyIndex.search(a, "net_sessions", q);
        INetSessions.SessionRecord memory r = abi.decode(p.data[0], (INetSessions.SessionRecord));
        assertEq(r.chargedSeconds, 12 minutes);
        assertEq(r.endedAt - r.startedAt, 27 minutes + 10);
    }

    function test_heartbeat_maxChunk10Minutes() public {
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        uint64 start = net.getSession(_sid()).startedAt;
        vm.warp(block.timestamp + 45 minutes);
        vm.prank(pc1);
        net.heartbeat(dev1);
        INetSessions.Session memory s = net.getSession(_sid());
        assertEq(s.charged, 1666, "chi 10 phut");
        assertEq(s.chargedUntil, block.timestamp, "bo qua 35 phut con lai, khong tinh don");
        assertGt(start, 0);
        vm.warp(block.timestamp + 1 minutes);
        vm.prank(pc1);
        net.heartbeat(dev1);
        assertEq(net.getSession(_sid()).charged, 1666 + 167);
    }

    function test_outOfBalance_closesSession() public {
        _fund(teo, b1, 900); // đủ 5 phút (833), không đủ phút thứ 6
        _play(pc1, dev1);
        uint64 id = _sid();
        vm.warp(block.timestamp + 8 minutes);
        vm.expectEmit(true, true, true, false);
        emit INetSessions.SessionClosed(1, id, b1, dev1, teo, INetSessions.CloseReason.OutOfBalance, 0, 0, pc1);
        vm.prank(pc1);
        net.heartbeat(dev1);
        assertEq(_sid(), 0);
        assertEq(ledger.balanceOf(a, teo), 900 - 833);
        assertFalse(catalog.getStation(dev1).inUse);
    }

    function test_priceWindowAppliesPerChunk() public {
        INetCatalog.Window[] memory ws = new INetCatalog.Window[](1);
        ws[0] = _window(7 * 60, 8 * 60, 6000); // 07–08: 6.000 xu/giờ (100 xu/phút)
        vm.prank(branchManager);
        catalog.setZoneWindows(zoneStd, ws);
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        vm.warp(block.timestamp + 6 minutes);
        vm.prank(pc1);
        net.heartbeat(dev1);
        assertEq(net.getSession(_sid()).charged, 600);
    }

    // ─── Đóng ───────────────────────────────────────────────────────────

    function test_stop_byStation_writesHistory() public {
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        vm.warp(block.timestamp + 3 minutes);
        vm.prank(pc1);
        net.stop(dev1);
        assertEq(_sid(), 0);
        assertEq(net.sessionOfAccount(a, teo), 0);
        assertEq(ledger.balanceOf(a, teo), 100_000 - 500);
        assertFalse(catalog.getStation(dev1).inUse);
    }

    function test_stopByStaff_needsPermission() public {
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        vm.prank(staff);
        vm.expectRevert(abi.encodeWithSelector(IPermission.NoPermission.selector, b1, staff, NET_ID, uint8(1)));
        net.stopByStaff(dev1);
        vm.prank(branchManager);
        net.stopByStaff(dev1);
        assertEq(_sid(), 0);
    }

    /// @dev Máy treo: không heartbeat quá 3 phút → ai cũng đóng được, chỉ tính tới lần cuối + 1 phút.
    function test_closeStale_chargesOnlyUntilLastBeat() public {
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        vm.warp(block.timestamp + 2 minutes);
        vm.prank(pc1);
        net.heartbeat(dev1); // 2 phút = 333
        vm.warp(block.timestamp + 3 minutes);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(INetSessions.NotStale.selector, dev1));
        net.closeStale(dev1);
        vm.warp(block.timestamp + 40 minutes);
        vm.prank(stranger);
        net.closeStale(dev1);
        assertEq(ledger.balanceOf(a, teo), 100_000 - 500, "chi them 1 phut sau lan heartbeat cuoi");
    }

    // ─── Chuyển máy, hoàn tiền ──────────────────────────────────────────

    function test_move_toOtherZonePrice() public {
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        vm.startPrank(branchManager);
        uint64 vip = catalog.createZone(b1, "VIP", 15_000);
        vm.stopPrank();
        (uint64 dev2, address pc2) = _device(b1, "vip1");
        vm.prank(branchManager);
        catalog.addStation(dev2, vip, "VIP-01", bytes32(0));

        vm.warp(block.timestamp + 2 minutes);
        vm.prank(branchManager);
        net.move(dev1, dev2);
        assertEq(net.sessionOfDevice(dev2), net.sessionOfAccount(a, teo));
        assertFalse(catalog.getStation(dev1).inUse);
        assertTrue(catalog.getStation(dev2).inUse);
        vm.warp(block.timestamp + 2 minutes);
        vm.prank(pc2);
        net.heartbeat(dev2);
        assertEq(net.getSession(net.sessionOfDevice(dev2)).charged, 333 + 500);
    }

    function test_refund_managerOnly() public {
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        uint64 id = _sid();
        vm.warp(block.timestamp + 6 minutes);
        vm.recordLogs();
        vm.prank(pc1);
        net.heartbeat(dev1);
        bytes32 chargeRef = keccak256(abi.encode(address(net), id, uint32(1)));
        assertEq(ledger.entryOf(chargeRef).amount, 1000);

        vm.prank(staff);
        vm.expectRevert(abi.encodeWithSelector(IPermission.NoPermission.selector, b1, staff, NET_ID, uint8(7)));
        net.refund(chargeRef, 500, "may loi");
        vm.prank(branchManager);
        net.refund(chargeRef, 500, "may loi");
        assertEq(ledger.balanceOf(a, teo), 100_000 - 1000 + 500);
        vm.prank(branchManager);
        vm.expectRevert(abi.encodeWithSelector(ILedger.RefundExceedsOriginal.selector, uint128(500), uint128(600)));
        net.refund(chargeRef, 600, "qua tran");
    }

    // ─── Loyalty hook ───────────────────────────────────────────────────

    function _enableLoyalty(address hook) internal {
        vm.prank(platformAdmin);
        branches.setBranchServices(b1, NET | IQR | LOYALTY);
        vm.prank(platformOwner);
        modules.setAddress(keccak256("hook.loyalty"), hook);
    }

    function test_loyaltyHook_receivesTotalOnClose() public {
        RecordingHook hook = new RecordingHook();
        _enableLoyalty(address(hook));
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        vm.warp(block.timestamp + 6 minutes);
        vm.prank(pc1);
        net.stop(dev1);
        assertEq(hook.lastAccount(), teo);
        assertEq(hook.lastAmount(), 1000);
    }

    /// @dev ADR 0031 C4: Loyalty chết → đóng phiên vẫn thành công, có HookFailed.
    function test_loyaltyHookReverts_sessionStillCloses() public {
        _enableLoyalty(address(new RevertingHook()));
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        vm.warp(block.timestamp + 6 minutes);
        vm.expectEmit(false, false, false, false);
        emit IHookEvents.HookFailed(1, NET_ID, address(0), bytes32(0), "");
        vm.prank(pc1);
        net.stop(dev1);
        assertEq(_sid(), 0);
        assertEq(ledger.balanceOf(a, teo), 99_000);
    }

    function test_noHookWhenLoyaltyNotEnabledAtBranch() public {
        RecordingHook hook = new RecordingHook();
        vm.prank(platformOwner);
        modules.setAddress(keccak256("hook.loyalty"), address(hook));
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        vm.warp(block.timestamp + 6 minutes);
        vm.prank(pc1);
        net.stop(dev1);
        assertEq(hook.lastAmount(), 0);
    }
}
