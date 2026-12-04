import { KeyRound, LogIn, LogOut, Plus, ShieldCheck, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatVnd, formatXu } from '../../data/format'
import { useCustomerRequests } from '../../data/hooks'
import { STAFF } from '../../data/mock-owner'
import { STAFF_NAME, useCyber } from '../../data/store'
import type { CustomerRequest } from '../../data/types'
import { RequestItem, StatePill } from '../../domain'
import { ContentPanel, PageHead, SidePanel } from '../../layout/DashboardLayout'
import { Avatar, Button, Card, CardBody, CardHeader, Field, ListRow, Notice, SearchInput, Select, Table, Tabs, Td, TextInput, Th, Tr } from '../../ui'
import { OrderDialog, OrdersBoard, TopupForm } from '../shared/Flows'
import { useChainEnabled } from '../../chain/ChainRoot'
import { ChainStaffMembers } from './StaffMembersChain'
import { ChainStaffTopup } from './StaffTopupChain'
import { useStaff } from './StaffLayout'

function OffDuty() {
  return <Notice tone="warn">Bạn đang ngoài ca. Vào ca ở mục “Ca của tôi” để thao tác.</Notice>
}

// ─── Yêu cầu ─────────────────────────────────────────────────────────

type ReqTab = 'all' | CustomerRequest['kind']

export function StaffRequests() {
  const { branchId, actor, onDuty } = useStaff()
  const { actions } = useCyber()
  const requests = useCustomerRequests(branchId)
  const [tab, setTab] = useState<ReqTab>('all')
  const shown = tab === 'all' ? requests : requests.filter((r) => r.kind === tab)
  const count = (k: CustomerRequest['kind']) => requests.filter((r) => r.kind === k).length
  return (
    <ContentPanel>
      <PageHead title="Yêu cầu từ khách" meta={`${requests.length} đang chờ`}>
        <Tabs
          items={[
            { value: 'all', label: 'Tất cả' },
            { value: 'help', label: `Hỗ trợ ${count('help')}` },
            { value: 'topup', label: `Nạp ${count('topup')}` },
            { value: 'order', label: `Món ${count('order')}` },
            { value: 'low_time', label: `Sắp hết giờ ${count('low_time')}` },
          ]}
          value={tab}
          onChange={setTab}
        />
      </PageHead>
      {!onDuty ? <OffDuty /> : null}
      <Card>
        <CardBody>
          {shown.length === 0 ? <p className="py-8 text-center text-ink-dim">Không có yêu cầu nào.</p> : null}
          {shown.map((r) => (
            <RequestItem key={r.id} request={r} onAction={onDuty ? (id, a) => actions.resolveRequest(id, a, actor) : undefined} />
          ))}
        </CardBody>
      </Card>
      <p className="text-[12px] text-ink-dim">
        Xác nhận nạp chuyển khoản sau khi thấy tiền vào tài khoản quán (đối chiếu mã nạp). Yêu cầu từ máy khách đi qua kênh tin nhắn, không lên chain; chỉ bút toán nạp mới ghi vào Ledger.
      </p>
    </ContentPanel>
  )
}

// ─── Nạp tiền ─────────────────────────────────────────────────────────

export function StaffTopup() {
  return useChainEnabled() ? <ChainStaffTopup /> : <DemoStaffTopup />
}

function DemoStaffTopup() {
  const { branchId, actor, duty, onDuty } = useStaff()
  const { state, actions } = useCyber()
  const pending = useCustomerRequests(branchId).filter((r) => r.kind === 'topup')
  const recent = state.audit.filter((a) => a.branch === branchId && a.action === 'Nạp ví').slice(0, 8)
  const d = duty.drawer
  return (
    <>
      <ContentPanel>
        <PageHead title="Nạp tiền" />
        {!onDuty ? <OffDuty /> : null}
        <div className="grid grid-cols-[380px_1fr] gap-3.5">
          <Card>
            <CardHeader title="Nạp tại quầy" />
            <CardBody className="pt-0">
              <TopupForm branchId={branchId} actor={actor} disabled={!onDuty} />
            </CardBody>
          </Card>
          <Card className="min-w-0">
            <CardHeader title="Nạp gần đây" />
            <CardBody className="pt-0">
              {recent.length === 0 ? <p className="py-6 text-center text-[12.5px] text-ink-dim">Chưa có giao dịch nạp trong phiên demo.</p> : null}
              {recent.map((a) => (
                <ListRow key={a.id} title={a.detail} subtitle={`${a.at} · ${a.actor}`} />
              ))}
            </CardBody>
          </Card>
        </div>
      </ContentPanel>
      <SidePanel>
        <Card>
          <CardHeader title="Két của tôi" />
          <CardBody className="pt-0">
            <ListRow title="Đầu ca" trailing={<b>{formatVnd(d.opening)}</b>} />
            <ListRow title="Tiền mặt thu" trailing={<b className="text-play">{formatVnd(d.cash)}</b>} />
            <ListRow title="Chuyển khoản" trailing={<b>{formatVnd(d.transfer)}</b>} />
            <ListRow title="Tiền mặt phải có" subtitle={`${d.txCount} giao dịch`} trailing={<b className="text-warn">{formatVnd(d.opening + d.cash)}</b>} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Chờ xác nhận chuyển khoản" />
          <CardBody className="pt-0">
            {pending.length === 0 ? <p className="text-[12.5px] text-ink-dim">Không có.</p> : null}
            {pending.map((r) => (
              <RequestItem key={r.id} request={r} onAction={onDuty ? (id, a) => actions.resolveRequest(id, a, actor) : undefined} />
            ))}
          </CardBody>
        </Card>
      </SidePanel>
    </>
  )
}

// ─── Gọi món ──────────────────────────────────────────────────────────

export function StaffOrders() {
  const { branchId, actor, onDuty } = useStaff()
  const [open, setOpen] = useState(false)
  return (
    <ContentPanel>
      <PageHead title="Đơn món">
        <Button size="sm" variant="play" disabled={!onDuty} icon={<Plus className="size-3.5" />} onClick={() => setOpen(true)}>
          Gọi món hộ khách
        </Button>
      </PageHead>
      {!onDuty ? <OffDuty /> : null}
      <OrdersBoard branchId={branchId} actor={actor} />
      <p className="text-[12px] text-ink-dim">Món trả bằng ví khách lúc đặt. Huỷ đơn chưa mang ra thì hoàn đủ vào ví (bút toán hoàn của module IQR).</p>
      {open ? <OrderDialog branchId={branchId} onClose={() => setOpen(false)} /> : null}
    </ContentPanel>
  )
}

// ─── Hội viên ─────────────────────────────────────────────────────────

/** Có ví + deployments: đọc / ghi chain (`StaffMembersChain.tsx`); không thì kho demo. */
export function StaffMembers() {
  return useChainEnabled() ? <ChainStaffMembers /> : <DemoStaffMembers />
}

function DemoStaffMembers() {
  const { branchId, actor, onDuty } = useStaff()
  const { state, actions } = useCyber()
  const [q, setQ] = useState('')
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [phone, setPhone] = useState('')
  const [msg, setMsg] = useState('')
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return state.members.filter((m) => !needle || m.name.toLowerCase().includes(needle) || m.phoneMasked.includes(needle)).slice(0, 30)
  }, [state.members, q])
  const validPhone = /^0\d{9}$/.test(phone)
  return (
    <>
      <ContentPanel>
        <PageHead title="Hội viên" meta={`${state.members.length} tài khoản`}>
          <SearchInput value={q} onChange={setQ} placeholder="Tên, số điện thoại…" className="w-[260px]" />
        </PageHead>
        {msg ? <Notice>{msg}</Notice> : null}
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
              {rows.map((m) => (
                <Tr key={m.id}>
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={m.name} size={30} />
                      <div>
                        <div className="font-bold">{m.name}</div>
                        <div className="text-[11.5px] text-ink-dim">{m.phoneMasked}</div>
                      </div>
                    </div>
                  </Td>
                  <Td align="right" className="font-bold">
                    {formatXu(m.mainBalance)}
                  </Td>
                  <Td align="center">{m.blocked ? <StatePill tone="danger">Đang chặn</StatePill> : <StatePill tone="play">Hoạt động</StatePill>}</Td>
                  <Td align="right">
                    <div className="flex justify-end gap-1.5">
                      <Button
                        size="sm"
                        disabled={!onDuty}
                        icon={<ShieldCheck className="size-3.5" />}
                        onClick={() => setMsg(`OTP cho ${m.name}: ${actions.issueOtp(m.id, branchId, actor)} · hạn 10 phút, dùng một lần`)}
                      >
                        OTP
                      </Button>
                      <Button
                        size="sm"
                        disabled={!onDuty}
                        icon={<KeyRound className="size-3.5" />}
                        onClick={() => {
                          actions.resetPassword(m.id, branchId, actor)
                          setMsg(`Đã gửi mật khẩu tạm cho ${m.name}`)
                        }}
                      >
                        Mật khẩu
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
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><UserPlus className="size-4" /> Đăng ký hội viên</span>} />
          <CardBody className="pt-0">
            <Field label="Tên hiển thị">
              <TextInput aria-label="Tên hội viên" value={name} onChange={(e) => setName(e.target.value)} placeholder="vd. KuroNeko" />
            </Field>
            <Field label="Tên đăng nhập">
              <TextInput aria-label="Tên đăng nhập hội viên" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))} />
            </Field>
            <Field label="Số điện thoại" hint="Chỉ lưu hash có salt trên chain, không lưu số rõ.">
              <TextInput aria-label="Số điện thoại" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="09xxxxxxxx" />
            </Field>
            <Button
              block
              variant="play"
              disabled={!onDuty || !name.trim() || username.length < 3 || !validPhone}
              onClick={() => {
                actions.registerMember(name.trim(), username, phone, branchId, actor)
                setMsg(`Đã đăng ký ${name.trim()} (@${username}). Nạp tiền để khách bắt đầu chơi.`)
                setName('')
                setUsername('')
                setPhone('')
              }}
            >
              Đăng ký
            </Button>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="text-[12.5px] text-ink-muted">
            Khách đăng nhập máy bằng mật khẩu, OTP do quầy cấp hoặc quét QR. Chặn / mở chặn khách chỉ Manager làm được.
          </CardBody>
        </Card>
      </SidePanel>
    </>
  )
}

// ─── Ca của tôi ───────────────────────────────────────────────────────

export function StaffShift() {
  const { branchId, duty } = useStaff()
  const { actions } = useCyber()
  const [opening, setOpening] = useState('500000')
  const receivers = STAFF.filter((s) => s.branchId === branchId && s.role === 'staff' && s.name !== STAFF_NAME)
  const [to, setTo] = useState(receivers[0]?.name ?? '')
  const d = duty.drawer
  const expected = d.opening + d.cash
  const [counted, setCounted] = useState('')
  const n = Number(counted || 0)
  return (
    <>
      <ContentPanel>
        <PageHead
          title="Ca của tôi"
          meta={duty.status === 'off' ? 'Ngoài ca' : `${duty.shiftName} · ${duty.positionName} · vào ca ${duty.since}`}
        />
        {duty.status === 'off' ? (
          <Card className="max-w-[460px]">
            <CardHeader title="Vào ca" />
            <CardBody className="pt-0">
              <p className="mb-3 text-[12.5px] text-ink-muted">
                Vào ca mở quyền của vị trí <b className="text-ink">{duty.positionName}</b> trong {duty.shiftName.toLowerCase()} (Duty.checkIn). Đếm két đầu ca trước khi nhận.
              </p>
              <Field label="Tiền mặt đầu ca (VND)">
                <TextInput aria-label="Tiền mặt đầu ca" inputMode="numeric" value={opening} onChange={(e) => setOpening(e.target.value.replace(/\D/g, ''))} />
              </Field>
              <Button block variant="play" icon={<LogIn className="size-4" />} onClick={() => actions.checkIn(Number(opening || 0))}>
                Vào ca
              </Button>
            </CardBody>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-4 gap-3.5">
              {[
                ['Đầu ca', formatVnd(d.opening)],
                ['Tiền mặt thu', formatVnd(d.cash)],
                ['Chuyển khoản', formatVnd(d.transfer)],
                ['Phải có trong két', formatVnd(expected)],
              ].map(([k, v]) => (
                <Card key={k} className="p-4">
                  <div className="text-xs text-ink-dim">{k}</div>
                  <div className="text-xl font-extrabold">{v}</div>
                </Card>
              ))}
            </div>
            {duty.status === 'handover' ? (
              <Card>
                <CardHeader title="Đang giao ca" extra={<StatePill tone="topup">Chờ {duty.handoverTo} xác nhận</StatePill>} />
                <CardBody className="pt-0 text-[13px] text-ink-muted">
                  <p>
                    Biên bản két đã gửi Manager duyệt. Bạn vẫn giữ quyền tới khi <b className="text-ink">{duty.handoverTo}</b> đếm lại và xác nhận ở máy của họ.
                  </p>
                  <Button className="mt-3" variant="play" icon={<LogOut className="size-4" />} onClick={() => actions.checkOut()}>
                    {duty.handoverTo} đã xác nhận · ra ca
                  </Button>
                </CardBody>
              </Card>
            ) : (
              <Card className="max-w-[520px]">
                <CardHeader title="Kết ca & bàn giao" />
                <CardBody className="pt-0">
                  <Field label="Người nhận ca">
                    <Select aria-label="Người nhận ca" value={to} onChange={(e) => setTo(e.target.value)}>
                      {receivers.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Tiền mặt đếm được (VND)" hint={`Dự kiến ${formatVnd(expected)}`}>
                    <TextInput aria-label="Tiền mặt đếm được" inputMode="numeric" value={counted} onChange={(e) => setCounted(e.target.value.replace(/\D/g, ''))} />
                  </Field>
                  {counted && n !== expected ? (
                    <div className="mb-3">
                      <Notice tone="warn">Lệch {formatVnd(n - expected)}. Manager sẽ thấy chênh lệch khi duyệt két.</Notice>
                    </div>
                  ) : null}
                  <Button block variant="topup" disabled={!to || !counted} icon={<LogOut className="size-4" />} onClick={() => actions.startHandover(to, n)}>
                    Giao ca cho {to}
                  </Button>
                </CardBody>
              </Card>
            )}
          </>
        )}
      </ContentPanel>
      <SidePanel>
        <Card>
          <CardHeader title="Quy tắc ca" />
          <CardBody className="flex flex-col gap-2 pt-0 text-[12.5px] text-ink-muted">
            <p>Nhân viên chỉ có quyền của vị trí trong ca đang trực. Hết giờ mà người sau chưa tới thì làm tiếp (tăng ca) tới trần của chi nhánh.</p>
            <p>Giao ca: đếm két → người nhận xác nhận → phiên của người giao mới đóng. Chênh lệch két do Manager duyệt.</p>
          </CardBody>
        </Card>
      </SidePanel>
    </>
  )
}
