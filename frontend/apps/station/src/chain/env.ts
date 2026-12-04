/*
 * Cấu hình máy trạm (file `.env.local`, xem `.env.example`).
 * - VITE_BRANCH_DOMAIN: domain của tiệm → chi nhánh → agent. Trống = đăng nhập giả lập.
 * - VITE_CHAIN_ID: chain đọc deployments (mặc định 991).
 */
export const stationEnv = {
  branchDomain: String(import.meta.env.VITE_BRANCH_DOMAIN ?? '').trim(),
  chainId: Number(import.meta.env.VITE_CHAIN_ID ?? '991'),
}
