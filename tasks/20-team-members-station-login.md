# 20. Ráp luồng đội ngũ + hội viên: Manager xếp ca, Staff tạo hội viên / cấp OTP, máy trạm đăng nhập

Người dùng giao (2026-12-04). Chỉ FE; contract đã có (Duty, Permission, CustomerDesk, AgentUserRegistry, DelegateRegistry) và đã deploy trên 991.

## Đã làm

### `@meta-platform/chain`

- Sinh lớp gọi `DutyContract`, `PermissionContract`, `CustomerDeskContract`, `AgentUserRegistryContract`, `DelegateRegistryContract` (`scripts/gen-contracts.mjs`).
- `auth/login-key.ts`: ví sinh từ bí mật bằng scrypt (N = 2^17, r = 8, p = 1), `@noble/hashes`.
  - Mật khẩu: salt `meta-net:<agentId>:<username>` (đúng `docs/modules/core-user.md` §4.1a).
  - OTP 8 ký tự (bảng 31 ký tự, bỏ 0/O/1/I/L): salt `meta-net-otp:<agentId>:<account>`. **Khác §4.3**: bỏ `nonce` vì DelegateRegistry tra OTP theo địa chỉ, không có nonce riêng. Máy trạm cần username + mã.
  - Luật username (`TextRules.isUsername`), luật mật khẩu (≥ 8, không phổ biến, không chứa username / SĐT).
- `team/`: danh mục quyền module 0 + NET (bit "chỉ Manager" không gán cho vị trí); `BranchTeam` = ca, vị trí + mặt nạ quyền, phân công, vào / ra ca, `can`; bản chain + giả lập.
- `members/`: `MemberDesk` (đăng ký hội viên, tìm, hội viên mới, cấp OTP) và `MemberLogin` (kiểm mật khẩu / OTP bằng cách sinh lại địa chỉ rồi **đọc** chain); bản chain + giả lập dùng chung kho.
- `config/team-addresses.ts`, hook `useTeam`, `useMemberDesk`.

### `apps/cyber`

- Manager `/manager/team` "Ca, vị trí & nhân viên": tạo / sửa / ngừng ca (giờ, ngày trong tuần), tạo vị trí + tick quyền, sửa quyền, ngừng vị trí; thêm Staff (AgentAccess) và xếp (ca, vị trí).
- Staff `/staff/member-desk` "Hội viên & OTP (on-chain)": vào / ra ca theo phân công; khi vị trí có quyền thì tạo tài khoản hội viên (username, mật khẩu khách tự nhập, hồ sơ) và cấp OTP (hiện mã + đếm ngược 5 phút). Manager / Owner không cần vào ca.
- Bản demo (không ví): Manager và Staff dùng chung kho trong bộ nhớ (`pages/shared/demoTeam.ts`).

### `apps/station`

- Màn chờ có hai cách đăng nhập: username + mật khẩu, hoặc username + OTP từ quầy.
- Có `VITE_BRANCH_DOMAIN` (`.env.local`, xem `.env.example`): domain → chi nhánh → agent, kiểm tài khoản trên AgentUserRegistry / DelegateRegistry, số dư đọc `Ledger.balanceOf`. Không có: tài khoản thử + nút "Quầy cấp OTP (giả lập)".
- Phiên chơi sau đăng nhập vẫn giả lập (trừ tiền trong máy).

## Giới hạn còn mở

- Máy trạm không có ví nên **chỉ đọc**: chưa mở ví phiên (`DelegateRegistry.openSession*`), OTP **chưa bị xoá trên chain** sau khi dùng (dùng lại được trong hạn 5 phút), chưa `NetSessions.startByCustomer`. Cùng gốc với việc mở ở `docs/modules/net.md` mục 5: cần ADR chọn người gửi giao dịch (relayer của tiệm / ví phiên của khách).
- Vào ca on-chain chỉ được trong cửa sổ [bắt đầu − 15 phút, kết thúc) của ca; bản giả lập không kiểm giờ.
- Màn Staff chưa có đặt lại mật khẩu (`resetCustomerLogin`), sửa hồ sơ, chặn khách.
- Station đọc chain bằng `from` = địa chỉ 0 qua fiai-sdk; chưa thử trên 991 thật.
