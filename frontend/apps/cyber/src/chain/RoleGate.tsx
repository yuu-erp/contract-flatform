import {
  AgentAccessApi,
  AgentAccessContract,
  BranchRegistryApi,
  BranchRegistryContract,
  canManage,
  formatWalletAddress,
  parsePlatformDeployments,
  resolveBranchGate,
  toAddress,
  useActiveWallet,
  useConnectWallet,
  type BranchGate,
  type BranchGateRole,
} from '@meta-platform/chain'
import { useQuery } from '@tanstack/react-query'
import { ShieldCheck, Store, Wallet } from 'lucide-react'
import { createContext, use, type ReactNode } from 'react'
import { Backdrop } from '../layout/Backdrop'
import { Brand, Button, Glass, Notice } from '../ui'
import { useChainEnabled } from './ChainRoot'
import { cyberDeployments, deploymentsMissing } from './deployments'
import { cyberEnv } from './env'

export type GateInfo = { domain: string; branchId: number; agentId: number; role: BranchGateRole; account: string }

const GateContext = createContext<GateInfo | null>(null)
/** Chi nhánh + vai trò của ví đang chọn (null = bản demo, không qua cổng). */
export const useGate = () => use(GateContext)

const ROLE_LABEL: Record<BranchGateRole, string> = { owner: 'Owner', manager: 'Manager', staff: 'Staff' }
const NEED_LABEL = { owner: 'Owner (chủ agent)', manager: 'Manager (hoặc Owner)', staff: 'Staff / Manager / Owner' } as const

export type GateNeed = keyof typeof NEED_LABEL

function allowed(need: GateNeed, role: BranchGateRole): boolean {
  if (need === 'owner') return role === 'owner'
  if (need === 'manager') return canManage(role)
  return true
}

const SUBTITLE: Record<GateNeed, string> = { owner: 'Đăng nhập Owner', manager: 'Đăng nhập Manager', staff: 'Đăng nhập Staff' }

function gateReader(account: string) {
  const addr = parsePlatformDeployments(cyberDeployments)
  const branches = new BranchRegistryApi(new BranchRegistryContract(account, addr.branches))
  const access = new AgentAccessApi(new AgentAccessContract(account, addr.agentAccess))
  return {
    branchByDomain: (d: string) => branches.branchByDomain(d),
    getBranch: (id: number) => branches.getBranch(id),
    effectiveRoleOf: (id: number, a: string) => access.effectiveRoleOf(id, a),
  }
}

function configError(): string | null {
  if (!cyberEnv.branchDomain) return 'Chưa cấu hình VITE_BRANCH_DOMAIN (domain của tiệm) trong .env.local'
  if (deploymentsMissing) return deploymentsMissing
  try {
    parsePlatformDeployments(cyberDeployments)
    return null
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

function failText(g: Extract<BranchGate, { ok: false }>): string {
  if (g.reason === 'unknown-domain') return `Domain "${g.domain}" chưa gắn chi nhánh nào (BranchRegistry.setBranchDomain).`
  if (g.reason === 'no-role') return `Ví này không có vai trò ở chi nhánh #${g.branchId} của domain "${g.domain}".`
  return 'Thiếu domain của tiệm.'
}

/**
 * Cổng vào màn Owner / Manager / Staff: domain tiệm (env) → chi nhánh → vai trò ví đang chọn. Không có ChainRoot (test, demo)
 * thì cho qua.
 */
export function RoleGate({ need, children }: { need: GateNeed; children: ReactNode }) {
  const enabled = useChainEnabled()
  if (!enabled) return children
  return <ChainGate need={need}>{children}</ChainGate>
}

function ChainGate({ need, children }: { need: GateNeed; children: ReactNode }) {
  const config = configError()
  const wallet = useActiveWallet()
  const connect = useConnectWallet('dark')
  const account = wallet.data?.address ? toAddress(wallet.data.address) : ''
  const gate = useQuery({
    queryKey: ['branch-gate', cyberEnv.branchDomain, account],
    enabled: !config && !!account,
    queryFn: () => resolveBranchGate(gateReader(account), cyberEnv.branchDomain, account),
  })

  const g = gate.data
  if (g?.ok && allowed(need, g.role)) {
    return <GateContext value={{ domain: g.domain, branchId: g.branchId, agentId: g.agentId, role: g.role, account }}>{children}</GateContext>
  }

  let body: ReactNode
  if (config) body = <Notice tone="danger">{config}</Notice>
  else if (wallet.isLoading) body = <p className="text-ink-muted">Đang đọc ví…</p>
  else if (!account) body = <p className="text-ink-muted">Chọn ví để kiểm quyền ở chi nhánh của tiệm.</p>
  else if (gate.isLoading) body = <p className="text-ink-muted">Đang kiểm quyền của {formatWalletAddress(account)}…</p>
  else if (gate.error) body = <Notice tone="danger">Lỗi đọc chain: {String((gate.error as Error).message ?? gate.error)}</Notice>
  else if (g && !g.ok) body = <Notice tone="danger">{failText(g)}</Notice>
  else if (g?.ok) body = <Notice tone="warn">Ví có vai trò {ROLE_LABEL[g.role]}, màn này cần {NEED_LABEL[need]}.</Notice>

  return (
    <div className="relative grid min-h-dvh place-items-center p-6">
      <Backdrop />
      <Glass className="flex w-full max-w-[520px] flex-col gap-4 p-8">
        <Brand subtitle={SUBTITLE[need]} />
        <div className="grid gap-2 rounded-2xl border border-edge-soft bg-black/20 p-4 text-[13px]">
          <div className="flex items-center gap-2">
            <Store className="size-4 text-ink-dim" /> Tiệm: <b>{cyberEnv.branchDomain || '—'}</b>
            {g ? <span className="text-ink-dim">· chi nhánh #{g.branchId || '?'}</span> : null}
          </div>
          <div className="flex items-center gap-2">
            <Wallet className="size-4 text-ink-dim" /> Ví: <b>{account ? formatWalletAddress(account) : 'chưa chọn'}</b>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-ink-dim" /> Cần vai trò: <b>{NEED_LABEL[need]}</b>
          </div>
        </div>
        {body}
        <Button variant="play" size="lg" block disabled={!!config || connect.isPending} onClick={() => connect.mutate()} icon={<Wallet className="size-4" />}>
          {account ? 'Chọn ví khác' : 'Chọn ví'}
        </Button>
      </Glass>
    </div>
  )
}

/** Thẻ nhỏ trên thanh trên: tiệm, chi nhánh, vai trò, ví; bấm để đổi ví. */
export function GateChip() {
  const info = useGate()
  const connect = useConnectWallet('dark')
  if (!info) return null
  return (
    <button
      type="button"
      onClick={() => connect.mutate()}
      title="Đổi ví"
      className="flex h-11 shrink-0 items-center gap-2 rounded-[14px] border border-edge-soft bg-black/20 px-3 text-xs hover:bg-white/10"
    >
      <ShieldCheck className="size-4 text-play" />
      <span className="font-extrabold">{ROLE_LABEL[info.role]}</span>
      <span className="text-ink-dim">
        {info.domain} · CN #{info.branchId} · {formatWalletAddress(info.account)}
      </span>
    </button>
  )
}
