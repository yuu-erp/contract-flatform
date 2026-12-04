// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {NetFixture} from "../modules/net/NetFixture.sol";
import {INetSessions} from "../../src/interfaces/INetSessions.sol";
import {IHistoryIndex} from "../../src/interfaces/IHistoryIndex.sol";

contract CashbackHook {
    uint256 public calls;
    uint128 public total;

    function onSpend(uint8, uint64, uint64, address, uint8, bytes32, uint128 amount) external {
        ++calls;
        total += amount;
    }
}

/// @notice docs/09-kich-ban-chuan.md bước 5, 6, 10, 13 trên contract thật (NET là module mẫu, ADR 0030).
///         b1 = HD (NET + IQR + Loyalty), b2 = TX (NET). Giá 10.000 xu/giờ.
contract NetFlowTest is NetFixture {
    uint256 internal constant SESSION_KEY = 0x5E55;

    function test_e2e_playAtHomeThenAtOtherBranch() public {
        CashbackHook hook = new CashbackHook();
        vm.prank(platformAdmin);
        branches.setBranchServices(b1, NET | IQR | LOYALTY);
        vm.prank(platformOwner);
        modules.setAddress(keccak256("hook.loyalty"), address(hook));

        // Bước 4 (tiền đề): Tèo nạp 100.000 ở HD.
        _fund(teo, b1, 100_000);

        // Bước 5: Tèo đăng nhập máy 12 — máy giữ ví phiên của Tèo (Delegate), ví phiên ký PlayOn, máy gửi.
        address sessionWallet = vm.addr(SESSION_KEY);
        vm.prank(teo);
        delegate.openSession(a, sessionWallet, 4 hours);
        uint256 deadline = block.timestamp + 5 minutes;
        bytes memory sig = _playSig(SESSION_KEY, dev1, teo, deadline);
        vm.prank(pc1);
        net.startByCustomer(dev1, teo, deadline, sig);
        uint64 id = net.sessionOfDevice(dev1);
        assertEq(net.getSession(id).account, teo, "phien thuoc tai khoan, khong thuoc vi phien");

        // Bước 6: chơi 2 giờ, máy heartbeat mỗi 10 phút.
        for (uint256 i; i < 12; ++i) {
            vm.warp(block.timestamp + 10 minutes);
            vm.prank(pc1);
            net.heartbeat(dev1);
        }
        assertEq(ledger.balanceOf(a, teo), 80_000, "2 gio = 20.000, khong mat xu le");
        uint32 day = ledger.dayOf(b1, block.timestamp);
        assertEq(ledger.moduleRollup(2, b1, NET_ID, day, day)[0][0], 20_000, "doanh thu NET o HD");

        // Bước 10: Tèo đứng dậy → phiên đóng, storage dọn, nhật ký FullDB, Loyalty nhận tổng một lần.
        vm.prank(pc1);
        net.stop(dev1);
        assertEq(net.sessionOfDevice(dev1), 0);
        assertEq(net.sessionOfAccount(a, teo), 0);
        assertEq(net.getSession(id).account, address(0), "storage phien da xoa");
        assertFalse(catalog.getStation(dev1).inUse);
        assertEq(hook.calls(), 1);
        assertEq(hook.total(), 20_000);
        IHistoryIndex.Query memory q;
        q.filters = new IHistoryIndex.Term[](1);
        q.filters[0] = IHistoryIndex.Term("D", "1");
        q.limit = 10;
        IHistoryIndex.Page memory p = historyIndex.search(a, "net_sessions", q);
        assertEq(p.total, 1);
        INetSessions.SessionRecord memory r = abi.decode(p.data[0], (INetSessions.SessionRecord));
        assertEq(r.sessionId, id);
        assertEq(r.charged, 20_000);
        assertEq(uint8(r.reason), uint8(INetSessions.CloseReason.Customer));

        // Bước 13: hôm sau Tèo chơi 1 giờ ở TX bằng số dư cũ (túi HD).
        vm.warp(block.timestamp + 1 days);
        (uint64 devTx, address pcTx) = _device(b2, "tx-01");
        vm.startPrank(agentOwner);
        uint64 zoneTx = catalog.createZone(b2, "Standard", 10_000);
        catalog.addStation(devTx, zoneTx, "TX-01", bytes32(0));
        net.startByStaff(devTx, teo);
        vm.stopPrank();
        for (uint256 i; i < 6; ++i) {
            vm.warp(block.timestamp + 10 minutes);
            vm.prank(pcTx);
            net.heartbeat(devTx);
        }
        vm.prank(pcTx);
        net.stop(devTx);
        assertEq(ledger.balanceOf(a, teo), 70_000);
        uint32 dHd = ledger.dayOf(b1, block.timestamp);
        uint32 dTx = ledger.dayOf(b2, block.timestamp);
        // Tiền nạp thuộc HD: GROSS ghi ở HD; TX nhận SERVED_HERE.
        assertEq(ledger.moduleRollup(2, b1, NET_ID, dHd, dHd)[0][0], 10_000, "GROSS o chi nhanh nap");
        assertEq(ledger.moduleRollup(2, b2, NET_ID, dTx, dTx)[0][0], 0);
        assertEq(ledger.moduleRollup(2, b2, NET_ID, dTx, dTx)[0][7], 10_000, "SERVED_HERE o TX");
        // TX chưa bật Loyalty → hook không được gọi thêm.
        assertEq(hook.calls(), 1);
    }
}
