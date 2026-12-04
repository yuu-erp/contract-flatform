import { STORE_RECORDS } from './growth-mock-data'

export type VvpServiceKey = 'machine_open' | 'iqr' | 'loyalty'

export type OwnerSettingsTabKey =
  | 'shop-owners'
  | 'wallets'
  | 'service-permissions'
  | 'store-configs'
  | 'audit-logs'

export interface StoreServiceEnablement {
  storeId: string
  storeName: string
  region: string
  machine_open: boolean
  iqr: boolean
  loyalty: boolean
  settlementWalletAddress: string
  updatedAt: string
}

export interface ShopOwnerAccount {
  id: string
  code: string
  fullName: string
  email: string
  phone: string
  status: 'active' | 'locked' | 'pending_wallet'
  accountWalletAddress: string
  walletNetwork: 'VVP Mainnet (EVM)' | 'Metanode Chain'
  walletSignatureVerified: boolean
  lastVerifiedNonce?: string
  assignedStoreIds: string[]
  storePermissions: Record<
    string,
    {
      machine_open: boolean
      iqr: boolean
      loyalty: boolean
    }
  >
  createdAt: string
  updatedAt: string
}

export interface StoreWalletLinkRecord {
  id: string
  storeId: string
  storeName: string
  region: string
  shopOwnerId: string
  shopOwnerName: string
  accountWalletAddress: string
  storeSettlementWalletAddress: string
  network: 'VVP Mainnet (EVM)' | 'Metanode Chain'
  reconciliationStatus: 'verified' | 'pending_confirmation' | 'unlinked'
  lastReconciledAt: string
}

export interface PermissionAuditLogRecord {
  id: string
  timestamp: string
  actorName: string
  actorRole: 'VVP Owner'
  targetShopOwnerId: string
  targetShopOwnerName: string
  walletAddress: string
  affectedStores: string[]
  servicesChangedSummary: string
  beforeValue: string
  afterValue: string
  method: 'QR' | 'Thủ công'
  status: 'Thành công' | 'Từ chối'
}

export interface WalletVerificationResult {
  rawInput: string
  extractedAddress: string
  shortAddress: string
  hadExtraPaymentPayload: boolean
  ignoredPayloadNote: string | null
  isValidFormat: boolean
  isSupportedNetwork: boolean
  networkName: 'VVP Mainnet (EVM)' | 'Metanode Chain' | 'Không xác định'
  registrationStatus: 'registered' | 'unregistered'
  linkedShopOwner: ShopOwnerAccount | null
  linkedStoreSettlement: StoreWalletLinkRecord | null
  hasConflict: boolean
  conflictMessage: string | null
}

export type DashboardPageKey =
  | 'overview'
  | 'growth'
  | 'loyalty'
  | 'revenue'
  | 'campaigns'
  | 'games'
  | 'fnb'
  | 'technical'
  | 'history'
  | 'settings'

export interface ComputedDashboardAccess {
  viewerMode: 'vvp_owner' | 'shop_owner'
  activeShopOwner: ShopOwnerAccount | null
  allowedStoreIds: string[]
  effectiveServices: {
    machine_open: boolean
    iqr: boolean
    loyalty: boolean
  }
  storesByService: {
    machine_open: string[]
    iqr: string[]
    loyalty: string[]
  }
  allowedNavSectionIds: string[]
  allowedPages: DashboardPageKey[]
  summaryLabel: string
}

const STORAGE_KEY_SHOP_OWNERS = 'vvp_owner_settings_shop_owners_v1'
const STORAGE_KEY_STORE_WALLETS = 'vvp_owner_settings_store_wallets_v1'
const STORAGE_KEY_AUDIT_LOGS = 'vvp_owner_settings_audit_logs_v1'
const STORAGE_KEY_VIEWER_SESSION = 'vvp_owner_settings_viewer_session_v1'

export interface ViewerSessionState {
  mode: 'vvp_owner' | 'shop_owner'
  shopOwnerId: string
}

export const SERVICE_META: Record<
  VvpServiceKey,
  {
    key: VvpServiceKey
    label: string
    shortLabel: string
    description: string
    modulesText: string
  }
> = {
  machine_open: {
    key: 'machine_open',
    label: 'Mở máy (Bootroom & Gaming)',
    shortLabel: 'Mở máy',
    description: 'Quản lý máy trạm, phiên chơi, tỷ lệ lấp đầy, Game/App và kỹ thuật máy',
    modulesText: 'Tổng quan (Máy), Tăng trưởng, Game & Ứng dụng, Kỹ thuật',
  },
  iqr: {
    key: 'iqr',
    label: 'iQR (Đặt món & F&B tại máy)',
    shortLabel: 'iQR',
    description: 'Đặt đồ ăn/thức uống qua mã iQR tại máy, doanh thu ăn uống và thương hiệu F&B',
    modulesText: 'Tổng quan iQR, Doanh thu ăn uống (Doanh thu tiệm & Dịch vụ F&B)',
  },
  loyalty: {
    key: 'loyalty',
    label: 'Loyalty (Ví thành viên & Điểm thưởng)',
    shortLabel: 'Loyalty',
    description: 'Tích điểm, đổi điểm thưởng, ví chính/ví thưởng và chiến dịch ưu đãi hội viên',
    modulesText: 'Tổng quan Loyalty, Điểm thưởng, Chiến dịch',
  },
}

export const INITIAL_SHOP_OWNERS: ShopOwnerAccount[] = [
  {
    id: 'so-001',
    code: 'SO-2026-001',
    fullName: 'Trần Minh Quân',
    email: 'quan.tran@gamezone-vvp.vn',
    phone: '0903 881 245',
    status: 'active',
    accountWalletAddress: '0x71C95911E9a5D330f4D621842EC243EE134389A2',
    walletNetwork: 'VVP Mainnet (EVM)',
    walletSignatureVerified: true,
    lastVerifiedNonce: 'VVP-NONCE-98412A',
    assignedStoreIds: ['store-1', 'store-2', 'store-3'],
    storePermissions: {
      // Exact multi-store example from specification:
      // Tiệm A (Game Zone Nguyễn Huệ): Mở máy + iQR + Loyalty
      'store-1': {
        machine_open: true,
        iqr: true,
        loyalty: true,
      },
      // Tiệm B (Cyber Hub Quận 1): iQR + Loyalty (không có Mở máy)
      'store-2': {
        machine_open: false,
        iqr: true,
        loyalty: true,
      },
      // Tiệm C (Play Garden Thảo Điền): Mở máy + Loyalty (hoặc Chỉ Mở máy)
      'store-3': {
        machine_open: true,
        iqr: false,
        loyalty: true,
      },
    },
    createdAt: '05/08/2026 09:15',
    updatedAt: '30/10/2026 14:20',
  },
  {
    id: 'so-002',
    code: 'SO-2026-002',
    fullName: 'Nguyễn Đức Anh',
    email: 'ducanh.nguyen@vvpgaming.vn',
    phone: '0918 442 910',
    status: 'active',
    accountWalletAddress: '0x3F8C29B48102A6E1C92045F7D8E1A55B9012C4E8',
    walletNetwork: 'VVP Mainnet (EVM)',
    walletSignatureVerified: true,
    lastVerifiedNonce: 'VVP-NONCE-44109B',
    assignedStoreIds: ['store-4', 'store-7'],
    storePermissions: {
      'store-4': {
        machine_open: true,
        iqr: true,
        loyalty: false,
      },
      'store-7': {
        machine_open: true,
        iqr: false,
        loyalty: false,
      },
    },
    createdAt: '14/08/2026 11:00',
    updatedAt: '29/10/2026 17:45',
  },
  {
    id: 'so-003',
    code: 'SO-2026-003',
    fullName: 'Võ Thị Thanh Thảo',
    email: 'thao.vo@cyberworld-dn.vn',
    phone: '0989 612 330',
    status: 'active',
    accountWalletAddress: '0x9A4E77D12C5089B1E4F83021C7A290D188B4E619',
    walletNetwork: 'VVP Mainnet (EVM)',
    walletSignatureVerified: true,
    lastVerifiedNonce: 'VVP-NONCE-77231C',
    assignedStoreIds: ['store-5'],
    storePermissions: {
      'store-5': {
        machine_open: false,
        iqr: false,
        loyalty: true,
      },
    },
    createdAt: '02/09/2026 15:30',
    updatedAt: '28/10/2026 10:12',
  },
  {
    id: 'so-004',
    code: 'SO-2026-004',
    fullName: 'Đặng Hoàng Phúc',
    email: 'phuc.dang@haiphongesports.vn',
    phone: '0935 709 118',
    status: 'pending_wallet',
    accountWalletAddress: '0x5B2D90A84F113C77E2084A99D1E6320F48A17C22',
    walletNetwork: 'VVP Mainnet (EVM)',
    walletSignatureVerified: false,
    assignedStoreIds: ['store-6', 'store-8'],
    storePermissions: {
      'store-6': {
        machine_open: false,
        iqr: true,
        loyalty: false,
      },
      'store-8': {
        machine_open: true,
        iqr: true,
        loyalty: true,
      },
    },
    createdAt: '19/09/2026 08:40',
    updatedAt: '27/10/2026 16:05',
  },
]

export const INITIAL_STORE_WALLET_LINKS: StoreWalletLinkRecord[] = [
  {
    id: 'sw-001',
    storeId: 'store-1',
    storeName: 'Game Zone Nguyễn Huệ',
    region: 'TP. Hồ Chí Minh',
    shopOwnerId: 'so-001',
    shopOwnerName: 'Trần Minh Quân',
    accountWalletAddress: '0x71C95911E9a5D330f4D621842EC243EE134389A2',
    storeSettlementWalletAddress: '0x88A1E409C2117B54D9013E66F2C8190A44B7D101',
    network: 'VVP Mainnet (EVM)',
    reconciliationStatus: 'verified',
    lastReconciledAt: '30/10/2026 14:00',
  },
  {
    id: 'sw-002',
    storeId: 'store-2',
    storeName: 'Cyber Hub Quận 1',
    region: 'TP. Hồ Chí Minh',
    shopOwnerId: 'so-001',
    shopOwnerName: 'Trần Minh Quân',
    accountWalletAddress: '0x71C95911E9a5D330f4D621842EC243EE134389A2',
    storeSettlementWalletAddress: '0x88A1E409C2117B54D9013E66F2C8190A44B7D102',
    network: 'VVP Mainnet (EVM)',
    reconciliationStatus: 'verified',
    lastReconciledAt: '30/10/2026 13:30',
  },
  {
    id: 'sw-003',
    storeId: 'store-3',
    storeName: 'Play Garden Thảo Điền',
    region: 'TP. Thủ Đức',
    shopOwnerId: 'so-001',
    shopOwnerName: 'Trần Minh Quân',
    accountWalletAddress: '0x71C95911E9a5D330f4D621842EC243EE134389A2',
    storeSettlementWalletAddress: '0x88A1E409C2117B54D9013E66F2C8190A44B7D103',
    network: 'VVP Mainnet (EVM)',
    reconciliationStatus: 'verified',
    lastReconciledAt: '30/10/2026 12:15',
  },
  {
    id: 'sw-004',
    storeId: 'store-4',
    storeName: 'VVP Gaming Center Cầu Giấy',
    region: 'Hà Nội',
    shopOwnerId: 'so-002',
    shopOwnerName: 'Nguyễn Đức Anh',
    accountWalletAddress: '0x3F8C29B48102A6E1C92045F7D8E1A55B9012C4E8',
    storeSettlementWalletAddress: '0x91B2C308D4128F65E0124A77B3D9201C55E8F204',
    network: 'VVP Mainnet (EVM)',
    reconciliationStatus: 'verified',
    lastReconciledAt: '29/10/2026 18:00',
  },
  {
    id: 'sw-005',
    storeId: 'store-5',
    storeName: 'Cyber World Đà Nẵng',
    region: 'Đà Nẵng',
    shopOwnerId: 'so-003',
    shopOwnerName: 'Võ Thị Thanh Thảo',
    accountWalletAddress: '0x9A4E77D12C5089B1E4F83021C7A290D188B4E619',
    storeSettlementWalletAddress: '0x64D9A102E5319C76F1235B88C4E0312D66F9A305',
    network: 'VVP Mainnet (EVM)',
    reconciliationStatus: 'verified',
    lastReconciledAt: '28/10/2026 11:20',
  },
  {
    id: 'sw-006',
    storeId: 'store-6',
    storeName: 'Hải Phòng Esports Arena',
    region: 'Hải Phòng',
    shopOwnerId: 'so-004',
    shopOwnerName: 'Đặng Hoàng Phúc',
    accountWalletAddress: '0x5B2D90A84F113C77E2084A99D1E6320F48A17C22',
    storeSettlementWalletAddress: '0x72E0B213F6420D87A2346C99D5F1423E77A0B406',
    network: 'VVP Mainnet (EVM)',
    reconciliationStatus: 'pending_confirmation',
    lastReconciledAt: '27/10/2026 16:05',
  },
]

export const INITIAL_AUDIT_LOGS: PermissionAuditLogRecord[] = [
  {
    id: 'AUD-2026-1089',
    timestamp: '30/10/2026 14:20:15',
    actorName: 'Nguyễn Văn A',
    actorRole: 'VVP Owner',
    targetShopOwnerId: 'so-001',
    targetShopOwnerName: 'Trần Minh Quân',
    walletAddress: '0x71C95911E9a5D330f4D621842EC243EE134389A2',
    affectedStores: ['Game Zone Nguyễn Huệ', 'Cyber Hub Quận 1', 'Play Garden Thảo Điền'],
    servicesChangedSummary:
      'Cập nhật phân quyền dịch vụ theo từng tiệm (Game Zone Nguyễn Huệ: Đủ 3 dịch vụ; Cyber Hub Quận 1: iQR + Loyalty; Play Garden Thảo Điền: Mở máy + Loyalty)',
    beforeValue: 'Game Zone Nguyễn Huệ [Mở máy, iQR]; Cyber Hub Quận 1 [iQR]',
    afterValue:
      'Game Zone Nguyễn Huệ [Mở máy, iQR, Loyalty]; Cyber Hub Quận 1 [iQR, Loyalty]; Play Garden Thảo Điền [Mở máy, Loyalty]',
    method: 'QR',
    status: 'Thành công',
  },
  {
    id: 'AUD-2026-1088',
    timestamp: '29/10/2026 17:45:02',
    actorName: 'Nguyễn Văn A',
    actorRole: 'VVP Owner',
    targetShopOwnerId: 'so-002',
    targetShopOwnerName: 'Nguyễn Đức Anh',
    walletAddress: '0x3F8C29B48102A6E1C92045F7D8E1A55B9012C4E8',
    affectedStores: ['VVP Gaming Center Cầu Giấy'],
    servicesChangedSummary: 'Cấp quyền Mở máy + iQR và xác thực liên kết ví tiệm',
    beforeValue: 'VVP Gaming Center Cầu Giấy [Chỉ Mở máy]',
    afterValue: 'VVP Gaming Center Cầu Giấy [Mở máy, iQR]',
    method: 'QR',
    status: 'Thành công',
  },
  {
    id: 'AUD-2026-1087',
    timestamp: '28/10/2026 10:12:40',
    actorName: 'Nguyễn Văn A',
    actorRole: 'VVP Owner',
    targetShopOwnerId: 'so-003',
    targetShopOwnerName: 'Võ Thị Thanh Thảo',
    walletAddress: '0x9A4E77D12C5089B1E4F83021C7A290D188B4E619',
    affectedStores: ['Cyber World Đà Nẵng'],
    servicesChangedSummary: 'Thu hồi dịch vụ Mở máy, giữ nguyên dịch vụ Loyalty',
    beforeValue: 'Cyber World Đà Nẵng [Mở máy, Loyalty]',
    afterValue: 'Cyber World Đà Nẵng [Chỉ Loyalty]',
    method: 'Thủ công',
    status: 'Thành công',
  },
]

export const SAMPLE_QR_PRESETS = [
  {
    id: 'qr-preset-1',
    label: 'QR Ví Trần Minh Quân (Đã đăng ký - 3 tiệm)',
    rawPayload: 'vvp:0x71C95911E9a5D330f4D621842EC243EE134389A2?network=vvp-mainnet',
    description: 'Ví tài khoản hợp lệ đã liên kết với Shop Owner Trần Minh Quân',
  },
  {
    id: 'qr-preset-2',
    label: 'QR Thanh toán VVP kèm số tiền (Chỉ trích xuất địa chỉ ví)',
    rawPayload:
      'ethereum:0x3F8C29B48102A6E1C92045F7D8E1A55B9012C4E8@8888/transfer?value=2500000&memo=TOPUP_STORE_4',
    description:
      'QR có chứa tham số thanh toán value=2.500.000 — hệ thống tự động lọc bỏ lệnh chuyển tiền và chỉ lấy địa chỉ ví',
  },
  {
    id: 'qr-preset-3',
    label: 'QR Ví Chủ Tiệm Mới (Chưa đăng ký tài khoản)',
    rawPayload: 'vvp:0xC49018E27B6510D4A83921F6E01948C72A5B6D11?network=vvp-mainnet',
    description: 'Địa chỉ ví hợp lệ trên VVP Mainnet nhưng chưa gắn với tài khoản Shop Owner nào',
  },
]

export function shortenWalletAddress(address: string): string {
  const clean = address.trim()
  if (clean.length <= 14) return clean
  return `${clean.slice(0, 8)}...${clean.slice(-6)}`
}

/**
 * Extracts only the wallet address from a raw QR string or URI (such as EIP-681, vvp:, metanode:, or JSON)
 * and strips any payment/transaction parameters so scanning NEVER triggers a transaction.
 */
export function parseAndVerifyWalletPayload(
  rawInput: string,
  shopOwners: ShopOwnerAccount[],
  storeWallets: StoreWalletLinkRecord[],
): WalletVerificationResult {
  const trimmed = rawInput.trim()
  let extractedAddress = trimmed
  let hadExtraPaymentPayload = false
  let ignoredPayloadNote: string | null = null
  let networkName: 'VVP Mainnet (EVM)' | 'Metanode Chain' | 'Không xác định' = 'VVP Mainnet (EVM)'

  // Detect JSON payload if QR encodes JSON
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>
      if (typeof parsed.address === 'string') {
        extractedAddress = parsed.address
      } else if (typeof parsed.wallet === 'string') {
        extractedAddress = parsed.wallet
      }
      if ('amount' in parsed || 'value' in parsed || 'tx' in parsed) {
        hadExtraPaymentPayload = true
        ignoredPayloadNote =
          'Đã phát hiện và bỏ qua dữ liệu giao dịch/số tiền trong JSON QR. Chỉ trích xuất địa chỉ ví.'
      }
    } catch {
      // Fallback to regex extraction
    }
  }

  // Detect URI scheme like vvp:0x... or ethereum:0x...@chainId?amount=...
  if (
    trimmed.includes(':') ||
    trimmed.includes('?') ||
    trimmed.includes('&') ||
    trimmed.includes('@')
  ) {
    if (trimmed.toLowerCase().startsWith('metanode:')) {
      networkName = 'Metanode Chain'
    }
    if (
      trimmed.includes('?') ||
      trimmed.includes('amount=') ||
      trimmed.includes('value=') ||
      trimmed.includes('/transfer')
    ) {
      hadExtraPaymentPayload = true
      ignoredPayloadNote =
        'QR chứa thông tin yêu cầu thanh toán. Hệ thống đã vô hiệu hóa phần thanh toán và chỉ trích xuất địa chỉ ví.'
    }
  }

  // Match 0x + 40 hex chars
  const evmMatch = extractedAddress.match(/0x[a-fA-F0-9]{40}/)
  if (evmMatch) {
    extractedAddress = evmMatch[0]
  }

  const isValidFormat = /^0x[a-fA-F0-9]{40}$/.test(extractedAddress)
  const isSupportedNetwork =
    isValidFormat && (networkName === 'VVP Mainnet (EVM)' || networkName === 'Metanode Chain')

  if (!isValidFormat) {
    networkName = 'Không xác định'
  }

  const normalizedLower = extractedAddress.toLowerCase()
  const linkedShopOwner =
    shopOwners.find((so) => so.accountWalletAddress.toLowerCase() === normalizedLower) ?? null

  const linkedStoreSettlement =
    storeWallets.find(
      (sw) => sw.storeSettlementWalletAddress.toLowerCase() === normalizedLower,
    ) ?? null

  // Check if the address is already used as a Store Settlement Wallet for a DIFFERENT owner
  let hasConflict = false
  let conflictMessage: string | null = null
  if (
    linkedStoreSettlement &&
    linkedShopOwner &&
    linkedStoreSettlement.shopOwnerId !== linkedShopOwner.id
  ) {
    hasConflict = true
    conflictMessage = `Địa chỉ ví này đang làm ví đối soát của tiệm ${linkedStoreSettlement.storeName} thuộc chủ tiệm khác (${linkedStoreSettlement.shopOwnerName}).`
  } else if (linkedStoreSettlement && !linkedShopOwner) {
    hasConflict = true
    conflictMessage = `Địa chỉ ví này đang được cấu hình làm Ví liên kết đối soát tại tiệm "${linkedStoreSettlement.storeName}" (${linkedStoreSettlement.shopOwnerName}). Vui lòng kiểm tra kỹ trước khi gán.`
  }

  return {
    rawInput: trimmed,
    extractedAddress,
    shortAddress: isValidFormat ? shortenWalletAddress(extractedAddress) : extractedAddress,
    hadExtraPaymentPayload,
    ignoredPayloadNote,
    isValidFormat,
    isSupportedNetwork,
    networkName,
    registrationStatus: linkedShopOwner ? 'registered' : 'unregistered',
    linkedShopOwner,
    linkedStoreSettlement,
    hasConflict,
    conflictMessage,
  }
}

export function loadShopOwners(): ShopOwnerAccount[] {
  if (typeof window === 'undefined') return INITIAL_SHOP_OWNERS
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_SHOP_OWNERS)
    if (raw) {
      const parsed = JSON.parse(raw) as ShopOwnerAccount[]
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {
    // Ignore storage errors
  }
  return INITIAL_SHOP_OWNERS
}

export function saveShopOwners(list: ShopOwnerAccount[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY_SHOP_OWNERS, JSON.stringify(list))
    window.dispatchEvent(new CustomEvent('vvp-permissions-updated'))
  } catch {
    // Ignore storage errors
  }
}

export function loadStoreWalletLinks(): StoreWalletLinkRecord[] {
  if (typeof window === 'undefined') return INITIAL_STORE_WALLET_LINKS
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_STORE_WALLETS)
    if (raw) {
      const parsed = JSON.parse(raw) as StoreWalletLinkRecord[]
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {
    // Ignore storage errors
  }
  return INITIAL_STORE_WALLET_LINKS
}

export function saveStoreWalletLinks(list: StoreWalletLinkRecord[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY_STORE_WALLETS, JSON.stringify(list))
    window.dispatchEvent(new CustomEvent('vvp-permissions-updated'))
  } catch {
    // Ignore storage errors
  }
}

export function loadAuditLogs(): PermissionAuditLogRecord[] {
  if (typeof window === 'undefined') return INITIAL_AUDIT_LOGS
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_AUDIT_LOGS)
    if (raw) {
      const parsed = JSON.parse(raw) as PermissionAuditLogRecord[]
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {
    // Ignore storage errors
  }
  return INITIAL_AUDIT_LOGS
}

export function appendAuditLog(entry: Omit<PermissionAuditLogRecord, 'id' | 'timestamp'>): PermissionAuditLogRecord {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const timestamp = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(
    now.getHours(),
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  const existing = loadAuditLogs()
  const newRecord: PermissionAuditLogRecord = {
    ...entry,
    id: `AUD-2026-${1090 + existing.length}`,
    timestamp,
  }
  const updated = [newRecord, ...existing]
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY_AUDIT_LOGS, JSON.stringify(updated))
    } catch {
      // Ignore storage errors
    }
  }
  return newRecord
}

export function loadViewerSession(): ViewerSessionState {
  if (typeof window === 'undefined') {
    return { mode: 'vvp_owner', shopOwnerId: 'so-001' }
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_VIEWER_SESSION)
    if (raw) {
      const parsed = JSON.parse(raw) as ViewerSessionState
      if (parsed && (parsed.mode === 'vvp_owner' || parsed.mode === 'shop_owner')) {
        return parsed
      }
    }
  } catch {
    // Ignore
  }
  return { mode: 'vvp_owner', shopOwnerId: 'so-001' }
}

export function saveViewerSession(session: ViewerSessionState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY_VIEWER_SESSION, JSON.stringify(session))
    window.dispatchEvent(new CustomEvent('vvp-permissions-updated'))
  } catch {
    // Ignore
  }
}

/**
 * Computes exact Dashboard module visibility and per-service store aggregation
 * based on the 3-condition rule: Role + Shop ID + Enabled Services (Mở máy / iQR / Loyalty).
 */
export function computeDashboardAccess(
  session: ViewerSessionState,
  shopOwners: ShopOwnerAccount[],
  selectedStoreId: string,
): ComputedDashboardAccess {
  // VVP Owner has full system access across all 286 stores and all services
  if (session.mode === 'vvp_owner') {
    const allIds = STORE_RECORDS.map((s) => s.id)
    return {
      viewerMode: 'vvp_owner',
      activeShopOwner: null,
      allowedStoreIds: allIds,
      effectiveServices: {
        machine_open: true,
        iqr: true,
        loyalty: true,
      },
      storesByService: {
        machine_open: allIds,
        iqr: allIds,
        loyalty: allIds,
      },
      allowedNavSectionIds: [
        'sec-tongquan',
        'sec-tangtruong',
        'sec-diemthuong',
        'sec-doanhthu',
        'sec-chiendich',
        'sec-gameapp',
        'sec-fnb',
        'sec-kythuat',
        'sec-lichsu',
      ],
      allowedPages: [
        'overview',
        'growth',
        'loyalty',
        'revenue',
        'campaigns',
        'games',
        'fnb',
        'technical',
        'history',
        'settings',
      ],
      summaryLabel: 'VVP Owner • Toàn quyền 286 tiệm (Mở máy + iQR + Loyalty)',
    }
  }

  const owner = shopOwners.find((so) => so.id === session.shopOwnerId) ?? shopOwners[0]
  if (!owner || owner.status === 'locked') {
    return {
      viewerMode: 'shop_owner',
      activeShopOwner: owner ?? null,
      allowedStoreIds: [],
      effectiveServices: {
        machine_open: false,
        iqr: false,
        loyalty: false,
      },
      storesByService: {
        machine_open: [],
        iqr: [],
        loyalty: [],
      },
      allowedNavSectionIds: ['sec-tongquan'],
      allowedPages: ['overview'],
      summaryLabel: `${owner?.fullName ?? 'Shop Owner'} • Đã khóa quyền truy cập`,
    }
  }

  const assignedIds = owner.assignedStoreIds
  const scopedStoreIds =
    selectedStoreId !== 'all' && assignedIds.includes(selectedStoreId)
      ? [selectedStoreId]
      : assignedIds

  const storesWithMachine: string[] = []
  const storesWithIqr: string[] = []
  const storesWithLoyalty: string[] = []

  for (const stId of scopedStoreIds) {
    const perm = owner.storePermissions[stId]
    if (!perm) continue
    if (perm.machine_open) storesWithMachine.push(stId)
    if (perm.iqr) storesWithIqr.push(stId)
    if (perm.loyalty) storesWithLoyalty.push(stId)
  }

  const hasMachine = storesWithMachine.length > 0
  const hasIqr = storesWithIqr.length > 0
  const hasLoyalty = storesWithLoyalty.length > 0

  // Determine allowed navigation items & pages strictly from Section 5 rules:
  // - Chỉ Mở máy: Tổng quan, Tăng trưởng, Game & Ứng dụng, Kỹ thuật
  // - Chỉ iQR: Tổng quan iQR, Doanh thu ăn uống (Doanh thu tiệm, Dịch vụ F&B)
  // - Chỉ Loyalty: Tổng quan Loyalty, Điểm thưởng, Chiến dịch
  // - iQR + Loyalty: Tổng quan, Doanh thu ăn uống, Điểm thưởng (Ẩn hoàn toàn Tăng trưởng, Game & Ứng dụng)
  // - Mở máy + iQR: Tổng quan, Tăng trưởng, Game & Ứng dụng, Doanh thu tiệm, Dịch vụ F&B, Kỹ thuật
  // - Mở máy + Loyalty: Tổng quan, Tăng trưởng, Game & Ứng dụng, Điểm thưởng, Kỹ thuật
  // - Cả ba dịch vụ: Toàn bộ các module
  const allowedNavSectionIds: string[] = ['sec-tongquan']
  const allowedPages: DashboardPageKey[] = ['overview']

  if (hasMachine) {
    allowedNavSectionIds.push('sec-tangtruong')
    allowedPages.push('growth')
  }
  if (hasLoyalty) {
    allowedNavSectionIds.push('sec-diemthuong')
    allowedPages.push('loyalty')
  }
  if (hasIqr || (hasMachine && hasIqr)) {
    allowedNavSectionIds.push('sec-doanhthu')
    allowedPages.push('revenue')
  }
  if (hasLoyalty) {
    allowedNavSectionIds.push('sec-chiendich')
    allowedPages.push('campaigns')
  }
  if (hasMachine) {
    allowedNavSectionIds.push('sec-gameapp')
    allowedPages.push('games')
  }
  if (hasIqr) {
    allowedNavSectionIds.push('sec-fnb')
    allowedPages.push('fnb')
  }
  if (hasMachine) {
    allowedNavSectionIds.push('sec-kythuat')
    allowedPages.push('technical')
  }
  allowedNavSectionIds.push('sec-lichsu')
  allowedPages.push('history')

  const activeServicesLabels: string[] = []
  if (hasMachine) activeServicesLabels.push('Mở máy')
  if (hasIqr) activeServicesLabels.push('iQR')
  if (hasLoyalty) activeServicesLabels.push('Loyalty')

  const scopeName =
    selectedStoreId !== 'all'
      ? (STORE_RECORDS.find((s) => s.id === selectedStoreId)?.name ?? selectedStoreId)
      : `Tất cả tiệm của tôi (${assignedIds.length} tiệm)`

  return {
    viewerMode: 'shop_owner',
    activeShopOwner: owner,
    allowedStoreIds: assignedIds,
    effectiveServices: {
      machine_open: hasMachine,
      iqr: hasIqr,
      loyalty: hasLoyalty,
    },
    storesByService: {
      machine_open: storesWithMachine,
      iqr: storesWithIqr,
      loyalty: storesWithLoyalty,
    },
    allowedNavSectionIds,
    allowedPages,
    summaryLabel: `${owner.fullName} • ${scopeName} • Dịch vụ: ${
      activeServicesLabels.length > 0 ? activeServicesLabels.join(' + ') : 'Chưa cấp dịch vụ'
    }`,
  }
}
