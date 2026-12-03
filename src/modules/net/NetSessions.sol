// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {EIP712Upgradeable} from "@openzeppelin/contracts-upgradeable/utils/cryptography/EIP712Upgradeable.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {PlatformAccessed} from "../../kernel/access/PlatformAccessed.sol";
import {INetSessions} from "../../interfaces/INetSessions.sol";
import {INetCatalog} from "../../interfaces/INetCatalog.sol";
import {ILedger} from "../../interfaces/ILedger.sol";
import {IBranchRegistry} from "../../interfaces/IBranchRegistry.sol";
import {IPermission} from "../../interfaces/IPermission.sol";
import {IDelegateRegistry} from "../../interfaces/IDelegateRegistry.sol";
import {IAgentUserRegistry} from "../../interfaces/IAgentUserRegistry.sol";
import {IResource} from "../../interfaces/IResource.sol";
import {IHistoryIndex} from "../../interfaces/IHistoryIndex.sol";
import {IRegistry} from "../../interfaces/IRegistry.sol";
import {ILoyaltyHook, IHookEvents} from "../../interfaces/ILoyaltyHook.sol";
import {SafeHook} from "../../libraries/SafeHook.sol";
import {FullDBCodec} from "../../libraries/FullDBCodec.sol";

/// @title NetSessions
/// @notice Module NET: phiên chơi trả trước. Xem `INetSessions`, docs/modules/net.md mục 6.
///         Số tiền do contract tự tính (phút × giá khu), không nhận từ người gọi; mỗi lần trừ một `refId` riêng.
contract NetSessions is PlatformAccessed, EIP712Upgradeable, INetSessions, IHookEvents {
    uint8 public constant EVENT_VERSION = 1;
    uint8 public constant MODULE_ID = 1;
    uint16 private constant SERVICE_BIT = 1;
    /// @dev Loyalty là module bổ trợ nhận hook; id do Registry cấp (docs/modules/net.md mục 2). T3 được biết.
    uint8 private constant LOYALTY_ID = 3;
    uint64 public constant MAX_CHUNK = 10 minutes;
    uint64 public constant STALE = 3 minutes;
    uint256 private constant HOOK_GAS = 80_000;
    string private constant KIND_SESSIONS = "net_sessions";

    uint8 private constant PERM_OPEN = 0;
    uint8 private constant PERM_CLOSE = 1;
    uint8 private constant PERM_MOVE = 2;
    uint8 private constant PERM_REFUND = 7;

    bytes32 private constant PLAY_TYPEHASH =
        keccak256("PlayOn(uint64 deviceId,address account,uint64 nonce,uint256 deadline)");
    bytes32 private constant HOOK_LOYALTY = keccak256("hook.loyalty");

    /// @custom:storage-location erc7201:metaplatform.modules.net.sessions
    struct SessionsStorage {
        IBranchRegistry branches;
        IPermission permission;
        IDelegateRegistry delegate;
        IAgentUserRegistry users;
        IResource resource;
        INetCatalog catalog;
        ILedger ledger;
        IHistoryIndex history;
        uint64 sessionCount;
        uint64 refundCount;
        mapping(uint64 => Session) sessions;
        mapping(uint64 => uint64) sessionOfDevice;
        mapping(uint64 => mapping(address => uint64)) sessionOfAccount; // agentId → account → sessionId
        mapping(uint64 => mapping(address => uint64)) nonces; // agentId → account → nonce PlayOn
    }

    struct Deps {
        address branches;
        address permission;
        address delegate;
        address users;
        address resource;
        address catalog;
        address ledger;
        address history;
    }

    // keccak256(abi.encode(uint256(keccak256("metaplatform.modules.net.sessions")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 private constant SESSIONS_STORAGE_SLOT = 0x6138fedbc17800ae93b12015387013dfaf4a5284d3cc34d683f003f834131b00;

    function _s() private pure returns (SessionsStorage storage $) {
        assembly {
            $.slot := SESSIONS_STORAGE_SLOT
        }
    }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address access_, Deps calldata d) external initializer {
        __PlatformAccessed_init(access_);
        __EIP712_init("MetaNetNet", "1");
        if (
            d.branches == address(0) || d.permission == address(0) || d.delegate == address(0) || d.users == address(0)
                || d.resource == address(0) || d.catalog == address(0) || d.ledger == address(0)
                || d.history == address(0)
        ) revert ZeroAddress();
        SessionsStorage storage $ = _s();
        $.branches = IBranchRegistry(d.branches);
        $.permission = IPermission(d.permission);
        $.delegate = IDelegateRegistry(d.delegate);
        $.users = IAgentUserRegistry(d.users);
        $.resource = IResource(d.resource);
        $.catalog = INetCatalog(d.catalog);
        $.ledger = ILedger(d.ledger);
        $.history = IHistoryIndex(d.history);
    }

    // ─── Mở phiên ───────────────────────────────────────────────────────

    function startByCustomer(uint64 deviceId, address account, uint256 deadline, bytes calldata signature)
        external
        whenNotPaused
    {
        uint64 branchId = _stationCaller(deviceId);
        uint64 agentId = _s().branches.getBranch(branchId).agentId;
        if (block.timestamp > deadline) revert SignatureExpired(deadline);
        uint64 nonce = _s().nonces[agentId][account]++;
        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(PLAY_TYPEHASH, deviceId, account, nonce, deadline)));
        (address signer, ECDSA.RecoverError err,) = ECDSA.tryRecover(digest, signature);
        if (err != ECDSA.RecoverError.NoError || signer == address(0)) revert InvalidSignature();
        // Người ký là địa chỉ đăng nhập hoặc ví phiên còn hạn của khách.
        if (_s().delegate.resolve(agentId, signer) != account) revert InvalidSignature();
        _start(deviceId, branchId, agentId, account, false, msg.sender);
    }

    function startByStaff(uint64 deviceId, address account) external whenNotPaused {
        (uint64 branchId,,,) = _s().catalog.stationInfo(deviceId);
        (uint64 agentId, address actor) = _authorize(branchId, PERM_OPEN);
        _start(deviceId, branchId, agentId, account, true, actor);
    }

    // ─── Tính tiền, đóng ────────────────────────────────────────────────

    function heartbeat(uint64 deviceId) external whenNotPaused {
        _stationCaller(deviceId);
        uint64 id = _sessionOf(deviceId);
        Session storage s = _s().sessions[id];
        _requireWritable(s.branchId);
        s.lastBeat = uint64(block.timestamp);
        if (_charge(id, block.timestamp)) _close(id, CloseReason.OutOfBalance, msg.sender);
    }

    function stop(uint64 deviceId) external whenNotPaused {
        _stationCaller(deviceId);
        uint64 id = _sessionOf(deviceId);
        _requireWritable(_s().sessions[id].branchId);
        _settleAndClose(id, block.timestamp, CloseReason.Customer, msg.sender);
    }

    function stopByStaff(uint64 deviceId) external whenNotPaused {
        uint64 id = _sessionOf(deviceId);
        (, address actor) = _authorize(_s().sessions[id].branchId, PERM_CLOSE);
        _settleAndClose(id, block.timestamp, CloseReason.Staff, actor);
    }

    function closeStale(uint64 deviceId) external whenNotPaused {
        uint64 id = _sessionOf(deviceId);
        Session storage s = _s().sessions[id];
        _requireWritable(s.branchId);
        if (block.timestamp <= uint256(s.lastBeat) + STALE) revert NotStale(deviceId);
        _settleAndClose(id, uint256(s.lastBeat) + 1 minutes, CloseReason.Stale, msg.sender);
    }

    function move(uint64 fromDevice, uint64 toDevice) external whenNotPaused {
        SessionsStorage storage $ = _s();
        uint64 id = _sessionOf(fromDevice);
        Session storage s = $.sessions[id];
        (, address actor) = _authorize(s.branchId, PERM_MOVE);
        (uint64 toBranch, uint64 toZone, INetCatalog.StationState st, bool inUse) = $.catalog.stationInfo(toDevice);
        if (toBranch != s.branchId) revert WrongBranch(s.branchId, toBranch);
        if (st != INetCatalog.StationState.Idle || inUse) revert StationNotIdle(toDevice);
        if (!$.catalog.getZone(toZone).active) revert ZoneInactive(toZone);
        if (_charge(id, block.timestamp)) {
            _close(id, CloseReason.OutOfBalance, actor);
            return;
        }
        $.catalog.setInUse(fromDevice, false);
        delete $.sessionOfDevice[fromDevice];
        $.catalog.setInUse(toDevice, true);
        $.sessionOfDevice[toDevice] = id;
        s.deviceId = toDevice;
        s.lastBeat = uint64(block.timestamp);
        emit SessionMoved(EVENT_VERSION, id, fromDevice, toDevice, actor);
    }

    function refund(bytes32 chargeRefId, uint128 amount, string calldata reason) external whenNotPaused {
        SessionsStorage storage $ = _s();
        ILedger.Entry memory e = $.ledger.entryOf(chargeRefId);
        if (e.kind != ILedger.EntryKind.WalletSpend || e.service != SERVICE_BIT) revert NotNetEntry(chargeRefId);
        (, address actor) = _authorize(e.branchId, PERM_REFUND);
        bytes32 refId = keccak256(abi.encode(address(this), "refund", ++$.refundCount));
        $.ledger.refundSale(ILedger.Ctx(refId, e.branchId, actor, 0), chargeRefId, amount, reason);
        emit SessionRefunded(EVENT_VERSION, chargeRefId, amount, actor);
    }

    // ─── Đọc ────────────────────────────────────────────────────────────

    function sessionOfDevice(uint64 deviceId) external view returns (uint64) {
        return _s().sessionOfDevice[deviceId];
    }

    function sessionOfAccount(uint64 agentId, address account) external view returns (uint64) {
        return _s().sessionOfAccount[agentId][account];
    }

    function getSession(uint64 sessionId) external view returns (Session memory) {
        return _s().sessions[sessionId];
    }

    function nonceOf(uint64 agentId, address account) external view returns (uint64) {
        return _s().nonces[agentId][account];
    }

    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    // ─── Nội bộ ─────────────────────────────────────────────────────────

    function _start(uint64 deviceId, uint64 branchId, uint64 agentId, address account, bool byStaff, address by)
        private
    {
        _checkStart(deviceId, branchId, agentId, account);
        SessionsStorage storage $ = _s();
        uint64 id = ++$.sessionCount;
        uint64 nowTs = uint64(block.timestamp);
        Session storage x = $.sessions[id];
        x.deviceId = deviceId;
        x.branchId = branchId;
        x.agentId = agentId;
        x.account = account;
        x.startedAt = nowTs;
        x.chargedUntil = nowTs;
        x.lastBeat = nowTs;
        $.sessionOfDevice[deviceId] = id;
        $.sessionOfAccount[agentId][account] = id;
        $.catalog.setInUse(deviceId, true);
        emit SessionOpened(EVENT_VERSION, id, branchId, deviceId, account, byStaff, by);
    }

    /// @dev NET ghi được ở chi nhánh; máy Idle, không có phiên, khu đang bán; khách Active, chưa có phiên;
    ///      số dư đủ ít nhất 1 phút theo giá hiện tại.
    function _checkStart(uint64 deviceId, uint64 branchId, uint64 agentId, address account) private view {
        SessionsStorage storage $ = _s();
        _requireWritable(branchId);
        (uint64 br, uint64 zoneId, INetCatalog.StationState st, bool inUse) = $.catalog.stationInfo(deviceId);
        if (br != branchId) revert WrongBranch(branchId, br);
        if (st != INetCatalog.StationState.Idle || inUse) revert StationNotIdle(deviceId);
        if (!$.catalog.getZone(zoneId).active) revert ZoneInactive(zoneId);
        if (!$.users.isActive(agentId, account)) revert UserNotActive(agentId, account);
        uint64 busy = $.sessionOfAccount[agentId][account];
        if (busy != 0) revert AccountBusy(agentId, account, busy);
        uint128 perMinute = $.catalog.priceAt(deviceId, block.timestamp) / 60;
        uint128 bal = $.ledger.balanceOf(agentId, account);
        if (bal < perMinute || bal == 0) revert InsufficientBalance(bal, perMinute);
    }

    /// @dev Tính tiền `[chargedUntil, min(until, chargedUntil + MAX_CHUNK)]` theo phút đủ, giá tại đầu đoạn.
    ///      Thiếu số dư thì trừ số phút đủ tiền và trả `true` (người gọi đóng phiên).
    function _charge(uint64 id, uint256 until) private returns (bool outOfBalance) {
        SessionsStorage storage $ = _s();
        Session storage s = $.sessions[id];
        uint256 from = s.chargedUntil;
        uint256 end = until < from + MAX_CHUNK ? until : from + MAX_CHUNK;
        if (end <= from) return false;
        uint256 minutes_ = (end - from) / 60;
        if (minutes_ == 0) return false;
        uint256 price = $.catalog.priceAt(s.deviceId, from);
        // Phần lẻ (xu × 60) của lần trước cộng vào lần này: tổng thu = floor(Σ phút × giá / 60), không mất lẻ mỗi lần.
        uint256 x = minutes_ * price + s.rem;
        uint256 bal = $.ledger.balanceOf(s.agentId, s.account);
        if (x / 60 > bal) {
            // số phút lớn nhất còn đủ tiền: (m × giá + rem) / 60 ≤ bal
            minutes_ = (bal * 60 + 59 - s.rem) / price;
            x = minutes_ * price + s.rem;
            outOfBalance = true;
        }
        uint256 amount = x / 60;
        s.rem = uint8(x % 60);
        // Bị chặn bởi MAX_CHUNK (NET tạm dừng / máy mất mạng lâu): bỏ qua phần còn lại, không tính dồn ở lần sau.
        s.chargedUntil = uint64(!outOfBalance && until > from + MAX_CHUNK ? until : from + minutes_ * 60);
        if (amount == 0) return outOfBalance;
        bytes32 refId = keccak256(abi.encode(address(this), id, ++s.seq));
        s.charged += uint128(amount);
        $.ledger.walletSpend(ILedger.Ctx(refId, s.branchId, s.account, 0), s.account, uint128(amount), 0);
        emit Charged(EVENT_VERSION, id, refId, uint32(minutes_), uint128(amount));
    }

    function _settleAndClose(uint64 id, uint256 until, CloseReason reason, address by) private {
        _charge(id, until);
        _close(id, reason, by);
    }

    function _close(uint64 id, CloseReason reason, address by) private {
        SessionsStorage storage $ = _s();
        Session memory s = $.sessions[id];
        delete $.sessions[id];
        delete $.sessionOfDevice[s.deviceId];
        delete $.sessionOfAccount[s.agentId][s.account];
        $.catalog.setInUse(s.deviceId, false);
        uint64 endedAt = uint64(block.timestamp);
        _record(id, s, endedAt, reason);
        emit SessionClosed(
            EVENT_VERSION, id, s.branchId, s.deviceId, s.account, reason, endedAt - s.startedAt, s.charged, by
        );
        if (s.charged != 0) _notifyLoyalty(id, s);
    }

    /// @dev FullDB `net_sessions` (nhật ký, ADR 0032): terms B<chi nhánh>, W<khách>, D<máy>; values 0 = kết thúc, 1 = tổng trừ.
    function _record(uint64 id, Session memory s, uint64 endedAt, CloseReason reason) private {
        IHistoryIndex.Term[] memory terms = new IHistoryIndex.Term[](3);
        terms[0] = IHistoryIndex.Term("B", FullDBCodec.toDecimal(s.branchId));
        terms[1] = IHistoryIndex.Term("W", FullDBCodec.toHex(s.account));
        terms[2] = IHistoryIndex.Term("D", FullDBCodec.toDecimal(s.deviceId));
        IHistoryIndex.Value[] memory values = new IHistoryIndex.Value[](2);
        values[0] = IHistoryIndex.Value(0, endedAt);
        values[1] = IHistoryIndex.Value(1, s.charged);
        bytes memory data = abi.encode(
            SessionRecord({
                version: EVENT_VERSION,
                sessionId: id,
                agentId: s.agentId,
                branchId: s.branchId,
                deviceId: s.deviceId,
                account: s.account,
                startedAt: s.startedAt,
                endedAt: endedAt,
                charged: s.charged,
                reason: reason
            })
        );
        _s().history.append(s.agentId, KIND_SESSIONS, data, terms, values);
    }

    /// @dev Hook Loyalty an toàn (ADR 0031 C4): chỉ khi có địa chỉ hook, Loyalty Active và bật ở chi nhánh.
    function _notifyLoyalty(uint64 id, Session memory s) private {
        IRegistry r = IRegistry(_s().branches.registry());
        address hook = r.addressOf(HOOK_LOYALTY);
        if (hook == address(0) || !r.isActive(LOYALTY_ID)) return;
        if (!_s().branches.isServiceEnabled(s.branchId, r.serviceBit(LOYALTY_ID))) return;
        bytes32 refId = keccak256(abi.encode(address(this), id, "close"));
        bytes memory data = abi.encodeCall(
            ILoyaltyHook.onSpend, (EVENT_VERSION, s.agentId, s.branchId, s.account, MODULE_ID, refId, s.charged)
        );
        if (!SafeHook.call(hook, data, HOOK_GAS)) emit HookFailed(EVENT_VERSION, MODULE_ID, hook, refId, data);
    }

    /// @dev msg.sender là khoá máy trạm Active của NET, đúng `deviceId`. Trả chi nhánh của máy.
    function _stationCaller(uint64 deviceId) private view returns (uint64 branchId) {
        uint64 dev;
        (dev, branchId) = _s().resource.requireActiveDevice(msg.sender, MODULE_ID);
        if (dev != deviceId) revert NotStationOf(deviceId, msg.sender);
    }

    function _sessionOf(uint64 deviceId) private view returns (uint64 id) {
        id = _s().sessionOfDevice[deviceId];
        if (id == 0) revert NoSession(deviceId);
    }

    function _requireWritable(uint64 branchId) private view {
        _s().branches.requireWritable(branchId, SERVICE_BIT);
    }

    /// @dev Cầu dao + quy người gọi về tài khoản + quyền NET `perm`.
    function _authorize(uint64 branchId, uint8 perm) private view returns (uint64 agentId, address actor) {
        SessionsStorage storage $ = _s();
        _requireWritable(branchId);
        agentId = $.branches.getBranch(branchId).agentId;
        actor = $.delegate.resolve(agentId, msg.sender);
        $.permission.requirePermission(branchId, actor, MODULE_ID, perm);
    }
}
