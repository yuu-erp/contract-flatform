// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

/// @title INetActivity
/// @notice Module NET (T3): "máy nào đang bật, đang chạy ứng dụng gì; máy nào cài ứng dụng nào?" (ADR 0037).
///         Storage chỉ giữ trạng thái sống (hiện diện máy, lần chạy đang mở, ứng dụng đang cài) và danh mục ứng dụng.
///         Lịch sử: FullDB `net_app_runs` (lần chạy đã đóng), `net_uptime` (đợt máy bật) + event. Thống kê do client /
///         indexer cộng từ đó. Đặc tả: docs/modules/net.md mục 12.
interface INetActivity {
    enum AppKind {
        None,
        Game,
        App
    }

    /// @notice Lý do một lần chạy ứng dụng kết thúc.
    enum RunEnd {
        None,
        Closed, // máy báo đóng ứng dụng
        Shutdown, // máy tắt
        Stale // máy im quá PRESENCE_TTL (đóng ở lần thấy cuối)
    }

    /// @notice Lý do một đợt máy bật kết thúc.
    enum OfflineReason {
        None,
        Shutdown, // máy báo tắt
        Stale // máy im quá PRESENCE_TTL
    }

    /// @notice Ứng dụng trong danh mục của chi nhánh. Tên duy nhất trong chi nhánh (so khớp đúng byte).
    struct App {
        uint64 branchId;
        uint64 createdAt;
        uint32 installs; // số máy đang cài (trạng thái sống)
        AppKind kind;
        bool active;
        string name;
        string category;
        string publisher;
    }

    /// @notice Hiện diện của máy. `onlineSince = 0`: đang tắt. `lastSeen`: lần cuối máy gửi giao dịch tới NetActivity.
    struct Presence {
        uint64 onlineSince;
        uint64 lastSeen;
    }

    /// @notice Hiện diện đã tính cho người đọc: `lastSeen` gộp cả `NetSessions.heartbeat`; `online` = đang bật và
    ///         chưa im quá PRESENCE_TTL; `runs` = số ứng dụng đang chạy.
    struct PresenceView {
        bool online;
        uint64 onlineSince;
        uint64 lastSeen;
        uint32 runs;
    }

    /// @notice Lần chạy ứng dụng đang mở (xoá khi đóng). `sessionId`/`account` = phiên NET trên máy lúc mở (0 nếu không có).
    struct Run {
        uint64 deviceId;
        uint64 appId;
        uint64 sessionId;
        uint64 startedAt;
        address account;
    }

    /// @notice Bản ghi FullDB `net_app_runs`. Chỉ nối thêm trường vào cuối.
    struct RunRecord {
        uint8 version;
        uint64 runId;
        uint64 agentId;
        uint64 branchId;
        uint64 deviceId;
        uint64 appId;
        uint64 sessionId;
        address account;
        uint64 startedAt;
        uint64 endedAt;
        RunEnd reason;
    }

    /// @notice Bản ghi FullDB `net_uptime`. Chỉ nối thêm trường vào cuối.
    struct UptimeRecord {
        uint8 version;
        uint64 agentId;
        uint64 branchId;
        uint64 deviceId;
        uint64 onlineSince;
        uint64 offlineAt;
        OfflineReason reason;
    }

    error ZeroAddress();
    error NotStationOf(uint64 deviceId, address caller);
    error StationRetired(uint64 deviceId);
    error NotOnline(uint64 deviceId);
    error NotStale(uint64 deviceId);
    error InvalidName();
    error InvalidKind();
    error TooManyApps(uint64 branchId);
    error TooManyInstalled(uint64 deviceId);
    error TooManyRuns(uint64 deviceId);
    error BatchTooLarge(uint256 max);
    error UnknownApp(uint64 appId);
    error AppExists(uint64 branchId, uint64 appId);
    error AppInactive(uint64 appId);
    error WrongBranch(uint64 expected, uint64 actual);
    error NotInstalled(uint64 deviceId, uint64 appId);
    error AppRunning(uint64 deviceId, uint64 appId, uint64 runId);
    error NoRun(uint64 deviceId, uint64 appId);

    event AppSet(
        uint8 version,
        uint64 indexed branchId,
        uint64 indexed appId,
        AppKind kind,
        bool active,
        string name,
        string category,
        string publisher,
        address by
    );
    event AppInstalled(uint8 version, uint64 indexed deviceId, uint64 indexed appId, bool installed);
    event StationOnline(uint8 version, uint64 indexed branchId, uint64 indexed deviceId, uint64 at);
    event StationOffline(
        uint8 version,
        uint64 indexed branchId,
        uint64 indexed deviceId,
        uint64 onlineSince,
        uint64 at,
        OfflineReason reason
    );
    event AppStarted(
        uint8 version,
        uint64 indexed runId,
        uint64 indexed branchId,
        uint64 indexed deviceId,
        uint64 appId,
        uint64 sessionId,
        address account
    );
    event AppStopped(
        uint8 version,
        uint64 indexed runId,
        uint64 indexed branchId,
        uint64 indexed deviceId,
        uint64 appId,
        uint64 startedAt,
        uint64 endedAt,
        RunEnd reason
    );

    function MODULE_ID() external view returns (uint8);
    function PRESENCE_TTL() external view returns (uint64);

    // ─── Khoá máy trạm (Resource) ───────────────────────────────────────

    /// @notice Máy báo còn sống khi không có phiên (đang có phiên thì `NetSessions.heartbeat` đã đủ).
    ///         Máy đang tắt hoặc đã im quá PRESENCE_TTL thì đợt cũ đóng (Stale) và mở đợt bật mới.
    function ping(uint64 deviceId) external;
    /// @notice Máy báo tắt: đóng mọi ứng dụng đang chạy (Shutdown) và đợt bật hiện tại.
    function shutdown(uint64 deviceId) external;
    /// @notice Máy khai ứng dụng nó thấy vào danh mục chi nhánh. Đã có tên này thì trả id cũ (không sửa).
    function registerApp(
        uint64 deviceId,
        AppKind kind,
        string calldata name,
        string calldata category,
        string calldata publisher
    ) external returns (uint64 appId);
    /// @notice Đồng bộ ứng dụng cài trên máy. Bỏ qua phần tử đã đúng trạng thái; gỡ ứng dụng đang chạy thì revert.
    function setInstalled(uint64 deviceId, uint64[] calldata add, uint64[] calldata remove) external;
    /// @notice Máy báo mở ứng dụng (đã cài, đang dùng, chưa chạy trên máy này).
    function appStarted(uint64 deviceId, uint64 appId) external returns (uint64 runId);
    /// @notice Máy báo đóng ứng dụng. Nếu lần chạy vừa bị đóng do máy im quá lâu thì không làm gì.
    function appStopped(uint64 deviceId, uint64 appId) external;

    // ─── Ai cũng gọi ────────────────────────────────────────────────────

    /// @notice Máy đang bật nhưng im quá PRESENCE_TTL: đóng ứng dụng và đợt bật ở lần thấy cuối.
    function closeStale(uint64 deviceId) external;

    // ─── Manager (quyền NET 5) ──────────────────────────────────────────

    function createApp(
        uint64 branchId,
        AppKind kind,
        string calldata name,
        string calldata category,
        string calldata publisher
    ) external returns (uint64 appId);
    function updateApp(uint64 appId, AppKind kind, string calldata category, string calldata publisher) external;
    /// @notice Tắt ứng dụng: không cài mới, không mở mới được; lần chạy đang mở và máy đã cài giữ nguyên.
    function setAppActive(uint64 appId, bool active) external;

    // ─── Đọc ────────────────────────────────────────────────────────────

    function presenceOf(uint64 deviceId) external view returns (PresenceView memory);
    /// @notice Tối đa MAX_PAGE máy một lần.
    function presenceBatch(uint64[] calldata deviceIds) external view returns (PresenceView[] memory);
    function runsOf(uint64 deviceId) external view returns (uint64[] memory);
    function getRun(uint64 runId) external view returns (Run memory);
    function runOfApp(uint64 deviceId, uint64 appId) external view returns (uint64);
    function getApp(uint64 appId) external view returns (App memory);
    function appIdByName(uint64 branchId, string calldata name) external view returns (uint64);
    function appCountOf(uint64 branchId) external view returns (uint256);
    function appsOf(uint64 branchId, uint256 offset, uint256 limit) external view returns (uint64[] memory);
    function installedCountOf(uint64 deviceId) external view returns (uint256);
    function installedOf(uint64 deviceId, uint256 offset, uint256 limit) external view returns (uint64[] memory);
    function isInstalled(uint64 deviceId, uint64 appId) external view returns (bool);
}
