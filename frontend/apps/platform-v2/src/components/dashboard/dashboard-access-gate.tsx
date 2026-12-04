import React, { createContext, useContext } from 'react'
import { formatWalletAddress, isConnectivityError } from '@meta-platform/chain'
import type { WalletRole } from '@/contracts/chain-access'
import { platformRoleLabel } from '@/components/PlatformRoleStatus'
import { useGetActiveWallet, useSwitchWallet } from '@/hooks/useGetActiveWallet'
import { usePlatformRole } from '@/hooks/use-platform-role'

export type DashboardAccess = {
  role: WalletRole
  address: string
  /** Nhãn vai trò nền tảng: Owner / Admin / Chờ nhận quyền owner. */
  label: string
  /** Owner hoặc Admin: được mở trang Hệ thống. */
  canManageSystem: boolean
}

const DashboardAccessContext = createContext<DashboardAccess | null>(null)

/** Vai trò của ví đang chọn; chỉ có giá trị bên trong DashboardAccessGate. */
export function useDashboardAccess(): DashboardAccess | null {
  return useContext(DashboardAccessContext)
}

export const GateScreen: React.FC<{
  title: string
  note?: string
  action?: React.ReactNode
  spinning?: boolean
}> = ({ title, note, action, spinning }) => (
  <div className="min-h-screen w-full flex items-center justify-center px-4 bg-[linear-gradient(160deg,#eef8ff_0%,#f6fbff_45%,#e6f7fb_100%)]">
    <div className="ref-glass-card w-full max-w-[380px] p-6 flex flex-col items-center gap-3 text-center bg-white/80">
      {spinning && (
        <div className="w-8 h-8 rounded-full border-[3px] border-[#06B6D4]/20 border-t-[#06B6D4] animate-spin" />
      )}
      <div className="text-[14px] font-extrabold text-[#243746]">{title}</div>
      {note && <div className="text-[12px] text-[#64748B] whitespace-pre-line">{note}</div>}
      {action}
    </div>
  </div>
)

export const GateButton: React.FC<{ onClick: () => void; disabled?: boolean; children: React.ReactNode }> = ({
  onClick,
  disabled,
  children,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="mt-1 px-4 py-2 rounded-xl text-[12px] font-bold text-white bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] shadow-2xs cursor-pointer disabled:opacity-60"
  >
    {children}
  </button>
)

/**
 * Dashboard chỉ mở cho ví là Owner / Admin nền tảng (hoặc đang chờ nhận quyền owner),
 * đọc từ PlatformAccess. Ví khác thấy màn "chưa được cấp quyền" và nút đổi ví.
 */
export const DashboardAccessGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { role, loading, error, retry, retrying } = usePlatformRole()
  const wallet = useGetActiveWallet()
  const switchWallet = useSwitchWallet()
  const address = wallet.data?.address

  if (error) {
    const network = isConnectivityError(error)
    return (
      <GateScreen
        title={network ? 'Không kết nối được hệ thống' : 'Không đọc được quyền on-chain'}
        note={error instanceof Error ? error.message : String(error)}
        action={
          <GateButton onClick={retry} disabled={retrying}>
            {retrying ? 'Đang thử lại…' : 'Thử lại'}
          </GateButton>
        }
      />
    )
  }
  if (loading || !role) return <GateScreen title="Đang kiểm tra quyền on-chain…" spinning />
  if (!role.isOwner && !role.isAdmin && !role.isPendingOwner) {
    return (
      <GateScreen
        title="Ví này chưa được cấp quyền"
        note={`${address ? `Ví ${formatWalletAddress(address)} ` : 'Ví đang chọn '}không phải Owner hay Admin nền tảng.\nChọn ví khác để tiếp tục.`}
        action={
          <GateButton onClick={() => switchWallet.mutate()} disabled={switchWallet.isPending}>
            Đổi ví
          </GateButton>
        }
      />
    )
  }
  const access: DashboardAccess = {
    role: 'admin',
    address: address ?? '',
    label: platformRoleLabel(role, false),
    canManageSystem: role.isOwner || role.isAdmin,
  }
  return <DashboardAccessContext.Provider value={access}>{children}</DashboardAccessContext.Provider>
}
