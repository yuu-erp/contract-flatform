import { decodeLedgerRecord, searchFullDB, termBranch, wallet } from '@meta-platform/chain'
import type { ChainTimeframe } from '@/components/dashboard/mock-data'
import type {
  ExpirationBucket,
  LoyaltyTrendPoint,
  MemberWalletAccount,
  StoreLoyaltyRecord,
  WalletTransactionRecord,
} from '@/components/dashboard/loyalty-mock-data'
import type { ChainStore } from '@/hooks/useChainBranches'
import {
  dayKey,
  formatGrowth,
  mapPool,
  businessStartDay,
  periodWindow,
  safe,
} from '@/contracts/chain-overview'
import { platformSource, rollupDays, SCOPE_BRANCH } from '@/contracts/platform-source'

/**
 * Trang Loyalty (/loyalty) trên hệ mới. Ví khách (token A) do Ledger giữ:
 *
 *   Ledger.rollup(BRANCH, id, ngày)  → nạp ví (walletTopup), cộng ví (walletCredit), trừ ví (walletSpend)
 *   Ledger.walletLiability(agentId)  → số dư ví khách hiện tại của cả agent
 *   FullDB `ledger` (lọc chi nhánh) → nhật ký giao dịch ví
 *
 * Điểm thưởng (token B), hạn điểm và danh sách thành viên chưa có trên hệ mới: để 0 / rỗng.
 */

const DAY_SECONDS = 86_400
const TX_PAGE = 100
const TX_CAP = 2_000

type DayFlow = {
  topup: number
  earned: number
  spendA: number
  grantB: number
  debitB: number
  expiredB: number
  newMembers: number
  txCount: number
}

export type LoyaltyTxKind = 'topup' | 'payment' | 'voucher' | 'refund' | 'grant' | 'other'

export type LoyaltyTx = {
  id: string
  member: string
  kind: LoyaltyTxKind
  /** Signed effect on the main wallet (token A), VND. */
  a: number
  /** Signed effect on reward points (token B). */
  b: number
  timestamp: number
  note: string
}

export type LoyaltyMember = {
  wallet: string
  memberId: string
  name: string
  balanceA: number
  balanceB: number
  batches: { id: string; amount: number; expiresAt: number }[]
}

export type LoyaltySlice = {
  storeId: string
  contract: string | null
  flows: Record<number, DayFlow>
  snapshotA: number
  snapshotB: number
  txs: LoyaltyTx[]
  txTotal: number
  members: LoyaltyMember[]
  membersReadable: boolean
  error: string | null
}

/** ILedger.EntryKind */
const KIND_TOPUP = 1
const KIND_WALLET_SPEND = 2
const KIND_TOPUP_REFUND = 4

function emptySlice(storeId: string, contract: string | null, error: string | null): LoyaltySlice {
  return {
    storeId,
    contract,
    flows: {},
    snapshotA: 0,
    snapshotB: 0,
    txs: [],
    txTotal: 0,
    members: [],
    membersReadable: false,
    error,
  }
}

async function readWalletTxs(store: ChainStore, oldestDay: number) {
  const { history } = platformSource()
  const txs: LoyaltyTx[] = []
  let total = 0
  for (let offset = 0; offset < TX_CAP; offset += TX_PAGE) {
    const page = await searchFullDB(history, store.agentId, 'ledger', {
      offset,
      limit: TX_PAGE,
      sortSlot: 0,
      ascending: false,
      filters: [termBranch(Number(store.branchId))],
      ranges: [],
    })
    let older = false
    for (const hit of page.items) {
      let row
      try {
        row = decodeLedgerRecord(hit.data)
      } catch {
        continue
      }
      if (dayKey(row.timestamp) < oldestDay) {
        older = true
        continue
      }
      const amount = Number(row.amount)
      const kind: LoyaltyTxKind | null =
        row.kind === KIND_TOPUP
          ? 'topup'
          : row.kind === KIND_WALLET_SPEND
            ? 'payment'
            : row.kind === KIND_TOPUP_REFUND
              ? 'refund'
              : null
      if (!kind) continue
      total += 1
      txs.push({
        id: String(hit.docId),
        member: row.customer.toLowerCase(),
        kind,
        a: kind === 'topup' ? amount : -amount,
        b: 0,
        timestamp: row.timestamp,
        note: row.reason ?? '',
      })
    }
    if (older || page.items.length < TX_PAGE || offset + page.items.length >= page.total) break
  }
  return { txs, total }
}

async function loadSlice(
  store: ChainStore,
  fromDay: number,
  toDay: number,
  withBalance: boolean,
): Promise<LoyaltySlice> {
  const contract = `ledger:${store.agentId}:${store.branchId}`
  try {
    const [rows, balance, txPage] = await Promise.all([
      safe(() => rollupDays(SCOPE_BRANCH, Number(store.branchId), fromDay, toDay), null),
      withBalance ? safe(() => platformSource().ledger.walletLiability(store.agentId), 0n) : 0n,
      safe(() => readWalletTxs(store, fromDay), { txs: [] as LoyaltyTx[], total: 0 }),
    ])
    const flows: Record<number, DayFlow> = {}
    ;(rows ?? []).forEach((row, index) => {
      const flow = wallet(row)
      flows[fromDay + index] = {
        topup: Number(flow.topup),
        earned: Number(flow.credit),
        spendA: Number(flow.spend),
        grantB: 0,
        debitB: 0,
        expiredB: 0,
        newMembers: 0,
        txCount: 0,
      }
    })
    for (const tx of txPage.txs) {
      const flow = flows[dayKey(tx.timestamp)]
      if (flow) flow.txCount += 1
    }
    return {
      storeId: store.id,
      contract,
      flows,
      snapshotA: Number(balance),
      snapshotB: 0,
      txs: txPage.txs,
      txTotal: txPage.total,
      members: [],
      membersReadable: false,
      error: rows == null ? 'Không đọc được Ledger.rollup' : null,
    }
  } catch (error) {
    return emptySlice(store.id, contract, error instanceof Error ? error.message : String(error))
  }
}

/**
 * Raw per-branch loyalty data for the period + previous period (so toggling
 * "So sánh với kỳ trước" or the chart granularity never refetches).
 * Số dư ví là của cả agent: chỉ gắn vào chi nhánh đầu tiên của mỗi agent để không cộng trùng.
 */
export async function loadChainLoyalty(timeframe: ChainTimeframe, stores: ChainStore[]) {
  const window = periodWindow(timeframe)
  const starts = stores.map((store) => businessStartDay(store.createdAt))
  const fromDay = window.allTime
    ? starts.length > 0
      ? Math.min(...starts)
      : window.toDay
    : Math.min(window.previousFromDay, window.toDay - 59)
  const firstOfAgent = new Set<string>()
  const seenAgents = new Set<number>()
  for (const store of stores) {
    if (seenAgents.has(store.agentId)) continue
    seenAgents.add(store.agentId)
    firstOfAgent.add(store.id)
  }
  return mapPool(stores, 3, (store) => loadSlice(store, fromDay, window.toDay, firstOfAgent.has(store.id)))
}

// ---------------------------------------------------------------------------
// View model for the page
// ---------------------------------------------------------------------------

export type LoyaltyMetrics = {
  scaleRatio: number
  depositVND: number
  spendVND: number
  mainBalanceVND: number
  transactingAccounts: number
  pointsIssued: number
  pointsRedeemed: number
  pointsRemaining: number
  pointsActiveAccounts: number
  accountsWithBalance: number
  activeToday: number
  active30d: number
  totalWalletTransactions: number
  validPoints: number
  expiring30dPoints: number
  expiredInPeriodPoints: number
}

export type LoyaltyGrowth = Partial<Record<keyof LoyaltyMetrics, string>>

export type ChainLoyaltyView = {
  metrics: LoyaltyMetrics
  /** Formatted growth vs. previous period; a key is missing when not computable. */
  growth: LoyaltyGrowth
  trend: LoyaltyTrendPoint[]
  expiration: ExpirationBucket[]
  stores: StoreLoyaltyRecord[]
  members: MemberWalletAccount[]
  transactionsByStore: Record<string, WalletTransactionRecord[]>
  coverage: {
    withLoyalty: number
    total: number
    membersReadable: number
    errors: string[]
  }
}

const sumFlows = (slices: LoyaltySlice[], from: number, to: number) => {
  const total: DayFlow = {
    topup: 0,
    earned: 0,
    spendA: 0,
    grantB: 0,
    debitB: 0,
    expiredB: 0,
    newMembers: 0,
    txCount: 0,
  }
  for (const slice of slices) {
    for (let day = from; day <= to; day += 1) {
      const flow = slice.flows[day]
      if (!flow) continue
      for (const key of Object.keys(total) as (keyof DayFlow)[]) total[key] += flow[key]
    }
  }
  return total
}

function txsIn(slices: LoyaltySlice[], from: number, to: number) {
  return slices.flatMap((slice) =>
    slice.txs.filter((tx) => {
      const day = dayKey(tx.timestamp)
      return day >= from && day <= to
    }),
  )
}

const distinct = (txs: LoyaltyTx[], keep: (tx: LoyaltyTx) => boolean = () => true) =>
  new Set(txs.filter(keep).map((tx) => tx.member)).size

const touchesA = (tx: LoyaltyTx) => tx.a !== 0
const touchesB = (tx: LoyaltyTx) => tx.b !== 0

function growth(current: number, previous: number) {
  return formatGrowth(BigInt(Math.round(current)), BigInt(Math.round(previous)))
}

const VN_OFFSET_SECONDS = 7 * 3600

/** "dd/MM/yyyy HH:mm" in Vietnam time (same shape as the mock data). */
function formatStamp(unixSeconds: number) {
  if (!unixSeconds) return '—'
  const date = new Date((unixSeconds + VN_OFFSET_SECONDS) * 1000)
  const two = (value: number) => String(value).padStart(2, '0')
  return `${two(date.getUTCDate())}/${two(date.getUTCMonth() + 1)}/${date.getUTCFullYear()} ${two(
    date.getUTCHours(),
  )}:${two(date.getUTCMinutes())}`
}

function dayDate(day: number) {
  return new Date(day * DAY_SECONDS * 1000)
}

const pad = (value: number) => String(value).padStart(2, '0')
const shortDay = (day: number) => {
  const date = dayDate(day)
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}`
}

type Bucket = { from: number; to: number; label: string; dateFull: string }

function buckets(from: number, to: number, granularity: 'day' | 'week' | 'month'): Bucket[] {
  const length = to - from + 1
  const mode = granularity === 'day' && length > 45 ? 'week' : granularity
  const list: Bucket[] = []
  if (mode === 'day') {
    for (let day = from; day <= to; day += 1) {
      const date = dayDate(day)
      list.push({
        from: day,
        to: day,
        label: shortDay(day),
        dateFull: `${shortDay(day)}/${date.getUTCFullYear()}`,
      })
    }
    // A one-day period ("Hôm nay") still needs two points to draw a line.
    if (list.length === 1) {
      const day = from - 1
      list.unshift({
        from: day,
        to: day,
        label: shortDay(day),
        dateFull: `${shortDay(day)}/${dayDate(day).getUTCFullYear()} (hôm trước)`,
      })
    }
    return list
  }
  if (mode === 'week') {
    let index = 1
    for (let start = from; start <= to; start += 7) {
      const end = Math.min(to, start + 6)
      list.push({
        from: start,
        to: end,
        label: `Tuần ${index}`,
        dateFull: `Tuần ${index} (${shortDay(start)} - ${shortDay(end)})`,
      })
      index += 1
    }
    return list
  }
  let start = from
  while (start <= to) {
    const date = dayDate(start)
    const nextMonth = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / 1000
    const end = Math.min(to, dayKey(nextMonth) - 1)
    list.push({
      from: start,
      to: end,
      label: `Tháng ${date.getUTCMonth() + 1}`,
      dateFull: `Tháng ${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`,
    })
    start = end + 1
  }
  return list
}

const EXPIRY_GROUPS: { label: string; maxDays: number }[] = [
  { label: 'Trong 7 ngày', maxDays: 7 },
  { label: '8 - 30 ngày', maxDays: 30 },
  { label: '31 - 90 ngày', maxDays: 90 },
  { label: '91 - 180 ngày', maxDays: 180 },
  { label: 'Trên 180 ngày', maxDays: Number.POSITIVE_INFINITY },
]

const KIND_LABEL: Record<LoyaltyTxKind, WalletTransactionRecord['category']> = {
  topup: 'Nạp ví',
  payment: 'Thanh toán',
  voucher: 'Đổi điểm',
  refund: 'Hoàn tiền',
  grant: 'Thưởng chiến dịch',
  other: 'Dịch vụ khác',
}

const regionOf = (store: ChainStore) =>
  store.resolved.region ?? (store.resolved.province || 'Chưa rõ khu vực')

export function buildChainLoyaltyView(
  slices: LoyaltySlice[],
  stores: ChainStore[],
  timeframe: ChainTimeframe,
  comparePrevious: boolean,
  granularity: 'day' | 'week' | 'month',
  now = new Date(),
): ChainLoyaltyView {
  const window = periodWindow(timeframe, now)
  const nowSeconds = Math.floor(now.getTime() / 1000)
  const today = dayKey(nowSeconds)
  const storeById = new Map(stores.map((store) => [store.id, store]))
  const live = slices.filter((slice) => slice.contract != null)

  // Period flows (DailyStats) and transaction-derived activity.
  const current = sumFlows(live, window.fromDay, window.toDay)
  const previous = sumFlows(live, window.previousFromDay, window.previousToDay)
  const currentTx = txsIn(live, window.fromDay, window.toDay)
  const previousTx = txsIn(live, window.previousFromDay, window.previousToDay)

  // Snapshots: contract totals; previous = rolled back over the current window.
  const snapshotA = live.reduce((total, slice) => total + slice.snapshotA, 0)
  const snapshotB = live.reduce((total, slice) => total + slice.snapshotB, 0)
  const netA = (flow: DayFlow) => flow.topup + flow.earned - flow.spendA
  const netB = (flow: DayFlow) => flow.grantB - flow.debitB - flow.expiredB
  const previousA = snapshotA - netA(current)
  const previousB = snapshotB - netB(current)

  // Members (a wallet can be a member of several branches: count it once).
  const memberByWallet = new Map<
    string,
    { member: LoyaltyMember; storeId: string; txs: number; last: number }
  >()
  for (const slice of live) {
    for (const member of slice.members) {
      const existing = memberByWallet.get(member.wallet)
      if (!existing) {
        memberByWallet.set(member.wallet, {
          member,
          storeId: slice.storeId,
          txs: 0,
          last: 0,
        })
      } else {
        existing.member = {
          ...existing.member,
          balanceA: Math.max(existing.member.balanceA, member.balanceA),
          balanceB: existing.member.balanceB + member.balanceB,
          batches: [...existing.member.batches, ...member.batches],
        }
      }
    }
    for (const tx of slice.txs) {
      const entry = memberByWallet.get(tx.member)
      if (!entry) continue
      entry.txs += 1
      entry.last = Math.max(entry.last, tx.timestamp)
    }
  }
  const allMembers = [...memberByWallet.values()]
  const accountsWithBalance = allMembers.filter(
    (entry) => entry.member.balanceA > 0 || entry.member.balanceB > 0,
  ).length

  // Expiry distribution from active reward batches.
  const expiration: ExpirationBucket[] = EXPIRY_GROUPS.map((group) => ({
    groupLabel: group.label,
    validPoints: 0,
    expiring30dPoints: 0,
    expiredPoints: 0,
  }))
  let validPoints = 0
  let expiring30dPoints = 0
  const seenBatch = new Set<string>()
  for (const slice of live) {
    for (const member of slice.members) {
      for (const batch of member.batches) {
        const key = `${slice.contract}:${batch.id}`
        if (seenBatch.has(key) || batch.amount <= 0) continue
        seenBatch.add(key)
        if (batch.expiresAt <= nowSeconds) continue // expired, not swept yet
        const daysLeft = Math.ceil((batch.expiresAt - nowSeconds) / DAY_SECONDS)
        const index = EXPIRY_GROUPS.findIndex((group) => daysLeft <= group.maxDays)
        const row = expiration[index === -1 ? EXPIRY_GROUPS.length - 1 : index]
        // Chart stacks the two segments: a batch is either "sắp hết hạn" (≤30 days) or "còn hiệu lực".
        validPoints += batch.amount
        if (daysLeft <= 30) {
          row.expiring30dPoints += batch.amount
          expiring30dPoints += batch.amount
        } else {
          row.validPoints += batch.amount
        }
      }
    }
  }

  const allTx = live.flatMap((slice) => slice.txs)
  const activeToday = distinct(allTx.filter((tx) => dayKey(tx.timestamp) === today))
  const activeYesterday = distinct(allTx.filter((tx) => dayKey(tx.timestamp) === today - 1))
  const active30d = distinct(allTx.filter((tx) => dayKey(tx.timestamp) > today - 30))
  const activePrev30d = distinct(
    allTx.filter((tx) => dayKey(tx.timestamp) > today - 60 && dayKey(tx.timestamp) <= today - 30),
  )

  const metrics: LoyaltyMetrics = {
    scaleRatio: 1,
    depositVND: current.topup,
    spendVND: current.spendA,
    mainBalanceVND: snapshotA,
    transactingAccounts: distinct(currentTx, touchesA),
    pointsIssued: current.grantB,
    pointsRedeemed: current.debitB,
    pointsRemaining: snapshotB,
    pointsActiveAccounts: distinct(currentTx, touchesB),
    accountsWithBalance,
    activeToday,
    active30d,
    // DailyStats.txCount: every A/B ledger op, incl. per-session net debits that
    // never create a Transaction record (the tx list only has top-up / payment / refund).
    totalWalletTransactions: current.txCount,
    validPoints,
    expiring30dPoints,
    expiredInPeriodPoints: current.expiredB,
  }

  const growthMap: LoyaltyGrowth = comparePrevious
    ? {
        depositVND: growth(current.topup, previous.topup),
        spendVND: growth(current.spendA, previous.spendA),
        mainBalanceVND: growth(snapshotA, previousA),
        transactingAccounts: growth(metrics.transactingAccounts, distinct(previousTx, touchesA)),
        pointsIssued: growth(current.grantB, previous.grantB),
        pointsRedeemed: growth(current.debitB, previous.debitB),
        pointsRemaining: growth(snapshotB, previousB),
        pointsActiveAccounts: growth(metrics.pointsActiveAccounts, distinct(previousTx, touchesB)),
        activeToday: growth(activeToday, activeYesterday),
        active30d: growth(active30d, activePrev30d),
        totalWalletTransactions: growth(current.txCount, previous.txCount),
        expiredInPeriodPoints: growth(current.expiredB, previous.expiredB),
      }
    : {}

  // Trend series: buckets over the period, previous period shifted by its offset.
  const shift = window.fromDay - window.previousFromDay
  // Net flow after each day, for rolling balances back from today's snapshot.
  const flowAfter = (day: number, net: (flow: DayFlow) => number) =>
    net(sumFlows(live, day + 1, window.toDay))
  const trend: LoyaltyTrendPoint[] = buckets(window.fromDay, window.toDay, granularity).map(
    (bucket) => {
      const flow = sumFlows(live, bucket.from, bucket.to)
      const prevFlow = sumFlows(live, bucket.from - shift, bucket.to - shift)
      return {
        label: bucket.label,
        dateFull: bucket.dateFull,
        depositVND: flow.topup,
        prevDepositVND: prevFlow.topup,
        spendVND: flow.spendA,
        prevSpendVND: prevFlow.spendA,
        mainBalanceVND: Math.max(0, snapshotA - flowAfter(bucket.to, netA)),
        issuedPoints: flow.grantB,
        prevIssuedPoints: prevFlow.grantB,
        redeemedPoints: flow.debitB,
        prevRedeemedPoints: prevFlow.debitB,
        rewardBalancePoints: Math.max(0, snapshotB - flowAfter(bucket.to, netB)),
        activeUsersCurrent: distinct(txsIn(live, bucket.from, bucket.to)),
        activeUsersPrev: distinct(txsIn(live, bucket.from - shift, bucket.to - shift)),
      }
    },
  )

  // Per-store table + transaction log.
  const storeRows: StoreLoyaltyRecord[] = []
  const transactionsByStore: Record<string, WalletTransactionRecord[]> = {}
  for (const slice of slices) {
    const store = storeById.get(slice.storeId)
    if (!store) continue
    const flow = sumFlows([slice], window.fromDay, window.toDay)
    const periodTx = txsIn([slice], window.fromDay, window.toDay)
    const last = slice.txs.reduce((max, tx) => Math.max(max, tx.timestamp), 0)
    storeRows.push({
      storeId: store.id,
      rank: 0,
      storeCode: `CN-${store.branchId}`,
      storeName: store.name || `Chi nhánh #${store.branchId}`,
      region: regionOf(store),
      address: store.resolved.address || store.location || '—',
      manager: store.phone ? `SĐT ${store.phone}` : '—',
      depositVND: flow.topup,
      mainSpendVND: flow.spendA,
      pointsIssued: flow.grantB,
      pointsRedeemed: flow.debitB,
      activeAccounts: distinct(periodTx),
      totalTransactions: flow.txCount,
      lastTransactionAt: formatStamp(last),
    })
    const memberInfo = new Map(slice.members.map((member) => [member.wallet, member]))
    transactionsByStore[store.id] = [...slice.txs]
      .sort((left, right) => right.timestamp - left.timestamp)
      .map((tx) => {
        const member = memberInfo.get(tx.member) ?? memberByWallet.get(tx.member)?.member
        return {
          id: `${slice.contract}:${tx.id}`,
          txCode: `TX-${tx.id}`,
          accountCode: member?.memberId || `${tx.member.slice(0, 6)}…${tx.member.slice(-4)}`,
          customerName: member?.name || 'Khách chưa đăng ký',
          storeName: store.name,
          walletType: tx.a !== 0 || tx.b === 0 ? 'main' : 'reward',
          category: KIND_LABEL[tx.kind],
          amountVND: tx.a,
          pointsDelta: tx.b,
          timestamp: formatStamp(tx.timestamp),
          sourceSystem: 'Loyalty',
        }
      })
  }
  storeRows
    .sort(
      (left, right) =>
        right.depositVND - left.depositVND || right.totalTransactions - left.totalTransactions,
    )
    .forEach((row, index) => {
      row.rank = index + 1
    })

  const members: MemberWalletAccount[] = allMembers
    .sort((left, right) => right.member.balanceA - left.member.balanceA || right.txs - left.txs)
    .map((entry, index) => {
      const store = storeById.get(entry.storeId)
      return {
        id: entry.member.wallet,
        rank: index + 1,
        accountCode: entry.member.memberId || entry.member.wallet,
        customerName: entry.member.name || 'Chưa đặt tên',
        homeStore: store?.name ?? '—',
        region: store ? regionOf(store) : 'Chưa rõ khu vực',
        mainBalanceVND: entry.member.balanceA,
        rewardPoints: entry.member.balanceB,
        totalTransactions: entry.txs,
        lastTransactionAt: formatStamp(entry.last),
      }
    })

  return {
    metrics,
    growth: growthMap,
    trend,
    expiration,
    stores: storeRows,
    members,
    transactionsByStore,
    coverage: {
      withLoyalty: live.length,
      total: slices.length,
      membersReadable: live.filter((slice) => slice.membersReadable).length,
      errors: slices.flatMap((slice) => (slice.error ? [slice.error] : [])),
    },
  }
}
