// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {NetFixture} from "./NetFixture.sol";
import {INetSessions} from "../../../src/interfaces/INetSessions.sol";
import {IRegistry} from "../../../src/interfaces/IRegistry.sol";
import {ILedger} from "../../../src/interfaces/ILedger.sol";
import {IHookEvents} from "../../../src/interfaces/ILoyaltyHook.sol";
import {Vm} from "forge-std/Vm.sol";

contract GasBurnerHook {
    fallback() external {
        while (true) {}
    }
}

/// @notice ADR 0031 / docs/09 mục 3 F1, F2: NET tạm dừng giữa phiên; Loyalty chết khi đóng phiên.
contract NetDeadTest is NetFixture {
    function _ctx(uint256 n) internal view returns (ILedger.Ctx memory) {
        return ILedger.Ctx({refId: keccak256(abi.encode("dead", n)), branchId: b1, actor: address(0xCA5), shiftId: 0});
    }

    function _pauseNet() internal {
        vm.prank(platformAdmin);
        modules.setModuleStatus(NET_ID, IRegistry.ModuleStatus.Paused, "su co");
    }

    function _resumeNet() internal {
        vm.prank(platformAdmin);
        modules.setModuleStatus(NET_ID, IRegistry.ModuleStatus.Active, "xong");
    }

    /// @dev F1: NET dừng → mọi lệnh ghi NET revert, Ledger từ chối bút toán NET; IQR + nạp ví vẫn chạy.
    function test_F1_netPausedMidSession_restOfPlatformLives() public {
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        uint64 id = net.sessionOfDevice(dev1);
        vm.warp(block.timestamp + 5 minutes);
        _pauseNet();

        bytes memory paused =
            abi.encodeWithSelector(IRegistry.ModuleNotActive.selector, NET_ID, IRegistry.ModuleStatus.Paused);
        vm.prank(pc1);
        vm.expectRevert(paused);
        net.heartbeat(dev1);
        vm.prank(pc1);
        vm.expectRevert(paused);
        net.stop(dev1);
        vm.prank(branchManager);
        vm.expectRevert(paused);
        net.stopByStaff(dev1);

        // Poster NET khác (lỗi / bị chiếm) cũng không ghi được tiền NET.
        vm.expectRevert(paused);
        poster.walletSpend(_ctx(1), teo, 1, 1000, 0);

        // IQR và nạp ví vẫn chạy.
        poster.walletSpend(_ctx(2), teo, 2, 20_000, 0);
        _fund(teo, b1, 50_000);
        assertEq(ledger.balanceOf(a, teo), 130_000);

        // Phiên vẫn còn nguyên, chưa bị tính thêm.
        assertEq(net.getSession(id).charged, 0);

        // Mở lại sau 1 giờ: lần tính đầu ≤ 10 phút, phần dừng không bị trừ bù.
        vm.warp(block.timestamp + 1 hours);
        _resumeNet();
        vm.prank(pc1);
        net.heartbeat(dev1);
        assertEq(net.getSession(id).charged, 1666);
        vm.warp(block.timestamp + 1 minutes);
        vm.prank(pc1);
        net.heartbeat(dev1);
        assertEq(net.getSession(id).charged, 1666 + 167); // 167 = 166,67 + phần lẻ 0,67 của lần trước
        assertEq(ledger.balanceOf(a, teo), 130_000 - 1666 - 167);
    }

    /// @dev Máy bị dừng quá lâu thì ai cũng đóng được sau khi NET mở lại; chỉ tính tới lần heartbeat cuối + 1 phút.
    function test_F1_staleAfterResume_chargesLittle() public {
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        _pauseNet();
        vm.warp(block.timestamp + 2 hours);
        vm.prank(stranger);
        vm.expectRevert(); // NET dừng: kể cả closeStale
        net.closeStale(dev1);
        _resumeNet();
        vm.prank(stranger);
        net.closeStale(dev1);
        assertEq(ledger.balanceOf(a, teo), 100_000 - 166);
    }

    function _loyalty(address hook) internal {
        vm.prank(platformAdmin);
        branches.setBranchServices(b1, NET | IQR | LOYALTY);
        vm.prank(platformOwner);
        modules.setAddress(keccak256("hook.loyalty"), hook);
    }

    /// @dev F2: hook Loyalty đốt hết gas → đóng phiên vẫn thành công, có HookFailed.
    function test_F2_loyaltyOutOfGas_sessionStillCloses() public {
        _loyalty(address(new GasBurnerHook()));
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        vm.warp(block.timestamp + 6 minutes);
        vm.expectEmit(false, false, false, false);
        emit IHookEvents.HookFailed(1, NET_ID, address(0), bytes32(0), "");
        vm.prank(pc1);
        net.stop{gas: 3_000_000}(dev1);
        assertEq(net.sessionOfDevice(dev1), 0);
        assertEq(ledger.balanceOf(a, teo), 99_000);
    }

    /// @dev Loyalty `Paused` ở Registry → NET không gọi hook, không phát HookFailed.
    function test_loyaltyModulePaused_hookSkipped() public {
        _loyalty(address(new GasBurnerHook()));
        vm.prank(platformAdmin);
        modules.setModuleStatus(3, IRegistry.ModuleStatus.Paused, "bao tri");
        _fund(teo, b1, 100_000);
        _play(pc1, dev1);
        vm.warp(block.timestamp + 6 minutes);
        vm.recordLogs();
        vm.prank(pc1);
        net.stop(dev1);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        for (uint256 i; i < logs.length; ++i) {
            assertTrue(logs[i].topics[0] != IHookEvents.HookFailed.selector, "khong goi hook khi Loyalty dung");
        }
        assertEq(net.sessionOfDevice(dev1), 0);
    }
}
