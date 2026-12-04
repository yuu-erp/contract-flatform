import { House, ScrollText, Settings, Store, Users } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CreateAgentDialog } from '../components/CreateAgentDialog'
import { PlatformRightRail } from '../components/PlatformRightRail'
import { usePlatformRole } from '../hooks/use-platform-role'
import { usePlatformWrite } from '../hooks/use-platform-write'
import { GlassShell, type ShellAccount, type ShellNavItem } from '../glass'

export const PLATFORM_NAV: ShellNavItem[] = [
  { to: '/', label: 'Tổng quan', icon: House, end: true },
  { to: '/agents', label: 'Agent', icon: Users },
  { to: '/audit', label: 'Nhật ký', icon: ScrollText },
  { to: '/system', label: 'Hệ thống', icon: Settings },
]

/** Dải cảnh báo khi hệ tạm dừng, đặt trên cùng cột giữa. */
export function PausedBanner() {
  return (
    <div className="glass-pill flex items-center gap-3 rounded-2xl border-[#fed7aa] bg-[#fff7ed]/80 px-4 py-2.5 text-[13px]">
      <span className="amber-gradient rounded-full px-2.5 py-0.5 text-[11px] font-bold">Tạm dừng</span>
      <span className="font-bold text-[#9a3412]">Hệ đang tạm dừng.</span>
      <span className="text-[#5a718a]">Mọi thao tác ghi on-chain bị khoá cho tới khi mở lại.</span>
    </div>
  )
}

/** Khung app platform khi đã có contract: nút "Tạo agent", cột phải, dải tạm dừng. */
export function PlatformShell({ account, children }: { account?: ShellAccount; children: ReactNode }) {
  const { canWrite, adminOnlyHint, paused, isOperator } = usePlatformWrite()
  const { error: chainError } = usePlatformRole()
  const [createOpen, setCreateOpen] = useState(false)
  const queryClient = useQueryClient()

  return (
    <GlassShell
      brand="Meta Platform"
      nav={PLATFORM_NAV}
      primaryAction={
        isOperator
          ? {
              label: 'Tạo agent',
              icon: Store,
              onClick: () => setCreateOpen(true),
              disabled: !canWrite,
              title: adminOnlyHint ?? 'Tạo agent mới',
            }
          : undefined
      }
      account={account}
      // Mất kết nối chain: ẩn cột phải để không hiện số liệu / trạng thái sai.
      rightRail={chainError ? undefined : <PlatformRightRail />}
      banner={paused && !chainError ? <PausedBanner /> : null}
    >
      {children}
      <CreateAgentDialog
        showTrigger={false}
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => void queryClient.invalidateQueries({ queryKey: ['agents'] })}
      />
    </GlassShell>
  )
}

/** Khung tối giản trước khi đăng nhập / chưa nối contract. */
export function BareShell({ account, children }: { account?: ShellAccount; children: ReactNode }) {
  return (
    <GlassShell brand="Meta Platform" nav={PLATFORM_NAV} account={account}>
      {children}
    </GlassShell>
  )
}

/** Mục trong menu tài khoản. */
export function AccountMenuItem({
  children,
  onClick,
  active,
  disabled,
}: {
  children: ReactNode
  onClick?: () => void
  active?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[12.5px] font-bold text-[#243746] transition hover:bg-[#E0F7FA] hover:text-[#0891b2] disabled:opacity-50"
    >
      {children}
      {active ? <span className="size-2.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]" /> : null}
    </button>
  )
}
