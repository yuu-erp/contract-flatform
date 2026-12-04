import { toHex, type Hex } from 'viem'
import { normalizeHexAddress, toAddress } from '../address'
import { PAYMENT_CASH, PAYMENT_TRANSFER } from '../sales-settings'
import { PERM } from '../team/perm-catalog'
import type { BranchTeam } from '../team/team'

/** `ILedger.EntryKind.Topup` */
export const LEDGER_KIND_TOPUP = 1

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

/** Khoá idempotent của một lượt nạp: gửi lại cùng giá trị thì PaymentAccounts / Ledger từ chối (`RefIdUsed`). */
export function newClientRef(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): Hex {
  return toHex(random(32))
}

/** Lớp gọi `PaymentAccounts` (sinh từ ABI) — tách type để test. */
export type PaymentAccountsWriter = {
  topup(branchId: unknown, customer: unknown, method: unknown, amount: unknown, clientRef: unknown): Promise<unknown>
}

/**
 * Nạp ví tại quầy qua `PaymentAccounts.topup` (poster thanh toán có giấy phép Ledger, ADR 0031).
 * Ví staff **không** gọi thẳng Ledger. Contract tự kiểm quyền / ca / khách, tự sinh `refId`. Client chỉ kiểm trước để
 * báo lỗi dễ hiểu.
 */
export function createChainWalletDesk(opts: {
  actor: string
  payments: PaymentAccountsWriter
  team: BranchTeam
  clientRef?: () => Hex
}): WalletDesk {
  const actor = normalizeHexAddress(opts.actor)
  const clientRef = opts.clientRef ?? (() => newClientRef())

  return {
    simulated: false,
    async topup(input) {
      const { branchId, customer, amount, method, needsDuty } = input
      if (amount <= 0n) throw new Error('Số tiền phải lớn hơn 0.')
      if (needsDuty && !(await opts.team.duty(branchId, actor))) throw new Error('Bạn đang ngoài ca. Vào ca trước khi nạp tiền.')
      if (!(await opts.team.can(branchId, actor, 0, topupMethodBit(method)))) {
        const label = method === 'cash' ? 'nhận tiền mặt nạp ví' : 'xác nhận chuyển khoản'
        throw new Error(`Không có quyền ${label}: vào ca với vị trí có quyền này.`)
      }
      await opts.payments.topup(String(branchId), toAddress(customer), String(ledgerMethod(method)), amount.toString(), clientRef())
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
