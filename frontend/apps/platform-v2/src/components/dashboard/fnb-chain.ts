import { chainReady, toVietnamHours } from '@/contracts/chain-hours'
import { blankNumbers } from './blank-data'
import {
  type ChainAnalytics,
  type ChainDish,
  dayLabel,
  growthPct,
  mergeDishes,
  storeLabels,
  sumBy,
} from '@/contracts/chain-analytics'
import {
  type ComputedFnbAnalyticsData,
  type FnbProductItem,
  type FnbStorePerformanceItem,
  formatVnNumber,
} from './fnb-mock-data'

/**
 * F&B page from the chain (BranchDashboard service overview + top dishes).
 *
 * On chain today: F&B revenue, successful / cancelled orders, unique customers,
 * AOV per branch and period; top dishes (name, quantity, revenue) per branch.
 * Not on chain (keeps the sample value, tagged "Dữ liệu mẫu", see docs/chain-smc-plan.md):
 *   drink / food category, brand, unit cost (COGS), hourly & weekday split,
 *   F&B order list, linkage order ↔ gaming session, today's revenue.
 */

const toMillions = (vnd: number) => Number((vnd / 1e6).toFixed(3))
const pct = (current: number, previous: number) => {
  const value = growthPct(current, previous)
  return value == null ? 0 : Number(value.toFixed(1))
}
/** Full VND, grouped by thousands: 100.000 VND, 1.000.000 VND. */
const moneyVnd = (vnd: number) => `${formatVnNumber(vnd)} VND`
const deltaText = (current: number, previous: number, unit: (n: number) => string) => {
  const delta = current - previous
  return `${delta >= 0 ? '+' : '−'}${unit(Math.abs(delta))}`
}

function toProducts(dishes: Array<ChainDish & { category?: string }>, storeCount: (name: string) => number): FnbProductItem[] {
  return dishes.map((dish, index) => ({
    id: `chain-dish-${index}`,
    rank: index + 1,
    name: dish.name,
    categoryGroup: 'drink',
    subCategory: dish.category || 'Chưa phân loại',
    brandId: '',
    brandName: '—',
    iconType: 'snack',
    quantitySold: dish.orders,
    revenueMillions: toMillions(dish.revenue),
    ordersCount: dish.orders,
    unitPriceVnd: dish.orders > 0 ? Math.round(dish.revenue / dish.orders) : 0,
    growthPercent: 0,
    storeCount: storeCount(dish.name),
  }))
}

export function fnbChainFlags(analytics: ChainAnalytics) {
  const dishes = analytics.branches.map((branch) => branch.fields.dishes)
  const hourly = analytics.branches.map((branch) => branch.fields.fnbHourly)
  const daily = analytics.branches.map((branch) => branch.fields.fnbDaily)
  const today = Math.floor(Date.now() / 1000 / 86_400)
  return {
    dishesDeployed: dishes.every((list) => list != null),
    hourlyDeployed: hourly.every((row) => row != null),
    dailyDeployed: daily.every((rows) => rows != null),
    categoryLive: dishes.every((list) => list != null) && dishes.flat().some((dish) => !!dish?.category),
    hourlyLive: hourly.every((row) => row != null) && hourly.some((row) => chainReady(row?.revenue) || chainReady(row?.orders)),
    weekdayLive: daily.every((rows) => rows != null) && daily.some((rows) => rows?.some((row) => row.revenue > 0 || row.orders > 0)),
    todayLive: daily.every((rows) => rows != null) && daily.some((rows) => rows?.some((row) => row.day === today && (row.revenue > 0 || row.orders > 0))),
  }
}

/**
 * Sample data with every figure removed. Only its shape is kept (hour / weekday rows keep
 * their labels with zero values) so blocks the chain cannot fill yet show '—' or empty.
 */
function blankSample(sample: ComputedFnbAnalyticsData): ComputedFnbAnalyticsData {
  const blank = blankNumbers(sample)
  return {
    ...blank,
    hourlyBuckets: sample.hourlyBuckets.map((row) => ({
      ...row,
      sharePercent: 0,
      revenueMillions: 0,
      ordersCount: 0,
      isPeak: false,
    })),
    weekdayPerformance: sample.weekdayPerformance.map((row) => ({
      ...row,
      revenueBillions: 0,
      revenueMillions: 0,
      ordersCount: 0,
      shareOfTotalPercent: 0,
      isPeak: false,
    })),
  }
}

export function toChainFnbData(
  analytics: ChainAnalytics,
  rawSample: ComputedFnbAnalyticsData,
): ComputedFnbAnalyticsData {
  const sample = blankSample(rawSample)
  const { branches, window } = analytics
  const revenue = sumBy(branches, (b) => b.fnbRevenue)
  const prevRevenue = sumBy(branches, (b) => b.prevFnbRevenue)
  const orders = sumBy(branches, (b) => b.fnbOrders)
  const prevOrders = sumBy(branches, (b) => b.prevFnbOrders)
  const sessions = sumBy(branches, (b) => b.sessions)
  const machineRevenue = sumBy(branches, (b) => b.machineRevenue)
  const aov = orders > 0 ? Math.round(revenue / orders) : 0
  const prevAov = prevOrders > 0 ? Math.round(prevRevenue / prevOrders) : 0
  const rangedLists = branches.map((branch) => branch.fields.dishes)
  const dishesDeployed = rangedLists.every((list) => list != null)
  const ranged = dishesDeployed
    ? (() => {
        const merged = new Map<string, ChainDish & { category: string }>()
        for (const dish of rangedLists.flat()) {
          if (!dish) continue
          const key = dish.name.toLowerCase()
          const current = merged.get(key) ?? { name: dish.name, orders: 0, revenue: 0, category: dish.category }
          current.orders += dish.orders
          current.revenue += dish.revenue
          if (!current.category && dish.category) current.category = dish.category
          merged.set(key, current)
        }
        return [...merged.values()].sort((a, b) => b.revenue - a.revenue)
      })()
    : null
  const dishes = ranged ?? mergeDishes(branches)
  const items = dishes.reduce((sum, d) => sum + d.orders, 0)
  const revenueMillions = toMillions(revenue)
  const storeCount = branches.length
  const storesSelling = (name: string) =>
    branches.filter((b) => b.dishes.some((d) => d.name.toLowerCase() === name.toLowerCase())).length

  const allProducts = toProducts(dishes, storesSelling)
  const top = dishes[0]

  const labels = storeLabels(branches)
  const storePerformances: FnbStorePerformanceItem[] = [...branches]
    .sort((a, b) => b.fnbRevenue - a.fnbRevenue)
    .map((branch, index) => {
      const branchItems = branch.dishes.reduce((sum, d) => sum + d.orders, 0)
      return {
        storeId: branch.store.id,
        rank: index + 1,
        storeName: labels.get(branch.store.id) ?? branch.store.name,
        region: branch.store.resolved.region ?? (branch.store.resolved.province || 'Chưa rõ khu vực'),
        fnbRevenueMillions: toMillions(branch.fnbRevenue),
        fnbOrders: branch.fnbOrders,
        avgOrderValueVnd: branch.fnbOrders > 0 ? Math.round(branch.fnbRevenue / branch.fnbOrders) : 0,
        itemsSold: branchItems,
        drinkSharePercent: 0,
        foodSharePercent: 0,
        growthPercent: pct(branch.fnbRevenue, branch.prevFnbRevenue),
        peakHourWindow: '—',
        topProducts: branch.dishes.slice(0, 4).map((d) => ({
          name: d.name,
          category: 'Chưa phân loại',
          quantity: d.orders,
          revenueMillions: toMillions(d.revenue),
        })),
        topBrands: [],
        hourlyDistribution: [],
      }
    })

  const dateRangeLabel =
    window.fromDay === window.toDay
      ? `Ngày ${dayLabel(window.toDay)}`
      : `${dayLabel(window.fromDay)} - ${dayLabel(window.toDay)} (${window.toDay - window.fromDay + 1} ngày)`

  const flags = fnbChainFlags(analytics)
  const vietnamRevenue = Array(24).fill(0) as number[]
  const vietnamOrders = Array(24).fill(0) as number[]
  if (flags.hourlyLive) {
    for (const row of branches.map((branch) => branch.fields.fnbHourly)) {
      toVietnamHours(row?.revenue ?? []).forEach((value, hour) => {
        vietnamRevenue[hour] += value
      })
      toVietnamHours(row?.orders ?? []).forEach((value, hour) => {
        vietnamOrders[hour] += value
      })
    }
  }
  const hourTotal = vietnamRevenue.reduce((sum, value) => sum + value, 0) || 1
  const hourlyBuckets = Array.from({ length: 8 }, (_, index) => {
    const bucketRevenue = vietnamRevenue.slice(index * 3, index * 3 + 3).reduce((sum, value) => sum + value, 0)
    const from = String(index * 3).padStart(2, '0')
    const to = String(index * 3 + 3).padStart(2, '0')
    return {
      id: `h-${from}`,
      label: `${from}:00 – ${to}:00`,
      shortLabel: `${from}–${to}h`,
      sharePercent: (bucketRevenue / hourTotal) * 100,
      revenueMillions: toMillions(bucketRevenue),
      ordersCount: vietnamOrders.slice(index * 3, index * 3 + 3).reduce((sum, value) => sum + value, 0),
      isPeak: false,
    }
  })
  const peakRevenue = Math.max(...hourlyBuckets.map((bucket) => bucket.revenueMillions))
  hourlyBuckets.forEach((bucket) => {
    bucket.isPeak = bucket.revenueMillions > 0 && bucket.revenueMillions === peakRevenue
  })
  const weekdayNames = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']
  const weekdayBuckets = weekdayNames.map((label) => ({ dayLabel: label, revenue: 0, orders: 0 }))
  const todayKey = Math.floor(Date.now() / 1000 / 86_400)
  let todayRevenue = 0
  if (flags.dailyDeployed) {
    for (const rows of branches.map((branch) => branch.fields.fnbDaily ?? [])) {
      for (const row of rows) {
        const weekday = new Date(row.day * 86_400 * 1000).getUTCDay()
        weekdayBuckets[weekday].revenue += row.revenue
        weekdayBuckets[weekday].orders += row.orders
        if (row.day === todayKey) todayRevenue += row.revenue
      }
    }
  }
  const weekdayTotal = weekdayBuckets.reduce((sum, row) => sum + row.revenue, 0) || 1
  const peakDay = Math.max(...weekdayBuckets.map((row) => row.revenue))
  const weekdayPerformance = weekdayBuckets.map((row, index) => ({
    id: `wd-${index}`,
    dayLabel: row.dayLabel,
    revenueBillions: row.revenue / 1e9,
    revenueMillions: toMillions(row.revenue),
    ordersCount: row.orders,
    shareOfTotalPercent: (row.revenue / weekdayTotal) * 100,
    isPeak: row.revenue > 0 && row.revenue === peakDay,
  }))
  const categoryMap = new Map<string, { revenue: number; orders: number }>()
  if (flags.categoryLive && ranged) {
    for (const dish of ranged) {
      const name = dish.category || 'Chưa phân loại'
      const current = categoryMap.get(name) ?? { revenue: 0, orders: 0 }
      current.revenue += dish.revenue
      current.orders += dish.orders
      categoryMap.set(name, current)
    }
  }
  const categoryTotal = [...categoryMap.values()].reduce((sum, row) => sum + row.revenue, 0) || 1
  const categoryContributions = [...categoryMap.entries()]
    .sort((a, b) => b[1].revenue - a[1].revenue)
    .map(([name, row], index) => ({
      id: `cat-${index}`,
      rank: index + 1,
      name,
      iconType: 'snack' as const,
      revenueMillions: toMillions(row.revenue),
      sharePercent: (row.revenue / categoryTotal) * 100,
      ordersCount: row.orders,
      itemsCount: row.orders,
      growthPercent: 0,
      tone: 'cyan' as const,
    }))

  return {
    ...sample,
    scaleFactor: 1,
    dateRangeLabel,
    activeStoresCount: storeCount,
    totalSystemStores: storeCount,
    totalFnbRevenueBillions: Number((revenue / 1e9).toFixed(3)),
    totalFnbRevenueMillions: revenueMillions,
    totalFnbRevenueFormatted: moneyVnd(revenue),
    totalFnbRevenueGrowth: pct(revenue, prevRevenue),
    // Needs a separate one-day read; not loaded here.
    todayFnbRevenueMillions: flags.todayLive ? toMillions(todayRevenue) : 0,
    todayFnbRevenueFormatted: flags.todayLive ? moneyVnd(todayRevenue) : '—',
    todayFnbRevenueGrowth: 0,
    avgStoreFnbRevenueMillions: toMillions(revenue / Math.max(1, storeCount)),
    avgStoreFnbRevenueFormatted: moneyVnd(revenue / Math.max(1, storeCount)),
    avgStoreFnbRevenueGrowth: pct(revenue, prevRevenue),
    completedOrders: orders,
    completedOrdersFormatted: formatVnNumber(orders),
    completedOrdersGrowth: pct(orders, prevOrders),
    totalItemsSold: items,
    totalItemsSoldFormatted: formatVnNumber(items),
    totalItemsSoldGrowth: 0,
    avgOrderValueVnd: aov,
    avgOrderValueFormatted: `${formatVnNumber(aov)}đ`,
    avgOrderValueGrowth: pct(aov, prevAov),
    // Dishes carry no drink / food category on chain: NaN prints as '—'.
    drinkRevenueBillions: Number.NaN,
    drinkRevenueMillions: Number.NaN,
    drinkSharePercent: Number.NaN,
    drinkGrowthPercent: Number.NaN,
    foodRevenueBillions: Number.NaN,
    foodRevenueMillions: Number.NaN,
    foodSharePercent: Number.NaN,
    foodGrowthPercent: Number.NaN,
    ordersPerGamingSession: sessions > 0 ? Number((orders / sessions).toFixed(2)) : 0,
    linkedFnbOrders: orders,
    eligibleGamingSessions: sessions,
    prevComparison: {
      revenueDeltaFormatted: deltaText(revenue, prevRevenue, moneyVnd),
      revenueGrowthPercent: pct(revenue, prevRevenue),
      ordersDeltaFormatted: deltaText(orders, prevOrders, formatVnNumber),
      ordersGrowthPercent: pct(orders, prevOrders),
      aovDeltaFormatted: deltaText(aov, prevAov, (n) => `${formatVnNumber(n)}đ`),
      aovGrowthPercent: pct(aov, prevAov),
      itemsDeltaFormatted: '—',
      itemsGrowthPercent: 0,
    },
    topRevenueProductCallout: top
      ? {
          name: top.name,
          revenueMillions: toMillions(top.revenue),
          shareOfFnbPercent: revenue > 0 ? Number(((top.revenue / revenue) * 100).toFixed(1)) : 0,
        }
      : { name: '—', revenueMillions: 0, shareOfFnbPercent: 0 },
    bestSellingProducts: [...allProducts].sort((a, b) => b.quantitySold - a.quantitySold).slice(0, 5),
    topDrinks: allProducts,
    topFoods: [],
    allProducts,
    catalogStats: {
      ...sample.catalogStats,
      activeSellingSkus: dishes.length,
      activeSellingSkusGrowth: 0,
    },
    fnbShareOfTotalStoreRevenuePercent:
      revenue + machineRevenue > 0 ? Number(((revenue / (revenue + machineRevenue)) * 100).toFixed(1)) : 0,
    fnbShareBreakdown: `${moneyVnd(revenue)} / ${moneyVnd(revenue + machineRevenue)}`,
    storePerformances,
    ...(flags.hourlyLive ? { hourlyBuckets } : {}),
    ...(flags.weekdayLive ? { weekdayPerformance } : {}),
    ...(flags.categoryLive ? { categoryContributions } : {}),
  }
}
