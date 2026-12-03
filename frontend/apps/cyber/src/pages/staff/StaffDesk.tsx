import { LogIn, LogOut, Play, UserPlus, Utensils, Wallet, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useBranchFloor, useCustomerRequests } from '../../data/hooks'
import { pcDisplayState } from '../../data/pc'
import { useCyber } from '../../data/store'
import { PcDetailCard, PcGrid, QuickAction, RequestItem } from '../../domain'
import { ContentPanel, PageHead, SidePanel } from '../../layout/DashboardLayout'
import { Button, Card, CountBadge, Notice, Tabs } from '../../ui'
import { usePcActions } from '../shared/PcActions'
import { useStaff } from './StaffLayout'

type ZoneTab = 'all' | 'STD' | 'VIP' | 'attention'

export function StaffDesk() {
  const { branchId, actor, duty, onDuty } = useStaff()
  const { actions } = useCyber()
  const navigate = useNavigate()
  const { pcs } = useBranchFloor(branchId)
  const requests = useCustomerRequests(branchId)
  const pcActions = usePcActions(branchId, actor, { canMaintain: false, disabled: !onDuty })
  const [tab, setTab] = useState<ZoneTab>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const attention = useMemo(() => pcs.filter((p) => ['help', 'low'].includes(pcDisplayState(p))), [pcs])
  const shown = tab === 'all' ? pcs : tab === 'attention' ? attention : pcs.filter((p) => p.zoneId === tab)
  const selected = selectedId ? pcs.find((p) => p.id === selectedId) : undefined

  const onRequest = (id: string, a: string) => {
    const r = requests.find((x) => x.id === id)
    if (a === 'go' && r) setSelectedId(r.pcId)
    actions.resolveRequest(id, a, actor)
  }

  return (
    <>
      <ContentPanel>
        {!onDuty ? (
          <Notice tone="warn">
            Bạn đang ngoài ca: chỉ xem được. <Link to="/staff/shift" className="underline">Vào ca</Link> để mở máy, nạp tiền, gọi món.
          </Notice>
        ) : null}
        <div className="grid grid-cols-4 gap-3">
          <QuickAction icon={<Play className="size-6" />} title="Mở máy" detail="Vãng lai / hội viên" tone="play" shortcut="F3" onClick={() => onDuty && pcActions.open({ kind: 'open' })} />
          <QuickAction icon={<Wallet className="size-6" />} title="Nạp tiền" detail="Tiền mặt · chuyển khoản" tone="topup" shortcut="F4" onClick={() => onDuty && pcActions.open({ kind: 'topup' })} />
          <QuickAction icon={<Utensils className="size-6" />} title="Gọi món" detail="Đồ ăn tới máy" tone="help" shortcut="F5" onClick={() => onDuty && pcActions.open({ kind: 'order' })} />
          <QuickAction icon={<UserPlus className="size-6" />} title="Hội viên" detail="Đăng ký bằng SĐT" tone="reserve" shortcut="F6" onClick={() => navigate('/staff/members')} />
        </div>
        <PageHead title={<span className="text-[19px]">Máy trạm</span>}>
          <Tabs
            items={[
              { value: 'all', label: `Tất cả ${pcs.length}` },
              { value: 'STD', label: 'Standard' },
              { value: 'VIP', label: 'VIP' },
              { value: 'attention', label: `Cần xử lý ${attention.length}`, tone: '#f9a8d4' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </PageHead>
        <PcGrid pcs={shown} columns={7} selectedId={selectedId ?? undefined} onSelect={(pc) => setSelectedId(pc.id)} />
      </ContentPanel>
      <SidePanel>
        {selected ? (
          <div className="relative">
            <button type="button" aria-label="Đóng chi tiết máy" onClick={() => setSelectedId(null)} className="absolute top-3 right-3 z-10 rounded-lg p-1 text-ink-dim hover:bg-white/10">
              <X className="size-4" />
            </button>
            <PcDetailCard pc={selected} actions={pcActions.actionsFor(selected)} />
          </div>
        ) : null}
        <div className="px-1 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold">Yêu cầu từ khách</h2>
            <CountBadge count={requests.length} />
          </div>
          {requests.length === 0 ? <p className="py-4 text-[12.5px] text-ink-dim">Không có yêu cầu nào.</p> : null}
          {requests.map((r) => (
            <RequestItem key={r.id} request={r} onAction={onDuty ? onRequest : undefined} />
          ))}
        </div>
        <div className="flex-1" />
        <Card className="px-4 py-3.5">
          <div className="font-extrabold">Ca của tôi</div>
          <div className="text-xs text-ink-dim">
            {onDuty ? `${duty.shiftName} · vào ca ${duty.since} · ${duty.drawer.txCount} giao dịch` : 'Đang ngoài ca'}
          </div>
          <Link to="/staff/shift" className="block">
            <Button className="mt-2.5" block size="sm" icon={onDuty ? <LogOut className="size-3.5" /> : <LogIn className="size-3.5" />}>
              {onDuty ? 'Kết ca & bàn giao' : 'Vào ca'}
            </Button>
          </Link>
        </Card>
      </SidePanel>
      {pcActions.dialogs}
    </>
  )
}
