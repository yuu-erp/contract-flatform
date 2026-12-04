import { FiaiSDK } from '@metanodejs/fiai-sdk'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createContext, use, useEffect, useState, type ReactNode } from 'react'

/** Có ChainRoot = chạy thật (cổng ví + chain); không có (test, demo) = kho giả, không kiểm quyền. */
const ChainEnabled = createContext(false)
export const useChainEnabled = () => use(ChainEnabled)

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } })

/** Khởi tạo fiai-sdk (ví) rồi bật chế độ chain cho cây con. */
export function ChainRoot({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    void FiaiSDK.init({ basePath: '' })
      .catch(console.error)
      .finally(() => {
        if (alive) setReady(true)
      })
    return () => {
      alive = false
    }
  }, [])
  return (
    <QueryClientProvider client={queryClient}>
      {ready ? <ChainEnabled value>{children}</ChainEnabled> : <p className="p-6 text-sm text-ink-muted">Đang khởi tạo ví…</p>}
    </QueryClientProvider>
  )
}
