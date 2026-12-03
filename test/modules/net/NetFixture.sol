// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {StaffFixture} from "../../shared/duty/StaffFixture.sol";
import {NetCatalog} from "../../../src/modules/net/NetCatalog.sol";
import {INetCatalog} from "../../../src/interfaces/INetCatalog.sol";

/// @notice Bối cảnh NET: StaffFixture (agent `a`, `b1` NET|IQR UTC+7, `b2` NET, Manager, 2 Staff, Thứ 2 07:00)
///         + NetCatalog đã khai ở Registry, khu Standard 10.000 xu/giờ ở b1, máy PC-01 (khoá `pc1`).
abstract contract NetFixture is StaffFixture {
    NetCatalog internal catalog;
    uint64 internal zoneStd;
    uint64 internal dev1;
    uint256 internal pc1Key = 0x9C01;
    address internal pc1;

    uint8 internal constant NET_ID = 1;

    function setUp() public virtual override {
        super.setUp();
        catalog = NetCatalog(
            deployProxy(
                address(new NetCatalog()),
                abi.encodeCall(
                    NetCatalog.initialize,
                    (address(access), address(branches), address(permission), address(delegate), address(resource))
                )
            )
        );
        vm.prank(platformOwner);
        modules.setModuleContract(address(catalog), NET_ID, true);

        pc1 = vm.addr(pc1Key);
        vm.prank(branchManager);
        dev1 = resource.registerDevice(b1, NET_ID, pc1, "PC-01");
        vm.startPrank(branchManager);
        zoneStd = catalog.createZone(b1, "Standard", 10_000);
        catalog.addStation(dev1, zoneStd, "STD-01");
        vm.stopPrank();
    }

    function _device(uint64 branchId, string memory label) internal returns (uint64 id, address signer) {
        signer = makeAddr(label);
        vm.prank(branchId == b1 ? branchManager : agentOwner);
        id = resource.registerDevice(branchId, NET_ID, signer, label);
    }

    function _window(uint16 s, uint16 e, uint128 p) internal pure returns (INetCatalog.Window memory) {
        return INetCatalog.Window({startMin: s, endMin: e, pricePerHour: p});
    }
}
