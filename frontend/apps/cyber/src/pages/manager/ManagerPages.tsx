import { AlertTriangle, Ban, CheckCircle2, Clock3, KeyRound, Monitor, Plus, Power, ReceiptText, RotateCcw, Undo2, Utensils, Wallet, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatHm, formatVnd, formatXu } from '../../data/format'
import { useBranchFloor, useCustomerRequests } from '../../data/hooks'
import { ZONES } from '../../data/mock'
import { occupancy } from '../../data/pc'
import { MANAGER_ACTOR, useCyber } from '../../data/store'
import type { SessionLog } from '../../data/types'
import { RequestItem, StatePill } from '../../domain'
import { ContentPanel, PageHead, SidePanel } from '../../layout/DashboardLayout'
import { Button, Card, CardBody, CardHeader, CountBadge, Dialog, Field, ListRow, Select, StatTile, Table, Tabs, Td, TextInput, Th, Tr } from '../../ui'
import { OwnerMembers } from '../owner/OwnerMembers'
import { OwnerPricing } from '../owner/OwnerPricing'
import { OwnerShifts } from '../owner/OwnerShifts'
import { OwnerStaff } from '../owner/OwnerStaff'
import { OrdersBoard, RefundDialog, TopupForm } from '../shared/Flows'
import { useManagerBranch } from './ManagerLayout'

const actor = MANAGER_ACTOR

const REASON: Record<SessionLog['reason'], string> = {
  customer: 'Khách đăng xuất',
  staff: 'Nhân viên tắt',
  out_of_balance: 'Hết tiền',
  stale: 'Mất kết nối',
}

// ─── Tổng quan ───────────────────────────────────────────────────────

export function ManagerOverview() {
  const branchId = useManagerBranch()
  const { state } = useCyber()
  const { pcs } = useBranchFloor(branchId)
  const requests = useCustomerRequests(branchId)
  const sessions = state.sessions.filter((s) => s.branchId === branchId)
  const charged = sessions.reduce((a, s) => a + s.charged - s.refunded, 0)
  const orders = state.orders.filter((o) => o.branchId === branchId && o.status !== 'cancelled')
  const pendingClose = state.closeouts.filter((c) => c.branchId === branchId && c.status === 'pending').length
  const maint = pcs.filter((p) => p.status === 'maintenance').length
  const inUse = pcs.filter((p) => p.status === 'in_use').length
  const audit = state.audit.filter((a) => a.branch === branchId).slice(0, 8)
  return (
    <>
      <ContentPanel>
        <PageHead title="Tổng quan chi nhánh" />
        <div className="grid grid-cols-4 gap-3.5">
          <StatTile icon={<Monitor className="size-6" />} tone="play" label="Máy đang chơi" value={`${inUse}/${pcs.length}`} delta={`Công suất ${Math.round(occupancy(pcs) * 100)}%`} />
          <StatTile icon={<Clock3 className="size-6" />} tone="reserve" label="Tiền giờ đã đóng phiên" value={formatXu(charged)} delta={`${sessions.length} phiên đã đóng`} deltaTone="neutral" />
          <StatTile icon={<Utensils className="size-6" />} tone="help" label="Đơn món" value={orders.length} delta={`${orders.filter((o) => o.status !== 'served').length} chưa mang ra`} deltaTone="neutral" />
          <StatTile icon={<Wrench className="size-6" />} tone={maint ? 'warn' : 'play'} label="Máy bảo trì" value={maint} delta="Xem mục Bảo trì" deltaTone="neutral" />
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          <Card>
            <CardHeader title={<>Việc cần xử lý <CountBadge count={requests.length + pendingClose} /></>} />
            <CardBody className="pt-0">
              <ListRow title="Yêu cầu từ khách đang chờ" trailing={<b>{requests.length}</b>} />
              <ListRow title={<Link to="/manager/topups" className="underline">Nạp chuyển khoản chờ xác nhận</Link>} trailing={<b>{requests.filter((r) => r.kind === 'topup').length}</b>} />
              <ListRow title={<Link to="/manager/shifts" className="underline">Két chờ duyệt</Link>} trailing={<b>{pendingClose}</b>} />
              <ListRow title={<Link to="/manager/orders" className="underline">Đơn món mới</Link>} trailing={<b>{orders.filter((o) => o.status === 'placed').length}</b>} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Hoạt động gần đây" />
            <CardBody className="pt-0">
              {audit.length === 0 ? <p className="text-[12.5px] text-ink-dim">Chưa có.</p> : null}
              {audit.map((a) => (
                <ListRow key={a.id} title={`${a.action} · ${a.detail}`} subtitle={`${a.at} · ${a.actor}`} />
              ))}
            </CardBody>
          </Card>
        </div>
      </ContentPanel>
    </>
  )
}

// ─── Phiên chơi ──────────────────────────────────────────────────────

export function ManagerSessions() {
  const branchId = useManagerBranch()
  const { state, actions } = useCyber()
  const { pcs } = useBranchFloor(branchId)
  const [tab, setTab] = useState<'live' | 'closed'>('live')
  const [refund, setRefund] = useState<SessionLog | null>(null)
  const live = pcs.filter((p) => p.session)
  const closed = state.sessions.filter((s) => s.branchId === branchId)
  return (
    <ContentPanel>
      <PageHead title="Phiên chơi">
        <Tabs
          items={[
            { value: 'live', label: `Đang chơi ${live.length}` },
            { value: 'closed', label: `Đã đóng ${closed.length}` },
          ]}
          value={tab}
          onChange={setTab}
        />
      </PageHead>
      <Card>
        {tab === 'live' ? (
          <Table>
            <thead>
              <tr>
                <Th>Máy</Th>
                <Th>Khách</Th>
                <Th>Bắt đầu</Th>
                <Th align="right">Đã chơi</Th>
                <Th align="right">Còn lại</Th>
                <Th align="right" />
              </tr>
            </thead>
            <tbody>
              {live.map((p) => (
                <Tr key={p.id}>
                  <Td className="font-bold">{p.id}</Td>
                  <Td>{p.session!.member.name}</Td>
                  <Td>{p.session!.startedAt}</Td>
                  <Td align="right">{formatHm(p.session!.elapsedSec)}</Td>
                  <Td align="right">{formatHm(p.session!.remainingSec)}</Td>
                  <Td align="right">
                    <Button size="sm" variant="danger" icon={<Power className="size-3.5" />} onClick={() => actions.stopPc(branchId, p.id, actor)}>
                      Đóng phiên
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Máy</Th>
                <Th>Khách</Th>
                <Th>Giờ</Th>
                <Th>Lý do đóng</Th>
                <Th align="right">Đã trừ</Th>
                <Th align="right">Đã hoàn</Th>
                <Th align="right" />
              </tr>
            </thead>
            <tbody>
              {closed.map((s) => (
                <Tr key={s.id}>
                  <Td className="font-bold">{s.pcId}</Td>
                  <Td>{s.memberName}</Td>
                  <Td>
                    {s.startedAt}–{s.endedAt} · {formatHm(s.durationSec)}
                  </Td>
                  <Td>{REASON[s.reason]}</Td>
                  <Td align="right">{formatXu(s.charged)}</Td>
                  <Td align="right" className={s.refunded ? 'text-warn' : ''}>
                    {formatXu(s.refunded)}
                  </Td>
                  <Td align="right">
                    <Button size="sm" disabled={s.charged - s.refunded <= 0} icon={<Undo2 className="size-3.5" />} onClick={() => setRefund(s)}>
                      Hoàn tiền
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <p className="text-[12px] text-ink-dim">Hoàn tiền phiên là quyền chỉ Manager (NET 7). Trần mỗi phiên = đã trừ − đã hoàn; tiền về ví khách, ghi nhật ký kèm lý do.</p>
      {refund ? <RefundDialog session={refund} actor={actor} onClose={() => setRefund(null)} /> : null}
    </ContentPanel>
  )
}

// ─── Nạp & thu tiền ──────────────────────────────────────────────────

export function ManagerTopups() {
  const branchId = useManagerBranch()
  const { state, actions } = useCyber()
  const pending = useCustomerRequests(branchId).filter((r) => r.kind === 'topup')
  const recent = state.audit.filter((a) => a.branch === branchId && a.kind === 'money').slice(0, 10)
  const closeouts = state.closeouts.filter((c) => c.branchId === branchId)
  return (
    <>
      <ContentPanel>
        <PageHead title="Nạp & thu tiền" />
        <div className="grid grid-cols-2 gap-3.5">
          <Card>
            <CardHeader title={<>Chuyển khoản chờ xác nhận <CountBadge count={pending.length} /></>} />
            <CardBody className="pt-0">
              {pending.length === 0 ? <p className="text-[12.5px] text-ink-dim">Không có.</p> : null}
              {pending.map((r) => (
                <RequestItem key={r.id} request={r} onAction={(id, a) => actions.resolveRequest(id, a, actor)} />
              ))}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Két theo ca" />
            <CardBody className="pt-0">
              {closeouts.map((c) => (
                <ListRow
                  key={c.id}
                  title={`${c.shift} · ${c.staff}`}
                  subtitle={`${c.date} · đếm ${formatVnd(c.counted)} / dự kiến ${formatVnd(c.expected)}`}
                  trailing={c.status === 'approved' ? <StatePill tone="play">Đã duyệt</StatePill> : <Button size="sm" variant="play" onClick={() => actions.approveCloseout(c.id, actor)}>Duyệt</Button>}
                />
              ))}
            </CardBody>
          </Card>
        </div>
        <Card>
          <CardHeader title="Giao dịch tiền gần đây" />
          <CardBody className="pt-0">
            {recent.map((a) => (
              <ListRow key={a.id} title={`${a.action} · ${a.detail}`} subtitle={`${a.at} · ${a.actor}`} />
            ))}
          </CardBody>
        </Card>
      </ContentPanel>
      <SidePanel>
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><Wallet className="size-4" /> Nạp hộ khách</span>} />
          <CardBody className="pt-0">
            <TopupForm branchId={branchId} actor={actor} />
          </CardBody>
        </Card>
      </SidePanel>
    </>
  )
}

// ─── Đơn món ─────────────────────────────────────────────────────────

export function ManagerOrders() {
  const branchId = useManagerBranch()
  return (
    <ContentPanel>
      <PageHead title="Đơn món" meta={<ReceiptText className="inline size-4" />} />
      <OrdersBoard branchId={branchId} actor={actor} />
    </ContentPanel>
  )
}

// ─── Bảo trì & thiết bị ──────────────────────────────────────────────

export function ManagerMaintenance() {
  const branchId = useManagerBranch()
  const { state, actions } = useCyber()
  const { pcs } = useBranchFloor(branchId)
  const devices = state.devices.filter((d) => d.branchId === branchId)
  const [filter, setFilter] = useState<'all' | 'maintenance' | 'disabled'>('all')
  const [adding, setAdding] = useState(false)
  const pcOf = (label: string) => pcs.find((p) => p.id === label)
  const shown = devices.filter((d) => filter === 'all' || (filter === 'disabled' ? d.status === 'disabled' : pcOf(d.label)?.status === 'maintenance'))
  return (
    <ContentPanel>
      <PageHead title="Bảo trì & thiết bị" meta={`${devices.length} máy`}>
        <Tabs
          items={[
            { value: 'all', label: 'Tất cả' },
            { value: 'maintenance', label: `Bảo trì ${pcs.filter((p) => p.status === 'maintenance').length}` },
            { value: 'disabled', label: `Vô hiệu ${devices.filter((d) => d.status === 'disabled').length}` },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <Button size="sm" variant="play" icon={<Plus className="size-3.5" />} onClick={() => setAdding(true)}>
          Thêm máy
        </Button>
      </PageHead>
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Máy</Th>
              <Th>Khu</Th>
              <Th>Khoá ký (signer)</Th>
              <Th align="center">Trạng thái</Th>
              <Th align="right">Thao tác</Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((d) => {
              const pc = pcOf(d.label)
              const busy = pc?.status === 'in_use'
              return (
                <Tr key={d.id}>
                  <Td className="font-bold">{d.label}</Td>
                  <Td>{ZONES.find((z) => z.id === d.zoneId)?.name}</Td>
                  <Td className="font-mono text-[12px] text-ink-muted">{d.signer}</Td>
                  <Td align="center">
                    {d.status === 'disabled' ? (
                      <StatePill tone="danger">Vô hiệu</StatePill>
                    ) : pc?.status === 'maintenance' ? (
                      <StatePill tone="warn">Bảo trì</StatePill>
                    ) : busy ? (
                      <StatePill tone="play">Đang chơi</StatePill>
                    ) : (
                      <StatePill tone="neutral">Sẵn sàng</StatePill>
                    )}
                  </Td>
                  <Td align="right">
                    <div className="flex justify-end gap-1.5">
                      {d.status === 'active' && !busy ? (
                        pc?.status === 'maintenance' ? (
                          <Button size="sm" icon={<CheckCircle2 className="size-3.5" />} onClick={() => actions.setPcState(branchId, d.label, 'idle', actor)}>
                            Xong bảo trì
                          </Button>
                        ) : (
                          <Button size="sm" icon={<Wrench className="size-3.5" />} onClick={() => actions.setPcState(branchId, d.label, 'maintenance', actor)}>
                            Bảo trì
                          </Button>
                        )
                      ) : null}
                      <Button size="sm" icon={<KeyRound className="size-3.5" />} onClick={() => actions.rotateSigner(d.id, actor)}>
                        Đổi khoá
                      </Button>
                      {d.status === 'active' ? (
                        <Button size="sm" variant="danger" disabled={busy} title={busy ? 'Đóng phiên trước' : undefined} icon={<Ban className="size-3.5" />} onClick={() => actions.setDeviceStatus(d.id, 'disabled', actor)}>
                          Vô hiệu
                        </Button>
                      ) : (
                        <Button size="sm" variant="play" icon={<RotateCcw className="size-3.5" />} onClick={() => actions.setDeviceStatus(d.id, 'active', actor)}>
                          Kích hoạt
                        </Button>
                      )}
                    </div>
                  </Td>
                </Tr>
              )
            })}
          </tbody>
        </Table>
      </Card>
      <p className="flex items-center gap-1.5 text-[12px] text-ink-dim">
        <AlertTriangle className="size-3.5" /> Đổi khoá khi thay máy hoặc lộ khoá: phiên đang chạy phải ký lại bằng khoá mới. Vô hiệu máy cần đóng phiên trước.
      </p>
      {adding ? <AddDeviceDialog branchId={branchId} onClose={() => setAdding(false)} /> : null}
    </ContentPanel>
  )
}

function AddDeviceDialog({ branchId, onClose }: { branchId: string; onClose: () => void }) {
  const { state, actions } = useCyber()
  const [zoneId, setZoneId] = useState('STD')
  const count = (state.floors[branchId] ?? []).filter((p) => p.zoneId === zoneId).length
  const [label, setLabel] = useState('')
  const suggested = `${zoneId}-${String(count + 1).padStart(2, '0')}`
  const final = (label || suggested).toUpperCase()
  const exists = (state.floors[branchId] ?? []).some((p) => p.id === final)
  return (
    <Dialog
      open
      title="Thêm máy trạm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button
            variant="play"
            disabled={exists}
            onClick={() => {
              actions.registerDevice(branchId, zoneId, final, actor)
              onClose()
            }}
          >
            Thêm {final}
          </Button>
        </>
      }
    >
      <Field label="Khu">
        <Select aria-label="Khu" value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
          {ZONES.map((z) => (
            <option key={z.id} value={z.id}>
              {z.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Tên máy" hint="Resource.registerDevice + NetCatalog.addStation; máy sinh khoá ký khi cài app khoá máy.">
        <TextInput aria-label="Tên máy" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={suggested} />
      </Field>
      {exists ? <p className="text-[12.5px] text-danger">Tên máy đã có.</p> : null}
    </Dialog>
  )
}

// ─── Màn dùng lại của Owner, cố định chi nhánh ───────────────────────

export function ManagerMembers() {
  return <OwnerMembers branchId={useManagerBranch()} />
}
export function ManagerShifts() {
  return <OwnerShifts branchId={useManagerBranch()} />
}
export function ManagerStaff() {
  return <OwnerStaff branchId={useManagerBranch()} />
}
export function ManagerPricing() {
  return <OwnerPricing branchId={useManagerBranch()} />
}
