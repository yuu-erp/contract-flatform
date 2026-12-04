import { STORE_RECORDS } from './growth-mock-data'

export type LoyaltyWalletTab = 'overview' | 'main_wallet' | 'reward_wallet'

export interface LoyaltyTrendPoint {
  label: string
  dateFull: string
  depositVND: number // in Millions VND for chart scale (e.g. 128.75M total -> daily points)
  prevDepositVND: number
  spendVND: number
  prevSpendVND: number
  mainBalanceVND: number
  issuedPoints: number
  prevIssuedPoints: number
  redeemedPoints: number
  prevRedeemedPoints: number
  rewardBalancePoints: number
  activeUsersCurrent: number
  activeUsersPrev: number
}

export interface StoreLoyaltyRecord {
  storeId: string
  rank: number
  storeCode: string
  storeName: string
  region: string
  address: string
  manager: string
  depositVND: number
  mainSpendVND: number
  pointsIssued: number
  pointsRedeemed: number
  activeAccounts: number
  totalTransactions: number
  lastTransactionAt: string
}

export interface WalletTransactionRecord {
  id: string
  txCode: string
  accountCode: string
  customerName: string
  storeName: string
  walletType: 'main' | 'reward'
  category:
    | 'Giờ chơi'
    | 'Đồ ăn'
    | 'Đồ uống'
    | 'Nạp ví'
    | 'Đổi điểm'
    | 'Dịch vụ khác'
    | 'Thanh toán'
    | 'Hoàn tiền'
    | 'Thưởng chiến dịch'
  amountVND: number
  pointsDelta: number
  timestamp: string
  sourceSystem: 'BootROM' | 'Launcher' | 'Loyalty' | 'Ordering'
}

export interface MemberWalletAccount {
  id: string
  rank: number
  accountCode: string
  customerName: string
  homeStore: string
  region: string
  mainBalanceVND: number
  rewardPoints: number
  totalTransactions: number
  lastTransactionAt: string
}

export interface ExpirationBucket {
  groupLabel: string
  validPoints: number
  expiring30dPoints: number
  expiredPoints: number
}

export const LOYALTY_DAILY_SERIES: LoyaltyTrendPoint[] = [
  {
    label: '01/10',
    dateFull: '01/10/2026',
    depositVND: 5400000,
    prevDepositVND: 4800000,
    spendVND: 4600000,
    prevSpendVND: 4100000,
    mainBalanceVND: 11200000,
    issuedPoints: 110000,
    prevIssuedPoints: 95000,
    redeemedPoints: 76000,
    prevRedeemedPoints: 68000,
    rewardBalancePoints: 410000,
    activeUsersCurrent: 105000,
    activeUsersPrev: 82000,
  },
  {
    label: '03/10',
    dateFull: '03/10/2026',
    depositVND: 7200000,
    prevDepositVND: 6400000,
    spendVND: 5800000,
    prevSpendVND: 5200000,
    mainBalanceVND: 12100000,
    issuedPoints: 145000,
    prevIssuedPoints: 125000,
    redeemedPoints: 98000,
    prevRedeemedPoints: 86000,
    rewardBalancePoints: 445000,
    activeUsersCurrent: 138000,
    activeUsersPrev: 109000,
  },
  {
    label: '05/10',
    dateFull: '05/10/2026',
    depositVND: 9800000,
    prevDepositVND: 8500000,
    spendVND: 7400000,
    prevSpendVND: 6600000,
    mainBalanceVND: 13400000,
    issuedPoints: 192000,
    prevIssuedPoints: 165000,
    redeemedPoints: 124000,
    prevRedeemedPoints: 108000,
    rewardBalancePoints: 490000,
    activeUsersCurrent: 165000,
    activeUsersPrev: 128000,
  },
  {
    label: '08/10',
    dateFull: '08/10/2026',
    depositVND: 8600000,
    prevDepositVND: 7700000,
    spendVND: 6900000,
    prevSpendVND: 6100000,
    mainBalanceVND: 12800000,
    issuedPoints: 178000,
    prevIssuedPoints: 152000,
    redeemedPoints: 118000,
    prevRedeemedPoints: 102000,
    rewardBalancePoints: 472000,
    activeUsersCurrent: 152000,
    activeUsersPrev: 121000,
  },
  {
    label: '10/10',
    dateFull: '10/10/2026',
    depositVND: 10900000,
    prevDepositVND: 9400000,
    spendVND: 8500000,
    prevSpendVND: 7500000,
    mainBalanceVND: 14600000,
    issuedPoints: 225000,
    prevIssuedPoints: 194000,
    redeemedPoints: 152000,
    prevRedeemedPoints: 134000,
    rewardBalancePoints: 535000,
    activeUsersCurrent: 194000,
    activeUsersPrev: 148000,
  },
  {
    label: '13/10',
    dateFull: '13/10/2026',
    depositVND: 11500000,
    prevDepositVND: 10100000,
    spendVND: 9100000,
    prevSpendVND: 8100000,
    mainBalanceVND: 15200000,
    issuedPoints: 210000,
    prevIssuedPoints: 182000,
    redeemedPoints: 146000,
    prevRedeemedPoints: 128000,
    rewardBalancePoints: 560000,
    activeUsersCurrent: 186000,
    activeUsersPrev: 142000,
  },
  {
    label: '15/10',
    dateFull: '15/10/2026',
    depositVND: 12200000,
    prevDepositVND: 10600000,
    spendVND: 9600000,
    prevSpendVND: 8400000,
    mainBalanceVND: 15900000,
    issuedPoints: 248000,
    prevIssuedPoints: 212000,
    redeemedPoints: 168000,
    prevRedeemedPoints: 145000,
    rewardBalancePoints: 595000,
    activeUsersCurrent: 224000,
    activeUsersPrev: 169000,
  },
  {
    label: '18/10',
    dateFull: '18/10/2026',
    depositVND: 11400000,
    prevDepositVND: 9900000,
    spendVND: 9200000,
    prevSpendVND: 8000000,
    mainBalanceVND: 15400000,
    issuedPoints: 232000,
    prevIssuedPoints: 198000,
    redeemedPoints: 160000,
    prevRedeemedPoints: 138000,
    rewardBalancePoints: 580000,
    activeUsersCurrent: 212000,
    activeUsersPrev: 162000,
  },
  {
    label: '20/10',
    dateFull: '20/10/2026',
    depositVND: 13100000,
    prevDepositVND: 11400000,
    spendVND: 10400000,
    prevSpendVND: 9100000,
    mainBalanceVND: 16500000,
    issuedPoints: 265000,
    prevIssuedPoints: 228000,
    redeemedPoints: 184000,
    prevRedeemedPoints: 158000,
    rewardBalancePoints: 630000,
    activeUsersCurrent: 248000,
    activeUsersPrev: 188000,
  },
  {
    label: '23/10',
    dateFull: '23/10/2026',
    depositVND: 11900000,
    prevDepositVND: 10300000,
    spendVND: 9800000,
    prevSpendVND: 8600000,
    mainBalanceVND: 16100000,
    issuedPoints: 242000,
    prevIssuedPoints: 208000,
    redeemedPoints: 172000,
    prevRedeemedPoints: 149000,
    rewardBalancePoints: 615000,
    activeUsersCurrent: 236000,
    activeUsersPrev: 179000,
  },
  {
    label: '25/10',
    dateFull: '25/10/2026',
    depositVND: 12800000,
    prevDepositVND: 11200000,
    spendVND: 10800000,
    prevSpendVND: 9500000,
    mainBalanceVND: 17300000,
    issuedPoints: 268000,
    prevIssuedPoints: 230000,
    redeemedPoints: 192000,
    prevRedeemedPoints: 166000,
    rewardBalancePoints: 675000,
    activeUsersCurrent: 264000,
    activeUsersPrev: 204000,
  },
  {
    label: '30/10',
    dateFull: '30/10/2026',
    depositVND: 13950000,
    prevDepositVND: 12100000,
    spendVND: 11930000,
    prevSpendVND: 10400000,
    mainBalanceVND: 18240000,
    issuedPoints: 295000,
    prevIssuedPoints: 254000,
    redeemedPoints: 210000,
    prevRedeemedPoints: 182000,
    rewardBalancePoints: 720000,
    activeUsersCurrent: 285770,
    activeUsersPrev: 221000,
  },
]

export const STORE_LOYALTY_RECORDS: StoreLoyaltyRecord[] = STORE_RECORDS.map((s) => {
  const weight = s.totalMachines / 1242 // relative weight across sample stores
  const depositVND = Math.round(128750000 * weight * 0.85)
  const mainSpendVND = Math.round(depositVND * 0.935)
  const pointsIssued = Math.round(2540000 * weight * 0.85)
  const pointsRedeemed = Math.round(pointsIssued * 0.716)
  const activeAccounts = Math.round(12580 * weight * 0.85)
  return {
    storeId: s.id,
    rank: s.rank,
    storeCode: `VVP-${String(s.rank).padStart(3, '0')}`,
    storeName: s.name,
    region: s.region,
    address: s.address,
    manager: s.manager,
    depositVND,
    mainSpendVND,
    pointsIssued,
    pointsRedeemed,
    activeAccounts,
    totalTransactions: Math.round(activeAccounts * 6.8),
    lastTransactionAt: s.lastActiveAt,
  }
})

export const MEMBER_WALLET_RECORDS: MemberWalletAccount[] = [
  {
    id: 'mem-1',
    rank: 1,
    accountCode: 'KH001234',
    customerName: 'Nguyễn Minh Anh',
    homeStore: 'Game Zone Nguyễn Huệ',
    region: 'TP. Hồ Chí Minh',
    mainBalanceVND: 1250000,
    rewardPoints: 12500,
    totalTransactions: 48,
    lastTransactionAt: '30/10/2026 14:32',
  },
  {
    id: 'mem-2',
    rank: 2,
    accountCode: 'KH001235',
    customerName: 'Trần Hoàng Nam',
    homeStore: 'Cyber Hub Quận 1',
    region: 'TP. Hồ Chí Minh',
    mainBalanceVND: 320000,
    rewardPoints: 5680,
    totalTransactions: 12,
    lastTransactionAt: '30/10/2026 12:15',
  },
  {
    id: 'mem-3',
    rank: 3,
    accountCode: 'KH001236',
    customerName: 'Lê Thị Mai',
    homeStore: 'Play Garden Thảo Điền',
    region: 'TP. Thủ Đức',
    mainBalanceVND: 0,
    rewardPoints: 2300,
    totalTransactions: 5,
    lastTransactionAt: '29/10/2026 20:41',
  },
  {
    id: 'mem-4',
    rank: 4,
    accountCode: 'KH001237',
    customerName: 'Phạm Quang Huy',
    homeStore: 'VVP Gaming Center Cầu Giấy',
    region: 'Hà Nội',
    mainBalanceVND: 560000,
    rewardPoints: 18400,
    totalTransactions: 31,
    lastTransactionAt: '29/10/2026 19:20',
  },
  {
    id: 'mem-5',
    rank: 5,
    accountCode: 'KH001238',
    customerName: 'Đặng Thu Hà',
    homeStore: 'Cyber World Đà Nẵng',
    region: 'Đà Nẵng',
    mainBalanceVND: 2180000,
    rewardPoints: 0,
    totalTransactions: 76,
    lastTransactionAt: '29/10/2026 18:03',
  },
  {
    id: 'mem-6',
    rank: 6,
    accountCode: 'KH001239',
    customerName: 'Hoàng Gia Bảo',
    homeStore: 'VVP Esports Arena Đống Đa',
    region: 'Hà Nội',
    mainBalanceVND: 890000,
    rewardPoints: 9400,
    totalTransactions: 29,
    lastTransactionAt: '30/10/2026 14:18',
  },
  {
    id: 'mem-7',
    rank: 7,
    accountCode: 'KH001240',
    customerName: 'Vũ Tuấn Kiệt',
    homeStore: 'Harbor Pro Gaming Lê Chân',
    region: 'Hải Phòng',
    mainBalanceVND: 450000,
    rewardPoints: 6200,
    totalTransactions: 19,
    lastTransactionAt: '30/10/2026 13:40',
  },
]

export const BASE_EXPIRATION_BUCKETS: ExpirationBucket[] = [
  {
    groupLabel: 'Trong 7 ngày',
    validPoints: 62000,
    expiring30dPoints: 0,
    expiredPoints: 0,
  },
  {
    groupLabel: '8 - 30 ngày',
    validPoints: 48000,
    expiring30dPoints: 26000,
    expiredPoints: 0,
  },
  {
    groupLabel: '31 - 90 ngày',
    validPoints: 44000,
    expiring30dPoints: 31000,
    expiredPoints: 0,
  },
  {
    groupLabel: '91 - 180 ngày',
    validPoints: 25000,
    expiring30dPoints: 34000,
    expiredPoints: 0,
  },
  {
    groupLabel: 'Trên 180 ngày',
    validPoints: 62000,
    expiring30dPoints: 0,
    expiredPoints: 38000,
  },
]

export function generateStoreTransactions(store: StoreLoyaltyRecord): WalletTransactionRecord[] {
  const customers = [
    { code: 'KH001234', name: 'Nguyễn Minh Anh' },
    { code: 'KH001235', name: 'Trần Hoàng Nam' },
    { code: 'KH001236', name: 'Lê Thị Mai' },
    { code: 'KH001237', name: 'Phạm Quang Huy' },
    { code: 'KH001238', name: 'Đặng Thu Hà' },
    { code: 'KH001239', name: 'Hoàng Gia Bảo' },
  ]
  const templates: Array<{
    walletType: 'main' | 'reward'
    category: WalletTransactionRecord['category']
    amountVND: number
    pointsDelta: number
    sourceSystem: WalletTransactionRecord['sourceSystem']
    time: string
  }> = [
    {
      walletType: 'main',
      category: 'Nạp ví',
      amountVND: 200000,
      pointsDelta: 2000,
      sourceSystem: 'BootROM',
      time: '30/10/2026 14:32',
    },
    {
      walletType: 'main',
      category: 'Giờ chơi',
      amountVND: -65000,
      pointsDelta: 650,
      sourceSystem: 'Launcher',
      time: '30/10/2026 14:10',
    },
    {
      walletType: 'reward',
      category: 'Đổi điểm',
      amountVND: 0,
      pointsDelta: -1500,
      sourceSystem: 'Loyalty',
      time: '30/10/2026 13:45',
    },
    {
      walletType: 'main',
      category: 'Đồ ăn',
      amountVND: -55000,
      pointsDelta: 550,
      sourceSystem: 'Ordering',
      time: '30/10/2026 13:18',
    },
    {
      walletType: 'reward',
      category: 'Đồ uống',
      amountVND: 0,
      pointsDelta: -800,
      sourceSystem: 'Ordering',
      time: '30/10/2026 12:50',
    },
    {
      walletType: 'main',
      category: 'Nạp ví',
      amountVND: 500000,
      pointsDelta: 5000,
      sourceSystem: 'BootROM',
      time: '30/10/2026 12:05',
    },
    {
      walletType: 'main',
      category: 'Dịch vụ khác',
      amountVND: -40000,
      pointsDelta: 400,
      sourceSystem: 'Launcher',
      time: '30/10/2026 11:30',
    },
    {
      walletType: 'reward',
      category: 'Giờ chơi',
      amountVND: 0,
      pointsDelta: -2500,
      sourceSystem: 'Loyalty',
      time: '30/10/2026 10:42',
    },
  ]

  return templates.map((tpl, idx) => {
    const cust = customers[idx % customers.length]
    return {
      id: `${store.storeId}-tx-${idx + 1}`,
      txCode: `TX-${store.rank}${String(idx + 101)}`,
      accountCode: cust.code,
      customerName: cust.name,
      storeName: store.storeName,
      walletType: tpl.walletType,
      category: tpl.category,
      amountVND: tpl.amountVND,
      pointsDelta: tpl.pointsDelta,
      timestamp: tpl.time,
      sourceSystem: tpl.sourceSystem,
    }
  })
}
