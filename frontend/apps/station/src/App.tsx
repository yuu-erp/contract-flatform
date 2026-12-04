import { useState } from 'react'
import { LockScreen } from './screens/LockScreen'
import { SessionScreen } from './screens/SessionScreen'
import { loadMachine, type MachineIdentity } from './sim/machine'
import type { StationConfig } from './sim/store'
import { configFromSearch, useStation } from './useStation'

/**
 * App máy trạm (giả lập): màn chờ + đăng nhập → phiên chơi (đếm giờ, trừ tiền theo phút, nạp tiền, gọi món)
 * → hết tiền / đăng xuất thì về màn chờ. Mở với `?mac=00:11:22:aa:bb:cc&label=VIP-01&zone=VIP&price=15000`.
 */
export function App({ machine, config }: { machine?: MachineIdentity; config?: StationConfig } = {}) {
  const [id] = useState(() => machine ?? loadMachine(window.location.search))
  const [cfg] = useState(() => config ?? configFromSearch(window.location.search))
  const { state, error, dispatch } = useStation(cfg)
  return state.session ? (
    <SessionScreen state={state} error={error} dispatch={dispatch} />
  ) : (
    <LockScreen state={state} machine={id} error={error} dispatch={dispatch} />
  )
}
