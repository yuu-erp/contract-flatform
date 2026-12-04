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

## Bổ sung (2026-12-04): /staff/members đọc chain, mật khẩu mặc định, ví ẩn máy trạm

Người dùng chốt: mật khẩu mặc định = **số điện thoại của khách**; máy trạm dùng **ví ẩn** (system-core `getHiddenWallet`) làm ví phiên uỷ quyền và người gửi giao dịch.

- `members.ts`:
  - `Member.phone` (từ hồ sơ FullDB);
  - `RegisterInput.password` không bắt buộc: bỏ trống = chữ số của SĐT (8–15 số);
  - `MemberDesk.resetPassword` gọi `resetCustomerLogin` (quyền bit 3) để đặt lại về SĐT;
  - `validateNewPassword` (không được giữ SĐT), `defaultPassword`, `maskPhone`.
- `MemberSession` (chain + giả lập):
  - **Mật khẩu:** khoá sinh từ mật khẩu ký EIP-712 `OpenSession` (domain `MetaNetDelegate`, nonce = `nonceOf`), rồi ví ẩn gửi `openSessionBySig` (TTL 12 giờ).
  - **OTP:** khoá OTP ký `OtpLogin`, rồi gửi `openSessionByOtp`. Contract xoá OTP sau khi dùng.
  - **Đổi mật khẩu:** khoá cũ ký `ChangePassword` (domain `MetaNetUsers`, nonce = `getUser().nonce`), ví ẩn gửi `changePasswordBySig`, sau đó mở lại phiên bằng khoá mới vì `loginEpoch` đã tăng.
  - **Đăng xuất:** `revokeSession`. Trước khi mở phiên, nếu ví ẩn còn phiên của khách khác (máy tắt đột ngột) thì thu hồi trước, tránh `DelegateInUse`.
  - Test khôi phục chữ ký bằng viem để kiểm khớp domain và typehash.
- **Cyber `/staff/members`:**
  - Có ví thì dùng bản chain (`StaffMembersChain.tsx`):
    - danh sách 100 hội viên mới nhất với số dư Ledger (`useMemberBalance`) và SĐT che giữa;
    - tìm theo tên, username hoặc SĐT;
    - đăng ký gồm tên, username, SĐT; mật khẩu mặc định hiện cho nhân viên đọc cho khách;
    - nút OTP và nút đặt lại mật khẩu về SĐT, theo quyền vị trí và yêu cầu vào ca.
  - Không có ví thì giữ bản demo cũ.
  - `/staff/member-desk`: ô mật khẩu được bỏ trống.
- **Station:**
  - `load.ts` lấy ví ẩn và dùng nó làm `from` cho AgentUserRegistry, DelegateRegistry và Ledger.
  - Màn phiên có tab "Đổi mật khẩu" và mở sẵn khi vào bằng SĐT.
  - Phiên đóng (đăng xuất, hết tiền, không đủ tiền để mở) thì `logout()` thu hồi uỷ quyền.
  - Demo thêm tài khoản `moi` (mật khẩu = SĐT 0901234567).

### Kiểm luồng thêm hội viên trên 991 (chỉ đọc, không gửi giao dịch)

- Domain EIP-712 trên chain khớp client:
  - `MetaNetUsers` / `MetaNetDelegate`, version `1`, chainId 991, `verifyingContract` = proxy.
- `CustomerDesk` là operator của AgentUserRegistry và DelegateRegistry (`isOperator` = true).
- Agent 1 có **0 hội viên**, tức luồng chưa từng chạy thật.
- Mô phỏng `registerCustomer(1, …)` từ chủ agent `0x920f…a388`:
  - `eth_estimateGas` thành công, khoảng 2,03M gas;
  - `cast call --trace` trên fork cục bộ chạy hết: ghi user, FullDB hồ sơ / lịch sử, audit; tốn khoảng 1,95M gas.
  - `eth_call` thẳng lên node thì revert với `data: 0x`. Có vẻ node không chạy ghi FullDB trong `eth_call`; hệ cũ cũng đo bằng estimateGas.
  - Kết luận: quyền và dữ liệu hợp lệ, giao dịch thật sẽ qua.
- Chưa kiểm được trên chain thật: `issueOtp`, `openSession*`, `changePasswordBySig` (cần hội viên tồn tại), và việc ví ẩn có đủ phí cho `feeType 'sc'` không.

## Giới hạn còn mở

- Phiên chơi sau đăng nhập vẫn giả lập (chưa `NetSessions.startByCustomer`, xem `docs/modules/net.md` mục 5).
- Vào ca on-chain chỉ được trong cửa sổ [bắt đầu − 15 phút, kết thúc) của ca; bản giả lập không kiểm giờ.
- Màn Staff chưa có sửa hồ sơ, chặn khách.
- `/staff/members` chỉ đọc 100 hội viên mới nhất; tìm kiếm lọc trong 100 dòng đó (cần indexer / FullDB search khi đông khách).
- Mật khẩu mặc định = SĐT là bí mật yếu (ai biết SĐT cũng vào được cho tới khi khách đổi). Máy trạm nhắc đổi, nhưng contract không ép.
