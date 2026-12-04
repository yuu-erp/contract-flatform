import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ChainRoot } from './chain/ChainRoot'
import { RoleGate } from './chain/RoleGate'
import { CyberStoreProvider } from './data/store'
import { ComingSoon } from './pages/ComingSoon'
import { FoodView } from './pages/player/FoodView'
import { PlayerHome } from './pages/player/PlayerHome'
import { PlayerLayout } from './pages/player/PlayerLayout'
import { PlayerHistory, PlayerLanguage, PlayerPassword } from './pages/player/PlayerPages'
import { TopUpView } from './pages/player/TopUpView'
import { VouchersView } from './pages/player/VouchersView'
import { ManagerFloor } from './pages/manager/ManagerFloor'
import { ManagerLayout } from './pages/manager/ManagerLayout'
import { ManagerNetSetup } from './pages/manager/ManagerNetSetup'
import { ManagerTeam } from './pages/manager/ManagerTeam'
import { StaffMemberDesk } from './pages/staff/StaffMemberDesk'
import {
  ManagerMaintenance,
  ManagerMembers,
  ManagerOrders,
  ManagerOverview,
  ManagerPricing,
  ManagerSessions,
  ManagerShifts,
  ManagerStaff,
  ManagerTopups,
} from './pages/manager/ManagerPages'
import { OwnerLayout } from './pages/owner/OwnerLayout'
import { OwnerAudit } from './pages/owner/OwnerAudit'
import { OwnerBranches } from './pages/owner/OwnerBranches'
import { OwnerCampaigns } from './pages/owner/OwnerCampaigns'
import { OwnerFloor } from './pages/owner/OwnerFloor'
import { OwnerManagers } from './pages/owner/OwnerManagers'
import { OwnerMembers } from './pages/owner/OwnerMembers'
import { OwnerOverview } from './pages/owner/OwnerOverview'
import { OwnerPricing } from './pages/owner/OwnerPricing'
import { OwnerRevenue } from './pages/owner/OwnerRevenue'
import { OwnerShifts } from './pages/owner/OwnerShifts'
import { OwnerStaff } from './pages/owner/OwnerStaff'
import { RolePicker } from './pages/RolePicker'
import { StaffDesk } from './pages/staff/StaffDesk'
import { StaffLayout } from './pages/staff/StaffLayout'
import { StaffMembers, StaffOrders, StaffRequests, StaffShift, StaffTopup } from './pages/staff/StaffPages'

/** Toàn bộ tuyến. Owner / Manager / Staff qua cổng ví (`RoleGate`) khi có `ChainRoot`. Kho demo nằm trong đây để mỗi lần render (mỗi test) có kho mới; đổi vai trò giữ nguyên kho. */
export function AppRoutes() {
  return (
    <CyberStoreProvider>
      <Routes>
        <Route index element={<RolePicker />} />
        <Route
          path="owner"
          element={
            <RoleGate need="owner">
              <OwnerLayout />
            </RoleGate>
          }
        >
          <Route index element={<OwnerOverview />} />
          <Route path="branches" element={<OwnerBranches />} />
          <Route path="floor" element={<OwnerFloor />} />
          <Route path="members" element={<OwnerMembers />} />
          <Route path="revenue" element={<OwnerRevenue />} />
          <Route path="pricing" element={<OwnerPricing />} />
          <Route path="vouchers" element={<OwnerCampaigns />} />
          <Route path="staff" element={<OwnerStaff />} />
          <Route path="managers" element={<OwnerManagers />} />
          <Route path="shifts" element={<OwnerShifts />} />
          <Route path="audit" element={<OwnerAudit />} />
          <Route path="*" element={<ComingSoon title="Màn Owner" />} />
        </Route>
        <Route
          path="manager"
          element={
            <RoleGate need="manager">
              <ManagerLayout />
            </RoleGate>
          }
        >
          <Route index element={<ManagerFloor />} />
          <Route path="overview" element={<ManagerOverview />} />
          <Route path="sessions" element={<ManagerSessions />} />
          <Route path="members" element={<ManagerMembers />} />
          <Route path="shifts" element={<ManagerShifts />} />
          <Route path="staff" element={<ManagerStaff />} />
          <Route path="topups" element={<ManagerTopups />} />
          <Route path="orders" element={<ManagerOrders />} />
          <Route path="pricing" element={<ManagerPricing />} />
          <Route path="maintenance" element={<ManagerMaintenance />} />
          <Route path="net" element={<ManagerNetSetup />} />
          <Route path="team" element={<ManagerTeam />} />
          <Route path="*" element={<ComingSoon title="Màn Manager" />} />
        </Route>
        <Route
          path="staff"
          element={
            <RoleGate need="staff">
              <StaffLayout />
            </RoleGate>
          }
        >
          <Route index element={<StaffDesk />} />
          <Route path="requests" element={<StaffRequests />} />
          <Route path="topup" element={<StaffTopup />} />
          <Route path="orders" element={<StaffOrders />} />
          <Route path="members" element={<StaffMembers />} />
          <Route path="shift" element={<StaffShift />} />
          <Route path="member-desk" element={<StaffMemberDesk />} />
          <Route path="*" element={<ComingSoon title="Màn Staff" />} />
        </Route>
        <Route path="player" element={<PlayerLayout />}>
          <Route index element={<PlayerHome />} />
          <Route path="food" element={<FoodView />} />
          <Route path="topup" element={<TopUpView />} />
          <Route path="vouchers" element={<VouchersView />} />
          <Route path="history" element={<PlayerHistory />} />
          <Route path="password" element={<PlayerPassword />} />
          <Route path="language" element={<PlayerLanguage />} />
          <Route path="*" element={<ComingSoon title="Màn người chơi" />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </CyberStoreProvider>
  )
}

export function App() {
  return (
    <ChainRoot>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </ChainRoot>
  )
}
