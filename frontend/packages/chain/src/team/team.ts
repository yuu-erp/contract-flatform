import { normalizeHexAddress } from '../address'
import { asBigInt, asBool, asNumber, asRecord, asString, unwrapValue } from '../normalize'
import { PERM_CATALOG, validateMasks, type PermMasks } from './perm-catalog'

/*
 * Manager dựng đội ngũ chi nhánh (docs/modules/shared-permission-duty.md):
 *   ca làm (Duty) → vị trí + mặt nạ quyền (Permission) → xếp nhân viên vào (ca, vị trí) (Duty.setAssignments).
 * Nhân viên vào ca (`checkIn`) thì `Permission.can()` mới đúng với các quyền của vị trí.
 * `createChainTeam` gọi contract thật; `createMockTeam` giữ trong bộ nhớ. Cùng giao diện `BranchTeam`.
 */

export type ShiftInput = { name: string; startMin: number; endMin: number; /** bit 0 = Thứ 2 … bit 6 = CN */ weekdays: number }
export type TeamShift = ShiftInput & { id: number; active: boolean }
export type TeamPosition = { id: number; name: string; active: boolean; perms: PermMasks }
export type Assignment = { shiftId: number; positionId: number }
export type DutySession = Assignment & { startedAt: number; scheduledEnd: number; hardEnd: number }

export interface BranchTeam {
  readonly simulated: boolean
  shifts(branchId: number): Promise<TeamShift[]>
  createShift(branchId: number, input: ShiftInput): Promise<number>
  updateShift(shiftId: number, input: ShiftInput): Promise<void>
  setShiftActive(shiftId: number, active: boolean): Promise<void>
  positions(branchId: number): Promise<TeamPosition[]>
  createPosition(branchId: number, name: string, perms: PermMasks): Promise<number>
  /** Ghi lại mặt nạ của các module có thay đổi. */
  setPositionPerms(positionId: number, perms: PermMasks): Promise<void>
  setPositionActive(positionId: number, active: boolean): Promise<void>
  assignments(branchId: number, account: string): Promise<Assignment[]>
  /** Thay toàn bộ phân công của nhân viên. */
  setAssignments(branchId: number, account: string, list: Assignment[]): Promise<void>
  /** Phiên trực còn hạn của ví (`null` = không trực). */
  duty(branchId: number, account: string): Promise<DutySession | null>
  /** Ví đang chọn tự vào ca. */
  checkIn(branchId: number, shiftId: number, positionId: number): Promise<void>
  checkOut(branchId: number): Promise<void>
  can(branchId: number, account: string, moduleId: number, bit: number): Promise<boolean>
}

const MAX_SHIFTS = 16
const MAX_POSITIONS = 32
export const WEEKDAY_LABEL = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
export const ALL_WEEKDAYS = 0x7f

export function validateShiftInput(input: ShiftInput): string | null {
  const name = input.name.trim()
  if (!name || new TextEncoder().encode(name).length > 32) return 'Tên ca 1–32 byte'
  const okMin = (m: number) => Number.isInteger(m) && m >= 0 && m < 1440
  if (!okMin(input.startMin) || !okMin(input.endMin)) return 'Giờ ca không hợp lệ'
  if (input.startMin === input.endMin) return 'Giờ bắt đầu và kết thúc trùng nhau'
  if (!(input.weekdays > 0 && input.weekdays <= ALL_WEEKDAYS)) return 'Chọn ít nhất một ngày trong tuần'
  return null
}

export function validatePositionName(name: string): string | null {
  const n = name.trim()
  return !n || new TextEncoder().encode(n).length > 50 ? 'Tên vị trí 1–50 byte' : null
}

export function weekdaysText(mask: number): string {
  if (mask === ALL_WEEKDAYS) return 'Cả tuần'
  return WEEKDAY_LABEL.filter((_, i) => (mask >> i) & 1).join(', ')
}

function assertOk(error: string | null) {
  if (error) throw new Error(error)
}

function asIds(value: unknown): number[] {
  const raw = unwrapValue(value)
  return Array.isArray(raw) ? raw.map(asNumber) : []
}

const SHIFT_FIELDS = ['branchId', 'startMin', 'endMin', 'weekdays', 'active', 'name'] as const
const POSITION_FIELDS = ['branchId', 'active', 'name'] as const
const ASSIGN_FIELDS = ['shiftId', 'positionId'] as const
const SESSION_FIELDS = ['shiftId', 'positionId', 'startedAt', 'scheduledEnd', 'hardEnd', 'source', 'deviceId'] as const

// ─── Bản chạy trên chain ────────────────────────────────────────────────

/** Phần Duty cần dùng (lớp `DutyContract` sinh từ ABI thoả kiểu này). */
export type DutyWriter = {
  shiftsOf(branchId: unknown): Promise<unknown>
  getShift(shiftId: unknown): Promise<unknown>
  createShift(branchId: unknown, name: unknown, startMin: unknown, endMin: unknown, weekdays: unknown): Promise<unknown>
  updateShift(shiftId: unknown, name: unknown, startMin: unknown, endMin: unknown, weekdays: unknown): Promise<unknown>
  setShiftActive(shiftId: unknown, active: unknown): Promise<unknown>
  assignmentsOf(branchId: unknown, account: unknown): Promise<unknown>
  setAssignments(branchId: unknown, account: unknown, list: unknown): Promise<unknown>
  activeSessionOf(branchId: unknown, account: unknown): Promise<unknown>
  checkIn(branchId: unknown, shiftId: unknown, positionId: unknown, deviceId: unknown): Promise<unknown>
  checkOut(branchId: unknown): Promise<unknown>
}

export type PermissionWriter = {
  positionsOf(branchId: unknown): Promise<unknown>
  getPosition(positionId: unknown): Promise<unknown>
  permsOf(positionId: unknown, moduleId: unknown): Promise<unknown>
  createPosition(branchId: unknown, name: unknown, moduleIds: unknown, masks: unknown): Promise<unknown>
  setPositionPerms(positionId: unknown, moduleId: unknown, mask: unknown): Promise<unknown>
  setPositionActive(positionId: unknown, active: unknown): Promise<unknown>
  can(branchId: unknown, account: unknown, moduleId: unknown, perm: unknown): Promise<unknown>
}

export function toTeamShift(id: number, raw: unknown): TeamShift {
  const s = asRecord(raw, SHIFT_FIELDS)
  return {
    id,
    name: asString(s.name),
    startMin: asNumber(s.startMin),
    endMin: asNumber(s.endMin),
    weekdays: asNumber(s.weekdays),
    active: asBool(s.active),
  }
}

function toAssignments(raw: unknown): Assignment[] {
  const list = unwrapValue(raw)
  if (!Array.isArray(list)) return []
  return list.map((item) => {
    const a = asRecord(item, ASSIGN_FIELDS)
    return { shiftId: asNumber(a.shiftId), positionId: asNumber(a.positionId) }
  })
}

export function toDutySession(raw: unknown, now: number): DutySession | null {
  const r = asRecord(raw, ['active', 's'])
  if (!asBool(r.active)) return null
  const s = asRecord(r.s, SESSION_FIELDS)
  const session = {
    shiftId: asNumber(s.shiftId),
    positionId: asNumber(s.positionId),
    startedAt: asNumber(s.startedAt),
    scheduledEnd: asNumber(s.scheduledEnd),
    hardEnd: asNumber(s.hardEnd),
  }
  return session.hardEnd > now ? session : null
}

export function createChainTeam(
  duty: DutyWriter,
  permission: PermissionWriter,
  now: () => number = () => Math.floor(Date.now() / 1000),
): BranchTeam {
  const lastId = async (list: Promise<unknown>) => {
    const ids = asIds(await list)
    return ids[ids.length - 1] ?? 0
  }
  const readPerms = async (positionId: number): Promise<PermMasks> => {
    const masks: PermMasks = {}
    for (const mod of PERM_CATALOG) {
      const m = asBigInt(await permission.permsOf(String(positionId), String(mod.moduleId)))
      if (m) masks[mod.moduleId] = m
    }
    return masks
  }

  return {
    simulated: false,

    async shifts(branchId) {
      const ids = asIds(await duty.shiftsOf(String(branchId)))
      return Promise.all(ids.map(async (id) => toTeamShift(id, await duty.getShift(String(id)))))
    },

    async createShift(branchId, input) {
      assertOk(validateShiftInput(input))
      await duty.createShift(String(branchId), input.name.trim(), String(input.startMin), String(input.endMin), String(input.weekdays))
      return lastId(duty.shiftsOf(String(branchId)))
    },

    async updateShift(shiftId, input) {
      assertOk(validateShiftInput(input))
      await duty.updateShift(String(shiftId), input.name.trim(), String(input.startMin), String(input.endMin), String(input.weekdays))
    },

    async setShiftActive(shiftId, active) {
      await duty.setShiftActive(String(shiftId), active)
    },

    async positions(branchId) {
      const ids = asIds(await permission.positionsOf(String(branchId)))
      return Promise.all(
        ids.map(async (id) => {
          const p = asRecord(await permission.getPosition(String(id)), POSITION_FIELDS)
          return { id, name: asString(p.name), active: asBool(p.active), perms: await readPerms(id) }
        }),
      )
    },

    async createPosition(branchId, name, perms) {
      assertOk(validatePositionName(name) ?? validateMasks(perms))
      const mods = Object.entries(perms).filter(([, m]) => m !== 0n)
      await permission.createPosition(
        String(branchId),
        name.trim(),
        mods.map(([id]) => String(id)),
        mods.map(([, m]) => m.toString()),
      )
      return lastId(permission.positionsOf(String(branchId)))
    },

    async setPositionPerms(positionId, perms) {
      assertOk(validateMasks(perms))
      const cur = await readPerms(positionId)
      for (const mod of PERM_CATALOG) {
        const next = perms[mod.moduleId] ?? 0n
        if (next !== (cur[mod.moduleId] ?? 0n)) {
          await permission.setPositionPerms(String(positionId), String(mod.moduleId), next.toString())
        }
      }
    },

    async setPositionActive(positionId, active) {
      await permission.setPositionActive(String(positionId), active)
    },

    async assignments(branchId, account) {
      return toAssignments(await duty.assignmentsOf(String(branchId), normalizeHexAddress(account)))
    },

    async setAssignments(branchId, account, list) {
      await duty.setAssignments(
        String(branchId),
        normalizeHexAddress(account),
        list.map((a) => ({ shiftId: String(a.shiftId), positionId: String(a.positionId) })),
      )
    },

    async duty(branchId, account) {
      return toDutySession(await duty.activeSessionOf(String(branchId), normalizeHexAddress(account)), now())
    },

    async checkIn(branchId, shiftId, positionId) {
      await duty.checkIn(String(branchId), String(shiftId), String(positionId), '0')
    },

    async checkOut(branchId) {
      await duty.checkOut(String(branchId))
    },

    async can(branchId, account, moduleId, bit) {
      return asBool(await permission.can(String(branchId), normalizeHexAddress(account), String(moduleId), String(bit)))
    },
  }
}

// ─── Bản giả lập ────────────────────────────────────────────────────────

/**
 * Đội ngũ trong bộ nhớ, cùng luật chính như contract (trần, cùng chi nhánh, bit "chỉ Manager").
 * Không kiểm cửa sổ giờ vào ca. `managers` = ví có quyền như Manager (`can` luôn đúng).
 */
export function createMockTeam(
  me: () => string,
  managers: string[] = [],
  now: () => number = () => Math.floor(Date.now() / 1000),
): BranchTeam {
  const shifts = new Map<number, TeamShift & { branchId: number }>()
  const positions = new Map<number, TeamPosition & { branchId: number }>()
  const assign = new Map<string, Assignment[]>()
  const sessions = new Map<string, DutySession>()
  const mgr = new Set(managers.map(normalizeHexAddress))
  let nextShift = 1
  let nextPos = 1
  const key = (branchId: number, account: string) => `${branchId}:${normalizeHexAddress(account)}`
  const shiftOf = (id: number) => {
    const s = shifts.get(id)
    if (!s) throw new Error(`Không có ca #${id}`)
    return s
  }
  const posOf = (id: number) => {
    const p = positions.get(id)
    if (!p) throw new Error(`Không có vị trí #${id}`)
    return p
  }
  const copyPos = ({ id, name, active, perms }: TeamPosition) => ({ id, name, active, perms: { ...perms } })

  return {
    simulated: true,

    async shifts(branchId) {
      return [...shifts.values()].filter((s) => s.branchId === branchId).map(({ branchId: _b, ...s }) => s)
    },

    async createShift(branchId, input) {
      assertOk(validateShiftInput(input))
      if ([...shifts.values()].filter((s) => s.branchId === branchId).length >= MAX_SHIFTS) throw new Error('Tối đa 16 ca / chi nhánh')
      const id = nextShift++
      shifts.set(id, { ...input, name: input.name.trim(), id, branchId, active: true })
      return id
    },

    async updateShift(shiftId, input) {
      assertOk(validateShiftInput(input))
      Object.assign(shiftOf(shiftId), { ...input, name: input.name.trim() })
    },

    async setShiftActive(shiftId, active) {
      shiftOf(shiftId).active = active
    },

    async positions(branchId) {
      return [...positions.values()].filter((p) => p.branchId === branchId).map(copyPos)
    },

    async createPosition(branchId, name, perms) {
      assertOk(validatePositionName(name) ?? validateMasks(perms))
      if ([...positions.values()].filter((p) => p.branchId === branchId).length >= MAX_POSITIONS) {
        throw new Error('Tối đa 32 vị trí / chi nhánh')
      }
      const id = nextPos++
      positions.set(id, { id, branchId, name: name.trim(), active: true, perms: { ...perms } })
      return id
    },

    async setPositionPerms(positionId, perms) {
      assertOk(validateMasks(perms))
      const p = posOf(positionId)
      if (!p.active) throw new Error('Vị trí đã ngừng')
      p.perms = { ...perms }
    },

    async setPositionActive(positionId, active) {
      posOf(positionId).active = active
    },

    async assignments(branchId, account) {
      return [...(assign.get(key(branchId, account)) ?? [])]
    },

    async setAssignments(branchId, account, list) {
      for (const a of list) {
        const s = shiftOf(a.shiftId)
        const p = posOf(a.positionId)
        if (s.branchId !== branchId || p.branchId !== branchId) throw new Error('Ca / vị trí không thuộc chi nhánh')
        if (!s.active || !p.active) throw new Error('Ca / vị trí đã ngừng')
      }
      assign.set(key(branchId, account), [...list])
    },

    async duty(branchId, account) {
      const s = sessions.get(key(branchId, account))
      return s && s.hardEnd > now() ? { ...s } : null
    },

    async checkIn(branchId, shiftId, positionId) {
      const k = key(branchId, me())
      if (!(assign.get(k) ?? []).some((a) => a.shiftId === shiftId && a.positionId === positionId)) {
        throw new Error('Chưa được xếp vào ca / vị trí này')
      }
      const cur = sessions.get(k)
      if (cur && cur.hardEnd > now()) throw new Error('Đang trong ca')
      const t = now()
      sessions.set(k, { shiftId, positionId, startedAt: t, scheduledEnd: t + 8 * 3600, hardEnd: t + 10 * 3600 })
    },

    async checkOut(branchId) {
      if (!sessions.delete(key(branchId, me()))) throw new Error('Không có ca đang mở')
    },

    async can(branchId, account, moduleId, bit) {
      if (mgr.has(normalizeHexAddress(account))) return true
      const s = sessions.get(key(branchId, account))
      if (!s || s.hardEnd <= now()) return false
      const p = positions.get(s.positionId)
      return !!p?.active && (((p.perms[moduleId] ?? 0n) >> BigInt(bit)) & 1n) === 1n
    },
  }
}
