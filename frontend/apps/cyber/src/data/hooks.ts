import { useEffect, useMemo, useState } from 'react'
import { memberOf, playableSec, STAFF_BRANCH, useCyber, zonePrice } from './store'
import type { PlayerSession } from './types'
import {
  ALERTS,
  BRANCHES,
  FOODS,
  GAME_SHARES,
  GAMES,
  HOURLY,
  PLAYER,
  SHIFT,
  VOUCHER_SHOP,
  VOUCHERS,
  ZONES,
} from './mock'
import {
  BRANCH_DETAILS,
  BRANCH_REVENUE,
  CAMPAIGNS,
  MODULE_REVENUE,
  PERMISSION_CATALOG,
  POSITIONS,
  PRICE_PLANS,
  SHIFTS,
  STAFF,
  TIME_PACKAGES,
  WALLET_LIABILITY,
} from './mock-owner'

/*
 * Nguồn dữ liệu của mọi màn hình. Hiện trả dữ liệu giả; khi module NET có contract/indexer,
 * chỉ cần đổi phần thân các hook này (vd. sang TanStack Query), component không đổi.
 */

export function useOwnerOverview() {
  return { branches: BRANCHES, hourly: HOURLY, gameShares: GAME_SHARES, alerts: ALERTS }
}

export function useBranchFloor(branchId: string) {
  const { state } = useCyber()
  const pcs = state.floors[branchId] ?? EMPTY
  return { zones: ZONES, pcs, shift: SHIFT }
}
const EMPTY: never[] = []

/** Chi nhánh manager được giao (hiện 3 chi nhánh đầu) và ca đang chạy. */
export function useManagerScope() {
  return { branches: BRANCHES.slice(0, 3), shift: SHIFT, shiftRevenue: 5_100_000 }
}

/** Yêu cầu từ khách của một chi nhánh (mặc định chi nhánh của quầy demo). */
export function useCustomerRequests(branchId = STAFF_BRANCH) {
  const { state } = useCyber()
  return useMemo(() => state.requests.filter((r) => (r.branchId ?? STAFF_BRANCH) === branchId), [state.requests, branchId])
}

/** Dữ liệu của người chơi đang đăng nhập (app webview). */
export function usePlayer() {
  const { state } = useCyber()
  const { memberId, branchId, pcId } = state.player
  const player = memberOf(state, memberId) ?? { ...PLAYER, points: 0, lastVisit: '', homeBranch: branchId, buckets: [] }
  const pc = pcId ? state.floors[branchId]?.find((p) => p.id === pcId) : undefined
  const session: PlayerSession | null = pc?.session
    ? {
        pcId: pc.id,
        zoneName: ZONES.find((z) => z.id === pc.zoneId)?.name ?? pc.zoneId,
        pricePerHour: zonePrice(pc.zoneId),
        startedAt: pc.session.startedAt,
        usedSec: pc.session.elapsedSec,
        remainingSec: playableSec(player.mainBalance, zonePrice(pc.zoneId)),
      }
    : null
  return {
    player,
    session,
    branchId,
    language: state.player.language,
    recentGames: GAMES.filter((g) => g.lastPlayed),
    foods: FOODS,
    walletTx: state.walletTx[memberId] ?? [],
    vouchers: VOUCHERS,
    voucherShop: VOUCHER_SHOP,
  }
}

/** Đếm ngược theo giây (thời gian còn lại của phiên chơi). */
export function useCountdown(initialSec: number): number {
  const [left, setLeft] = useState(initialSec)
  useEffect(() => {
    setLeft(initialSec)
    const id = setInterval(() => setLeft((s) => (s > 0 ? s - 1 : 0)), 1000)
    return () => clearInterval(id)
  }, [initialSec])
  return left
}

// ─── Owner ────────────────────────────────────────────────────────────
// Nguồn thật sau này: BranchRegistry + SalesSettings (chi nhánh), Permission + Duty (nhân sự, ca),
// Ledger.rollup / moduleRollup (doanh thu), AgentUserRegistry + Ledger.bucketsOf (hội viên), event + indexer (nhật ký).

export function useOwnerBranches() {
  return BRANCH_DETAILS
}

export function branchName(id: string) {
  return BRANCH_DETAILS.find((b) => b.id === id)?.name ?? id
}

export function useOwnerStaff() {
  return { staff: STAFF, positions: POSITIONS, shifts: SHIFTS, catalog: PERMISSION_CATALOG }
}

export function useOwnerShifts() {
  const { state } = useCyber()
  return { shifts: SHIFTS, staff: STAFF, positions: POSITIONS, closeouts: state.closeouts, branches: BRANCH_DETAILS }
}

export function useOwnerRevenue() {
  return { modules: MODULE_REVENUE, branches: BRANCH_REVENUE, liability: WALLET_LIABILITY, hourly: HOURLY }
}

export function useOwnerMembers() {
  return useCyber().state.members
}

export function useOwnerPricing() {
  return { plans: PRICE_PLANS, packages: TIME_PACKAGES, zones: ZONES }
}

export function useOwnerCampaigns() {
  return CAMPAIGNS
}

export function useOwnerAudit() {
  return useCyber().state.audit
}
