// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {PlatformFixture} from "../utils/PlatformFixture.sol";
import {DeployModule} from "../../script/DeployModule.s.sol";
import {DeployResource} from "../../script/DeployResource.s.sol";
import {MockModulePoster} from "../utils/MockLedgerPoster.sol";
import {IRegistry} from "../../src/interfaces/IRegistry.sol";
import {ILedger} from "../../src/interfaces/ILedger.sol";
import {Resource} from "../../src/shared/resource/Resource.sol";

/// @notice Cắm module mẫu (id 5 "karaoke") bằng quy trình chuẩn F4, không nâng cấp nền tảng.
contract PlugKaraoke is DeployModule {
    function plug(address owner, Platform memory p, address seller) external {
        ModuleSpec memory s;
        s.id = 5;
        s.name = "karaoke";
        s.flags = 2; // FLAG_SALES
        s.permValid = 0x0F;
        s.permManagerOnly = 0x08;
        s.contracts = new address[](1);
        s.contracts[0] = seller;
        s.posters = new Poster[](1);
        s.posters[0] = Poster(seller, 0x6C, 1_000_000);
        s.writers = new Writer[](1);
        s.writers[0].contractAddr = seller;
        s.writers[0].kinds = new string[](1);
        s.writers[0].kinds[0] = "karaoke_rooms";
        s.hookKey = keccak256("hook.karaoke");
        s.hook = seller;
        _plug(owner, p, s);
    }
}

contract DeployModuleTest is PlatformFixture {
    function test_plugNewModule_endToEnd() public {
        MockModulePoster seller = new MockModulePoster(address(ledger));
        PlugKaraoke plugger = new PlugKaraoke();
        plugger.plug(
            platformOwner,
            DeployModule.Platform({
                registry: address(modules), history: address(historyIndex), ledger: address(ledger)
            }),
            address(seller)
        );

        IRegistry.Module memory m = modules.getModule(5);
        assertEq(uint8(m.status), uint8(IRegistry.ModuleStatus.Active));
        assertEq(m.permManagerOnly, 0x08);
        (bool known, uint8 id) = modules.moduleOf(address(seller));
        assertTrue(known);
        assertEq(id, 5);
        assertEq(ledger.licenseOf(address(seller)).moduleId, 5);
        assertTrue(historyIndex.canWrite(address(seller), "karaoke_rooms"));
        assertEq(modules.addressOf(keccak256("hook.karaoke")), address(seller));

        // Bán được ngay ở chi nhánh bật module 5 (bit 16), không nâng cấp contract nào.
        vm.prank(platformAdmin);
        uint64 a = registry.createAgent(agentOwner, NET | 16, _profile("Karaoke"));
        uint64 b = _createBranch(a, "k.vn", NET | 16);
        vm.prank(agentOwner);
        sales.setAgentPaymentMethods(a, 15);
        seller.directSale(
            ILedger.Ctx({refId: bytes32(uint256(1)), branchId: b, actor: address(1), shiftId: 0}),
            address(0),
            1,
            50_000,
            0
        );
        assertEq(
            ledger.moduleRollup(2, b, 5, ledger.dayOf(b, block.timestamp), ledger.dayOf(b, block.timestamp))[0][0],
            50_000
        );
    }

    function test_plugExistingModule_updatesCatalog() public {
        PlugKaraoke k = new PlugKaraoke();
        k.plug(
            platformOwner,
            DeployModule.Platform({
                registry: address(modules), history: address(historyIndex), ledger: address(ledger)
            }),
            address(new MockModulePoster(address(ledger)))
        );
        assertEq(modules.getModule(5).version, 1);
        // cắm lại lần hai → updateModule, version tăng
        k.plug(
            platformOwner,
            DeployModule.Platform({
                registry: address(modules), history: address(historyIndex), ledger: address(ledger)
            }),
            address(new MockModulePoster(address(ledger)))
        );
        assertEq(modules.getModule(5).version, 2);
    }

    function test_deployResource_onExistingPlatform() public {
        (address proxy,) = new DeployResource()
            .deploy(address(access), address(branches), address(agentAccess), address(delegate), address(modules));
        uint64 a = _createAgent(agentOwner);
        uint64 b = _createBranch(a, "r.vn", NET);
        vm.prank(agentOwner);
        uint64 id = Resource(proxy).registerDevice(b, 1, makeAddr("pc1"), "PC-01");
        assertEq(id, 1);
    }
}
