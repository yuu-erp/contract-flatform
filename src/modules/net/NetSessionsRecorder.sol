// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {INetSessions} from "../../interfaces/INetSessions.sol";
import {IHistoryIndex} from "../../interfaces/IHistoryIndex.sol";
import {FullDBCodec} from "../../libraries/FullDBCodec.sol";

/// @title NetSessionsRecorder
/// @notice Library liên kết ngoài của `NetSessions`: mã hoá nhật ký phiên đã đóng vào FullDB kind `net_sessions`.
///         Gọi bằng DELEGATECALL nên `msg.sender` với HistoryIndex vẫn là `NetSessions` (writer đã cấp).
///         Tách ra để `NetSessions` dưới ngưỡng cảnh báo 20 KB (luật L5); không giữ state. Cùng mẫu `LedgerRecorder`.
library NetSessionsRecorder {
    string internal constant KIND_SESSIONS = "net_sessions";

    /// @notice Terms B<branch>, W<account>, D<device>; values 0 = endedAt, 1 = charged.
    function record(IHistoryIndex history, INetSessions.SessionRecord memory r) external {
        IHistoryIndex.Term[] memory terms = new IHistoryIndex.Term[](3);
        terms[0] = IHistoryIndex.Term("B", FullDBCodec.toDecimal(r.branchId));
        terms[1] = IHistoryIndex.Term("W", FullDBCodec.toHex(r.account));
        terms[2] = IHistoryIndex.Term("D", FullDBCodec.toDecimal(r.deviceId));
        IHistoryIndex.Value[] memory values = new IHistoryIndex.Value[](2);
        values[0] = IHistoryIndex.Value(0, r.endedAt);
        values[1] = IHistoryIndex.Value(1, r.charged);
        history.append(r.agentId, KIND_SESSIONS, abi.encode(r), terms, values);
    }
}
