// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {PlatformAccessed} from "../../kernel/access/PlatformAccessed.sol";
import {INetCatalog} from "../../interfaces/INetCatalog.sol";
import {IBranchRegistry} from "../../interfaces/IBranchRegistry.sol";
import {IPermission} from "../../interfaces/IPermission.sol";
import {IDelegateRegistry} from "../../interfaces/IDelegateRegistry.sol";
import {IResource} from "../../interfaces/IResource.sol";

/// @title NetCatalog
/// @notice Module NET: khu, giá theo khung giờ, máy ↔ khu, trạng thái máy. Xem `INetCatalog`, docs/modules/net.md.
///         Mọi hàm ghi: `requireWritable(branch, 1)` (cầu dao module) rồi `Permission.requirePermission(..., 1, bit)`.
contract NetCatalog is PlatformAccessed, INetCatalog {
    uint8 public constant EVENT_VERSION = 1;
    uint8 public constant MODULE_ID = 1;
    uint16 private constant SERVICE_BIT = 1; // = 1 << (MODULE_ID - 1)
    uint256 public constant MAX_ZONES = 16;
    uint256 public constant MAX_STATIONS = 256;
    uint256 public constant MAX_WINDOWS = 4;
    uint256 public constant MAX_NAME = 32;
    uint256 public constant MAX_PAGE = 100;

    // Bit quyền NET (docs/modules/net.md mục 2).
    uint8 public constant PERM_RESERVE = 3;
    uint8 public constant PERM_MAINTENANCE = 4;
    uint8 public constant PERM_STATIONS = 5;
    uint8 public constant PERM_PRICE = 6;

    /// @custom:storage-location erc7201:metaplatform.modules.net.catalog
    struct CatalogStorage {
        IBranchRegistry branches;
        IPermission permission;
        IDelegateRegistry delegate;
        IResource resource;
        address sessions;
        uint64 zoneCount;
        mapping(uint64 => Zone) zones;
        mapping(uint64 => Window[]) windows;
        mapping(uint64 => uint64[]) zonesOf; // branchId → zoneIds
        mapping(uint64 => Station) stations; // deviceId → máy
        mapping(uint64 => uint64[]) stationsOf; // branchId → deviceIds
    }

    // keccak256(abi.encode(uint256(keccak256("metaplatform.modules.net.catalog")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 private constant CATALOG_STORAGE_SLOT = 0x14b9d35b869f88833f88f523c65d208e3b72bf67048525f85158588bc2c24c00;

    function _s() private pure returns (CatalogStorage storage $) {
        assembly {
            $.slot := CATALOG_STORAGE_SLOT
        }
    }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address access_, address branches_, address permission_, address delegate_, address resource_)
        external
        initializer
    {
        __PlatformAccessed_init(access_);
        if (branches_ == address(0) || permission_ == address(0) || delegate_ == address(0) || resource_ == address(0)) revert ZeroAddress();
        CatalogStorage storage $ = _s();
        $.branches = IBranchRegistry(branches_);
        $.permission = IPermission(permission_);
        $.delegate = IDelegateRegistry(delegate_);
        $.resource = IResource(resource_);
    }

    /// @notice Nối NetSessions (deploy sau NetCatalog). Chỉ PLATFORM_OWNER.
    function setSessions(address sessions_) external onlyPlatformOwner {
        if (sessions_ == address(0)) revert ZeroAddress();
        _s().sessions = sessions_;
        emit SessionsSet(EVENT_VERSION, sessions_);
    }

    function sessions() external view returns (address) {
        return _s().sessions;
    }

    // ─── Khu ────────────────────────────────────────────────────────────

    function createZone(uint64 branchId, string calldata name, uint128 pricePerHour)
        external
        whenNotPaused
        returns (uint64 zoneId)
    {
        address actor = _authorize(branchId, PERM_STATIONS);
        _checkName(name);
        if (pricePerHour == 0) revert InvalidPrice();
        CatalogStorage storage $ = _s();
        uint64[] storage list = $.zonesOf[branchId];
        if (list.length >= MAX_ZONES) revert TooManyZones(branchId);
        zoneId = ++$.zoneCount;
        $.zones[zoneId] = Zone({branchId: branchId, active: true, pricePerHour: pricePerHour, name: name});
        list.push(zoneId);
        emit ZoneSet(EVENT_VERSION, branchId, zoneId, pricePerHour, true, name, actor);
    }

    function setZonePrice(uint64 zoneId, uint128 pricePerHour) external whenNotPaused {
        Zone storage z = _zone(zoneId);
        address actor = _authorize(z.branchId, PERM_PRICE);
        if (pricePerHour == 0) revert InvalidPrice();
        z.pricePerHour = pricePerHour;
        emit ZoneSet(EVENT_VERSION, z.branchId, zoneId, pricePerHour, z.active, z.name, actor);
    }

    /// @notice Thay toàn bộ khung giá của khu (tối đa 4; khung trước khớp trước).
    function setZoneWindows(uint64 zoneId, Window[] calldata ws) external whenNotPaused {
        Zone storage z = _zone(zoneId);
        address actor = _authorize(z.branchId, PERM_PRICE);
        if (ws.length > MAX_WINDOWS) revert InvalidWindow();
        Window[] storage dst = _s().windows[zoneId];
        while (dst.length != 0) dst.pop();
        for (uint256 i; i < ws.length; ++i) {
            Window calldata w = ws[i];
            if (w.startMin >= 1440 || w.endMin >= 1440 || w.startMin == w.endMin || w.pricePerHour == 0) {
                revert InvalidWindow();
            }
            dst.push(w);
        }
        emit ZoneWindowsSet(EVENT_VERSION, zoneId, ws, actor);
    }

    function setZoneActive(uint64 zoneId, bool active) external whenNotPaused {
        Zone storage z = _zone(zoneId);
        address actor = _authorize(z.branchId, PERM_STATIONS);
        z.active = active;
        emit ZoneSet(EVENT_VERSION, z.branchId, zoneId, z.pricePerHour, active, z.name, actor);
    }

    // ─── Máy ────────────────────────────────────────────────────────────

    function addStation(uint64 deviceId, uint64 zoneId, string calldata label) external whenNotPaused {
        Zone storage z = _zone(zoneId);
        address actor = _authorize(z.branchId, PERM_STATIONS);
        if (!z.active) revert ZoneInactive(zoneId);
        _checkName(label);
        CatalogStorage storage $ = _s();
        if ($.stations[deviceId].zoneId != 0) revert StationExists(deviceId);
        IResource.Device memory d = $.resource.getDevice(deviceId);
        if (d.status != IResource.Status.Active || d.moduleId != MODULE_ID) revert InvalidDevice(deviceId);
        if (d.branchId != z.branchId) revert WrongBranch(z.branchId, d.branchId);
        uint64[] storage list = $.stationsOf[z.branchId];
        if (list.length >= MAX_STATIONS) revert TooManyStations(z.branchId);
        $.stations[deviceId] = Station({
            zoneId: zoneId,
            state: StationState.Idle,
            inUse: false,
            label: label,
            addedAt: uint64(block.timestamp),
            stateAt: 0
        });
        list.push(deviceId);
        emit StationSet(EVENT_VERSION, z.branchId, deviceId, zoneId, StationState.Idle, label, actor);
    }

    function moveStation(uint64 deviceId, uint64 zoneId) external whenNotPaused {
        Station storage st = _station(deviceId);
        Zone storage from = _s().zones[st.zoneId];
        Zone storage to = _zone(zoneId);
        if (to.branchId != from.branchId) revert WrongBranch(from.branchId, to.branchId);
        if (!to.active) revert ZoneInactive(zoneId);
        address actor = _authorize(from.branchId, PERM_STATIONS);
        if (st.inUse) revert StationInUse(deviceId);
        st.zoneId = zoneId;
        emit StationSet(EVENT_VERSION, from.branchId, deviceId, zoneId, st.state, st.label, actor);
    }

    function setStationState(uint64 deviceId, StationState state) external whenNotPaused {
        Station storage st = _station(deviceId);
        uint64 branchId = _s().zones[st.zoneId].branchId;
        StationState from = st.state;
        uint8 perm;
        if (
            (from == StationState.Idle && state == StationState.Maintenance)
                || (from == StationState.Maintenance && state == StationState.Idle)
        ) {
            perm = PERM_MAINTENANCE;
        } else if (
            (from == StationState.Idle && state == StationState.Reserved)
                || (from == StationState.Reserved && state == StationState.Idle)
        ) {
            perm = PERM_RESERVE;
        } else if (
            (state == StationState.Retired && (from == StationState.Idle || from == StationState.Maintenance))
                || (from == StationState.Retired && state == StationState.Idle)
        ) {
            perm = PERM_STATIONS;
        } else {
            revert InvalidState(from, state);
        }
        address actor = _authorize(branchId, perm);
        if (st.inUse) revert StationInUse(deviceId);
        if (from == StationState.Retired) {
            // Kích hoạt lại: thiết bị phải còn dùng được ở Resource (chưa bị vô hiệu, đúng module, đúng chi nhánh).
            IResource.Device memory d = _s().resource.getDevice(deviceId);
            if (d.status != IResource.Status.Active || d.moduleId != MODULE_ID) revert InvalidDevice(deviceId);
            if (d.branchId != branchId) revert WrongBranch(branchId, d.branchId);
        }
        st.state = state;
        st.stateAt = uint64(block.timestamp);
        emit StationSet(EVENT_VERSION, branchId, deviceId, st.zoneId, state, st.label, actor);
    }

    function setInUse(uint64 deviceId, bool inUse) external {
        if (msg.sender != _s().sessions) revert NotSessions(msg.sender);
        _station(deviceId).inUse = inUse;
        emit StationInUseSet(EVENT_VERSION, deviceId, inUse);
    }

    // ─── Đọc ────────────────────────────────────────────────────────────

    function getZone(uint64 zoneId) external view returns (Zone memory) {
        return _s().zones[zoneId];
    }

    function windowsOf(uint64 zoneId) external view returns (Window[] memory) {
        return _s().windows[zoneId];
    }

    function zonesOf(uint64 branchId) external view returns (uint64[] memory) {
        return _s().zonesOf[branchId];
    }

    function getStation(uint64 deviceId) external view returns (Station memory) {
        return _s().stations[deviceId];
    }

    function stationsOf(uint64 branchId, uint256 offset, uint256 limit) external view returns (uint64[] memory out) {
        uint64[] storage list = _s().stationsOf[branchId];
        if (limit > MAX_PAGE) limit = MAX_PAGE;
        uint256 start = offset > list.length ? list.length : offset;
        uint256 end = limit > list.length - start ? list.length : start + limit;
        out = new uint64[](end - start);
        for (uint256 i; i < out.length; ++i) {
            out[i] = list[start + i];
        }
    }

    function stationInfo(uint64 deviceId)
        external
        view
        returns (uint64 branchId, uint64 zoneId, StationState state, bool inUse)
    {
        Station storage st = _station(deviceId);
        return (_s().zones[st.zoneId].branchId, st.zoneId, st.state, st.inUse);
    }

    function priceAt(uint64 deviceId, uint256 timestamp) external view returns (uint128) {
        CatalogStorage storage $ = _s();
        uint64 zoneId = _station(deviceId).zoneId;
        Zone storage z = $.zones[zoneId];
        int256 tz = int256($.branches.getBranch(z.branchId).tzOffsetMinutes) * 60;
        // forge-lint: disable-next-line(unsafe-typecast)
        int256 local = int256(timestamp) + tz;
        // casting to 'uint256' is safe because local >= 0 for any timestamp after 1970-01-02
        // forge-lint: disable-next-line(unsafe-typecast)
        uint256 minute = (uint256(local) % 1 days) / 60;
        Window[] storage ws = $.windows[zoneId];
        for (uint256 i; i < ws.length; ++i) {
            Window storage w = ws[i];
            bool inside = w.startMin < w.endMin
                ? (minute >= w.startMin && minute < w.endMin)
                : (minute >= w.startMin || minute < w.endMin);
            if (inside) return w.pricePerHour;
        }
        return z.pricePerHour;
    }

    // ─── Nội bộ ─────────────────────────────────────────────────────────

    /// @dev Cầu dao module + chi nhánh ghi được, rồi quy người gọi về tài khoản và kiểm quyền NET `perm`.
    function _authorize(uint64 branchId, uint8 perm) private view returns (address actor) {
        CatalogStorage storage $ = _s();
        $.branches.requireWritable(branchId, SERVICE_BIT);
        actor = $.delegate.resolve($.branches.getBranch(branchId).agentId, msg.sender);
        $.permission.requirePermission(branchId, actor, MODULE_ID, perm);
    }

    function _zone(uint64 zoneId) private view returns (Zone storage z) {
        z = _s().zones[zoneId];
        if (z.branchId == 0) revert UnknownZone(zoneId);
    }

    function _station(uint64 deviceId) private view returns (Station storage st) {
        st = _s().stations[deviceId];
        if (st.zoneId == 0) revert UnknownStation(deviceId);
    }

    function _checkName(string calldata name) private pure {
        uint256 n = bytes(name).length;
        if (n == 0 || n > MAX_NAME) revert InvalidName();
    }
}
