import {
  defaultPassword,
  decodeLedgerRecord,
  formatWalletAddress,
  HistoryIndexContract,
  LEDGER_KIND_TOPUP,
  missingMemberKeys,
  missingPaymentKeys,
  missingTeamKeys,
  PERM,
  searchFullDB,
  termBranch,
  termKind,
  toAddress,
  useActiveWallet,
  useMemberBalance,
  useMemberDesk,
  useTeam,
  useWalletDesk,
  type BranchTeam,
  type Member,
  type MemberDesk,
  type WalletDesk,
} from '@meta-platform/chain'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw, Wallet } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useGate } from '../../chain/RoleGate'
import { cyberDeployments } from '../../chain/deployments'
import { formatNumber, formatVnd, formatXu } from '../../data/format'
import { ContentPanel, PageHead, SidePanel } from '../../layout/DashboardLayout'
import { Avatar, Button, Card, CardBody, CardHeader, Field, ListRow, Notice, SearchInput, Tabs, TextInput } from '../../ui'

const PRESETS = [20_000, 50_000, 100_000, 200_000]
const RECENT_LIMIT = 8
const LIST_LIMIT = 100

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

const methodLabel = (m: number) => (m === 1 ? 'Tiền mặt' : m === 2 ? 'Chuyển khoản' : `Phương thức ${m}`)

export function ChainStaffTopup() {
  const gate = useGate()
  const team = useTeam(cyberDeployments)
  const desk = useMemberDesk(cyberDeployments, gate?.agentId ?? null)
  const walletDesk = useWalletDesk(cyberDeployments, team, gate?.account ?? null)
  const balanceOf = useMemberBalance(cyberDeployments)
  const missing = [...missingTeamKeys(cyberDeployments), ...missingMemberKeys(cyberDeployments), ...missingPaymentKeys(cyberDeployments)]
  if (missing.length) {
    return (
      <ContentPanel>
        <Notice tone="danger">
          Deployments chưa có <code>{missing.join(', ')}</code>. Nạp tiền đi qua PaymentAccounts: chủ nền tảng chạy <code>make deploy-payment</code> (deploy + cấp
          giấy phép Ledger Topup), rồi <code>make sync-frontend</code>.
        </Notice>
      </ContentPanel>
    )
  }
  if (!gate || !team || !desk || !walletDesk) return <ContentPanel>Đang nối ví…</ContentPanel>
  return (
    <TopupView
      team={team}
      gate={gate}
      desk={desk}
      walletDesk={walletDesk}
      branchId={gate.branchId}
      agentId={gate.agentId}
      me={gate.account}
      needsDuty={gate.role === 'staff'}
      balanceOf={balanceOf ? (account) => balanceOf(gate.agentId, account) : undefined}
    />
  )
}

type Perms = { onDuty: boolean; cash: boolean; transfer: boolean }

function TopupView({
  team,
  gate,
  desk,
  walletDesk,
  branchId,
  agentId,
  me,
  needsDuty,
  balanceOf,
}: {
  team: BranchTeam
  gate: { account: string }
  desk: MemberDesk
  walletDesk: WalletDesk
  branchId: number
  agentId: number
  me: string
  needsDuty: boolean
  balanceOf?: (account: string) => Promise<bigint>
}) {
  const { data: activeWallet } = useActiveWallet()
  const from = activeWallet?.address ? toAddress(activeWallet.address) : ''
  const historyAddr = typeof cyberDeployments.historyProxy === 'string' ? cyberDeployments.historyProxy.trim() : ''

  const [members, setMembers] = useState<Member[] | null>(null)
  const [balances, setBalances] = useState<Record<string, bigint>>({})
  const [perms, setPerms] = useState<Perms | null>(null)
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<Member | null>(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<'cash' | 'transfer'>('cash')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const n = Number(amount || 0)

  const reloadMembers = useCallback(async () => {
    const [session, cash, transfer, list] = await Promise.all([
      needsDuty ? team.duty(branchId, me) : Promise.resolve(null),
      team.can(branchId, me, 0, PERM.cashTopup),
      team.can(branchId, me, 0, PERM.confirmTransfer),
      desk.recent(LIST_LIMIT),
    ])
    setPerms({ onDuty: !needsDuty || !!session, cash, transfer })
    setMembers(list)
    if (balanceOf) {
      const entries = await Promise.all(list.map(async (m) => [m.account, await balanceOf(m.account).catch(() => null)] as const))
      setBalances(Object.fromEntries(entries.filter((e): e is readonly [string, bigint] => e[1] !== null)))
    }
  }, [team, branchId, me, needsDuty, desk, balanceOf])

  const reload = useCallback(async () => {
    try {
      setError(null)
      await reloadMembers()
    } catch (e) {
      setError(errText(e))
    }
  }, [reloadMembers])

  useEffect(() => {
    void reload()
  }, [reload])

  const recent = useQuery({
    queryKey: ['staff-topups', agentId, branchId],
    enabled: !!from && !!historyAddr,
    queryFn: async () => {
      const history = new HistoryIndexContract(from, toAddress(historyAddr))
      const page = await searchFullDB(history, agentId, 'ledger', {
        limit: RECENT_LIMIT,
        sortSlot: 0,
        ascending: false,
        filters: [termBranch(branchId), termKind(LEDGER_KIND_TOPUP)],
      })
      return page.items.map((hit) => decodeLedgerRecord(hit.data))
    },
  })

  const results = useMemo(() => {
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

  const canSubmit =
    perms &&
    (!needsDuty || perms.onDuty) &&
    picked &&
    n > 0 &&
    !busy &&
    (method === 'cash' ? perms.cash : perms.transfer)

  const submit = async () => {
    if (!picked || n <= 0) return
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      await walletDesk.topup({
        branchId,
        customer: picked.account,
        amount: BigInt(n),
        method,
        needsDuty,
      })
      const text = `Đã nạp ${formatVnd(n)} cho ${picked.displayName}`
      setDone(text)
      setAmount('')
      setPicked(null)
      await reload()
      await recent.refetch()
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ContentPanel>
        <PageHead title="Nạp tiền" meta={walletDesk.simulated ? 'giả lập' : 'Ledger.topup'}>
          <Button size="sm" icon={<RefreshCw className="size-3.5" />} disabled={busy} onClick={() => void reload()}>
            Tải lại
          </Button>
        </PageHead>
        {perms && needsDuty && !perms.onDuty ? (
          <Notice tone="warn">Bạn đang ngoài ca. Vào ca ở mục “Ca của tôi” / “Hội viên &amp; OTP (on-chain)” trước khi nạp.</Notice>
        ) : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {done ? <Notice>{done}</Notice> : null}
        <Notice>
          Tiền thật chưa qua két ca on-chain (PaymentAccounts đang thiếu). Bút toán ghi <code>Ledger.topup</code> từ ví staff — cần{' '}
          <code>setPoster</code> module 0 (Topup). Yêu cầu nạp từ máy khách vẫn xử lý ở mục Yêu cầu (mock).
        </Notice>
        <div className="grid grid-cols-[380px_1fr] gap-3.5">
          <Card>
            <CardHeader title="Nạp tại quầy" />
            <CardBody className="pt-0">
              {picked ? (
                <div className="mb-3 flex items-center gap-3 rounded-xl border border-edge-soft bg-black/20 px-3 py-2">
                  <Avatar name={picked.displayName} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold">{picked.displayName}</div>
                    <div className="text-[11.5px] text-ink-dim">
                      @{picked.username} · ví {formatXu(Number(balances[picked.account] ?? 0n))}
                    </div>
                  </div>
                  <Button size="sm" onClick={() => setPicked(null)}>
                    Đổi
                  </Button>
                </div>
              ) : (
                <Field label="Hội viên">
                  <SearchInput value={q} onChange={setQ} placeholder="Tên, tên đăng nhập, SĐT…" />
                  {results.length ? (
                    <div className="mt-1.5 overflow-hidden rounded-xl border border-edge-soft">
                      {results.slice(0, 6).map((m) => (
                        <button
                          key={m.account}
                          type="button"
                          onClick={() => setPicked(m)}
                          className="flex w-full items-center gap-2.5 border-b border-edge-soft px-3 py-2 text-left last:border-b-0 hover:bg-white/5"
                        >
                          <Avatar name={m.displayName} size={26} />
                          <span className="flex-1 font-bold">{m.displayName}</span>
                          <span className="text-[11.5px] text-ink-dim">{formatXu(Number(balances[m.account] ?? 0n))}</span>
                        </button>
                      ))}
                    </div>
                  ) : q.trim() ? (
                    <p className="mt-1.5 text-[12px] text-ink-dim">Không tìm thấy. Đăng ký ở mục Hội viên.</p>
                  ) : null}
                </Field>
              )}
              <Field label="Số tiền (VND → xu 1:1)">
                <TextInput
                  inputMode="numeric"
                  aria-label="Số tiền"
                  value={amount ? formatNumber(n) : ''}
                  onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
                  placeholder="0"
                  disabled={busy}
                />
              </Field>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {PRESETS.map((p) => (
                  <Button key={p} size="sm" disabled={busy} onClick={() => setAmount(String(p))}>
                    {formatNumber(p / 1000)}K
                  </Button>
                ))}
              </div>
              <Tabs
                className="mb-3"
                items={[
                  { value: 'cash', label: 'Tiền mặt' },
                  { value: 'transfer', label: 'Chuyển khoản' },
                ]}
                value={method}
                onChange={setMethod}
              />
              <Button block variant="topup" disabled={!canSubmit} icon={<Wallet className="size-4" />} onClick={() => void submit()}>
                {busy ? 'Đang gửi…' : n > 0 ? `Nạp ${formatVnd(n)}` : 'Nạp'}
              </Button>
            </CardBody>
          </Card>
          <Card className="min-w-0">
            <CardHeader title="Nạp gần đây (chain)" />
            <CardBody className="pt-0">
              {recent.isLoading ? <p className="py-6 text-center text-[12.5px] text-ink-dim">Đang đọc FullDB…</p> : null}
              {recent.error ? <Notice tone="danger">{errText(recent.error)}</Notice> : null}
              {!recent.isLoading && (recent.data?.length ?? 0) === 0 ? (
                <p className="py-6 text-center text-[12.5px] text-ink-dim">Chưa có bút toán Topup ở chi nhánh này.</p>
              ) : null}
              {recent.data?.map((r) => (
                <ListRow
                  key={r.refId}
                  title={`+${formatVnd(Number(r.amount))} · ${methodLabel(r.method)}`}
                  subtitle={`${new Date(r.timestamp * 1000).toLocaleString('vi-VN')} · KH ${formatWalletAddress(r.customer)} · ${formatWalletAddress(r.actor)}`}
                />
              ))}
            </CardBody>
          </Card>
        </div>
      </ContentPanel>
      <SidePanel>
        <Card>
          <CardHeader title="Quyền hiện tại" />
          <CardBody className="pt-0">
            <ListRow title="Tiền mặt nạp ví" trailing={perms?.cash ? 'Có' : 'Không'} />
            <ListRow title="Xác nhận chuyển khoản" trailing={perms?.transfer ? 'Có' : 'Không'} />
            <ListRow title="Ví ghi Ledger" trailing={formatWalletAddress(gate.account)} />
          </CardBody>
        </Card>
      </SidePanel>
    </>
  )
}