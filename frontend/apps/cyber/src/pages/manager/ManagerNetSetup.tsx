import {
  createMockNetManager,
  EMPTY_SPECS,
  formatSpecs,
  macToPcId,
  missingNetKeys,
  pcIdToMac,
  SPEC_KEYS,
  SPEC_LABEL,
  useNetManager,
  validateMachineInput,
  validatePlanInput,
  type BranchFloor,
  type NetManager,
  type PricePlan,
  type PriceWindow,
  type StationSpecs,
} from '@meta-platform/chain'
import { Monitor, Pencil, Plus, Tags, Trash2, LayoutGrid } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useChainEnabled } from '../../chain/ChainRoot'
import { cyberDeployments } from '../../chain/deployments'
import { cyberEnv } from '../../chain/env'
import { useGate } from '../../chain/RoleGate'
import { formatVnd } from '../../data/format'
import { ContentPanel, PageHead } from '../../layout/DashboardLayout'
import { Button, Card, CardBody, CardHeader, Dialog, Field, Notice, Select, Table, Td, TextInput, Th, Toggle, Tr } from '../../ui'

/*
 * Manager dựng phòng máy NET trên chain (docs/modules/net.md mục 5):
 *   1. tạo mức giá (giá gốc + ≤ 4 khung giờ) → 2. tạo khu, gắn mức giá → 3. thêm máy vào khu (tên, MAC → pcId, thông số cấu hình).
 * Máy trạm không có ví cố định; thông số cấu hình lưu ngoài chain theo pcId.
 * Deployments chưa có NET (hoặc VITE_NET_MOCK=1, hoặc bản demo không ví) thì chạy `createMockNetManager` trong bộ nhớ.
 */

const demoManager = createMockNetManager()

export function ManagerNetSetup() {
  return useChainEnabled() ? <ChainNetSetup /> : <NetSetupView manager={demoManager} branchId={1} />
}

function ChainNetSetup() {
  const gate = useGate()
  const manager = useNetManager(cyberDeployments, cyberEnv.netMock)
  const missing = missingNetKeys(cyberDeployments)
  if (!gate) return <ContentPanel>Đang nối ví…</ContentPanel>
  if (!manager && !cyberEnv.netMock && missing.length) {
    return (
      <ContentPanel>
        <Notice tone="danger">
          Chưa cấu hình contract NET trên chain {cyberEnv.chainId}. Thiếu trong deployments: <code>{missing.join(', ')}</code>.
          Chạy <code>make deploy-resource</code> rồi <code>make deploy-net</code>, điền vào{' '}
          <code>deployments/platform-{cyberEnv.chainId}.local.json</code>, đặt <code>VITE_NET_MOCK=0</code>, reload trang.
        </Notice>
      </ContentPanel>
    )
  }
  if (!manager) return <ContentPanel>Đang nối ví… (chọn ví Manager+ để ký giao dịch)</ContentPanel>
  return <NetSetupView manager={manager} branchId={gate.branchId} />
}

type Data = { plans: PricePlan[]; floor: BranchFloor; specs: Record<string, StationSpecs | null> }

const toHm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const fromHm = (s: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim())
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN
}
const windowText = (w: PriceWindow) => `${toHm(w.startMin)}–${toHm(w.endMin)} ${formatVnd(w.pricePerHour)}`
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const STATE_LABEL = { idle: 'Sẵn sàng', reserved: 'Giữ chỗ', maintenance: 'Bảo trì', retired: 'Ngừng dùng' } as const

export function NetSetupView({ manager, branchId }: { manager: NetManager; branchId: number }) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [planDialog, setPlanDialog] = useState<PricePlan | 'new' | null>(null)
  const [zoneDialog, setZoneDialog] = useState(false)
  const [machineDialog, setMachineDialog] = useState(false)

  const reload = useCallback(async () => {
    try {
      const [plans, floor] = await Promise.all([manager.listPlans(branchId), manager.floor(branchId)])
      const pcIds = floor.stations.map((s) => s.pcId)
      const list = await Promise.all(pcIds.map((pc) => manager.stationSpecs(pc)))
      setData({ plans, floor, specs: Object.fromEntries(pcIds.map((pc, i) => [pc, list[i] ?? null])) })
    } catch (e) {
      setError(errText(e))
    }
  }, [manager, branchId])

  useEffect(() => {
    void reload()
  }, [reload])

  /** Chạy một thao tác ghi, báo kết quả, đọc lại. Trả `true` nếu thành công. */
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

  const plans = data?.plans ?? []
  const zones = data?.floor.zones ?? []
  const stations = data?.floor.stations ?? []
  const planName = (id: number) => plans.find((p) => p.id === id)?.name ?? (id ? `#${id}` : 'Giá riêng của khu')
  const zoneName = (id: number) => zones.find((z) => z.id === id)?.name ?? `#${id}`
  const missing = missingNetKeys(cyberDeployments)

  return (
    <ContentPanel>
      <PageHead title="Thiết lập NET" meta={`Chi nhánh #${branchId} · ${manager.simulated ? 'giả lập' : 'on-chain'}`} />
      {manager.simulated ? (
        <Notice tone="warn">
          Chế độ giả lập trong bộ nhớ (mất khi tải lại).{' '}
          {missing.length ? `Deployments chưa có: ${missing.join(', ')} — chạy make deploy-resource / deploy-net.` : 'VITE_NET_MOCK=1.'}
        </Notice>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {done ? <Notice>{done}</Notice> : null}

      <Card>
        <CardHeader
          title={<Step n={1} icon={<Tags className="size-4" />}>Mức giá</Step>}
          extra={
            <Button size="sm" variant="play" icon={<Plus className="size-3.5" />} disabled={busy} onClick={() => setPlanDialog('new')}>
              Tạo mức giá
            </Button>
          }
        />
        <CardBody>
          {plans.length === 0 ? (
            <Empty>Chưa có mức giá. Tạo mức giá trước rồi gắn cho khu.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Tên</Th>
                  <Th align="right">Giá gốc / giờ</Th>
                  <Th>Khung giờ</Th>
                  <Th align="right">Số khu dùng</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {plans.map((p) => (
                  <Tr key={p.id}>
                    <Td className="font-bold">{p.name}</Td>
                    <Td align="right">{formatVnd(p.pricePerHour)}</Td>
                    <Td className="text-ink-muted">{p.windows.length ? p.windows.map(windowText).join(' · ') : '—'}</Td>
                    <Td align="right">{zones.filter((z) => z.planId === p.id).length}</Td>
                    <Td align="right">
                      <Button size="sm" aria-label={`Sửa ${p.name}`} icon={<Pencil className="size-3.5" />} disabled={busy} onClick={() => setPlanDialog(p)}>
                        Sửa
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={<Step n={2} icon={<LayoutGrid className="size-4" />}>Khu vực</Step>}
          extra={
            <Button size="sm" variant="play" icon={<Plus className="size-3.5" />} disabled={busy || plans.length === 0} onClick={() => setZoneDialog(true)}>
              Tạo khu
            </Button>
          }
        />
        <CardBody>
          {zones.length === 0 ? (
            <Empty>Chưa có khu. Mỗi khu gắn một mức giá.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Khu</Th>
                  <Th>Mức giá</Th>
                  <Th align="right">Số máy</Th>
                  <Th align="center">Đang mở</Th>
                </tr>
              </thead>
              <tbody>
                {zones.map((z) => (
                  <Tr key={z.id}>
                    <Td className="font-bold">{z.name}</Td>
                    <Td>
                      <Select
                        aria-label={`Mức giá của ${z.name}`}
                        className="h-8 max-w-[240px]"
                        value={z.planId}
                        disabled={busy}
                        onChange={(e) => {
                          const planId = Number(e.target.value)
                          void run(`Đã gắn "${planName(planId)}" cho khu ${z.name}`, () => manager.setZonePlan(z.id, planId))
                        }}
                      >
                        <option value={0}>Giá riêng ({formatVnd(z.pricePerHour)})</option>
                        {plans.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({formatVnd(p.pricePerHour)})
                          </option>
                        ))}
                      </Select>
                    </Td>
                    <Td align="right">{stations.filter((s) => s.zoneId === z.id).length}</Td>
                    <Td align="center">
                      <Toggle
                        label={`Mở khu ${z.name}`}
                        checked={z.active}
                        disabled={busy}
                        onChange={(v) => void run(`${v ? 'Mở' : 'Đóng'} khu ${z.name}`, () => manager.setZoneActive(z.id, v))}
                      />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={<Step n={3} icon={<Monitor className="size-4" />}>Máy trạm</Step>}
          extra={
            <Button
              size="sm"
              variant="play"
              icon={<Plus className="size-3.5" />}
              disabled={busy || !zones.some((z) => z.active)}
              onClick={() => setMachineDialog(true)}
            >
              Thêm máy
            </Button>
          }
        />
        <CardBody>
          {stations.length === 0 ? (
            <Empty>Chưa có máy. Mở app Station trên máy trạm để lấy tên máy, MAC và cấu hình, rồi thêm vào khu.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Máy</Th>
                  <Th>Khu</Th>
                  <Th>MAC (pcId)</Th>
                  <Th>Cấu hình</Th>
                  <Th>Trạng thái</Th>
                  <Th align="right">#device</Th>
                </tr>
              </thead>
              <tbody>
                {stations.map((s) => (
                  <Tr key={s.deviceId}>
                    <Td className="font-bold">{s.label}</Td>
                    <Td>{zoneName(s.zoneId)}</Td>
                    <Td className="font-mono text-xs">{pcIdToMac(s.pcId) ?? '—'}</Td>
                    <Td className="text-ink-muted" title={data?.specs[s.pcId]?.note || undefined}>
                      {formatSpecs(data?.specs[s.pcId]) || '—'}
                    </Td>
                    <Td>{s.inUse ? 'Đang chơi' : STATE_LABEL[s.state]}</Td>
                    <Td align="right">{s.deviceId}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>

      <PlanDialog
        key={planDialog === 'new' ? 'new' : (planDialog?.id ?? 'closed')}
        plan={planDialog}
        busy={busy}
        onClose={() => setPlanDialog(null)}
        onSave={async (input, id) => {
          const ok = await run(id ? `Đã sửa mức giá "${input.name}"` : `Đã tạo mức giá "${input.name}"`, () =>
            id ? manager.updatePlan(id, input) : manager.createPlan(branchId, input),
          )
          if (ok) setPlanDialog(null)
        }}
      />
      <ZoneDialog
        open={zoneDialog}
        plans={plans}
        busy={busy}
        onClose={() => setZoneDialog(false)}
        onSave={async (name, planId) => {
          if (await run(`Đã tạo khu "${name}"`, () => manager.createZone(branchId, name, planId))) setZoneDialog(false)
        }}
      />
      <MachineDialog
        open={machineDialog}
        zones={zones.filter((z) => z.active)}
        busy={busy}
        onClose={() => setMachineDialog(false)}
        onSave={async (input) => {
          if (await run(`Đã thêm máy "${input.label}"`, () => manager.addMachine({ ...input, branchId }))) setMachineDialog(false)
        }}
      />
    </ContentPanel>
  )
}

function Step({ n, icon, children }: { n: number; icon: ReactNode; children: ReactNode }) {
  return (
    <>
      <span className="grid size-6 place-items-center rounded-full bg-white/15 text-xs">{n}</span>
      {icon}
      {children}
    </>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-3 text-[13px] text-ink-dim">{children}</p>
}

type WindowRow = { start: string; end: string; price: string }

function PlanDialog({
  plan,
  busy,
  onClose,
  onSave,
}: {
  plan: PricePlan | 'new' | null
  busy: boolean
  onClose: () => void
  onSave: (input: { name: string; pricePerHour: number; windows: PriceWindow[] }, id?: number) => void
}) {
  const edit = plan && plan !== 'new' ? plan : null
  const [name, setName] = useState(edit?.name ?? '')
  const [price, setPrice] = useState(edit ? String(edit.pricePerHour) : '')
  const [rows, setRows] = useState<WindowRow[]>(
    edit?.windows.map((w) => ({ start: toHm(w.startMin), end: toHm(w.endMin), price: String(w.pricePerHour) })) ?? [],
  )
  const [err, setErr] = useState<string | null>(null)

  const submit = () => {
    const input = {
      name,
      pricePerHour: Number(price),
      windows: rows.map((r) => ({ startMin: fromHm(r.start), endMin: fromHm(r.end), pricePerHour: Number(r.price) })),
    }
    const bad = input.windows.some((w) => Number.isNaN(w.startMin) || Number.isNaN(w.endMin)) ? 'Giờ dạng HH:MM' : validatePlanInput(input)
    setErr(bad)
    if (!bad) onSave(input, edit?.id)
  }
  const setRow = (i: number, patch: Partial<WindowRow>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)))

  return (
    <Dialog
      open={plan !== null}
      title={edit ? `Sửa mức giá "${edit.name}"` : 'Tạo mức giá'}
      onClose={onClose}
      width={520}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="play" disabled={busy} onClick={submit}>
            {busy ? 'Đang gửi…' : 'Lưu'}
          </Button>
        </>
      }
    >
      <Field label="Tên mức giá">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Thường, VIP, Thi đấu…" maxLength={32} />
      </Field>
      <Field label="Giá gốc / giờ (xu)" hint="Áp dụng ngoài các khung giờ bên dưới.">
        <TextInput inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} placeholder="10000" />
      </Field>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-bold text-ink-muted">Khung giờ giá riêng (tối đa 4, khung trước khớp trước; kết thúc ≤ bắt đầu = qua đêm)</span>
        <Button size="sm" disabled={rows.length >= 4} onClick={() => setRows([...rows, { start: '22:00', end: '06:00', price: '' }])} icon={<Plus className="size-3.5" />}>
          Khung
        </Button>
      </div>
      {rows.map((r, i) => (
        <div key={i} className="mb-2 flex items-center gap-2">
          <TextInput aria-label={`Bắt đầu khung ${i + 1}`} value={r.start} onChange={(e) => setRow(i, { start: e.target.value })} className="w-24" />
          <span>→</span>
          <TextInput aria-label={`Kết thúc khung ${i + 1}`} value={r.end} onChange={(e) => setRow(i, { end: e.target.value })} className="w-24" />
          <TextInput
            aria-label={`Giá khung ${i + 1}`}
            inputMode="numeric"
            placeholder="xu / giờ"
            value={r.price}
            onChange={(e) => setRow(i, { price: e.target.value.replace(/\D/g, '') })}
          />
          <Button size="sm" variant="danger" aria-label={`Xoá khung ${i + 1}`} onClick={() => setRows(rows.filter((_, k) => k !== i))} icon={<Trash2 className="size-3.5" />} />
        </div>
      ))}
      {err ? <Notice tone="danger">{err}</Notice> : null}
    </Dialog>
  )
}

function ZoneDialog({
  open,
  plans,
  busy,
  onClose,
  onSave,
}: {
  open: boolean
  plans: PricePlan[]
  busy: boolean
  onClose: () => void
  onSave: (name: string, planId: number) => void
}) {
  const [name, setName] = useState('')
  const [planId, setPlanId] = useState(0)
  const chosen = planId || plans[0]?.id || 0
  const bad = !name.trim() ? 'Nhập tên khu' : !chosen ? 'Chọn mức giá' : null
  return (
    <Dialog
      open={open}
      title="Tạo khu"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="play" disabled={busy || !!bad} onClick={() => onSave(name.trim(), chosen)}>
            {busy ? 'Đang gửi…' : 'Tạo khu'}
          </Button>
        </>
      }
    >
      <Field label="Tên khu">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Standard, VIP, Stream…" maxLength={32} />
      </Field>
      <Field label="Mức giá" hint="Tạo khu rồi gắn mức giá (2 giao dịch).">
        <Select value={chosen} onChange={(e) => setPlanId(Number(e.target.value))}>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} — {formatVnd(p.pricePerHour)} / giờ
            </option>
          ))}
        </Select>
      </Field>
    </Dialog>
  )
}

const SPEC_PLACEHOLDER: StationSpecs = { cpu: 'i5-12400F', gpu: 'RTX 3060 12GB', ram: '16 GB', monitor: '24" 165Hz', note: 'Ghế gaming, tai nghe…' }

/** MAC → pcId để xem trước; `null` nếu MAC chưa hợp lệ. */
function pcIdOf(mac: string): string | null {
  try {
    return macToPcId(mac)
  } catch {
    return null
  }
}

function MachineDialog({
  open,
  zones,
  busy,
  onClose,
  onSave,
}: {
  open: boolean
  zones: BranchFloor['zones']
  busy: boolean
  onClose: () => void
  onSave: (input: { zoneId: number; label: string; mac: string; specs: StationSpecs }) => void
}) {
  const [zoneId, setZoneId] = useState(0)
  const [label, setLabel] = useState('')
  const [mac, setMac] = useState('')
  const [specs, setSpecs] = useState<StationSpecs>(EMPTY_SPECS)
  const input = { branchId: 0, zoneId: zoneId || zones[0]?.id || 0, label, mac, specs }
  const pcId = pcIdOf(mac)
  const bad = validateMachineInput(input)
  return (
    <Dialog
      open={open}
      title="Thêm máy vào khu"
      onClose={onClose}
      width={560}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="play" disabled={busy || !!bad} onClick={() => onSave(input)}>
            {busy ? 'Đang gửi…' : 'Thêm máy'}
          </Button>
        </>
      }
    >
      <Field label="Khu">
        <Select value={input.zoneId} onChange={(e) => setZoneId(Number(e.target.value))}>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Tên máy">
        <TextInput value={label} onChange={(e) => setLabel(e.target.value)} placeholder="STD-01" maxLength={32} />
      </Field>
      <Field label="MAC card mạng" hint="App Station hiện MAC ở màn chờ. Đổi thành pcId (bytes32) để máy tự nhận ra mình.">
        <TextInput value={mac} onChange={(e) => setMac(e.target.value)} placeholder="00:11:22:aa:bb:cc" className="font-mono" />
      </Field>
      {pcId ? <div className="-mt-2 font-mono text-[11px] break-all text-ink-dim">pcId {pcId}</div> : null}
      <div className="caption">Cấu hình máy (không bắt buộc, lưu ngoài chain)</div>
      <div className="grid grid-cols-2 gap-x-3">
        {SPEC_KEYS.map((k) => (
          <Field key={k} label={SPEC_LABEL[k]}>
            <TextInput value={specs[k]} onChange={(e) => setSpecs((s) => ({ ...s, [k]: e.target.value }))} placeholder={SPEC_PLACEHOLDER[k]} maxLength={64} />
          </Field>
        ))}
      </div>
      {(mac || label) && bad ? <Notice tone="warn">{bad}</Notice> : null}
    </Dialog>
  )
}
