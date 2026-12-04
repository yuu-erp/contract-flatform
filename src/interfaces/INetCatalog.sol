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
    }

    error ZeroAddress();
    error NotSessions(address caller);
    error InvalidName();
    error InvalidPrice();
    error InvalidWindow();
    error TooManyZones(uint64 branchId);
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
    function addStation(uint64 deviceId, uint64 zoneId, string calldata label) external;
    function moveStation(uint64 deviceId, uint64 zoneId) external;
    /// @notice Idle ⇄ Maintenance (quyền NET 4), Idle ⇄ Reserved (quyền NET 3), Idle/Maintenance → Retired và
    ///         Retired → Idle (quyền NET 5; kích hoạt lại cần thiết bị Active ở Resource). Không đổi khi máy đang có phiên.
    function setStationState(uint64 deviceId, StationState state) external;
    /// @notice Chỉ NetSessions.
    function setInUse(uint64 deviceId, bool inUse) external;

    function getZone(uint64 zoneId) external view returns (Zone memory);
    function windowsOf(uint64 zoneId) external view returns (Window[] memory);
    function zonesOf(uint64 branchId) external view returns (uint64[] memory);
    function getStation(uint64 deviceId) external view returns (Station memory);
    function stationsOf(uint64 branchId, uint256 offset, uint256 limit) external view returns (uint64[] memory);
    /// @notice Chi nhánh, khu, trạng thái, đang có phiên không (NetSessions đọc một lần).
    function stationInfo(uint64 deviceId)
        external
        view
        returns (uint64 branchId, uint64 zoneId, StationState state, bool inUse);
    /// @notice Giá / giờ của máy tại thời điểm `timestamp` (khung giờ địa phương chi nhánh, không có thì giá khu).
    function priceAt(uint64 deviceId, uint256 timestamp) external view returns (uint128);
}
