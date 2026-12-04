# platform-v2

Dashboard quản trị nền tảng, cắt lại UI theo phong cách **connect-wallet** (dashboard-cyber):
nền pastel xanh có sóng, thẻ kính mờ, thanh điều hướng dạng pill nổi, nhấn gradient cyan.

Logic (hooks, lib, dialog, preview mock, đọc/ghi contract) giữ nguyên như `apps/platform`;
app cũ không bị sửa.

## Cấu trúc khác với `apps/platform`

- `src/glass/glass.css` — token màu ghi đè `@meta-platform/ui` + lớp kính (`glass-card`, `glass-pill`, `glass-inner`, `cyan-gradient`, nền `aero-bg`).
- `src/glass/GlassShell.tsx` — khung: nav dính trên cùng (logo, menu pill, nút "Tạo agent", tài khoản), thẻ nội dung chính + cột phải.
- `src/glass/primitives.tsx` — `ColumnHeader`, `ColumnSection`, `ListRow`, `KpiTile`, `UnderlineTabs`, `SearchPill`, `ListPager`, `RailCard`, `RailRow` cùng API với bản trong `@meta-platform/ui`, nên các trang chỉ đổi nguồn import.
- `public/assets/bg-section-*.png` — ảnh nền lấy từ connect-wallet.
- Không gọi `initDisplay()`: giao diện cố định nền sáng.

## Chạy

```bash
# xem trước với dữ liệu giả (không cần ví / chain)
VITE_PREVIEW=mock pnpm dev        # http://localhost:5175/platform-v2/

pnpm build                         # base: /platform-v2/
```

Nếu `@metanodejs/fiai-sdk` trong lockfile trỏ tới thư mục không có trên máy, đặt
`FIAI_SDK_PATH=<đường dẫn>/metanode-finsdk/packages/fiai-sdk` trước lệnh.
