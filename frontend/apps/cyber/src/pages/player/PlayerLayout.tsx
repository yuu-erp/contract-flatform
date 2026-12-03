import { Bell, History, House, KeyRound, Languages, LogIn, MessageCircle, ShoppingCart, Ticket, Timer, UtensilsCrossed, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { formatHms, formatNumber, formatXu } from '../../data/format'
import { useBranchFloor, useCountdown, usePlayer } from '../../data/hooks'
import { useCyber, zonePrice } from '../../data/store'
import { Backdrop } from '../../layout/Backdrop'
import { DashboardLayout } from '../../layout/DashboardLayout'
import { Avatar, Brand, Button, Field, Glass, IconCluster, InfoPill, Notice, Select, TextInput, UserChip, type NavSection } from '../../ui'
import { t } from './i18n'

/** Người chơi mở app (webview) trên máy trạm. Chưa có phiên thì máy hiện màn khoá để đăng nhập. */
export function PlayerLayout() {
  const { player, session, language } = usePlayer()
  const left = useCountdown(session?.remainingSec ?? 0)
  if (!session) return <LockScreen />
  const nav: NavSection[] = [
    {
      title: t(language, 'mine'),
      items: [
        { to: '/player', label: t(language, 'home'), icon: House, end: true },
        { to: '/player/food', label: t(language, 'food'), icon: UtensilsCrossed },
        { to: '/player/topup', label: t(language, 'topup'), icon: Wallet },
        { to: '/player/vouchers', label: t(language, 'vouchers'), icon: Ticket },
        { to: '/player/history', label: t(language, 'history'), icon: History },
      ],
    },
    {
      title: t(language, 'account'),
      items: [
        { to: '/player/password', label: t(language, 'password'), icon: KeyRound },
        { to: '/player/language', label: t(language, 'language'), icon: Languages },
      ],
    },
  ]
  return (
    <DashboardLayout
      nav={nav}
      topbar={
        <>
          <UserChip name={player.name} tag={player.rank} subtitle={player.phoneMasked} gradient="linear-gradient(135deg,#475569,#1e293b)" />
          <InfoPill
            items={[
              { label: 'Ví chính:', value: formatNumber(player.mainBalance) },
              { label: 'Ví KM:', value: formatNumber(player.bonusBalance), tone: 'warn' },
            ]}
            status="play"
          />
          <InfoPill
            tone="play"
            items={[{ icon: <Timer className="size-4" />, label: session.pcId, value: <span className="text-[15px]">{formatHms(left)}</span>, tone: 'play' }]}
          />
          <div className="flex-1" />
          <IconCluster
            items={[
              { icon: ShoppingCart, label: 'Giỏ món' },
              { icon: MessageCircle, label: 'Chat với quầy' },
              { icon: Bell, label: 'Thông báo', dot: true },
            ]}
          />
        </>
      }
    >
      <Outlet />
    </DashboardLayout>
  )
}

/**
 * Màn khoá máy trạm: khách đăng nhập (mật khẩu / OTP quầy cấp), máy mở ví phiên rồi ký PlayOn
 * (NetSessions.startByCustomer). Bản demo: chọn máy đang ngồi, tài khoản yuu đã điền sẵn.
 */
function LockScreen() {
  const { state, actions } = useCyber()
  const { player } = usePlayer()
  const { pcs } = useBranchFloor(state.player.branchId)
  const idle = pcs.filter((p) => p.status === 'idle')
  const [pcId, setPcId] = useState(idle[0]?.id ?? '')
  const [mode, setMode] = useState<'password' | 'otp'>('password')
  const [secret, setSecret] = useState('')
  const [err, setErr] = useState('')
  const pc = pcs.find((p) => p.id === pcId)
  return (
    <div className="relative grid min-h-dvh place-items-center p-6">
      <Backdrop />
      <Glass className="w-full max-w-[440px] bg-[rgb(26_16_32/0.86)] p-7 backdrop-blur-2xl">
        <Brand subtitle={pc ? `Máy ${pc.id} · ${formatNumber(zonePrice(pc.zoneId))} xu/giờ` : 'Máy trạm'} />
        <Field label="Máy này (bản demo: chọn máy trống)">
          <Select aria-label="Máy trạm" value={pcId} onChange={(e) => setPcId(e.target.value)}>
            {idle.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id}
              </option>
            ))}
          </Select>
        </Field>
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-edge-soft bg-black/20 px-3 py-2">
          <Avatar name={player.name} size={36} />
          <div className="flex-1">
            <div className="font-extrabold">{player.name}</div>
            <div className="text-[11.5px] text-ink-dim">Ví {formatXu(player.mainBalance)}</div>
          </div>
          <button type="button" className="text-[12px] text-ink-dim underline" onClick={() => setMode(mode === 'password' ? 'otp' : 'password')}>
            {mode === 'password' ? 'Dùng OTP' : 'Dùng mật khẩu'}
          </button>
        </div>
        <Field label={mode === 'password' ? 'Mật khẩu' : 'Mã OTP từ quầy'}>
          <TextInput aria-label={mode === 'password' ? 'Mật khẩu' : 'Mã OTP'} type={mode === 'password' ? 'password' : 'text'} value={secret} onChange={(e) => setSecret(e.target.value)} />
        </Field>
        {err ? (
          <div className="mb-3">
            <Notice tone="danger">{err}</Notice>
          </div>
        ) : null}
        <Button
          block
          size="lg"
          variant="play"
          disabled={!pcId || !secret}
          icon={<LogIn className="size-5" />}
          onClick={() => {
            const e = actions.playerLogin(pcId)
            setErr(e ?? '')
          }}
        >
          Đăng nhập & bắt đầu chơi
        </Button>
        <p className="mt-3 text-center text-[11.5px] text-ink-dim">
          Hết tiền hoặc đăng xuất thì máy tự khoá. <Link to="/" className="underline">Đổi vai trò</Link>
        </p>
      </Glass>
    </div>
  )
}
