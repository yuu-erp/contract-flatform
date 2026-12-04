import { STORE_RECORDS } from './growth-mock-data'

export type TechnicalAnalyticsTabKey = 'overview' | 'tickets' | 'performance' | 'devices'

export type TechnicalRoleKey = 'vvp_owner' | 'multi_store_owner' | 'single_store_owner'

export interface TechnicalRoleOption {
  id: TechnicalRoleKey
  label: string
  shortLabel: string
  description: string
  allowedStoreIds: 'all' | string[]
  canViewStaffPerformanceDetail: boolean
  canTriggerWorkflowLink: boolean
}

export const TECHNICAL_ROLES: TechnicalRoleOption[] = [
  {
    id: 'vvp_owner',
    label: 'Role A — VVP Owner (Toàn hệ thống)',
    shortLabel: 'VVP Owner (286 tiệm)',
    description: 'Toàn quyền xem dữ liệu kỹ thuật, thiết bị và hiệu suất xử lý trên 286 tiệm toàn quốc.',
    allowedStoreIds: 'all',
    canViewStaffPerformanceDetail: true,
    canTriggerWorkflowLink: true,
  },
  {
    id: 'multi_store_owner',
    label: 'Role B — Chủ chuỗi phòng máy (12 tiệm)',
    shortLabel: 'Chủ chuỗi (12 tiệm)',
    description: 'Chỉ xem dữ liệu tổng hợp và chi tiết của các tiệm thuộc quyền sở hữu.',
    allowedStoreIds: STORE_RECORDS.slice(0, 6).map((s) => s.id),
    canViewStaffPerformanceDetail: false,
    canTriggerWorkflowLink: true,
  },
  {
    id: 'single_store_owner',
    label: 'Role C — Chủ một tiệm (Cyber Hub Quận 1)',
    shortLabel: 'Chủ 1 tiệm (VVP-001)',
    description: 'Giới hạn dữ liệu thiết bị, ticket và hiệu suất trong tiệm sở hữu duy nhất.',
    allowedStoreIds: [STORE_RECORDS[0].id],
    canViewStaffPerformanceDetail: false,
    canTriggerWorkflowLink: false,
  },
]

export type TicketStatus =
  | 'waiting' // Chờ tiếp nhận
  | 'accepted' // Đã tiếp nhận
  | 'in_progress' // Đang xử lý
  | 'resolved' // Đã giải quyết
  | 'closed' // Đã đóng
  | 'reopened' // Mở lại

export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent'

export type IssueCategoryKey =
  | 'software'
  | 'network'
  | 'hardware'
  | 'login'
  | 'game_app'
  | 'payment'
  | 'other'

export interface IssueCategoryMeta {
  key: IssueCategoryKey
  label: string
  sourceSystem: 'Bootroom' | 'Hiển thị Desktop' | 'VVP Staff'
  baseCount30d: number
  avgResolutionMinutes: number
  medianResolutionMinutes: number
  completedTicketsCount: number
  description: string
}

export const ISSUE_CATEGORIES: IssueCategoryMeta[] = [
  {
    key: 'game_app',
    label: 'Lỗi game/app',
    sourceSystem: 'Hiển thị Desktop',
    baseCount30d: 142,
    avgResolutionMinutes: 38,
    medianResolutionMinutes: 29,
    completedTicketsCount: 134,
    description: 'Lỗi không khởi chạy được game trên menu Hiển thị Desktop, thiếu bản cập nhật hoặc văng ứng dụng.',
  },
  {
    key: 'software',
    label: 'Lỗi phần mềm',
    sourceSystem: 'Bootroom',
    baseCount30d: 118,
    avgResolutionMinutes: 46,
    medianResolutionMinutes: 35,
    completedTicketsCount: 110,
    description: 'Lỗi image hệ điều hành Bootroom, xung đột driver âm thanh/hiển thị hoặc treo dịch vụ máy trạm.',
  },
  {
    key: 'network',
    label: 'Lỗi kết nối mạng',
    sourceSystem: 'Bootroom',
    baseCount30d: 96,
    avgResolutionMinutes: 54,
    medianResolutionMinutes: 42,
    completedTicketsCount: 89,
    description: 'Mất kết nối LAN tới máy chủ Bootroom, ping cao bất thường hoặc rớt gói tin nội bộ.',
  },
  {
    key: 'hardware',
    label: 'Lỗi phần cứng',
    sourceSystem: 'VVP Staff',
    baseCount30d: 84,
    avgResolutionMinutes: 112,
    medianResolutionMinutes: 88,
    completedTicketsCount: 74,
    description: 'Sự cố màn hình, bàn phím/chuột/tai nghe, lỗi RAM hoặc nhiệt độ GPU vượt ngưỡng.',
  },
  {
    key: 'login',
    label: 'Lỗi đăng nhập',
    sourceSystem: 'Hiển thị Desktop',
    baseCount30d: 62,
    avgResolutionMinutes: 24,
    medianResolutionMinutes: 18,
    completedTicketsCount: 60,
    description: 'Hội viên không đăng nhập được màn hình khóa máy trạm hoặc chậm đồng bộ phiên.',
  },
  {
    key: 'payment',
    label: 'Lỗi thanh toán',
    sourceSystem: 'VVP Staff',
    baseCount30d: 44,
    avgResolutionMinutes: 31,
    medianResolutionMinutes: 22,
    completedTicketsCount: 42,
    description: 'Chậm ghi nhận giao dịch nạp ví QR hoặc đơn hàng F&B tại máy trạm.',
  },
  {
    key: 'other',
    label: 'Lỗi khác',
    sourceSystem: 'VVP Staff',
    baseCount30d: 22,
    avgResolutionMinutes: 41,
    medianResolutionMinutes: 33,
    completedTicketsCount: 20,
    description: 'Các yêu cầu cấu hình ngoại vi, hỗ trợ sự kiện phòng máy hoặc kiểm tra định kỳ.',
  },
]

export interface TicketLifecycleStage {
  stageKey:
    | 'customer_report'
    | 'staff_created'
    | 'accepted'
    | 'in_progress'
    | 'resolved'
    | 'closed'
  stageLabel: string
  recorded: boolean
  timestamp: string | null
  actor: string
  actorRole: string
  statusText: string
  note?: string
}

export interface TicketHistoryEvent {
  id: string
  timestamp: string
  previousStatus: string | null
  newStatus: string
  actor: string
  actorRole: string
  eventType: 'created' | 'status_change' | 'assigned' | 'comment' | 'reopened' | 'resolved' | 'closed'
  note: string
}

export interface TicketEvidenceItem {
  id: string
  type: 'device_log' | 'screenshot' | 'staff_comment' | 'tech_note'
  title: string
  source: 'Bootroom' | 'Hiển thị Desktop' | 'VVP Staff'
  timestamp: string
  content: string
}

export interface TechnicalTicketRecord {
  ticketId: string
  storeId: string
  storeName: string
  storeCode: string
  region: string
  deviceId: string
  deviceCode: string
  deviceName: string
  categoryKey: IssueCategoryKey
  categoryLabel: string
  summary: string
  description: string
  reporterName: string
  reporterRole: string
  assigneeId: string
  assigneeName: string
  priority: TicketPriority
  status: TicketStatus
  createdAt: string
  updatedAt: string
  firstAcceptedAt: string | null
  firstResolvedAt: string | null
  closedAt: string | null
  responseMinutes: number | null
  resolutionMinutes: number | null
  closureMinutes: number | null
  openAgeMinutes: number | null
  slaTargetMinutes: number
  isOverdueSla: boolean
  isReopened: boolean
  reopenCount: number
  sourceSystems: Array<'Bootroom' | 'Hiển thị Desktop' | 'VVP Staff'>
  timeline: TicketLifecycleStage[]
  history: TicketHistoryEvent[]
  evidence: TicketEvidenceItem[]
}

export interface TechnicalDeviceRecord {
  deviceId: string
  deviceCode: string
  deviceName: string
  storeId: string
  storeName: string
  storeCode: string
  region: string
  zoneName: string
  hardwareSpec: string
  bootroomImageVersion: string
  desktopLauncherVersion: string
  connectivityStatus: 'online' | 'offline' | 'unknown'
  usageStatus: 'in_use' | 'idle' | 'offline'
  activeSessionUser: string | null
  activeSessionStartedAt: string | null
  activeGameTitle: string | null
  openTicketsCount: number
  ticketsInPeriodCount: number
  hasConfirmedFault: boolean
  confirmedFaultNote: string | null
  latestIssueLabel: string | null
  latestIssueTime: string | null
  lastSeenAt: string
  relatedTicketIds: string[]
  telemetryLogs: Array<{
    timestamp: string
    source: 'Bootroom' | 'Hiển thị Desktop'
    level: 'INFO' | 'WARN' | 'ERROR'
    message: string
  }>
}

export interface StoreTechnicalPerformanceRecord {
  storeId: string
  storeName: string
  storeCode: string
  region: string
  totalMachines: number
  onlineMachines: number
  offlineMachines: number
  inUseMachines: number
  machinesWithOpenTickets: number
  confirmedFaultMachines: number
  ticketsCreatedInPeriod: number
  ticketsClosedInPeriod: number
  openTicketsNow: number
  overdueTicketsNow: number
  avgResponseMinutes: number
  avgResolutionMinutes: number
  slaOnTimeRatePct: number
}

export interface TechnicianPerformanceRecord {
  techId: string
  techName: string
  teamZone: string
  assignedTickets: number
  resolvedTickets: number
  inProgressTickets: number
  reopenedTickets: number
  avgResponseMinutes: number
  avgResolutionMinutes: number
  slaOnTimeRatePct: number
}

export interface TechnicalTrendPoint {
  label: string
  dateFull: string
  ticketsCreated: number
  ticketsClosed: number
  openBacklogEnd: number
  onlineDevicesPct: number
  offlineDevicesPct: number
  onlineDevicesCount: number
  offlineDevicesCount: number
}

export const TECHNICAL_DAILY_SERIES: TechnicalTrendPoint[] = [
  {
    label: '01/10',
    dateFull: '01/10/2026',
    ticketsCreated: 42,
    ticketsClosed: 39,
    openBacklogEnd: 31,
    onlineDevicesPct: 62.1,
    offlineDevicesPct: 37.9,
    onlineDevicesCount: 6288,
    offlineDevicesCount: 3837,
  },
  {
    label: '04/10',
    dateFull: '04/10/2026',
    ticketsCreated: 48,
    ticketsClosed: 45,
    openBacklogEnd: 34,
    onlineDevicesPct: 63.4,
    offlineDevicesPct: 36.6,
    onlineDevicesCount: 6419,
    offlineDevicesCount: 3706,
  },
  {
    label: '07/10',
    dateFull: '07/10/2026',
    ticketsCreated: 39,
    ticketsClosed: 41,
    openBacklogEnd: 29,
    onlineDevicesPct: 61.8,
    offlineDevicesPct: 38.2,
    onlineDevicesCount: 6257,
    offlineDevicesCount: 3868,
  },
  {
    label: '10/10',
    dateFull: '10/10/2026',
    ticketsCreated: 54,
    ticketsClosed: 49,
    openBacklogEnd: 36,
    onlineDevicesPct: 64.2,
    offlineDevicesPct: 35.8,
    onlineDevicesCount: 6500,
    offlineDevicesCount: 3625,
  },
  {
    label: '13/10',
    dateFull: '13/10/2026',
    ticketsCreated: 46,
    ticketsClosed: 48,
    openBacklogEnd: 32,
    onlineDevicesPct: 62.7,
    offlineDevicesPct: 37.3,
    onlineDevicesCount: 6348,
    offlineDevicesCount: 3777,
  },
  {
    label: '16/10',
    dateFull: '16/10/2026',
    ticketsCreated: 51,
    ticketsClosed: 47,
    openBacklogEnd: 35,
    onlineDevicesPct: 63.1,
    offlineDevicesPct: 36.9,
    onlineDevicesCount: 6389,
    offlineDevicesCount: 3736,
  },
  {
    label: '19/10',
    dateFull: '19/10/2026',
    ticketsCreated: 44,
    ticketsClosed: 46,
    openBacklogEnd: 30,
    onlineDevicesPct: 62.0,
    offlineDevicesPct: 38.0,
    onlineDevicesCount: 6278,
    offlineDevicesCount: 3847,
  },
  {
    label: '22/10',
    dateFull: '22/10/2026',
    ticketsCreated: 58,
    ticketsClosed: 53,
    openBacklogEnd: 37,
    onlineDevicesPct: 63.8,
    offlineDevicesPct: 36.2,
    onlineDevicesCount: 6460,
    offlineDevicesCount: 3665,
  },
  {
    label: '25/10',
    dateFull: '25/10/2026',
    ticketsCreated: 49,
    ticketsClosed: 52,
    openBacklogEnd: 28,
    onlineDevicesPct: 64.5,
    offlineDevicesPct: 35.5,
    onlineDevicesCount: 6531,
    offlineDevicesCount: 3594,
  },
  {
    label: '28/10',
    dateFull: '28/10/2026',
    ticketsCreated: 45,
    ticketsClosed: 44,
    openBacklogEnd: 29,
    onlineDevicesPct: 62.9,
    offlineDevicesPct: 37.1,
    onlineDevicesCount: 6368,
    offlineDevicesCount: 3757,
  },
  {
    label: '31/10',
    dateFull: '31/10/2026',
    ticketsCreated: 52,
    ticketsClosed: 50,
    openBacklogEnd: 27,
    onlineDevicesPct: 62.4,
    offlineDevicesPct: 37.6,
    onlineDevicesCount: 6320,
    offlineDevicesCount: 3805,
  },
]

export const TECHNICIAN_RECORDS: TechnicianPerformanceRecord[] = [
  {
    techId: 'TECH-01',
    techName: 'Lê Hoàng Nam',
    teamZone: 'Khu vực miền Nam (TP.HCM & Thủ Đức)',
    assignedTickets: 142,
    resolvedTickets: 136,
    inProgressTickets: 6,
    reopenedTickets: 3,
    avgResponseMinutes: 8,
    avgResolutionMinutes: 39,
    slaOnTimeRatePct: 95.8,
  },
  {
    techId: 'TECH-02',
    techName: 'Trần Minh Quân',
    teamZone: 'Khu vực miền Bắc (Hà Nội & Hải Phòng)',
    assignedTickets: 128,
    resolvedTickets: 121,
    inProgressTickets: 7,
    reopenedTickets: 4,
    avgResponseMinutes: 10,
    avgResolutionMinutes: 44,
    slaOnTimeRatePct: 93.8,
  },
  {
    techId: 'TECH-03',
    techName: 'Phạm Quốc Bảo',
    teamZone: 'Chuyên trách Bootroom & Mạng hệ thống',
    assignedTickets: 114,
    resolvedTickets: 109,
    inProgressTickets: 5,
    reopenedTickets: 2,
    avgResponseMinutes: 7,
    avgResolutionMinutes: 36,
    slaOnTimeRatePct: 96.5,
  },
  {
    techId: 'TECH-04',
    techName: 'Nguyễn Tuấn Kiệt',
    teamZone: 'Chuyên trách Hiển thị Desktop & Game/App',
    assignedTickets: 98,
    resolvedTickets: 94,
    inProgressTickets: 4,
    reopenedTickets: 3,
    avgResponseMinutes: 9,
    avgResolutionMinutes: 41,
    slaOnTimeRatePct: 94.9,
  },
  {
    techId: 'TECH-05',
    techName: 'Đặng Gia Huy',
    teamZone: 'Khu vực miền Trung & Tây Nam Bộ',
    assignedTickets: 86,
    resolvedTickets: 81,
    inProgressTickets: 5,
    reopenedTickets: 2,
    avgResponseMinutes: 11,
    avgResolutionMinutes: 49,
    slaOnTimeRatePct: 91.9,
  },
]

export const STORE_TECHNICAL_RECORDS: StoreTechnicalPerformanceRecord[] = STORE_RECORDS.map(
  (store, idx) => {
    const onlineMachines = (store as unknown as { onlineMachines: number }).onlineMachines
    const offlineMachines = Math.max(0, store.totalMachines - onlineMachines)
    const inUseMachines = Math.round(onlineMachines * 0.91)
    const openTicketsNow = idx === 0 ? 5 : idx === 1 ? 4 : idx === 2 ? 4 : Math.max(1, (idx % 3) + 1)
    const overdueTicketsNow = idx === 0 ? 1 : idx === 2 ? 2 : idx === 5 ? 1 : 0
    const machinesWithOpenTickets = Math.max(1, openTicketsNow - (idx % 2))
    const confirmedFaultMachines = Math.max(1, Math.min(machinesWithOpenTickets, (idx % 3) + 1))
    const ticketsCreatedInPeriod = 28 - idx * 2 + (idx % 3) * 5
    const ticketsClosedInPeriod = Math.max(1, ticketsCreatedInPeriod - openTicketsNow)
    const avgResponseMinutes = 7 + (idx % 6) * 2
    const avgResolutionMinutes = 34 + (idx % 7) * 6
    const slaOnTimeRatePct = Number((97.2 - (overdueTicketsNow * 3.4 + (idx % 4) * 0.8)).toFixed(1))

    return {
      storeId: store.id,
      storeName: store.name,
      storeCode: `VVP-${String(store.rank).padStart(3, '0')}`,
      region: store.region,
      totalMachines: store.totalMachines,
      onlineMachines,
      offlineMachines,
      inUseMachines,
      machinesWithOpenTickets,
      confirmedFaultMachines,
      ticketsCreatedInPeriod,
      ticketsClosedInPeriod,
      openTicketsNow,
      overdueTicketsNow,
      avgResponseMinutes,
      avgResolutionMinutes,
      slaOnTimeRatePct,
    }
  },
)

export const TECHNICAL_TICKETS: TechnicalTicketRecord[] = [
  {
    ticketId: 'TK-2026-1084',
    storeId: STORE_RECORDS[0].id,
    storeName: STORE_RECORDS[0].name,
    storeCode: 'VVP-001',
    region: STORE_RECORDS[0].region,
    deviceId: 'DEV-001-PC014',
    deviceCode: 'MAY-014',
    deviceName: 'PC VIP-014 (Zone FPS)',
    categoryKey: 'game_app',
    categoryLabel: 'Lỗi game/app',
    summary: 'Không khởi chạy được Valorant sau bản cập nhật Riot Vanguard',
    description:
      'Khách tại máy MAY-014 mở Valorant từ menu Hiển thị Desktop báo lỗi mã VAN 9003. Đã thử khởi động lại máy trạm nhưng image Bootroom hiện tại chưa nạp cấu hình Secure Boot mới.',
    reporterName: 'Võ Thanh Tâm',
    reporterRole: 'VVP Staff (Quản lý ca)',
    assigneeId: 'TECH-04',
    assigneeName: 'Nguyễn Tuấn Kiệt',
    priority: 'high',
    status: 'in_progress',
    createdAt: '31/10/2026 09:14',
    updatedAt: '31/10/2026 09:42',
    firstAcceptedAt: '31/10/2026 09:21',
    firstResolvedAt: null,
    closedAt: null,
    responseMinutes: 7,
    resolutionMinutes: null,
    closureMinutes: null,
    openAgeMinutes: 46,
    slaTargetMinutes: 60,
    isOverdueSla: false,
    isReopened: false,
    reopenCount: 0,
    sourceSystems: ['VVP Staff', 'Hiển thị Desktop', 'Bootroom'],
    timeline: [
      {
        stageKey: 'customer_report',
        stageLabel: 'Khách báo lỗi tại máy',
        recorded: true,
        timestamp: '31/10/2026 09:11',
        actor: 'Hội viên tại máy MAY-014',
        actorRole: 'Khách hàng',
        statusText: 'Đã ghi nhận thông báo tại quầy',
        note: 'Báo qua nút Gọi nhân viên trên Hiển thị Desktop.',
      },
      {
        stageKey: 'staff_created',
        stageLabel: 'Staff tạo yêu cầu',
        recorded: true,
        timestamp: '31/10/2026 09:14',
        actor: 'Võ Thanh Tâm',
        actorRole: 'VVP Staff',
        statusText: 'Khởi tạo ticket #TK-2026-1084',
        note: 'Đính kèm mã lỗi sự kiện từ Hiển thị Desktop.',
      },
      {
        stageKey: 'accepted',
        stageLabel: 'Tiếp nhận kỹ thuật',
        recorded: true,
        timestamp: '31/10/2026 09:21',
        actor: 'Nguyễn Tuấn Kiệt',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Đã tiếp nhận (Phản hồi sau 7 phút)',
        note: 'Xác nhận lỗi cấu hình image Bootroom v4.8.2.',
      },
      {
        stageKey: 'in_progress',
        stageLabel: 'Đang xử lý',
        recorded: true,
        timestamp: '31/10/2026 09:28',
        actor: 'Nguyễn Tuấn Kiệt',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Đang đồng bộ bản vá image Bootroom',
        note: 'Đang mount nhánh image v4.8.3-hotfix cho cụm VIP Zone.',
      },
      {
        stageKey: 'resolved',
        stageLabel: 'Đã giải quyết',
        recorded: false,
        timestamp: null,
        actor: 'Chưa ghi nhận',
        actorRole: '—',
        statusText: 'Đang chờ hoàn tất xử lý',
      },
      {
        stageKey: 'closed',
        stageLabel: 'Đóng yêu cầu',
        recorded: false,
        timestamp: null,
        actor: 'Chưa ghi nhận',
        actorRole: '—',
        statusText: 'Chưa đóng',
      },
    ],
    history: [
      {
        id: 'H-1084-1',
        timestamp: '31/10/2026 09:14',
        previousStatus: null,
        newStatus: 'Chờ tiếp nhận',
        actor: 'Võ Thanh Tâm',
        actorRole: 'VVP Staff',
        eventType: 'created',
        note: 'Tạo yêu cầu hỗ trợ từ ứng dụng VVP Staff.',
      },
      {
        id: 'H-1084-2',
        timestamp: '31/10/2026 09:21',
        previousStatus: 'Chờ tiếp nhận',
        newStatus: 'Đã tiếp nhận',
        actor: 'Nguyễn Tuấn Kiệt',
        actorRole: 'Kỹ thuật viên VVP',
        eventType: 'assigned',
        note: 'Tiếp nhận yêu cầu và kiểm tra nhật ký khởi chạy từ Hiển thị Desktop.',
      },
      {
        id: 'H-1084-3',
        timestamp: '31/10/2026 09:28',
        previousStatus: 'Đã tiếp nhận',
        newStatus: 'Đang xử lý',
        actor: 'Nguyễn Tuấn Kiệt',
        actorRole: 'Kỹ thuật viên VVP',
        eventType: 'status_change',
        note: 'Cập nhật phân vùng khởi động UEFI trên Bootroom Server của tiệm.',
      },
    ],
    evidence: [
      {
        id: 'EV-1084-1',
        type: 'device_log',
        title: 'Nhật ký sự kiện Hiển thị Desktop (Launcher Telemetry)',
        source: 'Hiển thị Desktop',
        timestamp: '31/10/2026 09:12:08',
        content:
          '[LAUNCHER_ERR] Process Valorant.exe exited with code VAN_9003 (SecureBoot_State=Disabled on Image BR-WIN11-24H2-v4.8.2)',
      },
      {
        id: 'EV-1084-2',
        type: 'staff_comment',
        title: 'Ghi chú từ VVP Staff tại tiệm',
        source: 'VVP Staff',
        timestamp: '31/10/2026 09:14:22',
        content: 'Đã chuyển khách sang máy MAY-015 tạm thời để không gián đoạn phiên chơi.',
      },
    ],
  },
  {
    ticketId: 'TK-2026-1083',
    storeId: STORE_RECORDS[2].id,
    storeName: STORE_RECORDS[2].name,
    storeCode: 'VVP-003',
    region: STORE_RECORDS[2].region,
    deviceId: 'DEV-003-PC008',
    deviceCode: 'MAY-008',
    deviceName: 'PC Arena-008 (Zone Thi Đấu)',
    categoryKey: 'network',
    categoryLabel: 'Lỗi kết nối mạng',
    summary: 'Mất đồng bộ ổ đĩa mạng iSCSI Bootroom lúc cao điểm tối',
    description:
      'Máy MAY-008 bị đơ màn hình 4–5 giây khi tải map CS2 do độ trễ đọc ổ game từ Bootroom Server vượt 120ms.',
    reporterName: 'Hoàng Văn Phúc',
    reporterRole: 'VVP Staff (Kỹ thuật tiệm)',
    assigneeId: 'TECH-03',
    assigneeName: 'Phạm Quốc Bảo',
    priority: 'urgent',
    status: 'waiting',
    createdAt: '31/10/2026 08:10',
    updatedAt: '31/10/2026 08:10',
    firstAcceptedAt: null,
    firstResolvedAt: null,
    closedAt: null,
    responseMinutes: null,
    resolutionMinutes: null,
    closureMinutes: null,
    openAgeMinutes: 110,
    slaTargetMinutes: 45,
    isOverdueSla: true,
    isReopened: false,
    reopenCount: 0,
    sourceSystems: ['Bootroom', 'VVP Staff'],
    timeline: [
      {
        stageKey: 'customer_report',
        stageLabel: 'Khách báo lỗi tại máy',
        recorded: false,
        timestamp: null,
        actor: 'Không có bản ghi trực tiếp',
        actorRole: '—',
        statusText: 'Phát hiện qua cảnh báo giám sát',
        note: 'Bước khách báo lỗi chỉ mang tính tham khảo khi không có timestamp trực tiếp.',
      },
      {
        stageKey: 'staff_created',
        stageLabel: 'Staff tạo yêu cầu',
        recorded: true,
        timestamp: '31/10/2026 08:10',
        actor: 'Hoàng Văn Phúc',
        actorRole: 'VVP Staff',
        statusText: 'Đã gửi yêu cầu khẩn cấp',
        note: 'Kèm thông số IOPS từ Bootroom Agent.',
      },
      {
        stageKey: 'accepted',
        stageLabel: 'Tiếp nhận kỹ thuật',
        recorded: false,
        timestamp: null,
        actor: 'Đang điều phối',
        actorRole: '—',
        statusText: 'Đang chờ tiếp nhận (Quá hạn SLA phản hồi)',
      },
      {
        stageKey: 'in_progress',
        stageLabel: 'Đang xử lý',
        recorded: false,
        timestamp: null,
        actor: '—',
        actorRole: '—',
        statusText: 'Chưa bắt đầu',
      },
      {
        stageKey: 'resolved',
        stageLabel: 'Đã giải quyết',
        recorded: false,
        timestamp: null,
        actor: '—',
        actorRole: '—',
        statusText: 'Chưa giải quyết',
      },
      {
        stageKey: 'closed',
        stageLabel: 'Đóng yêu cầu',
        recorded: false,
        timestamp: null,
        actor: '—',
        actorRole: '—',
        statusText: 'Chưa đóng',
      },
    ],
    history: [
      {
        id: 'H-1083-1',
        timestamp: '31/10/2026 08:10',
        previousStatus: null,
        newStatus: 'Chờ tiếp nhận',
        actor: 'Hoàng Văn Phúc',
        actorRole: 'VVP Staff',
        eventType: 'created',
        note: 'Tạo ticket từ cảnh báo độ trễ đọc đĩa Bootroom trên máy MAY-008.',
      },
    ],
    evidence: [
      {
        id: 'EV-1083-1',
        type: 'device_log',
        title: 'Bootroom Client I/O Telemetry',
        source: 'Bootroom',
        timestamp: '31/10/2026 08:08:50',
        content: '[BOOTROOM_WARN] iSCSI Read Latency Spike: 142ms on NIC_TEAM_02 (Packet Retransmit: 2.8%)',
      },
    ],
  },
  {
    ticketId: 'TK-2026-1081',
    storeId: STORE_RECORDS[1].id,
    storeName: STORE_RECORDS[1].name,
    storeCode: 'VVP-002',
    region: STORE_RECORDS[1].region,
    deviceId: 'DEV-002-PC022',
    deviceCode: 'MAY-022',
    deviceName: 'PC Pro-022 (Zone MOBA)',
    categoryKey: 'software',
    categoryLabel: 'Lỗi phần mềm',
    summary: 'Xung đột driver âm thanh Realtek sau khi mở lại ticket',
    description:
      'Máy MAY-022 mất tiếng tai nghe cổng USB sau khoảng 40 phút chơi. Đã xử lý lần 1 nhưng tái diễn nên Staff mở lại yêu cầu.',
    reporterName: 'Nguyễn Thị Lan',
    reporterRole: 'VVP Staff (Thu ngân)',
    assigneeId: 'TECH-01',
    assigneeName: 'Lê Hoàng Nam',
    priority: 'medium',
    status: 'reopened',
    createdAt: '30/10/2026 19:20',
    updatedAt: '31/10/2026 08:45',
    firstAcceptedAt: '30/10/2026 19:29',
    firstResolvedAt: '30/10/2026 20:05',
    closedAt: null,
    responseMinutes: 9,
    resolutionMinutes: 45,
    closureMinutes: null,
    openAgeMinutes: 165,
    slaTargetMinutes: 120,
    isOverdueSla: true,
    isReopened: true,
    reopenCount: 1,
    sourceSystems: ['VVP Staff', 'Bootroom'],
    timeline: [
      {
        stageKey: 'customer_report',
        stageLabel: 'Khách báo lỗi tại máy',
        recorded: true,
        timestamp: '30/10/2026 19:16',
        actor: 'Khách tại máy MAY-022',
        actorRole: 'Khách hàng',
        statusText: 'Báo mất âm thanh tai nghe',
      },
      {
        stageKey: 'staff_created',
        stageLabel: 'Staff tạo yêu cầu',
        recorded: true,
        timestamp: '30/10/2026 19:20',
        actor: 'Nguyễn Thị Lan',
        actorRole: 'VVP Staff',
        statusText: 'Khởi tạo yêu cầu #TK-2026-1081',
      },
      {
        stageKey: 'accepted',
        stageLabel: 'Tiếp nhận kỹ thuật',
        recorded: true,
        timestamp: '30/10/2026 19:29',
        actor: 'Lê Hoàng Nam',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Đã tiếp nhận lần đầu (9 phút)',
      },
      {
        stageKey: 'in_progress',
        stageLabel: 'Đang xử lý (Sau khi mở lại)',
        recorded: true,
        timestamp: '31/10/2026 08:45',
        actor: 'Lê Hoàng Nam',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Ticket được mở lại — đang kiểm tra xung đột PnP USB Audio',
        note: 'Giữ nguyên mốc giải quyết lần 1 (30/10 20:05) theo quy tắc bảo toàn lịch sử.',
      },
      {
        stageKey: 'resolved',
        stageLabel: 'Đã giải quyết (Lần 1)',
        recorded: true,
        timestamp: '30/10/2026 20:05',
        actor: 'Lê Hoàng Nam',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Đã giải quyết lần 1 (45 phút) — Đang xử lý bổ sung lần 2',
      },
      {
        stageKey: 'closed',
        stageLabel: 'Đóng yêu cầu',
        recorded: false,
        timestamp: null,
        actor: '—',
        actorRole: '—',
        statusText: 'Chưa đóng',
      },
    ],
    history: [
      {
        id: 'H-1081-1',
        timestamp: '30/10/2026 19:20',
        previousStatus: null,
        newStatus: 'Chờ tiếp nhận',
        actor: 'Nguyễn Thị Lan',
        actorRole: 'VVP Staff',
        eventType: 'created',
        note: 'Báo lỗi mất âm thanh USB trên máy MAY-022.',
      },
      {
        id: 'H-1081-2',
        timestamp: '30/10/2026 19:29',
        previousStatus: 'Chờ tiếp nhận',
        newStatus: 'Đang xử lý',
        actor: 'Lê Hoàng Nam',
        actorRole: 'Kỹ thuật viên VVP',
        eventType: 'status_change',
        note: 'Cài lại gói USB Audio Driver trên nhánh cấu hình máy.',
      },
      {
        id: 'H-1081-3',
        timestamp: '30/10/2026 20:05',
        previousStatus: 'Đang xử lý',
        newStatus: 'Đã giải quyết',
        actor: 'Lê Hoàng Nam',
        actorRole: 'Kỹ thuật viên VVP',
        eventType: 'resolved',
        note: 'Hoàn tất giải quyết lần 1, âm thanh hoạt động lại sau khi reboot.',
      },
      {
        id: 'H-1081-4',
        timestamp: '31/10/2026 08:45',
        previousStatus: 'Đã giải quyết',
        newStatus: 'Mở lại',
        actor: 'Nguyễn Thị Lan',
        actorRole: 'VVP Staff',
        eventType: 'reopened',
        note: 'Mở lại ticket do lỗi mất tiếng lặp lại vào ca sáng.',
      },
    ],
    evidence: [
      {
        id: 'EV-1081-1',
        type: 'tech_note',
        title: 'Ghi chú kỹ thuật (Bảo toàn lịch sử Reopen)',
        source: 'VVP Staff',
        timestamp: '31/10/2026 08:50:00',
        content: 'Phát hiện cổng USB phía trước vỏ case bị rò điện nhẹ làm treo chip DAC tai nghe.',
      },
    ],
  },
  {
    ticketId: 'TK-2026-1079',
    storeId: STORE_RECORDS[0].id,
    storeName: STORE_RECORDS[0].name,
    storeCode: 'VVP-001',
    region: STORE_RECORDS[0].region,
    deviceId: 'DEV-001-PC005',
    deviceCode: 'MAY-005',
    deviceName: 'PC Standard-005',
    categoryKey: 'login',
    categoryLabel: 'Lỗi đăng nhập',
    summary: 'Hội viên quét mã QR đăng nhập Hiển thị Desktop bị treo xác thực',
    description:
      'Màn hình khóa Hiển thị Desktop trên MAY-005 hiển thị trạng thái Đang đồng bộ ví quá 30 giây khi khách đăng nhập bằng QR.',
    reporterName: 'Võ Thanh Tâm',
    reporterRole: 'VVP Staff (Quản lý ca)',
    assigneeId: 'TECH-04',
    assigneeName: 'Nguyễn Tuấn Kiệt',
    priority: 'medium',
    status: 'closed',
    createdAt: '30/10/2026 14:10',
    updatedAt: '30/10/2026 14:46',
    firstAcceptedAt: '30/10/2026 14:16',
    firstResolvedAt: '30/10/2026 14:34',
    closedAt: '30/10/2026 14:46',
    responseMinutes: 6,
    resolutionMinutes: 24,
    closureMinutes: 36,
    openAgeMinutes: null,
    slaTargetMinutes: 60,
    isOverdueSla: false,
    isReopened: false,
    reopenCount: 0,
    sourceSystems: ['Hiển thị Desktop', 'VVP Staff'],
    timeline: [
      {
        stageKey: 'customer_report',
        stageLabel: 'Khách báo lỗi tại máy',
        recorded: true,
        timestamp: '30/10/2026 14:08',
        actor: 'Hội viên VVP',
        actorRole: 'Khách hàng',
        statusText: 'Báo quầy thu ngân không vào được màn hình chính',
      },
      {
        stageKey: 'staff_created',
        stageLabel: 'Staff tạo yêu cầu',
        recorded: true,
        timestamp: '30/10/2026 14:10',
        actor: 'Võ Thanh Tâm',
        actorRole: 'VVP Staff',
        statusText: 'Đã tạo yêu cầu #TK-2026-1079',
      },
      {
        stageKey: 'accepted',
        stageLabel: 'Tiếp nhận kỹ thuật',
        recorded: true,
        timestamp: '30/10/2026 14:16',
        actor: 'Nguyễn Tuấn Kiệt',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Phản hồi sau 6 phút',
      },
      {
        stageKey: 'in_progress',
        stageLabel: 'Đang xử lý',
        recorded: true,
        timestamp: '30/10/2026 14:19',
        actor: 'Nguyễn Tuấn Kiệt',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Làm mới chứng chỉ kết nối dịch vụ Hiển thị Desktop',
      },
      {
        stageKey: 'resolved',
        stageLabel: 'Đã giải quyết',
        recorded: true,
        timestamp: '30/10/2026 14:34',
        actor: 'Nguyễn Tuấn Kiệt',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Giải quyết sau 24 phút',
      },
      {
        stageKey: 'closed',
        stageLabel: 'Đóng yêu cầu',
        recorded: true,
        timestamp: '30/10/2026 14:46',
        actor: 'Võ Thanh Tâm',
        actorRole: 'VVP Staff',
        statusText: 'Staff xác nhận máy hoạt động ổn định và đóng yêu cầu (36 phút)',
      },
    ],
    history: [
      {
        id: 'H-1079-1',
        timestamp: '30/10/2026 14:10',
        previousStatus: null,
        newStatus: 'Chờ tiếp nhận',
        actor: 'Võ Thanh Tâm',
        actorRole: 'VVP Staff',
        eventType: 'created',
        note: 'Khởi tạo ticket lỗi đăng nhập QR.',
      },
      {
        id: 'H-1079-2',
        timestamp: '30/10/2026 14:16',
        previousStatus: 'Chờ tiếp nhận',
        newStatus: 'Đã tiếp nhận',
        actor: 'Nguyễn Tuấn Kiệt',
        actorRole: 'Kỹ thuật viên VVP',
        eventType: 'assigned',
        note: 'Tiếp nhận và kiểm tra đồng bộ thời gian NTP trên máy trạm.',
      },
      {
        id: 'H-1079-3',
        timestamp: '30/10/2026 14:34',
        previousStatus: 'Đang xử lý',
        newStatus: 'Đã giải quyết',
        actor: 'Nguyễn Tuấn Kiệt',
        actorRole: 'Kỹ thuật viên VVP',
        eventType: 'resolved',
        note: 'Đã đồng bộ lại đồng hồ hệ thống lệch 90 giây gây lỗi token QR.',
      },
      {
        id: 'H-1079-4',
        timestamp: '30/10/2026 14:46',
        previousStatus: 'Đã giải quyết',
        newStatus: 'Đã đóng',
        actor: 'Võ Thanh Tâm',
        actorRole: 'VVP Staff',
        eventType: 'closed',
        note: 'Xác nhận nghiệm thu tại tiệm và đóng yêu cầu.',
      },
    ],
    evidence: [
      {
        id: 'EV-1079-1',
        type: 'device_log',
        title: 'Hiển thị Desktop Auth Log',
        source: 'Hiển thị Desktop',
        timestamp: '30/10/2026 14:09:12',
        content: '[DESKTOP_AUTH] Token clock skew detected (+92s). Synced NTP with bootroom.local.',
      },
    ],
  },
  {
    ticketId: 'TK-2026-1076',
    storeId: STORE_RECORDS[3].id,
    storeName: STORE_RECORDS[3].name,
    storeCode: 'VVP-004',
    region: STORE_RECORDS[3].region,
    deviceId: 'DEV-004-PC031',
    deviceCode: 'MAY-031',
    deviceName: 'PC Stream-031',
    categoryKey: 'hardware',
    categoryLabel: 'Lỗi phần cứng',
    summary: 'Nhiệt độ GPU RTX 4070 vượt 89°C khi chạy Black Myth: Wukong',
    description:
      'Cảnh báo phần cứng từ agent kết hợp phản ánh của khách về việc quạt card đồ họa kêu to và tự hạ xung nhịp.',
    reporterName: 'Đỗ Quang Minh',
    reporterRole: 'VVP Staff (Ca trưởng)',
    assigneeId: 'TECH-02',
    assigneeName: 'Trần Minh Quân',
    priority: 'high',
    status: 'resolved',
    createdAt: '29/10/2026 16:05',
    updatedAt: '29/10/2026 17:40',
    firstAcceptedAt: '29/10/2026 16:15',
    firstResolvedAt: '29/10/2026 17:40',
    closedAt: null,
    responseMinutes: 10,
    resolutionMinutes: 95,
    closureMinutes: null,
    openAgeMinutes: null,
    slaTargetMinutes: 120,
    isOverdueSla: false,
    isReopened: false,
    reopenCount: 0,
    sourceSystems: ['Bootroom', 'VVP Staff'],
    timeline: [
      {
        stageKey: 'customer_report',
        stageLabel: 'Khách báo lỗi tại máy',
        recorded: true,
        timestamp: '29/10/2026 16:00',
        actor: 'Khách tại máy MAY-031',
        actorRole: 'Khách hàng',
        statusText: 'Báo tụt FPS và máy nóng',
      },
      {
        stageKey: 'staff_created',
        stageLabel: 'Staff tạo yêu cầu',
        recorded: true,
        timestamp: '29/10/2026 16:05',
        actor: 'Đỗ Quang Minh',
        actorRole: 'VVP Staff',
        statusText: 'Tạo ticket #TK-2026-1076',
      },
      {
        stageKey: 'accepted',
        stageLabel: 'Tiếp nhận kỹ thuật',
        recorded: true,
        timestamp: '29/10/2026 16:15',
        actor: 'Trần Minh Quân',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Tiếp nhận sau 10 phút',
      },
      {
        stageKey: 'in_progress',
        stageLabel: 'Đang xử lý',
        recorded: true,
        timestamp: '29/10/2026 16:30',
        actor: 'Trần Minh Quân',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Vệ sinh tản nhiệt & tra keo MX-6 tại chỗ',
      },
      {
        stageKey: 'resolved',
        stageLabel: 'Đã giải quyết',
        recorded: true,
        timestamp: '29/10/2026 17:40',
        actor: 'Trần Minh Quân',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Đã giải quyết (95 phút) — Chờ Staff xác nhận đóng yêu cầu',
      },
      {
        stageKey: 'closed',
        stageLabel: 'Đóng yêu cầu',
        recorded: false,
        timestamp: null,
        actor: 'Đang chờ Staff nghiệm thu',
        actorRole: '—',
        statusText: 'Đã giải quyết nhưng chưa đóng (Minh họa sự khác biệt giữa Giải quyết & Đóng)',
      },
    ],
    history: [
      {
        id: 'H-1076-1',
        timestamp: '29/10/2026 16:05',
        previousStatus: null,
        newStatus: 'Chờ tiếp nhận',
        actor: 'Đỗ Quang Minh',
        actorRole: 'VVP Staff',
        eventType: 'created',
        note: 'Báo lỗi nhiệt độ GPU cao trên máy MAY-031.',
      },
      {
        id: 'H-1076-2',
        timestamp: '29/10/2026 17:40',
        previousStatus: 'Đang xử lý',
        newStatus: 'Đã giải quyết',
        actor: 'Trần Minh Quân',
        actorRole: 'Kỹ thuật viên VVP',
        eventType: 'resolved',
        note: 'Nhiệt độ full-load giảm còn 68°C. Chờ ca trưởng đóng ticket.',
      },
    ],
    evidence: [
      {
        id: 'EV-1076-1',
        type: 'device_log',
        title: 'Bootroom Hardware Sensor Telemetry',
        source: 'Bootroom',
        timestamp: '29/10/2026 17:38:00',
        content: '[HW_MONITOR] GPU_TEMP_MAX: 89.4C -> Post-maintenance FurMark 15m: 68.2C (Fan RPM: 1850)',
      },
    ],
  },
  {
    ticketId: 'TK-2026-1072',
    storeId: STORE_RECORDS[4].id,
    storeName: STORE_RECORDS[4].name,
    storeCode: 'VVP-005',
    region: STORE_RECORDS[4].region,
    deviceId: 'DEV-005-PC019',
    deviceCode: 'MAY-019',
    deviceName: 'PC Cyber-019',
    categoryKey: 'payment',
    categoryLabel: 'Lỗi thanh toán',
    summary: 'Đơn gọi nước trên Hiển thị Desktop chậm đồng bộ trạng thái thanh toán ví',
    description:
      'Khách thanh toán combo F&B qua QR tại máy MAY-019 đã trừ tiền ngân hàng nhưng thông báo tới quầy thu ngân trễ 3 phút.',
    reporterName: 'Phan Thanh Hà',
    reporterRole: 'VVP Staff (Thu ngân)',
    assigneeId: 'TECH-05',
    assigneeName: 'Đặng Gia Huy',
    priority: 'low',
    status: 'closed',
    createdAt: '28/10/2026 11:20',
    updatedAt: '28/10/2026 12:02',
    firstAcceptedAt: '28/10/2026 11:28',
    firstResolvedAt: '28/10/2026 11:50',
    closedAt: '28/10/2026 12:02',
    responseMinutes: 8,
    resolutionMinutes: 30,
    closureMinutes: 42,
    openAgeMinutes: null,
    slaTargetMinutes: 90,
    isOverdueSla: false,
    isReopened: false,
    reopenCount: 0,
    sourceSystems: ['VVP Staff', 'Hiển thị Desktop'],
    timeline: [
      {
        stageKey: 'customer_report',
        stageLabel: 'Khách báo lỗi tại máy',
        recorded: true,
        timestamp: '28/10/2026 11:18',
        actor: 'Khách tại máy MAY-019',
        actorRole: 'Khách hàng',
        statusText: 'Báo đã quét QR thanh toán combo',
      },
      {
        stageKey: 'staff_created',
        stageLabel: 'Staff tạo yêu cầu',
        recorded: true,
        timestamp: '28/10/2026 11:20',
        actor: 'Phan Thanh Hà',
        actorRole: 'VVP Staff',
        statusText: 'Tạo yêu cầu đối soát #TK-2026-1072',
      },
      {
        stageKey: 'accepted',
        stageLabel: 'Tiếp nhận kỹ thuật',
        recorded: true,
        timestamp: '28/10/2026 11:28',
        actor: 'Đặng Gia Huy',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Tiếp nhận sau 8 phút',
      },
      {
        stageKey: 'in_progress',
        stageLabel: 'Đang xử lý',
        recorded: true,
        timestamp: '28/10/2026 11:32',
        actor: 'Đặng Gia Huy',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Kiểm tra hàng đợi webhook thanh toán',
      },
      {
        stageKey: 'resolved',
        stageLabel: 'Đã giải quyết',
        recorded: true,
        timestamp: '28/10/2026 11:50',
        actor: 'Đặng Gia Huy',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Đã đồng bộ lại webhook (30 phút)',
      },
      {
        stageKey: 'closed',
        stageLabel: 'Đóng yêu cầu',
        recorded: true,
        timestamp: '28/10/2026 12:02',
        actor: 'Phan Thanh Hà',
        actorRole: 'VVP Staff',
        statusText: 'Đã giao đơn cho khách và đóng yêu cầu (42 phút)',
      },
    ],
    history: [
      {
        id: 'H-1072-1',
        timestamp: '28/10/2026 11:20',
        previousStatus: null,
        newStatus: 'Chờ tiếp nhận',
        actor: 'Phan Thanh Hà',
        actorRole: 'VVP Staff',
        eventType: 'created',
        note: 'Tạo ticket kiểm tra độ trễ callback QR.',
      },
      {
        id: 'H-1072-2',
        timestamp: '28/10/2026 11:50',
        previousStatus: 'Đang xử lý',
        newStatus: 'Đã giải quyết',
        actor: 'Đặng Gia Huy',
        actorRole: 'Kỹ thuật viên VVP',
        eventType: 'resolved',
        note: 'Khởi động lại worker đồng bộ hóa đơn POS tại tiệm.',
      },
      {
        id: 'H-1072-3',
        timestamp: '28/10/2026 12:02',
        previousStatus: 'Đã giải quyết',
        newStatus: 'Đã đóng',
        actor: 'Phan Thanh Hà',
        actorRole: 'VVP Staff',
        eventType: 'closed',
        note: 'Đóng yêu cầu sau khi đối soát khớp 100%.',
      },
    ],
    evidence: [],
  },
  {
    ticketId: 'TK-2026-1068',
    storeId: STORE_RECORDS[5].id,
    storeName: STORE_RECORDS[5].name,
    storeCode: 'VVP-006',
    region: STORE_RECORDS[5].region,
    deviceId: 'DEV-006-PC011',
    deviceCode: 'MAY-011',
    deviceName: 'PC Esports-011',
    categoryKey: 'software',
    categoryLabel: 'Lỗi phần mềm',
    summary: 'Cập nhật пакет Visual C++ Runtime trên image Bootroom chuẩn',
    description:
      'Một số game Steam báo thiếu thư viện redistributable khi khởi chạy lần đầu trên nhánh image chuẩn.',
    reporterName: 'Trịnh Quốc Khánh',
    reporterRole: 'VVP Staff (Quản lý tiệm)',
    assigneeId: 'TECH-03',
    assigneeName: 'Phạm Quốc Bảo',
    priority: 'medium',
    status: 'accepted',
    createdAt: '31/10/2026 09:50',
    updatedAt: '31/10/2026 09:58',
    firstAcceptedAt: '31/10/2026 09:58',
    firstResolvedAt: null,
    closedAt: null,
    responseMinutes: 8,
    resolutionMinutes: null,
    closureMinutes: null,
    openAgeMinutes: 22,
    slaTargetMinutes: 90,
    isOverdueSla: false,
    isReopened: false,
    reopenCount: 0,
    sourceSystems: ['Bootroom', 'VVP Staff'],
    timeline: [
      {
        stageKey: 'customer_report',
        stageLabel: 'Khách báo lỗi tại máy',
        recorded: false,
        timestamp: null,
        actor: 'Chưa ghi nhận',
        actorRole: '—',
        statusText: 'Staff phát hiện trong quy trình kiểm máy đầu ca',
      },
      {
        stageKey: 'staff_created',
        stageLabel: 'Staff tạo yêu cầu',
        recorded: true,
        timestamp: '31/10/2026 09:50',
        actor: 'Trịnh Quốc Khánh',
        actorRole: 'VVP Staff',
        statusText: 'Đã tạo ticket #TK-2026-1068',
      },
      {
        stageKey: 'accepted',
        stageLabel: 'Tiếp nhận kỹ thuật',
        recorded: true,
        timestamp: '31/10/2026 09:58',
        actor: 'Phạm Quốc Bảo',
        actorRole: 'Kỹ thuật viên VVP',
        statusText: 'Đã tiếp nhận (8 phút) — Chuẩn bị gộp image lúc thấp điểm',
      },
      {
        stageKey: 'in_progress',
        stageLabel: 'Đang xử lý',
        recorded: false,
        timestamp: null,
        actor: '—',
        actorRole: '—',
        statusText: 'Chờ mở super-client',
      },
      {
        stageKey: 'resolved',
        stageLabel: 'Đã giải quyết',
        recorded: false,
        timestamp: null,
        actor: '—',
        actorRole: '—',
        statusText: 'Chưa giải quyết',
      },
      {
        stageKey: 'closed',
        stageLabel: 'Đóng yêu cầu',
        recorded: false,
        timestamp: null,
        actor: '—',
        actorRole: '—',
        statusText: 'Chưa đóng',
      },
    ],
    history: [
      {
        id: 'H-1068-1',
        timestamp: '31/10/2026 09:50',
        previousStatus: null,
        newStatus: 'Chờ tiếp nhận',
        actor: 'Trịnh Quốc Khánh',
        actorRole: 'VVP Staff',
        eventType: 'created',
        note: 'Yêu cầu bổ sung gói VC++ Runtime vào image.',
      },
      {
        id: 'H-1068-2',
        timestamp: '31/10/2026 09:58',
        previousStatus: 'Chờ tiếp nhận',
        newStatus: 'Đã tiếp nhận',
        actor: 'Phạm Quốc Bảo',
        actorRole: 'Kỹ thuật viên VVP',
        eventType: 'assigned',
        note: 'Đã lên lịch cập nhật nhánh image vào 10:15.',
      },
    ],
    evidence: [],
  },
]

export const TECHNICAL_DEVICES: TechnicalDeviceRecord[] = [
  {
    deviceId: 'DEV-001-PC014',
    deviceCode: 'MAY-014',
    deviceName: 'PC VIP-014 (Zone FPS)',
    storeId: STORE_RECORDS[0].id,
    storeName: STORE_RECORDS[0].name,
    storeCode: 'VVP-001',
    region: STORE_RECORDS[0].region,
    zoneName: 'VIP FPS Zone 240Hz',
    hardwareSpec: 'Intel Core i7-14700KF • 32GB DDR5 • RTX 4070 Super • BenQ Zowie 240Hz',
    bootroomImageVersion: 'BR-WIN11-24H2-v4.8.2',
    desktopLauncherVersion: 'VVP-Desktop-v3.14.0',
    connectivityStatus: 'online',
    usageStatus: 'idle',
    activeSessionUser: null,
    activeSessionStartedAt: null,
    activeGameTitle: null,
    openTicketsCount: 1,
    ticketsInPeriodCount: 3,
    hasConfirmedFault: true,
    confirmedFaultNote: 'Đang đồng bộ lại cấu hình Secure Boot cho Valorant trên image Bootroom.',
    latestIssueLabel: 'Lỗi game/app (Valorant VAN 9003)',
    latestIssueTime: '31/10/2026 09:14',
    lastSeenAt: '31/10/2026 10:00 (Heartbeat ổn định)',
    relatedTicketIds: ['TK-2026-1084'],
    telemetryLogs: [
      {
        timestamp: '31/10/2026 09:59:45',
        source: 'Bootroom',
        level: 'INFO',
        message: 'Heartbeat OK • Read Cache Hit Rate: 94.2% • NIC Link: 2.5Gbps Full Duplex',
      },
      {
        timestamp: '31/10/2026 09:12:08',
        source: 'Hiển thị Desktop',
        level: 'ERROR',
        message: 'GameLaunchError: Valorant.exe exited with VAN_9003 (Ticket #TK-2026-1084 linked)',
      },
    ],
  },
  {
    deviceId: 'DEV-003-PC008',
    deviceCode: 'MAY-008',
    deviceName: 'PC Arena-008 (Zone Thi Đấu)',
    storeId: STORE_RECORDS[2].id,
    storeName: STORE_RECORDS[2].name,
    storeCode: 'VVP-003',
    region: STORE_RECORDS[2].region,
    zoneName: 'Stage Thi Đấu 5v5',
    hardwareSpec: 'AMD Ryzen 7 7800X3D • 32GB DDR5 • RTX 4070 Ti • ASUS ROG 360Hz',
    bootroomImageVersion: 'BR-WIN11-24H2-v4.8.3',
    desktopLauncherVersion: 'VVP-Desktop-v3.14.0',
    connectivityStatus: 'online',
    usageStatus: 'in_use',
    activeSessionUser: 'Hội viên #VVP-88412',
    activeSessionStartedAt: '31/10/2026 07:45',
    activeGameTitle: 'Counter-Strike 2',
    openTicketsCount: 1,
    ticketsInPeriodCount: 4,
    hasConfirmedFault: true,
    confirmedFaultNote: 'Độ trễ iSCSI đọc ổ mạng cao bất thường trên port switch #08.',
    latestIssueLabel: 'Lỗi kết nối mạng (Độ trễ iSCSI)',
    latestIssueTime: '31/10/2026 08:10',
    lastSeenAt: '31/10/2026 10:00 (Đang có phiên chơi)',
    relatedTicketIds: ['TK-2026-1083'],
    telemetryLogs: [
      {
        timestamp: '31/10/2026 09:58:10',
        source: 'Hiển thị Desktop',
        level: 'INFO',
        message: 'Active Session #S-992014 running Counter-Strike 2 (135 mins elapsed)',
      },
      {
        timestamp: '31/10/2026 08:08:50',
        source: 'Bootroom',
        level: 'WARN',
        message: 'iSCSI Read Latency Spike: 142ms on NIC_TEAM_02 (Retransmit 2.8%)',
      },
    ],
  },
  {
    deviceId: 'DEV-002-PC022',
    deviceCode: 'MAY-022',
    deviceName: 'PC Pro-022 (Zone MOBA)',
    storeId: STORE_RECORDS[1].id,
    storeName: STORE_RECORDS[1].name,
    storeCode: 'VVP-002',
    region: STORE_RECORDS[1].region,
    zoneName: 'MOBA Zone Tầng 2',
    hardwareSpec: 'Intel Core i5-13400F • 16GB DDR4 • RTX 4060 • LG UltraGear 180Hz',
    bootroomImageVersion: 'BR-WIN10-22H2-v4.6.9',
    desktopLauncherVersion: 'VVP-Desktop-v3.14.0',
    connectivityStatus: 'online',
    usageStatus: 'in_use',
    activeSessionUser: 'Hội viên #VVP-31049',
    activeSessionStartedAt: '31/10/2026 09:10',
    activeGameTitle: 'League of Legends',
    openTicketsCount: 1,
    ticketsInPeriodCount: 3,
    hasConfirmedFault: true,
    confirmedFaultNote: 'Rò điện nhẹ cổng USB mặt trước gây ngắt kết nối USB Audio.',
    latestIssueLabel: 'Lỗi phần mềm / USB Audio',
    latestIssueTime: '31/10/2026 08:45',
    lastSeenAt: '31/10/2026 10:00 (Đang có phiên chơi)',
    relatedTicketIds: ['TK-2026-1081'],
    telemetryLogs: [
      {
        timestamp: '31/10/2026 08:44:12',
        source: 'Bootroom',
        level: 'WARN',
        message: 'USB PnP Device Reset detected on Port_#0003.Hub_#0001 (Audio Endpoint)',
      },
    ],
  },
  {
    deviceId: 'DEV-001-PC005',
    deviceCode: 'MAY-005',
    deviceName: 'PC Standard-005',
    storeId: STORE_RECORDS[0].id,
    storeName: STORE_RECORDS[0].name,
    storeCode: 'VVP-001',
    region: STORE_RECORDS[0].region,
    zoneName: 'Standard Zone Tầng 1',
    hardwareSpec: 'Intel Core i5-12400F • 16GB DDR4 • RTX 3060 • AOC 165Hz',
    bootroomImageVersion: 'BR-WIN11-24H2-v4.8.3',
    desktopLauncherVersion: 'VVP-Desktop-v3.14.0',
    connectivityStatus: 'online',
    usageStatus: 'in_use',
    activeSessionUser: 'Hội viên #VVP-19402',
    activeSessionStartedAt: '31/10/2026 08:30',
    activeGameTitle: 'FC Online',
    openTicketsCount: 0,
    ticketsInPeriodCount: 1,
    hasConfirmedFault: false,
    confirmedFaultNote: null,
    latestIssueLabel: 'Lỗi đăng nhập (Đã đóng)',
    latestIssueTime: '30/10/2026 14:10',
    lastSeenAt: '31/10/2026 10:00 (Hoạt động tốt)',
    relatedTicketIds: ['TK-2026-1079'],
    telemetryLogs: [
      {
        timestamp: '31/10/2026 09:59:55',
        source: 'Hiển thị Desktop',
        level: 'INFO',
        message: 'Session active • FC Online running normally • NTP synchronized',
      },
    ],
  },
  {
    deviceId: 'DEV-001-PC048',
    deviceCode: 'MAY-048',
    deviceName: 'PC Couple-048 (Tắt máy ngoài giờ)',
    storeId: STORE_RECORDS[0].id,
    storeName: STORE_RECORDS[0].name,
    storeCode: 'VVP-001',
    region: STORE_RECORDS[0].region,
    zoneName: 'Couple Zone Tầng 3',
    hardwareSpec: 'Intel Core i5-13400F • 32GB DDR5 • RTX 4060 Ti • Samsung 27" 240Hz',
    bootroomImageVersion: 'BR-WIN11-24H2-v4.8.3',
    desktopLauncherVersion: 'VVP-Desktop-v3.14.0',
    connectivityStatus: 'offline',
    usageStatus: 'offline',
    activeSessionUser: null,
    activeSessionStartedAt: null,
    activeGameTitle: null,
    openTicketsCount: 0,
    ticketsInPeriodCount: 0,
    hasConfirmedFault: false,
    confirmedFaultNote: null,
    latestIssueLabel: null,
    latestIssueTime: null,
    lastSeenAt: '31/10/2026 01:15 (Tắt máy bình thường sau phiên chơi)',
    relatedTicketIds: [],
    telemetryLogs: [
      {
        timestamp: '31/10/2026 01:15:04',
        source: 'Bootroom',
        level: 'INFO',
        message: 'Graceful shutdown command completed after session checkout. No fault recorded.',
      },
    ],
  },
  {
    deviceId: 'DEV-004-PC031',
    deviceCode: 'MAY-031',
    deviceName: 'PC Stream-031',
    storeId: STORE_RECORDS[3].id,
    storeName: STORE_RECORDS[3].name,
    storeCode: 'VVP-004',
    region: STORE_RECORDS[3].region,
    zoneName: 'Streaming Room B',
    hardwareSpec: 'Intel Core i7-13700K • 32GB DDR5 • RTX 4070 • Dual Monitor 240Hz',
    bootroomImageVersion: 'BR-WIN11-24H2-v4.8.3',
    desktopLauncherVersion: 'VVP-Desktop-v3.14.0',
    connectivityStatus: 'online',
    usageStatus: 'in_use',
    activeSessionUser: 'Hội viên #VVP-60218',
    activeSessionStartedAt: '31/10/2026 09:05',
    activeGameTitle: 'Black Myth: Wukong',
    openTicketsCount: 1,
    ticketsInPeriodCount: 2,
    hasConfirmedFault: false,
    confirmedFaultNote: null,
    latestIssueLabel: 'Lỗi phần cứng (Đã giải quyết - chờ đóng)',
    latestIssueTime: '29/10/2026 16:05',
    lastSeenAt: '31/10/2026 10:00 (Nhiệt độ GPU 67°C ổn định)',
    relatedTicketIds: ['TK-2026-1076'],
    telemetryLogs: [
      {
        timestamp: '31/10/2026 09:55:00',
        source: 'Bootroom',
        level: 'INFO',
        message: 'GPU Thermal Sensor: 67.4C under 94% load • Normal operating range',
      },
    ],
  },
  {
    deviceId: 'DEV-005-PC019',
    deviceCode: 'MAY-019',
    deviceName: 'PC Cyber-019',
    storeId: STORE_RECORDS[4].id,
    storeName: STORE_RECORDS[4].name,
    storeCode: 'VVP-005',
    region: STORE_RECORDS[4].region,
    zoneName: 'Zone B Tiêu Chuẩn',
    hardwareSpec: 'Intel Core i5-12400F • 16GB DDR4 • RTX 3060 • ASUS 165Hz',
    bootroomImageVersion: 'BR-WIN11-24H2-v4.8.3',
    desktopLauncherVersion: 'VVP-Desktop-v3.14.0',
    connectivityStatus: 'offline',
    usageStatus: 'offline',
    activeSessionUser: null,
    activeSessionStartedAt: null,
    activeGameTitle: null,
    openTicketsCount: 0,
    ticketsInPeriodCount: 1,
    hasConfirmedFault: false,
    confirmedFaultNote: null,
    latestIssueLabel: 'Lỗi thanh toán (Đã đóng)',
    latestIssueTime: '28/10/2026 11:20',
    lastSeenAt: '31/10/2026 06:30 (Đang tắt máy ca sáng)',
    relatedTicketIds: ['TK-2026-1072'],
    telemetryLogs: [
      {
        timestamp: '31/10/2026 06:30:11',
        source: 'Bootroom',
        level: 'INFO',
        message: 'Workstation powered off normally (Scheduled morning standby).',
      },
    ],
  },
  {
    deviceId: 'DEV-006-PC011',
    deviceCode: 'MAY-011',
    deviceName: 'PC Esports-011',
    storeId: STORE_RECORDS[5].id,
    storeName: STORE_RECORDS[5].name,
    storeCode: 'VVP-006',
    region: STORE_RECORDS[5].region,
    zoneName: 'Esports Pro Zone',
    hardwareSpec: 'Intel Core i7-13700F • 32GB DDR5 • RTX 4070 • ViewSonic 240Hz',
    bootroomImageVersion: 'BR-WIN11-24H2-v4.8.2',
    desktopLauncherVersion: 'VVP-Desktop-v3.14.0',
    connectivityStatus: 'online',
    usageStatus: 'idle',
    activeSessionUser: null,
    activeSessionStartedAt: null,
    activeGameTitle: null,
    openTicketsCount: 1,
    ticketsInPeriodCount: 2,
    hasConfirmedFault: true,
    confirmedFaultNote: 'Thiếu thư viện VC++ Runtime trên image chuẩn, đã tiếp nhận cập nhật.',
    latestIssueLabel: 'Lỗi phần mềm (Thiếu VC++ Runtime)',
    latestIssueTime: '31/10/2026 09:50',
    lastSeenAt: '31/10/2026 10:00 (Online chờ khách)',
    relatedTicketIds: ['TK-2026-1068'],
    telemetryLogs: [
      {
        timestamp: '31/10/2026 09:58:30',
        source: 'Bootroom',
        level: 'INFO',
        message: 'Pending image patch BR-WIN11-24H2-v4.8.3 scheduled by TECH-03.',
      },
    ],
  },
]

export function formatMinutesToDurationVN(minutes: number | null): string {
  if (minutes === null || Number.isNaN(minutes)) return 'Chưa hoàn tất'
  if (minutes < 60) return `${Math.round(minutes)} phút`
  const hrs = Math.floor(minutes / 60)
  const mins = Math.round(minutes % 60)
  if (hrs < 24) {
    return mins > 0 ? `${hrs} giờ ${mins} phút` : `${hrs} giờ`
  }
  const days = Math.floor(hrs / 24)
  const remHrs = hrs % 24
  return remHrs > 0 ? `${days} ngày ${remHrs} giờ` : `${days} ngày`
}

export function getTicketStatusMeta(status: TicketStatus): {
  label: string
  tone: 'cyan' | 'orange' | 'neutral'
  isOpen: boolean
} {
  switch (status) {
    case 'waiting':
      return { label: 'Chờ tiếp nhận', tone: 'orange', isOpen: true }
    case 'accepted':
      return { label: 'Đã tiếp nhận', tone: 'cyan', isOpen: true }
    case 'in_progress':
      return { label: 'Đang xử lý', tone: 'cyan', isOpen: true }
    case 'resolved':
      return { label: 'Đã giải quyết', tone: 'cyan', isOpen: true }
    case 'closed':
      return { label: 'Đã đóng', tone: 'neutral', isOpen: false }
    case 'reopened':
      return { label: 'Mở lại', tone: 'orange', isOpen: true }
  }
}

export function getTicketPriorityMeta(priority: TicketPriority): {
  label: string
  tone: 'cyan' | 'orange' | 'neutral'
} {
  switch (priority) {
    case 'urgent':
      return { label: 'Khẩn cấp', tone: 'orange' }
    case 'high':
      return { label: 'Cao', tone: 'orange' }
    case 'medium':
      return { label: 'Trung bình', tone: 'cyan' }
    case 'low':
      return { label: 'Thấp', tone: 'neutral' }
  }
}
