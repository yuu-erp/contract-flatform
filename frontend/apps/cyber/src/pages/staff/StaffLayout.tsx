import { Bell, BellRing, ClipboardCheck, KeyRound, MessageCircle, MonitorPlay, ScanLine, UserPlus, Utensils, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { formatVnd } from '../../data/format'
import { useCustomerRequests } from '../../data/hooks'
import { STAFF_ACTOR, STAFF_BRANCH, useCyber } from '../../data/store'
import { DashboardLayout } from '../../layout/DashboardLayout'
import { IconCluster, InfoPill, Kbd, SearchInput, UserChip, type NavSection } from '../../ui'
import { GateChip, useGate } from '../../chain/RoleGate'

/** Nhân viên quầy demo: chi nhánh, người thao tác, ca. Chỉ thao tác được khi đang trong ca (quyền theo vị trí trong ca). */
export function useStaff() {
  const { state } = useCyber()
  return { branchId: STAFF_BRANCH, actor: STAFF_ACTOR, duty: state.duty, onDuty: state.duty.status !== 'off' }
}

export function StaffLayout() {
  const [q, setQ] = useState('')
  const { state } = useCyber()
  const { duty, onDuty } = useStaff()
  const requests = useCustomerRequests()
  const newOrders = state.orders.filter((o) => o.branchId === STAFF_BRANCH && o.status === 'placed').length
  const nav: NavSection[] = [
    {
      items: [
        { to: '/staff', label: 'Quầy', icon: MonitorPlay, end: true },
        { to: '/staff/requests', label: 'Yêu cầu', icon: BellRing, badge: requests.length || undefined },
        { to: '/staff/topup', label: 'Nạp tiền', icon: Wallet },
        { to: '/staff/orders', label: 'Gọi món', icon: Utensils, badge: newOrders || undefined },
        { to: '/staff/members', label: 'Hội viên', icon: UserPlus },
        { to: '/staff/shift', label: 'Ca của tôi', icon: ClipboardCheck },
        { to: '/staff/member-desk', label: 'Hội viên & OTP (on-chain)', icon: KeyRound },
      ],
    },
  ]
  const gate = useGate()
  return (
    <DashboardLayout
      nav={nav}
      topbar={
        <>
          {gate ? (
            <GateChip />
          ) : (
            <UserChip
              name="Bảo Anh"
              tag="STAFF"
              subtitle={`Cyber Quận 1 · ${onDuty ? duty.shiftName.toLowerCase() : 'ngoài ca'}`}
              gradient="linear-gradient(135deg,#4ade80,#16a34a)"
            />
          )}
          <SearchInput
            value={q}
            onChange={setQ}
            icon={<ScanLine className="size-4" />}
            placeholder="Quét QR hoặc nhập SĐT, tên, số máy…"
            hint={<Kbd>F2</Kbd>}
            className="h-11 w-[440px] shrink-0 border-[1.5px] border-white/35"
          />
          <div className="flex-1" />
          {onDuty ? (
            <InfoPill items={[{ label: 'Tiền mặt đang giữ:', value: formatVnd(duty.drawer.opening + duty.drawer.cash), tone: 'play' }]} />
          ) : (
            <Link to="/staff/shift">
              <InfoPill items={[{ label: 'Chưa vào ca', value: 'Vào ca →', tone: 'warn' }]} />
            </Link>
          )}
          <IconCluster
            items={[
              { icon: Bell, label: 'Thông báo', dot: requests.length > 0 },
              { icon: MessageCircle, label: 'Tin nhắn' },
            ]}
          />
        </>
      }
    >
      <Outlet />
    </DashboardLayout>
  )
}
