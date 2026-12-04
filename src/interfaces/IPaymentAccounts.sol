// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

/// @title IPaymentAccounts
/// @notice T2 "tiền thật vào đâu" (docs/02 mục 3, ADR 0031): poster thanh toán duy nhất được ghi `Topup` vào Ledger.
///         Nhân viên nạp xu cho khách: kiểm `Permission.can()` (đang trực, vị trí có quyền), người làm và ca do contract
///         tự xác định, `refId` do contract tự sinh. Ca két / tài khoản nhận tiền: làm sau (docs/modules/shared-payment.md).
interface IPaymentAccounts {
    error ZeroAddress();
    error ZeroClientRef();
    error CustomerNotActive(uint64 agentId, address customer);
    error UnsupportedMethod(uint8 method);

    /// @notice Một lần nạp đã ghi. `refId` = khoá bút toán ở Ledger; `clientRef` do client tạo để gửi lại không bị trùng.
    event TopupPosted(
        uint8 indexed version,
        bytes32 indexed refId,
        uint64 indexed branchId,
        address customer,
        address actor,
        uint64 shiftId,
        uint8 method,
        uint128 amount,
        bytes32 clientRef
    );

    function PERM_CASH_TOPUP() external view returns (uint8);
    function PERM_CONFIRM_TRANSFER() external view returns (uint8);

    /// @notice Nạp `amount` xu cho `customer` (tài khoản đang hoạt động của agent sở hữu `branchId`) bằng tiền thật đã
    ///         nhận. `method` = SalesSettings.CASH (quyền bit 4) hoặc TRANSFER / CARD (quyền bit 5).
    ///         Gửi lại cùng `clientRef` (khác 0) thì revert `RefIdUsed` ở Ledger: không nạp hai lần.
    function topup(uint64 branchId, address customer, uint8 method, uint128 amount, bytes32 clientRef)
        external
        returns (bytes32 refId);

    /// @notice `refId` mà `topup` sẽ dùng cho (`actor`, `clientRef`), để client tra bút toán / kiểm đã gửi chưa.
    function refIdOf(address actor, bytes32 clientRef) external view returns (bytes32);
}
