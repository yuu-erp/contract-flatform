import { encodePacked, keccak256, toHex, type Hex } from 'viem'
import { mapLicense } from '../api/mappers'
import { normalizeHexAddress, toAddress } from '../address'
import type { LedgerContract } from '../contracts/ledger.contract'
import { asBigInt } from '../normalize'
import { PAYMENT_CASH, PAYMENT_TRANSFER } from '../sales-settings'
import { PERM } from '../team/perm-catalog'
import type { BranchTeam } from '../team/team'

/** `ILedger.EntryKind.Topup` */
export const LEDGER_KIND_TOPUP = 1

const TOPUP_KIND_MASK = 1 << LEDGER_KIND_TOPUP

export type TopupMethodUi = 'cash' | 'transfer'

export type WalletDeskTopupInput = {
  branchId: number
  customer: string
  amount: bigint
  method: TopupMethodUi
  /** Staff phải đang trong ca; Manager / Owner thì `false`. */
  needsDuty: boolean
}

export interface WalletDesk {
  simulated: boolean
  topup(input: WalletDeskTopupInput): Promise<void>
}

function topupMethodBit(method: TopupMethodUi): number {
  return method === 'cash' ? PERM.cashTopup : PERM.confirmTransfer
}

function ledgerMethod(method: TopupMethodUi): number {
  return method === 'cash' ? PAYMENT_CASH : PAYMENT_TRANSFER
}

function newRefId(branchId: number, actor: string): Hex {
  const nonce = crypto.getRandomValues(new Uint8Array(16))
  return keccak256(
    encodePacked(
      ['string', 'uint64', 'address', 'bytes32'],
      ['meta-topup', BigInt(branchId), toAddress(actor) as Hex, toHex(nonce, { size: 16 })],
    ),
  )
}

export function createChainWalletDesk(opts: {
  actor: string
  ledger: LedgerContract
  team: BranchTeam
}): WalletDesk {
  const actor = normalizeHexAddress(opts.actor)

  return {
    simulated: false,
    async topup(input) {
      const { branchId, customer, amount, method, needsDuty } = input
      if (amount <= 0n) throw new Error('Số tiền phải lớn hơn 0.')
      const bit = topupMethodBit(method)
      if (!(await opts.team.can(branchId, actor, 0, bit))) {
        const label = method === 'cash' ? 'nhận tiền mặt nạp ví' : 'xác nhận chuyển khoản'
        throw new Error(`Không có quyền ${label}: vào ca với vị trí có quyền này.`)
      }
      let shiftId = 0
      if (needsDuty) {
        const session = await opts.team.duty(branchId, actor)
        if (!session) throw new Error('Bạn đang ngoài ca. Vào ca trước khi nạp tiền.')
        shiftId = session.shiftId
      }
      const lic = mapLicense(await opts.ledger.licenseOf(actor))
      if (lic.moduleId !== 0 || (lic.kindsMask & TOPUP_KIND_MASK) === 0) {
        throw new Error(
          'Ví chưa có giấy phép Ledger topup (PLATFORM_OWNER: Ledger.setPoster ví staff, moduleId 0, kinds Topup).',
        )
      }
      if (amount > lic.maxAmount) {
        throw new Error(`Vượt trần mỗi bút toán (${lic.maxAmount.toString()} xu).`)
      }
      const refId = newRefId(branchId, actor)
      await opts.ledger.topup(
        {
          refId,
          branchId: String(branchId),
          actor,
          shiftId: String(shiftId),
        },
        toAddress(customer),
        String(ledgerMethod(method)),
        amount.toString(),
      )
    },
  }
}

/** Bản giả lập: chỉ kiểm quyền `can` nếu caller truyền. */
export function createMockWalletDesk(can?: (branchId: number, bit: number) => Promise<boolean> | boolean): WalletDesk {
  const gate = can ?? (() => true)
  return {
    simulated: true,
    async topup(input) {
      if (input.amount <= 0n) throw new Error('Số tiền phải lớn hơn 0.')
      const bit = topupMethodBit(input.method)
      if (!(await gate(input.branchId, bit))) {
        throw new Error('Không có quyền nạp tiền trong phiên giả lập.')
      }
    },
  }
}

/** Tiện cho test: parse maxAmount từ license. */
export async function readTopupCap(ledger: LedgerContract, poster: string): Promise<bigint> {
  const lic = mapLicense(await ledger.licenseOf(poster))
  return lic.kindsMask & TOPUP_KIND_MASK ? asBigInt(lic.maxAmount) : 0n
}