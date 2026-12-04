import { Role } from '@meta-platform/chain'
import { mapPool, safe } from '@/contracts/chain-overview'
import { platformSource } from '@/contracts/platform-source'

/** Store id prefix used in the global filter for branches read from chain. */
export const CHAIN_STORE_PREFIX = 'chain:'

/** `repaired`: separator was missing on chain and FE split it back (still usable). */
export type CoordStatus = 'ok' | 'repaired' | 'missing' | 'invalid' | 'outside_vn'

export type GeoPoint = { lat: number; lng: number }

/**
 * Contract set of one branch (same resolution as cyber-game's
 * ContractManager.initializeByDomain):
 *   NetCafeV3Factory.getBranchNetCafeContracts(agent, branchId) → NetCafe proxies
 *   LoyaltyFactory.getContractsByAgent(agent, branchId)         → LoyaltySystem
 * null fields = module not provisioned for that branch.
 */
export type BranchContractSet = {
  netCafe: {
    user: string
    management: string
    session: string
    topUp: string
    spend: string
    station: string
    dashboard: string
  } | null
  loyalty: string | null
}

/**
 * One branch as stored in EnhancedAgentManagement.mBranchIdToBranch, plus its
 * contract set and station counts read from its own NetCafe contracts
 * (`machines` null when the branch has no NetCafe set).
 */
export type ChainBranch = {
  id: string
  /** Ví chủ agent (AgentRegistry.getAgent(agentId).owner). */
  agent: string
  /** Id agent trên AgentRegistry của hệ mới. */
  agentId: number
  branchId: string
  name: string
  location: string
  phone: string
  domain: string
  isMain: boolean
  createdAt: number
  rawLongLat: string
  coords: GeoPoint | null
  coordStatus: CoordStatus
  contracts: BranchContractSet
  /** NetCafeManagement.getStationIds().length — machines registered at the branch. */
  machines: number | null
  /** NetCafeStation.getTotalOnlineStations() — machines with an active session now. */
  onlineMachines: number | null
}

// Vietnam bounding box (mainland + islands), generous on purpose.
const VN_BOUNDS = { minLat: 8.0, maxLat: 23.6, minLng: 102.0, maxLng: 117.5 }

function inVietnam(point: GeoPoint) {
  return (
    point.lat >= VN_BOUNDS.minLat &&
    point.lat <= VN_BOUNDS.maxLat &&
    point.lng >= VN_BOUNDS.minLng &&
    point.lng <= VN_BOUNDS.maxLng
  )
}

/**
 * "10.762622106.660172" (two decimals glued together): accept only if exactly
 * one split gives a point inside Vietnam, in either order.
 */
function splitGluedPair(text: string): GeoPoint | null {
  if (!/^-?\d+\.\d+-?\d+\.\d+$/.test(text)) return null
  const firstDot = text.indexOf('.')
  const secondDot = text.indexOf('.', firstDot + 1)
  const matches: GeoPoint[] = []
  for (let cut = firstDot + 2; cut < secondDot; cut += 1) {
    const a = Number(text.slice(0, cut))
    const b = Number(text.slice(cut))
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue
    if (inVietnam({ lat: a, lng: b })) matches.push({ lat: a, lng: b })
    else if (inVietnam({ lat: b, lng: a })) matches.push({ lat: b, lng: a })
  }
  return matches.length === 1 ? matches[0] : null
}

/**
 * The field is called `longlat` on chain but the creation scripts write
 * "lat,lng" (e.g. "10.762622,106.660172"). Accept either order: in Vietnam the
 * latitude is always < 24 and the longitude always > 100, so the order can be
 * told apart. "0,0" is the placeholder the scripts use when nothing was picked.
 */
export function parseLongLat(raw: string): { coords: GeoPoint | null; status: CoordStatus } {
  const text = (raw ?? '').trim()
  if (!text) return { coords: null, status: 'missing' }
  const parts = text
    .replace(/[()]/g, '')
    .split(/[,;|/\s]+/)
    .filter(Boolean)
    .map(Number)
  if (parts.length === 1 && Number.isNaN(parts[0])) {
    // Separator lost on chain, e.g. "10.762622106.660172" → try every split.
    const repaired = splitGluedPair(text)
    return repaired ? { coords: repaired, status: 'repaired' } : { coords: null, status: 'invalid' }
  }
  if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n))) {
    return { coords: null, status: 'invalid' }
  }
  const [a, b] = parts
  if (a === 0 && b === 0) return { coords: null, status: 'missing' }
  const asLatLng = { lat: a, lng: b }
  const asLngLat = { lat: b, lng: a }
  if (inVietnam(asLatLng)) return { coords: asLatLng, status: 'ok' }
  if (inVietnam(asLngLat)) return { coords: asLngLat, status: 'ok' }
  if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return { coords: asLatLng, status: 'outside_vn' }
  return { coords: null, status: 'invalid' }
}

/** A branch that was turned off (isActive = false). */
export type InactiveBranch = {
  agent: string
  agentId: number
  branchId: string
  name: string
  /** Unix seconds. */
  createdAt: number
  /**
   * Unix seconds from EnhancedAgentManagement.branchDeactivatedAt. 0 = turned off before
   * the contract tracked it; null = the view is not deployed (time unknown).
   */
  deactivatedAt: number | null
}

export type BranchDirectory = { branches: ChainBranch[]; inactive: InactiveBranch[] }

/** Hệ mới không có bộ NetCafe/Loyalty riêng từng chi nhánh: module đi qua Ledger + quyền. */
const NO_CONTRACT_SET: BranchContractSet = { netCafe: null, loyalty: null }

/** BranchRegistry.status: 1 hoạt động, 2 tạm dừng, 3 đã xoá. */
const BRANCH_ACTIVE = 1

export async function loadChainBranches(from: string | undefined): Promise<ChainBranch[]> {
  return (await loadBranchDirectory(from)).branches
}

/**
 * Mọi chi nhánh trên BranchRegistry (id 1..branchCount): hồ sơ (tên, địa chỉ, SĐT, toạ độ)
 * + ví chủ agent. Chi nhánh tạm dừng / đã xoá vào `inactive` (để tính rời mạng).
 */
export async function loadBranchDirectory(_from: string | undefined): Promise<BranchDirectory> {
  const { agents, branches: registry } = platformSource()
  const count = await registry.branchCount()
  const ids = Array.from({ length: count }, (_, index) => index + 1)
  const owners = new Map<number, Promise<string>>()
  const ownerOf = (agentId: number) => {
    let owner = owners.get(agentId)
    if (!owner) {
      owner = safe(async () => (await agents.getAgent(agentId)).owner, '')
      owners.set(agentId, owner)
    }
    return owner
  }

  const inactive: InactiveBranch[] = []
  const rows = await mapPool(ids, 6, async (id) => {
    const view = await safe(() => registry.getBranch(id), null)
    if (!view || view.agentId <= 0) return null
    const [record, agent] = await Promise.all([
      view.profileDocId > 0n ? safe(() => registry.getBranchProfile(id), null) : Promise.resolve(null),
      ownerOf(view.agentId),
    ])
    const profile = record?.profile
    const name = profile?.name?.trim() || `Chi nhánh #${id}`
    if (view.status !== BRANCH_ACTIVE) {
      inactive.push({
        agent,
        agentId: view.agentId,
        branchId: String(id),
        name,
        createdAt: view.createdAt,
        // Registry chỉ giữ updatedAt: lần đổi trạng thái gần nhất.
        deactivatedAt: view.updatedAt || null,
      })
      return null
    }
    const longlat = profile?.longlat ?? ''
    const { coords, status } = parseLongLat(longlat)
    const branch: ChainBranch = {
      id: `${CHAIN_STORE_PREFIX}${view.agentId}:${id}`,
      agent,
      agentId: view.agentId,
      branchId: String(id),
      name,
      location: profile?.location ?? '',
      phone: profile?.phone ?? '',
      domain: record?.domain ?? '',
      isMain: view.isMain,
      createdAt: view.createdAt,
      rawLongLat: longlat,
      coords,
      coordStatus: status,
      contracts: NO_CONTRACT_SET,
      // Số máy nằm ở module NET (NetCatalog), chưa nối vào PlatformContracts.
      machines: null,
      onlineMachines: null,
    }
    return branch
  })

  const branches = rows
    .filter((row): row is ChainBranch => row != null)
    .sort(
      (left, right) =>
        left.agentId - right.agentId ||
        Number(right.isMain) - Number(left.isMain) ||
        Number(left.branchId) - Number(right.branchId),
    )
  return { branches, inactive }
}

export type BranchPerson = { wallet: string; name: string; phone: string; role: 'manager' | 'coOwner' }

/** Thành viên vai trò Quản lý / Chủ của một chi nhánh (AgentAccess.membersOf). */
export async function loadBranchPeople(
  _from: string | undefined,
  _agent: string,
  branchId: string,
): Promise<BranchPerson[]> {
  const access = platformSource().agentAccess
  const id = Number(branchId)
  const total = await access.memberCountOf(id)
  const people: BranchPerson[] = []
  for (let offset = 0; offset < total; offset += 50) {
    const rows = await access.membersOf(id, offset, 50)
    for (const row of rows) {
      if (row.role < Role.Manager) continue
      people.push({
        wallet: row.account,
        name: '',
        phone: '',
        role: row.role >= Role.Owner ? 'coOwner' : 'manager',
      })
    }
    if (rows.length === 0) break
  }
  return people
}
