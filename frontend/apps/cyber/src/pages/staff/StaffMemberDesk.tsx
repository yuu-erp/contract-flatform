import {
  EMPTY_PROFILE,
  formatOtp,
  missingMemberKeys,
  missingTeamKeys,
  PERM,
  useMemberDesk,
  useTeam,
  validateRegister,
  type Assignment,
  type BranchTeam,
  type DutySession,
  type IssuedOtp,
  type Member,
  type MemberDesk,
  type MemberProfile,
  type TeamPosition,
  type TeamShift,
} from '@meta-platform/chain'
import { ClipboardCheck, KeyRound, LogIn, LogOut, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useChainEnabled } from '../../chain/ChainRoot'
import { cyberDeployments } from '../../chain/deployments'
import { useGate } from '../../chain/RoleGate'
import { ContentPanel, PageHead } from '../../layout/DashboardLayout'
import { Button, Card, CardBody, CardHeader, Field, Notice, Table, Td, TextInput, Th, Tr } from '../../ui'
import { toHm } from '../manager/ManagerTeam'
import { DEMO_BRANCH, DEMO_ME, demoMemberDesk, demoTeam } from '../shared/demoTeam'

/*
 * Quầy hội viên của nhân viên (docs/modules/tenant-delegate.md mục 4):
 *   vào ca (Duty.checkIn) → vị trí có quyền → tạo tài khoản hội viên (CustomerDesk.registerCustomer) / cấp OTP đăng nhập.
 * Mật khẩu khách chỉ dùng để sinh địa chỉ đăng nhập (scrypt ~1 giây), không lên chain. OTP đọc cho khách, hạn 5 phút.
 * Manager / Owner không cần vào ca.
 */

export function StaffMemberDesk() {
  return useChainEnabled() ? <ChainMemberDesk /> : <DemoMemberDesk />
}

function DemoMemberDesk() {
  const [desk, setDesk] = useState<MemberDesk | null>(null)
  useEffect(() => {
    void demoMemberDesk().then(setDesk)
  }, [])
  if (!desk) return <ContentPanel>Đang khởi tạo…</ContentPanel>
  return <MemberDeskView team={demoTeam} desk={desk} branchId={DEMO_BRANCH} me={DEMO_ME} needsDuty />
}

function ChainMemberDesk() {
  const gate = useGate()
  const team = useTeam(cyberDeployments)
  const desk = useMemberDesk(cyberDeployments, gate?.agentId ?? null)
  const missing = [...missingTeamKeys(cyberDeployments), ...missingMemberKeys(cyberDeployments)]
  if (missing.length) {
    return (
      <ContentPanel>
        <Notice tone="danger">
          Deployments chưa có <code>{missing.join(', ')}</code>. Chạy <code>make deploy-staff</code> / <code>make deploy-users</code> rồi điền địa chỉ.
        </Notice>
      </ContentPanel>
    )
  }
  if (!gate || !team || !desk) return <ContentPanel>Đang nối ví…</ContentPanel>
  return <MemberDeskView team={team} desk={desk} branchId={gate.branchId} me={gate.account} needsDuty={gate.role === 'staff'} />
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const fmtTime = (ts: number) => new Date(ts * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })

type Duty = { session: DutySession | null; mine: Assignment[]; shifts: TeamShift[]; positions: TeamPosition[]; canRegister: boolean; canOtp: boolean }

export function MemberDeskView({
  team,
  desk,
  branchId,
  me,
  needsDuty,
}: {
  team: BranchTeam
  desk: MemberDesk
  branchId: number
  me: string
  /** Staff phải vào ca mới có quyền; Manager / Owner thì không. */
  needsDuty: boolean
}) {
  const [duty, setDuty] = useState<Duty | null>(null)
  const [recent, setRecent] = useState<Member[]>([])
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const [session, mine, shifts, positions, canRegister, canOtp, list] = await Promise.all([
        team.duty(branchId, me),
        team.assignments(branchId, me),
        team.shifts(branchId),
        team.positions(branchId),
        team.can(branchId, me, 0, PERM.register),
        team.can(branchId, me, 0, PERM.otp),
        desk.recent(10),
      ])
      setDuty({ session, mine, shifts, positions, canRegister, canOtp })
      setRecent(list)
    } catch (e) {
      setError(errText(e))
    }
  }, [team, desk, branchId, me])

  useEffect(() => {
    void reload()
  }, [reload])

  const run = async <T,>(label: string, action: () => Promise<T>, msg: (r: T) => string = () => label): Promise<T | null> => {
    setBusy(label)
    setError(null)
    setDone(null)
    try {
      const r = await action()
      setDone(msg(r))
      await reload()
      return r
    } catch (e) {
      setError(errText(e))
      return null
    } finally {
      setBusy(null)
    }
  }

  const shiftOf = (id: number) => duty?.shifts.find((s) => s.id === id)
  const posName = (id: number) => duty?.positions.find((p) => p.id === id)?.name ?? `#${id}`
  const shiftText = (id: number) => {
    const s = shiftOf(id)
    return s ? `${s.name} ${toHm(s.startMin)}–${toHm(s.endMin)}` : `Ca #${id}`
  }

  return (
    <ContentPanel>
      <PageHead title="Hội viên & OTP" meta={`Chi nhánh #${branchId} · ${desk.simulated ? 'giả lập' : 'on-chain'}`} />
      {desk.simulated ? <Notice tone="warn">Bản demo trong bộ nhớ. Xếp ca cho nhân viên ở màn Manager → "Ca, vị trí & nhân viên" trước.</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {done ? <Notice>{done}</Notice> : null}

      {needsDuty ? (
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><ClipboardCheck className="size-4" /> Ca của tôi</span>} />
          <CardBody className="grid gap-3">
            {duty?.session ? (
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  Đang trực <b>{shiftText(duty.session.shiftId)}</b> · vị trí <b>{posName(duty.session.positionId)}</b> · hết ca {fmtTime(duty.session.scheduledEnd)}
                </span>
                <span className="flex-1" />
                <Button variant="danger" icon={<LogOut className="size-3.5" />} disabled={!!busy} onClick={() => void run('Đã ra ca', () => team.checkOut(branchId))}>
                  Ra ca
                </Button>
              </div>
            ) : duty?.mine.length ? (
              <div className="grid gap-2">
                <span className="text-ink-muted">Chưa vào ca. Chọn ca được xếp (vào được từ 15 phút trước giờ bắt đầu):</span>
                {duty.mine.map((a) => (
                  <div key={`${a.shiftId}:${a.positionId}`} className="flex items-center gap-3 rounded-xl border border-edge-soft bg-surface px-3 py-2">
                    <span className="flex-1">
                      {shiftText(a.shiftId)} · <b>{posName(a.positionId)}</b>
                    </span>
                    <Button
                      size="sm"
                      variant="play"
                      aria-label={`Vào ca ${shiftOf(a.shiftId)?.name ?? a.shiftId} ${posName(a.positionId)}`}
                      icon={<LogIn className="size-3.5" />}
                      disabled={!!busy}
                      onClick={() => void run('Đã vào ca', () => team.checkIn(branchId, a.shiftId, a.positionId))}
                    >
                      Vào ca
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <span className="text-ink-dim">Bạn chưa được xếp ca. Nhờ Manager xếp (ca, vị trí) ở màn "Ca, vị trí & nhân viên".</span>
            )}
          </CardBody>
        </Card>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <RegisterCard
          allowed={!!duty?.canRegister}
          busy={busy === 'register'}
          onSubmit={(input) =>
            run('register', () => desk.register(branchId, input), (m) =>
              input.password
                ? `Đã tạo hội viên "${m.username}" — khách đăng nhập máy trạm bằng tên + mật khẩu vừa đặt.`
                : `Đã tạo hội viên "${m.username}" — mật khẩu mặc định là số điện thoại, khách đổi ở máy trạm.`)
          }
        />
        <OtpCard
          allowed={!!duty?.canOtp}
          busy={busy === 'otp'}
          onIssue={(username) => run('otp', () => desk.issueOtp(branchId, username), (o) => `Đã cấp OTP cho "${o.member.username}"`)}
        />
      </div>

      <Card>
        <CardHeader title="Hội viên mới" />
        <CardBody>
          {recent.length === 0 ? (
            <p className="py-3 text-center text-ink-dim">Chưa có hội viên.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Tên đăng nhập</Th>
                  <Th>Tên hiển thị</Th>
                  <Th>Trạng thái</Th>
                  <Th align="right">Chi nhánh tạo</Th>
                </tr>
              </thead>
              <tbody>
                {recent.map((m) => (
                  <Tr key={m.account}>
                    <Td className="font-bold">{m.username}</Td>
                    <Td>{m.displayName}</Td>
                    <Td>{m.status === 'active' ? 'Hoạt động' : 'Bị khoá'}</Td>
                    <Td align="right">#{m.registeredBranch}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>
    </ContentPanel>
  )
}

const NO_PERM = (what: string) => `Vị trí đang trực chưa có quyền "${what}" (hoặc chưa vào ca).`

function RegisterCard({
  allowed,
  busy,
  onSubmit,
}: {
  allowed: boolean
  busy: boolean
  onSubmit: (input: { username: string; password?: string; profile: MemberProfile }) => Promise<Member | null>
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [profile, setProfile] = useState<MemberProfile>(EMPTY_PROFILE)
  const input = { username, password: password || undefined, profile }
  const bad = validateRegister(input, password ? confirm : undefined)
  const set = (k: keyof MemberProfile) => (e: { target: { value: string } }) => setProfile({ ...profile, [k]: e.target.value })
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (bad || !allowed) return
    if (await onSubmit(input)) {
      setUsername('')
      setPassword('')
      setConfirm('')
      setProfile(EMPTY_PROFILE)
    }
  }
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2"><UserPlus className="size-4" /> Tạo tài khoản hội viên</span>} />
      <CardBody>
        <form onSubmit={(e) => void submit(e)} className="grid gap-x-3 sm:grid-cols-2">
          <Field label="Tên đăng nhập" hint="3–24 ký tự a-z, 0-9, . _">
            <TextInput value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
          </Field>
          <Field label="Tên hiển thị">
            <TextInput value={profile.displayName} onChange={set('displayName')} maxLength={50} />
          </Field>
          <Field label="Mật khẩu" hint="Bỏ trống = số điện thoại; khách đổi ở máy trạm">
            <TextInput type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </Field>
          <Field label="Nhập lại mật khẩu">
            <TextInput type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          </Field>
          <Field label="Số điện thoại">
            <TextInput value={profile.phone} onChange={set('phone')} inputMode="tel" maxLength={20} />
          </Field>
          <Field label="Ngày sinh" hint="YYYY-MM-DD, không bắt buộc">
            <TextInput value={profile.birthday} onChange={set('birthday')} placeholder="2000-01-31" />
          </Field>
          <Field label="Họ tên" className="sm:col-span-2">
            <TextInput value={profile.fullName} onChange={set('fullName')} maxLength={100} />
          </Field>
          <div className="grid gap-2 sm:col-span-2">
            {!allowed ? <Notice tone="warn">{NO_PERM('Đăng ký khách')}</Notice> : username && (password || profile.phone) && bad ? <Notice tone="warn">{bad}</Notice> : null}
            <Button type="submit" variant="play" disabled={busy || !!bad || !allowed}>
              {busy ? 'Đang sinh khoá và gửi…' : 'Tạo tài khoản'}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

function OtpCard({ allowed, busy, onIssue }: { allowed: boolean; busy: boolean; onIssue: (username: string) => Promise<IssuedOtp | null> }) {
  const [username, setUsername] = useState('')
  const [issued, setIssued] = useState<IssuedOtp | null>(null)
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    if (!issued) return
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000)
    return () => clearInterval(id)
  }, [issued])
  const left = issued ? Math.max(0, issued.expiresAt - now) : 0
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2"><KeyRound className="size-4" /> Cấp OTP đăng nhập</span>} />
      <CardBody className="grid gap-3">
        <p className="text-[13px] text-ink-muted">Khách quên mật khẩu: cấp mã dùng một lần, hạn 5 phút. Khách nhập tên đăng nhập + mã ở máy trạm.</p>
        <Field label="Tên đăng nhập của khách">
          <TextInput value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
        </Field>
        {!allowed ? <Notice tone="warn">{NO_PERM('Cấp OTP đăng nhập')}</Notice> : null}
        <Button
          variant="play"
          disabled={busy || !allowed || !username.trim()}
          onClick={() => {
            setIssued(null)
            void onIssue(username).then((o) => {
              if (o) {
                setNow(Math.floor(Date.now() / 1000))
                setIssued(o)
              }
            })
          }}
        >
          {busy ? 'Đang cấp…' : 'Cấp OTP'}
        </Button>
        {issued ? (
          <div className="grid justify-items-center gap-1 rounded-xl border border-edge-soft bg-surface p-4">
            <span className="text-ink-muted">OTP cho {issued.member.displayName} ({issued.member.username})</span>
            <span aria-label="Mã OTP" className="font-mono text-[34px] font-extrabold tracking-[0.2em]">
              {formatOtp(issued.code)}
            </span>
            <span className={left ? 'text-warn' : 'text-danger'}>{left ? `Còn ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Đã hết hạn'}</span>
          </div>
        ) : null}
      </CardBody>
    </Card>
  )
}
