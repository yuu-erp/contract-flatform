import type { ChainStore } from '@/hooks/useChainBranches'
import type { ChainCampaignExec } from '@/contracts/chain-fields'

/**
 * Trang Chiến dịch. connect-wallet đọc chiến dịch điểm thưởng từ LoyaltySystem của từng chi nhánh;
 * hệ mới chưa có module chiến dịch, nên danh sách rỗng và trang để trống.
 */

export type CampaignEvent = 'topup' | 'food' | 'net' | 'other'

export type ChainCampaign = {
  key: string
  id: number
  branchId: string
  storeId: string
  storeName: string
  region: string
  name: string
  event: CampaignEvent
  minAmount: number
  rewardAmount: number
  isPercent: boolean
  maxRewardAmount: number
  active: boolean
  /** Unix seconds, 0 = never expires. */
  expiresAt: number
  /** Unix seconds from the CampaignCreated change record, 0 = unknown. */
  createdAt: number
  createdBy: string
  pausedAt: number
  tierLimited: boolean
  /** Tier ids (bytes32 decoded to text when printable): min tier + allowed list. */
  minTier: string
  allowedTiers: string[]
  stackable: boolean
  priority: number
  /** 0 = not exclusive. Campaigns in one group do not stack with each other. */
  exclusiveGroup: number
  /** 0 = every branch of the loyalty system. */
  branchScope: number
  /** Expiry days of the granted xu, 0 = the reward policy default. */
  rewardExpiryDays: number
  /** Grant transactions written to the loyalty log for this campaign (may be incomplete). */
  grants: number
  grantedPoints: number
  grantCustomers: number
  lastGrantAt: number
  /** VND of the transactions that fired this campaign. Do not sum across campaigns. */
  triggerAmount: number
  statsLive: boolean
  agent: string
  loyalty: string
}

export type ChainCampaignStore = { storeId: string; storeName: string; hasLoyalty: boolean; error: string | null }

export type ChainCampaigns = {
  campaigns: ChainCampaign[]
  stores: ChainCampaignStore[]
  /** Null when the log view is missing or this wallet is not staff of the branch. */
  execByStore: Record<string, { total: number; rows: ChainCampaignExec[] } | null>
}

/** Hệ mới chưa có chiến dịch: mỗi chi nhánh báo "chưa có module điểm thưởng". */
export async function loadChainCampaigns(stores: ChainStore[]): Promise<ChainCampaigns> {
  return {
    campaigns: [],
    stores: stores.map((store) => ({ storeId: store.id, storeName: store.name, hasLoyalty: false, error: null })),
    execByStore: {},
  }
}
