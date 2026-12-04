# shared/payment — PaymentAccounts (poster thanh toán)

Trả lời câu hỏi (docs/02 mục 3): **tiền thật vào ví khách qua đâu, ai nhận, ở ca nào?** Đây là poster thanh toán duy nhất được ghi `Topup` vào Ledger (ADR 0031). Ledger chỉ nhận lệnh ghi từ poster có giấy phép. **Không** cấp giấy phép cho ví cá nhân (docs/07 mục 5).

Code: `src/shared/payment/PaymentAccounts.sol`, `src/interfaces/IPaymentAccounts.sol`. UUPS, namespace ERC-7201 `metaplatform.shared.payment.accounts`. Phụ thuộc: BranchRegistry, Permission, Duty, DelegateRegistry, AgentUserRegistry, Ledger (T1/T2, không biết tên module).

## 1. Nạp xu (đã làm, 2026-12-04)

`topup(branchId, customer, method, amount, clientRef) → refId`

1. `clientRef != 0` (`ZeroClientRef`). Client tạo ngẫu nhiên một lần cho mỗi lượt nạp.
2. Phương thức → quyền nền tảng (module 0):
   - `CASH` (1) → bit 4 "Nhận tiền mặt nạp ví";
   - `TRANSFER` (2) / `CARD` (4) → bit 5 "Xác nhận chuyển khoản";
   - phương thức khác → `UnsupportedMethod`.
3. Người làm (`actor`) = `DelegateRegistry.resolve(agentId, msg.sender)`, nên ví phiên máy quầy quy về nhân viên thật.
4. `Permission.requirePermission(branchId, actor, 0, perm)`: Staff phải đang trực ở vị trí có bit đó; Manager / Owner thì không cần.
5. `customer` phải là tài khoản **đang hoạt động** của agent sở hữu chi nhánh (`CustomerNotActive`).
6. `shiftId` = ca của phiên trực đang mở của actor (Manager / Owner không trực: 0).
7. `refId = keccak256(chainid, this, actor, clientRef)`:
   - không ai giả được `refId` của người khác;
   - gửi lại cùng `clientRef` thì Ledger từ chối (`RefIdUsed`), nên không nạp hai lần.
8. Gọi `Ledger.topup(Ctx{refId, branchId, actor, shiftId}, customer, method, amount)`. Ledger kiểm tiếp:
   - trần mỗi bút toán của giấy phép;
   - phương thức đã bật ở chi nhánh (SalesSettings);
   - chi nhánh Active, agent ghi được.

   Sau đó Ledger ghi túi chi nhánh, bộ đếm và FullDB.
9. Phát `TopupPosted(1, refId, branchId, customer, actor, shiftId, method, amount, clientRef)`.

`refIdOf(actor, clientRef)`: client tính trước `refId` để tra `Ledger.entryOf` khi không chắc giao dịch đã vào chưa.

## 2. Deploy

`make deploy-payment` (người dùng chạy, sau `make deploy-users`):

- deploy proxy;
- `Ledger.setPoster(paymentProxy, 0, Topup, PAYMENT_TOPUP_CAP)` (mặc định 50.000.000 xu);
- ghi `paymentProxy/Impl` vào `deployments/platform-<chainid>.json`.

Nâng cấp: `make upgrade CONTRACT=PaymentAccounts`.

## 3. Chưa làm

- **Hoàn nạp** (`TopupRefund`, bit 8, chỉ Manager): khi làm thì cấp thêm kind ở giấy phép.
- **Tài khoản nhận tiền và ca két** (mở két, tiền đầu ca, đối soát, giao két, `docs/08` mục 5, `docs/09` bước 2 và 12). Bút toán đã mang `shiftId`, nên đối soát theo ca đọc được từ Ledger / indexer.
- Xác nhận chuyển khoản tự động (ngân hàng báo về): hiện nhân viên bấm xác nhận.

## 4. Test

`test/shared/payment/PaymentAccounts.t.sol` kiểm:

- Staff phải vào ca và vị trí phải có đúng bit;
- chuyển khoản cần bit riêng và phương thức đã bật;
- gửi trùng `clientRef` bị từ chối;
- khách lạ, phương thức sai, `clientRef` 0 và vượt trần bị từ chối;
- ví staff gọi thẳng Ledger thì `NotPoster`;
- qua ví phiên máy quầy, người làm ghi đúng là nhân viên;
- khi tạm dừng thì không nạp được.

`test/script/DeployPlatform.t.sol::test_deployPayment_licensedAndOwnerCanTopup` kiểm script deploy.
