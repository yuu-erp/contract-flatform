export interface RevenueTrendPoint {
  label: string
  dateFull: string
  depositMillionVND: number
  prevDepositMillionVND: number
  gamingMillionVND: number
  prevGamingMillionVND: number
  fnbMillionVND: number
  prevFnbMillionVND: number
  totalActualMillionVND: number
  prevTotalActualMillionVND: number
}

export interface HourlyGamingRevenuePoint {
  hourIndex: number
  hourLabel: string // "0h".."23h"
  timeRange: string // "00:00 - 01:00"
  gamingMillionVND: number
  activeDevices: number
  paidSessions: number
  isPeak: boolean
}

export interface DeviceEfficiencyCategory {
  key: 'high' | 'medium' | 'low' | 'zero'
  label: string
  thresholdRule: string
  machineCount: number
  sharePct: number
  colorHex: string
}

export interface StoreRevenueRecord {
  storeId: string
  rank: number
  storeCode: string
  storeName: string
  region: string
  address: string
  manager: string
  depositVND: number // Real-money successful wallet deposits attributed to store
  gamingRevenueVND: number // Valid billed gaming session revenue
  fnbRevenueVND: number // Net completed F&B order revenue
  totalActualRevenueVND: number // Strictly gamingRevenueVND + fnbRevenueVND
  activeAccounts: number
  totalMachines: number
  revenueGeneratingMachines: number
  paidGamingHours: number
  completedFnBOrders: number
  comboOrderRatePct: number
  successfulDepositCount: number
  growthPct: number
}

export interface StoreDeviceRevenueDetail {
  deviceId: string
  deviceCode: string
  storeId: string
  storeName: string
  zone: string
  cpuGpu: string
  tier: 'high' | 'medium' | 'low' | 'zero'
  tierLabel: string
  gamingRevenueVND: number
  usageHours: number
  sessionsCount: number
  avgSessionMinutes: number
  revenuePerHourVND: number
  dailyHistoryVND: Array<{ dateLabel: string; revenueVND: number; hours: number }>
}

export interface GamingSessionRecord {
  sessionId: string
  storeId: string
  storeName: string
  deviceCode: string
  zone: string
  accountCode: string
  customerName: string
  startTime: string
  durationMinutes: number
  hourlyRateVND: number
  billedAmountVND: number
  paymentMethod: 'Ví chính (VND)' | 'Combo Giờ chơi'
  billingStatus: 'valid_paid' | 'promo_free'
}

export interface FnBOrderRecord {
  orderId: string
  storeId: string
  storeName: string
  deviceCode: string
  accountCode: string
  customerName: string
  itemsSummary: string
  isCombo: boolean
  grossAmountVND: number
  netRevenueVND: number
  orderStatus: 'completed' | 'cancelled' | 'refunded'
  createdAt: string
}

export interface StoreDepositTransactionRecord {
  txId: string
  storeId: string
  storeName: string
  accountCode: string
  customerName: string
  channel: 'Quầy thu ngân POS' | 'QR Chuyển khoản ngân hàng' | 'Kiosk tự phục vụ' | 'Chuyển ví nội bộ'
  txType: 'real_money_deposit' | 'promo_bonus' | 'wallet_transfer' | 'failed_deposit'
  grossAmountVND: number
  recognizedDepositVND: number
  statusLabel: string
  countedInDepositKPI: boolean
  timestamp: string
}

// 16 bi-daily points across October (01/10 .. 31/10) matching the reference screenshot
export const REVENUE_DAILY_SERIES: RevenueTrendPoint[] = [
  {
    label: '01/10',
    dateFull: '01/10/2026',
    depositMillionVND: 102,
    prevDepositMillionVND: 94,
    gamingMillionVND: 65,
    prevGamingMillionVND: 58,
    fnbMillionVND: 30,
    prevFnbMillionVND: 27,
    totalActualMillionVND: 95,
    prevTotalActualMillionVND: 85,
  },
  {
    label: '03/10',
    dateFull: '03/10/2026',
    depositMillionVND: 118,
    prevDepositMillionVND: 108,
    gamingMillionVND: 76,
    prevGamingMillionVND: 67,
    fnbMillionVND: 35,
    prevFnbMillionVND: 31,
    totalActualMillionVND: 111,
    prevTotalActualMillionVND: 98,
  },
  {
    label: '05/10',
    dateFull: '05/10/2026',
    depositMillionVND: 96,
    prevDepositMillionVND: 89,
    gamingMillionVND: 62,
    prevGamingMillionVND: 55,
    fnbMillionVND: 28,
    prevFnbMillionVND: 25,
    totalActualMillionVND: 90,
    prevTotalActualMillionVND: 80,
  },
  {
    label: '07/10',
    dateFull: '07/10/2026',
    depositMillionVND: 128,
    prevDepositMillionVND: 116,
    gamingMillionVND: 84,
    prevGamingMillionVND: 73,
    fnbMillionVND: 38,
    prevFnbMillionVND: 34,
    totalActualMillionVND: 122,
    prevTotalActualMillionVND: 107,
  },
  {
    label: '09/10',
    dateFull: '09/10/2026',
    depositMillionVND: 145,
    prevDepositMillionVND: 132,
    gamingMillionVND: 94,
    prevGamingMillionVND: 82,
    fnbMillionVND: 43,
    prevFnbMillionVND: 39,
    totalActualMillionVND: 137,
    prevTotalActualMillionVND: 121,
  },
  {
    label: '11/10',
    dateFull: '11/10/2026',
    depositMillionVND: 112,
    prevDepositMillionVND: 103,
    gamingMillionVND: 72,
    prevGamingMillionVND: 64,
    fnbMillionVND: 33,
    prevFnbMillionVND: 30,
    totalActualMillionVND: 105,
    prevTotalActualMillionVND: 94,
  },
  {
    label: '13/10',
    dateFull: '13/10/2026',
    depositMillionVND: 134,
    prevDepositMillionVND: 122,
    gamingMillionVND: 88,
    prevGamingMillionVND: 77,
    fnbMillionVND: 40,
    prevFnbMillionVND: 36,
    totalActualMillionVND: 128,
    prevTotalActualMillionVND: 113,
  },
  {
    label: '15/10',
    dateFull: '15/10/2026',
    depositMillionVND: 162,
    prevDepositMillionVND: 148,
    gamingMillionVND: 105,
    prevGamingMillionVND: 92,
    fnbMillionVND: 48,
    prevFnbMillionVND: 43,
    totalActualMillionVND: 153,
    prevTotalActualMillionVND: 135,
  },
  {
    label: '17/10',
    dateFull: '17/10/2026',
    depositMillionVND: 122,
    prevDepositMillionVND: 112,
    gamingMillionVND: 79,
    prevGamingMillionVND: 69,
    fnbMillionVND: 36,
    prevFnbMillionVND: 33,
    totalActualMillionVND: 115,
    prevTotalActualMillionVND: 102,
  },
  {
    label: '19/10',
    dateFull: '19/10/2026',
    depositMillionVND: 154,
    prevDepositMillionVND: 140,
    gamingMillionVND: 98,
    prevGamingMillionVND: 86,
    fnbMillionVND: 45,
    prevFnbMillionVND: 41,
    totalActualMillionVND: 143,
    prevTotalActualMillionVND: 127,
  },
  {
    label: '21/10',
    dateFull: '21/10/2026',
    depositMillionVND: 140,
    prevDepositMillionVND: 128,
    gamingMillionVND: 91,
    prevGamingMillionVND: 80,
    fnbMillionVND: 42,
    prevFnbMillionVND: 38,
    totalActualMillionVND: 133,
    prevTotalActualMillionVND: 118,
  },
  {
    label: '23/10',
    dateFull: '23/10/2026',
    depositMillionVND: 132,
    prevDepositMillionVND: 121,
    gamingMillionVND: 86,
    prevGamingMillionVND: 75,
    fnbMillionVND: 39,
    prevFnbMillionVND: 35,
    totalActualMillionVND: 125,
    prevTotalActualMillionVND: 110,
  },
  {
    label: '25/10',
    dateFull: '25/10/2026',
    depositMillionVND: 174,
    prevDepositMillionVND: 159,
    gamingMillionVND: 114,
    prevGamingMillionVND: 99,
    fnbMillionVND: 52,
    prevFnbMillionVND: 47,
    totalActualMillionVND: 166,
    prevTotalActualMillionVND: 146,
  },
  {
    label: '27/10',
    dateFull: '27/10/2026',
    depositMillionVND: 148,
    prevDepositMillionVND: 136,
    gamingMillionVND: 96,
    prevGamingMillionVND: 84,
    fnbMillionVND: 44,
    prevFnbMillionVND: 40,
    totalActualMillionVND: 140,
    prevTotalActualMillionVND: 124,
  },
  {
    label: '29/10',
    dateFull: '29/10/2026',
    depositMillionVND: 166,
    prevDepositMillionVND: 152,
    gamingMillionVND: 108,
    prevGamingMillionVND: 95,
    fnbMillionVND: 49,
    prevFnbMillionVND: 44,
    totalActualMillionVND: 157,
    prevTotalActualMillionVND: 139,
  },
  {
    label: '31/10',
    dateFull: '31/10/2026',
    depositMillionVND: 186,
    prevDepositMillionVND: 170,
    gamingMillionVND: 122,
    prevGamingMillionVND: 106,
    fnbMillionVND: 56,
    prevFnbMillionVND: 50,
    totalActualMillionVND: 178,
    prevTotalActualMillionVND: 156,
  },
]

// 24-hour gaming revenue distribution (00:00 - 23:00) for Section 04 Chart A
export const HOURLY_GAMING_REVENUE: HourlyGamingRevenuePoint[] = [
  { hourIndex: 0, hourLabel: '0h', timeRange: '00:00 - 01:00', gamingMillionVND: 32, activeDevices: 2140, paidSessions: 2450, isPeak: false },
  { hourIndex: 1, hourLabel: '1h', timeRange: '01:00 - 02:00', gamingMillionVND: 26, activeDevices: 1720, paidSessions: 1980, isPeak: false },
  { hourIndex: 2, hourLabel: '2h', timeRange: '02:00 - 03:00', gamingMillionVND: 20, activeDevices: 1340, paidSessions: 1520, isPeak: false },
  { hourIndex: 3, hourLabel: '3h', timeRange: '03:00 - 04:00', gamingMillionVND: 16, activeDevices: 1080, paidSessions: 1210, isPeak: false },
  { hourIndex: 4, hourLabel: '4h', timeRange: '04:00 - 05:00', gamingMillionVND: 18, activeDevices: 1190, paidSessions: 1340, isPeak: false },
  { hourIndex: 5, hourLabel: '5h', timeRange: '05:00 - 06:00', gamingMillionVND: 24, activeDevices: 1560, paidSessions: 1790, isPeak: false },
  { hourIndex: 6, hourLabel: '6h', timeRange: '06:00 - 07:00', gamingMillionVND: 38, activeDevices: 2480, paidSessions: 2840, isPeak: false },
  { hourIndex: 7, hourLabel: '7h', timeRange: '07:00 - 08:00', gamingMillionVND: 52, activeDevices: 3320, paidSessions: 3890, isPeak: false },
  { hourIndex: 8, hourLabel: '8h', timeRange: '08:00 - 09:00', gamingMillionVND: 68, activeDevices: 4210, paidSessions: 4920, isPeak: false },
  { hourIndex: 9, hourLabel: '9h', timeRange: '09:00 - 10:00', gamingMillionVND: 84, activeDevices: 5120, paidSessions: 5980, isPeak: false },
  { hourIndex: 10, hourLabel: '10h', timeRange: '10:00 - 11:00', gamingMillionVND: 98, activeDevices: 5840, paidSessions: 6840, isPeak: false },
  { hourIndex: 11, hourLabel: '11h', timeRange: '11:00 - 12:00', gamingMillionVND: 114, activeDevices: 6420, paidSessions: 7520, isPeak: false },
  { hourIndex: 12, hourLabel: '12h', timeRange: '12:00 - 13:00', gamingMillionVND: 132, activeDevices: 6980, paidSessions: 8240, isPeak: false },
  { hourIndex: 13, hourLabel: '13h', timeRange: '13:00 - 14:00', gamingMillionVND: 154, activeDevices: 7450, paidSessions: 8960, isPeak: false },
  { hourIndex: 14, hourLabel: '14h', timeRange: '14:00 - 15:00', gamingMillionVND: 178, activeDevices: 7920, paidSessions: 9640, isPeak: true },
  { hourIndex: 15, hourLabel: '15h', timeRange: '15:00 - 16:00', gamingMillionVND: 204, activeDevices: 8340, paidSessions: 10420, isPeak: true },
  { hourIndex: 16, hourLabel: '16h', timeRange: '16:00 - 17:00', gamingMillionVND: 188, activeDevices: 8120, paidSessions: 9980, isPeak: true },
  { hourIndex: 17, hourLabel: '17h', timeRange: '17:00 - 18:00', gamingMillionVND: 168, activeDevices: 7780, paidSessions: 9320, isPeak: true },
  { hourIndex: 18, hourLabel: '18h', timeRange: '18:00 - 19:00', gamingMillionVND: 146, activeDevices: 7260, paidSessions: 8650, isPeak: true },
  { hourIndex: 19, hourLabel: '19h', timeRange: '19:00 - 20:00', gamingMillionVND: 118, activeDevices: 6540, paidSessions: 7680, isPeak: false },
  { hourIndex: 20, hourLabel: '20h', timeRange: '20:00 - 21:00', gamingMillionVND: 92, activeDevices: 5480, paidSessions: 6420, isPeak: false },
  { hourIndex: 21, hourLabel: '21h', timeRange: '21:00 - 22:00', gamingMillionVND: 70, activeDevices: 4320, paidSessions: 5040, isPeak: false },
  { hourIndex: 22, hourLabel: '22h', timeRange: '22:00 - 23:00', gamingMillionVND: 50, activeDevices: 3180, paidSessions: 3680, isPeak: false },
  { hourIndex: 23, hourLabel: '23h', timeRange: '23:00 - 24:00', gamingMillionVND: 36, activeDevices: 2420, paidSessions: 2790, isPeak: false },
]

// Configurable KPI threshold classification for Section 04 Chart B
export const DEVICE_EFFICIENCY_CATEGORIES: DeviceEfficiencyCategory[] = [
  {
    key: 'high',
    label: 'Hiệu quả cao',
    thresholdRule: 'Doanh thu ≥ 350.000đ/máy/ngày',
    machineCount: 2875,
    sharePct: 28.4,
    colorHex: '#06B6D4',
  },
  {
    key: 'medium',
    label: 'Trung bình',
    thresholdRule: 'Doanh thu 180.000đ – < 350.000đ/máy/ngày',
    machineCount: 4668,
    sharePct: 46.1,
    colorHex: '#22D3EE',
  },
  {
    key: 'low',
    label: 'Thấp',
    thresholdRule: 'Doanh thu > 0đ – < 180.000đ/máy/ngày',
    machineCount: 1893,
    sharePct: 18.7,
    colorHex: '#FFAA24',
  },
  {
    key: 'zero',
    label: 'Không doanh thu',
    thresholdRule: '0đ trong kỳ báo cáo (bảo trì / dự phòng)',
    machineCount: 689,
    sharePct: 6.8,
    colorHex: '#FFD08A',
  },
]

// Store-level revenue records matching the reference screenshot's first 5 rows
// Note: totalActualRevenueVND === gamingRevenueVND + fnbRevenueVND (NEVER includes depositVND)
export const STORE_REVENUE_RECORDS: StoreRevenueRecord[] = [
  {
    storeId: 'store-1',
    rank: 1,
    storeCode: 'VVP-001',
    storeName: 'Game Zone Nguyễn Huệ',
    region: 'TP. Hồ Chí Minh',
    address: '88 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
    manager: 'Trần Minh Quân',
    depositVND: 520000000,
    gamingRevenueVND: 420000000,
    fnbRevenueVND: 180000000,
    totalActualRevenueVND: 600000000,
    activeAccounts: 4850,
    totalMachines: 120,
    revenueGeneratingMachines: 112,
    paidGamingHours: 6420,
    completedFnBOrders: 3680,
    comboOrderRatePct: 31.4,
    successfulDepositCount: 2340,
    growthPct: 14.8,
  },
  {
    storeId: 'store-2',
    rank: 2,
    storeCode: 'VVP-002',
    storeName: 'Cyber Hub Quận 1',
    region: 'TP. Hồ Chí Minh',
    address: '142 Lê Lai, Quận 1, TP. Hồ Chí Minh',
    manager: 'Lê Hoàng Nam',
    depositVND: 480000000,
    gamingRevenueVND: 390000000,
    fnbRevenueVND: 165000000,
    totalActualRevenueVND: 555000000,
    activeAccounts: 4120,
    totalMachines: 98,
    revenueGeneratingMachines: 90,
    paidGamingHours: 5980,
    completedFnBOrders: 3390,
    comboOrderRatePct: 29.8,
    successfulDepositCount: 2110,
    growthPct: 12.6,
  },
  {
    storeId: 'store-3',
    rank: 3,
    storeCode: 'VVP-003',
    storeName: 'Play Garden Thảo Điền',
    region: 'TP. Thủ Đức',
    address: '24 Xuân Thủy, Thảo Điền, TP. Thủ Đức',
    manager: 'Phạm Gia Bảo',
    depositVND: 320000000,
    gamingRevenueVND: 280000000,
    fnbRevenueVND: 120000000,
    totalActualRevenueVND: 400000000,
    activeAccounts: 3260,
    totalMachines: 64,
    revenueGeneratingMachines: 58,
    paidGamingHours: 4320,
    completedFnBOrders: 2460,
    comboOrderRatePct: 30.2,
    successfulDepositCount: 1450,
    growthPct: 11.4,
  },
  {
    storeId: 'store-4',
    rank: 4,
    storeCode: 'VVP-004',
    storeName: 'VVP Gaming Center Cầu Giấy',
    region: 'Hà Nội',
    address: '116 Cầu Giấy, Quận Cầu Giấy, Hà Nội',
    manager: 'Nguyễn Đức Anh',
    depositVND: 410000000,
    gamingRevenueVND: 330000000,
    fnbRevenueVND: 150000000,
    totalActualRevenueVND: 480000000,
    activeAccounts: 3980,
    totalMachines: 156,
    revenueGeneratingMachines: 142,
    paidGamingHours: 5260,
    completedFnBOrders: 3080,
    comboOrderRatePct: 28.9,
    successfulDepositCount: 1840,
    growthPct: 13.5,
  },
  {
    storeId: 'store-5',
    rank: 5,
    storeCode: 'VVP-005',
    storeName: 'Cyber World Đà Nẵng',
    region: 'Đà Nẵng',
    address: '52 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
    manager: 'Võ Thanh Tùng',
    depositVND: 260000000,
    gamingRevenueVND: 210000000,
    fnbRevenueVND: 95000000,
    totalActualRevenueVND: 305000000,
    activeAccounts: 2850,
    totalMachines: 82,
    revenueGeneratingMachines: 70,
    paidGamingHours: 3420,
    completedFnBOrders: 1960,
    comboOrderRatePct: 26.4,
    successfulDepositCount: 1180,
    growthPct: 8.9,
  },
  {
    storeId: 'store-6',
    rank: 6,
    storeCode: 'VVP-006',
    storeName: 'Esports Arena Đống Đa',
    region: 'Hà Nội',
    address: '198 Tây Sơn, Quận Đống Đa, Hà Nội',
    manager: 'Đặng Quốc Huy',
    depositVND: 365000000,
    gamingRevenueVND: 295000000,
    fnbRevenueVND: 132000000,
    totalActualRevenueVND: 427000000,
    activeAccounts: 3540,
    totalMachines: 140,
    revenueGeneratingMachines: 130,
    paidGamingHours: 4720,
    completedFnBOrders: 2740,
    comboOrderRatePct: 29.1,
    successfulDepositCount: 1620,
    growthPct: 12.1,
  },
  {
    storeId: 'store-7',
    rank: 7,
    storeCode: 'VVP-007',
    storeName: 'Nova Gaming Phú Nhuận',
    region: 'TP. Hồ Chí Minh',
    address: '75 Phan Xích Long, Phú Nhuận, TP. Hồ Chí Minh',
    manager: 'Hoàng Minh Khôi',
    depositVND: 295000000,
    gamingRevenueVND: 242000000,
    fnbRevenueVND: 108000000,
    totalActualRevenueVND: 350000000,
    activeAccounts: 2940,
    totalMachines: 110,
    revenueGeneratingMachines: 98,
    paidGamingHours: 3890,
    completedFnBOrders: 2240,
    comboOrderRatePct: 27.6,
    successfulDepositCount: 1310,
    growthPct: 10.4,
  },
  {
    storeId: 'store-8',
    rank: 8,
    storeCode: 'VVP-008',
    storeName: 'Apex Cyber Lạch Tray',
    region: 'Hải Phòng',
    address: '210 Lạch Tray, Ngô Quyền, Hải Phòng',
    manager: 'Bùi Hải Đăng',
    depositVND: 245000000,
    gamingRevenueVND: 196000000,
    fnbRevenueVND: 88000000,
    totalActualRevenueVND: 284000000,
    activeAccounts: 2410,
    totalMachines: 92,
    revenueGeneratingMachines: 84,
    paidGamingHours: 3140,
    completedFnBOrders: 1820,
    comboOrderRatePct: 27.2,
    successfulDepositCount: 1090,
    growthPct: 9.8,
  },
  {
    storeId: 'store-9',
    rank: 9,
    storeCode: 'VVP-009',
    storeName: 'Titan Gaming Bình Thạnh',
    region: 'TP. Hồ Chí Minh',
    address: '312 Điện Biên Phủ, Bình Thạnh, TP. Hồ Chí Minh',
    manager: 'Ngô Tấn Phát',
    depositVND: 340000000,
    gamingRevenueVND: 274000000,
    fnbRevenueVND: 124000000,
    totalActualRevenueVND: 398000000,
    activeAccounts: 3320,
    totalMachines: 128,
    revenueGeneratingMachines: 116,
    paidGamingHours: 4380,
    completedFnBOrders: 2560,
    comboOrderRatePct: 28.5,
    successfulDepositCount: 1520,
    growthPct: 11.7,
  },
  {
    storeId: 'store-10',
    rank: 10,
    storeCode: 'VVP-010',
    storeName: 'VVP Cyber Ninh Kiều',
    region: 'Cần Thơ',
    address: '45 Mậu Thân, Ninh Kiều, Cần Thơ',
    manager: 'Lý Gia Hân',
    depositVND: 195000000,
    gamingRevenueVND: 158000000,
    fnbRevenueVND: 72000000,
    totalActualRevenueVND: 230000000,
    activeAccounts: 1960,
    totalMachines: 76,
    revenueGeneratingMachines: 62,
    paidGamingHours: 2560,
    completedFnBOrders: 1490,
    comboOrderRatePct: 25.8,
    successfulDepositCount: 890,
    growthPct: 7.4,
  },
  {
    storeId: 'store-11',
    rank: 11,
    storeCode: 'VVP-011',
    storeName: 'Victory Cyber Hai Bà Trưng',
    region: 'Hà Nội',
    address: '62 Bạch Mai, Quận Hai Bà Trưng, Hà Nội',
    manager: 'Trịnh Quốc Bảo',
    depositVND: 280000000,
    gamingRevenueVND: 226000000,
    fnbRevenueVND: 102000000,
    totalActualRevenueVND: 328000000,
    activeAccounts: 2760,
    totalMachines: 104,
    revenueGeneratingMachines: 96,
    paidGamingHours: 3610,
    completedFnBOrders: 2110,
    comboOrderRatePct: 28.1,
    successfulDepositCount: 1240,
    growthPct: 10.9,
  },
  {
    storeId: 'store-12',
    rank: 12,
    storeCode: 'VVP-012',
    storeName: 'Skyline Gaming Thủ Đức',
    region: 'TP. Thủ Đức',
    address: '19 Võ Văn Ngân, Linh Chiểu, TP. Thủ Đức',
    manager: 'Đỗ Tuấn Kiệt',
    depositVND: 230000000,
    gamingRevenueVND: 185000000,
    fnbRevenueVND: 84000000,
    totalActualRevenueVND: 269000000,
    activeAccounts: 2280,
    totalMachines: 88,
    revenueGeneratingMachines: 79,
    paidGamingHours: 2980,
    completedFnBOrders: 1740,
    comboOrderRatePct: 26.9,
    successfulDepositCount: 1030,
    growthPct: 9.2,
  },
]

export function generateStoreRevenueDevices(
  store: StoreRevenueRecord,
  daysFactor = 1,
): StoreDeviceRevenueDetail[] {
  const zones = ['Zone VIP Esports', 'Zone Pro FPS 240Hz', 'Zone Couple & Stream', 'Zone Standard']
  const specs = [
    'i7-14700K • RTX 4070 Ti • 32GB',
    'i5-13600K • RTX 4060 Ti • 32GB',
    'i5-13400F • RTX 4060 • 16GB',
  ]

  const devices: StoreDeviceRevenueDetail[] = []
  const basePerMachine = Math.round((store.gamingRevenueVND * daysFactor) / Math.max(1, store.totalMachines))

  for (let i = 1; i <= 12; i++) {
    const code = `PC-${String(i).padStart(2, '0')}`
    const isZero = i === 12
    const tier: 'high' | 'medium' | 'low' | 'zero' = isZero
      ? 'zero'
      : i <= 4
        ? 'high'
        : i <= 9
          ? 'medium'
          : 'low'

    const tierMultiplier =
      tier === 'high' ? 1.42 : tier === 'medium' ? 1.02 : tier === 'low' ? 0.56 : 0
    const gamingRevenueVND = isZero
      ? 0
      : Math.max(85000, Math.round(basePerMachine * tierMultiplier * (1 + ((i % 3) - 1) * 0.06)))

    const hourlyRate = i <= 4 ? 18000 : i <= 8 ? 14000 : 12000
    const usageHours = isZero
      ? 0
      : Math.max(4, Math.round((gamingRevenueVND / hourlyRate) * 10) / 10)
    const sessionsCount = isZero ? 0 : Math.max(2, Math.round(usageHours / 1.8))
    const avgSessionMinutes = isZero
      ? 0
      : Math.round((usageHours * 60) / Math.max(1, sessionsCount))
    const revenuePerHourVND = isZero ? 0 : Math.round(gamingRevenueVND / Math.max(1, usageHours))

    const dailyHistoryVND = [
      '25/10',
      '26/10',
      '27/10',
      '28/10',
      '29/10',
      '30/10',
      '31/10',
    ].map((dateLabel, idx) => {
      if (isZero) return { dateLabel, revenueVND: 0, hours: 0 }
      const dayFactor = 0.85 + ((idx + i) % 4) * 0.1
      const rev = Math.round((gamingRevenueVND / 7) * dayFactor)
      return {
        dateLabel,
        revenueVND: rev,
        hours: Math.max(1, Math.round((rev / hourlyRate) * 10) / 10),
      }
    })

    devices.push({
      deviceId: `${store.storeId}-${code}`,
      deviceCode: code,
      storeId: store.storeId,
      storeName: store.storeName,
      zone: zones[(i - 1) % zones.length],
      cpuGpu: specs[(i - 1) % specs.length],
      tier,
      tierLabel:
        tier === 'high'
          ? 'Hiệu quả cao'
          : tier === 'medium'
            ? 'Trung bình'
            : tier === 'low'
              ? 'Thấp'
              : 'Không phát sinh doanh thu',
      gamingRevenueVND,
      usageHours,
      sessionsCount,
      avgSessionMinutes,
      revenuePerHourVND,
      dailyHistoryVND,
    })
  }

  return devices
}

export function generateStoreGamingSessions(store: StoreRevenueRecord): GamingSessionRecord[] {
  const customers = [
    { code: 'KH001234', name: 'Nguyễn Minh Anh' },
    { code: 'KH001235', name: 'Trần Hoàng Nam' },
    { code: 'KH001237', name: 'Phạm Quang Huy' },
    { code: 'KH001238', name: 'Đặng Thu Hà' },
    { code: 'KH001240', name: 'Lê Tuấn Kiệt' },
    { code: 'KH001242', name: 'Hoàng Gia Bảo' },
  ]
  const zones = ['Zone VIP Esports', 'Zone Pro FPS 240Hz', 'Zone Standard']

  return customers.map((c, idx) => {
    const durationMinutes = 90 + (idx % 4) * 45
    const hourlyRateVND = idx < 2 ? 18000 : idx < 4 ? 15000 : 12000
    const isPromoFree = idx === 5
    const billedAmountVND = isPromoFree
      ? 0
      : Math.round((durationMinutes / 60) * hourlyRateVND)

    return {
      sessionId: `SES-${store.storeCode}-${8840 + idx}`,
      storeId: store.storeId,
      storeName: store.storeName,
      deviceCode: `PC-0${idx + 1}`,
      zone: zones[idx % zones.length],
      accountCode: c.code,
      customerName: c.name,
      startTime: `31/10/2026 ${18 - idx}:${String(15 + idx * 6).padStart(2, '0')}`,
      durationMinutes,
      hourlyRateVND,
      billedAmountVND,
      paymentMethod: idx % 2 === 0 ? 'Ví chính (VND)' : 'Combo Giờ chơi',
      billingStatus: isPromoFree ? 'promo_free' : 'valid_paid',
    }
  })
}

export function generateStoreFnBOrders(store: StoreRevenueRecord): FnBOrderRecord[] {
  const orders: Array<{
    code: string
    name: string
    items: string
    isCombo: boolean
    gross: number
    status: 'completed' | 'cancelled' | 'refunded'
    time: string
  }> = [
    {
      code: 'KH001234',
      name: 'Nguyễn Minh Anh',
      items: 'Combo Mì bò trứng + Trà đào cam sả',
      isCombo: true,
      gross: 65000,
      status: 'completed',
      time: '31/10/2026 19:22',
    },
    {
      code: 'KH001235',
      name: 'Trần Hoàng Nam',
      items: 'Cơm gà xối mỡ + Sting dâu',
      isCombo: true,
      gross: 58000,
      status: 'completed',
      time: '31/10/2026 18:45',
    },
    {
      code: 'KH001237',
      name: 'Phạm Quang Huy',
      items: 'Bò húc Redbull + Khoai tây chiên',
      isCombo: false,
      gross: 45000,
      status: 'completed',
      time: '31/10/2026 17:30',
    },
    {
      code: 'KH001238',
      name: 'Đặng Thu Hà',
      items: 'Combo Đêm Khuya (Mì cay + 2 Nước tăng lực)',
      isCombo: true,
      gross: 85000,
      status: 'completed',
      time: '31/10/2026 16:50',
    },
    {
      code: 'KH001240',
      name: 'Lê Tuấn Kiệt',
      items: 'Trà sữa trân châu đường đen (Hủy trước chế biến)',
      isCombo: false,
      gross: 38000,
      status: 'cancelled',
      time: '31/10/2026 15:18',
    },
    {
      code: 'KH001242',
      name: 'Hoàng Gia Bảo',
      items: 'Xúc xích Đức nướng (Hoàn tiền do hết món)',
      isCombo: false,
      gross: 32000,
      status: 'refunded',
      time: '31/10/2026 14:10',
    },
  ]

  return orders.map((o, idx) => ({
    orderId: `FNB-${store.storeCode}-${4210 + idx}`,
    storeId: store.storeId,
    storeName: store.storeName,
    deviceCode: `PC-0${(idx % 6) + 1}`,
    accountCode: o.code,
    customerName: o.name,
    itemsSummary: o.items,
    isCombo: o.isCombo,
    grossAmountVND: o.gross,
    // Strictly exclude cancelled or refunded orders from net F&B revenue
    netRevenueVND: o.status === 'completed' ? o.gross : 0,
    orderStatus: o.status,
    createdAt: o.time,
  }))
}

export function generateStoreWalletDeposits(
  store: StoreRevenueRecord,
): StoreDepositTransactionRecord[] {
  const rows: Array<{
    code: string
    name: string
    channel: StoreDepositTransactionRecord['channel']
    txType: StoreDepositTransactionRecord['txType']
    gross: number
    statusLabel: string
    counted: boolean
    time: string
  }> = [
    {
      code: 'KH001234',
      name: 'Nguyễn Minh Anh',
      channel: 'QR Chuyển khoản ngân hàng',
      txType: 'real_money_deposit',
      gross: 500000,
      statusLabel: 'Thành công (Tiền thật)',
      counted: true,
      time: '31/10/2026 19:05',
    },
    {
      code: 'KH001235',
      name: 'Trần Hoàng Nam',
      channel: 'Quầy thu ngân POS',
      txType: 'real_money_deposit',
      gross: 200000,
      statusLabel: 'Thành công (Tiền thật)',
      counted: true,
      time: '31/10/2026 18:12',
    },
    {
      code: 'KH001237',
      name: 'Phạm Quang Huy',
      channel: 'Kiosk tự phục vụ',
      txType: 'real_money_deposit',
      gross: 300000,
      statusLabel: 'Thành công (Tiền thật)',
      counted: true,
      time: '31/10/2026 17:04',
    },
    {
      code: 'KH001238',
      name: 'Đặng Thu Hà',
      channel: 'Quầy thu ngân POS',
      txType: 'promo_bonus',
      gross: 50000,
      statusLabel: 'Điểm thưởng khuyến mãi (Loại trừ)',
      counted: false,
      time: '31/10/2026 16:40',
    },
    {
      code: 'KH001240',
      name: 'Lê Tuấn Kiệt',
      channel: 'Chuyển ví nội bộ',
      txType: 'wallet_transfer',
      gross: 150000,
      statusLabel: 'Chuyển ví nội bộ (Loại trừ)',
      counted: false,
      time: '31/10/2026 15:25',
    },
    {
      code: 'KH001242',
      name: 'Hoàng Gia Bảo',
      channel: 'QR Chuyển khoản ngân hàng',
      txType: 'failed_deposit',
      gross: 200000,
      statusLabel: 'Giao dịch lỗi / Hết hạn QR (Loại trừ)',
      counted: false,
      time: '31/10/2026 14:02',
    },
  ]

  return rows.map((r, idx) => ({
    txId: `DEP-${store.storeCode}-${9100 + idx}`,
    storeId: store.storeId,
    storeName: store.storeName,
    accountCode: r.code,
    customerName: r.name,
    channel: r.channel,
    txType: r.txType,
    grossAmountVND: r.gross,
    recognizedDepositVND: r.counted ? r.gross : 0,
    statusLabel: r.statusLabel,
    countedInDepositKPI: r.counted,
    timestamp: r.time,
  }))
}
