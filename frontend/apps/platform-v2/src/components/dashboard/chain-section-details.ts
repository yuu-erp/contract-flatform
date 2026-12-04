import {
  type ChainOverview,
  dayKey,
  formatGrowth,
  formatWithScale,
  periodWindow,
  scaleOf,
  unitOf,
} from '@/contracts/chain-overview'
import type { ChainStore } from '@/hooks/useChainBranches'
import type { SectionDetailInfo, ChainTimeframe } from './mock-data'

const vn = new Intl.NumberFormat('vi-VN')

function money(value: bigint) {
  const scale = scaleOf(value)
  const unit = unitOf(scale)
  return `${formatWithScale(value, scale)}${unit ? ` ${unit}` : ''} VND`
}

function regionOf(store: ChainStore) {
  return store.resolved.region ?? (store.resolved.province || 'Chưa rõ khu vực')
}

function growthNote(current: bigint, previous: bigint, compareLabel: string) {
  const text = formatGrowth(current, previous)
  const verb = text.startsWith('-') ? 'Giảm' : 'Tăng'
  return `${verb} ${text} ${compareLabel}`
}

/**
 * "Tổng quan" detail page (opened from the Số tiệm card) built from chain data:
 * the 3 highlight cards and the per-region table, for the branches currently in
 * the filter scope.
 */
export function buildChainOverviewDetail(
  base: SectionDetailInfo,
  stores: ChainStore[],
  chain: ChainOverview,
  timeframe: ChainTimeframe,
  compareLabel: string,
  /** Filter "So sánh với kỳ trước": off → no growth notes, no growth column. */
  comparePrevious = true,
): SectionDetailInfo {
  const window = periodWindow(timeframe)
  const createdDay = (store: ChainStore) => dayKey(store.createdAt)
  const newBranches = stores.filter(
    (store) => store.createdAt > 0 && createdDay(store) >= window.fromDay && createdDay(store) <= window.toDay,
  ).length
  // Branches that already existed before the period (and are still active).
  const previousBranches = stores.filter(
    (store) => store.createdAt > 0 && createdDay(store) < window.fromDay,
  ).length
  const machines = stores.reduce((total, store) => total + (store.machines ?? 0), 0)
  const online = stores.reduce((total, store) => total + (store.onlineMachines ?? 0), 0)
  const withNet = stores.filter((store) => store.machines != null).length

  let revenue = 0n
  let previousRevenue = 0n
  const regions = new Map<
    string,
    { stores: number; machines: number; revenue: bigint; previous: bigint }
  >()
  for (const store of stores) {
    const row = chain.branchRevenue[store.id]
    const current = BigInt(row?.current ?? '0')
    const previous = BigInt(row?.previous ?? '0')
    revenue += current
    previousRevenue += previous
    const key = regionOf(store)
    const region = regions.get(key) ?? { stores: 0, machines: 0, revenue: 0n, previous: 0n }
    region.stores += 1
    region.machines += store.machines ?? 0
    region.revenue += current
    region.previous += previous
    regions.set(key, region)
  }

  const branchNote = !comparePrevious
    ? newBranches > 0
      ? `+${newBranches} tiệm mới trong kỳ`
      : 'Không có tiệm mới trong kỳ'
    : newBranches === 0
      ? 'Không có tiệm mới trong kỳ'
      : previousBranches === 0
        ? `+${newBranches} tiệm mới • kỳ trước chưa có tiệm`
        : `+${newBranches} tiệm mới • ${growthNote(BigInt(stores.length), BigInt(previousBranches), compareLabel)}`

  const tableRows = [...regions.entries()]
    .sort(
      ([, left], [, right]) =>
        (right.revenue > left.revenue ? 1 : right.revenue < left.revenue ? -1 : 0) ||
        right.stores - left.stores,
    )
    .map(([name, region]) => [
      name,
      `${vn.format(region.stores)} tiệm`,
      `${vn.format(region.machines)} máy`,
      ...(comparePrevious ? [formatGrowth(region.revenue, region.previous)] : []),
      money(region.revenue),
    ])

  return {
    ...base,
    subtitle: 'Toàn cảnh kinh doanh và vận hành hệ thống, số liệu đọc trực tiếp trên chuỗi',
    highlights: [
      { label: 'Số tiệm', value: `${vn.format(stores.length)} tiệm`, note: branchNote },
      {
        label: 'Số máy cài',
        value: `${vn.format(machines)} máy`,
        note: `${vn.format(online)} máy đang online • ${withNet}/${stores.length} chi nhánh có NetCafe`,
      },
      {
        label: 'Tổng doanh thu',
        value: money(revenue),
        note: comparePrevious
          ? growthNote(revenue, previousRevenue, compareLabel)
          : 'Doanh thu tiền máy + F&B trong kỳ',
      },
    ],
    tableTitle: 'Khu vực hoạt động (theo doanh thu trong kỳ)',
    tableHeaders: comparePrevious
      ? ['Khu vực', 'Số tiệm', 'Tổng máy', 'Tăng trưởng doanh thu', 'Doanh thu kỳ']
      : ['Khu vực', 'Số tiệm', 'Tổng máy', 'Doanh thu kỳ'],
    tableRows:
      tableRows.length > 0
        ? tableRows
        : [['Không có chi nhánh trong phạm vi lọc', '—', '—', ...(comparePrevious ? ['—'] : []), '—']],
  }
}
