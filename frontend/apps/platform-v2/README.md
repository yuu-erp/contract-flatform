# platform-v2

Dashboard quản trị nền tảng, giao diện **giữ nguyên như connect-wallet** (dashboard-cyber):
cùng các mục trên trang tổng quan, bộ lọc chung (kỳ, khu vực, ô tìm tiệm/agent, so sánh kỳ trước)
và các trang thống kê (Tăng trưởng, Điểm thưởng, Doanh thu, Chiến dịch, Game, F&B, Kỹ thuật, Lịch sử).
App cũ `apps/platform` không bị sửa.

## Dữ liệu

Phần UI chép từ connect-wallet (`src/components/dashboard`); chỉ lớp đọc dữ liệu (`src/contracts/*`)
viết lại cho hợp đồng hệ mới, qua `PlatformContracts` (`src/contracts/platform-source.ts`):

| Trang / mục | Nguồn trên hệ mới |
|---|---|
| Danh sách tiệm (bộ lọc, ô tìm) | `BranchRegistry` + hồ sơ FullDB, chủ agent từ `AgentRegistry` |
| Doanh thu giờ máy / F&B | `Ledger.rollup` theo chi nhánh: doanh thu thuần NET / IQR |
| Nạp ví, chi ví, số dư ví | `Ledger.rollup` (walletTopup/Spend/Credit), `Ledger.walletLiability` |
| Lịch sử | FullDB `ledger` của từng agent (nạp, trừ ví, bán, hoàn, điều chỉnh) |
| Nhân sự chi nhánh | `AgentAccess.membersOf` |

Chưa có trên hệ mới nên giữ khung và để trống ("—" / 0): số máy, phiên chơi, giờ dùng, game,
món F&B, số đơn, điểm thưởng (token B), chiến dịch, kỹ thuật.

## Quyền và cài đặt

- Chỉ ví Owner / Admin nền tảng (hoặc đang chờ nhận owner) mở được dashboard (`dashboard-access-gate.tsx`).
- Nút Cài đặt (bánh răng) mở các trang quản trị của app cũ: agent & chi nhánh (`/agents`, `/agents/:id`,
  `/branches/:id`), nhật ký quản trị (`/audit`), hệ thống (`/system`, chỉ Owner/Admin).

## Chạy

```bash
# xem trước với dữ liệu giả (không cần ví / chain); "Đổi ví" lần lượt đổi vai trò ví giả
VITE_PREVIEW=mock pnpm dev        # http://localhost:5175/platform-v2/

pnpm build                         # base: /platform-v2/
```

Bút toán giả trong `@meta-platform/chain` có mốc thời gian năm 2024: trang Lịch sử chỉ thấy dữ liệu khi chọn kỳ "Tất cả".

Nếu `@metanodejs/fiai-sdk` trong lockfile trỏ tới thư mục không có trên máy, đặt
`FIAI_SDK_PATH=<đường dẫn>/metanode-finsdk/packages/fiai-sdk` trước lệnh.
