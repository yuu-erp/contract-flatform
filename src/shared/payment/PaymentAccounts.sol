// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {PlatformAccessed} from "../../kernel/access/PlatformAccessed.sol";
import {IPaymentAccounts} from "../../interfaces/IPaymentAccounts.sol";
import {IAgentUserRegistry} from "../../interfaces/IAgentUserRegistry.sol";
import {IBranchRegistry} from "../../interfaces/IBranchRegistry.sol";
import {IDelegateRegistry} from "../../interfaces/IDelegateRegistry.sol";
import {IDuty} from "../../interfaces/IDuty.sol";
import {ILedger} from "../../interfaces/ILedger.sol";
import {IPermission} from "../../interfaces/IPermission.sol";

/// @title PaymentAccounts
/// @notice T2 poster thanh toán (ADR 0031): tiền chỉ vào ví khách qua đây. Giấy phép Ledger cấp cho contract này
///         (`setPoster(this, 0, Topup, trần)`), không cấp cho ví cá nhân (docs/07 mục 5).
///         Người làm = `DelegateRegistry.resolve(msg.sender)`; ca = phiên trực đang mở (Manager / Owner: 0).
contract PaymentAccounts is PlatformAccessed, IPaymentAccounts {
    uint8 public constant EVENT_VERSION = 1;
    /// @dev Danh mục quyền nền tảng (docs/modules/shared-permission-duty.md mục 1).
    uint8 public constant PERM_CASH_TOPUP = 4;
    uint8 public constant PERM_CONFIRM_TRANSFER = 5;
    /// @dev = SalesSettings.CASH / TRANSFER / CARD.
    uint8 private constant CASH = 1;
    uint8 private constant TRANSFER = 2;
    uint8 private constant CARD = 4;

    /// @custom:storage-location erc7201:metaplatform.shared.payment.accounts
    struct PaymentStorage {
        IBranchRegistry branches;
        IPermission permission;
        IDuty duty;
        IDelegateRegistry delegate;
        IAgentUserRegistry users;
        ILedger ledger;
    }

    // keccak256(abi.encode(uint256(keccak256("metaplatform.shared.payment.accounts")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 private constant PAYMENT_STORAGE_SLOT = 0xfe7cd138ceb1a59163f06a74d4fd94870ddde8dc1e83ab437f19793f78a3d100;

    function _s() private pure returns (PaymentStorage storage $) {
        assembly {
            $.slot := PAYMENT_STORAGE_SLOT
        }
    }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        address access_,
        address branches_,
        address permission_,
        address duty_,
        address delegate_,
        address users_,
        address ledger_
    ) external initializer {
        __PlatformAccessed_init(access_);
        if (
            branches_ == address(0) || permission_ == address(0) || duty_ == address(0) || delegate_ == address(0)
                || users_ == address(0) || ledger_ == address(0)
        ) revert ZeroAddress();
        PaymentStorage storage $ = _s();
        $.branches = IBranchRegistry(branches_);
        $.permission = IPermission(permission_);
        $.duty = IDuty(duty_);
        $.delegate = IDelegateRegistry(delegate_);
        $.users = IAgentUserRegistry(users_);
        $.ledger = ILedger(ledger_);
    }

    function topup(uint64 branchId, address customer, uint8 method, uint128 amount, bytes32 clientRef)
        external
        whenNotPaused
        returns (bytes32 refId)
    {
        if (clientRef == bytes32(0)) revert ZeroClientRef();
        ILedger.Ctx memory ctx = _authorize(branchId, customer, _permOf(method));
        refId = refIdOf(ctx.actor, clientRef);
        ctx.refId = refId;
        _s().ledger.topup(ctx, customer, method, amount);
        emit TopupPosted(EVENT_VERSION, refId, branchId, customer, ctx.actor, ctx.shiftId, method, amount, clientRef);
    }

    function refIdOf(address actor, bytes32 clientRef) public view returns (bytes32) {
        return keccak256(abi.encode(block.chainid, address(this), actor, clientRef));
    }

    /// @dev Quyền nền tảng theo phương thức: tiền mặt → bit 4; chuyển khoản / thẻ → bit 5.
    function _permOf(uint8 method) private pure returns (uint8) {
        if (method == CASH) return PERM_CASH_TOPUP;
        if (method == TRANSFER || method == CARD) return PERM_CONFIRM_TRANSFER;
        revert UnsupportedMethod(method);
    }

    /// @dev Quy người gọi về tài khoản thật, kiểm quyền và khách đang hoạt động; ca = phiên trực đang mở (không có: 0).
    function _authorize(uint64 branchId, address customer, uint8 perm) private view returns (ILedger.Ctx memory ctx) {
        PaymentStorage storage $ = _s();
        uint64 agentId = $.branches.getBranch(branchId).agentId;
        address actor = $.delegate.resolve(agentId, msg.sender);
        $.permission.requirePermission(branchId, actor, 0, perm);
        if (!$.users.isActive(agentId, customer)) revert CustomerNotActive(agentId, customer);
        (bool onDuty, IDuty.Session memory s) = $.duty.activeSessionOf(branchId, actor);
        ctx = ILedger.Ctx(bytes32(0), branchId, actor, onDuty ? s.shiftId : 0);
    }
}
