export { chainReady, toVietnamHours } from '@/contracts/chain-hours'

/**
 * Các view "dashboard fields" của meta-iqr (game theo khoảng, món, phiên, máy, chiến dịch…).
 * Hệ mới chưa có module tương ứng: mọi hàm đọc trả về null, các trang giữ khung và để trống.
 * Kiểu dữ liệu giữ nguyên để UI chuyển từ connect-wallet không phải sửa.
 */

export type ChainGameRange = {
  gameId: string
  name: string
  plays: number
  seconds: number
  /** Sum over days of distinct machines per day. */
  deviceDays: number
  /** Highest distinct-machine count on one day of the range. */
  peakDailyDevices: number
  activeDays: number
  /** Distinct machines that ever played the game (all time). */
  totalDevices: number
  lastPlayedAt: number
  category: string
  publisher: string
}

/** A game installed on at least one machine of the branch (docs/GAME_CATALOG_PLAN.md). */
export type ChainCatalogGame = {
  gameId: string
  name: string
  /** Machines that have it installed. */
  stations: number
  firstSeenAt: number
  /** All-time plays (0 = installed, never played). */
  plays: number
}

export type ChainDishRange = { code: string; name: string; category: string; orders: number; revenue: number }

export type ChainClosedSession = {
  user: string
  pcId: string
  startedAt: number
  endedAt: number
  chargedSeconds: number
  chargedAmount: number
}

export type ChainStationUsage = { usageSeconds: number; revenue: number; sessions: number; activeDays: number }

export type BranchChainFields = {
  games: ChainGameRange[] | null
  /** Games installed on the branch's machines; null before the catalog upgrade. Not per period. */
  catalog: ChainCatalogGame[] | null
  dishes: ChainDishRange[] | null
  /** F&B revenue / orders per hour of day (UTC+0 hour index as stored on chain). */
  fnbHourly: { revenue: number[]; orders: number[] } | null
  fnbDaily: Array<{ day: number; revenue: number; orders: number }> | null
  sessionHourly: { starts: number[]; ends: number[]; usageSeconds: number[] } | null
  closedSessions: ChainClosedSession[] | null
  closedSessionTotal: number
  /** Keyed by pcId (lower case). */
  stationUsage: Map<string, ChainStationUsage> | null
  /** One entry per day of the window. */
  stationSeries: Array<{ day: number; added: number; deactivated: number; reactivated: number }> | null
  activeMembers: { value: number; exact: boolean } | null
  peakConcurrent: { peaks: number[]; activeNow: number } | null
}

export const EMPTY_CHAIN_FIELDS: BranchChainFields = {
  games: null,
  catalog: null,
  dishes: null,
  fnbHourly: null,
  fnbDaily: null,
  sessionHourly: null,
  closedSessions: null,
  closedSessionTotal: 0,
  stationUsage: null,
  stationSeries: null,
  activeMembers: null,
  peakConcurrent: null,
}

export type ChainCampaignStats = {
  createdAt: number
  grants: number
  grantedAmount: number
  /** Top-ups / bills that triggered the campaign (VND). */
  triggerAmount: number
  members: number
}

export type ChainCampaignExec = {
  campaignId: number
  customer: string
  baseAmount: number
  finalAmount: number
  timestamp: number
}

/** Hệ mới chưa có chiến dịch loyalty: không có số liệu theo ngày. */
export async function loadCampaignDaily(
  _agent: string,
  _loyalty: string,
  _id: number,
  _fromDay: number,
  _toDay: number,
): Promise<Array<{ day: number; grants: number; points: number }> | null> {
  return null
}

/** Hệ mới chưa có chiến dịch loyalty: không có nhật ký thực thi. */
export async function loadCampaignExecLogByCampaign(
  _agent: string,
  _loyalty: string,
  _campaignId: number,
  _offset = 0,
  _limit = 50,
): Promise<{ total: number; rows: ChainCampaignExec[] } | null> {
  return null
}
