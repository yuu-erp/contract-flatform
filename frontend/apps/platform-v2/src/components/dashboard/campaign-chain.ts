import type { CampaignEvent, ChainCampaign, ChainCampaigns } from '@/contracts/chain-campaigns'
import {
  CAMPAIGN_STATUS_META,
  type CampaignStatusKey,
  type CampaignTypeKey,
  type CampaignTypeMeta,
  type StoreCampaignRecord,
} from './campaign-mock-data'

/**
 * Campaign page from the chain (contracts/chain-campaigns.ts → page shapes).
 * On-chain campaigns are loyalty reward-point campaigns, keyed by trigger event; each
 * event reuses one CampaignTypeKey slot so the page's filters keep working.
 */

export const CHAIN_CAMPAIGN_TYPES: Record<CampaignEvent, { key: CampaignTypeKey; label: string; short: string }> = {
  topup: { key: 'bonus_points', label: 'Tặng xu khi nạp ví', short: 'Nạp ví tặng xu' },
  food: { key: 'fnb_discount', label: 'Tặng xu khi thanh toán F&B', short: 'F&B tặng xu' },
  net: { key: 'gaming_discount', label: 'Tặng xu khi chơi máy', short: 'Giờ chơi tặng xu' },
  other: { key: 'gift_minigame', label: 'Loại khác', short: 'Khác' },
}

const EVENT_ORDER: CampaignEvent[] = ['topup', 'food', 'net', 'other']
const vn = new Intl.NumberFormat('vi-VN')
const two = (value: number) => String(value).padStart(2, '0')

function date(seconds: number) {
  if (!seconds) return { full: '—', short: '—' }
  const d = new Date(seconds * 1000)
  return {
    full: `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`,
    short: `${two(d.getDate())}/${two(d.getMonth() + 1)}`,
  }
}

export function chainCampaignStatus(campaign: ChainCampaign, now = Date.now() / 1000): CampaignStatusKey {
  if (campaign.expiresAt > 0 && now > campaign.expiresAt) return 'ended'
  return campaign.active ? 'running' : 'paused'
}

const TRIGGER: Record<CampaignEvent, string> = {
  topup: 'Nạp ví',
  food: 'Thanh toán F&B',
  net: 'Thanh toán giờ chơi',
  other: 'Giao dịch',
}

export function chainCampaignConfig(campaign: ChainCampaign) {
  const condition =
    campaign.minAmount > 0 ? `${TRIGGER[campaign.event]} từ ${vn.format(campaign.minAmount)}đ` : `Mỗi lần ${TRIGGER[campaign.event].toLowerCase()}`
  const reward = campaign.isPercent
    ? `tặng ${vn.format(campaign.rewardAmount)}% giá trị bằng xu${campaign.maxRewardAmount > 0 ? ` (tối đa ${vn.format(campaign.maxRewardAmount)} xu)` : ''}`
    : `tặng ${vn.format(campaign.rewardAmount)} xu`
  return `${condition} → ${reward}`
}

export function chainCampaignReward(campaign: ChainCampaign) {
  if (!campaign.isPercent) return `${vn.format(campaign.rewardAmount)} xu`
  return `${vn.format(campaign.rewardAmount)}%${campaign.maxRewardAmount > 0 ? ` (≤ ${vn.format(campaign.maxRewardAmount)} xu)` : ''}`
}

export function chainCampaignCondition(campaign: ChainCampaign) {
  return campaign.minAmount > 0 ? `≥ ${vn.format(campaign.minAmount)}đ` : 'Mọi giá trị'
}

/**
 * `regions`: latest region per store id (geocoding may finish after the campaigns were read).
 * `names`: display name per store id (adds the CN suffix to duplicate names).
 */
export function toCampaignRecords(
  data: ChainCampaigns,
  regions?: Map<string, string>,
  names?: Map<string, string>,
): StoreCampaignRecord[] {
  return data.campaigns.map((campaign, index) => {
    const type = CHAIN_CAMPAIGN_TYPES[campaign.event]
    const status = chainCampaignStatus(campaign)
    const start = date(campaign.createdAt)
    const end = date(campaign.expiresAt)
    return {
      campaignId: campaign.key,
      rank: index + 1,
      campaignCode: `CD-${campaign.branchId}-${campaign.id}`,
      campaignName: campaign.name,
      campaignType: type.key,
      campaignTypeLabel: type.label,
      shortTypeLabel: type.short,
      storeId: campaign.storeId,
      storeName: names?.get(campaign.storeId) ?? campaign.storeName,
      region: regions?.get(campaign.storeId) ?? campaign.region,
      startDate: start.full,
      endDate: campaign.expiresAt ? end.full : 'Không thời hạn',
      periodDisplay: `${start.short} - ${campaign.expiresAt ? end.short : '∞'}`,
      status,
      statusLabel: CAMPAIGN_STATUS_META[status].label,
      eligibleDevices: 0,
      reachedDevices: 0,
      impressions: 0,
      clicks: 0,
      ctrPct: 0,
      offersClaimed: campaign.grants,
      offersRedeemed: campaign.grants,
      redemptionRatePct: 0,
      pointRedemptionCount: campaign.grants,
      pointsRedeemed: campaign.grantedPoints,
      attributedGamingRevenueVND: 0,
      attributedFnBRevenueVND: 0,
      attributedTotalRevenueVND: 0,
      incrementalSpendEstimateVND: null,
      configSummary: chainCampaignConfig(campaign),
      targetAudience: campaign.tierLimited ? 'Giới hạn theo hạng thành viên' : 'Tất cả hội viên',
    }
  })
}

export function chainTypeLabel(key: CampaignTypeKey | 'all') {
  return EVENT_ORDER.map((event) => CHAIN_CAMPAIGN_TYPES[event]).find((type) => type.key === key)?.label ?? ''
}

export function toChainCampaignMetrics(data: ChainCampaigns, storeCount: number) {
  const now = Date.now() / 1000
  const running = data.campaigns.filter((c) => chainCampaignStatus(c, now) === 'running')
  const storesWith = new Set(data.campaigns.map((c) => c.storeId))
  const storesActive = new Set(running.map((c) => c.storeId))
  const counts = EVENT_ORDER.map((event) => ({
    event,
    count: data.campaigns.filter((c) => c.event === event).length,
  })).filter((row) => row.count > 0 || row.event !== 'other')
  const sum = counts.reduce((acc, row) => acc + row.count, 0)
  const typeBreakdown: (CampaignTypeMeta & { count: number; sharePct: number })[] = counts.map((row) => {
    const type = CHAIN_CAMPAIGN_TYPES[row.event]
    const sharePct = sum > 0 ? Math.round((row.count / sum) * 1000) / 10 : 0
    return {
      key: type.key,
      label: type.label,
      shortLabel: type.short,
      baseCount: row.count,
      baseSharePct: sharePct,
      supportsPointRedemption: true,
      supportsDirectRevenue: false,
      accent: 'cyan',
      count: row.count,
      sharePct,
    }
  })
  const grants = data.campaigns.reduce((acc, c) => acc + c.grants, 0)
  // Members per campaign; a customer rewarded by two campaigns is counted twice.
  const customers = data.campaigns.reduce((acc, c) => acc + c.grantCustomers, 0)
  const triggerTotal = data.campaigns.reduce((acc, c) => acc + c.triggerAmount, 0)
  const paused = data.campaigns.filter((c) => chainCampaignStatus(c, now) === 'paused').length
  const ended = data.campaigns.filter((c) => chainCampaignStatus(c, now) === 'ended').length
  return {
    totalCreatedCampaigns: data.campaigns.length,
    runningCampaigns: running.length,
    pausedCampaigns: paused,
    endedCampaigns: ended,
    storesWithCampaigns: storesWith.size,
    eligibleStores: storeCount,
    activeCampaignStores: storesActive.size,
    typeBreakdown,
    sumTypeCounts: sum,
    grants: data.campaigns.reduce((acc, c) => acc + c.grants, 0),
    grantedPoints: data.campaigns.reduce((acc, c) => acc + c.grantedPoints, 0),
    // Funnel / revenue fields the chain can fill (getCampaignStats). The rest stay '—'.
    offersClaimed: grants,
    pointRedemptionCount: customers,
    pointsRedeemedTotal: data.campaigns.reduce((acc, c) => acc + c.grantedPoints, 0),
    // VND of the transactions that fired each campaign. One payment can fire several
    // campaigns, so this sum can count it more than once.
    attributedRevenueVND: triggerTotal,
    avgRevPerCampaignStoreVND: storesWith.size > 0 ? triggerTotal / storesWith.size : 0,
    statsLive: data.campaigns.some((c) => c.statsLive),
  }
}
