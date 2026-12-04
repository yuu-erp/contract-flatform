// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {PlatformAccessed} from "../../kernel/access/PlatformAccessed.sol";
import {INetActivity} from "../../interfaces/INetActivity.sol";
import {INetCatalog} from "../../interfaces/INetCatalog.sol";
import {INetSessions} from "../../interfaces/INetSessions.sol";
import {IBranchRegistry} from "../../interfaces/IBranchRegistry.sol";
import {IPermission} from "../../interfaces/IPermission.sol";
import {IDelegateRegistry} from "../../interfaces/IDelegateRegistry.sol";
import {IResource} from "../../interfaces/IResource.sol";
import {IHistoryIndex} from "../../interfaces/IHistoryIndex.sol";
import {NetActivityRecorder} from "./NetActivityRecorder.sol";

/// @title NetActivity
/// @notice Module NET: hiện diện máy, danh mục ứng dụng, ứng dụng cài trên máy, lần chạy ứng dụng (ADR 0037).
///         Xem `INetActivity`, docs/modules/net.md mục 12. Không bộ đếm thống kê: lịch sử đi FullDB `net_app_runs`,
///         `net_uptime`. Mọi vòng lặp trong hàm ghi có trần (MAX_RUNS, MAX_BATCH).
contract NetActivity is PlatformAccessed, INetActivity {
    uint8 public constant EVENT_VERSION = 1;
    uint8 public constant MODULE_ID = 1;
    uint16 private constant SERVICE_BIT = 1; // = 1 << (MODULE_ID - 1)
    uint64 public constant PRESENCE_TTL = 5 minutes;
    uint256 public constant MAX_APPS = 128; // mỗi chi nhánh
    uint256 public constant MAX_INSTALLED = 128; // mỗi máy
    uint256 public constant MAX_RUNS = 8; // ứng dụng chạy cùng lúc trên một máy
    uint256 public constant MAX_BATCH = 32;
    uint256 public constant MAX_NAME = 32;
    uint256 public constant MAX_PAGE = 100;

    uint8 private constant PERM_STATIONS = 5; // thêm, sửa máy và khu (chỉ Manager)

    /// @custom:storage-location erc7201:metaplatform.modules.net.activity
    struct ActivityStorage {
        IBranchRegistry branches;
        IPermission permission;
        IDelegateRegistry delegate;
        IResource resource;
        INetCatalog catalog;
        INetSessions sessions;
        IHistoryIndex history;
        uint64 appCount;
        uint64 runCount;
        mapping(uint64 => App) apps;
        mapping(uint64 => uint64[]) appsOf; // branchId → appIds
        mapping(uint64 => mapping(bytes32 => uint64)) appByName; // branchId → keccak(name) → appId
        mapping(uint64 => Presence) presence; // deviceId → hiện diện
        mapping(uint64 => uint64[]) installed; // deviceId → appIds
        mapping(uint64 => mapping(uint64 => uint256)) installPos; // deviceId → appId → vị trí + 1
        mapping(uint64 => Run) runs; // runId → lần chạy đang mở
        mapping(uint64 => uint64[]) runsOf; // deviceId → runIds đang mở (≤ MAX_RUNS)
        mapping(uint64 => mapping(uint64 => uint64)) runOfApp; // deviceId → appId → runId đang mở
    }

    struct Deps {
        address branches;
        address permission;
        address delegate;
        address resource;
        address catalog;
        address sessions;
        address history;
    }

    // keccak256(abi.encode(uint256(keccak256("metaplatform.modules.net.activity")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 private constant ACTIVITY_STORAGE_SLOT = 0x8f0eb75d643becd8b61acf1c7996ce406026f28f5ac6c7d7ae78001605deaa00;

    function _s() private pure returns (ActivityStorage storage $) {
        assembly {
            $.slot := ACTIVITY_STORAGE_SLOT
        }
    }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address access_, Deps calldata d) external initializer {
        __PlatformAccessed_init(access_);
        if (
            d.branches == address(0) || d.permission == address(0) || d.delegate == address(0)
                || d.resource == address(0) || d.catalog == address(0) || d.sessions == address(0)
                || d.history == address(0)
        ) revert ZeroAddress();
        ActivityStorage storage $ = _s();
        $.branches = IBranchRegistry(d.branches);
        $.permission = IPermission(d.permission);
        $.delegate = IDelegateRegistry(d.delegate);
        $.resource = IResource(d.resource);
        $.catalog = INetCatalog(d.catalog);
        $.sessions = INetSessions(d.sessions);
        $.history = IHistoryIndex(d.history);
    }

    // ─── Khoá máy trạm: hiện diện ───────────────────────────────────────

    function ping(uint64 deviceId) external whenNotPaused {
        _touch(deviceId, _stationCaller(deviceId));
    }

    function shutdown(uint64 deviceId) external whenNotPaused {
        uint64 branchId = _stationCaller(deviceId);
        Presence storage p = _s().presence[deviceId];
        if (p.onlineSince == 0) revert NotOnline(deviceId);
        (bool stale, uint64 seen) = _stale(deviceId, p);
        if (stale) _offline(deviceId, branchId, p, seen, OfflineReason.Stale);
        else _offline(deviceId, branchId, p, uint64(block.timestamp), OfflineReason.Shutdown);
        p.lastSeen = uint64(block.timestamp);
    }

    function closeStale(uint64 deviceId) external whenNotPaused {
        (uint64 branchId,,,) = _s().catalog.stationInfo(deviceId);
        _s().branches.requireWritable(branchId, SERVICE_BIT);
        Presence storage p = _s().presence[deviceId];
        if (p.onlineSince == 0) revert NotOnline(deviceId);
        (bool stale, uint64 seen) = _stale(deviceId, p);
        if (!stale) revert NotStale(deviceId);
        _offline(deviceId, branchId, p, seen, OfflineReason.Stale);
    }

    // ─── Khoá máy trạm: ứng dụng ────────────────────────────────────────

    function registerApp(
        uint64 deviceId,
        AppKind kind,
        string calldata name,
        string calldata category,
        string calldata publisher
    ) external whenNotPaused returns (uint64 appId) {
        uint64 branchId = _stationCaller(deviceId);
        _touch(deviceId, branchId);
        appId = _s().appByName[branchId][keccak256(bytes(name))];
        if (appId == 0) appId = _addApp(branchId, kind, name, category, publisher, msg.sender);
    }

    function setInstalled(uint64 deviceId, uint64[] calldata add, uint64[] calldata remove) external whenNotPaused {
        uint64 branchId = _stationCaller(deviceId);
        if (add.length > MAX_BATCH || remove.length > MAX_BATCH) revert BatchTooLarge(MAX_BATCH);
        _touch(deviceId, branchId);
        ActivityStorage storage $ = _s();
        uint64[] storage list = $.installed[deviceId];
        mapping(uint64 => uint256) storage pos = $.installPos[deviceId];
        for (uint256 i; i < add.length; ++i) {
            uint64 appId = add[i];
            App storage app = _appOf(appId, branchId);
            if (pos[appId] != 0) continue;
            if (!app.active) revert AppInactive(appId);
            if (list.length >= MAX_INSTALLED) revert TooManyInstalled(deviceId);
            list.push(appId);
            pos[appId] = list.length;
            ++app.installs;
            emit AppInstalled(EVENT_VERSION, deviceId, appId, true);
        }
        for (uint256 i; i < remove.length; ++i) {
            uint64 appId = remove[i];
            uint256 at = pos[appId];
            if (at == 0) continue;
            uint64 running = $.runOfApp[deviceId][appId];
            if (running != 0) revert AppRunning(deviceId, appId, running);
            uint64 last = list[list.length - 1];
            list[at - 1] = last;
            pos[last] = at;
            list.pop();
            delete pos[appId];
            --$.apps[appId].installs;
            emit AppInstalled(EVENT_VERSION, deviceId, appId, false);
        }
    }

    function appStarted(uint64 deviceId, uint64 appId) external whenNotPaused returns (uint64 runId) {
        uint64 branchId = _stationCaller(deviceId);
        _touch(deviceId, branchId);
        ActivityStorage storage $ = _s();
        if (!_appOf(appId, branchId).active) revert AppInactive(appId);
        if ($.installPos[deviceId][appId] == 0) revert NotInstalled(deviceId, appId);
        uint64 running = $.runOfApp[deviceId][appId];
        if (running != 0) revert AppRunning(deviceId, appId, running);
        uint64[] storage list = $.runsOf[deviceId];
        if (list.length >= MAX_RUNS) revert TooManyRuns(deviceId);
        uint64 sessionId = $.sessions.sessionOfDevice(deviceId);
        address account = sessionId == 0 ? address(0) : $.sessions.getSession(sessionId).account;
        runId = ++$.runCount;
        $.runs[runId] = Run({
            deviceId: deviceId, appId: appId, sessionId: sessionId, startedAt: uint64(block.timestamp), account: account
        });
        list.push(runId);
        $.runOfApp[deviceId][appId] = runId;
        emit AppStarted(EVENT_VERSION, runId, branchId, deviceId, appId, sessionId, account);
    }

    function appStopped(uint64 deviceId, uint64 appId) external whenNotPaused {
        uint64 branchId = _stationCaller(deviceId);
        bool expired = _touch(deviceId, branchId);
        uint64 runId = _s().runOfApp[deviceId][appId];
        if (runId == 0) {
            if (expired) return; // vừa bị đóng ở lần thấy cuối (Stale)
            revert NoRun(deviceId, appId);
        }
        _endRun(runId, _agentOf(branchId), branchId, uint64(block.timestamp), RunEnd.Closed);
    }

    // ─── Manager: danh mục ứng dụng ─────────────────────────────────────

    function createApp(
        uint64 branchId,
        AppKind kind,
        string calldata name,
        string calldata category,
        string calldata publisher
    ) external whenNotPaused returns (uint64 appId) {
        address actor = _authorize(branchId);
        uint64 existing = _s().appByName[branchId][keccak256(bytes(name))];
        if (existing != 0) revert AppExists(branchId, existing);
        appId = _addApp(branchId, kind, name, category, publisher, actor);
    }

    function updateApp(uint64 appId, AppKind kind, string calldata category, string calldata publisher)
        external
        whenNotPaused
    {
        App storage app = _app(appId);
        address actor = _authorize(app.branchId);
        _checkApp(kind, app.name, category, publisher);
        app.kind = kind;
        app.category = category;
        app.publisher = publisher;
        _emitApp(appId, app, actor);
    }

    function setAppActive(uint64 appId, bool active) external whenNotPaused {
        App storage app = _app(appId);
        address actor = _authorize(app.branchId);
        app.active = active;
        _emitApp(appId, app, actor);
    }

    // ─── Đọc ────────────────────────────────────────────────────────────

    function presenceOf(uint64 deviceId) public view returns (PresenceView memory v) {
        ActivityStorage storage $ = _s();
        Presence storage p = $.presence[deviceId];
        uint64 seen = _seen(deviceId, p.lastSeen);
        v.onlineSince = p.onlineSince;
        v.lastSeen = seen;
        v.online = p.onlineSince != 0 && block.timestamp <= uint256(seen) + PRESENCE_TTL;
        v.runs = uint32($.runsOf[deviceId].length);
    }

    function presenceBatch(uint64[] calldata deviceIds) external view returns (PresenceView[] memory out) {
        if (deviceIds.length > MAX_PAGE) revert BatchTooLarge(MAX_PAGE);
        out = new PresenceView[](deviceIds.length);
        for (uint256 i; i < deviceIds.length; ++i) {
            out[i] = presenceOf(deviceIds[i]);
        }
    }

    function runsOf(uint64 deviceId) external view returns (uint64[] memory) {
        return _s().runsOf[deviceId];
    }

    function getRun(uint64 runId) external view returns (Run memory) {
        return _s().runs[runId];
    }

    function runOfApp(uint64 deviceId, uint64 appId) external view returns (uint64) {
        return _s().runOfApp[deviceId][appId];
    }

    function getApp(uint64 appId) external view returns (App memory) {
        return _s().apps[appId];
    }

    function appIdByName(uint64 branchId, string calldata name) external view returns (uint64) {
        return _s().appByName[branchId][keccak256(bytes(name))];
    }

    function appCountOf(uint64 branchId) external view returns (uint256) {
        return _s().appsOf[branchId].length;
    }

    function appsOf(uint64 branchId, uint256 offset, uint256 limit) external view returns (uint64[] memory) {
        return _page(_s().appsOf[branchId], offset, limit);
    }

    function installedCountOf(uint64 deviceId) external view returns (uint256) {
        return _s().installed[deviceId].length;
    }

    function installedOf(uint64 deviceId, uint256 offset, uint256 limit) external view returns (uint64[] memory) {
        return _page(_s().installed[deviceId], offset, limit);
    }

    function isInstalled(uint64 deviceId, uint64 appId) external view returns (bool) {
        return _s().installPos[deviceId][appId] != 0;
    }

    // ─── Nội bộ: hiện diện, lần chạy ────────────────────────────────────

    /// @dev Máy vừa gửi giao dịch: đợt cũ đã im quá TTL thì đóng (Stale) ở lần thấy cuối; đang tắt thì mở đợt mới.
    function _touch(uint64 deviceId, uint64 branchId) private returns (bool expired) {
        Presence storage p = _s().presence[deviceId];
        (bool stale, uint64 seen) = _stale(deviceId, p);
        if (stale) {
            _offline(deviceId, branchId, p, seen, OfflineReason.Stale);
            expired = true;
        }
        uint64 nowTs = uint64(block.timestamp);
        if (p.onlineSince == 0) {
            p.onlineSince = nowTs;
            emit StationOnline(EVENT_VERSION, branchId, deviceId, nowTs);
        }
        p.lastSeen = nowTs;
    }

    /// @dev Đang bật mà im quá TTL (gộp heartbeat của NetSessions). Đường rẻ: lastSeen của chính contract còn mới.
    function _stale(uint64 deviceId, Presence storage p) private view returns (bool stale, uint64 seen) {
        seen = p.lastSeen;
        if (p.onlineSince == 0 || block.timestamp <= uint256(seen) + PRESENCE_TTL) return (false, seen);
        seen = _seen(deviceId, seen);
        stale = block.timestamp > uint256(seen) + PRESENCE_TTL;
    }

    /// @dev Lần thấy cuối = max(lastSeen ở đây, lastBeat của phiên NET đang mở trên máy).
    function _seen(uint64 deviceId, uint64 lastSeen) private view returns (uint64 seen) {
        seen = lastSeen;
        INetSessions sessions = _s().sessions;
        uint64 sid = sessions.sessionOfDevice(deviceId);
        if (sid != 0) {
            uint64 beat = sessions.getSession(sid).lastBeat;
            if (beat > seen) seen = beat;
        }
    }

    /// @dev Đóng mọi lần chạy đang mở (≤ MAX_RUNS) và đợt bật hiện tại ở thời điểm `at`.
    function _offline(uint64 deviceId, uint64 branchId, Presence storage p, uint64 at, OfflineReason reason) private {
        ActivityStorage storage $ = _s();
        uint64 agentId = _agentOf(branchId);
        RunEnd runEnd = reason == OfflineReason.Shutdown ? RunEnd.Shutdown : RunEnd.Stale;
        uint64[] storage list = $.runsOf[deviceId];
        while (list.length != 0) {
            _endRun(list[list.length - 1], agentId, branchId, at, runEnd);
        }
        uint64 since = p.onlineSince;
        if (at < since) at = since;
        p.onlineSince = 0;
        NetActivityRecorder.recordUptime(
            $.history,
            UptimeRecord({
                version: EVENT_VERSION,
                agentId: agentId,
                branchId: branchId,
                deviceId: deviceId,
                onlineSince: since,
                offlineAt: at,
                reason: reason
            })
        );
        emit StationOffline(EVENT_VERSION, branchId, deviceId, since, at, reason);
    }

    /// @dev Xoá lần chạy khỏi storage (swap-pop trong ≤ MAX_RUNS phần tử), ghi FullDB `net_app_runs`, phát event.
    function _endRun(uint64 runId, uint64 agentId, uint64 branchId, uint64 endedAt, RunEnd reason) private {
        ActivityStorage storage $ = _s();
        Run memory r = $.runs[runId];
        uint64[] storage list = $.runsOf[r.deviceId];
        uint256 n = list.length;
        for (uint256 i; i < n; ++i) {
            if (list[i] == runId) {
                list[i] = list[n - 1];
                list.pop();
                break;
            }
        }
        delete $.runOfApp[r.deviceId][r.appId];
        delete $.runs[runId];
        if (endedAt < r.startedAt) endedAt = r.startedAt;
        NetActivityRecorder.recordRun(
            $.history,
            RunRecord({
                version: EVENT_VERSION,
                runId: runId,
                agentId: agentId,
                branchId: branchId,
                deviceId: r.deviceId,
                appId: r.appId,
                sessionId: r.sessionId,
                account: r.account,
                startedAt: r.startedAt,
                endedAt: endedAt,
                reason: reason
            })
        );
        emit AppStopped(EVENT_VERSION, runId, branchId, r.deviceId, r.appId, r.startedAt, endedAt, reason);
    }

    // ─── Nội bộ: danh mục, quyền ────────────────────────────────────────

    function _addApp(
        uint64 branchId,
        AppKind kind,
        string calldata name,
        string calldata category,
        string calldata publisher,
        address by
    ) private returns (uint64 appId) {
        _checkApp(kind, name, category, publisher);
        ActivityStorage storage $ = _s();
        uint64[] storage list = $.appsOf[branchId];
        if (list.length >= MAX_APPS) revert TooManyApps(branchId);
        appId = ++$.appCount;
        App storage app = $.apps[appId];
        app.branchId = branchId;
        app.createdAt = uint64(block.timestamp);
        app.kind = kind;
        app.active = true;
        app.name = name;
        app.category = category;
        app.publisher = publisher;
        list.push(appId);
        $.appByName[branchId][keccak256(bytes(name))] = appId;
        _emitApp(appId, app, by);
    }

    function _emitApp(uint64 appId, App storage app, address by) private {
        emit AppSet(EVENT_VERSION, app.branchId, appId, app.kind, app.active, app.name, app.category, app.publisher, by);
    }

    function _checkApp(AppKind kind, string memory name, string calldata category, string calldata publisher)
        private
        pure
    {
        if (kind == AppKind.None) revert InvalidKind();
        uint256 n = bytes(name).length;
        if (n == 0 || n > MAX_NAME || bytes(category).length > MAX_NAME || bytes(publisher).length > MAX_NAME) {
            revert InvalidName();
        }
    }

    function _app(uint64 appId) private view returns (App storage app) {
        app = _s().apps[appId];
        if (app.branchId == 0) revert UnknownApp(appId);
    }

    function _appOf(uint64 appId, uint64 branchId) private view returns (App storage app) {
        app = _app(appId);
        if (app.branchId != branchId) revert WrongBranch(branchId, app.branchId);
    }

    /// @dev msg.sender là khoá máy trạm Active của NET, đúng `deviceId`; NET ghi được ở chi nhánh; máy chưa ngừng dùng.
    function _stationCaller(uint64 deviceId) private view returns (uint64 branchId) {
        ActivityStorage storage $ = _s();
        uint64 dev;
        (dev, branchId) = $.resource.requireActiveDevice(msg.sender, MODULE_ID);
        if (dev != deviceId) revert NotStationOf(deviceId, msg.sender);
        $.branches.requireWritable(branchId, SERVICE_BIT);
        (,, INetCatalog.StationState state,) = $.catalog.stationInfo(deviceId);
        if (state == INetCatalog.StationState.Retired) revert StationRetired(deviceId);
    }

    /// @dev Cầu dao + quy người gọi về tài khoản + quyền NET 5 (Manager).
    function _authorize(uint64 branchId) private view returns (address actor) {
        ActivityStorage storage $ = _s();
        $.branches.requireWritable(branchId, SERVICE_BIT);
        actor = $.delegate.resolve($.branches.getBranch(branchId).agentId, msg.sender);
        $.permission.requirePermission(branchId, actor, MODULE_ID, PERM_STATIONS);
    }

    function _agentOf(uint64 branchId) private view returns (uint64) {
        return _s().branches.getBranch(branchId).agentId;
    }

    function _page(uint64[] storage list, uint256 offset, uint256 limit) private view returns (uint64[] memory out) {
        if (limit > MAX_PAGE) limit = MAX_PAGE;
        uint256 start = offset > list.length ? list.length : offset;
        uint256 end = limit > list.length - start ? list.length : start + limit;
        out = new uint64[](end - start);
        for (uint256 i; i < out.length; ++i) {
            out[i] = list[start + i];
        }
    }
}
