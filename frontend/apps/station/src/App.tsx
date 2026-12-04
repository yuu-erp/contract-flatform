import { useEffect, useState } from 'react'
import type { StationAuth } from './chain/auth'
import { LockScreen, type LoginMethod } from './screens/LockScreen'
import { SessionScreen } from './screens/SessionScreen'
import { loadMachine, type MachineIdentity } from './sim/machine'
import type { StationConfig } from './sim/store'
import { configFromSearch, useStation } from './useStation'

/**
 * App máy trạm: màn chờ + đăng nhập hội viên (mật khẩu hoặc OTP quầy cấp) → phiên chơi (đếm giờ, trừ tiền theo phút,
 * nạp tiền, gọi món) → hết tiền / đăng xuất thì về màn chờ. Mở với `?mac=00:11:22:aa:bb:cc&label=VIP-01&zone=VIP&price=15000`.
 * Có VITE_BRANCH_DOMAIN thì kiểm tài khoản trên chain (chỉ đọc), không thì tài khoản thử.
 */
export function App({
  machine,
  config,
  auth: given,
}: { machine?: MachineIdentity; config?: StationConfig; auth?: Promise<StationAuth> } = {}) {
  const [id] = useState(() => machine ?? loadMachine(window.location.search))
  const [cfg] = useState(() => config ?? configFromSearch(window.location.search))
  const { state, error, dispatch } = useStation(cfg)
  const [auth, setAuth] = useState<StationAuth | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const load = given ?? import('./chain/load').then((m) => m.loadStationAuth())
    load.then(
      (a) => alive && setAuth(a),
      (e: unknown) => alive && setAuthError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      alive = false
    }
  }, [given])

  const login = async (method: LoginMethod, username: string, secret: string) => {
    if (!auth) return
    setBusy(true)
    setLoginError(null)
    try {
      const r = method === 'password' ? await auth.withPassword(username, secret) : await auth.withOtp(username, secret)
      dispatch({ type: 'loginAs', username: r.member.username, name: r.member.displayName, balance: r.balance })
    } catch (e) {
      setLoginError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return state.session ? (
    <SessionScreen state={state} error={error} dispatch={dispatch} />
  ) : (
    <LockScreen state={state} machine={id} error={authError ?? loginError ?? error} auth={auth} busy={busy} onLogin={(m, u, s) => void login(m, u, s)} />
  )
}
