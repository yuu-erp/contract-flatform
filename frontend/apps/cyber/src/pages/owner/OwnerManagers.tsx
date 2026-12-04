import {
  AgentAccessApi,
  AgentAccessContract,
  AgentRegistryApi,
  AgentRegistryContract,
  BranchRegistryApi,
  BranchRegistryContract,
  createChainBranchStaff,
  createMockBranchStaff,
  formatWalletAddress,
  parsePlatformDeployments,
  STAFF_ROLE_LABEL,
  validateNewMember,
  type BranchStaff,
  type BranchStaffBranch,
  type BranchStaffMember,
  type StaffRole,
} from '@meta-platform/chain'
import { ArrowDown, ArrowUp, Copy, UserMinus, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useChainEnabled } from '../../chain/ChainRoot'
import { cyberDeployments } from '../../chain/deployments'
import { useGate } from '../../chain/RoleGate'
import { ContentPanel, PageHead } from '../../layout/DashboardLayout'
import { Button, Card, CardBody, CardHeader, Dialog, Field, Notice, Table, Td, TextInput, Th, Tr, cn } from '../../ui'

/*
 * Owner (chủ agent) quản lý Manager / Staff của từng chi nhánh trên AgentAccess:
 * thêm manager, thêm staff, thăng / hạ, thu hồi. Bản demo (không ví) chạy `createMockBranchStaff`.
 */

const demoStaff = createMockBranchStaff(
  [
    { id: 1, name: 'Cyber Quận 1' },
    { id: 2, name: 'Cyber Thủ Đức' },
  ],
  {
    1: [
      { account: '0x00000000000000000000000000000000000a1001', role: 'manager' },
      { account: '0x00000000000000000000000000000000000a1002', role: 'staff' },
    ],
    2: [{ account: '0x00000000000000000000000000000000000a2001', role: 'staff' }],
  },
  ['0x00000000000000000000000000000000000000ee'],
)

export function OwnerManagers() {
  return useChainEnabled() ? <ChainOwnerManagers /> : <OwnerManagersView staff={demoStaff} agentId={1} />
}

function ChainOwnerManagers() {
  const gate = useGate()
  const staff = useMemo(() => {
    if (!gate) return null
    const addr = parsePlatformDeployments(cyberDeployments)
    const from = gate.account
    return createChainBranchStaff({
      branches: new BranchRegistryApi(new BranchRegistryContract(from, addr.branches)),
      access: new AgentAccessApi(new AgentAccessContract(from, addr.agentAccess)),
      agents: new AgentRegistryApi(new AgentRegistryContract(from, addr.agents)),
    })
  }, [gate])
  if (!gate || !staff) return <ContentPanel>Đang nối ví…</ContentPanel>
  return <OwnerManagersView staff={staff} agentId={gate.agentId} initialBranch={gate.branchId} />
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const fmtDate = (ts: number) => (ts ? new Date(ts * 1000).toLocaleDateString('vi-VN') : '—')

type Confirm = { kind: 'role'; member: BranchStaffMember; role: StaffRole } | { kind: 'revoke'; member: BranchStaffMember }

export function OwnerManagersView({ staff, agentId, initialBranch }: { staff: BranchStaff; agentId: number; initialBranch?: number }) {
  const [branches, setBranches] = useState<BranchStaffBranch[] | null>(null)
  const [branchId, setBranchId] = useState<number | null>(initialBranch ?? null)
  const [members, setMembers] = useState<BranchStaffMember[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState<StaffRole | null>(null)
  const [confirm, setConfirm] = useState<Confirm | null>(null)

  useEffect(() => {
    staff
      .branches(agentId)
      .then((list) => {
        setBranches(list)
        setBranchId((cur) => (cur && list.some((b) => b.id === cur) ? cur : (list[0]?.id ?? null)))
      })
      .catch((e) => setError(errText(e)))
  }, [staff, agentId])

  const reload = useCallback(async () => {
    if (!branchId) return
    try {
      setMembers(await staff.members(branchId))
    } catch (e) {
      setError(errText(e))
    }
  }, [staff, branchId])

  useEffect(() => {
    setMembers(null)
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

  const branch = branches?.find((b) => b.id === branchId)
  const managers = members?.filter((m) => m.role === 'manager').length ?? 0

  return (
    <ContentPanel>
      <PageHead title="Manager & nhân sự" meta={`Agent #${agentId}${staff.simulated ? ' · bản demo' : ' · on-chain'}`}>
        <Button variant="play" icon={<UserPlus className="size-4" />} disabled={!branchId || busy} onClick={() => setAdding('manager')}>
          Thêm manager
        </Button>
        <Button icon={<UserPlus className="size-4" />} disabled={!branchId || busy} onClick={() => setAdding('staff')}>
          Thêm staff
        </Button>
      </PageHead>

      {staff.simulated ? <Notice tone="warn">Bản demo: dữ liệu trong bộ nhớ, không gửi giao dịch.</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {done ? <Notice>{done}</Notice> : null}

      {branches && branches.length === 0 ? <Notice tone="warn">Agent chưa có chi nhánh nào.</Notice> : null}
      {branches && branches.length > 0 ? (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Chi nhánh">
          {branches.map((b) => (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={b.id === branchId}
              onClick={() => setBranchId(b.id)}
              className={cn(
                'rounded-xl border px-3.5 py-2 text-[13px] font-bold transition',
                b.id === branchId ? 'border-edge-strong bg-white/15' : 'border-edge-soft bg-surface hover:bg-surface-hover',
              )}
            >
              {b.name || `Chi nhánh #${b.id}`} <span className="text-ink-dim">#{b.id}</span>
            </button>
          ))}
        </div>
      ) : null}

      <Card>
        <CardHeader
          title={`Thành viên ${branch ? `· ${branch.name || `#${branch.id}`}` : ''}`}
          extra={members ? <span className="text-xs text-ink-dim">{managers} manager · {members.length - managers} staff</span> : null}
        />
        <CardBody>
          {!members ? (
            <p className="py-3 text-ink-dim">Đang tải…</p>
          ) : members.length === 0 ? (
            <p className="py-3 text-ink-dim">Chi nhánh chưa có manager / staff. Bấm "Thêm manager" để giao chi nhánh cho người quản lý.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Ví</Th>
                  <Th>Vai trò</Th>
                  <Th>Cấp ngày</Th>
                  <Th align="right">Thao tác</Th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <Tr key={m.account}>
                    <Td className="font-mono text-xs">
                      <span title={m.account}>{formatWalletAddress(m.account)}</span>
                      <button
                        type="button"
                        aria-label="Chép địa chỉ"
                        className="ml-1.5 align-middle text-ink-dim hover:text-ink"
                        onClick={() => void navigator.clipboard?.writeText(m.account)}
                      >
                        <Copy className="inline size-3.5" />
                      </button>
                    </Td>
                    <Td>
                      <span className={cn('rounded-lg px-2 py-0.5 text-xs font-bold', m.role === 'manager' ? 'bg-reserve/20 text-blue-200' : 'bg-white/10')}>
                        {STAFF_ROLE_LABEL[m.role]}
                      </span>
                    </Td>
                    <Td className="text-ink-muted">{fmtDate(m.grantedAt)}</Td>
                    <Td align="right">
                      <div className="flex justify-end gap-1.5">
                        {m.role === 'staff' ? (
                          <Button size="sm" disabled={busy} icon={<ArrowUp className="size-3.5" />} onClick={() => setConfirm({ kind: 'role', member: m, role: 'manager' })}>
                            Thăng Manager
                          </Button>
                        ) : (
                          <Button size="sm" disabled={busy} icon={<ArrowDown className="size-3.5" />} onClick={() => setConfirm({ kind: 'role', member: m, role: 'staff' })}>
                            Hạ Staff
                          </Button>
                        )}
                        <Button size="sm" variant="danger" disabled={busy} icon={<UserMinus className="size-3.5" />} onClick={() => setConfirm({ kind: 'revoke', member: m })}>
                          Thu hồi
                        </Button>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>

      <AddMemberDialog
        key={adding ?? 'closed'}
        role={adding}
        branchName={branch?.name || (branchId ? `#${branchId}` : '')}
        members={members ?? []}
        busy={busy}
        onClose={() => setAdding(null)}
        onSubmit={async (account) => {
          const role = adding!
          const ok = await run(`Đã thêm ${STAFF_ROLE_LABEL[role]} ${formatWalletAddress(account)}`, () => staff.grant(branchId!, account, role))
          if (ok) setAdding(null)
        }}
      />

      <Dialog
        open={confirm !== null}
        title={confirm?.kind === 'revoke' ? 'Thu hồi vai trò' : confirm?.role === 'manager' ? 'Thăng Manager' : 'Hạ xuống Staff'}
        onClose={() => setConfirm(null)}
        footer={
          <>
            <Button onClick={() => setConfirm(null)}>Huỷ</Button>
            <Button
              variant={confirm?.kind === 'revoke' ? 'danger' : 'play'}
              disabled={busy}
              onClick={async () => {
                if (!confirm || !branchId) return
                const who = formatWalletAddress(confirm.member.account)
                const ok =
                  confirm.kind === 'revoke'
                    ? await run(`Đã thu hồi ${who}`, () => staff.revoke(branchId, confirm.member.account))
                    : await run(`${who} giờ là ${STAFF_ROLE_LABEL[confirm.role]}`, () => staff.grant(branchId, confirm.member.account, confirm.role))
                if (ok) setConfirm(null)
              }}
            >
              {busy ? 'Đang ký…' : 'Xác nhận'}
            </Button>
          </>
        }
      >
        {confirm ? (
          <p className="text-[13.5px] text-ink-muted">
            {confirm.kind === 'revoke'
              ? `Ví ${formatWalletAddress(confirm.member.account)} sẽ mất quyền ở chi nhánh này.`
              : `Đổi vai trò ví ${formatWalletAddress(confirm.member.account)} thành ${STAFF_ROLE_LABEL[confirm.role]}.`}
          </p>
        ) : null}
      </Dialog>
    </ContentPanel>
  )
}

function AddMemberDialog({
  role,
  branchName,
  members,
  busy,
  onClose,
  onSubmit,
}: {
  role: StaffRole | null
  branchName: string
  members: BranchStaffMember[]
  busy: boolean
  onClose: () => void
  onSubmit: (account: string) => void
}) {
  const [account, setAccount] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const submit = () => {
    const bad = validateNewMember(account, members)
    setErr(bad)
    if (!bad) onSubmit(account.trim())
  }
  return (
    <Dialog
      open={role !== null}
      title={role === 'manager' ? 'Thêm manager' : 'Thêm staff'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="play" disabled={busy || !account.trim()} onClick={submit}>
            {busy ? 'Đang ký…' : role === 'manager' ? 'Thêm manager' : 'Thêm staff'}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-[13px] text-ink-muted">
        {role === 'manager'
          ? `Manager quản lý chi nhánh ${branchName}: phòng máy, giá, máy trạm, cấp / thu Staff.`
          : `Staff làm việc tại quầy chi nhánh ${branchName}.`}
      </p>
      <Field label="Địa chỉ ví" hint="Ví chủ agent không nhận vai trò được.">
        <TextInput
          autoFocus
          value={account}
          onChange={(e) => setAccount(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
          }}
          placeholder="0x…"
          className="font-mono"
        />
      </Field>
      {err ? <Notice tone="danger">{err}</Notice> : null}
    </Dialog>
  )
}
