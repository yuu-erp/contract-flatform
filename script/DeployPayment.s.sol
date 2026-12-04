// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {PaymentAccounts} from "../src/shared/payment/PaymentAccounts.sol";
import {Ledger} from "../src/shared/ledger/Ledger.sol";

/// @notice Thêm PaymentAccounts (T2, poster thanh toán, ADR 0031) vào hệ đã deploy và cấp giấy phép Ledger
///         `setPoster(PaymentAccounts, moduleId 0, kinds Topup, trần)`. Ghi `paymentProxy/Impl`.
///         **Chạy sau** `make deploy-users` (cần usersProxy, delegateProxy). Env: `PRIVATE_KEY` (PLATFORM_OWNER),
///         `PAYMENT_TOPUP_CAP` (trần xu mỗi lần nạp, mặc định 50.000.000). Người dùng tự chạy `make deploy-payment`.
contract DeployPayment is Script {
    /// @dev Bit `1 << EntryKind.Topup`.
    uint8 internal constant TOPUP_KIND = 0x02;
    uint128 internal constant DEFAULT_CAP = 50_000_000;

    struct Inputs {
        address owner;
        address access;
        address branches;
        address permission;
        address duty;
        address delegate;
        address users;
        address ledger;
        uint128 topupCap;
    }

    /// @dev Xem `DeployPlatform._broadcasting`.
    bool private _broadcasting;

    function deploy(Inputs memory i) public returns (address proxy, address impl) {
        impl = address(new PaymentAccounts());
        proxy = address(
            new ERC1967Proxy(
                impl,
                abi.encodeCall(
                    PaymentAccounts.initialize,
                    (i.access, i.branches, i.permission, i.duty, i.delegate, i.users, i.ledger)
                )
            )
        );
        if (!_broadcasting) vm.startPrank(i.owner);
        Ledger(i.ledger).setPoster(proxy, 0, TOPUP_KIND, i.topupCap);
        if (!_broadcasting) vm.stopPrank();
    }

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        string memory path = string.concat("deployments/platform-", vm.toString(block.chainid), ".json");
        string memory json = vm.readFile(path);
        if (vm.keyExistsJson(json, ".paymentProxy")) revert("paymentProxy da co trong file deploy");
        if (!vm.keyExistsJson(json, ".usersProxy")) revert("chay make deploy-users truoc");
        Inputs memory i = Inputs({
            owner: vm.addr(pk),
            access: vm.parseJsonAddress(json, ".accessProxy"),
            branches: vm.parseJsonAddress(json, ".branchesProxy"),
            permission: vm.parseJsonAddress(json, ".permissionProxy"),
            duty: vm.parseJsonAddress(json, ".dutyProxy"),
            delegate: vm.parseJsonAddress(json, ".delegateProxy"),
            users: vm.parseJsonAddress(json, ".usersProxy"),
            ledger: vm.parseJsonAddress(json, ".ledgerProxy"),
            topupCap: uint128(vm.envOr("PAYMENT_TOPUP_CAP", uint256(DEFAULT_CAP)))
        });

        _broadcasting = true;
        vm.startBroadcast(pk);
        (address proxy, address impl) = deploy(i);
        vm.stopBroadcast();
        _broadcasting = false;

        vm.writeJson(vm.toString(proxy), path, ".paymentProxy");
        vm.writeJson(vm.toString(impl), path, ".paymentImpl");
        console2.log("paymentProxy", proxy);
        console2.log("topupCap", uint256(i.topupCap));
        console2.log("wrote", path);
    }
}
