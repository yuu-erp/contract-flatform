export type GrowthScope = 'system' | 'region' | 'store'
export type GrowthTimeframe = 'today' | '7d' | '30d' | 'all' | 'custom'
export type ChartGranularity = 'day' | 'week' | 'month'

export interface DeviceRecord {
  id: string
  code: string
  zone: string
  status: 'occupied' | 'online_idle' | 'offline'
  cpuGpu: string
  utilizationPct: number
  usageHours30d: number
  sessions30d: number
  avgSessionMin: number
  lastActive: string
}

export interface StoreRecord {
  id: string
  rank: number
  name: string
  region: string
  address: string
  manager: string
  totalMachines: number
  activeMachines30d: number
  occupiedMachines: number
  onlineIdleMachines: number
  offlineMachines: number
  utilizationPct: number
  totalUsageHours: number
  availableIdleHours: number
  totalSessions: number
  avgSessionMinutes: number
  peakConcurrent: number
  machineNetChange: number
  lastActiveAt: string
  active30d: boolean
  isNewStore: boolean
  growthPct: number
}

export interface TrendPoint {
  label: string
  dateFull: string
  totalStores: number
  prevTotalStores: number
  newStores: number
  churnedStores: number
  totalMachines: number
  prevTotalMachines: number
  newMachines: number
  removedMachines: number
  dailyUsageHours: number
  weekdayHours: number
  weekendHours: number
}

export const REGIONS = [
  'Tất cả khu vực',
  'TP. Hồ Chí Minh',
  'TP. Thủ Đức',
  'Hà Nội',
  'Đà Nẵng',
  'Hải Phòng',
  'Cần Thơ',
] as const

export const TIMEFRAME_LABELS: Record<GrowthTimeframe, { label: string; compareLabel: string; daysFactor: number }> = {
  today: {
    label: 'Hôm nay',
    compareLabel: 'So với hôm qua',
    daysFactor: 1 / 30,
  },
  '7d': {
    label: '7 ngày',
    compareLabel: 'So với 7 ngày trước',
    daysFactor: 7 / 30,
  },
  '30d': {
    label: '30 ngày',
    compareLabel: 'So với 30 ngày trước',
    daysFactor: 1,
  },
  all: {
    label: 'Tất cả',
    compareLabel: 'So với kỳ liền trước',
    daysFactor: 1,
  },
  custom: {
    label: '01/10 - 30/10',
    compareLabel: 'So với kỳ trước',
    daysFactor: 1,
  },
}

export const STORE_RECORDS: StoreRecord[] = [
  {
    id: 'store-1',
    rank: 1,
    name: 'Game Zone Nguyễn Huệ',
    region: 'TP. Hồ Chí Minh',
    address: '88 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
    manager: 'Trần Minh Quân',
    totalMachines: 120,
    activeMachines30d: 112,
    occupiedMachines: 78,
    onlineIdleMachines: 8,
    offlineMachines: 34,
    utilizationPct: 72.3,
    totalUsageHours: 18420,
    availableIdleHours: 7057,
    totalSessions: 35800,
    avgSessionMinutes: 31,
    peakConcurrent: 108,
    machineNetChange: 8,
    lastActiveAt: '30/10/2026 14:32',
    active30d: true,
    isNewStore: false,
    growthPct: 14.2,
  },
  {
    id: 'store-2',
    rank: 2,
    name: 'Cyber Hub Quận 1',
    region: 'TP. Hồ Chí Minh',
    address: '145 Lê Thị Riêng, Quận 1, TP. Hồ Chí Minh',
    manager: 'Lê Hoàng Nam',
    totalMachines: 98,
    activeMachines30d: 90,
    occupiedMachines: 61,
    onlineIdleMachines: 6,
    offlineMachines: 31,
    utilizationPct: 68.1,
    totalUsageHours: 14520,
    availableIdleHours: 6801,
    totalSessions: 28100,
    avgSessionMinutes: 31,
    peakConcurrent: 88,
    machineNetChange: 6,
    lastActiveAt: '30/10/2026 13:18',
    active30d: true,
    isNewStore: false,
    growthPct: 11.8,
  },
  {
    id: 'store-3',
    rank: 3,
    name: 'Play Garden Thảo Điền',
    region: 'TP. Thủ Đức',
    address: '24 Xuân Thủy, Thảo Điền, TP. Thủ Đức',
    manager: 'Phạm Gia Huy',
    totalMachines: 64,
    activeMachines30d: 58,
    occupiedMachines: 36,
    onlineIdleMachines: 4,
    offlineMachines: 24,
    utilizationPct: 61.2,
    totalUsageHours: 9850,
    availableIdleHours: 6244,
    totalSessions: 19200,
    avgSessionMinutes: 31,
    peakConcurrent: 54,
    machineNetChange: 4,
    lastActiveAt: '30/10/2026 12:05',
    active30d: true,
    isNewStore: true,
    growthPct: 10.5,
  },
  {
    id: 'store-4',
    rank: 4,
    name: 'VVP Gaming Center Cầu Giấy',
    region: 'Hà Nội',
    address: '112 Cầu Giấy, Quận Cầu Giấy, Hà Nội',
    manager: 'Nguyễn Đức Anh',
    totalMachines: 156,
    activeMachines30d: 142,
    occupiedMachines: 104,
    onlineIdleMachines: 9,
    offlineMachines: 43,
    utilizationPct: 74.6,
    totalUsageHours: 26380,
    availableIdleHours: 8981,
    totalSessions: 49600,
    avgSessionMinutes: 32,
    peakConcurrent: 139,
    machineNetChange: 12,
    lastActiveAt: '30/10/2026 14:50',
    active30d: true,
    isNewStore: false,
    growthPct: 16.4,
  },
  {
    id: 'store-5',
    rank: 5,
    name: 'Cyber World Đà Nẵng',
    region: 'Đà Nẵng',
    address: '56 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
    manager: 'Võ Thanh Tùng',
    totalMachines: 82,
    activeMachines30d: 70,
    occupiedMachines: 42,
    onlineIdleMachines: 5,
    offlineMachines: 35,
    utilizationPct: 58.9,
    totalUsageHours: 11240,
    availableIdleHours: 7843,
    totalSessions: 21400,
    avgSessionMinutes: 31,
    peakConcurrent: 66,
    machineNetChange: -3,
    lastActiveAt: '29/10/2026 23:12',
    active30d: true,
    isNewStore: false,
    growthPct: -3.5,
  },
  {
    id: 'store-6',
    rank: 6,
    name: 'VVP Esports Arena Đống Đa',
    region: 'Hà Nội',
    address: '79 Tây Sơn, Quận Đống Đa, Hà Nội',
    manager: 'Đỗ Tuấn Kiệt',
    totalMachines: 140,
    activeMachines30d: 128,
    occupiedMachines: 89,
    onlineIdleMachines: 7,
    offlineMachines: 44,
    utilizationPct: 70.4,
    totalUsageHours: 21860,
    availableIdleHours: 9191,
    totalSessions: 41200,
    avgSessionMinutes: 32,
    peakConcurrent: 122,
    machineNetChange: 10,
    lastActiveAt: '30/10/2026 14:44',
    active30d: true,
    isNewStore: false,
    growthPct: 13.1,
  },
  {
    id: 'store-7',
    rank: 7,
    name: 'Nova Cyber Gò Vấp',
    region: 'TP. Hồ Chí Minh',
    address: '310 Quang Trung, Quận Gò Vấp, TP. Hồ Chí Minh',
    manager: 'Bùi Quốc Bảo',
    totalMachines: 110,
    activeMachines30d: 96,
    occupiedMachines: 64,
    onlineIdleMachines: 6,
    offlineMachines: 40,
    utilizationPct: 65.8,
    totalUsageHours: 16490,
    availableIdleHours: 8570,
    totalSessions: 31900,
    avgSessionMinutes: 31,
    peakConcurrent: 92,
    machineNetChange: 5,
    lastActiveAt: '30/10/2026 14:15',
    active30d: true,
    isNewStore: true,
    growthPct: 10.9,
  },
  {
    id: 'store-8',
    rank: 8,
    name: 'Harbor Pro Gaming Lê Chân',
    region: 'Hải Phòng',
    address: '198 Trần Nguyên Hãn, Lê Chân, Hải Phòng',
    manager: 'Hoàng Văn Khánh',
    totalMachines: 88,
    activeMachines30d: 79,
    occupiedMachines: 52,
    onlineIdleMachines: 5,
    offlineMachines: 31,
    utilizationPct: 66.2,
    totalUsageHours: 13180,
    availableIdleHours: 6729,
    totalSessions: 25600,
    avgSessionMinutes: 31,
    peakConcurrent: 74,
    machineNetChange: 7,
    lastActiveAt: '30/10/2026 13:52',
    active30d: true,
    isNewStore: false,
    growthPct: 12.6,
  },
  {
    id: 'store-9',
    rank: 9,
    name: 'Mekong Cyber Ninh Kiều',
    region: 'Cần Thơ',
    address: '42 đường 3/2, Quận Ninh Kiều, Cần Thơ',
    manager: 'Lý Thành Đạt',
    totalMachines: 76,
    activeMachines30d: 64,
    occupiedMachines: 35,
    onlineIdleMachines: 4,
    offlineMachines: 37,
    utilizationPct: 38.4,
    totalUsageHours: 8420,
    availableIdleHours: 13507,
    totalSessions: 16900,
    avgSessionMinutes: 30,
    peakConcurrent: 52,
    machineNetChange: -2,
    lastActiveAt: '29/10/2026 21:40',
    active30d: true,
    isNewStore: false,
    growthPct: -2.6,
  },
  {
    id: 'store-10',
    rank: 10,
    name: 'Skyline Gaming Bình Thạnh',
    region: 'TP. Hồ Chí Minh',
    address: '62 Điện Biên Phủ, Quận Bình Thạnh, TP. Hồ Chí Minh',
    manager: 'Đặng Quang Vinh',
    totalMachines: 132,
    activeMachines30d: 121,
    occupiedMachines: 84,
    onlineIdleMachines: 7,
    offlineMachines: 41,
    utilizationPct: 71.5,
    totalUsageHours: 20540,
    availableIdleHours: 8187,
    totalSessions: 39400,
    avgSessionMinutes: 31,
    peakConcurrent: 116,
    machineNetChange: 9,
    lastActiveAt: '30/10/2026 14:48',
    active30d: true,
    isNewStore: false,
    growthPct: 13.8,
  },
  {
    id: 'store-11',
    rank: 11,
    name: 'Alpha Station Thủ Đức',
    region: 'TP. Thủ Đức',
    address: '18 Võ Văn Ngân, TP. Thủ Đức',
    manager: 'Trịnh Hoài Phong',
    totalMachines: 72,
    activeMachines30d: 60,
    occupiedMachines: 31,
    onlineIdleMachines: 5,
    offlineMachines: 36,
    utilizationPct: 39.2,
    totalUsageHours: 7500,
    availableIdleHours: 11632,
    totalSessions: 14800,
    avgSessionMinutes: 30,
    peakConcurrent: 49,
    machineNetChange: -1,
    lastActiveAt: '29/10/2026 20:15',
    active30d: true,
    isNewStore: false,
    growthPct: -1.4,
  },
  {
    id: 'store-12',
    rank: 12,
    name: 'Victory Cyber Hoàng Mai',
    region: 'Hà Nội',
    address: '205 Giải Phóng, Quận Hoàng Mai, Hà Nội',
    manager: 'Vũ Minh Hiếu',
    totalMachines: 104,
    activeMachines30d: 94,
    occupiedMachines: 65,
    onlineIdleMachines: 6,
    offlineMachines: 33,
    utilizationPct: 67.8,
    totalUsageHours: 15920,
    availableIdleHours: 7560,
    totalSessions: 30600,
    avgSessionMinutes: 31,
    peakConcurrent: 89,
    machineNetChange: 6,
    lastActiveAt: '30/10/2026 14:10',
    active30d: true,
    isNewStore: true,
    growthPct: 11.2,
  },
]

export const DAILY_TREND_POINTS: TrendPoint[] = [
  {
    label: '01/10',
    dateFull: '01/10/2026',
    totalStores: 145,
    prevTotalStores: 134,
    newStores: 14,
    churnedStores: 3,
    totalMachines: 4620,
    prevTotalMachines: 4210,
    newMachines: 240,
    removedMachines: 42,
    dailyUsageHours: 10200,
    weekdayHours: 9800,
    weekendHours: 12400,
  },
  {
    label: '03/10',
    dateFull: '03/10/2026',
    totalStores: 168,
    prevTotalStores: 152,
    newStores: 11,
    churnedStores: 2,
    totalMachines: 5280,
    prevTotalMachines: 4820,
    newMachines: 190,
    removedMachines: 38,
    dailyUsageHours: 16400,
    weekdayHours: 14200,
    weekendHours: 18500,
  },
  {
    label: '05/10',
    dateFull: '05/10/2026',
    totalStores: 192,
    prevTotalStores: 175,
    newStores: 9,
    churnedStores: 2,
    totalMachines: 6120,
    prevTotalMachines: 5590,
    newMachines: 175,
    removedMachines: 30,
    dailyUsageHours: 18100,
    weekdayHours: 15600,
    weekendHours: 17200,
  },
  {
    label: '08/10',
    dateFull: '08/10/2026',
    totalStores: 215,
    prevTotalStores: 198,
    newStores: 10,
    churnedStores: 2,
    totalMachines: 6680,
    prevTotalMachines: 6120,
    newMachines: 160,
    removedMachines: 35,
    dailyUsageHours: 15900,
    weekdayHours: 14800,
    weekendHours: 19600,
  },
  {
    label: '10/10',
    dateFull: '10/10/2026',
    totalStores: 236,
    prevTotalStores: 218,
    newStores: 8,
    churnedStores: 1,
    totalMachines: 7340,
    prevTotalMachines: 6750,
    newMachines: 185,
    removedMachines: 28,
    dailyUsageHours: 19200,
    weekdayHours: 16900,
    weekendHours: 18400,
  },
  {
    label: '13/10',
    dateFull: '13/10/2026',
    totalStores: 254,
    prevTotalStores: 234,
    newStores: 9,
    churnedStores: 2,
    totalMachines: 7920,
    prevTotalMachines: 7280,
    newMachines: 195,
    removedMachines: 34,
    dailyUsageHours: 22800,
    weekdayHours: 18200,
    weekendHours: 22900,
  },
  {
    label: '15/10',
    dateFull: '15/10/2026',
    totalStores: 268,
    prevTotalStores: 248,
    newStores: 12,
    churnedStores: 3,
    totalMachines: 8450,
    prevTotalMachines: 7790,
    newMachines: 220,
    removedMachines: 45,
    dailyUsageHours: 20400,
    weekdayHours: 17600,
    weekendHours: 21200,
  },
  {
    label: '18/10',
    dateFull: '18/10/2026',
    totalStores: 272,
    prevTotalStores: 253,
    newStores: 8,
    churnedStores: 2,
    totalMachines: 8960,
    prevTotalMachines: 8240,
    newMachines: 170,
    removedMachines: 32,
    dailyUsageHours: 21900,
    weekdayHours: 19400,
    weekendHours: 23800,
  },
  {
    label: '20/10',
    dateFull: '20/10/2026',
    totalStores: 276,
    prevTotalStores: 258,
    newStores: 10,
    churnedStores: 2,
    totalMachines: 9380,
    prevTotalMachines: 8610,
    newMachines: 180,
    removedMachines: 29,
    dailyUsageHours: 25400,
    weekdayHours: 21500,
    weekendHours: 24900,
  },
  {
    label: '23/10',
    dateFull: '23/10/2026',
    totalStores: 280,
    prevTotalStores: 262,
    newStores: 11,
    churnedStores: 2,
    totalMachines: 9690,
    prevTotalMachines: 8920,
    newMachines: 190,
    removedMachines: 31,
    dailyUsageHours: 23800,
    weekdayHours: 20800,
    weekendHours: 23100,
  },
  {
    label: '25/10',
    dateFull: '25/10/2026',
    totalStores: 283,
    prevTotalStores: 265,
    newStores: 13,
    churnedStores: 3,
    totalMachines: 9910,
    prevTotalMachines: 9140,
    newMachines: 210,
    removedMachines: 36,
    dailyUsageHours: 25900,
    weekdayHours: 22400,
    weekendHours: 26200,
  },
  {
    label: '30/10',
    dateFull: '30/10/2026',
    totalStores: 286,
    prevTotalStores: 268,
    newStores: 15,
    churnedStores: 2,
    totalMachines: 10125,
    prevTotalMachines: 9305,
    newMachines: 235,
    removedMachines: 30,
    dailyUsageHours: 28600,
    weekdayHours: 24600,
    weekendHours: 27800,
  },
]

// 7 days (T2..CN) x 24 hours utilization % matrix (0..100)
export const HEATMAP_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const

export const BASE_HEATMAP_MATRIX: number[][] = [
  // T2
  [22, 18, 14, 12, 10, 12, 18, 28, 38, 46, 54, 62, 68, 72, 75, 78, 82, 86, 88, 84, 76, 62, 45, 32],
  // T3
  [20, 16, 12, 10, 10, 14, 20, 30, 40, 48, 56, 64, 70, 74, 76, 80, 84, 88, 90, 85, 74, 58, 42, 28],
  // T4
  [24, 18, 15, 12, 11, 15, 22, 32, 42, 50, 58, 66, 72, 76, 79, 83, 86, 90, 91, 86, 78, 64, 48, 34],
  // T5
  [25, 20, 16, 13, 12, 16, 24, 34, 45, 53, 61, 69, 75, 78, 82, 85, 89, 92, 93, 88, 80, 66, 50, 36],
  // T6
  [30, 24, 20, 16, 14, 18, 26, 38, 50, 60, 68, 76, 82, 86, 89, 92, 95, 97, 98, 94, 88, 78, 64, 48],
  // T7
  [42, 35, 28, 22, 18, 22, 32, 46, 60, 72, 80, 86, 90, 93, 95, 97, 98, 99, 99, 96, 92, 84, 70, 56],
  // CN
  [40, 32, 26, 20, 16, 20, 30, 44, 58, 70, 78, 84, 88, 91, 94, 96, 97, 98, 96, 92, 85, 74, 58, 42],
]

export function formatVNNumber(num: number): string {
  if (!Number.isFinite(num)) return '—'
  return Math.round(num).toLocaleString('vi-VN')
}

export function formatVNDecimal(num: number, decimals = 1): string {
  if (!Number.isFinite(num)) return '—'
  return num.toFixed(decimals).replace('.', ',')
}

export function generateStoreDevices(store: StoreRecord): DeviceRecord[] {
  const Zones = ['Zone A — Esports Pro', 'Zone B — VIP RTX 4080', 'Zone C — Standard Arena', 'Zone D — Couple / Stream']
  const Specs = [
    'i7-14700K • RTX 4070 Super • 32GB • 240Hz',
    'i9-14900K • RTX 4080 • 64GB • 360Hz',
    'i5-13600K • RTX 4060 Ti • 32GB • 240Hz',
    'i7-13700F • RTX 4070 • 32GB • 280Hz',
  ]
  const records: DeviceRecord[] = []
  const count = Math.min(store.totalMachines, 24)
  for (let i = 1; i <= count; i++) {
    const code = `PC-${String(i).padStart(3, '0')}`
    const status: DeviceRecord['status'] =
      i <= Math.round((store.occupiedMachines / store.totalMachines) * count)
        ? 'occupied'
        : i <= Math.round(((store.occupiedMachines + store.onlineIdleMachines) / store.totalMachines) * count)
          ? 'online_idle'
          : 'offline'
    const util =
      status === 'occupied'
        ? Math.min(96, Math.round(store.utilizationPct + (i % 7) * 2.4))
        : status === 'online_idle'
          ? Math.max(35, Math.round(store.utilizationPct - 14 + (i % 5) * 2))
          : Math.max(12, Math.round(store.utilizationPct - 38 + (i % 4) * 3))
    const hours = Math.round((util / 100) * 720 * 0.48)
    const sessions = Math.max(12, Math.round((hours * 60) / store.avgSessionMinutes))
    records.push({
      id: `${store.id}-dev-${i}`,
      code,
      zone: Zones[(i - 1) % Zones.length],
      status,
      cpuGpu: Specs[(i - 1) % Specs.length],
      utilizationPct: util,
      usageHours30d: hours,
      sessions30d: sessions,
      avgSessionMin: store.avgSessionMinutes + ((i % 3) - 1) * 2,
      lastActive: status === 'offline' ? '29/10/2026 22:15' : '30/10/2026 14:48',
    })
  }
  return records
}
