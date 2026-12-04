# 19. Ráp luồng NET: cổng Manager/Staff theo domain, Manager dựng phòng máy, app máy trạm giả lập

Người dùng chốt (2026-12-04): chạy trên **chain 991 qua fiai-sdk**; UI máy trạm là **app riêng** (`frontend/apps/station`), đăng nhập và phiên chơi **giả lập**.

## Đã làm

### Contract (`NetCatalog`, chưa deploy ở đâu nên đổi chữ ký được)

- **Mức giá** (`PricePlan`: chi nhánh, tên, giá gốc / giờ, ≤ 4 khung giờ): `createPlan`, `updatePlan`, `setZonePlan(zoneId, planId)` (0 = bỏ gắn), đọc `getPlan`, `planWindowsOf`, `plansOf`. Quyền NET 6, ≤ 16 mức / chi nhánh. `priceAt` dùng giá + khung của mức giá khi khu có gắn.
- **pcId** (`bytes32`, MAC 6 byte căn phải): `addStation(deviceId, zoneId, label, pcId)`, `setStationPc`, `stationOfPc`. Duy nhất toàn hệ (`PcIdTaken`), 0 = chưa gắn.
- Storage chỉ nối cuối (`Zone.planId`, `Station.pcId`, 5 trường cuối `CatalogStorage`); layout + gas snapshot + ABI cập nhật; đặc tả `docs/modules/net.md` mục 5.

### `@meta-platform/chain`

- `net/manage.ts`: `NetManager` (mức giá → khu → máy), bản chain `createChainNetManager` (đọc lại id sau giao dịch) và bản giả lập `createMockNetManager`; `planPriceAt`.
- `net/pc-id.ts`: `macToPcId`, `pcIdToMac`, `normalizeMac`.
- `branch-gate.ts`: `resolveBranchGate(domain, ví)` = `branchByDomain` → `effectiveRoleOf`.
- `config/net-addresses.ts`: `parseNetDeployments`, `missingNetKeys`; `react/use-net-manager.ts`.

### `apps/cyber`

- `.env.local` (xem `.env.example`): `VITE_BRANCH_DOMAIN`, `VITE_CHAIN_ID`, `VITE_NET_MOCK`.
- `ChainRoot` (fiai-sdk + react-query) bọc app; `RoleGate` chặn `/manager` (cần Manager/Owner) và `/staff` (Staff trở lên) theo chi nhánh của domain; `GateChip` trên thanh trên (bấm để đổi ví). Test render `AppRoutes` không có `ChainRoot` nên vẫn chạy kho demo.
- `/manager/net` "Giá, khu & máy": tạo/sửa mức giá (khung giờ), tạo khu gắn mức giá, đổi mức giá của khu, bật/tắt khu, thêm máy (khu, tên máy, MAC → pcId, thông số cấu hình). Máy trạm không có ví cố định: khoá thiết bị ở Resource suy từ pcId (`stationDeviceKey`); cấu hình lưu ngoài chain theo pcId. Deployments chưa có NET thì chạy giả lập và báo khoá thiếu.

### `apps/station` (cổng 5176)

- Danh tính máy: MAC từ `?mac=` (agent máy trạm truyền vào) hoặc sinh ngẫu nhiên rồi giữ; pcId; cấu hình từ `?cpu=&gpu=&ram=&monitor=` hoặc đoán từ trình duyệt. Không có ví máy. Màn chờ hiện tên máy, MAC, pcId, cấu hình để Manager nhập khi "Thêm máy".
- Đăng nhập tài khoản thử (`teo`, `ti`, `het` / `123456`), phiên trừ trước từng phút theo mức giá + khung giờ (cùng luật NetSessions), cảnh báo < 5 phút, hết tiền tự đăng xuất về màn chờ; tua x1/x10/x60.
- Nạp tiền (QR tự cộng sau 30 s; tiền mặt chờ quầy xác nhận), gọi món (trừ số dư / trả tại quầy, trạng thái đơn theo thời gian).
- Cấu hình máy qua URL: `?label=VIP-01&zone=VIP&price=15000`.

## Người dùng tự làm để chạy on-chain

1. Deploy lên 991 (Claude không chạy): `make deploy-resource`, `make deploy-net` (và users/delegate/desk/permission/duty theo `docs/07`), ghi địa chỉ vào `deployments/platform-991.local.json` (`resourceProxy`, `netCatalogProxy`, `netSessionsProxy`, `netActivityProxy`).
2. Gắn domain cho chi nhánh: `BranchRegistry.setBranchDomain(branchId, "<domain>")` (PLATFORM_ADMIN), rồi đặt cùng domain vào `frontend/apps/cyber/.env.local`.
3. Ví Manager cần vai trò Manager ở chi nhánh đó (AgentAccess) và quyền NET 5 + 6 (Permission).

## Còn lại (bước sau)

- Station chạy thật: scrypt → khoá khách → ký `PlayOn` → `startByCustomer`; máy tự nhận mình qua `stationOfPc(pcId)`. **Chặn:** `NetSessions` đang bắt máy trạm gửi giao dịch bằng khoá thiết bị, mà máy không có ví cố định → cần ADR + đổi contract (xem `docs/modules/net.md` mục 5).
- Thông số cấu hình máy đang ở localStorage trình duyệt Manager → chuyển về máy chủ tiệm / indexer.
- Nạp tiền thật cần đường topup (PaymentAccounts chưa có; tạm thời `Ledger.setPoster`).
- Domain lấy từ máy chủ tiệm thay cho env.
