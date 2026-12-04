// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

/// @title INetSessions
/// @notice Module NET (T3): "máy này đang có ai chơi, từ khi nào, đã tính tiền tới đâu?". Phiên chơi trả trước bằng ví xu,
///         tính tiền theo phút qua Ledger. Đặc tả: docs/modules/net.md mục 6.
interface INetSessions {
    enum CloseReason {
        None,
        Customer, // khách đăng xuất trên máy
        Staff, // nhân viên tắt máy
        OutOfBalance, // hết tiền
        Stale // máy mất kết nối
    }

    /// @notice Phiên đang mở (xoá khi đóng; phiên đã đóng nằm ở FullDB `net_sessions` + event).
    struct Session {
        uint64 deviceId;
        uint64 branchId;
        uint64 agentId;
        address account;
        uint64 startedAt;
        uint64 chargedUntil; // đã tính tiền tới thời điểm này (giây)
        uint64 lastBeat;
        uint32 seq; // số lần trừ ví (refId = keccak(sessionId, seq))
        uint128 charged; // tổng đã trừ
        uint8 rem; // phần lẻ chưa thu, đơn vị xu/60 (< 60)
        uint32 chargedMinutes; // tổng số phút đã tính tiền (ADR 0037; cùng slot với `charged`)
    }

    /// @notice Bản ghi FullDB của phiên đã đóng. Chỉ nối thêm trường vào cuối.
    struct SessionRecord {
        uint8 version;
        uint64 sessionId;
        uint64 agentId;
        uint64 branchId;
        uint64 deviceId;
        address account;
        uint64 startedAt;
        uint64 endedAt;
        uint128 charged;
        CloseReason reason;
        uint64 chargedSeconds; // số giây đã tính tiền (ADR 0037; bản ghi cũ không có trường này)
    }

    error ZeroAddress();
    error NotStationOf(uint64 deviceId, address caller);
    error StationNotIdle(uint64 deviceId);
    error ZoneInactive(uint64 zoneId);
    error UserNotActive(uint64 agentId, address account);
    error AccountBusy(uint64 agentId, address account, uint64 sessionId);
    error NoSession(uint64 deviceId);
    error NotStale(uint64 deviceId);
    error InsufficientBalance(uint128 balance, uint128 needed);
    error WrongBranch(uint64 expected, uint64 actual);
    error InvalidSignature();
    error SignatureExpired(uint256 deadline);
    error NotNetEntry(bytes32 refId);

    event SessionOpened(
        uint8 version,
        uint64 indexed sessionId,
        uint64 indexed branchId,
        uint64 indexed deviceId,
        address account,
        bool byStaff,
        address by
    );
    event Charged(uint8 version, uint64 indexed sessionId, bytes32 refId, uint32 minutes_, uint128 amount);
    event SessionMoved(uint8 version, uint64 indexed sessionId, uint64 fromDevice, uint64 toDevice, address by);
    event SessionClosed(
        uint8 version,
        uint64 indexed sessionId,
        uint64 indexed branchId,
        uint64 indexed deviceId,
        address account,
        CloseReason reason,
        uint64 durationSec,
        uint128 charged,
        address by
    );
    event SessionRefunded(uint8 version, bytes32 indexed chargeRefId, uint128 amount, address by);

    function MODULE_ID() external view returns (uint8);
    function MAX_CHUNK() external view returns (uint64);
    function STALE() external view returns (uint64);

    /// @notice Gửi bởi khoá máy trạm (Resource). `signature`: EIP-712 `PlayOn` của địa chỉ đăng nhập / ví phiên của khách.
    function startByCustomer(uint64 deviceId, address account, uint256 deadline, bytes calldata signature) external;
    /// @notice Nhân viên quyền NET 0 mở máy hộ (khách ở quầy).
    function startByStaff(uint64 deviceId, address account) external;
    /// @notice Khoá máy trạm gửi định kỳ: tính tiền phần đã chơi (≤ MAX_CHUNK), hết tiền thì đóng.
    function heartbeat(uint64 deviceId) external;
    /// @notice Khoá máy trạm: khách đăng xuất.
    function stop(uint64 deviceId) external;
    /// @notice Nhân viên quyền NET 1 tắt máy.
    function stopByStaff(uint64 deviceId) external;
    /// @notice Ai cũng gọi được khi máy im quá `STALE`: đóng, chỉ tính tới lần heartbeat cuối + 1 phút.
    function closeStale(uint64 deviceId) external;
    /// @notice Nhân viên quyền NET 2 chuyển khách sang máy khác cùng chi nhánh (tính tiền máy cũ trước).
    function move(uint64 fromDevice, uint64 toDevice) external;
    /// @notice Manager (quyền NET 7) hoàn một lần trừ của NET. Trần do Ledger kiểm.
    function refund(bytes32 chargeRefId, uint128 amount, string calldata reason) external;

    function sessionOfDevice(uint64 deviceId) external view returns (uint64);
    function sessionOfAccount(uint64 agentId, address account) external view returns (uint64);
    function getSession(uint64 sessionId) external view returns (Session memory);
    function nonceOf(uint64 agentId, address account) external view returns (uint64);
    function domainSeparator() external view returns (bytes32);
}
