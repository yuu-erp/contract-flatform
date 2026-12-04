import {
  defaultPassword,
  EMPTY_PROFILE,
  formatOtp,
  maskPhone,
  missingMemberKeys,
  missingTeamKeys,
  PERM,
  useMemberBalance,
  useMemberDesk,
  useTeam,
  validateRegister,
  type BranchTeam,
  type IssuedOtp,
  type Member,
  type MemberDesk,
} from '@meta-platform/chain'
import { KeyRound, RefreshCw, ShieldCheck, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useGate } from '../../chain/RoleGate'
import { cyberDeployments } from '../../chain/deployments'
import { formatXu } from '../../data/format'
import { StatePill } from '../../domain'
import { ContentPanel, PageHead, SidePanel } from '../../layout/DashboardLayout'
import { Avatar, Button, Card, CardBody, CardHeader, Field, Notice, SearchInput, Table, Td, TextInput, Th, Tr } from '../../ui'

/*
 * /staff/members bản on-chain: danh sách hội viên đọc AgentUserRegistry (+ hồ sơ FullDB) và số dư Ledger.
 * Đăng ký (CustomerDesk.registerCustomer) với mật khẩu mặc định = số điện thoại của khách; khách đổi ở máy trạm.
 * Cấp OTP (CustomerDesk.issueOtp), đặt lại mật khẩu về số điện thoại (CustomerDesk.resetCustomerLogin).
 * Staff phải đang trực ở vị trí có quyền; Manager / Owner thì không.
 */

export function ChainStaffMembers() {
  const gate = useGate()
  const team = useTeam(cyberDeployments)
  const desk = useMemberDesk(cyberDeployments, gate?.agentId ?? null)
  const balance = useMemberBalance(cyberDeployments)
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
  const agentId = gate.agentId
  return (
    <MembersView
      team={team}
      desk={desk}
      branchId={gate.branchId}
      me={gate.account}
      needsDuty={gate.role === 'staff'}
      balanceOf={balance && agentId ? (account) => balance(agentId, account) : undefined}
    />
  )
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const LIST_LIMIT = 100

type Perms = { onDuty: boolean; register: boolean; otp: boolean; reset: boolean }

export function MembersView({
  team,
  desk,
  branchId,
  me,
  needsDuty,
  balanceOf,
}: {
  team: BranchTeam
  desk: MemberDesk
  branchId: number
  me: string
  needsDuty: boolean
  balanceOf?: (account: string) => Promise<bigint>
}) {
  const [members, setMembers] = useState<Member[] | null>(null)
  const [balances, setBalances] = useState<Record<string, bigint>>({})
  const [perms, setPerms] = useState<Perms | null>(null)
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [otp, setOtp] = useState<IssuedOtp | null>(null)

  const reload = useCallback(async () => {
    try {
      const [session, register, issue, reset, list] = await Promise.all([
        needsDuty ? team.duty(branchId, me) : Promise.resolve(null),
        team.can(branchId, me, 0, PERM.register),
        team.can(branchId, me, 0, PERM.otp),
        team.can(branchId, me, 0, PERM.resetLogin),
        desk.recent(LIST_LIMIT),
      ])
      setPerms({ onDuty: !needsDuty || !!session, register, otp: issue, reset })
      setMembers(list)
      if (balanceOf) {
        const entries = await Promise.all(list.map(async (m) => [m.account, await balanceOf(m.account).catch(() => null)] as const))
        setBalances(Object.fromEntries(entries.filter((e): e is readonly [string, bigint] => e[1] !== null)))
      }
    } catch (e) {
      setError(errText(e))
    }
  }, [team, desk, branchId, me, needsDuty, balanceOf])

  useEffect(() => {
    void reload()
  }, [reload])

  const run = async <T,>(key: string, action: () => Promise<T>, msg: (r: T) => string): Promise<T | null> => {
    setBusy(key)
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

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const digits = needle.replace(/\D/g, '')
    return (members ?? []).filter(
      (m) =>
        !needle ||
        m.username.includes(needle) ||
        m.displayName.toLowerCase().includes(needle) ||
        (digits.length >= 3 && defaultPassword(m.phone).includes(digits)),
    )
  }, [members, q])

  return (
    <>
      <ContentPanel>
        <PageHead title="Hội viên" meta={members ? `${members.length} tài khoản · ${desk.simulated ? 'giả lập' : 'on-chain'}` : 'Đang đọc…'}>
          <SearchInput value={q} onChange={setQ} placeholder="Tên, tên đăng nhập, SĐT…" className="w-[260px]" />
          <Button size="sm" icon={<RefreshCw className="size-3.5" />} disabled={!!busy} onClick={() => void reload()}>
            Tải lại
          </Button>
        </PageHead>
        {perms && !perms.onDuty ? <Notice tone="warn">Bạn đang ngoài ca. Vào ca ở mục “Hội viên &amp; OTP (on-chain)” để thao tác.</Notice> : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {done ? <Notice>{done}</Notice> : null}
        {otp ? (
          <Card>
            <CardBody className="flex flex-wrap items-center gap-3">
              <span>
                OTP cho <b>{otp.member.displayName}</b> (@{otp.member.username}):
              </span>
              <span aria-label="Mã OTP" className="font-mono text-[26px] font-extrabold tracking-[0.2em]">
                {formatOtp(otp.code)}
              </span>
              <OtpCountdown expiresAt={otp.expiresAt} />
            </CardBody>
          </Card>
        ) : null}
        <Card>
          <Table>
            <thead>
              <tr>
                <Th>Hội viên</Th>
                <Th align="right">Ví xu</Th>
                <Th align="center">Trạng thái</Th>
                <Th align="right">Thao tác</Th>
              </tr>
            </thead>
            <tbody>
              {members && rows.length === 0 ? (
                <tr>
                  <Td colSpan={4} className="py-6 text-center text-ink-dim">
                    {members.length ? 'Không có hội viên khớp.' : 'Chưa có hội viên.'}
                  </Td>
                </tr>
              ) : null}
              {rows.map((m) => (
                <Tr key={m.account}>
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={m.displayName} size={30} />
                      <div>
                        <div className="font-bold">{m.displayName}</div>
                        <div className="text-[11.5px] text-ink-dim">
                          @{m.username}
                          {m.phone ? ` · ${maskPhone(m.phone)}` : ''} · CN #{m.registeredBranch}
                        </div>
                      </div>
                    </div>
                  </Td>
                  <Td align="right" className="font-bold">
                    {balances[m.account] !== undefined ? formatXu(Number(balances[m.account])) : '—'}
                  </Td>
                  <Td align="center">{m.status === 'blocked' ? <StatePill tone="danger">Đang chặn</StatePill> : <StatePill tone="play">Hoạt động</StatePill>}</Td>
                  <Td align="right">
                    <div className="flex justify-end gap-1.5">
                      <Button
                        size="sm"
                        aria-label={`Cấp OTP cho ${m.username}`}
                        disabled={!!busy || !perms?.onDuty || !perms.otp || m.status !== 'active'}
                        title={perms && !perms.otp ? 'Vị trí đang trực chưa có quyền cấp OTP' : undefined}
                        icon={<ShieldCheck className="size-3.5" />}
                        onClick={() =>
                          void run(`otp:${m.account}`, () => desk.issueOtp(branchId, m.username), (o) => {
                            setOtp(o)
                            return `Đã cấp OTP cho @${o.member.username} — hạn 5 phút, dùng một lần.`
                          })
                        }
                      >
                        {busy === `otp:${m.account}` ? '…' : 'OTP'}
                      </Button>
                      <Button
                        size="sm"
                        aria-label={`Đặt lại mật khẩu ${m.username}`}
                        disabled={!!busy || !perms?.onDuty || !perms.reset || !m.phone}
                        title={!m.phone ? 'Hội viên chưa có số điện thoại' : perms && !perms.reset ? 'Vị trí đang trực chưa có quyền đặt lại mật khẩu' : undefined}
                        icon={<KeyRound className="size-3.5" />}
                        onClick={() =>
                          void run(
                            `reset:${m.account}`,
                            () => desk.resetPassword(branchId, m.username),
                            (p) => `Đã đặt lại mật khẩu của @${m.username} về số điện thoại (${p}). Nhắc khách đổi ở máy trạm.`,
                          )
                        }
                      >
                        {busy === `reset:${m.account}` ? '…' : 'Mật khẩu'}
                      </Button>
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>
      </ContentPanel>
      <SidePanel>
        <RegisterPanel
          allowed={!!perms?.onDuty && !!perms.register}
          busy={busy === 'register'}
          onSubmit={(input) =>
            run(
              'register',
              () => desk.register(branchId, input),
              (m) => `Đã đăng ký ${m.displayName} (@${m.username}). Mật khẩu mặc định: ${defaultPassword(input.profile.phone)} — khách đăng nhập máy trạm rồi đổi.`,
            )
          }
        />
        <Card>
          <CardBody className="text-[12.5px] text-ink-muted">
            Mật khẩu mặc định là số điện thoại; máy trạm nhắc khách đổi ngay lần đầu. Mật khẩu chỉ dùng để sinh địa chỉ đăng nhập, không lên chain. Chặn / mở chặn khách chỉ Manager làm
            được.
          </CardBody>
        </Card>
      </SidePanel>
    </>
  )
}

function OtpCountdown({ expiresAt }: { expiresAt: number }) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000)
    return () => clearInterval(id)
  }, [])
  const left = Math.max(0, expiresAt - now)
  return <span className={left ? 'text-warn' : 'text-danger'}>{left ? `Còn ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Đã hết hạn'}</span>
}

function RegisterPanel({
  allowed,
  busy,
  onSubmit,
}: {
  allowed: boolean
  busy: boolean
  onSubmit: (input: { username: string; profile: typeof EMPTY_PROFILE }) => Promise<Member | null>
}) {
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [phone, setPhone] = useState('')
  const input = { username, profile: { ...EMPTY_PROFILE, displayName: name, phone } }
  const bad = validateRegister(input)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (bad || !allowed) return
    if (await onSubmit(input)) {
      setName('')
      setUsername('')
      setPhone('')
    }
  }
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2"><UserPlus className="size-4" /> Đăng ký hội viên</span>} />
      <CardBody className="pt-0">
        <form onSubmit={(e) => void submit(e)}>
          <Field label="Tên hiển thị">
            <TextInput aria-label="Tên hội viên" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} placeholder="vd. KuroNeko" />
          </Field>
          <Field label="Tên đăng nhập" hint="3–24 ký tự a-z, 0-9, . _">
            <TextInput
              aria-label="Tên đăng nhập hội viên"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))}
              autoComplete="off"
            />
          </Field>
          <Field label="Số điện thoại" hint="Cũng là mật khẩu mặc định. Hồ sơ lưu ở FullDB, không lưu số rõ trên chain.">
            <TextInput
              aria-label="Số điện thoại"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/[^\d+ ]/g, '').slice(0, 15))}
              placeholder="09xxxxxxxx"
            />
          </Field>
          {!allowed ? (
            <Notice tone="warn">Cần vào ca ở vị trí có quyền “Đăng ký khách”.</Notice>
          ) : name && username && phone && bad ? (
            <Notice tone="warn">{bad}</Notice>
          ) : null}
          <Button type="submit" block variant="play" disabled={busy || !!bad || !allowed}>
            {busy ? 'Đang sinh khoá và gửi…' : 'Đăng ký'}
          </Button>
        </form>
      </CardBody>
    </Card>
  )
}
