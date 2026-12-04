export type CampaignTypeKey =
  | 'free_hours'
  | 'fnb_discount'
  | 'bonus_points'
  | 'combo_gaming_fnb'
  | 'gaming_discount'
  | 'gift_minigame'

export type CampaignStatusKey =
  | 'draft'
  | 'scheduled'
  | 'running'
  | 'paused'
  | 'ended'
  | 'cancelled'

export interface CampaignTypeMeta {
  key: CampaignTypeKey
  label: string
  shortLabel: string
  baseCount: number
  baseSharePct: number
  supportsPointRedemption: boolean
  supportsDirectRevenue: boolean
  accent: 'cyan' | 'orange'
}

export interface CampaignDailyPoint {
  dateLabel: string
  impressions: number
  clicks: number
  claims: number
  redemptions: number
  attributedRevenueVND: number
}

export interface CampaignLinkedTransaction {
  txId: string
  redemptionId: string
  campaignId: string
  storeId: string
  storeName: string
  deviceCode: string
  accountCode: string
  customerName: string
  serviceType: 'Giờ chơi (Gaming)' | 'Đồ ăn & Đồ uống (F&B)' | 'Combo Giờ chơi + F&B' | 'Đổi điểm thưởng'
  pointsConsumed: number
  verifiedRevenueVND: number
  timestamp: string
}

export interface StoreCampaignRecord {
  campaignId: string
  rank: number
  campaignCode: string
  campaignName: string
  campaignType: CampaignTypeKey
  campaignTypeLabel: string
  shortTypeLabel: string
  storeId: string
  storeName: string
  region: string
  startDate: string // DD/MM/YYYY
  endDate: string // DD/MM/YYYY
  periodDisplay: string // DD/MM - DD/MM
  status: CampaignStatusKey
  statusLabel: string
  eligibleDevices: number
  reachedDevices: number
  impressions: number
  clicks: number
  ctrPct: number
  offersClaimed: number
  offersRedeemed: number
  redemptionRatePct: number
  pointRedemptionCount: number | null // null => Không áp dụng
  pointsRedeemed: number | null // null => Không áp dụng
  attributedGamingRevenueVND: number
  attributedFnBRevenueVND: number
  attributedTotalRevenueVND: number
  incrementalSpendEstimateVND: number | null // null => Chưa đủ dữ liệu
  configSummary: string
  targetAudience: string
}

export const CAMPAIGN_STATUS_META: Record<
  CampaignStatusKey,
  { label: string; badgeBg: string; badgeText: string; dotColor: string }
> = {
  running: {
    label: 'Đang chạy',
    badgeBg: 'bg-[#E0F7FA]',
    badgeText: 'text-[#06B6D4]',
    dotColor: 'bg-[#06B6D4]',
  },
  scheduled: {
    label: 'Đã lên lịch',
    badgeBg: 'bg-[#E0F7FA]/70',
    badgeText: 'text-[#243746]',
    dotColor: 'bg-[#22D3EE]',
  },
  paused: {
    label: 'Tạm dừng',
    badgeBg: 'bg-[#FFF3DB]',
    badgeText: 'text-[#FFAA24]',
    dotColor: 'bg-[#FFAA24]',
  },
  ended: {
    label: 'Đã kết thúc',
    badgeBg: 'bg-slate-200/75',
    badgeText: 'text-[#64748B]',
    dotColor: 'bg-[#64748B]',
  },
  draft: {
    label: 'Bản nháp',
    badgeBg: 'bg-white/80',
    badgeText: 'text-[#64748B]',
    dotColor: 'bg-[#64748B]',
  },
  cancelled: {
    label: 'Đã hủy',
    badgeBg: 'bg-[#FFF3DB]/70',
    badgeText: 'text-[#64748B]',
    dotColor: 'bg-[#FFAA24]',
  },
}

// 6 Campaign types created by stores within VVP ecosystem (Total = 1,286 campaigns = 100%)
export const CAMPAIGN_TYPE_CONFIG: CampaignTypeMeta[] = [
  {
    key: 'free_hours',
    label: 'Tặng giờ chơi',
    shortLabel: 'Tặng giờ chơi',
    baseCount: 354,
    baseSharePct: 27.5,
    supportsPointRedemption: false,
    supportsDirectRevenue: true,
    accent: 'cyan',
  },
  {
    key: 'fnb_discount',
    label: 'Giảm giá F&B',
    shortLabel: 'Giảm giá F&B',
    baseCount: 286,
    baseSharePct: 22.2,
    supportsPointRedemption: false,
    supportsDirectRevenue: true,
    accent: 'orange',
  },
  {
    key: 'bonus_points',
    label: 'Tặng điểm thưởng',
    shortLabel: 'Tặng điểm',
    baseCount: 248,
    baseSharePct: 19.3,
    supportsPointRedemption: true,
    supportsDirectRevenue: false,
    accent: 'cyan',
  },
  {
    key: 'combo_gaming_fnb',
    label: 'Combo giờ chơi + F&B',
    shortLabel: 'Combo',
    baseCount: 182,
    baseSharePct: 14.2,
    supportsPointRedemption: true,
    supportsDirectRevenue: true,
    accent: 'orange',
  },
  {
    key: 'gaming_discount',
    label: 'Giảm giá giờ chơi',
    shortLabel: 'Giảm giá giờ chơi',
    baseCount: 126,
    baseSharePct: 9.8,
    supportsPointRedemption: false,
    supportsDirectRevenue: true,
    accent: 'cyan',
  },
  {
    key: 'gift_minigame',
    label: 'Quà tặng / Minigame',
    shortLabel: 'Minigame',
    baseCount: 90,
    baseSharePct: 7.0,
    supportsPointRedemption: true,
    supportsDirectRevenue: true,
    accent: 'orange',
  },
]

// Store-created campaign records (first 5 rows match the reference screenshot)
export const INITIAL_STORE_CAMPAIGNS: StoreCampaignRecord[] = [
  {
    campaignId: 'cmp-001',
    rank: 1,
    campaignCode: 'CMP-2026-001',
    campaignName: 'Giờ vàng cuối tuần',
    campaignType: 'free_hours',
    campaignTypeLabel: 'Tặng giờ chơi',
    shortTypeLabel: 'Tặng giờ chơi',
    storeId: 'store-2',
    storeName: 'Cyber Hub Quận 1',
    region: 'TP. Hồ Chí Minh',
    startDate: '01/10/2026',
    endDate: '15/10/2026',
    periodDisplay: '01/10 - 15/10',
    status: 'running',
    statusLabel: 'Đang chạy',
    eligibleDevices: 98,
    reachedDevices: 92,
    impressions: 420500,
    clicks: 28460,
    ctrPct: 6.77,
    offersClaimed: 24500,
    offersRedeemed: 18320,
    redemptionRatePct: 74.8,
    pointRedemptionCount: null,
    pointsRedeemed: null,
    attributedGamingRevenueVND: 242400000,
    attributedFnBRevenueVND: 44000000,
    attributedTotalRevenueVND: 286400000,
    incrementalSpendEstimateVND: 84500000,
    configSummary: 'Tặng 1 giờ chơi miễn phí khi khách thuê máy tối thiểu 3 giờ có trả phí từ 08:00 - 12:00 T7 & CN.',
    targetAudience: 'Tất cả hội viên tại Zone Standard & Zone Pro FPS',
  },
  {
    campaignId: 'cmp-002',
    rank: 2,
    campaignCode: 'CMP-2026-002',
    campaignName: 'Combo ăn uống + giờ chơi',
    campaignType: 'combo_gaming_fnb',
    campaignTypeLabel: 'Combo giờ chơi + F&B',
    shortTypeLabel: 'Combo',
    storeId: 'store-1',
    storeName: 'Game Zone Nguyễn Huệ',
    region: 'TP. Hồ Chí Minh',
    startDate: '05/10/2026',
    endDate: '31/10/2026',
    periodDisplay: '05/10 - 31/10',
    status: 'running',
    statusLabel: 'Đang chạy',
    eligibleDevices: 120,
    reachedDevices: 115,
    impressions: 380200,
    clicks: 22860,
    ctrPct: 6.01,
    offersClaimed: 19200,
    offersRedeemed: 14520,
    redemptionRatePct: 75.6,
    pointRedemptionCount: 4120,
    pointsRedeemed: 4520000,
    attributedGamingRevenueVND: 148600000,
    attributedFnBRevenueVND: 100000000,
    attributedTotalRevenueVND: 248600000,
    incrementalSpendEstimateVND: 76200000,
    configSummary: 'Combo 4 giờ chơi VIP + Mì bò trứng + Trà đào ưu đãi trọn gói 95.000đ trên màn hình Hiển thị Desktop.',
    targetAudience: 'Hội viên có số dư Ví chính hoặc đổi 1.000 điểm Ví thưởng',
  },
  {
    campaignId: 'cmp-003',
    rank: 3,
    campaignCode: 'CMP-2026-003',
    campaignName: 'Giảm 20% đồ uống',
    campaignType: 'fnb_discount',
    campaignTypeLabel: 'Giảm giá F&B',
    shortTypeLabel: 'Giảm giá F&B',
    storeId: 'store-3',
    storeName: 'Play Garden Thảo Điền',
    region: 'TP. Thủ Đức',
    startDate: '01/10/2026',
    endDate: '30/10/2026',
    periodDisplay: '01/10 - 30/10',
    status: 'running',
    statusLabel: 'Đang chạy',
    eligibleDevices: 64,
    reachedDevices: 60,
    impressions: 512300,
    clicks: 31250,
    ctrPct: 6.1,
    offersClaimed: 26800,
    offersRedeemed: 20140,
    redemptionRatePct: 75.1,
    pointRedemptionCount: null,
    pointsRedeemed: null,
    attributedGamingRevenueVND: 42800000,
    attributedFnBRevenueVND: 154000000,
    attributedTotalRevenueVND: 196800000,
    incrementalSpendEstimateVND: 59400000,
    configSummary: 'Giảm trực tiếp 20% cho toàn bộ menu Trà trái cây & Cà phê pha máy khi gọi món kèm phiên chơi.',
    targetAudience: 'Khách đang ngồi máy có thời lượng phiên ≥ 60 phút',
  },
  {
    campaignId: 'cmp-004',
    rank: 4,
    campaignCode: 'CMP-2026-004',
    campaignName: 'Tặng 50 điểm thưởng',
    campaignType: 'bonus_points',
    campaignTypeLabel: 'Tặng điểm thưởng',
    shortTypeLabel: 'Tặng điểm',
    storeId: 'store-4',
    storeName: 'VVP Gaming Center Cầu Giấy',
    region: 'Hà Nội',
    startDate: '10/10/2026',
    endDate: '24/10/2026',
    periodDisplay: '10/10 - 24/10',
    status: 'running',
    statusLabel: 'Đang chạy',
    eligibleDevices: 156,
    reachedDevices: 144,
    impressions: 286900,
    clicks: 18420,
    ctrPct: 6.42,
    offersClaimed: 15400,
    offersRedeemed: 11230,
    redemptionRatePct: 72.9,
    pointRedemptionCount: 11230,
    pointsRedeemed: 12450000,
    // Strictly 0 VND because reward points are not monetary revenue
    attributedGamingRevenueVND: 0,
    attributedFnBRevenueVND: 0,
    attributedTotalRevenueVND: 0,
    incrementalSpendEstimateVND: null,
    configSummary: 'Tặng 50 điểm thưởng Loyalty khi điểm danh đăng nhập Hiển thị Desktop mỗi ngày (Không tính vào doanh thu VND).',
    targetAudience: 'Toàn bộ tài khoản hội viên đăng nhập tại tiệm',
  },
  {
    campaignId: 'cmp-005',
    rank: 5,
    campaignCode: 'CMP-2026-005',
    campaignName: 'Ngày đặc biệt Halloween',
    campaignType: 'gift_minigame',
    campaignTypeLabel: 'Quà tặng / Minigame',
    shortTypeLabel: 'Minigame',
    storeId: 'store-5',
    storeName: 'Cyber World Đà Nẵng',
    region: 'Đà Nẵng',
    startDate: '28/10/2026',
    endDate: '31/10/2026',
    periodDisplay: '28/10 - 31/10',
    status: 'ended',
    statusLabel: 'Đã kết thúc',
    eligibleDevices: 82,
    reachedDevices: 76,
    impressions: 196400,
    clicks: 12360,
    ctrPct: 6.29,
    offersClaimed: 10400,
    offersRedeemed: 7840,
    redemptionRatePct: 75.4,
    pointRedemptionCount: 5420,
    pointsRedeemed: 6820000,
    attributedGamingRevenueVND: 54200000,
    attributedFnBRevenueVND: 32000000,
    attributedTotalRevenueVND: 86200000,
    incrementalSpendEstimateVND: 26800000,
    configSummary: 'Vòng quay Minigame trên Hiển thị Desktop khi hoàn tất 2 giờ chơi hoặc đơn F&B từ 40.000đ.',
    targetAudience: 'Tất cả máy hoạt động trong dịp lễ Halloween',
  },
  {
    campaignId: 'cmp-006',
    rank: 6,
    campaignCode: 'CMP-2026-006',
    campaignName: 'Ưu đãi 25% Giờ chơi Đêm Khuya',
    campaignType: 'gaming_discount',
    campaignTypeLabel: 'Giảm giá giờ chơi',
    shortTypeLabel: 'Giảm giá giờ chơi',
    storeId: 'store-6',
    storeName: 'Esports Arena Đống Đa',
    region: 'Hà Nội',
    startDate: '01/10/2026',
    endDate: '31/10/2026',
    periodDisplay: '01/10 - 31/10',
    status: 'running',
    statusLabel: 'Đang chạy',
    eligibleDevices: 140,
    reachedDevices: 132,
    impressions: 342000,
    clicks: 21400,
    ctrPct: 6.26,
    offersClaimed: 16800,
    offersRedeemed: 12940,
    redemptionRatePct: 77.0,
    pointRedemptionCount: null,
    pointsRedeemed: null,
    attributedGamingRevenueVND: 164500000,
    attributedFnBRevenueVND: 28000000,
    attributedTotalRevenueVND: 192500000,
    incrementalSpendEstimateVND: 58200000,
    configSummary: 'Giảm 25% đơn giá giờ chơi cho các phiên đăng nhập từ 22:00 đến 06:00 sáng hôm sau.',
    targetAudience: 'Khách chơi gói Đêm tại Zone Standard & Zone FPS',
  },
  {
    campaignId: 'cmp-007',
    rank: 7,
    campaignCode: 'CMP-2026-007',
    campaignName: 'Tặng 2 Giờ Chơi Tân Thủ Tháng 10',
    campaignType: 'free_hours',
    campaignTypeLabel: 'Tặng giờ chơi',
    shortTypeLabel: 'Tặng giờ chơi',
    storeId: 'store-7',
    storeName: 'Nova Gaming Phú Nhuận',
    region: 'TP. Hồ Chí Minh',
    startDate: '03/10/2026',
    endDate: '31/10/2026',
    periodDisplay: '03/10 - 31/10',
    status: 'running',
    statusLabel: 'Đang chạy',
    eligibleDevices: 110,
    reachedDevices: 102,
    impressions: 265000,
    clicks: 16800,
    ctrPct: 6.34,
    offersClaimed: 12400,
    offersRedeemed: 9120,
    redemptionRatePct: 73.5,
    pointRedemptionCount: null,
    pointsRedeemed: null,
    attributedGamingRevenueVND: 98400000,
    attributedFnBRevenueVND: 24200000,
    attributedTotalRevenueVND: 122600000,
    incrementalSpendEstimateVND: 38400000,
    configSummary: 'Tặng 2 giờ chơi khi mở tài khoản mới và phát sinh phiên chơi có tính phí đầu tiên.',
    targetAudience: 'Tài khoản hội viên mở mới tại tiệm',
  },
  {
    campaignId: 'cmp-008',
    rank: 8,
    campaignCode: 'CMP-2026-008',
    campaignName: 'Combo Chiến Thuật FPS + Bò Húc',
    campaignType: 'combo_gaming_fnb',
    campaignTypeLabel: 'Combo giờ chơi + F&B',
    shortTypeLabel: 'Combo',
    storeId: 'store-8',
    storeName: 'Apex Cyber Lạch Tray',
    region: 'Hải Phòng',
    startDate: '08/10/2026',
    endDate: '28/10/2026',
    periodDisplay: '08/10 - 28/10',
    status: 'paused',
    statusLabel: 'Tạm dừng',
    eligibleDevices: 92,
    reachedDevices: 84,
    impressions: 184000,
    clicks: 11200,
    ctrPct: 6.09,
    offersClaimed: 8900,
    offersRedeemed: 6420,
    redemptionRatePct: 72.1,
    pointRedemptionCount: 2840,
    pointsRedeemed: 3120000,
    attributedGamingRevenueVND: 52400000,
    attributedFnBRevenueVND: 38600000,
    attributedTotalRevenueVND: 91000000,
    incrementalSpendEstimateVND: 27900000,
    configSummary: 'Combo 3 giờ chơi 240Hz + 1 lon Redbull ưu đãi cho giải đấu nội bộ cuối tuần.',
    targetAudience: 'Zone Pro FPS 240Hz',
  },
  {
    campaignId: 'cmp-009',
    rank: 9,
    campaignCode: 'CMP-2026-009',
    campaignName: 'Nhân Đôi Điểm Thưởng Giờ Trưa',
    campaignType: 'bonus_points',
    campaignTypeLabel: 'Tặng điểm thưởng',
    shortTypeLabel: 'Tặng điểm',
    storeId: 'store-9',
    storeName: 'Titan Gaming Bình Thạnh',
    region: 'TP. Hồ Chí Minh',
    startDate: '12/10/2026',
    endDate: '31/10/2026',
    periodDisplay: '12/10 - 31/10',
    status: 'scheduled',
    statusLabel: 'Đã lên lịch',
    eligibleDevices: 128,
    reachedDevices: 118,
    impressions: 154000,
    clicks: 9840,
    ctrPct: 6.39,
    offersClaimed: 7600,
    offersRedeemed: 5480,
    redemptionRatePct: 72.1,
    pointRedemptionCount: 4190,
    pointsRedeemed: 4490000,
    attributedGamingRevenueVND: 0,
    attributedFnBRevenueVND: 0,
    attributedTotalRevenueVND: 0,
    incrementalSpendEstimateVND: null,
    configSummary: 'Nhân đôi điểm tích lũy Ví thưởng cho khung giờ 11:00 - 14:00 từ Thứ 2 đến Thứ 6.',
    targetAudience: 'Tất cả hội viên',
  },
  {
    campaignId: 'cmp-010',
    rank: 10,
    campaignCode: 'CMP-2026-010',
    campaignName: 'Giảm 15.000đ Mì Cay Hàn Quốc',
    campaignType: 'fnb_discount',
    campaignTypeLabel: 'Giảm giá F&B',
    shortTypeLabel: 'Giảm giá F&B',
    storeId: 'store-10',
    storeName: 'VVP Cyber Ninh Kiều',
    region: 'Cần Thơ',
    startDate: '01/10/2026',
    endDate: '20/10/2026',
    periodDisplay: '01/10 - 20/10',
    status: 'ended',
    statusLabel: 'Đã kết thúc',
    eligibleDevices: 76,
    reachedDevices: 68,
    impressions: 128500,
    clicks: 7920,
    ctrPct: 6.16,
    offersClaimed: 5840,
    offersRedeemed: 4120,
    redemptionRatePct: 70.5,
    pointRedemptionCount: null,
    pointsRedeemed: null,
    attributedGamingRevenueVND: 0,
    attributedFnBRevenueVND: 36000000,
    attributedTotalRevenueVND: 36000000,
    incrementalSpendEstimateVND: 14600000,
    configSummary: 'Voucher giảm 15.000đ cho đơn Mì cay cấp độ bất kỳ đặt qua menu F&B trên máy trạm.',
    targetAudience: 'Khách đặt món tại máy',
  },
  {
    campaignId: 'cmp-011',
    rank: 11,
    campaignCode: 'CMP-2026-011',
    campaignName: 'Tặng Nước Ngọt Khi Chơi Nhóm 5 Người',
    campaignType: 'gift_minigame',
    campaignTypeLabel: 'Quà tặng / Minigame',
    shortTypeLabel: 'Minigame',
    storeId: 'store-4',
    storeName: 'VVP Gaming Center Cầu Giấy',
    region: 'Hà Nội',
    startDate: '01/11/2026',
    endDate: '15/11/2026',
    periodDisplay: '01/11 - 15/11',
    status: 'draft',
    statusLabel: 'Bản nháp',
    eligibleDevices: 156,
    reachedDevices: 0,
    impressions: 0,
    clicks: 0,
    ctrPct: 0,
    offersClaimed: 0,
    offersRedeemed: 0,
    redemptionRatePct: 0,
    pointRedemptionCount: null,
    pointsRedeemed: null,
    attributedGamingRevenueVND: 0,
    attributedFnBRevenueVND: 0,
    attributedTotalRevenueVND: 0,
    incrementalSpendEstimateVND: null,
    configSummary: 'Chiến dịch nháp chuẩn bị cho giải đấu 5v5 tháng 11 tại tiệm.',
    targetAudience: 'Khu vực Thi đấu 5v5',
  },
  {
    campaignId: 'cmp-012',
    rank: 12,
    campaignCode: 'CMP-2026-012',
    campaignName: 'Giảm 30% Giờ Chơi Sáng Thứ Hai',
    campaignType: 'gaming_discount',
    campaignTypeLabel: 'Giảm giá giờ chơi',
    shortTypeLabel: 'Giảm giá giờ chơi',
    storeId: 'store-12',
    storeName: 'Skyline Gaming Thủ Đức',
    region: 'TP. Thủ Đức',
    startDate: '02/10/2026',
    endDate: '09/10/2026',
    periodDisplay: '02/10 - 09/10',
    status: 'cancelled',
    statusLabel: 'Đã hủy',
    eligibleDevices: 88,
    reachedDevices: 42,
    impressions: 34200,
    clicks: 1840,
    ctrPct: 5.38,
    offersClaimed: 920,
    offersRedeemed: 410,
    redemptionRatePct: 44.6,
    pointRedemptionCount: null,
    pointsRedeemed: null,
    attributedGamingRevenueVND: 0,
    attributedFnBRevenueVND: 0,
    attributedTotalRevenueVND: 0,
    incrementalSpendEstimateVND: null,
    configSummary: 'Chiến dịch đã hủy sớm để chuyển sang chương trình Combo ăn uống + giờ chơi.',
    targetAudience: 'Zone Standard',
  },
]

export function generateCampaignDailySeries(
  campaign: StoreCampaignRecord,
): CampaignDailyPoint[] {
  const days = ['01/10', '05/10', '10/10', '15/10', '20/10', '25/10', '30/10']
  if (campaign.impressions === 0) {
    return days.map((dateLabel) => ({
      dateLabel,
      impressions: 0,
      clicks: 0,
      claims: 0,
      redemptions: 0,
      attributedRevenueVND: 0,
    }))
  }

  const weights = [0.11, 0.13, 0.15, 0.14, 0.16, 0.15, 0.16]
  return days.map((dateLabel, idx) => {
    const w = weights[idx]
    return {
      dateLabel,
      impressions: Math.round(campaign.impressions * w),
      clicks: Math.round(campaign.clicks * w),
      claims: Math.round(campaign.offersClaimed * w),
      redemptions: Math.round(campaign.offersRedeemed * w),
      attributedRevenueVND: Math.round(campaign.attributedTotalRevenueVND * w),
    }
  })
}

export function generateCampaignTransactions(
  campaign: StoreCampaignRecord,
): CampaignLinkedTransaction[] {
  if (campaign.offersRedeemed === 0) return []
  const customers = [
    { code: 'KH001234', name: 'Nguyễn Minh Anh', pc: 'PC-02' },
    { code: 'KH001235', name: 'Trần Hoàng Nam', pc: 'PC-06' },
    { code: 'KH001237', name: 'Phạm Quang Huy', pc: 'PC-09' },
    { code: 'KH001238', name: 'Đặng Thu Hà', pc: 'PC-11' },
    { code: 'KH001240', name: 'Lê Tuấn Kiệt', pc: 'PC-15' },
  ]

  return customers.map((c, idx) => {
    const isPointOnly = campaign.campaignType === 'bonus_points'
    const isFnB = campaign.campaignType === 'fnb_discount'
    const isCombo = campaign.campaignType === 'combo_gaming_fnb'

    const serviceType: CampaignLinkedTransaction['serviceType'] = isPointOnly
      ? 'Đổi điểm thưởng'
      : isFnB
        ? 'Đồ ăn & Đồ uống (F&B)'
        : isCombo
          ? 'Combo Giờ chơi + F&B'
          : 'Giờ chơi (Gaming)'

    const verifiedRevenueVND = isPointOnly
      ? 0
      : isCombo
        ? 95000 + (idx % 3) * 20000
        : isFnB
          ? 48000 + (idx % 3) * 12000
          : 54000 + (idx % 4) * 18000

    const pointsConsumed =
      campaign.pointsRedeemed !== null ? 500 + idx * 250 : 0

    return {
      txId: `TX-${campaign.campaignCode}-${710 + idx}`,
      redemptionId: `RDM-${campaign.campaignCode}-${310 + idx}`,
      campaignId: campaign.campaignId,
      storeId: campaign.storeId,
      storeName: campaign.storeName,
      deviceCode: c.pc,
      accountCode: c.code,
      customerName: c.name,
      serviceType,
      pointsConsumed,
      verifiedRevenueVND,
      timestamp: `30/10/2026 ${19 - idx}:${String(12 + idx * 7).padStart(2, '0')}`,
    }
  })
}
