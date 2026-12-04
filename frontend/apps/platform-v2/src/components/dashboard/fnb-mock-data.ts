import type { GlobalAnalyticsFilterState } from './global-analytics-filter'
import { STORE_RECORDS } from './growth-mock-data'

export type FnbAnalyticsTabKey = 'services' | 'brands'

export interface FnbCategoryRevenueItem {
  id: string
  rank: number
  name: string
  iconType: 'drink' | 'fastfood' | 'main' | 'snack' | 'combo'
  revenueMillions: number
  sharePercent: number
  ordersCount: number
  itemsCount: number
  growthPercent: number
  tone: 'orange' | 'cyan' | 'deepCyan' | 'lightCyan'
}

export interface FnbCategoryGrowthItem {
  id: string
  name: string
  categoryLabel: string
  iconType: 'boba' | 'fries' | 'banhmi' | 'soda' | 'noodle'
  growthPercent: number
  currentRevenueMillions: number
  previousRevenueMillions: number
  direction: 'up' | 'down'
}

export interface FnbHourlyBucketItem {
  id: string
  label: string
  shortLabel: string
  sharePercent: number
  revenueMillions: number
  ordersCount: number
  isPeak?: boolean
}

export interface FnbProductItem {
  id: string
  rank: number
  name: string
  categoryGroup: 'drink' | 'food'
  subCategory: string
  brandId: string
  brandName: string
  iconType: 'sting' | 'coca' | 'pepsi' | 'boba' | 'c2' | 'noodle' | 'fries' | 'banhmi' | 'snack' | 'rice' | 'coffee' | 'juice'
  quantitySold: number
  revenueMillions: number
  ordersCount: number
  unitPriceVnd: number
  growthPercent: number
  storeCount: number
}

export interface FnbWeekdayItem {
  id: string
  dayLabel: string
  revenueBillions: number
  revenueMillions: number
  ordersCount: number
  shareOfTotalPercent: number
  isPeak?: boolean
}

export interface FnbStorePerformanceItem {
  storeId: string
  rank: number
  storeName: string
  region: string
  fnbRevenueMillions: number
  fnbOrders: number
  avgOrderValueVnd: number
  itemsSold: number
  drinkSharePercent: number
  foodSharePercent: number
  growthPercent: number
  peakHourWindow: string
  topProducts: {
    name: string
    category: string
    quantity: number
    revenueMillions: number
  }[]
  topBrands: {
    brandName: string
    revenueMillions: number
    sharePercent: number
  }[]
  hourlyDistribution: {
    slot: string
    sharePercent: number
    revenueMillions: number
  }[]
}

export interface FnbBrandItem {
  id: string
  rank: number
  name: string
  categoryType: 'Đồ uống' | 'Cà phê & Trà' | 'Nước tăng lực' | 'Đồ ăn & Đa ngành'
  logoText: string
  logoBg: string
  logoColor: string
  chartColor: string
  ordersWithBrand: number
  itemsSold: number
  revenueMillions: number
  avgBrandSpendPerOrderVnd: number
  sharePercent: number
  growthPercent: number
  activeStores: number
  totalStores: number
  coveragePercent: number
  trendPointsRevenue: number[]
  trendPointsQuantity: number[]
  trendPointsOrders: number[]
  topSkus: {
    skuId: string
    name: string
    category: 'Đồ uống' | 'Đồ ăn'
    quantitySold: number
    revenueMillions: number
    unitPriceVnd: number
    growthPercent: number
  }[]
  topStoresForBrand: {
    storeId: string
    storeName: string
    region: string
    ordersCount: number
    quantitySold: number
    revenueMillions: number
    shareOfBrandPercent: number
  }[]
  hourlyMix: {
    window: string
    sharePercent: number
  }[]
}

export interface FnbCatalogGroupRankItem {
  id: string
  rank: number
  name: string
  groupType: 'drink' | 'food'
  iconType: 'boba' | 'coffee' | 'soda' | 'juice' | 'other_drink' | 'banhmi' | 'fastfood' | 'noodle' | 'fries' | 'other_food'
  quantitySold: number
  revenueMillions: number
  shareOfGroupPercent: number
  growthPercent: number
}

export interface ComputedFnbAnalyticsData {
  scaleFactor: number
  dateRangeLabel: string
  activeStoresCount: number
  totalSystemStores: number
  // Tab 1 Section 01: Primary KPI Row
  totalFnbRevenueBillions: number
  totalFnbRevenueMillions: number
  totalFnbRevenueFormatted: string
  totalFnbRevenueGrowth: number
  todayFnbRevenueMillions: number
  todayFnbRevenueFormatted: string
  todayFnbRevenueGrowth: number
  avgStoreFnbRevenueMillions: number
  avgStoreFnbRevenueFormatted: string
  avgStoreFnbRevenueGrowth: number
  completedOrders: number
  completedOrdersFormatted: string
  completedOrdersGrowth: number
  // Tab 1 Section 02: Operational Breakdown Row
  totalItemsSold: number
  totalItemsSoldFormatted: string
  totalItemsSoldGrowth: number
  avgOrderValueVnd: number
  avgOrderValueFormatted: string
  avgOrderValueGrowth: number
  drinkRevenueBillions: number
  drinkRevenueMillions: number
  drinkSharePercent: number
  drinkGrowthPercent: number
  foodRevenueBillions: number
  foodRevenueMillions: number
  foodSharePercent: number
  foodGrowthPercent: number
  // Tab 1 Section 03: Sales Efficiency Row
  ordersPerGamingSession: number
  linkedFnbOrders: number
  eligibleGamingSessions: number
  prevComparison: {
    revenueDeltaFormatted: string
    revenueGrowthPercent: number
    ordersDeltaFormatted: string
    ordersGrowthPercent: number
    aovDeltaFormatted: string
    aovGrowthPercent: number
    itemsDeltaFormatted: string
    itemsGrowthPercent: number
  }
  // Tab 1 Section 04: Advanced Category Analysis
  categoryContributions: FnbCategoryRevenueItem[]
  topRevenueProductCallout: {
    name: string
    revenueMillions: number
    shareOfFnbPercent: number
  }
  categoryGrowthItems: FnbCategoryGrowthItem[]
  // Tab 1 Section 05: F&B By Time of Day
  hourlyBuckets: FnbHourlyBucketItem[]
  peakHourWindow: string
  peakHourSharePercent: number
  peakHourRevenueMillions: number
  peakHourOrdersCount: number
  // Tab 1 Section 06, 07, 08: Product Rankings
  bestSellingProducts: FnbProductItem[]
  topDrinks: FnbProductItem[]
  topFoods: FnbProductItem[]
  allProducts: FnbProductItem[]
  // Tab 1 Section 09: Other Operational Indicators
  catalogStats: {
    totalCatalogSkus: number
    totalCatalogSkusGrowth: number
    newItemsInPeriod: number
    newItemsGrowth: number
    activeSellingSkus: number
    activeSellingSkusGrowth: number
    estimatedCogsBillions: number
    estimatedCogsGrowth: number
    grossProfitBillions: number
    grossProfitGrowth: number
    grossMarginPercent: number
    grossMarginGrowth: number
  }
  // Tab 1 Section 10: F&B By Day of Week
  weekdayPerformance: FnbWeekdayItem[]
  peakWeekday: FnbWeekdayItem
  fnbShareOfTotalStoreRevenuePercent: number
  /** "F&B / total" revenue text next to the share; the sample uses 4,35 / 16,80 tỷ. */
  fnbShareBreakdown?: string
  // Tab 1 Section 11: Top F&B Stores
  storePerformances: FnbStorePerformanceItem[]
  // Tab 2: Brand Analytics
  activeBrandsCount: number
  activeBrandsGrowth: number
  brandItems: FnbBrandItem[]
  trendDateLabels: string[]
  drinkGroupRanks: FnbCatalogGroupRankItem[]
  foodGroupRanks: FnbCatalogGroupRankItem[]
}

const BASE_CATEGORY_CONTRIBUTIONS: FnbCategoryRevenueItem[] = [
  {
    id: 'cat-drink',
    rank: 1,
    name: 'Đồ uống đóng chai & pha chế',
    iconType: 'drink',
    revenueMillions: 1680.0,
    sharePercent: 38.6,
    ordersCount: 94200,
    itemsCount: 148500,
    growthPercent: 14.8,
    tone: 'orange',
  },
  {
    id: 'cat-fastfood',
    rank: 2,
    name: 'Đồ ăn nhanh',
    iconType: 'fastfood',
    revenueMillions: 1045.0,
    sharePercent: 24.0,
    ordersCount: 52800,
    itemsCount: 84600,
    growthPercent: 13.2,
    tone: 'cyan',
  },
  {
    id: 'cat-main',
    rank: 3,
    name: 'Món chính (Mì / Cơm / Phở)',
    iconType: 'main',
    revenueMillions: 782.0,
    sharePercent: 18.0,
    ordersCount: 38400,
    itemsCount: 56200,
    growthPercent: 9.4,
    tone: 'deepCyan',
  },
  {
    id: 'cat-snack',
    rank: 4,
    name: 'Món ăn vặt & Snack',
    iconType: 'snack',
    revenueMillions: 496.0,
    sharePercent: 11.4,
    ordersCount: 24900,
    itemsCount: 42800,
    growthPercent: 11.6,
    tone: 'cyan',
  },
  {
    id: 'cat-combo',
    rank: 5,
    name: 'Combo Giờ chơi + F&B',
    iconType: 'combo',
    revenueMillions: 347.0,
    sharePercent: 8.0,
    ordersCount: 14300,
    itemsCount: 24800,
    growthPercent: 16.5,
    tone: 'lightCyan',
  },
]

const BASE_CATEGORY_GROWTH: FnbCategoryGrowthItem[] = [
  {
    id: 'cg-boba',
    name: 'Trà sữa trân châu',
    categoryLabel: 'Đồ uống pha chế',
    iconType: 'boba',
    growthPercent: 31.8,
    currentRevenueMillions: 593.4,
    previousRevenueMillions: 450.2,
    direction: 'up',
  },
  {
    id: 'cg-fries',
    name: 'Khoai tây chiên',
    categoryLabel: 'Đồ ăn nhanh',
    iconType: 'fries',
    growthPercent: 18.4,
    currentRevenueMillions: 443.1,
    previousRevenueMillions: 374.2,
    direction: 'up',
  },
  {
    id: 'cg-banhmi',
    name: 'Bánh mì nóng',
    categoryLabel: 'Đồ ăn nhanh',
    iconType: 'banhmi',
    growthPercent: 15.2,
    currentRevenueMillions: 345.9,
    previousRevenueMillions: 300.3,
    direction: 'up',
  },
  {
    id: 'cg-soda',
    name: 'Nước ngọt có ga truyền thống',
    categoryLabel: 'Đồ uống đóng chai',
    iconType: 'soda',
    growthPercent: -22.4,
    currentRevenueMillions: 218.5,
    previousRevenueMillions: 281.6,
    direction: 'down',
  },
  {
    id: 'cg-noodle',
    name: 'Mì ly truyền thống (không topping)',
    categoryLabel: 'Món chính',
    iconType: 'noodle',
    growthPercent: -16.8,
    currentRevenueMillions: 184.2,
    previousRevenueMillions: 221.4,
    direction: 'down',
  },
]

const BASE_HOURLY_BUCKETS: FnbHourlyBucketItem[] = [
  {
    id: 'h-06-09',
    label: '06:00 – 09:00',
    shortLabel: '06–09h',
    sharePercent: 3.8,
    revenueMillions: 165.3,
    ordersCount: 8535,
  },
  {
    id: 'h-09-12',
    label: '09:00 – 12:00',
    shortLabel: '09–12h',
    sharePercent: 8.1,
    revenueMillions: 352.4,
    ordersCount: 18193,
  },
  {
    id: 'h-12-15',
    label: '12:00 – 15:00',
    shortLabel: '12–15h',
    sharePercent: 11.2,
    revenueMillions: 487.2,
    ordersCount: 25155,
  },
  {
    id: 'h-15-18',
    label: '15:00 – 18:00',
    shortLabel: '15–18h',
    sharePercent: 20.4,
    revenueMillions: 887.4,
    ordersCount: 45818,
  },
  {
    id: 'h-18-21',
    label: '18:00 – 21:00',
    shortLabel: '18–21h',
    sharePercent: 31.6,
    revenueMillions: 1374.6,
    ordersCount: 70974,
    isPeak: true,
  },
  {
    id: 'h-21-24',
    label: '21:00 – 24:00',
    shortLabel: '21–24h',
    sharePercent: 21.3,
    revenueMillions: 926.6,
    ordersCount: 47840,
  },
  {
    id: 'h-00-06',
    label: '00:00 – 06:00',
    shortLabel: '00–06h',
    sharePercent: 3.6,
    revenueMillions: 156.5,
    ordersCount: 8085,
  },
]

const BASE_PRODUCTS: FnbProductItem[] = [
  // Top Drinks
  {
    id: 'prd-sting-dau',
    rank: 1,
    name: 'Sting Dâu Tây Đỏ',
    categoryGroup: 'drink',
    subCategory: 'Nước tăng lực',
    brandId: 'brand-pepsi',
    brandName: 'PepsiCo (Sting)',
    iconType: 'sting',
    quantitySold: 48420,
    revenueMillions: 583.4,
    ordersCount: 41200,
    unitPriceVnd: 12000,
    growthPercent: 18.4,
    storeCount: 268,
  },
  {
    id: 'prd-boba-duong-den',
    rank: 2,
    name: 'Trà sữa trân châu đường đen',
    categoryGroup: 'drink',
    subCategory: 'Trà sữa',
    brandId: 'brand-katinat',
    brandName: 'Katinat / Gong Cha',
    iconType: 'boba',
    quantitySold: 44180,
    revenueMillions: 552.2,
    ordersCount: 38900,
    unitPriceVnd: 25000,
    growthPercent: 31.8,
    storeCount: 242,
  },
  {
    id: 'prd-coca-cola',
    rank: 3,
    name: 'Coca-Cola Original Lon 320ml',
    categoryGroup: 'drink',
    subCategory: 'Nước ngọt',
    brandId: 'brand-coca',
    brandName: 'Coca-Cola',
    iconType: 'coca',
    quantitySold: 38850,
    revenueMillions: 441.7,
    ordersCount: 33400,
    unitPriceVnd: 12000,
    growthPercent: 12.3,
    storeCount: 274,
  },
  {
    id: 'prd-pepsi-lon',
    rank: 4,
    name: 'Pepsi Không Calo Chanh',
    categoryGroup: 'drink',
    subCategory: 'Nước ngọt',
    brandId: 'brand-pepsi',
    brandName: 'Pepsi',
    iconType: 'pepsi',
    quantitySold: 28760,
    revenueMillions: 342.3,
    ordersCount: 24800,
    unitPriceVnd: 12000,
    growthPercent: 14.5,
    storeCount: 258,
  },
  {
    id: 'prd-tra-sua-truyen-thong',
    rank: 5,
    name: 'Trà sữa Hoàng Kim Phúc Long',
    categoryGroup: 'drink',
    subCategory: 'Trà sữa',
    brandId: 'brand-phuclong',
    brandName: 'Phúc Long',
    iconType: 'boba',
    quantitySold: 21420,
    revenueMillions: 291.6,
    ordersCount: 19100,
    unitPriceVnd: 28000,
    growthPercent: 16.2,
    storeCount: 218,
  },
  {
    id: 'prd-c2-tra-xanh',
    rank: 6,
    name: 'C2 Trà Xanh Hương Chanh',
    categoryGroup: 'drink',
    subCategory: 'Trà đóng chai',
    brandId: 'brand-other',
    brandName: 'URC (C2)',
    iconType: 'c2',
    quantitySold: 19680,
    revenueMillions: 236.9,
    ordersCount: 16900,
    unitPriceVnd: 12000,
    growthPercent: 9.8,
    storeCount: 252,
  },
  {
    id: 'prd-highlands-phin-sua',
    rank: 7,
    name: 'Phin Sữa Đá Highlands',
    categoryGroup: 'drink',
    subCategory: 'Cà phê',
    brandId: 'brand-highlands',
    brandName: 'Highlands Coffee',
    iconType: 'coffee',
    quantitySold: 18450,
    revenueMillions: 182.3,
    ordersCount: 16400,
    unitPriceVnd: 29000,
    growthPercent: 21.4,
    storeCount: 234,
  },
  // Top Foods
  {
    id: 'prd-mi-ly-bo',
    rank: 8,
    name: 'Mì trộn Indomie Bò Trứng Lòng Đào',
    categoryGroup: 'food',
    subCategory: 'Món chính',
    brandId: 'brand-other',
    brandName: 'Bếp Tiệm / Indomie',
    iconType: 'noodle',
    quantitySold: 31260,
    revenueMillions: 566.3,
    ordersCount: 28400,
    unitPriceVnd: 25000,
    growthPercent: 14.6,
    storeCount: 280,
  },
  {
    id: 'prd-khoai-tay-chien',
    rank: 9,
    name: 'Khoai tây chiên lắc phô mai',
    categoryGroup: 'food',
    subCategory: 'Đồ ăn nhanh',
    brandId: 'brand-other',
    brandName: 'Bếp Tiệm F&B',
    iconType: 'fries',
    quantitySold: 24180,
    revenueMillions: 443.1,
    ordersCount: 21900,
    unitPriceVnd: 22000,
    growthPercent: 18.4,
    storeCount: 264,
  },
  {
    id: 'prd-banh-mi-que',
    rank: 10,
    name: 'Bánh mì que Pate Hải Phòng / Highlands',
    categoryGroup: 'food',
    subCategory: 'Đồ ăn nhanh',
    brandId: 'brand-highlands',
    brandName: 'Highlands Coffee',
    iconType: 'banhmi',
    quantitySold: 18340,
    revenueMillions: 345.9,
    ordersCount: 16200,
    unitPriceVnd: 19000,
    growthPercent: 15.2,
    storeCount: 246,
  },
  {
    id: 'prd-snack-bim-bim',
    rank: 11,
    name: 'Snack Khoai Tây Lay’s / Oishi',
    categoryGroup: 'food',
    subCategory: 'Món ăn vặt',
    brandId: 'brand-pepsi',
    brandName: 'PepsiCo (Lay’s)',
    iconType: 'snack',
    quantitySold: 12460,
    revenueMillions: 209.8,
    ordersCount: 10900,
    unitPriceVnd: 16000,
    growthPercent: 11.4,
    storeCount: 272,
  },
  {
    id: 'prd-com-phan-ga',
    rank: 12,
    name: 'Cơm gà xối mỡ sốt tiêu đen',
    categoryGroup: 'food',
    subCategory: 'Món chính',
    brandId: 'brand-other',
    brandName: 'Bếp Tiệm F&B',
    iconType: 'rice',
    quantitySold: 8620,
    revenueMillions: 154.9,
    ordersCount: 8100,
    unitPriceVnd: 35000,
    growthPercent: 12.9,
    storeCount: 210,
  },
]

// Sums to 4.35 billion VND (4,350.0 million VND)
const BASE_WEEKDAY_PERFORMANCE: FnbWeekdayItem[] = [
  {
    id: 'wd-mon',
    dayLabel: 'Thứ 2',
    revenueBillions: 0.48,
    revenueMillions: 480.0,
    ordersCount: 24780,
    shareOfTotalPercent: 11.0,
  },
  {
    id: 'wd-tue',
    dayLabel: 'Thứ 3',
    revenueBillions: 0.52,
    revenueMillions: 520.0,
    ordersCount: 26850,
    shareOfTotalPercent: 12.0,
  },
  {
    id: 'wd-wed',
    dayLabel: 'Thứ 4',
    revenueBillions: 0.56,
    revenueMillions: 560.0,
    ordersCount: 28910,
    shareOfTotalPercent: 12.9,
  },
  {
    id: 'wd-thu',
    dayLabel: 'Thứ 5',
    revenueBillions: 0.54,
    revenueMillions: 540.0,
    ordersCount: 27880,
    shareOfTotalPercent: 12.4,
  },
  {
    id: 'wd-fri',
    dayLabel: 'Thứ 6',
    revenueBillions: 0.68,
    revenueMillions: 680.0,
    ordersCount: 35110,
    shareOfTotalPercent: 15.6,
  },
  {
    id: 'wd-sat',
    dayLabel: 'Thứ 7',
    revenueBillions: 0.84,
    revenueMillions: 840.0,
    ordersCount: 43370,
    shareOfTotalPercent: 19.3,
    isPeak: true,
  },
  {
    id: 'wd-sun',
    dayLabel: 'Chủ nhật',
    revenueBillions: 0.73,
    revenueMillions: 730.0,
    ordersCount: 37700,
    shareOfTotalPercent: 16.8,
  },
]

// Brand market share attributed by line-item net revenue: sums to 4,350.0 million (4,35 tỷ) & 100.0%
const BASE_BRANDS: FnbBrandItem[] = [
  {
    id: 'brand-highlands',
    rank: 1,
    name: 'Highlands Coffee',
    categoryType: 'Cà phê & Trà',
    logoText: 'HC',
    logoBg: 'linear-gradient(135deg, #B91C1C, #991B1B)',
    logoColor: '#FFFFFF',
    chartColor: '#06B6D4',
    ordersWithBrand: 56320,
    itemsSold: 64200,
    revenueMillions: 742.1,
    avgBrandSpendPerOrderVnd: 13176,
    sharePercent: 17.1,
    growthPercent: 18.6,
    activeStores: 224,
    totalStores: 286,
    coveragePercent: 78.3,
    trendPointsRevenue: [88, 112, 108, 136, 118, 128, 142],
    trendPointsQuantity: [7200, 8900, 8600, 10400, 9100, 9800, 10200],
    trendPointsOrders: [6400, 7900, 7600, 9100, 8000, 8600, 8720],
    topSkus: [
      {
        skuId: 'hc-1',
        name: 'Phin Sữa Đá Highlands',
        category: 'Đồ uống',
        quantitySold: 26400,
        revenueMillions: 312.4,
        unitPriceVnd: 29000,
        growthPercent: 21.4,
      },
      {
        skuId: 'hc-2',
        name: 'Trà Sen Vàng Củ Năng',
        category: 'Đồ uống',
        quantitySold: 19460,
        revenueMillions: 248.8,
        unitPriceVnd: 35000,
        growthPercent: 17.8,
      },
      {
        skuId: 'hc-3',
        name: 'Bánh Mì Que Pate Nóng',
        category: 'Đồ ăn',
        quantitySold: 18340,
        revenueMillions: 180.9,
        unitPriceVnd: 19000,
        growthPercent: 15.2,
      },
    ],
    topStoresForBrand: [
      {
        storeId: 'st-01',
        storeName: 'Titan Esports Gaming',
        region: 'TP.HCM',
        ordersCount: 4820,
        quantitySold: 5640,
        revenueMillions: 68.4,
        shareOfBrandPercent: 9.2,
      },
      {
        storeId: 'st-02',
        storeName: 'CyberCore M8 Quận 10',
        region: 'TP.HCM',
        ordersCount: 4190,
        quantitySold: 4920,
        revenueMillions: 59.6,
        shareOfBrandPercent: 8.0,
      },
      {
        storeId: 'st-03',
        storeName: 'Vikings Arena Cầu Giấy',
        region: 'Hà Nội',
        ordersCount: 3680,
        quantitySold: 4210,
        revenueMillions: 51.2,
        shareOfBrandPercent: 6.9,
      },
    ],
    hourlyMix: [
      { window: '06:00–12:00', sharePercent: 28.4 },
      { window: '12:00–18:00', sharePercent: 36.2 },
      { window: '18:00–24:00', sharePercent: 31.0 },
      { window: '00:00–06:00', sharePercent: 4.4 },
    ],
  },
  {
    id: 'brand-coca',
    rank: 2,
    name: 'Coca-Cola',
    categoryType: 'Đồ uống',
    logoText: 'CC',
    logoBg: 'linear-gradient(135deg, #DC2626, #B91C1C)',
    logoColor: '#FFFFFF',
    chartColor: '#FFAA24',
    ordersWithBrand: 48920,
    itemsSold: 54600,
    revenueMillions: 583.4,
    avgBrandSpendPerOrderVnd: 11926,
    sharePercent: 13.4,
    growthPercent: 12.3,
    activeStores: 214,
    totalStores: 286,
    coveragePercent: 74.8,
    trendPointsRevenue: [72, 86, 84, 102, 88, 96, 105],
    trendPointsQuantity: [6800, 7900, 7600, 9200, 8100, 8600, 9400],
    trendPointsOrders: [6100, 7100, 6800, 8200, 7200, 7700, 8400],
    topSkus: [
      {
        skuId: 'cc-1',
        name: 'Coca-Cola Original Lon 320ml',
        category: 'Đồ uống',
        quantitySold: 38850,
        revenueMillions: 441.7,
        unitPriceVnd: 12000,
        growthPercent: 12.3,
      },
      {
        skuId: 'cc-2',
        name: 'Coca-Cola Zero Sugar',
        category: 'Đồ uống',
        quantitySold: 9850,
        revenueMillions: 92.4,
        unitPriceVnd: 12000,
        growthPercent: 16.5,
      },
      {
        skuId: 'cc-3',
        name: 'Fuzetea+ Trà Đào Hạt Chia',
        category: 'Đồ uống',
        quantitySold: 5900,
        revenueMillions: 49.3,
        unitPriceVnd: 12000,
        growthPercent: 8.9,
      },
    ],
    topStoresForBrand: [
      {
        storeId: 'st-01',
        storeName: 'Titan Esports Gaming',
        region: 'TP.HCM',
        ordersCount: 4120,
        quantitySold: 4850,
        revenueMillions: 54.2,
        shareOfBrandPercent: 9.3,
      },
      {
        storeId: 'st-04',
        storeName: 'Spartacus Gaming Thái Hà',
        region: 'Hà Nội',
        ordersCount: 3560,
        quantitySold: 4120,
        revenueMillions: 46.8,
        shareOfBrandPercent: 8.0,
      },
    ],
    hourlyMix: [
      { window: '06:00–12:00', sharePercent: 12.2 },
      { window: '12:00–18:00', sharePercent: 34.6 },
      { window: '18:00–24:00', sharePercent: 46.8 },
      { window: '00:00–06:00', sharePercent: 6.4 },
    ],
  },
  {
    id: 'brand-pepsi',
    rank: 3,
    name: 'Pepsi',
    categoryType: 'Đồ uống',
    logoText: 'PP',
    logoBg: 'linear-gradient(135deg, #0284C7, #0369A1)',
    logoColor: '#FFFFFF',
    chartColor: '#22D3EE',
    ordersWithBrand: 36480,
    itemsSold: 42100,
    revenueMillions: 420.1,
    avgBrandSpendPerOrderVnd: 11516,
    sharePercent: 9.7,
    growthPercent: 10.9,
    activeStores: 198,
    totalStores: 286,
    coveragePercent: 69.2,
    trendPointsRevenue: [52, 61, 58, 72, 63, 68, 74],
    trendPointsQuantity: [5100, 5900, 5600, 6800, 6000, 6400, 6900],
    trendPointsOrders: [4400, 5100, 4800, 5900, 5200, 5600, 6000],
    topSkus: [
      {
        skuId: 'pp-1',
        name: 'Pepsi Không Calo Chanh',
        category: 'Đồ uống',
        quantitySold: 28760,
        revenueMillions: 294.3,
        unitPriceVnd: 12000,
        growthPercent: 14.5,
      },
      {
        skuId: 'pp-2',
        name: '7Up Chanh Muối Soda',
        category: 'Đồ uống',
        quantitySold: 8420,
        revenueMillions: 82.6,
        unitPriceVnd: 12000,
        growthPercent: 7.4,
      },
      {
        skuId: 'pp-3',
        name: 'Trà Ô Long TEA+ Plus',
        category: 'Đồ uống',
        quantitySold: 4920,
        revenueMillions: 43.2,
        unitPriceVnd: 12000,
        growthPercent: 9.1,
      },
    ],
    topStoresForBrand: [
      {
        storeId: 'st-02',
        storeName: 'CyberCore M8 Quận 10',
        region: 'TP.HCM',
        ordersCount: 3180,
        quantitySold: 3740,
        revenueMillions: 38.6,
        shareOfBrandPercent: 9.2,
      },
    ],
    hourlyMix: [
      { window: '06:00–12:00', sharePercent: 10.8 },
      { window: '12:00–18:00', sharePercent: 33.4 },
      { window: '18:00–24:00', sharePercent: 48.6 },
      { window: '00:00–06:00', sharePercent: 7.2 },
    ],
  },
  {
    id: 'brand-katinat',
    rank: 4,
    name: 'Katinat',
    categoryType: 'Cà phê & Trà',
    logoText: 'KT',
    logoBg: 'linear-gradient(135deg, #0E7490, #155E75)',
    logoColor: '#FFFFFF',
    chartColor: '#0E7490',
    ordersWithBrand: 28640,
    itemsSold: 31900,
    revenueMillions: 362.1,
    avgBrandSpendPerOrderVnd: 12643,
    sharePercent: 8.3,
    growthPercent: 25.4,
    activeStores: 184,
    totalStores: 286,
    coveragePercent: 64.3,
    trendPointsRevenue: [42, 49, 53, 61, 56, 62, 68],
    trendPointsQuantity: [3900, 4400, 4700, 5400, 4900, 5300, 5800],
    trendPointsOrders: [3500, 3900, 4200, 4800, 4400, 4800, 5200],
    topSkus: [
      {
        skuId: 'kt-1',
        name: 'Trà Sữa Chôm Chôm Katinat',
        category: 'Đồ uống',
        quantitySold: 18420,
        revenueMillions: 214.6,
        unitPriceVnd: 32000,
        growthPercent: 28.4,
      },
      {
        skuId: 'kt-2',
        name: 'Trà Đào Hồng Đài',
        category: 'Đồ uống',
        quantitySold: 13480,
        revenueMillions: 147.5,
        unitPriceVnd: 29000,
        growthPercent: 21.2,
      },
    ],
    topStoresForBrand: [
      {
        storeId: 'st-01',
        storeName: 'Titan Esports Gaming',
        region: 'TP.HCM',
        ordersCount: 2940,
        quantitySold: 3420,
        revenueMillions: 39.4,
        shareOfBrandPercent: 10.9,
      },
    ],
    hourlyMix: [
      { window: '06:00–12:00', sharePercent: 16.5 },
      { window: '12:00–18:00', sharePercent: 41.2 },
      { window: '18:00–24:00', sharePercent: 38.8 },
      { window: '00:00–06:00', sharePercent: 3.5 },
    ],
  },
  {
    id: 'brand-phuclong',
    rank: 5,
    name: 'Phúc Long',
    categoryType: 'Cà phê & Trà',
    logoText: 'PL',
    logoBg: 'linear-gradient(135deg, #0D9488, #0F766E)',
    logoColor: '#FFFFFF',
    chartColor: '#FFD08A',
    ordersWithBrand: 24850,
    itemsSold: 27800,
    revenueMillions: 310.6,
    avgBrandSpendPerOrderVnd: 12499,
    sharePercent: 7.1,
    growthPercent: 8.1,
    activeStores: 178,
    totalStores: 286,
    coveragePercent: 62.2,
    trendPointsRevenue: [36, 42, 41, 49, 45, 48, 52],
    trendPointsQuantity: [3400, 3900, 3800, 4500, 4100, 4400, 4700],
    trendPointsOrders: [3100, 3500, 3400, 4000, 3700, 3900, 4200],
    topSkus: [
      {
        skuId: 'pl-1',
        name: 'Trà Nhãn Sen Phúc Long',
        category: 'Đồ uống',
        quantitySold: 15200,
        revenueMillions: 174.8,
        unitPriceVnd: 28000,
        growthPercent: 9.4,
      },
      {
        skuId: 'pl-2',
        name: 'Trà Sữa Phúc Long Truyền Thống',
        category: 'Đồ uống',
        quantitySold: 12600,
        revenueMillions: 135.8,
        unitPriceVnd: 28000,
        growthPercent: 6.8,
      },
    ],
    topStoresForBrand: [
      {
        storeId: 'st-03',
        storeName: 'Vikings Arena Cầu Giấy',
        region: 'Hà Nội',
        ordersCount: 2410,
        quantitySold: 2790,
        revenueMillions: 31.2,
        shareOfBrandPercent: 10.0,
      },
    ],
    hourlyMix: [
      { window: '06:00–12:00', sharePercent: 19.2 },
      { window: '12:00–18:00', sharePercent: 42.6 },
      { window: '18:00–24:00', sharePercent: 35.1 },
      { window: '00:00–06:00', sharePercent: 3.1 },
    ],
  },
  {
    id: 'brand-tch',
    rank: 6,
    name: 'The Coffee House',
    categoryType: 'Cà phê & Trà',
    logoText: 'TCH',
    logoBg: 'linear-gradient(135deg, #D97706, #B45309)',
    logoColor: '#FFFFFF',
    chartColor: '#67E8F9',
    ordersWithBrand: 22360,
    itemsSold: 24900,
    revenueMillions: 280.5,
    avgBrandSpendPerOrderVnd: 12545,
    sharePercent: 6.5,
    growthPercent: -2.3,
    activeStores: 162,
    totalStores: 286,
    coveragePercent: 56.6,
    trendPointsRevenue: [38, 39, 37, 42, 36, 38, 37],
    trendPointsQuantity: [3500, 3600, 3400, 3800, 3300, 3500, 3400],
    trendPointsOrders: [3100, 3200, 3000, 3400, 2900, 3100, 3000],
    topSkus: [
      {
        skuId: 'tch-1',
        name: 'Trà Đào Cam Sả The Coffee House',
        category: 'Đồ uống',
        quantitySold: 14900,
        revenueMillions: 171.4,
        unitPriceVnd: 29000,
        growthPercent: -1.4,
      },
      {
        skuId: 'tch-2',
        name: 'Bạc Xỉu Đá',
        category: 'Đồ uống',
        quantitySold: 10000,
        revenueMillions: 109.1,
        unitPriceVnd: 27000,
        growthPercent: -3.6,
      },
    ],
    topStoresForBrand: [
      {
        storeId: 'st-02',
        storeName: 'CyberCore M8 Quận 10',
        region: 'TP.HCM',
        ordersCount: 2150,
        quantitySold: 2410,
        revenueMillions: 27.4,
        shareOfBrandPercent: 9.8,
      },
    ],
    hourlyMix: [
      { window: '06:00–12:00', sharePercent: 24.5 },
      { window: '12:00–18:00', sharePercent: 39.8 },
      { window: '18:00–24:00', sharePercent: 32.4 },
      { window: '00:00–06:00', sharePercent: 3.3 },
    ],
  },
  {
    id: 'brand-gongcha',
    rank: 7,
    name: 'Gong Cha',
    categoryType: 'Cà phê & Trà',
    logoText: 'GC',
    logoBg: 'linear-gradient(135deg, #DC2626, #991B1B)',
    logoColor: '#FFFFFF',
    chartColor: '#38BDF8',
    ordersWithBrand: 18400,
    itemsSold: 20400,
    revenueMillions: 224.8,
    avgBrandSpendPerOrderVnd: 12217,
    sharePercent: 5.2,
    growthPercent: 14.6,
    activeStores: 148,
    totalStores: 286,
    coveragePercent: 51.7,
    trendPointsRevenue: [28, 31, 30, 35, 32, 34, 37],
    trendPointsQuantity: [2600, 2800, 2700, 3200, 2900, 3100, 3300],
    trendPointsOrders: [2300, 2500, 2400, 2900, 2600, 2800, 3000],
    topSkus: [
      {
        skuId: 'gc-1',
        name: 'Trà Xanh Kem Sữa Gong Cha',
        category: 'Đồ uống',
        quantitySold: 12400,
        revenueMillions: 138.6,
        unitPriceVnd: 32000,
        growthPercent: 16.1,
      },
      {
        skuId: 'gc-2',
        name: 'Trà Đen Kem Sữa Trân Châu Trắng',
        category: 'Đồ uống',
        quantitySold: 8000,
        revenueMillions: 86.2,
        unitPriceVnd: 31000,
        growthPercent: 12.4,
      },
    ],
    topStoresForBrand: [
      {
        storeId: 'st-01',
        storeName: 'Titan Esports Gaming',
        region: 'TP.HCM',
        ordersCount: 1890,
        quantitySold: 2120,
        revenueMillions: 23.8,
        shareOfBrandPercent: 10.6,
      },
    ],
    hourlyMix: [
      { window: '06:00–12:00', sharePercent: 14.2 },
      { window: '12:00–18:00', sharePercent: 43.4 },
      { window: '18:00–24:00', sharePercent: 39.2 },
      { window: '00:00–06:00', sharePercent: 3.2 },
    ],
  },
  {
    id: 'brand-redbull',
    rank: 8,
    name: 'Red Bull',
    categoryType: 'Nước tăng lực',
    logoText: 'RB',
    logoBg: 'linear-gradient(135deg, #F59E0B, #D97706)',
    logoColor: '#FFFFFF',
    chartColor: '#F59E0B',
    ordersWithBrand: 16920,
    itemsSold: 19200,
    revenueMillions: 210.8,
    avgBrandSpendPerOrderVnd: 12459,
    sharePercent: 4.8,
    growthPercent: 11.9,
    activeStores: 176,
    totalStores: 286,
    coveragePercent: 61.5,
    trendPointsRevenue: [25, 28, 27, 33, 30, 32, 36],
    trendPointsQuantity: [2300, 2600, 2500, 3000, 2700, 2900, 3200],
    trendPointsOrders: [2000, 2300, 2200, 2700, 2400, 2600, 2800],
    topSkus: [
      {
        skuId: 'rb-1',
        name: 'Red Bull Thái Lon Vàng 250ml',
        category: 'Đồ uống',
        quantitySold: 19200,
        revenueMillions: 210.8,
        unitPriceVnd: 15000,
        growthPercent: 11.9,
      },
    ],
    topStoresForBrand: [
      {
        storeId: 'st-04',
        storeName: 'Spartacus Gaming Thái Hà',
        region: 'Hà Nội',
        ordersCount: 1640,
        quantitySold: 1890,
        revenueMillions: 21.4,
        shareOfBrandPercent: 10.2,
      },
    ],
    hourlyMix: [
      { window: '06:00–12:00', sharePercent: 8.4 },
      { window: '12:00–18:00', sharePercent: 26.2 },
      { window: '18:00–24:00', sharePercent: 49.6 },
      { window: '00:00–06:00', sharePercent: 15.8 },
    ],
  },
  {
    id: 'brand-monster',
    rank: 9,
    name: 'Monster Energy',
    categoryType: 'Nước tăng lực',
    logoText: 'ME',
    logoBg: 'linear-gradient(135deg, #1E293B, #0F172A)',
    logoColor: '#22D3EE',
    chartColor: '#0891B2',
    ordersWithBrand: 14520,
    itemsSold: 15800,
    revenueMillions: 178.6,
    avgBrandSpendPerOrderVnd: 12300,
    sharePercent: 4.1,
    growthPercent: 6.4,
    activeStores: 83,
    totalStores: 286,
    coveragePercent: 29.0,
    trendPointsRevenue: [21, 24, 23, 28, 25, 27, 30],
    trendPointsQuantity: [1900, 2100, 2000, 2500, 2200, 2400, 2700],
    trendPointsOrders: [1700, 1900, 1800, 2300, 2000, 2200, 2400],
    topSkus: [
      {
        skuId: 'me-1',
        name: 'Monster Energy Ultra White 355ml',
        category: 'Đồ uống',
        quantitySold: 9800,
        revenueMillions: 112.4,
        unitPriceVnd: 32000,
        growthPercent: 8.2,
      },
      {
        skuId: 'me-2',
        name: 'Monster Energy Mango Loco',
        category: 'Đồ uống',
        quantitySold: 6000,
        revenueMillions: 66.2,
        unitPriceVnd: 32000,
        growthPercent: 3.9,
      },
    ],
    topStoresForBrand: [
      {
        storeId: 'st-01',
        storeName: 'Titan Esports Gaming',
        region: 'TP.HCM',
        ordersCount: 1520,
        quantitySold: 1690,
        revenueMillions: 19.6,
        shareOfBrandPercent: 11.0,
      },
    ],
    hourlyMix: [
      { window: '06:00–12:00', sharePercent: 7.2 },
      { window: '12:00–18:00', sharePercent: 24.8 },
      { window: '18:00–24:00', sharePercent: 51.4 },
      { window: '00:00–06:00', sharePercent: 16.6 },
    ],
  },
  {
    id: 'brand-other',
    rank: 10,
    name: 'Khác / Bếp tiệm tự chế biến',
    categoryType: 'Đồ ăn & Đa ngành',
    logoText: '33+',
    logoBg: 'linear-gradient(135deg, #22D3EE, #06B6D4)',
    logoColor: '#FFFFFF',
    chartColor: '#94A3B8',
    ordersWithBrand: 89420,
    itemsSold: 60000,
    revenueMillions: 1037.0,
    avgBrandSpendPerOrderVnd: 11597,
    sharePercent: 23.8,
    growthPercent: 9.1,
    activeStores: 286,
    totalStores: 286,
    coveragePercent: 100.0,
    trendPointsRevenue: [122, 138, 134, 158, 142, 151, 165],
    trendPointsQuantity: [7200, 8100, 7900, 9400, 8400, 8900, 9600],
    trendPointsOrders: [10800, 12100, 11800, 13900, 12500, 13200, 14100],
    topSkus: [
      {
        skuId: 'ot-1',
        name: 'Mì trộn Indomie Bò Trứng Lòng Đào (Bếp tiệm)',
        category: 'Đồ ăn',
        quantitySold: 31260,
        revenueMillions: 566.3,
        unitPriceVnd: 25000,
        growthPercent: 14.6,
      },
      {
        skuId: 'ot-2',
        name: 'Khoai tây chiên lắc phô mai (Bếp tiệm)',
        category: 'Đồ ăn',
        quantitySold: 18400,
        revenueMillions: 284.2,
        unitPriceVnd: 22000,
        growthPercent: 18.4,
      },
      {
        skuId: 'ot-3',
        name: 'Cơm gà xối mỡ sốt tiêu đen (Bếp tiệm)',
        category: 'Đồ ăn',
        quantitySold: 10340,
        revenueMillions: 186.5,
        unitPriceVnd: 35000,
        growthPercent: 12.9,
      },
    ],
    topStoresForBrand: [
      {
        storeId: 'st-01',
        storeName: 'Titan Esports Gaming',
        region: 'TP.HCM',
        ordersCount: 8420,
        quantitySold: 9840,
        revenueMillions: 98.2,
        shareOfBrandPercent: 9.5,
      },
    ],
    hourlyMix: [
      { window: '06:00–12:00', sharePercent: 15.4 },
      { window: '12:00–18:00', sharePercent: 36.8 },
      { window: '18:00–24:00', sharePercent: 40.6 },
      { window: '00:00–06:00', sharePercent: 7.2 },
    ],
  },
]

const BASE_DRINK_GROUP_RANKS: FnbCatalogGroupRankItem[] = [
  {
    id: 'dg-boba',
    rank: 1,
    name: 'Trà sữa',
    groupType: 'drink',
    iconType: 'boba',
    quantitySold: 48420,
    revenueMillions: 843.8,
    shareOfGroupPercent: 32.1,
    growthPercent: 24.6,
  },
  {
    id: 'dg-coffee',
    rank: 2,
    name: 'Cà phê',
    groupType: 'drink',
    iconType: 'coffee',
    quantitySold: 41360,
    revenueMillions: 642.5,
    shareOfGroupPercent: 24.4,
    growthPercent: 16.8,
  },
  {
    id: 'dg-soda',
    rank: 3,
    name: 'Nước ngọt & Tăng lực',
    groupType: 'drink',
    iconType: 'soda',
    quantitySold: 31480,
    revenueMillions: 618.2,
    shareOfGroupPercent: 23.5,
    growthPercent: 11.4,
  },
  {
    id: 'dg-juice',
    rank: 4,
    name: 'Trà trái cây & Nước ép',
    groupType: 'drink',
    iconType: 'juice',
    quantitySold: 18760,
    revenueMillions: 334.6,
    shareOfGroupPercent: 12.7,
    growthPercent: 19.2,
  },
  {
    id: 'dg-other',
    rank: 5,
    name: 'Đồ uống khác (Nước suối, Sữa hạt)',
    groupType: 'drink',
    iconType: 'other_drink',
    quantitySold: 12640,
    revenueMillions: 190.9,
    shareOfGroupPercent: 7.3,
    growthPercent: 6.5,
  },
]

const BASE_FOOD_GROUP_RANKS: FnbCatalogGroupRankItem[] = [
  {
    id: 'fg-banhmi',
    rank: 1,
    name: 'Bánh mì & Burger',
    groupType: 'food',
    iconType: 'banhmi',
    quantitySold: 31260,
    revenueMillions: 482.4,
    shareOfGroupPercent: 28.0,
    growthPercent: 15.2,
  },
  {
    id: 'fg-fastfood',
    rank: 2,
    name: 'Món nhanh (Xúc xích, Gà rán, Cá viên)',
    groupType: 'food',
    iconType: 'fastfood',
    quantitySold: 24180,
    revenueMillions: 412.8,
    shareOfGroupPercent: 24.0,
    growthPercent: 14.1,
  },
  {
    id: 'fg-noodle',
    rank: 3,
    name: 'Mì / Phở / Bún chế biến',
    groupType: 'food',
    iconType: 'noodle',
    quantitySold: 18340,
    revenueMillions: 396.5,
    shareOfGroupPercent: 23.1,
    growthPercent: 11.8,
  },
  {
    id: 'fg-fries',
    rank: 4,
    name: 'Khoai tây chiên & Phô mai que',
    groupType: 'food',
    iconType: 'fries',
    quantitySold: 12460,
    revenueMillions: 254.6,
    shareOfGroupPercent: 14.8,
    growthPercent: 18.4,
  },
  {
    id: 'fg-other',
    rank: 5,
    name: 'Đồ ăn khác (Cơm phần, Snack gói)',
    groupType: 'food',
    iconType: 'other_food',
    quantitySold: 8620,
    revenueMillions: 173.7,
    shareOfGroupPercent: 10.1,
    growthPercent: 9.2,
  },
]

const FEATURED_TOP_FNB_STORES: {
  id: string
  name: string
  region: string
  baseRevenueMillions: number
  baseOrders: number
  drinkSharePercent: number
  growthPercent: number
  peakHourWindow: string
}[] = [
  {
    id: 'fnb-st-titan',
    name: 'Titan Esports',
    region: 'TP.HCM',
    baseRevenueMillions: 778.6,
    baseOrders: 34375,
    drinkSharePercent: 62.4,
    growthPercent: 19.8,
    peakHourWindow: '18:00 – 21:00',
  },
  {
    id: 'fnb-st-cyberm8',
    name: 'Cyber M8',
    region: 'TP.HCM',
    baseRevenueMillions: 663.9,
    baseOrders: 29029,
    drinkSharePercent: 60.8,
    growthPercent: 16.4,
    peakHourWindow: '18:00 – 21:00',
  },
  {
    id: 'fnb-st-arena',
    name: 'Arena Gaming',
    region: 'Hà Nội',
    baseRevenueMillions: 568.4,
    baseOrders: 24115,
    drinkSharePercent: 58.9,
    growthPercent: 14.2,
    peakHourWindow: '18:00 – 21:00',
  },
  {
    id: 'fnb-st-galaxy',
    name: 'Galaxy Cyber',
    region: 'Đà Nẵng',
    baseRevenueMillions: 512.9,
    baseOrders: 23945,
    drinkSharePercent: 61.2,
    growthPercent: 12.7,
    peakHourWindow: '19:00 – 22:00',
  },
  {
    id: 'fnb-st-phoenix',
    name: 'Phoenix Gaming',
    region: 'Hà Nội',
    baseRevenueMillions: 436.7,
    baseOrders: 20199,
    drinkSharePercent: 59.5,
    growthPercent: 11.3,
    peakHourWindow: '18:00 – 21:00',
  },
]

export function formatVnNumber(n: number): string {
  if (!Number.isFinite(n)) return '—'
  return Math.round(n).toLocaleString('vi-VN')
}

export function formatVnDecimal(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return '—'
  return n.toLocaleString('vi-VN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function computeFnbAnalyticsData(
  filter: GlobalAnalyticsFilterState,
): ComputedFnbAnalyticsData {
  // 1. Determine timeframe scale factor
  let timeScale = 1
  let dateRangeLabel = '01/10/2026 - 31/10/2026'
  if (filter.timeframe === 'today') {
    timeScale = 1 / 28.65
    dateRangeLabel = 'Hôm nay (31/10/2026)'
  } else if (filter.timeframe === '7d') {
    timeScale = 0.26
    dateRangeLabel = '25/10/2026 - 31/10/2026 (7 ngày)'
  } else if (filter.timeframe === '30d') {
    timeScale = 1
    dateRangeLabel = '01/10/2026 - 31/10/2026 (30 ngày)'
  } else if (filter.timeframe === 'all') {
    timeScale = 3.45
    dateRangeLabel = 'Toàn thời gian (2026)'
  } else if (filter.timeframe === 'custom') {
    if (filter.customDate.mode === 'single') {
      timeScale = 1 / 28.65
      dateRangeLabel = `Ngày ${filter.customDate.singleDate}`
    } else {
      timeScale = 0.52
      dateRangeLabel = `${filter.customDate.startDate} → ${filter.customDate.endDate}`
    }
  }

  // 2. Determine scope & region scale factor
  let scopeScale = 1
  let activeStoresCount = 286
  const totalSystemStores = 286

  if (filter.selectedStoreId !== 'all') {
    const matchedStore = STORE_RECORDS.find((s) => s.id === filter.selectedStoreId)
    scopeScale = matchedStore ? matchedStore.totalMachines / 5800 : 1 / 72
    activeStoresCount = 1
  } else if (filter.selectedRegion !== 'Tất cả khu vực') {
    const regionWeights: Record<string, { scale: number; stores: number }> = {
      'TP. Hồ Chí Minh': { scale: 0.42, stores: 118 },
      'TP.HCM': { scale: 0.42, stores: 118 },
      'TP. Thủ Đức': { scale: 0.14, stores: 38 },
      'Hà Nội': { scale: 0.31, stores: 89 },
      'Đà Nẵng': { scale: 0.12, stores: 34 },
      'Cần Thơ': { scale: 0.08, stores: 24 },
      'Hải Phòng': { scale: 0.07, stores: 21 },
    }
    const found = regionWeights[filter.selectedRegion] ?? { scale: 0.25, stores: 65 }
    scopeScale = found.scale
    activeStoresCount = found.stores
  }

  const scaleFactor = timeScale * scopeScale

  // Base 30d System F&B Net Revenue = 4,350.0 million VND (4.35 billion VND)
  const totalFnbRevenueMillions = Number((4350.0 * scaleFactor).toFixed(1))
  const totalFnbRevenueBillions = Number((totalFnbRevenueMillions / 1000).toFixed(2))
  const totalFnbRevenueFormatted =
    totalFnbRevenueMillions >= 1000
      ? `${formatVnDecimal(totalFnbRevenueMillions / 1000, 2)} tỷ`
      : `${formatVnDecimal(totalFnbRevenueMillions, 1)} triệu`

  const todayFnbRevenueMillions = Number((151.8 * scopeScale).toFixed(1))
  const todayFnbRevenueFormatted =
    todayFnbRevenueMillions >= 1000
      ? `${formatVnDecimal(todayFnbRevenueMillions / 1000, 2)} tỷ`
      : `${formatVnDecimal(todayFnbRevenueMillions, 1)} triệu`

  // Average F&B Revenue per Active Store = Total F&B Revenue / Active Stores
  const avgStoreFnbRevenueMillions = Number(
    (totalFnbRevenueMillions / Math.max(1, activeStoresCount)).toFixed(2),
  )
  const avgStoreFnbRevenueFormatted =
    avgStoreFnbRevenueMillions >= 1000
      ? `${formatVnDecimal(avgStoreFnbRevenueMillions / 1000, 2)} tỷ`
      : `${formatVnDecimal(avgStoreFnbRevenueMillions, 2)} triệu`

  const completedOrders = Math.max(1, Math.round(224600 * scaleFactor))
  const completedOrdersFormatted = formatVnNumber(completedOrders)

  const totalItemsSold = Math.max(1, Math.round(356900 * scaleFactor))
  const totalItemsSoldFormatted = formatVnNumber(totalItemsSold)

  // Average Order Value = Net F&B Revenue / Completed F&B Orders
  const avgOrderValueVnd = Math.round((totalFnbRevenueMillions * 1_000_000) / completedOrders)
  const avgOrderValueFormatted = `${formatVnNumber(avgOrderValueVnd)}đ`

  // Drink vs Food Split (60.5% Drink = 2.63 tỷ, 39.5% Food = 1.72 tỷ -> sum = 4.35 tỷ = 100%)
  const drinkSharePercent = 60.5
  const foodSharePercent = 39.5
  const drinkRevenueMillions = Number((totalFnbRevenueMillions * 0.605).toFixed(1))
  const foodRevenueMillions = Number((totalFnbRevenueMillions - drinkRevenueMillions).toFixed(1))
  const drinkRevenueBillions = Number((drinkRevenueMillions / 1000).toFixed(2))
  const foodRevenueBillions = Number((foodRevenueMillions / 1000).toFixed(2))

  // Gaming session linkage
  const eligibleGamingSessions = Math.max(1, Math.round(221200 * scaleFactor))
  const linkedFnbOrders = completedOrders
  const ordersPerGamingSession = Number((linkedFnbOrders / eligibleGamingSessions).toFixed(2))

  // Category contributions
  const categoryContributions: FnbCategoryRevenueItem[] = BASE_CATEGORY_CONTRIBUTIONS.map((cat) => ({
    ...cat,
    revenueMillions: Number((cat.revenueMillions * scaleFactor).toFixed(1)),
    ordersCount: Math.max(1, Math.round(cat.ordersCount * scaleFactor)),
    itemsCount: Math.max(1, Math.round(cat.itemsCount * scaleFactor)),
  }))

  const categoryGrowthItems: FnbCategoryGrowthItem[] = BASE_CATEGORY_GROWTH.map((cg) => ({
    ...cg,
    currentRevenueMillions: Number((cg.currentRevenueMillions * scaleFactor).toFixed(1)),
    previousRevenueMillions: Number((cg.previousRevenueMillions * scaleFactor).toFixed(1)),
  }))

  // Hourly buckets
  const hourlyBuckets: FnbHourlyBucketItem[] = BASE_HOURLY_BUCKETS.map((hb) => ({
    ...hb,
    revenueMillions: Number((hb.revenueMillions * scaleFactor).toFixed(1)),
    ordersCount: Math.max(1, Math.round(hb.ordersCount * scaleFactor)),
  }))
  const peakBucket = hourlyBuckets.find((b) => b.isPeak) ?? hourlyBuckets[4]

  // Products
  const allProducts: FnbProductItem[] = BASE_PRODUCTS.map((p) => ({
    ...p,
    quantitySold: Math.max(1, Math.round(p.quantitySold * scaleFactor)),
    revenueMillions: Number((p.revenueMillions * scaleFactor).toFixed(1)),
    ordersCount: Math.max(1, Math.round(p.ordersCount * scaleFactor)),
    storeCount: Math.min(activeStoresCount, Math.max(1, Math.round(p.storeCount * scopeScale))),
  }))

  const bestSellingProducts = [...allProducts]
    .sort((a, b) => b.quantitySold - a.quantitySold)
    .slice(0, 5)
  const topDrinks = allProducts
    .filter((p) => p.categoryGroup === 'drink')
    .sort((a, b) => b.revenueMillions - a.revenueMillions)
  const topFoods = allProducts
    .filter((p) => p.categoryGroup === 'food')
    .sort((a, b) => b.revenueMillions - a.revenueMillions)

  // Weekday performance
  const weekdayPerformance: FnbWeekdayItem[] = BASE_WEEKDAY_PERFORMANCE.map((wd) => {
    const revMil = Number((wd.revenueMillions * scaleFactor).toFixed(1))
    return {
      ...wd,
      revenueMillions: revMil,
      revenueBillions: Number((revMil / 1000).toFixed(2)),
      ordersCount: Math.max(1, Math.round(wd.ordersCount * scaleFactor)),
    }
  })
  const peakWeekday = weekdayPerformance.find((w) => w.isPeak) ?? weekdayPerformance[5]

  // Store performances combining Featured 5 stores + STORE_RECORDS
  const combinedStoreSource = [
    ...FEATURED_TOP_FNB_STORES,
    ...STORE_RECORDS.map((sr, idx) => ({
      id: sr.id,
      name: sr.name,
      region: sr.region,
      baseRevenueMillions: Math.max(85, Number((395 - idx * 14.5).toFixed(1))),
      baseOrders: Math.max(3800, Math.round(18200 - idx * 680)),
      drinkSharePercent: Number((58.5 + (idx % 5) * 1.1).toFixed(1)),
      growthPercent: Number((14.8 - (idx % 6) * 1.9).toFixed(1)),
      peakHourWindow: idx % 3 === 0 ? '19:00 – 22:00' : '18:00 – 21:00',
    })),
  ]

  const filteredStoresSource = combinedStoreSource.filter((st) => {
    if (filter.selectedStoreId !== 'all') {
      return st.id === filter.selectedStoreId
    }
    if (filter.selectedRegion !== 'Tất cả khu vực') {
      if (filter.selectedRegion === 'TP. Hồ Chí Minh') {
        return st.region === 'TP. Hồ Chí Minh' || st.region === 'TP.HCM'
      }
      return st.region === filter.selectedRegion
    }
    return true
  })

  const storePerformances: FnbStorePerformanceItem[] = filteredStoresSource.map((st, index) => {
    const revMil = Number((st.baseRevenueMillions * timeScale).toFixed(1))
    const orders = Math.max(1, Math.round(st.baseOrders * timeScale))
    const aov = Math.round((revMil * 1_000_000) / orders)
    const items = Math.max(1, Math.round(orders * 1.58))
    const foodShare = Number((100 - st.drinkSharePercent).toFixed(1))

    return {
      storeId: st.id,
      rank: index + 1,
      storeName: st.name,
      region: st.region,
      fnbRevenueMillions: revMil,
      fnbOrders: orders,
      avgOrderValueVnd: aov,
      itemsSold: items,
      drinkSharePercent: st.drinkSharePercent,
      foodSharePercent: foodShare,
      growthPercent: st.growthPercent,
      peakHourWindow: st.peakHourWindow,
      topProducts: [
        {
          name: 'Sting Dâu Tây Đỏ',
          category: 'Đồ uống',
          quantity: Math.max(10, Math.round(orders * 0.24)),
          revenueMillions: Number((revMil * 0.16).toFixed(1)),
        },
        {
          name: 'Trà sữa trân châu đường đen',
          category: 'Đồ uống',
          quantity: Math.max(10, Math.round(orders * 0.19)),
          revenueMillions: Number((revMil * 0.15).toFixed(1)),
        },
        {
          name: 'Mì trộn Indomie Bò Trứng',
          category: 'Món chính',
          quantity: Math.max(10, Math.round(orders * 0.17)),
          revenueMillions: Number((revMil * 0.14).toFixed(1)),
        },
        {
          name: 'Khoai tây chiên lắc phô mai',
          category: 'Đồ ăn nhanh',
          quantity: Math.max(8, Math.round(orders * 0.13)),
          revenueMillions: Number((revMil * 0.11).toFixed(1)),
        },
      ],
      topBrands: [
        {
          brandName: 'Highlands Coffee',
          revenueMillions: Number((revMil * 0.18).toFixed(1)),
          sharePercent: 18.0,
        },
        {
          brandName: 'Coca-Cola',
          revenueMillions: Number((revMil * 0.14).toFixed(1)),
          sharePercent: 14.0,
        },
        {
          brandName: 'Pepsi',
          revenueMillions: Number((revMil * 0.11).toFixed(1)),
          sharePercent: 11.0,
        },
        {
          brandName: 'Katinat',
          revenueMillions: Number((revMil * 0.09).toFixed(1)),
          sharePercent: 9.0,
        },
      ],
      hourlyDistribution: [
        { slot: '06–12h', sharePercent: 11.9, revenueMillions: Number((revMil * 0.119).toFixed(1)) },
        { slot: '12–18h', sharePercent: 31.6, revenueMillions: Number((revMil * 0.316).toFixed(1)) },
        { slot: '18–21h', sharePercent: 31.6, revenueMillions: Number((revMil * 0.316).toFixed(1)) },
        { slot: '21–24h', sharePercent: 21.3, revenueMillions: Number((revMil * 0.213).toFixed(1)) },
        { slot: '00–06h', sharePercent: 3.6, revenueMillions: Number((revMil * 0.036).toFixed(1)) },
      ],
    }
  })

  // Brands scaled
  const brandItems: FnbBrandItem[] = BASE_BRANDS.map((b) => {
    const revMil = Number((b.revenueMillions * scaleFactor).toFixed(1))
    const orders = Math.max(1, Math.round(b.ordersWithBrand * scaleFactor))
    const items = Math.max(1, Math.round(b.itemsSold * scaleFactor))
    const activeStores = Math.min(
      activeStoresCount,
      Math.max(1, Math.round((b.coveragePercent / 100) * activeStoresCount)),
    )
    const coveragePct = Number(((activeStores / Math.max(1, activeStoresCount)) * 100).toFixed(1))

    return {
      ...b,
      revenueMillions: revMil,
      ordersWithBrand: orders,
      itemsSold: items,
      activeStores,
      totalStores: activeStoresCount,
      coveragePercent: coveragePct,
      trendPointsRevenue: b.trendPointsRevenue.map((pt) => Number((pt * scaleFactor).toFixed(1))),
      trendPointsQuantity: b.trendPointsQuantity.map((pt) => Math.max(1, Math.round(pt * scaleFactor))),
      trendPointsOrders: b.trendPointsOrders.map((pt) => Math.max(1, Math.round(pt * scaleFactor))),
      topSkus: b.topSkus.map((sku) => ({
        ...sku,
        quantitySold: Math.max(1, Math.round(sku.quantitySold * scaleFactor)),
        revenueMillions: Number((sku.revenueMillions * scaleFactor).toFixed(1)),
      })),
      topStoresForBrand: b.topStoresForBrand.map((st) => ({
        ...st,
        ordersCount: Math.max(1, Math.round(st.ordersCount * timeScale)),
        quantitySold: Math.max(1, Math.round(st.quantitySold * timeScale)),
        revenueMillions: Number((st.revenueMillions * timeScale).toFixed(1)),
      })),
    }
  })

  const drinkGroupRanks: FnbCatalogGroupRankItem[] = BASE_DRINK_GROUP_RANKS.map((item) => ({
    ...item,
    quantitySold: Math.max(1, Math.round(item.quantitySold * scaleFactor)),
    revenueMillions: Number((item.revenueMillions * scaleFactor).toFixed(1)),
  }))

  const foodGroupRanks: FnbCatalogGroupRankItem[] = BASE_FOOD_GROUP_RANKS.map((item) => ({
    ...item,
    quantitySold: Math.max(1, Math.round(item.quantitySold * scaleFactor)),
    revenueMillions: Number((item.revenueMillions * scaleFactor).toFixed(1)),
  }))

  // Previous period deltas
  const revDeltaMillions = Number((totalFnbRevenueMillions * 0.112).toFixed(1))
  const ordersDelta = Math.max(1, Math.round(completedOrders * 0.136))
  const itemsDelta = Math.max(1, Math.round(totalItemsSold * 0.101))

  return {
    scaleFactor,
    dateRangeLabel,
    activeStoresCount,
    totalSystemStores,
    totalFnbRevenueBillions,
    totalFnbRevenueMillions,
    totalFnbRevenueFormatted,
    totalFnbRevenueGrowth: 12.6,
    todayFnbRevenueMillions,
    todayFnbRevenueFormatted,
    todayFnbRevenueGrowth: 8.4,
    avgStoreFnbRevenueMillions,
    avgStoreFnbRevenueFormatted,
    avgStoreFnbRevenueGrowth: 10.2,
    completedOrders,
    completedOrdersFormatted,
    completedOrdersGrowth: 15.7,
    totalItemsSold,
    totalItemsSoldFormatted,
    totalItemsSoldGrowth: 11.2,
    avgOrderValueVnd,
    avgOrderValueFormatted,
    avgOrderValueGrowth: 3.2,
    drinkRevenueBillions,
    drinkRevenueMillions,
    drinkSharePercent,
    drinkGrowthPercent: 14.2,
    foodRevenueBillions,
    foodRevenueMillions,
    foodSharePercent,
    foodGrowthPercent: 8.6,
    ordersPerGamingSession,
    linkedFnbOrders,
    eligibleGamingSessions,
    prevComparison: {
      revenueDeltaFormatted:
        revDeltaMillions >= 1000
          ? `+${formatVnDecimal(revDeltaMillions / 1000, 2)} tỷ`
          : `+${formatVnDecimal(revDeltaMillions, 1)} triệu`,
      revenueGrowthPercent: 12.6,
      ordersDeltaFormatted: `+${formatVnNumber(ordersDelta)} đơn`,
      ordersGrowthPercent: 15.7,
      aovDeltaFormatted: '+600đ / đơn',
      aovGrowthPercent: 3.2,
      itemsDeltaFormatted: `+${formatVnNumber(itemsDelta)} SP`,
      itemsGrowthPercent: 11.2,
    },
    categoryContributions,
    topRevenueProductCallout: {
      name: 'Sting Dâu Tây Đỏ',
      revenueMillions: Number((583.4 * scaleFactor).toFixed(1)),
      shareOfFnbPercent: 13.4,
    },
    categoryGrowthItems,
    hourlyBuckets,
    peakHourWindow: peakBucket.label,
    peakHourSharePercent: peakBucket.sharePercent,
    peakHourRevenueMillions: peakBucket.revenueMillions,
    peakHourOrdersCount: peakBucket.ordersCount,
    bestSellingProducts,
    topDrinks,
    topFoods,
    allProducts,
    catalogStats: {
      totalCatalogSkus: 142,
      totalCatalogSkusGrowth: 11.2,
      newItemsInPeriod: 24,
      newItemsGrowth: 33.3,
      activeSellingSkus: 128,
      activeSellingSkusGrowth: 8.5,
      estimatedCogsBillions: Number((totalFnbRevenueBillions * 0.451).toFixed(2)),
      estimatedCogsGrowth: 10.6,
      grossProfitBillions: Number((totalFnbRevenueBillions * 0.549).toFixed(2)),
      grossProfitGrowth: 13.8,
      grossMarginPercent: 54.9,
      grossMarginGrowth: 2.4,
    },
    weekdayPerformance,
    peakWeekday,
    fnbShareOfTotalStoreRevenuePercent: 25.9,
    storePerformances,
    activeBrandsCount: 42,
    activeBrandsGrowth: 7.7,
    brandItems,
    trendDateLabels: ['01/10', '05/10', '10/10', '15/10', '20/10', '25/10', '31/10'],
    drinkGroupRanks,
    foodGroupRanks,
  }
}
