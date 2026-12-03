import { ArrowRightLeft, CalendarClock, Check, Play, Power, Utensils, Wallet, Wrench } from 'lucide-react'
import type { Pc } from '../data/types'
import { formatHm, formatXu } from '../data/format'
import { pcDisplayState, remainingRatio } from '../data/pc'
import { useCountdown } from '../data/hooks'
import { Avatar, Button, Card, Chip, RankTag, RingProgress } from '../ui'
import { PC_STATE } from './pcStyle'

/** Thao tác trên máy; thiếu hàm nào thì ẩn nút đó (vai trò không có quyền). */
export type PcCardActions = {
  onOpen?: () => void
  onStop?: () => void
  onMove?: () => void
  onTopup?: () => void
  onOrder?: () => void
  onClearHelp?: () => void
  onSetState?: (state: 'idle' | 'reserved' | 'maintenance') => void
  /** Không có quyền NET 4 (bảo trì): ẩn nút bảo trì. */
  noMaintenance?: boolean
}

/** Chi tiết máy đang chọn: người chơi, vòng giờ còn lại (đếm ngược), ví, thao tác. */
export function PcDetailCard({ pc, actions = {} }: { pc: Pc; actions?: PcCardActions }) {
  const state = pcDisplayState(pc)
  const meta = PC_STATE[state]
  const s = pc.session
  const left = useCountdown(s?.remainingSec ?? 0)
  const a = actions
  return (
    <Card className="p-[18px]">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-extrabold">Máy {pc.id}</h2>
        <Chip dot={meta.dot}>{meta.label}</Chip>
      </div>
      {s ? (
        <>
          <div className="mt-3.5 flex items-center gap-3">
            <Avatar name={s.member.name} size={48} gradient="linear-gradient(135deg,#f472b6,#a78bfa)" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-base font-extrabold">{s.member.name}</span>
                <RankTag tone={s.member.rank === 'VÀNG' || s.member.rank === 'KIM CƯƠNG' ? 'gold' : 'light'}>{s.member.rank}</RankTag>
              </div>
              <div className="truncate text-xs text-ink-dim">
                {s.member.phoneMasked} · {s.game}
              </div>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <RingProgress value={remainingRatio({ ...pc, session: { ...s, remainingSec: left } })} size={112}>
              <div className="text-xl font-extrabold">{formatHm(left)}</div>
              <div className="text-[11px] text-ink-dim">còn lại</div>
            </RingProgress>
            <dl className="flex-1 text-[13px]">
              {[
                ['Bắt đầu', s.startedAt],
                ['Đã chơi', formatHm(s.elapsedSec)],
                ['Ví chính', formatXu(s.member.mainBalance)],
                ['Ví KM', <span key="km" className="text-warn">{formatXu(s.member.bonusBalance)}</span>],
              ].map(([k, v]) => (
                <div key={String(k)} className="flex justify-between gap-2 border-b border-edge-soft py-1.5 last:border-b-0">
                  <dt className="whitespace-nowrap text-ink-muted">{k}</dt>
                  <dd className="font-bold whitespace-nowrap">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          {pc.needsHelp && a.onClearHelp ? (
            <Button className="mt-3" block size="sm" variant="help" icon={<Check className="size-3.5" />} onClick={a.onClearHelp}>
              Đã hỗ trợ xong
            </Button>
          ) : null}
          <div className="mt-3.5 grid grid-cols-2 gap-2">
            {a.onTopup ? (
              <Button size="sm" variant="topup" icon={<Wallet className="size-3.5" />} onClick={a.onTopup}>
                Nạp thêm
              </Button>
            ) : null}
            {a.onMove ? (
              <Button size="sm" icon={<ArrowRightLeft className="size-3.5" />} onClick={a.onMove}>
                Chuyển máy
              </Button>
            ) : null}
            {a.onOrder ? (
              <Button size="sm" icon={<Utensils className="size-3.5" />} onClick={a.onOrder}>
                Gọi món
              </Button>
            ) : null}
            {a.onStop ? (
              <Button size="sm" variant="danger" icon={<Power className="size-3.5" />} onClick={a.onStop}>
                Tắt máy
              </Button>
            ) : null}
          </div>
        </>
      ) : (
        <div className="mt-4 text-[13px] text-ink-muted">
          {state === 'reserved' ? `Máy đã được đặt lúc ${pc.reservedAt}.` : state === 'maintenance' ? 'Máy đang bảo trì.' : 'Máy trống, sẵn sàng mở cho khách.'}
          <div className="mt-3 flex flex-col gap-2">
            {state === 'idle' && a.onOpen ? (
              <Button block variant="play" size="sm" icon={<Play className="size-3.5" />} onClick={a.onOpen}>
                Mở máy
              </Button>
            ) : null}
            {state === 'idle' && a.onSetState ? (
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" icon={<CalendarClock className="size-3.5" />} onClick={() => a.onSetState?.('reserved')}>
                  Đặt máy
                </Button>
                {a.noMaintenance ? null : (
                  <Button size="sm" icon={<Wrench className="size-3.5" />} onClick={() => a.onSetState?.('maintenance')}>
                    Bảo trì
                  </Button>
                )}
              </div>
            ) : null}
            {(state === 'reserved' || (state === 'maintenance' && !a.noMaintenance)) && a.onSetState ? (
              <Button block size="sm" onClick={() => a.onSetState?.('idle')}>
                {state === 'reserved' ? 'Huỷ đặt máy' : 'Bảo trì xong'}
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </Card>
  )
}
