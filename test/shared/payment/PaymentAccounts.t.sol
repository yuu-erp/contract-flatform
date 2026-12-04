// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {PausableUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import {StaffFixture} from "../duty/StaffFixture.sol";
import {IAgentUserRegistry} from "../../../src/interfaces/IAgentUserRegistry.sol";
import {ILedger} from "../../../src/interfaces/ILedger.sol";
import {IPaymentAccounts} from "../../../src/interfaces/IPaymentAccounts.sol";
import {IPermission} from "../../../src/interfaces/IPermission.sol";
import {ISalesSettings} from "../../../src/interfaces/ISalesSettings.sol";

/// @notice Nạp tiền qua PaymentAccounts: quyền theo phương thức + ca, người làm và ca do contract xác định,
///         `refId` chống gửi trùng, khách phải là tài khoản đang hoạt động của agent.
contract PaymentAccountsTest is StaffFixture {
    uint8 internal constant CASH = 1;
    uint8 internal constant TRANSFER = 2;
    uint8 internal constant WALLET = 8;
    uint64 internal constant BIT_CASH = 1 << 4;
    uint64 internal constant BIT_TRANSFER = 1 << 5;

    address internal teo = makeAddr("teo");
    address internal counter = makeAddr("counterPc");
    bytes32 internal constant REF1 = keccak256("ref-1");

    function setUp() public override {
        super.setUp();
        vm.prank(agentOwner);
        desk.registerCustomer(
            b1,
            teo,
            "teo",
            IAgentUserRegistry.UserProfile({displayName: "Teo", fullName: "", phone: "", birthday: "", note: ""})
        );
    }

    function _onDuty(uint64 coreMask) internal returns (uint64 shiftId) {
        uint64 p;
        (shiftId, p) = _morning(staff, coreMask);
        vm.prank(staff);
        duty.checkIn(b1, shiftId, p, 0);
    }

    function test_staffCashTopupOnDuty() public {
        vm.prank(staff);
        vm.expectRevert(abi.encodeWithSelector(IPermission.NoPermission.selector, b1, staff, uint8(0), uint8(4)));
        payments.topup(b1, teo, CASH, 50_000, REF1); // chưa vào ca

        uint64 shiftId = _onDuty(BIT_CASH);
        vm.prank(staff);
        bytes32 refId = payments.topup(b1, teo, CASH, 50_000, REF1);
        assertEq(refId, payments.refIdOf(staff, REF1));
        assertEq(ledger.balanceOf(a, teo), 50_000);
        ILedger.Entry memory e = ledger.entryOf(refId);
        assertEq(uint8(e.kind), uint8(ILedger.EntryKind.Topup));
        assertEq(e.customer, teo);
        assertEq(e.branchId, b1);
        assertTrue(shiftId != 0);
    }

    function test_resendSameClientRefDoesNotDoubleCredit() public {
        _onDuty(BIT_CASH);
        vm.startPrank(staff);
        bytes32 refId = payments.topup(b1, teo, CASH, 50_000, REF1);
        vm.expectRevert(abi.encodeWithSelector(ILedger.RefIdUsed.selector, refId));
        payments.topup(b1, teo, CASH, 50_000, REF1);
        vm.stopPrank();
        assertEq(ledger.balanceOf(a, teo), 50_000);
    }

    function test_transferNeedsItsOwnBitAndEnabledMethod() public {
        _onDuty(BIT_CASH);
        vm.prank(staff);
        vm.expectRevert(abi.encodeWithSelector(IPermission.NoPermission.selector, b1, staff, uint8(0), uint8(5)));
        payments.topup(b1, teo, TRANSFER, 10_000, REF1);

        vm.prank(branchManager); // Manager không cần vào ca; chuyển khoản chưa bật ở chi nhánh
        vm.expectRevert(abi.encodeWithSelector(ISalesSettings.MethodNotEnabled.selector, b1, TRANSFER));
        payments.topup(b1, teo, TRANSFER, 10_000, REF1);

        vm.startPrank(agentOwner);
        sales.setAgentPaymentMethods(a, CASH | TRANSFER | WALLET);
        sales.setBranchPaymentMethods(b1, CASH | TRANSFER | WALLET);
        vm.stopPrank();
        vm.prank(branchManager);
        payments.topup(b1, teo, TRANSFER, 10_000, REF1);
        assertEq(ledger.balanceOf(a, teo), 10_000);
    }

    function test_rejectsUnknownCustomerMethodAndZeroRef() public {
        _onDuty(BIT_CASH | BIT_TRANSFER);
        vm.startPrank(staff);
        vm.expectRevert(abi.encodeWithSelector(IPaymentAccounts.CustomerNotActive.selector, a, makeAddr("la")));
        payments.topup(b1, makeAddr("la"), CASH, 1, REF1);
        vm.expectRevert(abi.encodeWithSelector(IPaymentAccounts.UnsupportedMethod.selector, WALLET));
        payments.topup(b1, teo, WALLET, 1, REF1);
        vm.expectRevert(IPaymentAccounts.ZeroClientRef.selector);
        payments.topup(b1, teo, CASH, 1, bytes32(0));
        vm.expectRevert(abi.encodeWithSelector(ILedger.AmountExceedsLimit.selector, PAYMENT_CAP, PAYMENT_CAP + 1));
        payments.topup(b1, teo, CASH, PAYMENT_CAP + 1, REF1);
        vm.stopPrank();
    }

    function test_staffWalletItselfIsNotAPoster() public {
        _onDuty(BIT_CASH);
        vm.prank(staff);
        vm.expectRevert(abi.encodeWithSelector(ILedger.NotPoster.selector, staff, ILedger.EntryKind.Topup));
        ledger.topup(ILedger.Ctx(REF1, b1, staff, 0), teo, CASH, 1);
    }

    function test_viaCounterSessionWalletActorIsStaff() public {
        vm.prank(agentOwner);
        desk.registerCustomer(
            b1,
            staff,
            "nhanvien.lan",
            IAgentUserRegistry.UserProfile({displayName: "Lan", fullName: "", phone: "", birthday: "", note: ""})
        );
        _onDuty(BIT_CASH);
        vm.prank(staff);
        delegate.openSession(a, counter, 8 hours);
        vm.expectEmit(true, true, true, false, address(payments));
        emit IPaymentAccounts.TopupPosted(1, payments.refIdOf(staff, REF1), b1, teo, staff, 0, CASH, 20_000, REF1);
        vm.prank(counter);
        payments.topup(b1, teo, CASH, 20_000, REF1);
        assertEq(ledger.balanceOf(a, teo), 20_000);
    }

    function test_whenPaused() public {
        vm.prank(platformOwner);
        access.pause();
        vm.prank(agentOwner);
        vm.expectRevert(PausableUpgradeable.EnforcedPause.selector);
        payments.topup(b1, teo, CASH, 1, REF1);
    }
}
