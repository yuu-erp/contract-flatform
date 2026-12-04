// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {NetFixture} from "./NetFixture.sol";
import {INetCatalog} from "../../../src/interfaces/INetCatalog.sol";
import {INetSessions} from "../../../src/interfaces/INetSessions.sol";
import {IResource} from "../../../src/interfaces/IResource.sol";
import {IPermission} from "../../../src/interfaces/IPermission.sol";
import {IRegistry} from "../../../src/interfaces/IRegistry.sol";
import {IBranchRegistry} from "../../../src/interfaces/IBranchRegistry.sol";

contract NetCatalogTest is NetFixture {
    function test_setup_zoneAndStation() public view {
        INetCatalog.Zone memory z = catalog.getZone(zoneStd);
        assertEq(z.branchId, b1);
        assertEq(z.pricePerHour, 10_000);
        (uint64 br, uint64 zone, INetCatalog.StationState st, bool inUse) = catalog.stationInfo(dev1);
        assertEq(br, b1);
        assertEq(zone, zoneStd);
        assertEq(uint8(st), uint8(INetCatalog.StationState.Idle));
        assertFalse(inUse);
        assertEq(catalog.stationsOf(b1, 0, 10).length, 1);
    }

    // ─── Giá ────────────────────────────────────────────────────────────

    function test_priceAt_windowsIncludingOvernight() public {
        INetCatalog.Window[] memory ws = new INetCatalog.Window[](2);
        ws[0] = _window(9 * 60, 11 * 60, 7000); // giờ vàng 09–11
        ws[1] = _window(22 * 60, 6 * 60, 8000); // đêm 22–06
        vm.prank(branchManager);
        catalog.setZoneWindows(zoneStd, ws);
        assertEq(catalog.priceAt(dev1, _at(0, 7, 0)), 10_000);
        assertEq(catalog.priceAt(dev1, _at(0, 9, 0)), 7000);
        assertEq(catalog.priceAt(dev1, _at(0, 10, 59)), 7000);
        assertEq(catalog.priceAt(dev1, _at(0, 11, 0)), 10_000);
        assertEq(catalog.priceAt(dev1, _at(0, 23, 30)), 8000);
        assertEq(catalog.priceAt(dev1, _at(1, 5, 59)), 8000);
        assertEq(catalog.priceAt(dev1, _at(1, 6, 0)), 10_000);
    }

    function test_priceAndWindowRules() public {
        vm.startPrank(branchManager);
        vm.expectRevert(INetCatalog.InvalidPrice.selector);
        catalog.setZonePrice(zoneStd, 0);
        INetCatalog.Window[] memory ws = new INetCatalog.Window[](1);
        ws[0] = _window(600, 600, 5000);
        vm.expectRevert(INetCatalog.InvalidWindow.selector);
        catalog.setZoneWindows(zoneStd, ws);
        ws = new INetCatalog.Window[](5);
        for (uint256 i; i < 5; ++i) {
            ws[i] = _window(uint16(i * 60), uint16(i * 60 + 30), 5000);
        }
        vm.expectRevert(INetCatalog.InvalidWindow.selector);
        catalog.setZoneWindows(zoneStd, ws);
        catalog.setZonePrice(zoneStd, 12_000);
        vm.stopPrank();
        assertEq(catalog.priceAt(dev1, block.timestamp), 12_000);
    }

    /// @dev Sửa giá là quyền chỉ Manager (bit 6): nhân viên đang trực, vị trí có mọi quyền Staff, vẫn không sửa được.
    function test_staffCannotEditPrice_evenOnDuty() public {
        uint8[] memory ms = new uint8[](2);
        uint64[] memory masks = new uint64[](2);
        ms[1] = NET_ID;
        masks[0] = 1;
        masks[1] = 0x1F;
        vm.prank(branchManager);
        uint64 p = permission.createPosition(b1, "Thu ngan", ms, masks);
        uint64 s = _shift(b1, 360, 840, ALL_DAYS);
        _assign(staff, s, p);
        vm.prank(staff);
        duty.checkIn(b1, s, p, 0);

        vm.prank(staff);
        vm.expectRevert(abi.encodeWithSelector(IPermission.NoPermission.selector, b1, staff, NET_ID, uint8(6)));
        catalog.setZonePrice(zoneStd, 1);
        // bảo trì (bit 4) thì được
        vm.prank(staff);
        catalog.setStationState(dev1, INetCatalog.StationState.Maintenance);
        assertEq(uint8(catalog.getStation(dev1).state), uint8(INetCatalog.StationState.Maintenance));
    }

    // ─── Mức giá ────────────────────────────────────────────────────────

    function test_plan_assignToZone_overridesZonePrice() public {
        INetCatalog.Window[] memory ws = new INetCatalog.Window[](1);
        ws[0] = _window(22 * 60, 6 * 60, 6000); // đêm
        vm.startPrank(branchManager);
        uint64 plan = catalog.createPlan(b1, "Gia dem", 9000, ws);
        catalog.setZonePlan(zoneStd, plan);
        vm.stopPrank();

        assertEq(catalog.plansOf(b1).length, 1);
        INetCatalog.PricePlan memory p = catalog.getPlan(plan);
        assertEq(p.branchId, b1);
        assertEq(p.pricePerHour, 9000);
        assertEq(catalog.planWindowsOf(plan).length, 1);
        assertEq(catalog.getZone(zoneStd).planId, plan);
        assertEq(catalog.priceAt(dev1, _at(0, 12, 0)), 9000);
        assertEq(catalog.priceAt(dev1, _at(0, 23, 0)), 6000);

        // sửa mức giá: mọi khu gắn mức đó đổi theo
        vm.prank(branchManager);
        catalog.updatePlan(plan, "Gia dem 2", 9500, new INetCatalog.Window[](0));
        assertEq(catalog.priceAt(dev1, _at(0, 23, 0)), 9500);

        // bỏ gắn: về giá riêng của khu
        vm.prank(branchManager);
        catalog.setZonePlan(zoneStd, 0);
        assertEq(catalog.priceAt(dev1, _at(0, 23, 0)), 10_000);
    }

    function test_plan_rules() public {
        INetCatalog.Window[] memory none = new INetCatalog.Window[](0);
        vm.startPrank(branchManager);
        vm.expectRevert(INetCatalog.InvalidPrice.selector);
        catalog.createPlan(b1, "X", 0, none);
        vm.expectRevert(INetCatalog.InvalidName.selector);
        catalog.createPlan(b1, "", 1000, none);
        vm.expectRevert(abi.encodeWithSelector(INetCatalog.UnknownPlan.selector, uint64(77)));
        catalog.setZonePlan(zoneStd, 77);
        for (uint256 i; i < 16; ++i) {
            catalog.createPlan(b1, "P", 1000, none);
        }
        vm.expectRevert(abi.encodeWithSelector(INetCatalog.TooManyPlans.selector, b1));
        catalog.createPlan(b1, "P", 1000, none);
        vm.stopPrank();

        // mức giá chi nhánh khác không gắn được
        vm.prank(agentOwner);
        uint64 other = catalog.createPlan(b2, "B2", 1000, none);
        vm.prank(branchManager);
        vm.expectRevert(abi.encodeWithSelector(INetCatalog.WrongBranch.selector, b1, b2));
        catalog.setZonePlan(zoneStd, other);

        // nhân viên không có quyền giá (bit 6)
        vm.prank(staff);
        vm.expectRevert();
        catalog.createPlan(b1, "S", 1000, none);
    }

    // ─── pcId ───────────────────────────────────────────────────────────

    function test_pcId_uniqueAndReplace() public {
        bytes32 mac1 = bytes32(uint256(0x001122334455));
        bytes32 mac2 = bytes32(uint256(0x66778899aabb));
        (uint64 d2,) = _device(b1, "pc2");
        vm.startPrank(branchManager);
        catalog.addStation(d2, zoneStd, "STD-02", mac1);
        assertEq(catalog.stationOfPc(mac1), d2);
        assertEq(catalog.getStation(d2).pcId, mac1);

        vm.expectRevert(abi.encodeWithSelector(INetCatalog.PcIdTaken.selector, mac1, d2));
        catalog.setStationPc(dev1, mac1);

        catalog.setStationPc(d2, mac2); // thay card mạng
        assertEq(catalog.stationOfPc(mac1), 0);
        assertEq(catalog.stationOfPc(mac2), d2);
        catalog.setStationPc(dev1, mac1); // pcId cũ dùng lại được
        assertEq(catalog.stationOfPc(mac1), dev1);
        catalog.setStationPc(d2, bytes32(0)); // gỡ
        assertEq(catalog.stationOfPc(mac2), 0);
        assertEq(catalog.getStation(d2).pcId, bytes32(0));
        vm.stopPrank();
    }

    // ─── Máy ────────────────────────────────────────────────────────────

    function test_addStation_rules() public {
        vm.startPrank(branchManager);
        vm.expectRevert(abi.encodeWithSelector(INetCatalog.StationExists.selector, dev1));
        catalog.addStation(dev1, zoneStd, "X", bytes32(0));
        vm.expectRevert(abi.encodeWithSelector(INetCatalog.InvalidDevice.selector, uint64(999)));
        catalog.addStation(999, zoneStd, "X", bytes32(0));
        vm.stopPrank();

        // máy của chi nhánh khác
        (uint64 dB2,) = _device(b2, "b2pc");
        vm.prank(branchManager);
        vm.expectRevert(abi.encodeWithSelector(INetCatalog.WrongBranch.selector, b1, b2));
        catalog.addStation(dB2, zoneStd, "X", bytes32(0));

        // thiết bị của module khác (IQR, màn bếp)
        vm.prank(branchManager);
        uint64 kds = resource.registerDevice(b1, 2, makeAddr("kds"), "KDS-1");
        vm.prank(branchManager);
        vm.expectRevert(abi.encodeWithSelector(INetCatalog.InvalidDevice.selector, kds));
        catalog.addStation(kds, zoneStd, "X", bytes32(0));
    }

    function test_stateTransitions() public {
        vm.startPrank(branchManager);
        catalog.setStationState(dev1, INetCatalog.StationState.Reserved);
        vm.expectRevert(
            abi.encodeWithSelector(
                INetCatalog.InvalidState.selector,
                INetCatalog.StationState.Reserved,
                INetCatalog.StationState.Maintenance
            )
        );
        catalog.setStationState(dev1, INetCatalog.StationState.Maintenance);
        catalog.setStationState(dev1, INetCatalog.StationState.Idle);
        vm.stopPrank();
    }

    /// @dev ADR 0037: Idle/Maintenance → Retired → Idle (quyền NET 5); máy Retired không mở phiên được.
    function test_retireAndReactivate() public {
        assertEq(catalog.getStation(dev1).addedAt, block.timestamp);
        assertEq(catalog.getStation(dev1).stateAt, 0);

        vm.prank(staff);
        vm.expectRevert();
        catalog.setStationState(dev1, INetCatalog.StationState.Retired);

        vm.warp(block.timestamp + 1 hours);
        vm.startPrank(branchManager);
        catalog.setStationState(dev1, INetCatalog.StationState.Maintenance);
        catalog.setStationState(dev1, INetCatalog.StationState.Retired);
        INetCatalog.Station memory st = catalog.getStation(dev1);
        assertEq(uint8(st.state), uint8(INetCatalog.StationState.Retired));
        assertEq(st.stateAt, block.timestamp);
        vm.expectRevert(
            abi.encodeWithSelector(
                INetCatalog.InvalidState.selector, INetCatalog.StationState.Retired, INetCatalog.StationState.Reserved
            )
        );
        catalog.setStationState(dev1, INetCatalog.StationState.Reserved);
        vm.stopPrank();

        _fund(teo, b1, 100_000);
        vm.prank(branchManager);
        vm.expectRevert(abi.encodeWithSelector(INetSessions.StationNotIdle.selector, dev1));
        net.startByStaff(dev1, teo);

        // Kích hoạt lại cần thiết bị còn Active ở Resource.
        vm.prank(branchManager);
        resource.setDeviceStatus(dev1, IResource.Status.Disabled);
        vm.prank(branchManager);
        vm.expectRevert(abi.encodeWithSelector(INetCatalog.InvalidDevice.selector, dev1));
        catalog.setStationState(dev1, INetCatalog.StationState.Idle);
        vm.startPrank(branchManager);
        resource.setDeviceStatus(dev1, IResource.Status.Active);
        catalog.setStationState(dev1, INetCatalog.StationState.Idle);
        net.startByStaff(dev1, teo);
        vm.stopPrank();
        assertTrue(catalog.getStation(dev1).inUse);
    }

    function test_setInUse_onlySessions() public {
        vm.expectRevert(abi.encodeWithSelector(INetCatalog.NotSessions.selector, address(this)));
        catalog.setInUse(dev1, true);
        vm.prank(platformOwner);
        catalog.setSessions(address(this));
        catalog.setInUse(dev1, true);
        vm.prank(branchManager);
        vm.expectRevert(abi.encodeWithSelector(INetCatalog.StationInUse.selector, dev1));
        catalog.setStationState(dev1, INetCatalog.StationState.Maintenance);
    }

    function test_moveStation() public {
        vm.startPrank(branchManager);
        uint64 vip = catalog.createZone(b1, "VIP", 15_000);
        catalog.moveStation(dev1, vip);
        vm.stopPrank();
        assertEq(catalog.priceAt(dev1, block.timestamp), 15_000);
    }

    /// @dev Module chết: NET Paused → mọi hàm ghi của catalog revert; tắt NET ở chi nhánh cũng vậy.
    function test_netPaused_or_disabled_blocksWrites() public {
        vm.prank(platformAdmin);
        modules.setModuleStatus(NET_ID, IRegistry.ModuleStatus.Paused, "su co");
        vm.prank(branchManager);
        vm.expectRevert(
            abi.encodeWithSelector(IRegistry.ModuleNotActive.selector, NET_ID, IRegistry.ModuleStatus.Paused)
        );
        catalog.setZonePrice(zoneStd, 11_000);
        vm.prank(platformAdmin);
        modules.setModuleStatus(NET_ID, IRegistry.ModuleStatus.Active, "xong");

        vm.prank(platformAdmin);
        branches.setBranchServices(b1, IQR);
        vm.prank(branchManager);
        vm.expectRevert(abi.encodeWithSelector(IBranchRegistry.ServiceNotEnabled.selector, b1, uint16(1)));
        catalog.setZonePrice(zoneStd, 11_000);
    }

    function test_zoneCap() public {
        vm.startPrank(branchManager);
        for (uint256 i = 1; i < 16; ++i) {
            catalog.createZone(b1, "Z", 1);
        }
        vm.expectRevert(abi.encodeWithSelector(INetCatalog.TooManyZones.selector, b1));
        catalog.createZone(b1, "Z", 1);
        vm.stopPrank();
    }
}
