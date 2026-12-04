// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {INetActivity} from "../../interfaces/INetActivity.sol";
import {IHistoryIndex} from "../../interfaces/IHistoryIndex.sol";
import {FullDBCodec} from "../../libraries/FullDBCodec.sol";

/// @title NetActivityRecorder
/// @notice Library liên kết ngoài của `NetActivity`: mã hoá nhật ký vào FullDB (ADR 0037). Gọi bằng DELEGATECALL nên
///         `msg.sender` với HistoryIndex vẫn là `NetActivity`. Cùng mẫu `NetSessionsRecorder`; không giữ state.
library NetActivityRecorder {
    string internal constant KIND_RUNS = "net_app_runs";
    string internal constant KIND_UPTIME = "net_uptime";

    /// @notice Terms B<branch>, D<device>, G<app>, W<account> (khi có phiên); values 0 = endedAt, 1 = thời lượng (giây),
    ///         2 = startedAt.
    function recordRun(IHistoryIndex history, INetActivity.RunRecord memory r) external {
        bool withAccount = r.account != address(0);
        IHistoryIndex.Term[] memory terms = new IHistoryIndex.Term[](withAccount ? 4 : 3);
        terms[0] = IHistoryIndex.Term("B", FullDBCodec.toDecimal(r.branchId));
        terms[1] = IHistoryIndex.Term("D", FullDBCodec.toDecimal(r.deviceId));
        terms[2] = IHistoryIndex.Term("G", FullDBCodec.toDecimal(r.appId));
        if (withAccount) terms[3] = IHistoryIndex.Term("W", FullDBCodec.toHex(r.account));
        IHistoryIndex.Value[] memory values = new IHistoryIndex.Value[](3);
        values[0] = IHistoryIndex.Value(0, r.endedAt);
        values[1] = IHistoryIndex.Value(1, r.endedAt - r.startedAt);
        values[2] = IHistoryIndex.Value(2, r.startedAt);
        history.append(r.agentId, KIND_RUNS, abi.encode(r), terms, values);
    }

    /// @notice Terms B<branch>, D<device>; values 0 = offlineAt, 1 = thời lượng bật (giây), 2 = onlineSince.
    function recordUptime(IHistoryIndex history, INetActivity.UptimeRecord memory r) external {
        IHistoryIndex.Term[] memory terms = new IHistoryIndex.Term[](2);
        terms[0] = IHistoryIndex.Term("B", FullDBCodec.toDecimal(r.branchId));
        terms[1] = IHistoryIndex.Term("D", FullDBCodec.toDecimal(r.deviceId));
        IHistoryIndex.Value[] memory values = new IHistoryIndex.Value[](3);
        values[0] = IHistoryIndex.Value(0, r.offlineAt);
        values[1] = IHistoryIndex.Value(1, r.offlineAt - r.onlineSince);
        values[2] = IHistoryIndex.Value(2, r.onlineSince);
        history.append(r.agentId, KIND_UPTIME, abi.encode(r), terms, values);
    }
}
