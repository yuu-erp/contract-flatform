import {
  generateCampaignTransactions,
  INITIAL_STORE_CAMPAIGNS,
} from './campaign-mock-data'
import { GAME_CATALOG } from './game-mock-data'
import type { GlobalAnalyticsFilterState } from './global-analytics-filter'
import { STORE_RECORDS } from './growth-mock-data'
import {
  generateStoreTransactions,
  STORE_LOYALTY_RECORDS,
} from './loyalty-mock-data'
import {
  type ComputedDashboardAccess,
  type DashboardPageKey,
  loadAuditLogs,
  shortenWalletAddress,
  type VvpServiceKey,
} from './owner-settings-data'
import {
  generateStoreFnBOrders,
  generateStoreGamingSessions,
  generateStoreWalletDeposits,
  STORE_REVENUE_RECORDS,
} from './revenue-mock-data'
import {
  getTicketPriorityMeta,
  getTicketStatusMeta,
  TECHNICAL_TICKETS,
} from './technical-mock-data'

export type HistoryCategoryKey =
  | 'all'
  | 'topup'
  | 'spending'
  | 'loyalty'
  | 'ticket'
  | 'campaign'
  | 'machine_session'
  | 'fnb_order'
  | 'admin_audit'

export type HistoryUnifiedStatus =
  | 'completed' // Thành công / Hoàn tất / Đã giải quyết / Đang chạy
  | 'processing' // Đang xử lý / Đã tiếp nhận / Đang chơi
  | 'pending' // Chờ xử lý / Quá hạn / Đã lên lịch
  | 'cancelled' // Đã hủy / Từ chối / Lỗi / Hoàn tiền

export interface HistoryCategoryMeta {
  key: HistoryCategoryKey
  label: string
  shortLabel: string
  description: string
  requiredServices: VvpServiceKey[] // Empty for 'all' or 'admin_audit' (checked per-record)
}

export const HISTORY_CATEGORIES: HistoryCategoryMeta[] = [
  {
    key: 'all',
    label: 'Tất cả hoạt động',
    shortLabel: 'Tất cả',
    description: 'Toàn bộ giao dịch, sự kiện vận hành, ticket, chiến dịch và nhật ký phân quyền',
    requiredServices: [],
  },
  {
    key: 'topup',
    label: 'Nạp tiền',
    shortLabel: 'Nạp tiền',
    description: 'Giao dịch nạp tiền vào ví chính tại POS, QR ngân hàng và Kiosk',
    requiredServices: ['loyalty', 'machine_open'],
  },
  {
    key: 'spending',
    label: 'Chi tiêu',
    shortLabel: 'Chi tiêu',
    description: 'Giao dịch trừ tiền ví chính cho giờ chơi, đồ ăn, thức uống và dịch vụ tại tiệm',
    requiredServices: ['machine_open', 'iqr', 'loyalty'],
  },
  {
    key: 'loyalty',
    label: 'Điểm thưởng',
    shortLabel: 'Điểm thưởng',
    description: 'Phát hành điểm, đổi điểm thưởng, điều chỉnh và điểm hết hạn',
    requiredServices: ['loyalty'],
  },
  {
    key: 'ticket',
    label: 'Ticket kỹ thuật',
    shortLabel: 'Ticket',
    description: 'Yêu cầu hỗ trợ kỹ thuật từ VVP Staff, Bootroom và Hiển thị Desktop',
    requiredServices: ['machine_open'],
  },
  {
    key: 'campaign',
    label: 'Chiến dịch',
    shortLabel: 'Chiến dịch',
    description: 'Sự kiện kích hoạt chiến dịch, nhận ưu đãi và giao dịch đổi ưu đãi tại tiệm',
    requiredServices: ['loyalty'],
  },
  {
    key: 'fnb_order',
    label: 'Đơn hàng F&B',
    shortLabel: 'Đơn hàng F&B',
    description: 'Đơn đặt đồ ăn, thức uống và combo qua iQR tại máy trạm',
    requiredServices: ['iqr'],
  },
  {
    key: 'admin_audit',
    label: 'Quản trị & phân quyền',
    shortLabel: 'Quản trị',
    description: 'Lịch sử liên kết ví, gán tiệm và cấp/thu hồi quyền dịch vụ',
    requiredServices: [],
  },
]

export interface HistoryTimelineStep {
  time: string
  title: string
  actor: string
  note?: string
  tone?: 'cyan' | 'orange' | 'neutral'
}

export interface GlobalHistoryRecord {
  recordId: string
  aliases: string[] // Alternative IDs so deep-linking by txCode, sessionId, ticketId, orderId, etc. always resolves
  category: Exclude<HistoryCategoryKey, 'all'>
  categoryLabel: string
  timestamp: string // DD/MM/YYYY HH:mm
  dateOnly: string // DD/MM/YYYY
  sortEpoch: number
  storeId: string
  storeName: string
  region: string
  requiredService: VvpServiceKey | 'admin'
  status: HistoryUnifiedStatus
  statusLabel: string
  sourceSystem: 'Bootroom' | 'Hiển thị Desktop' | 'POS Thu ngân' | 'iQR Ordering' | 'Loyalty Engine' | 'VVP Staff' | 'VVP IAM'

  // Optional domain-specific fields (only populated when relevant)
  accountCode?: string
  customerName?: string
  walletAddress?: string
  deviceCode?: string
  deviceName?: string
  zoneName?: string

  // Monetary & Points values (strictly separated per Section 5 rules)
  topupAmountVND?: number // Strictly for topup
  spendingAmountVND?: number // Strictly for spending / fnb_order / paid session
  pointsDelta?: number // Strictly for loyalty / campaign points
  pointActionType?: 'Phát hành' | 'Sử dụng' | 'Điều chỉnh' | 'Hết hạn'

  // Category-specific attributes
  paymentMethod?: string
  serviceTypeLabel?: string
  channelLabel?: string

  // Ticket specific
  issueCategoryLabel?: string
  priorityLabel?: string
  reporterName?: string
  assigneeName?: string
  slaStatusText?: string
  evidenceList?: Array<{ title: string; source: string; timestamp: string; content: string }>

  // Campaign specific
  campaignId?: string
  campaignCode?: string
  campaignName?: string
  campaignTypeLabel?: string
  campaignActionLabel?: string

  // Machine & Session specific
  sessionEventLabel?: string
  durationMinutes?: number
  gameTitle?: string
  hardwareSpec?: string

  // F&B specific
  fnbItemsSummary?: string
  isCombo?: boolean

  // Admin Audit specific
  targetShopOwnerId?: string
  targetShopOwnerName?: string
  actorName?: string
  permissionsBefore?: string
  permissionsAfter?: string
  authMethod?: 'QR' | 'Thủ công'

  // Summary & Timeline for Detail Drawer
  summaryTitle: string
  summarySubtitle: string
  timeline: HistoryTimelineStep[]
  operationalModuleTarget?: {
    page: DashboardPageKey
    label: string
  }
}

export interface HistoryDeepLinkPayload {
  sourceModule: DashboardPageKey
  sourceLabel: string
  sourceSubTab?: string
  category: HistoryCategoryKey
  recordId?: string
  storeId?: string
  accountId?: string
  deviceId?: string
  searchQuery?: string
  dateHint?: string
}

export const HISTORY_NAVIGATION_EVENT = 'vvp-navigate-history'

export function navigateToGlobalHistory(payload: HistoryDeepLinkPayload): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<HistoryDeepLinkPayload>(HISTORY_NAVIGATION_EVENT, {
      detail: payload,
    }),
  )
}

function parseVNTimestampToEpoch(ts?: string): number {
  if (!ts || typeof ts !== 'string') return Date.now()
  // Format: "31/10/2026 19:05" or "31/10/2026 09:12:08"
  const trimmed = ts.trim()
  if (!trimmed) return Date.now()
  const [datePart, timePart = '12:00'] = trimmed.split(' ')
  const dParts = (datePart || '').split('/')
  if (dParts.length !== 3) return Date.now()
  const day = Number(dParts[0]) || 1
  const month = (Number(dParts[1]) || 1) - 1
  const year = Number(dParts[2]) || 2026
  const tParts = timePart.split(':')
  const hour = Number(tParts[0]) || 0
  const minute = Number(tParts[1]) || 0
  const second = Number(tParts[2]) || 0
  return new Date(year, month, day, hour, minute, second).getTime()
}

function extractDateOnly(ts?: string): string {
  if (!ts || typeof ts !== 'string') return '31/10/2026'
  return ts.trim().split(' ')[0] || '31/10/2026'
}

/**
 * Builds the complete, deterministic, non-duplicated Global History ledger
 * directly from the actual module records across VVP Dashboard.
 */
export function buildAllGlobalHistoryRecords(): GlobalHistoryRecord[] {
  const records: GlobalHistoryRecord[] = []

  // 1. TOPUP RECORDS (from Store Wallet Deposits & Loyalty Main Wallet Topups)
  for (const storeRev of STORE_REVENUE_RECORDS) {
    const deposits = generateStoreWalletDeposits(storeRev)
    for (const dep of deposits) {
      const isFailed = dep.txType === 'failed_deposit'
      const isPromo = dep.txType === 'promo_bonus'
      const status: HistoryUnifiedStatus = isFailed
        ? 'cancelled'
        : 'completed'
      const dateOnly = extractDateOnly(dep.timestamp)

      records.push({
        recordId: dep.txId,
        aliases: [dep.txId],
        category: 'topup',
        categoryLabel: 'Nạp tiền',
        timestamp: dep.timestamp,
        dateOnly,
        sortEpoch: parseVNTimestampToEpoch(dep.timestamp),
        storeId: dep.storeId,
        storeName: dep.storeName,
        region: storeRev.region,
        requiredService: 'loyalty',
        status,
        statusLabel: isFailed
          ? 'Lỗi / Hết hạn QR'
          : isPromo
            ? 'Khuyến mãi nạp ví'
            : 'Thành công',
        sourceSystem:
          dep.channel === 'QR Chuyển khoản ngân hàng'
            ? 'POS Thu ngân'
            : dep.channel === 'Kiosk tự phục vụ'
              ? 'Bootroom'
              : 'POS Thu ngân',
        accountCode: dep.accountCode,
        customerName: dep.customerName,
        topupAmountVND: dep.grossAmountVND,
        channelLabel: dep.channel,
        paymentMethod: dep.channel,
        summaryTitle: `Nạp tiền ví chính • ${dep.customerName} (${dep.accountCode})`,
        summarySubtitle: `${dep.channel} tại ${dep.storeName}`,
        timeline: [
          {
            time: dep.timestamp,
            title: `Khởi tạo yêu cầu nạp tiền qua ${dep.channel}`,
            actor: `${dep.customerName} (${dep.accountCode})`,
            note: `Số tiền yêu cầu: ${dep.grossAmountVND.toLocaleString('vi-VN')} VND`,
            tone: 'cyan',
          },
          {
            time: dep.timestamp,
            title: isFailed ? 'Giao dịch không thành công / Hết hạn QR' : 'Đối soát và cộng số dư ví chính hoàn tất',
            actor: 'Hệ thống VVP Wallet Core',
            note: dep.statusLabel,
            tone: isFailed ? 'orange' : 'cyan',
          },
        ],
        operationalModuleTarget: {
          page: 'revenue',
          label: 'Mở trong Doanh thu tiệm',
        },
      })
    }
  }

  // Also include Loyalty Wallet Transactions (topups, spendings, loyalty point events)
  for (const storeLoy of STORE_LOYALTY_RECORDS.slice(0, 12)) {
    const txs = generateStoreTransactions(storeLoy)
    for (const tx of txs) {
      const dateOnly = extractDateOnly(tx.timestamp)

      if (tx.category === 'Nạp ví') {
        records.push({
          recordId: tx.txCode,
          aliases: [tx.txCode, tx.id],
          category: 'topup',
          categoryLabel: 'Nạp tiền',
          timestamp: tx.timestamp,
          dateOnly,
          sortEpoch: parseVNTimestampToEpoch(tx.timestamp),
          storeId: storeLoy.storeId,
          storeName: storeLoy.storeName,
          region: storeLoy.region,
          requiredService: 'loyalty',
          status: 'completed',
          statusLabel: 'Thành công',
          sourceSystem: 'Bootroom',
          accountCode: tx.accountCode,
          customerName: tx.customerName,
          topupAmountVND: Math.abs(tx.amountVND),
          pointsDelta: tx.pointsDelta,
          channelLabel: 'Quầy thu ngân POS (Bootroom)',
          paymentMethod: 'Tiền mặt / Chuyển khoản QR',
          summaryTitle: `Nạp ví chính ${Math.abs(tx.amountVND).toLocaleString('vi-VN')} đ (+${tx.pointsDelta.toLocaleString('vi-VN')} điểm)`,
          summarySubtitle: `${tx.customerName} (${tx.accountCode}) • ${storeLoy.storeName}`,
          timeline: [
            {
              time: tx.timestamp,
              title: 'Ghi nhận nạp tiền tại quầy POS Bootroom',
              actor: `${tx.customerName} (${tx.accountCode})`,
              note: `Nạp ${Math.abs(tx.amountVND).toLocaleString('vi-VN')} VND vào Ví chính`,
              tone: 'cyan',
            },
            {
              time: tx.timestamp,
              title: 'Tự động cộng điểm thưởng tích lũy Loyalty',
              actor: 'Loyalty Engine',
              note: `Cộng +${tx.pointsDelta.toLocaleString('vi-VN')} điểm vào Ví thưởng`,
              tone: 'cyan',
            },
          ],
          operationalModuleTarget: {
            page: 'loyalty',
            label: 'Mở trong Điểm thưởng',
          },
        })
      } else if (tx.walletType === 'main' && tx.amountVND < 0) {
        // 2. SPENDING RECORDS (Chi tiêu từ Ví chính)
        const isFnb = tx.category === 'Đồ ăn' || tx.category === 'Đồ uống'
        records.push({
          recordId: tx.txCode,
          aliases: [tx.txCode, tx.id],
          category: 'spending',
          categoryLabel: 'Chi tiêu',
          timestamp: tx.timestamp,
          dateOnly,
          sortEpoch: parseVNTimestampToEpoch(tx.timestamp),
          storeId: storeLoy.storeId,
          storeName: storeLoy.storeName,
          region: storeLoy.region,
          requiredService: isFnb ? 'iqr' : 'machine_open',
          status: 'completed',
          statusLabel: 'Hoàn tất',
          sourceSystem: tx.sourceSystem === 'Ordering' ? 'iQR Ordering' : 'Hiển thị Desktop',
          accountCode: tx.accountCode,
          customerName: tx.customerName,
          spendingAmountVND: Math.abs(tx.amountVND),
          pointsDelta: tx.pointsDelta,
          serviceTypeLabel: tx.category,
          paymentMethod: 'Ví chính (VND)',
          summaryTitle: `Chi tiêu ${tx.category} • ${Math.abs(tx.amountVND).toLocaleString('vi-VN')} đ`,
          summarySubtitle: `${tx.customerName} (${tx.accountCode}) • ${storeLoy.storeName}`,
          timeline: [
            {
              time: tx.timestamp,
              title: `Khấu trừ Ví chính cho dịch vụ ${tx.category}`,
              actor: `${tx.customerName} (${tx.accountCode})`,
              note: `Số tiền thanh toán: ${Math.abs(tx.amountVND).toLocaleString('vi-VN')} VND`,
              tone: 'cyan',
            },
            {
              time: tx.timestamp,
              title: 'Cộng điểm thưởng tích lũy sau chi tiêu',
              actor: 'Loyalty Engine',
              note: `+${tx.pointsDelta.toLocaleString('vi-VN')} điểm thưởng`,
              tone: 'cyan',
            },
          ],
          operationalModuleTarget: {
            page: 'loyalty',
            label: 'Mở trong Điểm thưởng',
          },
        })
      }

      // 3. LOYALTY POINT RECORDS (Phát hành, Sử dụng, Điều chỉnh, Hết hạn)
      const isRedeem = tx.pointsDelta < 0
      const loyaltyRecordId = tx.walletType === 'reward' ? tx.txCode : `LPT-${tx.txCode}`
      records.push({
        recordId: loyaltyRecordId,
        aliases:
          tx.walletType === 'reward'
            ? [loyaltyRecordId, tx.txCode, tx.id, `LPT-${tx.txCode}`]
            : [loyaltyRecordId, `LPT-${tx.id}`],
        category: 'loyalty',
        categoryLabel: 'Điểm thưởng',
        timestamp: tx.timestamp,
        dateOnly,
        sortEpoch: parseVNTimestampToEpoch(tx.timestamp) - 1000,
        storeId: storeLoy.storeId,
        storeName: storeLoy.storeName,
        region: storeLoy.region,
        requiredService: 'loyalty',
        status: 'completed',
        statusLabel: isRedeem ? 'Đã đổi điểm' : 'Đã phát hành',
        sourceSystem: 'Loyalty Engine',
        accountCode: tx.accountCode,
        customerName: tx.customerName,
        pointsDelta: tx.pointsDelta,
        pointActionType: isRedeem ? 'Sử dụng' : 'Phát hành',
        serviceTypeLabel: tx.category,
        summaryTitle: `${isRedeem ? 'Sử dụng điểm thưởng' : 'Phát hành điểm thưởng'} (${tx.category})`,
        summarySubtitle: `${tx.customerName} (${tx.accountCode}) • ${storeLoy.storeName}`,
        timeline: [
          {
            time: tx.timestamp,
            title: isRedeem
              ? `Đổi ${Math.abs(tx.pointsDelta).toLocaleString('vi-VN')} điểm cho ${tx.category}`
              : `Tích lũy +${tx.pointsDelta.toLocaleString('vi-VN')} điểm từ giao dịch ${tx.txCode}`,
            actor: `${tx.customerName} (${tx.accountCode})`,
            note: `Nguồn ghi nhận: ${tx.sourceSystem === 'Launcher' ? 'Hiển thị Desktop' : tx.sourceSystem}`,
            tone: isRedeem ? 'orange' : 'cyan',
          },
        ],
        operationalModuleTarget: {
          page: 'loyalty',
          label: 'Mở trong Điểm thưởng',
        },
      })
    }
  }

  // Add explicit Loyalty Point Expiration & Adjustment records for completeness
  records.push(
    {
      recordId: 'LPT-EXP-2026-901',
      aliases: ['LPT-EXP-2026-901'],
      category: 'loyalty',
      categoryLabel: 'Điểm thưởng',
      timestamp: '31/10/2026 00:05',
      dateOnly: '31/10/2026',
      sortEpoch: parseVNTimestampToEpoch('31/10/2026 00:05'),
      storeId: STORE_RECORDS[0].id,
      storeName: STORE_RECORDS[0].name,
      region: STORE_RECORDS[0].region,
      requiredService: 'loyalty',
      status: 'cancelled',
      statusLabel: 'Đã hết hạn',
      sourceSystem: 'Loyalty Engine',
      accountCode: 'KH001236',
      customerName: 'Lê Thị Mai',
      pointsDelta: -1200,
      pointActionType: 'Hết hạn',
      serviceTypeLabel: 'Chu kỳ 180 ngày',
      summaryTitle: 'Thu hồi điểm thưởng hết hạn chu kỳ 180 ngày',
      summarySubtitle: `Lê Thị Mai (KH001236) • ${STORE_RECORDS[0].name}`,
      timeline: [
        {
          time: '31/10/2026 00:05',
          title: 'Tự động quyết toán điểm thưởng quá hạn 180 ngày',
          actor: 'Loyalty Engine Batch',
          note: 'Trừ 1.200 điểm phát hành từ kỳ tháng 04/2026 chưa sử dụng',
          tone: 'orange',
        },
      ],
      operationalModuleTarget: {
        page: 'loyalty',
        label: 'Mở trong Điểm thưởng',
      },
    },
    {
      recordId: 'LPT-ADJ-2026-902',
      aliases: ['LPT-ADJ-2026-902'],
      category: 'loyalty',
      categoryLabel: 'Điểm thưởng',
      timestamp: '30/10/2026 16:20',
      dateOnly: '30/10/2026',
      sortEpoch: parseVNTimestampToEpoch('30/10/2026 16:20'),
      storeId: STORE_RECORDS[1].id,
      storeName: STORE_RECORDS[1].name,
      region: STORE_RECORDS[1].region,
      requiredService: 'loyalty',
      status: 'completed',
      statusLabel: 'Đã điều chỉnh',
      sourceSystem: 'Loyalty Engine',
      accountCode: 'KH001235',
      customerName: 'Trần Hoàng Nam',
      pointsDelta: 1500,
      pointActionType: 'Điều chỉnh',
      serviceTypeLabel: 'Bù điểm sự cố máy trạm',
      summaryTitle: 'Điều chỉnh cộng bù +1.500 điểm thưởng cho hội viên',
      summarySubtitle: `Trần Hoàng Nam (KH001235) • ${STORE_RECORDS[1].name}`,
      timeline: [
        {
          time: '30/10/2026 16:20',
          title: 'Điều chỉnh tăng +1.500 điểm thưởng',
          actor: 'Quản lý ca tại tiệm',
          note: 'Hoàn điểm thiện chí khi chuyển máy trạm trong giờ cao điểm',
          tone: 'cyan',
        },
      ],
      operationalModuleTarget: {
        page: 'loyalty',
        label: 'Mở trong Điểm thưởng',
      },
    },
  )

  // 4. TECHNICAL TICKET RECORDS (from TECHNICAL_TICKETS)
  for (const tk of TECHNICAL_TICKETS) {
    const stMeta = getTicketStatusMeta(tk.status)
    const priMeta = getTicketPriorityMeta(tk.priority)
    const unifiedStatus: HistoryUnifiedStatus =
      tk.status === 'resolved' || tk.status === 'closed'
        ? 'completed'
        : tk.status === 'in_progress' || tk.status === 'accepted'
          ? 'processing'
          : 'pending'

    records.push({
      recordId: tk.ticketId,
      aliases: [tk.ticketId],
      category: 'ticket',
      categoryLabel: 'Ticket kỹ thuật',
      timestamp: tk.createdAt,
      dateOnly: extractDateOnly(tk.createdAt),
      sortEpoch: parseVNTimestampToEpoch(tk.createdAt),
      storeId: tk.storeId,
      storeName: tk.storeName,
      region: tk.region,
      requiredService: 'machine_open',
      status: unifiedStatus,
      statusLabel: stMeta.label,
      sourceSystem: tk.sourceSystems[0] ?? 'VVP Staff',
      deviceCode: tk.deviceCode,
      deviceName: tk.deviceName,
      issueCategoryLabel: tk.categoryLabel,
      priorityLabel: priMeta.label,
      reporterName: `${tk.reporterName} (${tk.reporterRole})`,
      assigneeName: tk.assigneeName,
      slaStatusText: tk.isOverdueSla
        ? `Quá hạn SLA (Mục tiêu ${tk.slaTargetMinutes} phút)`
        : `Trong hạn SLA (${tk.slaTargetMinutes} phút)`,
      evidenceList: tk.evidence.map((ev) => ({
        title: ev.title,
        source: ev.source,
        timestamp: ev.timestamp,
        content: ev.content,
      })),
      summaryTitle: `${tk.categoryLabel}: ${tk.summary}`,
      summarySubtitle: `${tk.storeName} • Máy ${tk.deviceCode} • Người xử lý: ${tk.assigneeName}`,
      timeline: tk.history.map((h) => ({
        time: h.timestamp,
        title: `${h.newStatus}${h.previousStatus ? ` (từ ${h.previousStatus})` : ''}`,
        actor: `${h.actor} (${h.actorRole})`,
        note: h.note,
        tone:
          h.eventType === 'resolved' || h.eventType === 'closed'
            ? 'cyan'
            : h.eventType === 'reopened'
              ? 'orange'
              : 'neutral',
      })),
      operationalModuleTarget: {
        page: 'technical',
        label: 'Mở trong Kỹ thuật để xử lý ticket',
      },
    })
  }

  // 5. CAMPAIGN RECORDS & CAMPAIGN REDEMPTION TRANSACTIONS
  for (const cmp of INITIAL_STORE_CAMPAIGNS) {
    const cmpTime = `${cmp.startDate} 09:00`
    const unifiedStatus: HistoryUnifiedStatus =
      cmp.status === 'running' || cmp.status === 'ended'
        ? 'completed'
        : cmp.status === 'scheduled' || cmp.status === 'draft'
          ? 'pending'
          : 'cancelled'

    records.push({
      recordId: cmp.campaignCode,
      aliases: [cmp.campaignCode, cmp.campaignId, `CMP-EVT-${cmp.campaignCode}`],
      category: 'campaign',
      categoryLabel: 'Chiến dịch',
      timestamp: cmpTime,
      dateOnly: cmp.startDate,
      sortEpoch: parseVNTimestampToEpoch(cmpTime),
      storeId: cmp.storeId,
      storeName: cmp.storeName,
      region: cmp.region,
      requiredService: 'loyalty',
      status: unifiedStatus,
      statusLabel: cmp.statusLabel,
      sourceSystem: 'Hiển thị Desktop',
      campaignId: cmp.campaignId,
      campaignCode: cmp.campaignCode,
      campaignName: cmp.campaignName,
      campaignTypeLabel: cmp.campaignTypeLabel,
      campaignActionLabel:
        cmp.status === 'running'
          ? 'Kích hoạt & Phân phối ưu đãi'
          : cmp.status === 'ended'
            ? 'Hoàn tất chiến dịch'
            : cmp.statusLabel,
      actorName: 'Quản lý chiến dịch tiệm',
      spendingAmountVND: cmp.attributedTotalRevenueVND > 0 ? cmp.attributedTotalRevenueVND : undefined,
      pointsDelta: cmp.pointsRedeemed ? -cmp.pointsRedeemed : undefined,
      summaryTitle: `${cmp.campaignName} (${cmp.campaignTypeLabel})`,
      summarySubtitle: `${cmp.storeName} • Kỳ áp dụng: ${cmp.periodDisplay} • ${cmp.offersRedeemed.toLocaleString('vi-VN')} lượt sử dụng`,
      timeline: [
        {
          time: `${cmp.startDate} 08:30`,
          title: 'Khởi tạo và cấu hình điều kiện chiến dịch',
          actor: 'Quản lý tiệm',
          note: cmp.configSummary,
          tone: 'cyan',
        },
        {
          time: cmpTime,
          title: `Trạng thái chiến dịch: ${cmp.statusLabel}`,
          actor: 'Hệ thống Hiển thị Desktop & POS',
          note: `Tiếp cận ${cmp.reachedDevices}/${cmp.eligibleDevices} máy • ${cmp.impressions.toLocaleString('vi-VN')} lượt hiển thị • ${cmp.offersRedeemed.toLocaleString('vi-VN')} lượt đổi ưu đãi`,
          tone: cmp.status === 'cancelled' || cmp.status === 'paused' ? 'orange' : 'cyan',
        },
      ],
      operationalModuleTarget: {
        page: 'campaigns',
        label: 'Mở trong Chiến dịch',
      },
    })

    // Linked redemption transactions for this campaign
    const linkedTxs = generateCampaignTransactions(cmp)
    for (const ltx of linkedTxs) {
      records.push({
        recordId: ltx.txId,
        aliases: [ltx.txId, ltx.redemptionId],
        category: 'campaign',
        categoryLabel: 'Chiến dịch',
        timestamp: ltx.timestamp,
        dateOnly: extractDateOnly(ltx.timestamp),
        sortEpoch: parseVNTimestampToEpoch(ltx.timestamp),
        storeId: ltx.storeId,
        storeName: ltx.storeName,
        region: cmp.region,
        requiredService: 'loyalty',
        status: 'completed',
        statusLabel: 'Đã áp dụng ưu đãi',
        sourceSystem: 'Hiển thị Desktop',
        accountCode: ltx.accountCode,
        customerName: ltx.customerName,
        deviceCode: ltx.deviceCode,
        campaignId: cmp.campaignId,
        campaignCode: cmp.campaignCode,
        campaignName: cmp.campaignName,
        campaignTypeLabel: cmp.campaignTypeLabel,
        campaignActionLabel: `Áp dụng mã ${ltx.redemptionId} (${ltx.serviceType})`,
        actorName: `${ltx.customerName} (${ltx.accountCode})`,
        spendingAmountVND: ltx.verifiedRevenueVND > 0 ? ltx.verifiedRevenueVND : undefined,
        pointsDelta: ltx.pointsConsumed > 0 ? -ltx.pointsConsumed : undefined,
        summaryTitle: `Sử dụng ưu đãi chiến dịch • ${cmp.campaignName}`,
        summarySubtitle: `${ltx.customerName} (${ltx.accountCode}) tại máy ${ltx.deviceCode} • ${ltx.storeName}`,
        timeline: [
          {
            time: ltx.timestamp,
            title: `Nhận và kích hoạt mã ưu đãi ${ltx.redemptionId}`,
            actor: `${ltx.customerName} (${ltx.accountCode})`,
            note: `Chiến dịch: ${cmp.campaignName} (${cmp.campaignCode}) tại máy ${ltx.deviceCode}`,
            tone: 'cyan',
          },
          {
            time: ltx.timestamp,
            title: 'Xác thực giao dịch phát sinh tại POS / Hiển thị Desktop',
            actor: 'VVP Campaign Attribution',
            note:
              ltx.verifiedRevenueVND > 0
                ? `Doanh thu thực phát sinh: ${ltx.verifiedRevenueVND.toLocaleString('vi-VN')} VND`
                : `Đổi ${ltx.pointsConsumed.toLocaleString('vi-VN')} điểm thưởng`,
            tone: 'cyan',
          },
        ],
        operationalModuleTarget: {
          page: 'campaigns',
          label: 'Mở trong Chiến dịch',
        },
      })
    }
  }

  // 6. F&B ORDER RECORDS (from Store FnB Orders)
  for (const storeRev of STORE_REVENUE_RECORDS) {
    const fnbOrders = generateStoreFnBOrders(storeRev)
    for (const ord of fnbOrders) {
      const unifiedStatus: HistoryUnifiedStatus =
        ord.orderStatus === 'completed'
          ? 'completed'
          : ord.orderStatus === 'cancelled' || ord.orderStatus === 'refunded'
            ? 'cancelled'
            : 'processing'

      const statusLabel =
        ord.orderStatus === 'completed'
          ? 'Hoàn tất giao tại máy'
          : ord.orderStatus === 'cancelled'
            ? 'Đã hủy đơn'
            : 'Đã hoàn tiền'

      records.push({
        recordId: ord.orderId,
        aliases: [ord.orderId],
        category: 'fnb_order',
        categoryLabel: 'Đơn hàng F&B',
        timestamp: ord.createdAt,
        dateOnly: extractDateOnly(ord.createdAt),
        sortEpoch: parseVNTimestampToEpoch(ord.createdAt),
        storeId: ord.storeId,
        storeName: ord.storeName,
        region: storeRev.region,
        requiredService: 'iqr',
        status: unifiedStatus,
        statusLabel,
        sourceSystem: 'iQR Ordering',
        accountCode: ord.accountCode,
        customerName: ord.customerName,
        deviceCode: ord.deviceCode,
        fnbItemsSummary: ord.itemsSummary,
        isCombo: ord.isCombo,
        spendingAmountVND: ord.grossAmountVND,
        paymentMethod: 'iQR Ví chính / Quầy bếp',
        summaryTitle: `Đơn F&B ${ord.orderId} • ${ord.itemsSummary}`,
        summarySubtitle: `${ord.storeName} • Giao tại máy ${ord.deviceCode} • Khách: ${ord.customerName}`,
        timeline: [
          {
            time: ord.createdAt,
            title: `Đặt món qua mã iQR tại máy ${ord.deviceCode}`,
            actor: `${ord.customerName} (${ord.accountCode})`,
            note: `Chi tiết món: ${ord.itemsSummary} (${ord.grossAmountVND.toLocaleString('vi-VN')} VND)`,
            tone: 'cyan',
          },
          {
            time: ord.createdAt,
            title: statusLabel,
            actor: 'Bếp & Thu ngân F&B tại tiệm',
            note:
              ord.orderStatus === 'completed'
                ? `Ghi nhận doanh thu F&B thực thu: ${ord.netRevenueVND.toLocaleString('vi-VN')} VND`
                : 'Đơn hủy/hoàn tiền được loại trừ khỏi doanh thu F&B thực tế',
            tone: ord.orderStatus === 'completed' ? 'cyan' : 'orange',
          },
        ],
        operationalModuleTarget: {
          page: 'fnb',
          label: 'Mở trong Dịch vụ F&B',
        },
      })
    }
  }

  // 7. STORE GAMING SPENDING & SESSION RECORDS (from Store Gaming Sessions & Game Catalog)
  const sampleTitles = ['League of Legends', 'Valorant', 'Counter-Strike 2', 'FC Online', 'Delta Force', 'PUBG PC']
  for (const storeRev of STORE_REVENUE_RECORDS) {
    const sessions = generateStoreGamingSessions(storeRev)
    sessions.forEach((ses, sIdx) => {
      const isPaid = ses.billingStatus === 'valid_paid'
      const unifiedStatus: HistoryUnifiedStatus = 'completed'
      const statusLabel = isPaid ? 'Hoàn tất thu phí' : 'Giờ chơi tặng KM (0đ)'
      const gameName = sampleTitles[sIdx % sampleTitles.length]
      const dateOnly = extractDateOnly(ses.startTime)
      const spendId = isPaid ? `SPD-${ses.sessionId}` : ses.sessionId
      const altDevCode = `PC-${String(sIdx + 7).padStart(2, '0')}`

      records.push({
        recordId: spendId,
        aliases: [
          spendId,
          ses.sessionId,
          `SPD-${ses.sessionId}`,
          `${storeRev.storeId}-${ses.deviceCode}`,
          `${storeRev.storeId}-${altDevCode}`,
          ses.deviceCode,
        ],
        category: 'spending',
        categoryLabel: 'Chi tiêu',
        timestamp: ses.startTime,
        dateOnly,
        sortEpoch: parseVNTimestampToEpoch(ses.startTime) - sIdx * 300,
        storeId: ses.storeId,
        storeName: ses.storeName,
        region: storeRev.region,
        requiredService: 'machine_open',
        status: unifiedStatus,
        statusLabel,
        sourceSystem: 'POS Thu ngân',
        accountCode: ses.accountCode,
        customerName: ses.customerName,
        deviceCode: ses.deviceCode,
        zoneName: ses.zone,
        sessionEventLabel: isPaid ? 'Phiên chơi hoàn tất (Có thu phí)' : 'Phiên giờ chơi tặng KM',
        spendingAmountVND: ses.billedAmountVND,
        serviceTypeLabel: `Giờ chơi máy ${ses.deviceCode} (${ses.zone})`,
        paymentMethod: isPaid ? ses.paymentMethod : 'Giờ chơi tặng KM (0đ)',
        durationMinutes: ses.durationMinutes,
        gameTitle: gameName,
        summaryTitle: isPaid
          ? `Chi tiêu giờ máy ${ses.deviceCode} • ${ses.billedAmountVND.toLocaleString('vi-VN')} đ`
          : `Phiên giờ máy KM ${ses.deviceCode} (${ses.zone}) • 0 đ`,
        summarySubtitle: `${ses.customerName} (${ses.accountCode}) • ${ses.storeName} (${ses.durationMinutes} phút)`,
        timeline: [
          {
            time: ses.startTime,
            title: `Mở phiên và xác thực tài khoản tại máy ${ses.deviceCode}`,
            actor: `${ses.customerName} (${ses.accountCode})`,
            note: `Khu vực: ${ses.zone} • Hình thức: ${ses.paymentMethod} • Trải nghiệm: ${gameName}`,
            tone: 'cyan',
          },
          {
            time: ses.startTime,
            title: 'Quyết toán chi tiêu giờ máy thực tế',
            actor: 'POS Thu ngân & Bootroom',
            note: `Thời lượng: ${ses.durationMinutes} phút • Thực thu: ${ses.billedAmountVND.toLocaleString('vi-VN')} VND`,
            tone: 'cyan',
          },
        ],
        operationalModuleTarget: {
          page: 'revenue',
          label: 'Mở trong Doanh thu tiệm',
        },
      })
    })
  }

  // 7C. Game-specific play session records from GAME_CATALOG (so clicking any play session in Game/App opens exact session)
  const gameSessionCustomers = [
    { code: 'KH001234', name: 'Nguyễn Minh Quân', device: 'MAY-008', zone: 'Zone Pro 240Hz' },
    { code: 'KH001235', name: 'Trần Hoàng Nam', device: 'MAY-015', zone: 'Zone Esports VIP' },
    { code: 'KH001238', name: 'Phạm Quốc Bảo', device: 'MAY-022', zone: 'Zone FPS 360Hz' },
  ]
  GAME_CATALOG.forEach((game, gIdx) => {
    gameSessionCustomers.forEach((cust, cIdx) => {
      const storeObj = STORE_RECORDS[(gIdx + cIdx) % 5]
      const gSesId = `GSES-${game.id}-${cIdx + 1}`
      const dur = Math.max(45, game.avgSessionMinutes + (cIdx - 1) * 20)
      const fee = Math.round((dur / 60) * 18000)
      const hour = 19 - cIdx * 2
      const min = 15 + ((gIdx * 7) % 40)
      const ts = `31/10/2026 ${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`

      records.push({
        recordId: gSesId,
        aliases: [gSesId, game.id, game.name],
        category: 'spending',
        categoryLabel: 'Chi tiêu',
        timestamp: ts,
        dateOnly: '31/10/2026',
        sortEpoch: parseVNTimestampToEpoch(ts) - gIdx * 1000,
        storeId: storeObj.id,
        storeName: storeObj.name,
        region: storeObj.region,
        requiredService: 'machine_open',
        status: cIdx === 0 ? 'processing' : 'completed',
        statusLabel: cIdx === 0 ? 'Đang chơi' : 'Phiên hoàn tất',
        sourceSystem: 'Hiển thị Desktop',
        accountCode: cust.code,
        customerName: cust.name,
        deviceCode: cust.device,
        zoneName: cust.zone,
        sessionEventLabel: cIdx === 0 ? 'Đang trải nghiệm game' : 'Hoàn tất phiên chơi game',
        serviceTypeLabel: `Giờ chơi (${game.name})`,
        durationMinutes: dur,
        gameTitle: game.name,
        hardwareSpec: 'i7-14700KF • RTX 4070 Super • 32GB DDR5 • Màn 240Hz',
        spendingAmountVND: fee,
        paymentMethod: 'Trừ Ví chính tự động',
        summaryTitle: `Chi tiêu phiên chơi ${game.name} • Máy ${cust.device} (${dur} phút)`,
        summarySubtitle: `${storeObj.name} • Hội viên: ${cust.name} (${cust.code})`,
        timeline: [
          {
            time: ts,
            title: `Khởi chạy ${game.name} từ VVP Launcher (Hiển thị Desktop)`,
            actor: `${cust.name} (${cust.code})`,
            note: `Máy trạm ${cust.device} (${cust.zone}) tại ${storeObj.name}`,
            tone: 'cyan',
          },
          {
            time: ts,
            title:
              cIdx === 0
                ? `Đang ghi nhận phiên chơi hợp lệ (${dur} phút)`
                : `Đóng tiến trình game & đồng bộ thời lượng (${dur} phút)`,
            actor: 'Bootroom & Hiển thị Desktop Telemetry',
            note: `Nhà phát hành: ${game.publisher} • Thể loại: ${game.categoryLabel} • Chi phí giờ máy: ${fee.toLocaleString('vi-VN')} VND`,
            tone: 'cyan',
          },
        ],
        operationalModuleTarget: {
          page: 'games',
          label: 'Mở trong Game & Ứng dụng',
        },
      })
    })
  })

  // 8. ADMIN & PERMISSION AUDIT LOGS (Dynamically loaded from Owner Settings storage)
  const auditLogs = loadAuditLogs()
  for (const log of auditLogs) {
    const firstStoreName = log.affectedStores[0] ?? STORE_RECORDS[0].name
    const matchedStore =
      STORE_RECORDS.find((s) => firstStoreName.includes(s.name) || s.name.includes(firstStoreName)) ??
      STORE_RECORDS[0]

    records.push({
      recordId: log.id,
      aliases: [log.id, log.targetShopOwnerId, log.walletAddress],
      category: 'admin_audit',
      categoryLabel: 'Quản trị & phân quyền',
      timestamp: log.timestamp,
      dateOnly: extractDateOnly(log.timestamp),
      sortEpoch: parseVNTimestampToEpoch(log.timestamp),
      storeId: matchedStore.id,
      storeName: log.affectedStores.join(', '),
      region: matchedStore.region,
      requiredService: 'admin',
      status: log.status === 'Thành công' ? 'completed' : 'cancelled',
      statusLabel: log.status,
      sourceSystem: 'VVP IAM',
      targetShopOwnerId: log.targetShopOwnerId,
      targetShopOwnerName: log.targetShopOwnerName,
      walletAddress: log.walletAddress,
      actorName: `${log.actorName} (${log.actorRole})`,
      permissionsBefore: log.beforeValue,
      permissionsAfter: log.afterValue,
      authMethod: log.method,
       serviceTypeLabel: log.servicesChangedSummary,
      summaryTitle: `${log.servicesChangedSummary} • ${log.targetShopOwnerName}`,
      summarySubtitle: `Ví: ${shortenWalletAddress(log.walletAddress)} • Phương thức: ${log.method}`,
      timeline: [
        {
          time: log.timestamp,
          title: `Xác thực thao tác phân quyền (${log.method})`,
          actor: `${log.actorName} (${log.actorRole})`,
          note: `Tài khoản đích: ${log.targetShopOwnerName} (${shortenWalletAddress(log.walletAddress)})`,
          tone: 'cyan',
        },
        {
          time: log.timestamp,
          title: 'Cập nhật cấu hình quyền dịch vụ theo tiệm',
          actor: 'VVP Access Control Engine',
          note: `Trước: ${log.beforeValue} → Sau: ${log.afterValue}`,
          tone: log.status === 'Thành công' ? 'cyan' : 'orange',
        },
      ],
      operationalModuleTarget: {
        page: 'settings',
        label: 'Mở trong Cài đặt & Phân quyền',
      },
    })
  }

  return records.sort((a, b) => b.sortEpoch - a.sortEpoch)
}

/**
 * Validates whether the current viewer (Root or Shop Owner) has permission
 * to view a specific GlobalHistoryRecord based on Role + Shop ID + Service Permission.
 */
export function canViewerAccessHistoryRecord(
  record: GlobalHistoryRecord,
  access: ComputedDashboardAccess,
): { allowed: boolean; reason?: string } {
  if (access.viewerMode === 'vvp_owner') {
    return { allowed: true }
  }

  const owner = access.activeShopOwner
  if (!owner || owner.status === 'locked') {
    return {
      allowed: false,
      reason: 'Tài khoản Shop Owner hiện đang bị khóa quyền truy cập.',
    }
  }

  if (record.category === 'admin_audit') {
    if (record.targetShopOwnerId === owner.id) {
      return { allowed: true }
    }
    return {
      allowed: false,
      reason: 'Shop Owner chỉ được xem lịch sử phân quyền của chính tài khoản mình.',
    }
  }

  if (!owner.assignedStoreIds.includes(record.storeId)) {
    return {
      allowed: false,
      reason: `Bạn không có quyền truy cập dữ liệu của tiệm "${record.storeName}".`,
    }
  }

  const storePerm = owner.storePermissions[record.storeId]
  if (!storePerm) {
    return {
      allowed: false,
      reason: `Tiệm "${record.storeName}" chưa được cấu hình quyền dịch vụ cho tài khoản của bạn.`,
    }
  }

  if (record.requiredService === 'machine_open' && !storePerm.machine_open) {
    return {
      allowed: false,
      reason: `Tiệm "${record.storeName}" chưa được cấp quyền dịch vụ Mở máy.`,
    }
  }
  if (record.requiredService === 'iqr' && !storePerm.iqr) {
    return {
      allowed: false,
      reason: `Tiệm "${record.storeName}" chưa được cấp quyền dịch vụ iQR (F&B).`,
    }
  }
  if (record.requiredService === 'loyalty' && !storePerm.loyalty) {
    return {
      allowed: false,
      reason: `Tiệm "${record.storeName}" chưa được cấp quyền dịch vụ Loyalty.`,
    }
  }

  return { allowed: true }
}

/**
 * Checks if a record's date falls within the active GlobalAnalyticsFilterState timeframe.
 */
export function isRecordInGlobalTimeframe(
  record: GlobalHistoryRecord,
  filter: GlobalAnalyticsFilterState,
): boolean {
  if (filter.timeframe === 'all') return true

  // Reference current date in VVP dataset: 31/10/2026 (and 30/10/2026 for recent today/24h operational records)
  if (filter.timeframe === 'today') {
    return record.dateOnly === '31/10/2026' || record.dateOnly === '30/10/2026'
  }

  const parts = record.dateOnly.split('/')
  if (parts.length !== 3) return true
  const day = Number(parts[0]) || 1
  const month = Number(parts[1]) || 10
  const year = Number(parts[2]) || 2026

  if (filter.timeframe === '7d') {
    return year === 2026 && month === 10 && day >= 24 && day <= 31
  }
  if (filter.timeframe === '30d') {
    return year === 2026 && month === 10 && day >= 1 && day <= 31
  }
  if (filter.timeframe === 'custom') {
    const recIso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    if (filter.customDate.mode === 'single') {
      return recIso === filter.customDate.singleDate
    }
    return recIso >= filter.customDate.startDate && recIso <= filter.customDate.endDate
  }
  return true
}
