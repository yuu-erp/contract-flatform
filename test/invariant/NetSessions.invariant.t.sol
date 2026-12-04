// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {NetFixture} from "../modules/net/NetFixture.sol";
import {NetSessions} from "../../src/modules/net/NetSessions.sol";
import {NetCatalog} from "../../src/modules/net/NetCatalog.sol";
import {INetSessions} from "../../src/interfaces/INetSessions.sol";
import {ILedger} from "../../src/interfaces/ILedger.sol";
import {MockLedgerPoster} from "../utils/MockLedgerPoster.sol";

/// @notice Ba khách, ba máy (hai máy Standard 10.000 xu/giờ, một máy VIP 15.000 xu/giờ) ở cùng chi nhánh.
///         Fuzzer mở / tính tiền / đóng / đóng máy treo / chuyển máy / nạp ví / cho thời gian trôi.
///         Tham số luôn được `%` trước khi dùng (bài học N11: không `b + 1` trên số fuzz thô).
contract NetSessionsHandler is Test {
    NetSessions internal net;
    MockLedgerPoster internal poster;
    address internal manager;
    uint64 internal branchId;
    uint64[3] internal devices;
    address[3] internal signers;
    address[3] public customers;

    uint256 public now_;
    uint256 public funded;
    uint256 internal topupN;
    uint256 public okStart;
    uint256 public okCharge;
    uint256 public okClose;
    uint256 public okStale;
    uint256 public okMove;
    uint256 public okOutOfBalance;

    constructor(
        NetSessions net_,
        MockLedgerPoster poster_,
        address manager_,
        uint64 branchId_,
        uint64[3] memory devices_,
        address[3] memory signers_,
        address[3] memory customers_
    ) {
        net = net_;
        poster = poster_;
        manager = manager_;
        branchId = branchId_;
        devices = devices_;
        signers = signers_;
        customers = customers_;
        now_ = block.timestamp;
    }

    modifier synced() {
        vm.warp(now_);
        _;
    }

    function devicesAt(uint256 i) external view returns (uint64) {
        return devices[i];
    }

    function warp(uint256 secs) external {
        // tối đa 25 phút mỗi lần, đủ để chạm MAX_CHUNK và STALE
        now_ += secs % 1500;
    }

    function fund(uint256 c, uint256 amount) external synced {
        uint128 x = uint128(amount % 20_000);
        if (x == 0) return;
        _topup(customers[c % 3], x);
    }

    function _topup(address who, uint128 x) internal {
        poster.topup(
            ILedger.Ctx({
                refId: keccak256(abi.encode("inv-topup", ++topupN)),
                branchId: branchId,
                actor: address(0xCA5),
                shiftId: 0
            }),
            who,
            1,
            x
        );
        funded += x;
    }

    /// @dev Thử lần lượt các cặp (máy, khách) bắt đầu từ (d, c), dừng ở lần đầu thành công.
    function start(uint256 d, uint256 c) external synced {
        for (uint256 k; k < 9; ++k) {
            vm.prank(manager);
            try net.startByStaff(devices[(d + k) % 3], customers[(c + k / 3) % 3]) {
                ++okStart;
                return;
            } catch {}
        }
    }

    /// @dev Heartbeat ở máy đầu tiên (từ d) đang có phiên; thời gian trôi 1–5 phút trước đó như máy trạm thật.
    ///      Không máy nào có phiên → mở một phiên cho khách 0 (nạp thêm) để đường tính tiền luôn được chạm.
    function heartbeat(uint256 d, uint256 secs) external {
        vm.warp(now_);
        if (
            net.sessionOfDevice(devices[0]) == 0 && net.sessionOfDevice(devices[1]) == 0
                && net.sessionOfDevice(devices[2]) == 0
        ) {
            _topup(customers[0], 20_000);
            vm.prank(manager);
            try net.startByStaff(devices[d % 3], customers[0]) {
                ++okStart;
            } catch {}
        }
        now_ += 60 + secs % 240;
        vm.warp(now_);
        for (uint256 k; k < 3; ++k) {
            uint256 i = (d + k) % 3;
            uint64 id = net.sessionOfDevice(devices[i]);
            if (id == 0) continue;
            uint128 before = net.getSession(id).charged;
            vm.prank(signers[i]);
            try net.heartbeat(devices[i]) {
                if (net.sessionOfDevice(devices[i]) == 0) ++okOutOfBalance;
                else if (net.getSession(id).charged > before) ++okCharge;
            } catch {}
            return;
        }
    }

    function stop(uint256 d) external synced {
        vm.prank(signers[d % 3]);
        try net.stop(devices[d % 3]) {
            ++okClose;
        } catch {}
    }

    function closeStale(uint256 d) external synced {
        try net.closeStale(devices[d % 3]) {
            ++okStale;
        } catch {}
    }

    function move(uint256 from, uint256 to) external synced {
        vm.prank(manager);
        try net.move(devices[from % 3], devices[to % 3]) {
            ++okMove;
        } catch {}
    }
}

contract NetSessionsInvariantTest is NetFixture {
    NetSessionsHandler internal handler;
    uint128 internal constant MAX_PRICE = 15_000;

    function setUp() public override {
        super.setUp();
        (uint64 dev2, address pc2) = _device(b1, "pc2");
        (uint64 dev3, address vip1) = _device(b1, "vip1");
        vm.startPrank(branchManager);
        uint64 vip = catalog.createZone(b1, "VIP", MAX_PRICE);
        catalog.addStation(dev2, zoneStd, "STD-02", bytes32(0));
        catalog.addStation(dev3, vip, "VIP-01", bytes32(0));
        vm.stopPrank();

        address c1 = makeAddr("cus1");
        address c2 = makeAddr("cus2");
        vm.startPrank(agentOwner);
        desk.registerCustomer(b1, c1, "cus1", _profileOf("C1"));
        desk.registerCustomer(b1, c2, "cus2", _profileOf("C2"));
        vm.stopPrank();
        _fund(teo, b1, 30_000);
        _fund(c1, b1, 5000);

        handler =
            new NetSessionsHandler(net, poster, branchManager, b1, [dev1, dev2, dev3], [pc1, pc2, vip1], [teo, c1, c2]);
        targetContract(address(handler));
        bytes4[] memory sel = new bytes4[](7);
        sel[0] = NetSessionsHandler.warp.selector;
        sel[1] = NetSessionsHandler.fund.selector;
        sel[2] = NetSessionsHandler.start.selector;
        sel[3] = NetSessionsHandler.heartbeat.selector;
        sel[4] = NetSessionsHandler.stop.selector;
        sel[5] = NetSessionsHandler.closeStale.selector;
        sel[6] = NetSessionsHandler.move.selector;
        targetSelector(FuzzSelector({addr: address(handler), selectors: sel}));
    }

    function afterInvariant() public view {
        assertGt(handler.okStart(), 0, "start");
        assertGt(handler.okCharge(), 0, "charge");
        assertGt(handler.okClose() + handler.okStale() + handler.okOutOfBalance(), 0, "close");
    }

    /// @dev Tiền NET đi hết qua Ledger: tổng đã trừ ví = doanh thu NET GROSS của agent.
    function invariant_chargedEqualsNetGross() public view {
        uint256 spent = 35_000 + handler.funded();
        for (uint256 c; c < 3; ++c) {
            spent -= ledger.balanceOf(a, handler.customers(c));
        }
        uint32 d0 = ledger.dayOf(b1, MON_0700);
        uint32 d1 = ledger.dayOf(b1, handler.now_());
        uint256[9][] memory r = ledger.moduleRollup(1, a, NET_ID, d0, d1);
        uint256 gross;
        for (uint256 i; i < r.length; ++i) {
            gross += r[i][0];
        }
        assertEq(spent, gross);
    }

    /// @dev Một phiên / máy, một phiên / khách; cờ InUse của Catalog khớp phiên.
    function invariant_oneSessionPerDeviceAndAccount() public view {
        for (uint256 i; i < 3; ++i) {
            uint64 dev = handler.devicesAt(i);
            uint64 id = net.sessionOfDevice(dev);
            assertEq(catalog.getStation(dev).inUse, id != 0, "inUse");
            if (id == 0) continue;
            INetSessions.Session memory s = net.getSession(id);
            assertEq(s.deviceId, dev);
            assertEq(net.sessionOfAccount(a, s.account), id, "account -> session");
            for (uint256 j; j < i; ++j) {
                assertTrue(net.sessionOfDevice(handler.devicesAt(j)) != id, "hai may mot phien");
            }
        }
    }

    /// @dev Không tính vượt thời gian thực, không tính quá giá cao nhất.
    function invariant_noOvercharge() public view {
        for (uint256 i; i < 3; ++i) {
            uint64 id = net.sessionOfDevice(handler.devicesAt(i));
            if (id == 0) continue;
            INetSessions.Session memory s = net.getSession(id);
            assertLe(s.chargedUntil, handler.now_(), "tinh truoc thoi gian");
            assertGe(s.chargedUntil, s.startedAt);
            assertLe(uint256(s.charged), uint256(s.chargedUntil - s.startedAt) / 60 * MAX_PRICE / 60, "qua gia");
        }
    }
}

