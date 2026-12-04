import {
  AgentAccessApi,
  AgentAccessContract,
  AgentRegistryApi,
  AgentRegistryContract,
  ALL_WEEKDAYS,
  BranchRegistryApi,
  BranchRegistryContract,
  createChainBranchStaff,
  formatWalletAddress,
  hasBit,
  missingTeamKeys,
  parsePlatformDeployments,
  PERM_CATALOG,
  permLabels,
  toggleBit,
  useTeam,
  validateMasks,
  validateNewMember,
  validatePositionName,
  validateShiftInput,
  WEEKDAY_LABEL,
  weekdaysText,
  type Assignment,
  type BranchStaff,
  type BranchStaffMember,
  type BranchTeam,
  type DutySession,
  type PermMasks,
  type ShiftInput,
  type TeamPosition,
  type TeamShift,
} from '@meta-platform/chain'
import { BadgeCheck, CalendarClock, Pencil, Plus, Trash2, UserPlus, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useChainEnabled } from '../../chain/ChainRoot'
import { cyberDeployments } from '../../chain/deployments'
import { useGate } from '../../chain/RoleGate'
import { DEMO_BRANCH, demoStaff, demoTeam } from '../shared/demoTeam'
import { ContentPanel, PageHead } from '../../layout/DashboardLayout'
import { Button, Card, CardBody, CardHeader, Dialog, Field, Notice, Select, Table, Td, TextInput, Th, Toggle, Tr, cn } from '../../ui'

/*
 * Manager dựng đội ngũ chi nhánh (docs/modules/shared-permission-duty.md):
 *   1. ca làm (Duty) → 2. vị trí + quyền (Permission) → 3. thêm Staff (AgentAccess) và xếp vào (ca, vị trí).
 * Nhân viên vào ca ở màn Staff thì mới có quyền của vị trí (vd. đăng ký hội viên, cấp OTP).
 * Bản demo (không ví) chạy `createMockTeam` + `createMockBranchStaff` trong bộ nhớ.
 */

export function ManagerTeam() {
  return useChainEnabled() ? <ChainTeam /> : <TeamView team={demoTeam} staff={demoStaff} branchId={DEMO_BRANCH} />
}

function ChainTeam() {
  const gate = useGate()
  const team = useTeam(cyberDeployments)
  const staff = useMemo(() => {
    if (!gate) return null
    const addr = parsePlatformDeployments(cyberDeployments)
    return createChainBranchStaff({
      branches: new BranchRegistryApi(new BranchRegistryContract(gate.account, addr.branches)),
      access: new AgentAccessApi(new AgentAccessContract(gate.account, addr.agentAccess)),
      agents: new AgentRegistryApi(new AgentRegistryContract(gate.account, addr.agents)),
    })
  }, [gate])
  const missing = missingTeamKeys(cyberDeployments)
  if (missing.length) {
    return (
      <ContentPanel>
        <Notice tone="danger">
          Deployments chưa có <code>{missing.join(', ')}</code> (Duty / Permission). Chạy <code>make deploy-staff</code> rồi điền địa chỉ.
        </Notice>
      </ContentPanel>
    )
  }
  if (!gate || !team || !staff) return <ContentPanel>Đang nối ví…</ContentPanel>
  return <TeamView team={team} staff={staff} branchId={gate.branchId} />
}

type Data = {
  shifts: TeamShift[]
  positions: TeamPosition[]
  members: (BranchStaffMember & { assignments: Assignment[]; duty: DutySession | null })[]
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
export const toHm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const fromHm = (s: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim())
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN
}

export function TeamView({ team, staff, branchId }: { team: BranchTeam; staff: BranchStaff; branchId: number }) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [shiftDialog, setShiftDialog] = useState<TeamShift | 'new' | null>(null)
  const [posDialog, setPosDialog] = useState<TeamPosition | 'new' | null>(null)
  const [assignFor, setAssignFor] = useState<Data['members'][number] | null>(null)
  const [adding, setAdding] = useState(false)

  const reload = useCallback(async () => {
    try {
      const [shifts, positions, all] = await Promise.all([team.shifts(branchId), team.positions(branchId), staff.members(branchId)])
      const members = await Promise.all(
        all
          .filter((m) => m.role === 'staff')
          .map(async (m) => ({ ...m, assignments: await team.assignments(branchId, m.account), duty: await team.duty(branchId, m.account) })),
      )
      setData({ shifts, positions, members })
    } catch (e) {
      setError(errText(e))
    }
  }, [team, staff, branchId])

  useEffect(() => {
    void reload()
  }, [reload])

  const run = async (label: string, action: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      await action()
      setDone(label)
      await reload()
      return true
    } catch (e) {
      setError(errText(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  const shifts = data?.shifts ?? []
  const positions = data?.positions ?? []
  const members = data?.members ?? []
  const shiftName = (id: number) => shifts.find((s) => s.id === id)?.name ?? `#${id}`
  const posName = (id: number) => positions.find((p) => p.id === id)?.name ?? `#${id}`

  return (
    <ContentPanel>
      <PageHead title="Ca, vị trí & nhân viên" meta={`Chi nhánh #${branchId} · ${team.simulated ? 'giả lập' : 'on-chain'}`} />
      {team.simulated ? <Notice tone="warn">Bản demo trong bộ nhớ (mất khi tải lại).</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {done ? <Notice>{done}</Notice> : null}

      <Card>
        <CardHeader
          title={<Step n={1} icon={<CalendarClock className="size-4" />}>Ca làm</Step>}
          extra={
            <Button size="sm" variant="play" icon={<Plus className="size-3.5" />} disabled={busy} onClick={() => setShiftDialog('new')}>
              Tạo ca
            </Button>
          }
        />
        <CardBody>
          {shifts.length === 0 ? (
            <Empty>Chưa có ca. Ví dụ: Ca sáng 06:00–14:00, Ca chiều 14:00–22:00, Ca đêm 22:00–06:00.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Ca</Th>
                  <Th>Giờ</Th>
                  <Th>Ngày</Th>
                  <Th align="center">Đang dùng</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {shifts.map((s) => (
                  <Tr key={s.id}>
                    <Td className="font-bold">{s.name}</Td>
                    <Td>
                      {toHm(s.startMin)}–{toHm(s.endMin)}
                      {s.endMin <= s.startMin ? <span className="ml-1 text-xs text-ink-dim">(qua đêm)</span> : null}
                    </Td>
                    <Td className="text-ink-muted">{weekdaysText(s.weekdays)}</Td>
                    <Td align="center">
                      <Toggle
                        label={`Dùng ca ${s.name}`}
                        checked={s.active}
                        disabled={busy}
                        onChange={(v) => void run(`${v ? 'Mở' : 'Ngừng'} ca ${s.name}`, () => team.setShiftActive(s.id, v))}
                      />
                    </Td>
                    <Td align="right">
                      <Button size="sm" aria-label={`Sửa ca ${s.name}`} icon={<Pencil className="size-3.5" />} disabled={busy} onClick={() => setShiftDialog(s)}>
                        Sửa
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={<Step n={2} icon={<BadgeCheck className="size-4" />}>Vị trí & quyền</Step>}
          extra={
            <Button size="sm" variant="play" icon={<Plus className="size-3.5" />} disabled={busy} onClick={() => setPosDialog('new')}>
              Tạo vị trí
            </Button>
          }
        />
        <CardBody>
          {positions.length === 0 ? (
            <Empty>Chưa có vị trí. Ví dụ: "Thu ngân" có quyền Đăng ký khách, Cấp OTP, Nhận tiền mặt.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Vị trí</Th>
                  <Th>Quyền</Th>
                  <Th align="center">Đang dùng</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {positions.map((p) => (
                  <Tr key={p.id}>
                    <Td className="font-bold">{p.name}</Td>
                    <Td className="text-ink-muted">{permLabels(p.perms).join(' · ') || '—'}</Td>
                    <Td align="center">
                      <Toggle
                        label={`Dùng vị trí ${p.name}`}
                        checked={p.active}
                        disabled={busy}
                        onChange={(v) => void run(`${v ? 'Mở' : 'Ngừng'} vị trí ${p.name}`, () => team.setPositionActive(p.id, v))}
                      />
                    </Td>
                    <Td align="right">
                      <Button size="sm" aria-label={`Sửa quyền ${p.name}`} icon={<Pencil className="size-3.5" />} disabled={busy || !p.active} onClick={() => setPosDialog(p)}>
                        Sửa quyền
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={<Step n={3} icon={<Users className="size-4" />}>Xếp nhân viên</Step>}
          extra={
            <Button size="sm" variant="play" icon={<UserPlus className="size-3.5" />} disabled={busy} onClick={() => setAdding(true)}>
              Thêm nhân viên
            </Button>
          }
        />
        <CardBody>
          {members.length === 0 ? (
            <Empty>Chi nhánh chưa có Staff. Thêm ví nhân viên rồi xếp vào ca + vị trí.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Nhân viên</Th>
                  <Th>Phân công (ca · vị trí)</Th>
                  <Th>Đang trực</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <Tr key={m.account}>
                    <Td className="font-mono text-xs" title={m.account}>
                      {formatWalletAddress(m.account)}
                    </Td>
                    <Td className="text-ink-muted">
                      {m.assignments.length ? m.assignments.map((a) => `${shiftName(a.shiftId)} · ${posName(a.positionId)}`).join(', ') : 'Chưa xếp'}
                    </Td>
                    <Td>{m.duty ? <span className="font-bold text-play">{posName(m.duty.positionId)}</span> : <span className="text-ink-dim">—</span>}</Td>
                    <Td align="right">
                      <Button
                        size="sm"
                        aria-label={`Xếp ca ${m.account}`}
                        icon={<CalendarClock className="size-3.5" />}
                        disabled={busy || !shifts.some((s) => s.active) || !positions.some((p) => p.active)}
                        onClick={() => setAssignFor(m)}
                      >
                        Xếp ca
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>

      <ShiftDialog
        key={shiftDialog === 'new' ? 'new' : (shiftDialog?.id ?? 'closed')}
        shift={shiftDialog}
        busy={busy}
        onClose={() => setShiftDialog(null)}
        onSave={async (input, id) => {
          const ok = await run(id ? `Đã sửa ca "${input.name}"` : `Đã tạo ca "${input.name}"`, () =>
            id ? team.updateShift(id, input) : team.createShift(branchId, input),
          )
          if (ok) setShiftDialog(null)
        }}
      />
      <PositionDialog
        key={posDialog === 'new' ? 'new' : (posDialog?.id ?? 'closed')}
        position={posDialog}
        busy={busy}
        onClose={() => setPosDialog(null)}
        onSave={async (name, perms, id) => {
          const ok = await run(id ? `Đã sửa quyền "${name}"` : `Đã tạo vị trí "${name}"`, () =>
            id ? team.setPositionPerms(id, perms) : team.createPosition(branchId, name, perms),
          )
          if (ok) setPosDialog(null)
        }}
      />
      <AssignDialog
        key={assignFor?.account ?? 'closed'}
        member={assignFor}
        shifts={shifts.filter((s) => s.active)}
        positions={positions.filter((p) => p.active)}
        busy={busy}
        onClose={() => setAssignFor(null)}
        onSave={async (list) => {
          if (!assignFor) return
          if (await run(`Đã xếp ca cho ${formatWalletAddress(assignFor.account)}`, () => team.setAssignments(branchId, assignFor.account, list))) {
            setAssignFor(null)
          }
        }}
      />
      <AddStaffDialog
        key={adding ? 'open' : 'closed'}
        open={adding}
        members={members}
        busy={busy}
        onClose={() => setAdding(false)}
        onSave={async (account) => {
          if (await run(`Đã thêm nhân viên ${formatWalletAddress(account)}`, () => staff.grant(branchId, account, 'staff'))) setAdding(false)
        }}
      />
    </ContentPanel>
  )
}

function Step({ n, icon, children }: { n: number; icon: ReactNode; children: ReactNode }) {
  return (
    <>
      <span className="grid size-6 place-items-center rounded-full bg-white/15 text-xs">{n}</span>
      {icon}
      {children}
    </>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-4 text-center text-ink-dim">{children}</p>
}

function ShiftDialog({
  shift,
  busy,
  onClose,
  onSave,
}: {
  shift: TeamShift | 'new' | null
  busy: boolean
  onClose: () => void
  onSave: (input: ShiftInput, id?: number) => void
}) {
  const init = shift && shift !== 'new' ? shift : null
  const [name, setName] = useState(init?.name ?? '')
  const [start, setStart] = useState(toHm(init?.startMin ?? 360))
  const [end, setEnd] = useState(toHm(init?.endMin ?? 840))
  const [days, setDays] = useState(init?.weekdays ?? ALL_WEEKDAYS)
  const input = { name, startMin: fromHm(start), endMin: fromHm(end), weekdays: days }
  const bad = validateShiftInput(input)
  return (
    <Dialog
      open={shift !== null}
      title={init ? `Sửa ca ${init.name}` : 'Tạo ca làm'}
      onClose={onClose}
      width={480}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="play" disabled={busy || !!bad} onClick={() => onSave(input, init?.id)}>
            {busy ? 'Đang gửi…' : 'Lưu'}
          </Button>
        </>
      }
    >
      <Field label="Tên ca">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Ca sáng" maxLength={32} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Bắt đầu">
          <TextInput type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Kết thúc" hint="Nhỏ hơn giờ bắt đầu = ca qua đêm">
          <TextInput type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>
      <Field label="Ngày trong tuần">
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAY_LABEL.map((d, i) => {
            const on = ((days >> i) & 1) === 1
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => setDays(days ^ (1 << i))}
                className={cn('rounded-lg border px-2.5 py-1 text-xs font-bold', on ? 'border-play bg-play/20' : 'border-edge-soft bg-surface')}
              >
                {d}
              </button>
            )
          })}
        </div>
      </Field>
      {name && bad ? <Notice tone="warn">{bad}</Notice> : null}
    </Dialog>
  )
}

function PositionDialog({
  position,
  busy,
  onClose,
  onSave,
}: {
  position: TeamPosition | 'new' | null
  busy: boolean
  onClose: () => void
  onSave: (name: string, perms: PermMasks, id?: number) => void
}) {
  const init = position && position !== 'new' ? position : null
  const [name, setName] = useState(init?.name ?? '')
  const [perms, setPerms] = useState<PermMasks>(init?.perms ?? {})
  const bad = validatePositionName(name) ?? validateMasks(perms)
  return (
    <Dialog
      open={position !== null}
      title={init ? `Quyền của ${init.name}` : 'Tạo vị trí'}
      onClose={onClose}
      width={560}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="play" disabled={busy || !!bad} onClick={() => onSave(name, perms, init?.id)}>
            {busy ? 'Đang gửi…' : 'Lưu'}
          </Button>
        </>
      }
    >
      {init ? null : (
        <Field label="Tên vị trí">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Thu ngân" maxLength={50} />
        </Field>
      )}
      {PERM_CATALOG.map((mod) => (
        <fieldset key={mod.moduleId} className="grid gap-1.5">
          <legend className="caption mb-1">Quyền {mod.name}</legend>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            {mod.bits.map((b) => (
              <label key={b.bit} className={cn('flex items-center gap-2 text-[13px]', b.managerOnly && 'text-ink-dim')}>
                <input
                  type="checkbox"
                  disabled={b.managerOnly}
                  checked={hasBit(perms, mod.moduleId, b.bit)}
                  onChange={(e) => setPerms(toggleBit(perms, mod.moduleId, b.bit, e.target.checked))}
                />
                {b.label}
                {b.managerOnly ? <span className="text-[11px]">(chỉ Manager)</span> : null}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {name && bad ? <Notice tone="warn">{bad}</Notice> : null}
    </Dialog>
  )
}

function AssignDialog({
  member,
  shifts,
  positions,
  busy,
  onClose,
  onSave,
}: {
  member: (BranchStaffMember & { assignments: Assignment[] }) | null
  shifts: TeamShift[]
  positions: TeamPosition[]
  busy: boolean
  onClose: () => void
  onSave: (list: Assignment[]) => void
}) {
  const [list, setList] = useState<Assignment[]>(member?.assignments ?? [])
  const dup = new Set(list.map((a) => `${a.shiftId}:${a.positionId}`)).size !== list.length
  const stale = list.some((a) => !shifts.some((s) => s.id === a.shiftId) || !positions.some((p) => p.id === a.positionId))
  const set = (i: number, patch: Partial<Assignment>) => setList(list.map((a, j) => (j === i ? { ...a, ...patch } : a)))
  return (
    <Dialog
      open={member !== null}
      title={`Xếp ca: ${member ? formatWalletAddress(member.account) : ''}`}
      onClose={onClose}
      width={540}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="play" disabled={busy || dup || stale} onClick={() => onSave(list)}>
            {busy ? 'Đang gửi…' : 'Lưu phân công'}
          </Button>
        </>
      }
    >
      <p className="text-[13px] text-ink-muted">Nhân viên chỉ vào được những cặp (ca, vị trí) được xếp. Lưu thay toàn bộ danh sách.</p>
      {list.map((a, i) => (
        <div key={i} className="flex items-end gap-2">
          <Field label={`Ca ${i + 1}`} className="flex-1">
            <Select value={a.shiftId} onChange={(e) => set(i, { shiftId: Number(e.target.value) })}>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({toHm(s.startMin)}–{toHm(s.endMin)})
                </option>
              ))}
            </Select>
          </Field>
          <Field label={`Vị trí ${i + 1}`} className="flex-1">
            <Select value={a.positionId} onChange={(e) => set(i, { positionId: Number(e.target.value) })}>
              {positions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Button aria-label={`Bỏ dòng ${i + 1}`} icon={<Trash2 className="size-3.5" />} onClick={() => setList(list.filter((_, j) => j !== i))} />
        </div>
      ))}
      <Button
        size="sm"
        icon={<Plus className="size-3.5" />}
        onClick={() => setList([...list, { shiftId: shifts[0]!.id, positionId: positions[0]!.id }])}
      >
        Thêm dòng
      </Button>
      {dup ? <Notice tone="warn">Có dòng trùng nhau</Notice> : null}
      {stale ? <Notice tone="warn">Có ca / vị trí đã ngừng: chọn lại hoặc bỏ dòng</Notice> : null}
    </Dialog>
  )
}

function AddStaffDialog({
  open,
  members,
  busy,
  onClose,
  onSave,
}: {
  open: boolean
  members: BranchStaffMember[]
  busy: boolean
  onClose: () => void
  onSave: (account: string) => void
}) {
  const [account, setAccount] = useState('')
  const bad = validateNewMember(account, members)
  return (
    <Dialog
      open={open}
      title="Thêm nhân viên (Staff)"
      onClose={onClose}
      width={480}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="play" disabled={busy || !!bad} onClick={() => onSave(account.trim())}>
            {busy ? 'Đang gửi…' : 'Thêm'}
          </Button>
        </>
      }
    >
      <Field label="Ví nhân viên" hint="Manager chỉ cấp được vai trò Staff ở chi nhánh của mình (AgentAccess.grantRole).">
        <TextInput value={account} onChange={(e) => setAccount(e.target.value)} placeholder="0x…" className="font-mono" />
      </Field>
      {account && bad ? <Notice tone="warn">{bad}</Notice> : null}
    </Dialog>
  )
}
