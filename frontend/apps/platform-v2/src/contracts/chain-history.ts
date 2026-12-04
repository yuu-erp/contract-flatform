import { decodeLedgerRecord, searchFullDB, type LedgerRecord } from '@meta-platform/chain'
import type { ChainStore } from '@/hooks/useChainBranches'
import type { GlobalHistoryRecord, HistoryUnifiedStatus } from '@/components/dashboard/history-mock-data'
import { mapPool, safe } from '@/contracts/chain-overview'
import { platformSource } from '@/contracts/platform-source'

/**
 * Trang Lịch sử từ Ledger hệ mới. Mỗi bút toán (FullDB `ledger` của từng agent) → một bản ghi:
 *   Topup / TopupRefund        → Nạp tiền
 *   WalletSpend / DirectSale    → Chi tiêu (NET) hoặc Đơn hàng F&B (IQR)
 *   SaleRefund                  → Chi tiêu / F&B (huỷ – hoàn tiền)
 *   Adjust                      → Chi tiêu (điều chỉnh tăng / giảm)
 * Chưa có trên hệ mới: ticket kỹ thuật, chiến dịch, phiên máy, điểm thưởng riêng.
 * Mỗi agent đọc tối đa LEDGER_CAP bút toán mới nhất.
 */

export type ChainHistory = {
  records: GlobalHistoryRecord[]
  /** Per store: what could not be read (null = all read). */
  errors: Record<string, string | null>
  /** Sessions view of the dashboard-chain-fields upgrade answered for at least one branch. */
  sessionsLive: boolean
}

const LEDGER_PAGE = 100
const LEDGER_CAP = 500

/** ILedger.EntryKind */
const KIND = { Topup: 1, WalletSpend: 2, DirectSale: 3, TopupRefund: 4, SaleRefund: 5, Adjust: 6 } as const
/** Phương thức thanh toán (bit): 1 tiền mặt, 2 chuyển khoản, 4 thẻ, 8 ví. */
const METHOD_LABEL: Record<number, string> = {
  1: 'Tiền mặt',
  2: 'Chuyển khoản / QR',
  4: 'Thẻ',
  8: 'Ví khách',
}
/** Dịch vụ (bit): 1 NET, 2 IQR. */
const SERVICE_NET = 1
const SERVICE_IQR = 2

const vnd = new Intl.NumberFormat('vi-VN')
const shortWallet = (wallet: string) => (wallet ? `${wallet.slice(0, 6)}…${wallet.slice(-4)}` : '—')
const isZero = (address: string) => !address || /^0x0*$/.test(address)

const VN_TIME = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/** "DD/MM/YYYY HH:mm" and "DD/MM/YYYY" in Vietnam time. */
function vnTime(seconds: number) {
  if (!seconds) return { timestamp: '—', dateOnly: '—' }
  const parts = Object.fromEntries(VN_TIME.formatToParts(new Date(seconds * 1000)).map((p) => [p.type, p.value]))
  const dateOnly = `${parts.day}/${parts.month}/${parts.year}`
  return { timestamp: `${dateOnly} ${parts.hour === '24' ? '00' : parts.hour}:${parts.minute}`, dateOnly }
}

function recordOf(store: ChainStore, docId: number, row: LedgerRecord): GlobalHistoryRecord | null {
  const at = {
    storeId: store.id,
    storeName: store.name,
    region: store.resolved.region ?? (store.resolved.province || 'Chưa rõ khu vực'),
    ...vnTime(row.timestamp),
    sortEpoch: row.timestamp * 1000,
  }
  const amount = Number(row.amount)
  const wallet = isZero(row.customer) ? '' : row.customer
  const who = { walletAddress: wallet || undefined, accountCode: wallet ? shortWallet(wallet) : undefined }
  const method = METHOD_LABEL[row.method] ?? (row.kind === KIND.WalletSpend ? 'Ví khách' : '—')
  // Mã bản ghi theo docId của FullDB (duy nhất); refId vẫn tìm được qua aliases.
  const refShort = String(docId).padStart(6, '0')
  const aliases = [row.refId, String(docId)]
  const fnb = row.service === SERVICE_IQR
  const serviceLabel = fnb ? 'IQR · F&B / dịch vụ' : row.service === SERVICE_NET ? 'NET · Giờ chơi' : 'Dịch vụ'
  const step = (title: string, tone: 'cyan' | 'orange' | 'neutral' = 'cyan') => [
    {
      time: at.timestamp,
      title,
      actor: row.actor && !isZero(row.actor) ? shortWallet(row.actor) : 'Hệ thống',
      note: `Bút toán ${row.refId.slice(0, 18)}… trên Ledger${row.reason ? ` • ${row.reason}` : ''}`,
      tone,
    },
  ]
  const common = {
    aliases,
    ...at,
    ...who,
    sourceSystem: (fnb ? 'iQR Ordering' : 'POS Thu ngân') as GlobalHistoryRecord['sourceSystem'],
  }

  if (row.kind === KIND.Topup || row.kind === KIND.TopupRefund) {
    const refund = row.kind === KIND.TopupRefund
    const status: HistoryUnifiedStatus = refund ? 'cancelled' : 'completed'
    return {
      ...common,
      recordId: `NAP-${store.branchId}-${refShort}`,
      category: 'topup',
      categoryLabel: 'Nạp tiền',
      requiredService: 'loyalty',
      status,
      statusLabel: refund ? 'Hoàn nạp' : 'Thành công',
      topupAmountVND: refund ? -amount : amount,
      paymentMethod: method,
      channelLabel: 'Ledger · Nạp ví',
      summaryTitle: refund ? `Hoàn ${vnd.format(amount)}đ đã nạp` : `Nạp ${vnd.format(amount)}đ vào ví chính`,
      summarySubtitle: method,
      timeline: step(refund ? 'Hoàn tiền nạp ví' : 'Nạp ví được ghi nhận', refund ? 'orange' : 'cyan'),
      operationalModuleTarget: { page: 'revenue', label: 'Mở Doanh thu tiệm' },
    }
  }

  if (
    row.kind === KIND.WalletSpend ||
    row.kind === KIND.DirectSale ||
    row.kind === KIND.SaleRefund ||
    row.kind === KIND.Adjust
  ) {
    const refund = row.kind === KIND.SaleRefund
    const adjust = row.kind === KIND.Adjust
    const down = adjust && row.method === 2
    const status: HistoryUnifiedStatus = refund ? 'cancelled' : 'completed'
    const label = refund
      ? 'Hoàn tiền'
      : adjust
        ? down
          ? 'Điều chỉnh giảm'
          : 'Điều chỉnh tăng'
        : row.kind === KIND.WalletSpend
          ? 'Trừ ví'
          : 'Bán trực tiếp'
    const signedAmount = refund || down ? -amount : amount
    return {
      ...common,
      recordId: `${fnb ? 'FNB' : 'CT'}-${store.branchId}-${refShort}`,
      category: fnb && !adjust ? 'fnb_order' : 'spending',
      categoryLabel: fnb && !adjust ? 'Đơn hàng F&B' : 'Chi tiêu',
      requiredService: fnb ? 'iqr' : 'machine_open',
      status,
      statusLabel: refund ? 'Hoàn tiền' : 'Thành công',
      spendingAmountVND: signedAmount,
      paymentMethod: adjust ? '—' : method,
      serviceTypeLabel: serviceLabel,
      channelLabel: `Ledger · ${label}`,
      summaryTitle: `${label} ${vnd.format(amount)}đ`,
      summarySubtitle: `${serviceLabel}${adjust ? '' : ` • ${method}`}`,
      timeline: step(label, refund || down ? 'orange' : 'cyan'),
      operationalModuleTarget: fnb
        ? { page: 'fnb', label: 'Mở Dịch vụ F&B' }
        : { page: 'revenue', label: 'Mở Doanh thu tiệm' },
    }
  }
  return null
}

type AgentRead = { agentId: number; records: GlobalHistoryRecord[]; error: string | null }

async function loadAgent(agentId: number, stores: ChainStore[]): Promise<AgentRead> {
  const byBranch = new Map(stores.map((store) => [Number(store.branchId), store]))
  const { history } = platformSource()
  const records: GlobalHistoryRecord[] = []
  try {
    for (let offset = 0; offset < LEDGER_CAP; offset += LEDGER_PAGE) {
      const page = await searchFullDB(history, agentId, 'ledger', {
        offset,
        limit: LEDGER_PAGE,
        sortSlot: 0,
        ascending: false,
        filters: [],
        ranges: [],
      })
      for (const hit of page.items) {
        const row = safeDecode(hit.data)
        if (!row) continue
        const store = byBranch.get(row.branchId)
        if (!store) continue
        const record = recordOf(store, hit.docId, row)
        if (record) records.push(record)
      }
      if (page.items.length < LEDGER_PAGE || offset + page.items.length >= page.total) break
    }
    return { agentId, records, error: null }
  } catch {
    return { agentId, records, error: 'Không đọc được sổ Ledger' }
  }
}

function safeDecode(data: `0x${string}`) {
  try {
    return decodeLedgerRecord(data)
  } catch {
    return null
  }
}

export async function loadChainHistory(stores: ChainStore[]): Promise<ChainHistory> {
  const byAgent = new Map<number, ChainStore[]>()
  for (const store of stores) byAgent.set(store.agentId, [...(byAgent.get(store.agentId) ?? []), store])
  const results = await mapPool([...byAgent.entries()], 2, ([agentId, list]) =>
    safe(() => loadAgent(agentId, list), { agentId, records: [], error: 'Không đọc được sổ Ledger' }),
  )
  const errors: Record<string, string | null> = {}
  for (const result of results) {
    for (const store of byAgent.get(result.agentId) ?? []) errors[store.id] = result.error
  }
  return {
    records: results.flatMap((result) => result.records).sort((a, b) => b.sortEpoch - a.sortEpoch),
    errors,
    sessionsLive: false,
  }
}

/** Timeframe check on real dates (the sample check is pinned to October 2026). */
export function isChainRecordInTimeframe(
  record: GlobalHistoryRecord,
  filter: { timeframe: string; customDate: { mode: string; singleDate: string; startDate: string; endDate: string } },
  now = Date.now(),
) {
  if (filter.timeframe === 'all') return true
  const day = 86_400_000
  const vnOffset = 7 * 3_600_000
  // Start of today in Vietnam time, as epoch ms.
  const today = Math.floor((now + vnOffset) / day) * day - vnOffset
  if (filter.timeframe === 'today') return record.sortEpoch >= today
  if (filter.timeframe === '7d') return record.sortEpoch >= today - 6 * day
  if (filter.timeframe === '30d') return record.sortEpoch >= today - 29 * day
  if (filter.timeframe === 'custom') {
    const [d, m, y] = record.dateOnly.split('/')
    const iso = `${y}-${m}-${d}`
    if (filter.customDate.mode === 'single') return iso === filter.customDate.singleDate
    return iso >= filter.customDate.startDate && iso <= filter.customDate.endDate
  }
  return true
}
