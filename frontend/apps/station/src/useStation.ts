import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_CONFIG, initialState, reduce, type Action, type StationConfig, type StationState } from './sim/store'

/** Cấu hình máy từ URL (`?label=VIP-01&zone=VIP&price=15000`), còn lại lấy mặc định. */
export function configFromSearch(search: string): StationConfig {
  const q = new URLSearchParams(search)
  const price = Number(q.get('price'))
  return {
    ...DEFAULT_CONFIG,
    label: q.get('label')?.slice(0, 32) || DEFAULT_CONFIG.label,
    zone: q.get('zone')?.slice(0, 32) || DEFAULT_CONFIG.zone,
    plan: price > 0 ? { ...DEFAULT_CONFIG.plan, pricePerHour: price } : DEFAULT_CONFIG.plan,
  }
}

/** Kho máy trạm + đồng hồ: mỗi giây thật tiến `speed` giây giả lập (heartbeat trừ tiền chạy trong `tick`). */
export function useStation(config: StationConfig, start = () => Math.floor(Date.now() / 1000)) {
  const [store, setStore] = useState(() => ({ state: initialState(start(), config), error: null as string | null }))

  const dispatch = useCallback((a: Action) => {
    setStore((prev) => {
      const r = reduce(prev.state, a)
      return { state: r.state, error: a.type === 'tick' ? prev.error : (r.error ?? null) }
    })
  }, [])

  const speed = store.state.speed
  useEffect(() => {
    const id = setInterval(() => dispatch({ type: 'tick', seconds: speed }), 1000)
    return () => clearInterval(id)
  }, [dispatch, speed])

  return { state: store.state as StationState, error: store.error, dispatch }
}
