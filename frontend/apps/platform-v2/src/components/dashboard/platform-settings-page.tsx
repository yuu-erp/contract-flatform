import React from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { PlatformRightRail } from '@/components/PlatformRightRail'
import { AgentDetailPage } from '@/pages/AgentDetailPage'
import { AgentsPage } from '@/pages/AgentsPage'
import { AuditPage } from '@/pages/AuditPage'
import { BranchDetailPage } from '@/pages/BranchDetailPage'
import { SystemPage } from '@/pages/SystemPage'
import { useDashboardAccess } from './dashboard-access-gate'

type SettingsTab = { key: string; label: string; to: string; match: (path: string) => boolean }

const TABS: SettingsTab[] = [
  {
    key: 'agents',
    label: 'Agent & chi nhánh',
    to: '/agents',
    match: (path) =>
      path === '/settings' || path.startsWith('/agents') || path.startsWith('/branches'),
  },
  { key: 'audit', label: 'Nhật ký quản trị', to: '/audit', match: (path) => path.startsWith('/audit') },
  { key: 'system', label: 'Hệ thống', to: '/system', match: (path) => path.startsWith('/system') },
]

function crumbOf(path: string) {
  if (path.startsWith('/agents/')) return `Agent #${path.split('/')[2] ?? ''}`
  if (path.startsWith('/branches/')) return `Chi nhánh #${path.split('/')[2] ?? ''}`
  return null
}

/**
 * Nút Cài đặt: các trang quản trị nền tảng (agent, chi nhánh, nhật ký, hệ thống) của app cũ,
 * đặt trong khung kính của connect-wallet. Đường dẫn giữ như app cũ (/agents, /agents/:id,
 * /branches/:id, /audit, /system); /settings mở danh sách agent.
 */
export const PlatformSettingsPage: React.FC<{ onBackToOverview: (sectionId?: string) => void }> = ({
  onBackToOverview,
}) => {
  const access = useDashboardAccess()
  const location = useLocation()
  const navigate = useNavigate()
  const path = location.pathname
  const tabs = TABS.filter((tab) => tab.key !== 'system' || access?.canManageSystem)
  const active = tabs.find((tab) => tab.match(path)) ?? tabs[0]
  const crumb = crumbOf(path)

  return (
    <main className="max-w-[1180px] mx-auto px-4 sm:px-6 pb-20 pt-4 space-y-4 relative z-10 text-[#243746]">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
        <div className="flex items-center gap-1.5 font-semibold min-w-0">
          <button
            type="button"
            onClick={() => onBackToOverview('sec-tongquan')}
            className="hover:text-[#06B6D4] transition cursor-pointer"
          >
            VVP
          </button>
          <span>›</span>
          <button
            type="button"
            onClick={() => navigate(active.to)}
            className="text-[#06B6D4] font-bold hover:underline cursor-pointer shrink-0"
          >
            Cài đặt &amp; Quản trị
          </button>
          <span>›</span>
          <span className={crumb ? 'shrink-0' : 'text-[#243746] font-extrabold'}>{active.label}</span>
          {crumb && (
            <>
              <span>›</span>
              <span className="text-[#243746] font-extrabold truncate">{crumb}</span>
            </>
          )}
        </div>
        <div className="ref-glass-pill rounded-full p-1 flex items-center gap-0.5">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => navigate(tab.to)}
              className={`px-3 py-1.5 rounded-full text-[11.5px] font-bold transition cursor-pointer ${
                tab.key === active.key
                  ? 'text-white bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] shadow-2xs'
                  : 'text-[#475569] hover:text-[#06B6D4]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
        <section className="ref-glass-card bg-white/80 overflow-hidden min-w-0 platform-admin">
          <Routes>
            <Route path="agents" element={<AgentsPage />} />
            <Route path="agents/:agentId" element={<AgentDetailPage />} />
            <Route path="branches/:branchId" element={<BranchDetailPage />} />
            <Route path="audit" element={<AuditPage />} />
            <Route
              path="system"
              element={access?.canManageSystem ? <SystemPage /> : <Navigate to="/agents" replace />}
            />
            <Route path="*" element={<AgentsPage />} />
          </Routes>
        </section>
        <aside className="hidden xl:flex flex-col gap-4 platform-admin">
          <PlatformRightRail />
        </aside>
      </div>
    </main>
  )
}
