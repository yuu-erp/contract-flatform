export type TimeframeKey = 'today' | '7d' | '30d' | 'all'

/**
 * Period the chain is read for: a quick timeframe, or a date picked in the filter as
 * `custom:<fromDay>:<toDay>` (UTC day keys, see customTimeframe in contracts/chain-overview.ts).
 */
export type ChainTimeframe = TimeframeKey | `custom:${number}:${number}`

export interface TimeframeOption {
  key: TimeframeKey
  label: string
  dateRange: string
}

export const TIMEFRAME_OPTIONS: TimeframeOption[] = [
  { key: 'today', label: 'Hôm nay', dateRange: '27/10/2026 - 27/10/2026' },
  { key: '7d', label: '7 ngày gần nhất', dateRange: '21/10/2026 - 27/10/2026' },
  { key: '30d', label: '30 ngày gần nhất', dateRange: '02/10/2026 - 31/10/2026' },
  { key: 'all', label: 'Tất cả', dateRange: 'Từ lúc kinh doanh đến nay' },
]

export interface NavSectionItem {
  id: string
  label: string
  shortTitle: string
}

export const NAV_SECTIONS: NavSectionItem[] = [
  { id: 'sec-tongquan', label: 'Tổng quan', shortTitle: 'Tổng quan điều hành' },
  { id: 'sec-tangtruong', label: 'Tăng trưởng', shortTitle: 'Tăng trưởng hệ thống' },
  { id: 'sec-diemthuong', label: 'Điểm thưởng', shortTitle: 'Chương trình Điểm thưởng' },
  { id: 'sec-doanhthu', label: 'Doanh thu tiệm', shortTitle: 'Doanh thu tiệm' },
  { id: 'sec-chiendich', label: 'Chiến dịch', shortTitle: 'Chiến dịch & Khuyến mãi' },
  { id: 'sec-gameapp', label: 'Game & Ứng dụng', shortTitle: 'Game & Ứng dụng' },
  { id: 'sec-fnb', label: 'Dịch vụ F&B', shortTitle: 'Dịch vụ F&B' },
  { id: 'sec-kythuat', label: 'Kỹ thuật', shortTitle: 'Vận hành & Hỗ trợ Kỹ thuật' },
  { id: 'sec-lichsu', label: 'Lịch sử', shortTitle: 'Tra cứu hoạt động và giao dịch trên hệ thống' },
]

export interface GrowthTrendPoint {
  dateLabel: string
  tiemVal: number
  mayVal: number
  yTiem: number
  yMay: number
}

export interface DashboardSnapshot {
  overview: {
    totalBranches: string
    branchGrowth: string
    branchCompareLabel: string
    totalMachines: string
    machineGrowth: string
    machineCompareLabel: string
    loyaltyPoints: string
    loyaltyUnit: string
    loyaltyGrowth: string
    loyaltyCompareLabel: string
    totalRevenue: string
    revenueUnit: string
    revenueGrowth: string
    revenueCompareLabel: string
  }
  growth: {
    branchGrowthRate: string
    newBranchesText: string
    machineGrowthRate: string
    newMachinesCount: string
    newMachinesSuffix: string
    trendPoints: GrowthTrendPoint[]
    topLocations: Array<{
      name: string
      summary: string
      growth: string
    }>
  }
  loyalty: {
    issuedPoints: string
    redeemedPoints: string
    remainingPoints: string
    redemptionRate: string
    redemptionPercentNumber: number
    remainingPercentNumber: number
    totalIssuedExact: string
    targetComparison: string
  }
  revenue: {
    totalRevenue: string
    topBarPercent: string
    bottomBarPercent: string
    machineRental: { amount: string; percent: string }
    fnbService: { amount: string; percent: string }
    otherService: { amount: string; percent: string }
  }
  campaigns: {
    totalCampaigns: string
    bannerImpressions: string
    ctr: string
    ctrComparison: string
    machinesReached: string
    reachRateText: string
    conversionRate: string
  }
  games: {
    fpsShare: string
    mobaShare: string
    otherShare: string
    topGames: Array<{
      rank: number
      name: string
      share: number
    }>
  }
}

const DEFAULT_TREND_POINTS: GrowthTrendPoint[] = [
  { dateLabel: '15/09', tiemVal: 68, mayVal: 42, yTiem: 138, yMay: 149 },
  { dateLabel: '20/09', tiemVal: 132, mayVal: 84, yTiem: 112, yMay: 132 },
  { dateLabel: '25/09', tiemVal: 184, mayVal: 108, yTiem: 91, yMay: 121 },
  { dateLabel: '30/09', tiemVal: 226, mayVal: 145, yTiem: 73, yMay: 106 },
  { dateLabel: '05/10', tiemVal: 292, mayVal: 205, yTiem: 46, yMay: 82 },
  { dateLabel: 'Hôm nay', tiemVal: 356, mayVal: 258, yTiem: 20, yMay: 60 },
]

export const DASHBOARD_DATA_BY_TIMEFRAME: Record<TimeframeKey, DashboardSnapshot> = {
  '30d': {
    overview: {
      totalBranches: '286',
      branchGrowth: '+6,4%',
      branchCompareLabel: 'so với tháng trước',
      totalMachines: '10.125',
      machineGrowth: '+8,8%',
      machineCompareLabel: 'so với tháng trước',
      loyaltyPoints: '22,8',
      loyaltyUnit: 'tỷ',
      loyaltyGrowth: '+11,2%',
      loyaltyCompareLabel: 'so với tháng trước',
      totalRevenue: '19,4',
      revenueUnit: 'tỷ',
      revenueGrowth: '+8,7%',
      revenueCompareLabel: 'so với tháng trước',
    },
    growth: {
      branchGrowthRate: '+8,4%',
      newBranchesText: '+22 tiệm mới',
      machineGrowthRate: '+8,7%',
      newMachinesCount: '+814',
      newMachinesSuffix: 'máy được cài đặt',
      trendPoints: DEFAULT_TREND_POINTS,
      topLocations: [
        { name: 'TP. Hồ Chí Minh', summary: '+38 tiệm • +620 máy', growth: '+12,8%' },
        { name: 'Hà Nội & Vùng phụ cận', summary: '+22 tiệm • +340 máy', growth: '+9,5%' },
        { name: 'Hải Phòng', summary: '+12 tiệm • +220 máy', growth: '+8,1%' },
      ],
    },
    loyalty: {
      issuedPoints: '168,4',
      redeemedPoints: '112,7',
      remainingPoints: '55,7',
      redemptionRate: '66,9%',
      redemptionPercentNumber: 66.9,
      remainingPercentNumber: 33.1,
      totalIssuedExact: '168.400.000 điểm',
      targetComparison: 'Vượt 8,9% so với tháng trước',
    },
    revenue: {
      totalRevenue: '19,4',
      topBarPercent: '29%',
      bottomBarPercent: '71%',
      machineRental: { amount: '13,92', percent: '71,6%' },
      fnbService: { amount: '4,35', percent: '22,4%' },
      otherService: { amount: '1,13', percent: '6,0%' },
    },
    campaigns: {
      totalCampaigns: '12',
      bannerImpressions: '5,82',
      ctr: '3,8%',
      ctrComparison: 'Cao hơn TB ngành 1,5%',
      machinesReached: '8.740',
      reachRateText: 'Độ phủ trong hệ thống 86,2%',
      conversionRate: '78,4%',
    },
    games: {
      fpsShare: '34,2%',
      mobaShare: '38,0%',
      otherShare: '27,8%',
      topGames: [
        { rank: 1, name: '1. Valorant (Riot Games)', share: 41 },
        { rank: 2, name: '2. League of Legends (Riot Games)', share: 38 },
        { rank: 3, name: '3. CS2 / FC Online (Valve / Nexon)', share: 21 },
      ],
    },
  },
  today: {
    overview: {
      totalBranches: '286',
      branchGrowth: '+0,7%',
      branchCompareLabel: 'so với hôm qua',
      totalMachines: '10.125',
      machineGrowth: '+0,9%',
      machineCompareLabel: 'so với hôm qua',
      loyaltyPoints: '0,84',
      loyaltyUnit: 'tỷ',
      loyaltyGrowth: '+9,4%',
      loyaltyCompareLabel: 'so với hôm qua',
      totalRevenue: '0,71',
      revenueUnit: 'tỷ',
      revenueGrowth: '+8,2%',
      revenueCompareLabel: 'so với hôm qua',
    },
    growth: {
      branchGrowthRate: '+0,7%',
      newBranchesText: '+2 tiệm mới',
      machineGrowthRate: '+0,9%',
      newMachinesCount: '+92',
      newMachinesSuffix: 'máy được cài đặt',
      trendPoints: DEFAULT_TREND_POINTS,
      topLocations: [
        { name: 'TP. Hồ Chí Minh', summary: '+1 tiệm • +45 máy', growth: '+1,4%' },
        { name: 'Hà Nội & Vùng phụ cận', summary: '+1 tiệm • +32 máy', growth: '+1,1%' },
        { name: 'Hải Phòng', summary: '+0 tiệm • +15 máy', growth: '+0,8%' },
      ],
    },
    loyalty: {
      issuedPoints: '6,2',
      redeemedPoints: '4,3',
      remainingPoints: '55,7',
      redemptionRate: '69,4%',
      redemptionPercentNumber: 69.4,
      remainingPercentNumber: 30.6,
      totalIssuedExact: '6.200.000 điểm',
      targetComparison: 'Vượt 9,4% so với hôm qua',
    },
    revenue: {
      totalRevenue: '0,71',
      topBarPercent: '28%',
      bottomBarPercent: '72%',
      machineRental: { amount: '0,51', percent: '71,8%' },
      fnbService: { amount: '0,16', percent: '22,5%' },
      otherService: { amount: '0,04', percent: '5,7%' },
    },
    campaigns: {
      totalCampaigns: '8',
      bannerImpressions: '0,21',
      ctr: '4,1%',
      ctrComparison: 'Cao hơn TB ngành 1,8%',
      machinesReached: '8.920',
      reachRateText: 'Độ phủ trong hệ thống 88,1%',
      conversionRate: '79,4%',
    },
    games: {
      fpsShare: '35,4%',
      mobaShare: '37,6%',
      otherShare: '27,0%',
      topGames: [
        { rank: 1, name: '1. Valorant (Riot Games)', share: 43 },
        { rank: 2, name: '2. League of Legends (Riot Games)', share: 37 },
        { rank: 3, name: '3. CS2 / FC Online (Valve / Nexon)', share: 20 },
      ],
    },
  },
  '7d': {
    overview: {
      totalBranches: '286',
      branchGrowth: '+2,5%',
      branchCompareLabel: 'so với tuần trước',
      totalMachines: '10.125',
      machineGrowth: '+3,4%',
      machineCompareLabel: 'so với tuần trước',
      loyaltyPoints: '5,62',
      loyaltyUnit: 'tỷ',
      loyaltyGrowth: '+10,4%',
      loyaltyCompareLabel: 'so với tuần trước',
      totalRevenue: '4,82',
      revenueUnit: 'tỷ',
      revenueGrowth: '+8,5%',
      revenueCompareLabel: 'so với tuần trước',
    },
    growth: {
      branchGrowthRate: '+3,1%',
      newBranchesText: '+7 tiệm mới',
      machineGrowthRate: '+3,4%',
      newMachinesCount: '+265',
      newMachinesSuffix: 'máy được cài đặt',
      trendPoints: DEFAULT_TREND_POINTS,
      topLocations: [
        { name: 'TP. Hồ Chí Minh', summary: '+4 tiệm • +140 máy', growth: '+4,2%' },
        { name: 'Hà Nội & Vùng phụ cận', summary: '+2 tiệm • +85 máy', growth: '+3,5%' },
        { name: 'Hải Phòng', summary: '+1 tiệm • +40 máy', growth: '+2,9%' },
      ],
    },
    loyalty: {
      issuedPoints: '41,8',
      redeemedPoints: '28,4',
      remainingPoints: '55,7',
      redemptionRate: '67,9%',
      redemptionPercentNumber: 67.9,
      remainingPercentNumber: 32.1,
      totalIssuedExact: '41.800.000 điểm',
      targetComparison: 'Vượt 7,9% so với tuần trước',
    },
    revenue: {
      totalRevenue: '4,82',
      topBarPercent: '28%',
      bottomBarPercent: '72%',
      machineRental: { amount: '3,46', percent: '71,8%' },
      fnbService: { amount: '1,08', percent: '22,4%' },
      otherService: { amount: '0,28', percent: '5,8%' },
    },
    campaigns: {
      totalCampaigns: '10',
      bannerImpressions: '1,42',
      ctr: '3,9%',
      ctrComparison: 'Cao hơn TB ngành 1,6%',
      machinesReached: '8.810',
      reachRateText: 'Độ phủ trong hệ thống 87,0%',
      conversionRate: '78,8%',
    },
    games: {
      fpsShare: '34,8%',
      mobaShare: '37,8%',
      otherShare: '27,4%',
      topGames: [
        { rank: 1, name: '1. Valorant (Riot Games)', share: 42 },
        { rank: 2, name: '2. League of Legends (Riot Games)', share: 37 },
        { rank: 3, name: '3. CS2 / FC Online (Valve / Nexon)', share: 21 },
      ],
    },
  },
  all: {
    overview: {
      totalBranches: '286',
      branchGrowth: '+64,2%',
      branchCompareLabel: 'so với cùng kỳ năm',
      totalMachines: '10.125',
      machineGrowth: '+68,5%',
      machineCompareLabel: 'so với cùng kỳ năm',
      loyaltyPoints: '214,6',
      loyaltyUnit: 'tỷ',
      loyaltyGrowth: '+38,4%',
      loyaltyCompareLabel: 'so với cùng kỳ năm',
      totalRevenue: '186,2',
      revenueUnit: 'tỷ',
      revenueGrowth: '+41,2%',
      revenueCompareLabel: 'so với cùng kỳ năm',
    },
    growth: {
      branchGrowthRate: '+64,2%',
      newBranchesText: '+112 tiệm mới',
      machineGrowthRate: '+68,5%',
      newMachinesCount: '+4.115',
      newMachinesSuffix: 'máy được cài đặt',
      trendPoints: DEFAULT_TREND_POINTS,
      topLocations: [
        { name: 'TP. Hồ Chí Minh', summary: '+52 tiệm • +1.940 máy', growth: '+71,4%' },
        { name: 'Hà Nội & Vùng phụ cận', summary: '+38 tiệm • +1.320 máy', growth: '+58,2%' },
        { name: 'Hải Phòng', summary: '+22 tiệm • +855 máy', growth: '+49,6%' },
      ],
    },
    loyalty: {
      issuedPoints: '1.420',
      redeemedPoints: '968,4',
      remainingPoints: '451,6',
      redemptionRate: '68,2%',
      redemptionPercentNumber: 68.2,
      remainingPercentNumber: 31.8,
      totalIssuedExact: '1.420.000.000 điểm',
      targetComparison: 'Vượt 12,4% so với kế hoạch năm',
    },
    revenue: {
      totalRevenue: '186,2',
      topBarPercent: '28%',
      bottomBarPercent: '72%',
      machineRental: { amount: '133,7', percent: '71,8%' },
      fnbService: { amount: '41,7', percent: '22,4%' },
      otherService: { amount: '10,8', percent: '5,8%' },
    },
    campaigns: {
      totalCampaigns: '64',
      bannerImpressions: '54,8',
      ctr: '3,9%',
      ctrComparison: 'Cao hơn TB ngành 1,6%',
      machinesReached: '9.840',
      reachRateText: 'Độ phủ trong hệ thống 97,2%',
      conversionRate: '78,8%',
    },
    games: {
      fpsShare: '34,2%',
      mobaShare: '38,0%',
      otherShare: '27,8%',
      topGames: [
        { rank: 1, name: '1. Valorant (Riot Games)', share: 41 },
        { rank: 2, name: '2. League of Legends (Riot Games)', share: 38 },
        { rank: 3, name: '3. CS2 / FC Online (Valve / Nexon)', share: 21 },
      ],
    },
  },
}

export interface SectionDetailInfo {
  id: string
  code: string
  title: string
  subtitle: string
  routePlaceholder: string
  highlights: Array<{ label: string; value: string; note: string }>
  tableTitle: string
  tableHeaders: string[]
  tableRows: string[][]
}

export const SECTION_DETAILS: Record<string, SectionDetailInfo> = {
  'sec-tongquan': {
    id: 'sec-tongquan',
    code: 'TỔNG QUAN',
    title: 'Tổng quan điều hành toàn hệ thống',
    subtitle: 'Toàn cảnh kinh doanh và vận hành hệ thống BootROM toàn quốc',
    routePlaceholder: '/dashboard/overview',
    highlights: [
      { label: 'Số tiệm', value: '286 tiệm', note: 'Tăng +6,4% so với tháng trước' },
      { label: 'Số máy cài', value: '10.125 máy', note: 'Tăng +8,8% so với tháng trước' },
      { label: 'Tổng doanh thu', value: '19,4 tỷ VND', note: 'Tăng +8,7% so với tháng trước' },
    ],
    tableTitle: 'Top Cụm Khu Vực Hoạt Động Cao Nhất',
    tableHeaders: ['Khu vực', 'Số tiệm', 'Tổng máy', 'Tăng trưởng', 'Doanh thu tháng'],
    tableRows: [
      ['TP. Hồ Chí Minh', '118 tiệm', '4.620 máy', '+12,8%', '8,94 tỷ VND'],
      ['Hà Nội & Vùng phụ cận', '92 tiệm', '3.410 máy', '+9,5%', '6,48 tỷ VND'],
      ['Hải Phòng', '41 tiệm', '1.120 máy', '+8,1%', '2,18 tỷ VND'],
    ],
  },
  'sec-tangtruong': {
    id: 'sec-tangtruong',
    code: '01 • TĂNG TRƯỞNG',
    title: 'Quy mô hệ thống tiệm, máy và người dùng',
    subtitle: 'Phân tích tốc độ mở rộng tiệm và máy cài đặt toàn hệ thống',
    routePlaceholder: '/dashboard/growth',
    highlights: [
      { label: 'Tăng trưởng tiệm', value: '+8,4%', note: '+22 tiệm mới' },
      { label: 'Tăng trưởng máy', value: '+8,7%', note: '+814 máy được cài đặt' },
      { label: 'Địa bàn dẫn đầu', value: 'TP. Hồ Chí Minh', note: '+12,8% (+38 tiệm • +620 máy)' },
    ],
    tableTitle: 'Tiến Độ Mở Rộng Theo Kỳ',
    tableHeaders: ['Mốc thời gian', 'Tiệm mở rộng', 'Máy cài đặt', 'Tốc độ tăng'],
    tableRows: [
      ['15/09/2026', '224 tiệm', '7.820 máy', '+4,1%'],
      ['25/09/2026', '251 tiệm', '8.710 máy', '+5,7%'],
      ['05/10/2026', '275 tiệm', '9.610 máy', '+7,2%'],
      ['Hôm nay', '286 tiệm', '10.125 máy', '+8,7%'],
    ],
  },
  'sec-diemthuong': {
    id: 'sec-diemthuong',
    code: '02 • ĐIỂM THƯỞNG',
    title: 'Chương trình tích và sử dụng điểm của toàn hệ thống',
    subtitle: 'Theo dõi tổng phát sinh, điểm đã sử dụng và tồn đọng trong ví',
    routePlaceholder: '/dashboard/loyalty',
    highlights: [
      { label: 'Tổng phát sinh', value: '168,4 triệu', note: 'Điểm được tích' },
      { label: 'Đã sử dụng', value: '112,7 triệu', note: 'Tỷ lệ sử dụng 66,9%' },
      { label: 'Còn lại trong ví', value: '55,7 triệu', note: 'Tồn đọng 33,1%' },
    ],
    tableTitle: 'Cơ Cấu Danh Mục Đổi Điểm Hội Viên',
    tableHeaders: ['Danh mục ưu đãi', 'Điểm quy đổi', 'Tỷ trọng', 'Đánh giá'],
    tableRows: [
      ['Đổi giờ chơi tại máy', '64,2 triệu', '38,1%', 'Vượt mục tiêu'],
      ['Đổi món ăn & đồ uống F&B', '36,1 triệu', '21,4%', 'Tăng trưởng cao'],
      ['Đổi quà & voucher sự kiện', '12,4 triệu', '7,4%', 'Ổn định'],
    ],
  },
  'sec-doanhthu': {
    id: 'sec-doanhthu',
    code: '03 • DOANH THU TIỆM',
    title: 'Các loại hình doanh thu tại tiệm, cập nhật theo thời gian thực',
    subtitle: 'Bóc tách doanh thu tiền máy, F&B tại tiệm và dịch vụ khác',
    routePlaceholder: '/dashboard/revenue',
    highlights: [
      { label: 'Tiền máy', value: '13,92 tỷ VND', note: 'Chiếm 71,6% tổng doanh thu' },
      { label: 'F&B tại tiệm', value: '4,35 tỷ VND', note: 'Chiếm 22,4% tổng doanh thu' },
      { label: 'Dịch vụ khác', value: '1,13 tỷ VND', note: 'Chiếm 6,0% tổng doanh thu' },
    ],
    tableTitle: 'Cơ Cấu Doanh Thu Theo Nhóm Dịch Vụ',
    tableHeaders: ['Nhóm nguồn thu', 'Doanh thu', 'Tỷ trọng', 'Mô tả'],
    tableRows: [
      ['Tiền máy', '13,92 tỷ VND', '71,6%', 'Doanh thu từ hợp đồng cài đặt máy'],
      ['F&B tại tiệm', '4,35 tỷ VND', '22,4%', 'Đồ ăn uống, combo order tại tiệm'],
      ['Dịch vụ khác', '1,13 tỷ VND', '6,0%', 'Thẻ nạp, in ấn, phụ kiện, gaming'],
    ],
  },
  'sec-chiendich': {
    id: 'sec-chiendich',
    code: '04 • CHIẾN DỊCH',
    title: 'Chiến dịch & Khuyến mãi tiệm',
    subtitle: 'Chương trình khuyến mãi và hiệu quả tại tiệm (dữ liệu từ hệ thống Hiển thị Desktop)',
    routePlaceholder: '/dashboard/campaigns',
    highlights: [
      { label: 'Tổng chiến dịch', value: '12 chiến dịch', note: 'Hệ thống' },
      { label: 'Hiển thị Desktop', value: '5,82 triệu', note: 'CTR 3,8% (Cao hơn TB ngành 1,5%)' },
      { label: 'Máy tiếp cận', value: '8.740 máy', note: 'Độ phủ trong hệ thống 86,2%' },
    ],
    tableTitle: 'Danh Sách Chiến Dịch Đang Kích Hoạt',
    tableHeaders: ['Tên chiến dịch', 'Hiển thị', 'CTR', 'Độ phủ voucher'],
    tableRows: [
      ['Mega Cyber Cup 2026 & Combo Nạp Giờ Chơi', '2,45 triệu', '4,6%', '78,4%'],
      ['Combo Đêm Khuya — Tặng Nước Tăng Lực', '1,82 triệu', '3,9%', '81,2%'],
      ['Đua Top Giờ Chơi Tuần — Nhận Điểm X2', '1,55 triệu', '2,9%', '74,1%'],
    ],
  },
  'sec-gameapp': {
    id: 'sec-gameapp',
    code: '05 • GAME & ỨNG DỤNG',
    title: 'Tình hình game và ứng dụng trên toàn hệ thống',
    subtitle: 'Phân bổ thể loại game và Top 3 game được chơi nhiều nhất',
    routePlaceholder: '/dashboard/games',
    highlights: [
      { label: 'Thể loại dẫn đầu', value: 'FPS (34,2%)', note: 'Chiếm thị phần cao nhất' },
      { label: 'Top 1 Game', value: 'Valorant', note: '41% thị phần top 3' },
      { label: 'Top 2 Game', value: 'League of Legends', note: '38% thị phần top 3' },
    ],
    tableTitle: 'Top 3 Game Được Chơi Nhiều Nhất',
    tableHeaders: ['Hạng', 'Tựa game', 'Thể loại', 'Thị phần'],
    tableRows: [
      ['#1', '1. Valorant (Riot Games)', 'FPS', '41% thị phần'],
      ['#2', '2. League of Legends (Riot Games)', 'MOBA', '38% thị phần'],
      ['#3', '3. CS2 / FC Online (Valve / Nexon)', 'FPS / Sports', '21% thị phần'],
    ],
  },
  'sec-fnb': {
    id: 'sec-fnb',
    code: 'DỊCH VỤ F&B',
    title: 'Dịch vụ F&B tại tiệm',
    subtitle: 'Doanh thu đồ ăn uống và combo order trực tiếp tại phòng máy',
    routePlaceholder: '/dashboard/fnb',
    highlights: [
      { label: 'Doanh thu F&B tại tiệm', value: '4,35 tỷ VND', note: 'Chiếm 22,4% doanh thu tiệm' },
      { label: 'Tổng đơn đặt', value: '224.600 đơn', note: 'Order trực tiếp tại máy' },
      { label: 'Tiệm triển khai', value: '246 / 286 tiệm', note: 'Độ phủ 86,0% hệ thống' },
    ],
    tableTitle: 'Nhóm Thực Đơn Bán Chạy',
    tableHeaders: ['Nhóm món', 'Doanh thu', 'Tăng trưởng', 'Món tiêu biểu'],
    tableRows: [
      ['Thức ăn chính (Mì / Cơm)', '2,18 tỷ VND', '+16,8%', 'Mì trộn bò trứng xúc xích'],
      ['Đồ uống & Nước tăng lực', '1,52 tỷ VND', '+12,4%', 'Cà phê muối, Monster'],
      ['Snack & Combo phụ', '0,65 tỷ VND', '+9,1%', 'Khoai tây, xúc xích'],
    ],
  },
}
