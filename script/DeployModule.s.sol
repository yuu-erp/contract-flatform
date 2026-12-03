// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {Registry} from "../src/kernel/registry/Registry.sol";
import {IRegistry} from "../src/interfaces/IRegistry.sol";
import {HistoryIndex} from "../src/kernel/history/HistoryIndex.sol";
import {Ledger} from "../src/shared/ledger/Ledger.sol";

/// @notice Quy trình cắm một module dịch vụ (ADR 0030, F4). Script của từng module (ví dụ `DeployNet`) kế thừa,
///         deploy proxy của mình rồi gọi `_plug` với bản khai báo. Thứ tự cố định:
///         1. `Registry.registerModule` (module mới) hoặc `updateModule` (đã có, ví dụ NET) — cờ, phụ thuộc, quyền;
///         2. `Registry.setModuleContract` — mọi contract của module;
///         3. `Ledger.setPoster` — contract ghi tiền (Ledger đối chiếu với bước 2, F3);
///         4. `HistoryIndex.setWriter` + `setWriterKind` — kind có tiền tố module;
///         5. `Registry.setAddress` — hook (nếu module là module bổ trợ nhận hook).
///         Người gọi phải là PLATFORM_OWNER (broadcast, hoặc prank trong test qua `_broadcasting = false`).
abstract contract DeployModule is Script {
    struct Platform {
        address registry;
        address history;
        address ledger;
    }

    struct Poster {
        address contractAddr;
        uint8 kindsMask;
        uint128 maxAmount;
    }

    struct Writer {
        address contractAddr;
        string[] kinds;
    }

    struct ModuleSpec {
        uint8 id;
        string name; // dùng khi module chưa đăng ký ở Registry
        uint16 requiresAny;
        uint16 flags;
        uint64 permValid;
        uint64 permManagerOnly;
        address[] contracts;
        Poster[] posters;
        Writer[] writers;
        bytes32 hookKey; // 0 = không có hook
        address hook;
    }

    /// @dev Xem `DeployPlatform._broadcasting`.
    bool internal _broadcasting;

    function _plug(address owner, Platform memory p, ModuleSpec memory s) internal {
        if (!_broadcasting) vm.startPrank(owner);
        Registry r = Registry(p.registry);
        if (r.getModule(s.id).status == IRegistry.ModuleStatus.None) {
            r.registerModule(s.id, s.name, s.requiresAny, s.flags, s.permValid, s.permManagerOnly);
        } else {
            r.updateModule(s.id, s.requiresAny, s.flags, s.permValid, s.permManagerOnly);
        }
        for (uint256 i; i < s.contracts.length; ++i) {
            r.setModuleContract(s.contracts[i], s.id, true);
        }
        for (uint256 i; i < s.posters.length; ++i) {
            Poster memory x = s.posters[i];
            Ledger(p.ledger).setPoster(x.contractAddr, s.id, x.kindsMask, x.maxAmount);
        }
        for (uint256 i; i < s.writers.length; ++i) {
            Writer memory w = s.writers[i];
            HistoryIndex(p.history).setWriter(w.contractAddr, true);
            for (uint256 k; k < w.kinds.length; ++k) {
                HistoryIndex(p.history).setWriterKind(w.contractAddr, w.kinds[k], true);
            }
        }
        if (s.hookKey != bytes32(0)) r.setAddress(s.hookKey, s.hook);
        if (!_broadcasting) vm.stopPrank();
    }

    /// @dev Đọc địa chỉ nền tảng từ `deployments/platform-<chainid>.json`.
    function _platformFromFile() internal view returns (Platform memory p, string memory path) {
        path = string.concat("deployments/platform-", vm.toString(block.chainid), ".json");
        string memory json = vm.readFile(path);
        p.registry = vm.parseJsonAddress(json, ".registryProxy");
        p.history = vm.parseJsonAddress(json, ".historyProxy");
        p.ledger = vm.parseJsonAddress(json, ".ledgerProxy");
    }
}
