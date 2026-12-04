// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {StaffFixture} from "../../shared/duty/StaffFixture.sol";
import {NetCatalog} from "../../../src/modules/net/NetCatalog.sol";
import {INetCatalog} from "../../../src/interfaces/INetCatalog.sol";
import {NetSessions} from "../../../src/modules/net/NetSessions.sol";
import {NetActivity} from "../../../src/modules/net/NetActivity.sol";
import {IAgentUserRegistry} from "../../../src/interfaces/IAgentUserRegistry.sol";
import {ILedger} from "../../../src/interfaces/ILedger.sol";

/// @notice Bối cảnh NET: StaffFixture (agent `a`, `b1` NET|IQR UTC+7, `b2` NET, Manager, 2 Staff, Thứ 2 07:00)
///         + NetCatalog đã khai ở Registry, khu Standard 10.000 xu/giờ ở b1, máy PC-01 (khoá `pc1`).
abstract contract NetFixture is StaffFixture {
    NetCatalog internal catalog;
    NetSessions internal net;
    NetActivity internal activity;
    uint256 internal teoKey = 0xA11CE;
    address internal teo;
    uint256 internal topupN;
    uint64 internal zoneStd;
    uint64 internal dev1;
    uint256 internal pc1Key = 0x9C01;
    address internal pc1;

    uint8 internal constant NET_ID = 1;
    uint8 internal constant NET_POSTER_KINDS = 0x24; // WalletSpend | SaleRefund

    function _profileOf(string memory name) internal pure returns (IAgentUserRegistry.UserProfile memory) {
        return IAgentUserRegistry.UserProfile({displayName: name, fullName: "", phone: "", birthday: "", note: ""});
    }

    /// @dev Nạp ví cho khách bằng thanh toán nền tảng (poster module 0).
    function _fund(address who, uint64 branchId, uint128 amount) internal {
        poster.topup(
            ILedger.Ctx({
                refId: keccak256(abi.encode("topup", ++topupN)), branchId: branchId, actor: address(0xCA5), shiftId: 0
            }),
            who,
            1,
            amount
        );
    }

    /// @dev Chữ ký EIP-712 `PlayOn` của khoá `key` cho máy `deviceId`.
    function _playSig(uint256 key, uint64 deviceId, address account, uint256 deadline)
        internal
        view
        returns (bytes memory)
    {
        bytes32 structHash = keccak256(
            abi.encode(
                keccak256("PlayOn(uint64 deviceId,address account,uint64 nonce,uint256 deadline)"),
                deviceId,
                account,
                net.nonceOf(a, account),
                deadline
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", net.domainSeparator(), structHash));
        (uint8 v, bytes32 r, bytes32 s_) = vm.sign(key, digest);
        return abi.encodePacked(r, s_, v);
    }

    /// @dev Khách tự mở máy: máy `signer` gửi, khách ký.
    function _play(address signer, uint64 deviceId) internal {
        uint256 deadline = block.timestamp + 5 minutes;
        bytes memory sig = _playSig(teoKey, deviceId, teo, deadline);
        vm.prank(signer);
        net.startByCustomer(deviceId, teo, deadline, sig);
    }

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
        net = NetSessions(
            deployProxy(
                address(new NetSessions()),
                abi.encodeCall(
                    NetSessions.initialize,
                    (
                        address(access),
                        NetSessions.Deps({
                            branches: address(branches),
                            permission: address(permission),
                            delegate: address(delegate),
                            users: address(users),
                            resource: address(resource),
                            catalog: address(catalog),
                            ledger: address(ledger),
                            history: address(historyIndex)
                        })
                    )
                )
            )
        );
        activity = NetActivity(
            deployProxy(
                address(new NetActivity()),
                abi.encodeCall(
                    NetActivity.initialize,
                    (
                        address(access),
                        NetActivity.Deps({
                            branches: address(branches),
                            permission: address(permission),
                            delegate: address(delegate),
                            resource: address(resource),
                            catalog: address(catalog),
                            sessions: address(net),
                            history: address(historyIndex)
                        })
                    )
                )
            )
        );
        // Cắm NET theo đúng quy trình F4 (docs/07 mục 5.4c).
        vm.startPrank(platformOwner);
        modules.setModuleContract(address(catalog), NET_ID, true);
        modules.setModuleContract(address(net), NET_ID, true);
        modules.setModuleContract(address(activity), NET_ID, true);
        historyIndex.setWriter(address(activity), true);
        historyIndex.setWriterKind(address(activity), "net_app_runs", true);
        historyIndex.setWriterKind(address(activity), "net_uptime", true);
        ledger.setPoster(address(net), NET_ID, NET_POSTER_KINDS, 500_000);
        historyIndex.setWriter(address(net), true);
        historyIndex.setWriterKind(address(net), "net_sessions", true);
        catalog.setSessions(address(net));
        vm.stopPrank();

        vm.prank(agentOwner);
        sales.setAgentPaymentMethods(a, 15); // tiền mặt, CK, thẻ, ví
        teo = vm.addr(teoKey);
        vm.prank(agentOwner);
        desk.registerCustomer(b1, teo, "teo", _profileOf("Teo"));

        pc1 = vm.addr(pc1Key);
        vm.prank(branchManager);
        dev1 = resource.registerDevice(b1, NET_ID, pc1, "PC-01");
        vm.startPrank(branchManager);
        zoneStd = catalog.createZone(b1, "Standard", 10_000);
        catalog.addStation(dev1, zoneStd, "STD-01", bytes32(0));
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
