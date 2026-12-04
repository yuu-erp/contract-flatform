import {
  ContractsProvider,
  deploymentsError,
  usePlatformContracts,
} from '@meta-platform/chain'
import { useMemo } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { DeploymentsError } from './components/DeploymentsError'
import { GateButton, GateScreen } from './components/dashboard/dashboard-access-gate'
import type { FnbAnalyticsTabKey } from './components/dashboard/fnb-mock-data'
import type { GameAnalyticsTabKey } from './components/dashboard/game-mock-data'
import { OwnerDashboard } from './components/dashboard/owner-dashboard'
import type { TechnicalAnalyticsTabKey } from './components/dashboard/technical-mock-data'
import { platformChainId, platformDeployments } from './config/deployments'
import { PlatformSourceSync } from './contracts/PlatformSourceSync'
import { useGetActiveWallet, useSwitchWallet } from './hooks/useGetActiveWallet'
import { appPathname } from './lib/app-url'
import { isPreviewMock } from './preview/env'

/** Tab con lấy từ đường dẫn lúc mở trang (/games/apps, /fb/brands, /technical/devices…), như các route của connect-wallet. */
function useInitialTabs() {
  return useMemo(() => {
    const [, page, tab] = appPathname().split('/')
    return {
      game: page === 'games' ? (tab as GameAnalyticsTabKey | undefined) : undefined,
      fnb: page === 'fb' ? (tab as FnbAnalyticsTabKey | undefined) : undefined,
      technical: page === 'technical' ? (tab as TechnicalAnalyticsTabKey | undefined) : undefined,
    }
  }, [])
}

function Dashboard() {
  const tabs = useInitialTabs()
  return (
    <PlatformSourceSync>
      <OwnerDashboard
        initialGameTab={tabs.game || undefined}
        initialFnbTab={tabs.fnb || undefined}
        initialTechnicalTab={tabs.technical || undefined}
      />
    </PlatformSourceSync>
  )
}

/** Chế độ thật: cần ví đang chọn và bộ contract nền tảng rồi mới mở dashboard. */
function LiveDashboard() {
  const wallet = useGetActiveWallet()
  const switchWallet = useSwitchWallet()
  const contracts = usePlatformContracts(platformChainId, platformDeployments)

  if (wallet.isPending) return <GateScreen title="Đang tải ví…" spinning />
  if (!wallet.data) {
    return (
      <GateScreen
        title="Quản trị nền tảng VVP"
        note="Theo dõi doanh thu toàn hệ, quản lý agent và chi nhánh. Cần ví được cấp Owner hoặc Admin nền tảng."
        action={
          <GateButton onClick={switchWallet.mutate} disabled={switchWallet.isPending}>
            Chọn ví
          </GateButton>
        }
      />
    )
  }
  if (!contracts) return <GateScreen title="Đang kết nối contract…" spinning />
  return (
    <ContractsProvider value={contracts}>
      <Dashboard />
    </ContractsProvider>
  )
}

export function App() {
  const missing = !isPreviewMock() ? deploymentsError(platformDeployments) : null
  if (missing) return <DeploymentsError message={missing} />

  return (
    <HashRouter>
      <Routes>
        <Route path="*" element={isPreviewMock() ? <Dashboard /> : <LiveDashboard />} />
      </Routes>
    </HashRouter>
  )
}
