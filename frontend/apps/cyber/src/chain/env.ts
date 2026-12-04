/*
 * Cấu hình chạy tại tiệm (file `.env.local`, xem `.env.example`).
 * - VITE_BRANCH_DOMAIN: domain của tiệm → chi nhánh (BranchRegistry.branchByDomain). Bản thật lấy từ máy chủ tiệm.
 * - VITE_CHAIN_ID: chain đọc deployments (mặc định 991).
 * - VITE_NET_MOCK=1: luồng NET chạy giả lập trong bộ nhớ dù deployments có NET.
 */
export const cyberEnv = {
  branchDomain: String(import.meta.env.VITE_BRANCH_DOMAIN ?? '').trim(),
  chainId: Number(import.meta.env.VITE_CHAIN_ID ?? '991'),
  netMock: import.meta.env.VITE_NET_MOCK === '1',
}
