/**
 * Vai trò của ví trên dashboard. connect-wallet có `admin` (toàn hệ) và `agent` (chỉ tiệm của mình);
 * app quản trị nền tảng chỉ mở cho Owner / Admin nền tảng (PlatformAccess), tức luôn là `admin`.
 * Giữ kiểu `agent` để phần UI chép từ connect-wallet không phải sửa.
 */
export type WalletRole = 'admin' | 'agent'

export const WALLET_ROLE_LABEL: Record<WalletRole, string> = {
  admin: 'Admin nền tảng',
  agent: 'Agent',
}
