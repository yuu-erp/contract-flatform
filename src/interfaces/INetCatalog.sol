// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

/// @title INetCatalog
/// @notice Module NET (T3): "máy nào thuộc khu nào, giá bao nhiêu lúc này?". Khu, giá theo khung giờ, máy ↔ khu,
///         trạng thái máy. Định danh và khoá ký của máy nằm ở `Resource` (T2). Đặc tả: docs/modules/net.md mục 5.
interface INetCatalog {
    enum StationState {
        None,
        Idle,
        Reserved,
        Maintenance,
        Retired // ngừng dùng (ADR 0037); kích hoạt lại về Idle
    }

    struct Zone {
        uint64 branchId;
        bool active;
        uint128 pricePerHour; // xu / giờ, đã gồm thuế
        string name;
        uint64 planId; // mức giá gắn cho khu (0 = dùng giá + khung của chính khu)
    }

    /// @notice Mức giá của chi nhánh (giá gốc + khung giờ), gắn cho nhiều khu qua `setZonePlan`.
    struct PricePlan {
        uint64 branchId;
        uint128 pricePerHour; // xu / giờ, đã gồm thuế
        string name;
    }

    /// @notice Giá riêng trong khung `[startMin, endMin)` theo giờ địa phương chi nhánh; `endMin <= startMin` = qua đêm.
    struct Window {
        uint16 startMin;
        uint16 endMin;
        uint128 pricePerHour;
    }

    struct Station {
        uint64 zoneId;
        StationState state;
        bool inUse; // có phiên chơi (chỉ NetSessions đổi)
        string label;
        uint64 addedAt; // thời điểm thêm máy (ADR 0037; máy thêm trước bản này = 0)
        uint64 stateAt; // lần đổi `state` gần nhất (0 = chưa đổi từ khi thêm)
        bytes32 pcId; // định danh phần cứng (MAC → bytes32, xem docs/modules/net.md); 0 = chưa gắn
    }

    error ZeroAddress();
    error NotSessions(address caller);
    error InvalidName();
    error InvalidPrice();
    error InvalidWindow();
    error TooManyZones(uint64 branchId);
    error TooManyPlans(uint64 branchId);
    error UnknownPlan(uint64 planId);
    error PcIdTaken(bytes32 pcId, uint64 deviceId);
    error TooManyStations(uint64 branchId);
    error UnknownZone(uint64 zoneId);
    error ZoneInactive(uint64 zoneId);
    error UnknownStation(uint64 deviceId);
    error StationExists(uint64 deviceId);
    error StationInUse(uint64 deviceId);
    error InvalidDevice(uint64 deviceId);
    error WrongBranch(uint64 expected, uint64 actual);
    error InvalidState(StationState from, StationState to);

    event SessionsSet(uint8 version, address indexed sessions);
    event ZoneSet(
        uint8 version,
        uint64 indexed branchId,
        uint64 indexed zoneId,
        uint128 pricePerHour,
        bool active,
        string name,
        address by
    );
    event PlanSet(
        uint8 version, uint64 indexed branchId, uint64 indexed planId, uint128 pricePerHour, string name, address by
    );
    event PlanWindowsSet(uint8 version, uint64 indexed planId, Window[] windows, address by);
    event ZonePlanSet(uint8 version, uint64 indexed zoneId, uint64 indexed planId, address by);
    event StationPcSet(uint8 version, uint64 indexed deviceId, bytes32 indexed pcId, address by);
    event ZoneWindowsSet(uint8 version, uint64 indexed zoneId, Window[] windows, address by);
    event StationSet(
        uint8 version,
        uint64 indexed branchId,
        uint64 indexed deviceId,
        uint64 zoneId,
        StationState state,
        string label,
        address by
    );
    event StationInUseSet(uint8 version, uint64 indexed deviceId, bool inUse);

    function MODULE_ID() external view returns (uint8);

    function setSessions(address sessions_) external;
    function createZone(uint64 branchId, string calldata name, uint128 pricePerHour) external returns (uint64 zoneId);
    function setZonePrice(uint64 zoneId, uint128 pricePerHour) external;
    function setZoneWindows(uint64 zoneId, Window[] calldata windows) external;
    function setZoneActive(uint64 zoneId, bool active) external;
    /// @notice Mức giá (quyền NET 6): tối đa 16 / chi nhánh, mỗi mức tối đa 4 khung giờ.
    function createPlan(uint64 branchId, string calldata name, uint128 pricePerHour, Window[] calldata windows)
        external
        returns (uint64 planId);
    function updatePlan(uint64 planId, string calldata name, uint128 pricePerHour, Window[] calldata windows) external;
    /// @notice Gắn mức giá cho khu (quyền NET 6); `planId = 0` bỏ gắn, khu về giá + khung riêng.
    function setZonePlan(uint64 zoneId, uint64 planId) external;
    /// @notice Thêm máy vào khu (quyền NET 5). `pcId` (≠ 0) duy nhất toàn hệ; 0 = chưa gắn.
    function addStation(uint64 deviceId, uint64 zoneId, string calldata label, bytes32 pcId) external;
    /// @notice Đổi / gỡ pcId của máy (thay card mạng). Quyền NET 5.
    function setStationPc(uint64 deviceId, bytes32 pcId) external;
    function moveStation(uint64 deviceId, uint64 zoneId) external;
    /// @notice Idle ⇄ Maintenance (quyền NET 4), Idle ⇄ Reserved (quyền NET 3), Idle/Maintenance → Retired và
    ///         Retired → Idle (quyền NET 5; kích hoạt lại cần thiết bị Active ở Resource). Không đổi khi máy đang có phiên.
    function setStationState(uint64 deviceId, StationState state) external;
    /// @notice Chỉ NetSessions.
    function setInUse(uint64 deviceId, bool inUse) external;

    function getZone(uint64 zoneId) external view returns (Zone memory);
    function windowsOf(uint64 zoneId) external view returns (Window[] memory);
    function zonesOf(uint64 branchId) external view returns (uint64[] memory);
    function getPlan(uint64 planId) external view returns (PricePlan memory);
    function planWindowsOf(uint64 planId) external view returns (Window[] memory);
    function plansOf(uint64 branchId) external view returns (uint64[] memory);
    /// @notice Máy theo pcId (0 = không có).
    function stationOfPc(bytes32 pcId) external view returns (uint64 deviceId);
    function getStation(uint64 deviceId) external view returns (Station memory);
    function stationsOf(uint64 branchId, uint256 offset, uint256 limit) external view returns (uint64[] memory);
    /// @notice Chi nhánh, khu, trạng thái, đang có phiên không (NetSessions đọc một lần).
    function stationInfo(uint64 deviceId)
        external
        view
        returns (uint64 branchId, uint64 zoneId, StationState state, bool inUse);
    /// @notice Giá / giờ của máy tại thời điểm `timestamp` (khung giờ địa phương chi nhánh, không có thì giá gốc).
    ///         Khu có mức giá thì dùng giá + khung của mức giá, không thì của chính khu.
    function priceAt(uint64 deviceId, uint256 timestamp) external view returns (uint128);
}
