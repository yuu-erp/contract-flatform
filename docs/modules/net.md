# Module NET — phòng máy (`src/modules/net`)

Trạng thái: **Đang triển khai** — N0–N2 xong (`NetCatalog`, `NetSessions`), N3–N4 đang làm; theo `tasks/18-net-module.md`. Mục 12 (`NetActivity`, ADR 0037 — đề xuất) đã cài, chờ người dùng duyệt. 6 câu mục 11 dùng giá trị đề xuất làm mặc định (bảng "Quyết định đã chốt" trong file task); người dùng đổi được.
NET là **module mẫu**: module đầu tiên cắm vào nền tảng theo Module Contract (ADR 0030). Mục 3 đối chiếu từng nghĩa vụ; chỗ nào chuẩn chưa đủ ghi ở mục 4 và phải sửa **trước** khi code NET, không lách trong NET.

Kịch bản chuẩn phục vụ: `docs/09-kich-ban-chuan.md` bước 5, 6, 10, 13 và biến thể F1, F3, F4.

## 0. Kiểm tra kiến trúc (`docs/02` mục 11)

| # | Câu hỏi | Trả lời |
|---|---|---|
| 1 | Tầng, contract, câu hỏi | T3. `NetCatalog`: "máy nào thuộc khu nào, giá bao nhiêu lúc này?". `NetSessions`: "máy này đang có ai chơi, từ khi nào, đã tính tiền tới đâu?". `NetActivity` (ADR 0037, mục 12): "máy nào đang bật, đang chạy ứng dụng gì; máy nào cài ứng dụng nào?" |
| 2 | Dưới T3? | Không. Định danh máy trạm dùng `Resource` (T2) — xem F1 |
| 3 | Tên module dưới T3 | Không thêm. Nền tảng biết NET qua `Registry` (id 1) |
| 4 | NET chết thì sao | Ledger từ chối bút toán NET; IQR, Loyalty, nạp ví vẫn chạy; phiên đang chơi đóng băng, không tính tiền phần thời gian NET dừng (mục 6) |
| 5 | Chạm tiền | Chỉ `Ledger.walletSpend` / `refundSale` qua giấy phép module 1; số tiền do NET tự tính từ giờ chơi × giá, không nhận từ người gọi; `refId` duy nhất mỗi lần trừ; trần giấy phép |
| 6 | Kích thước | `NetCatalog` ~10 KB, `NetSessions` ~16 KB (ước) |
| 7 | Lịch sử / thống kê | Không bộ đếm dashboard on-chain (hệ cũ có hàng chục). Phiên đã đóng → FullDB kind `net_sessions` + event; lần chạy ứng dụng → `net_app_runs`; đợt máy bật → `net_uptime` (mục 12); doanh thu đọc `Ledger.moduleRollup(…, 1, …)` |
| 8 | Dữ liệu cũ | Mục 9 |
| 9 | Nâng cấp | T3: review thường; quay lui proxy riêng NET (C6) |

## 1. Phạm vi

**Có (MVP):** khu máy và giá theo khung giờ; máy trạm (trạng thái, bảo trì); phiên chơi trả trước bằng ví xu: mở, tính tiền định kỳ, đóng, chuyển máy, tự đóng khi hết tiền hoặc máy mất kết nối; hoàn tiền phiên (Manager); báo Loyalty khi đóng phiên.

**Không trong NET:**

| Việc | Ở đâu |
|---|---|
| Tài khoản khách, đăng nhập, OTP, QR | `AgentUserRegistry`, `DelegateRegistry` (T1) |
| Nạp tiền (quầy, chuyển khoản, nạp tại máy) | `PaymentAccounts` (T2) — chưa cài; MVP nạp qua thanh toán nền tảng |
| Ca, quyền nhân viên | `Duty`, `Permission` (T2) |
| Định danh, khoá ký của máy trạm | `Resource` (T2) — F1 |
| Điểm thưởng, dùng xu thưởng trả giờ chơi | Loyalty (T3) qua hook |
| Báo cáo, dashboard | Indexer / FullDB |

**Sau MVP (chốt riêng):** gói giờ (combo), đặt máy trước có cọc, giá theo hạng thành viên.

## 2. Khai báo module (Registry)

| Trường | Giá trị |
|---|---|
| `moduleId` | 1 (bit dịch vụ `1`) |
| `requiresAny` | 0 |
| `flags` | `FLAG_SALES \| FLAG_TAX_INCLUSIVE_ONLY` (giá giờ chơi luôn đã gồm thuế) |
| `contracts` | `NetCatalog`, `NetSessions`, `NetActivity` (`setModuleContract`) |
| Ledger | `NetSessions` có giấy phép: module 1, `WalletSpend \| SaleRefund`, trần mỗi bút toán (đề xuất 500.000 xu) |
| HistoryIndex | `NetSessions` ghi kind `net_sessions`; `NetActivity` ghi `net_app_runs`, `net_uptime` (nhật ký, ADR 0037) |

### Danh mục quyền NET (chốt khi duyệt đặc tả này)

| Bit | Quyền | Chỉ Manager |
|---|---|---|
| 0 | Mở máy cho khách (không cần khách ký) | |
| 1 | Tắt máy / đóng phiên hộ khách | |
| 2 | Chuyển máy | |
| 3 | Đặt máy trước / huỷ đặt | |
| 4 | Đưa máy vào / ra bảo trì | |
| 5 | Thêm, sửa máy và khu | ✔ |
| 6 | Sửa bảng giá | ✔ |
| 7 | Hoàn tiền phiên chơi | ✔ |

`permValid = 0xFF`, `permManagerOnly = 0xE0`. Cập nhật bằng `Registry.updateModule(1, …)` lúc cài NET; danh sách nháp trong UI cyber đổi theo.

## 3. Đối chiếu Module Contract (ADR 0030 mục 3)

| Nghĩa vụ | NET làm thế nào | Chuẩn đã đủ? |
|---|---|---|
| 1. Đầu mọi hàm ghi: `requireWritable(branch, 1)` + module Active | Gọi `BranchRegistry.requireWritable(branchId, 1)` (đã gồm cầu dao Registry) | ✅ |
| 2. Quyền người thao tác qua `Permission.can()` | Người gọi quy về tài khoản bằng `DelegateRegistry.resolve`, rồi `requirePermission(branch, actor, 1, bit)` | ✅ |
| 3. Tiền chỉ qua Ledger, giấy phép module | `walletSpend` / `refundSale`; không hàm nào nhận số tiền từ người gọi | ✅ |
| 4. Lịch sử qua `HistoryIndex`, kind có tiền tố module | `net_sessions` | ✅ (ADR 0032 chưa chốt cách xử lý khi FullDB lỗi) |
| 5. Báo module khác qua hook an toàn | `ILoyaltyHook.onSpend(...)` khi đóng phiên, `SafeHook` (assembly, không copy returndata) | ✅ **F2** — N0b; NET tích hợp khi có `NetSessions` (N2) |
| 6. Đặc tả, unit test, invariant tiền, test "module chết", gas | File này + mục 8 | ✅ |
| (ngầm) Định danh thiết bị | Máy trạm ký `heartbeat` bằng khoá thiết bị | ✅ **F1** — `Resource` (ADR 0036, N0a) |
| (ngầm) Một chỗ khai báo "contract này thuộc module nào" | Hiện phải khai 2 nơi: `Registry.setModuleContract` và `Ledger.setPoster(moduleId…)` | ✅ **F3** — Ledger kiểm `Registry.moduleOf` (N0c) |
| (ngầm) Quy trình cắm module | Chưa có script mẫu: deploy → `setModuleContract` → `updateModule` (quyền) → giấy phép Ledger → writer HistoryIndex | ✅ **F4** — `script/DeployModule.s.sol`, `docs/07` mục 5.4c (N0d) |

## 4. Lỗ hổng của chuẩn phát hiện khi làm mẫu (sửa trước khi code NET)

| # | Vấn đề | Đề xuất | Tầng | Duyệt |
|---|---|---|---|---|
| **F1** | Chưa có nơi giữ định danh máy trạm (và màn bếp IQR, máy chấm công Enterprise) | Cài `Resource` (T2, đã có trong bản đồ kiến trúc): `deviceId`, chi nhánh, `moduleId` sở hữu, `signer` (khoá máy), trạng thái Active / Disabled. NET chỉ giữ thuộc tính riêng (khu, số máy). Đủ điều kiện L3: NET + IQR + Enterprise cần | T2 | ADR mới 0036 |
| **F2** | Chưa có hook an toàn cho module bổ trợ | `interfaces/ILoyaltyHook.sol` + library `SafeHook` (gọi với trần gas, `try/catch`, phát `HookFailed`); địa chỉ hook đọc từ `Registry.addressOf("hook.loyalty")`, chỉ gọi khi Loyalty bật ở chi nhánh và Active | interfaces / libraries | ADR 0031 bổ sung |
| **F3** | Khai module của contract ở 2 nơi, có thể lệch | Ledger kiểm thêm `Registry.moduleOf(poster) == license.moduleId` khi ghi; lệch thì từ chối. Nâng cấp Ledger nhỏ | T2 | ADR 0031 bổ sung |
| **F4** | Chưa có quy trình cắm module | `script/DeployModule.s.sol` mẫu + mục "cắm module" trong `docs/07`; NET là lần chạy đầu | script | Claude |

## 5. Dữ liệu

### NetCatalog

| Đối tượng | Trường | Giới hạn |
|---|---|---|
| Khu | `zoneId`, `branchId`, tên, giá cơ bản / giờ, tối đa 4 khung giờ giá riêng `(phút bắt đầu, phút kết thúc, giá)`, trạng thái | ≤ 16 khu / chi nhánh |
| Mức giá | `planId`, `branchId`, tên, giá gốc / giờ, tối đa 4 khung giờ. Gắn cho khu qua `setZonePlan(zoneId, planId)` (`0` = bỏ gắn). Khu có mức giá thì `priceAt` dùng giá + khung của mức giá; sửa mức giá (`updatePlan`) đổi giá mọi khu gắn nó. Quyền NET 6 | ≤ 16 mức / chi nhánh |
| Máy trạm | `deviceId` (Resource) → `zoneId`, nhãn ("VIP-07"), trạng thái `Idle / Reserved / Maintenance / Retired`, `addedAt`, `stateAt` (lần đổi trạng thái cuối), `pcId` | ≤ 256 máy / chi nhánh (kể cả máy `Retired`) |

**pcId** (`bytes32`): định danh phần cứng của máy trạm, để máy tự nhận ra mình (`stationOfPc(pcId) → deviceId`) mà không cần nhập số máy. Quy ước client: MAC 6 byte (bỏ `:`/`-`, chữ thường) đặt căn phải trong `bytes32` (`0x0000…001122334455`). `pcId ≠ 0` duy nhất toàn hệ (`PcIdTaken`); gắn khi `addStation(deviceId, zoneId, label, pcId)` hoặc đổi / gỡ bằng `setStationPc` (quyền NET 5, khi thay card mạng). MAC không phải dữ liệu cá nhân.

Luồng Manager dựng phòng máy: `createPlan` → `createZone` → `setZonePlan` → `Resource.registerDevice(branch, 1, khoá thiết bị, tên máy)` → `addStation(…, pcId)`. Manager chỉ nhập tên máy, MAC và (không bắt buộc) thông số cấu hình.

**Máy trạm không có ví cố định** (chốt 2026-12-04). `Resource` vẫn cần một `signer` khác 0 và duy nhất, nên client dùng khoá suy từ pcId: 20 byte cuối của `keccak256("meta-net.station" ‖ pcId)` (`stationDeviceKey`). Không ai giữ khoá riêng của địa chỉ này. Thông số cấu hình (CPU, GPU, RAM, màn hình, ghi chú) là mô tả, không phải trạng thái nghiệp vụ, nên lưu ngoài chain theo pcId (`StationSpecsStore`; tạm thời trong localStorage của trình duyệt Manager, sau chuyển về máy chủ tiệm / indexer).

**Việc còn mở:** `NetSessions.startByCustomer`, `heartbeat` và `stop` đòi `msg.sender` là khoá thiết bị của máy (`_stationCaller`). Với khoá suy từ pcId, máy trạm không tự gửi được các giao dịch này. Trước khi chạy phiên on-chain cần ADR chọn cách mới, ví dụ: khách ký `PlayOn` và heartbeat bằng ví phiên (DelegateRegistry), hoặc máy chủ tiệm gửi thay (relayer có quyền NET), kèm `pcId` để xác định máy.

### NetSessions

| Đối tượng | Trường (storage, chỉ khi đang mở) |
|---|---|
| Phiên | `sessionId`, `deviceId`, `account`, `startedAt`, `chargedUntil`, `lastBeat`, `charged` (tổng đã trừ), `seq` (số lần trừ), `chargedMinutes` (số phút đã tính tiền, ADR 0037; cùng slot với `charged`) |
| Chỉ mục | `deviceId → sessionId`, `(agentId, account) → sessionId` (một phiên / máy, một phiên / khách / agent) |

Phiên đóng: xoá khỏi storage, ghi FullDB `net_sessions` (máy, khách, chi nhánh, thời lượng, tổng trừ, lý do đóng, `chargedSeconds`) + event `SessionClosed`. `chargedSeconds` (nối cuối `SessionRecord`) không gồm phần bị bỏ qua do `MAX_CHUNK`; bản ghi cũ không có trường này (client trả `null`).

**Trạng thái máy (`NetCatalog.setStationState`):**

```text
          quyền 3                 quyền 4
Reserved ◄──────► Idle ◄──────────────────► Maintenance
                   ▲  │                          │
          quyền 5  │  │ quyền 5                  │ quyền 5
                   │  ▼                          ▼
                  Retired ◄────────────────────────
```

Không đổi khi máy đang có phiên (`inUse`). `Retired → Idle` cần thiết bị còn `Active` ở `Resource`, đúng module, đúng chi nhánh. Máy `Retired` không mở phiên được (`StationNotIdle`) và `NetActivity` từ chối mọi báo cáo của nó (`StationRetired`).

## 6. Máy trạng thái phiên và tính tiền

```text
              startByCustomer / startByStaff
(máy Idle) ───────────────────────────────► Đang chơi ──heartbeat──► Đang chơi
                                              │
       stop (khách) / stopByStaff / hết tiền / mất kết nối / chuyển máy (đóng rồi mở máy mới)
                                              ▼
                                          Đã đóng (xoá storage, FullDB + event)
```

| Chuyển | Ai gọi | Kiểm |
|---|---|---|
| `startByCustomer(deviceId, account, deadline, sig)` | **khoá máy trạm** (Resource) | máy Idle, thuộc chi nhánh, NET bật; `sig` EIP-712 `PlayOn(deviceId, nonce, deadline)` của địa chỉ đăng nhập hoặc ví phiên của khách (resolve về `account`); khách chưa có phiên; số dư ≥ giá 1 phút |
| `startByStaff(deviceId, account)` | nhân viên quyền NET 0 | như trên, không cần khách ký (khách đứng ở quầy) |
| `heartbeat(deviceId)` | khoá máy trạm | tính tiền phần `[chargedUntil, now]`, **tối đa `MAX_CHUNK` = 10 phút mỗi lần**; thiếu tiền thì trừ phần đủ (làm tròn xuống phút) và đóng phiên "hết tiền" |
| `stop(deviceId)` | khoá máy trạm (khách đăng xuất) | tính phần cuối rồi đóng |
| `stopByStaff(deviceId)` | quyền NET 1 | tính phần cuối rồi đóng |
| `closeStale(deviceId)` | **ai cũng gọi được** | `now − lastBeat > STALE` (đề xuất 3 phút): đóng, chỉ tính tới `lastBeat + 1 phút` — máy treo không làm khách mất tiền |
| `move(fromDevice, toDevice)` | quyền NET 2 | đóng phiên cũ (tính tiền), mở phiên mới cùng khách, máy mới Idle |
| `refund(sessionRef, amount, reason)` | quyền NET 7 (chỉ Manager) | `Ledger.refundSale` trên bút toán gốc; trần = đã trừ |

**Tính tiền:**
- Đơn vị: **phút**, giá theo khu tại thời điểm tính; mỗi lần trừ `walletSpend` với `refId = keccak256(sessionId, seq)` → không trừ trùng.
- Giờ chơi chưa đủ phút cộng dồn sang lần sau (không làm tròn lên mỗi heartbeat). Phần xu lẻ (giá không chia hết cho 60) cũng giữ trong phiên (`rem`) và cộng vào lần sau: tổng thu luôn bằng `floor(Σ phút × giá / 60)` — 2 giờ ở 10.000 xu/giờ thu đúng 20.000.
- `MAX_CHUNK` bảo đảm: NET bị tạm dừng / máy mất mạng lâu thì **không** tính dồn quá 10 phút khi chạy lại; phần vượt được bỏ qua hẳn (`chargedUntil` nhảy tới thời điểm tính), lần sau không trừ bù. Máy trạm là khoá của chủ quán nên việc "cố tình heartbeat thưa" chỉ làm chủ quán thiệt, và `closeStale` vẫn đóng được sau 3 phút im.
- Thuế: Ledger tách theo thuế suất chi nhánh (giá đã gồm thuế).

**Gas (ngân sách).** Đo như `core-ledger.md` mục 8 (test với `MockFullDB`, chi phí thật phụ thuộc giá ghi FullDB). Ngân sách tách hai phần để NET không gánh chi phí của Ledger:

| Thao tác | Phần NET (không kể lệnh gọi Ledger) | Cả giao dịch (đo N2) | Ngân sách cả giao dịch |
|---|---|---|---|
| `startByCustomer` | ≈ 281k (lạnh: EIP-712, Resource, Delegate, Users, Catalog) | ≈ 281k | ≤ 300k |
| `heartbeat` (lần đầu trong ngày) | ≈ 54k | ≈ 1,338k | ≤ 1.5M |
| `heartbeat` (đã có bộ đếm ngày) | ≈ 34k | ≈ 1,173k | ≤ 1.5M |
| `stop` có trừ tiền | ≈ 97k (nhật ký FullDB qua library `NetSessionsRecorder`) | ≈ 2,069k (bút toán Ledger ≈ 1,285k + nhật ký `net_sessions` ≈ 687k) | ≤ 2.2M |

Chi phí chính là hai bản ghi FullDB (mock ≈ 0,93M / bản ghi Ledger). Nếu giá ghi FullDB thật cao thì cách giảm là heartbeat thưa hơn (đổi `MAX_CHUNK`/chu kỳ ở máy trạm), không đổi hợp đồng.

## 7. Cô lập lỗi

| Sự cố | Hành vi |
|---|---|
| NET `Paused` | mọi hàm ghi NET revert; Ledger từ chối bút toán NET; khi mở lại, lần tính đầu tối đa 10 phút |
| Loyalty lỗi | hook `try/catch` → `HookFailed`; đóng phiên vẫn thành công; Loyalty `replay` sau |
| Bản NET mới tính sai | quay proxy `NetSessions` về bản cũ; bút toán sai hoàn bằng `refund` (Manager) |
| FullDB lỗi | theo ADR 0032 (chờ đội chain): `net_sessions` là "nhật ký" |
| Máy treo | `closeStale` bởi bất kỳ ai, tính tới lần heartbeat cuối |

## 8. Kiểm thử

- **Unit:** từng chuyển trạng thái, từng điều kiện từ chối, giá theo khung giờ (khung qua nửa đêm), phút lẻ cộng dồn, hết tiền giữa chừng, chữ ký khách (sai người ký, hết hạn, dùng lại), nhân viên không trực bị từ chối.
- **Module chết:** NET `Paused` giữa phiên → IQR và nạp ví vẫn chạy; mở lại chỉ tính ≤ 10 phút.
- **Invariant:** tổng `charged` các phiên = tổng NET `GROSS` trong `Ledger.moduleRollup`; một phiên / máy, một phiên / khách; không phiên nào bị trừ vượt thời gian thực đã trôi; số dư khách không âm.
- **Đầu cuối:** `docs/09` bước 5, 6, 10, 13 (chơi ở chi nhánh khác bằng ví chung → doanh thu chi nhánh nạp + phục vụ hộ).

## 9. Chuyển dữ liệu từ hệ cũ

| Hệ cũ | Hệ mới |
|---|---|
| `NetCafeUserV3` (tài khoản) | `AgentUserRegistry` (đã có) |
| Máy, nhóm máy, bảng giá (`NetCafeManagementV3`, station) | `Resource` (máy) + `NetCatalog` (khu, giá) |
| Số dư xu chính | `Ledger` (bút toán nạp chuyển đổi, túi theo chi nhánh) |
| Phiên đang mở | **Không chuyển**: đóng hết trên hệ cũ lúc cắt chuyển |
| Bộ đếm dashboard on-chain | Không chuyển; lịch sử cũ đọc từ hệ cũ / FullDB |

## 10. Thứ tự làm

| Bước | Việc | Phụ thuộc |
|---|---|---|
| N0 | Sửa chuẩn: ADR 0036 + `Resource` (F1), `ILoyaltyHook` + `SafeHook` (F2), Ledger kiểm `moduleOf` (F3), `DeployModule` mẫu (F4) | duyệt mục 4 |
| N1 | `NetCatalog`: khu, giá theo khung giờ, máy ↔ khu, trạng thái máy | N0 |
| N2 | `NetSessions`: máy trạng thái, tính tiền, đóng do hết tiền / mất kết nối, chuyển máy, hoàn tiền | N1 |
| N3 | Test module chết, invariant, đầu cuối; ngân sách gas | N2 |
| N4 | Cắm NET bằng `DeployModule`; nối UI cyber (phòng máy, quầy) vào contract | N3 |

## 11. Câu hỏi cần người dùng chốt

1. **Tính tiền theo phút** (giờ chơi lẻ cộng dồn, không làm tròn lên) — đồng ý?
2. **Nhịp heartbeat** của máy trạm: đề xuất **1 phút**; máy im quá **3 phút** thì ai cũng đóng phiên được và chỉ tính tới lần heartbeat cuối.
3. **Số dư tối thiểu để mở máy**: đủ 1 phút chơi theo giá khu, hay một mức cố định (ví dụ 5.000 xu)?
4. **Mở máy không cần khách ký** (nhân viên mở hộ ở quầy) — giữ quyền này (bit 0) hay bắt buộc khách xác nhận bằng OTP / QR?
5. **Trần mỗi bút toán** của NET ở Ledger: đề xuất 500.000 xu (một lần trừ ≤ 10 phút nên thực tế rất nhỏ; trần chỉ chặn lỗi).
6. **Gói giờ (combo)** và **đặt máy có cọc**: để sau MVP như đề xuất?

## 12. Hoạt động máy và ứng dụng — `NetActivity` (ADR 0037)

Phục vụ dashboard `apps/platform-v2` (UI connect-wallet): trạng thái từng máy, phiên mở máy, giờ dùng theo giờ / ngày, máy đồng thời cao nhất, danh mục game/app, lần mở game/app, tổng lượt và thời gian theo game. Hệ cũ cộng dồn mọi số đó on-chain (`NetCafeStation`, `BranchDashboard`); hệ mới giữ đúng L6: storage chỉ có trạng thái sống, thống kê cộng từ FullDB.

### 12.1 Kiểm tra kiến trúc (`docs/02` mục 11)

| # | Câu hỏi | Trả lời |
|---|---|---|
| 1 | Tầng, contract, câu hỏi | T3, contract mới `NetActivity`: "máy nào đang bật, đang chạy ứng dụng gì; máy nào cài ứng dụng nào?". `NetCatalog` thêm `Retired`, `addedAt`, `stateAt` (câu hỏi không đổi). `NetSessions` thêm `chargedMinutes` (câu hỏi không đổi) |
| 2 | Dưới T3? | Không |
| 3 | Tên module dưới T3 | Không |
| 4 | Chết thì sao | Không ai gọi `NetActivity` (lõi, `NetSessions`, Ledger đều không phụ thuộc nó): `NetActivity` lỗi / tạm dừng thì phiên chơi và tính tiền vẫn chạy. NET `Paused` → mọi hàm ghi `NetActivity` revert (test `test_presence_rejectsWrongCaller_retiredStation_pausedNet`) |
| 5 | Chạm tiền | Không |
| 6 | Kích thước | `NetActivity` 19.574 B (+ library `NetActivityRecorder` 4.109 B); `NetCatalog` 14.870 B; `NetSessions` 19.430 B |
| 7 | Lịch sử / thống kê | FullDB `net_app_runs`, `net_uptime`, `net_sessions` (+ `chargedSeconds`) + event. Không bộ đếm on-chain |
| 8 | Dữ liệu cũ | Danh mục game cũ nhập được bằng `createApp`; thống kê cũ không chuyển (như `net_sessions`) |
| 9 | Nâng cấp | T3, review thường; ADR 0037 vì đổi chi phí vận hành (giao dịch máy trạm) |

### 12.2 Dữ liệu

| Đối tượng | Storage (S) | FullDB / event |
|---|---|---|
| Hiện diện máy | `deviceId → (onlineSince, lastSeen)`; `onlineSince = 0` là tắt | `net_uptime` khi một đợt bật kết thúc; `StationOnline`, `StationOffline` |
| Ứng dụng (danh mục chi nhánh) | `appId → (branchId, createdAt, installs, kind Game/App, active, name, category, publisher)`; `branchId → appIds`; `(branchId, keccak(name)) → appId` | `AppSet` |
| Ứng dụng cài trên máy | `deviceId → appIds` + vị trí (swap-pop) | `AppInstalled` |
| Lần chạy đang mở | `runId → (deviceId, appId, sessionId, startedAt, account)`; `deviceId → runIds`; `(deviceId, appId) → runId` | `AppStarted` |
| Lần chạy đã đóng | xoá | `net_app_runs`; `AppStopped` |

Giới hạn: ≤ 128 ứng dụng / chi nhánh, ≤ 128 ứng dụng cài / máy, ≤ 8 ứng dụng chạy cùng lúc / máy, ≤ 32 phần tử mỗi lần `setInstalled`, view trang ≤ 100. Tên ứng dụng 1–32 byte, duy nhất trong chi nhánh (so đúng byte — client chuẩn hoá trước khi gửi); thể loại, nhà phát hành ≤ 32 byte.

**Bản ghi FullDB** (`abi.encode(struct)`, chỉ nối thêm trường vào cuối):

| Kind | Struct | Nhãn | Slot |
|---|---|---|---|
| `net_app_runs` | `RunRecord(version, runId, agentId, branchId, deviceId, appId, sessionId, account, startedAt, endedAt, reason)` | `B`, `D`, `G<appId>`, `W` (khi có phiên) | 0 = endedAt, 1 = thời lượng, 2 = startedAt |
| `net_uptime` | `UptimeRecord(version, agentId, branchId, deviceId, onlineSince, offlineAt, reason)` | `B`, `D` | 0 = offlineAt, 1 = thời lượng, 2 = onlineSince |
| `net_sessions` | `SessionRecord(…, reason, chargedSeconds)` | `B`, `W`, `D` | 0 = endedAt, 1 = charged |

### 12.3 Máy trạng thái

**Hiện diện máy.** "Thấy lần cuối" = max(`lastSeen` ở NetActivity, `lastBeat` của phiên NET đang mở trên máy). `PRESENCE_TTL` = 5 phút.

```text
             ping / bất kỳ báo cáo nào của máy
  Offline ──────────────────────────────────────► Online ──ping──► Online (dời lastSeen)
     ▲                                              │
     │  shutdown (máy báo)            → net_uptime Shutdown, đóng mọi lần chạy (Shutdown)
     └──closeStale (ai cũng gọi) / báo cáo kế tiếp sau khi im > TTL
                                      → net_uptime Stale ở lần thấy cuối, đóng mọi lần chạy (Stale)
```

| Chuyển | Ai gọi | Kiểm |
|---|---|---|
| `ping(deviceId)` | khoá máy trạm | máy Active ở Resource, đúng `deviceId`, NET ghi được ở chi nhánh, máy có trong `NetCatalog` và chưa `Retired`. Đợt cũ đã im > TTL thì đóng Stale rồi mở đợt mới |
| `shutdown(deviceId)` | khoá máy trạm | đang Online (`NotOnline`); im > TTL thì ghi Stale ở lần thấy cuối, không thì Shutdown ở bây giờ |
| `closeStale(deviceId)` | ai cũng gọi | Online và im > TTL (`NotStale`), kể cả heartbeat phiên NET |
| `registerApp`, `setInstalled`, `appStarted`, `appStopped` | khoá máy trạm | như `ping` (mỗi báo cáo cũng là tín hiệu sống) |

**Lần chạy ứng dụng.**

```text
           appStarted                      appStopped (Closed)
(không có) ──────────► Đang chạy ──────────────────────────────► Đã đóng (xoá storage, net_app_runs + AppStopped)
                          │  shutdown (Shutdown) / im > TTL rồi closeStale hoặc báo cáo kế tiếp (Stale, ở lần thấy cuối)
                          └──────────────────────────────────────►
```

| Chuyển | Kiểm |
|---|---|
| `appStarted(deviceId, appId)` | ứng dụng thuộc chi nhánh của máy (`WrongBranch`), đang dùng (`AppInactive`), đã cài trên máy (`NotInstalled`), chưa chạy trên máy này (`AppRunning`), < 8 lần chạy đang mở (`TooManyRuns`). Ghi `sessionId` + `account` của phiên NET đang mở trên máy (0 nếu không có) |
| `appStopped(deviceId, appId)` | có lần chạy (`NoRun`); nếu lần chạy vừa bị đóng Stale trong chính lệnh này (máy quay lại sau khi im lâu) thì không làm gì |

**Danh mục và cài đặt.**

| Hàm | Ai | Ghi chú |
|---|---|---|
| `createApp(branchId, kind, name, category, publisher)` | quyền NET 5 (Manager) | tên trùng → `AppExists` |
| `registerApp(deviceId, …)` | khoá máy trạm | tên đã có thì trả id cũ (máy tự khai game nó thấy) |
| `updateApp(appId, kind, category, publisher)` | quyền NET 5 | tên không đổi (là khoá) |
| `setAppActive(appId, active)` | quyền NET 5 | tắt: không cài mới, không mở mới; lần chạy đang mở vẫn đóng được |
| `setInstalled(deviceId, add[], remove[])` | khoá máy trạm | đồng bộ: bỏ qua phần tử đã đúng trạng thái; cài ứng dụng đang tắt → `AppInactive`; gỡ ứng dụng đang chạy → `AppRunning` |

### 12.4 Nhịp báo của máy trạm

- Đang có phiên NET: `NetSessions.heartbeat` (1 phút) đã đủ làm tín hiệu sống; **không** cần `ping`.
- Không có phiên: `ping` mỗi 2–4 phút (< `PRESENCE_TTL` = 5 phút).
- Khởi động: `ping` → `setInstalled` (đồng bộ danh sách game quét được; game mới thì `registerApp` trước). Tắt máy: `shutdown`.
- Mở / đóng game: `appStarted` / `appStopped`. Chỉ báo game/app có trong danh mục; tiến trình hệ thống bỏ qua.

### 12.5 Gas (ngân sách)

Đo bằng `forge test --gas-report` (mỗi lệnh một giao dịch, slot lạnh), `MockFullDB`:

| Thao tác | Đo | Ngân sách |
|---|---|---|
| `ping` (đang Online) | ≈ 106k | ≤ 150k |
| `appStarted` | ≈ 190k (≈ 270k nếu có phiên NET, lần đầu) | ≤ 300k |
| `appStopped` (ghi `net_app_runs`) | ≈ 0,85M (≈ 1,46M lần đầu của agent) | ≤ 1,5M |
| `shutdown` / `closeStale` | ≈ 0,7M + ≈ 0,8M × số ứng dụng đang chạy | tối đa 8 lần chạy ≈ 7M — máy nên `appStopped` trước khi `shutdown` |
| `setInstalled` (1 ứng dụng) | ≈ 200k | ≤ 32 ứng dụng / lần |

Chi phí chính là bản ghi FullDB. Relayer trả gas hộ khoá máy trạm phải tính thêm: 2 giao dịch / lần mở game, 1 giao dịch / 3 phút máy rảnh.

### 12.6 Dashboard đọc từ đâu

Client: `@meta-platform/chain` → `src/net/activity.ts` (trạng thái sống), `src/net/history.ts` (FullDB + phép cộng), `src/net/floor.ts` (khu, máy, phiên đang mở). Mock: `createMockNetActivity`, `createMockNetHistory`, `createMockNetFloor`.

| Trường UI (`apps/platform-v2`) | Nguồn hệ mới |
|---|---|
| `ChainStation.online`, `lastActiveAt` | `NetActivity.presenceBatch` → `fetchStationPresence` |
| `ChainStation.occupied`, `currentUserName` | `NetCatalog.getStation.inUse`, `NetSessions.getSession.account` → `fetchBranchFloor` |
| `ChainStation.maintenance`, máy ngừng dùng | `NetCatalog` `state` = `maintenance` / `retired` |
| `stationSeries` (thêm / ngừng / kích hoạt lại theo ngày) | Gần đúng từ `addedAt`, `stateAt` + `state`; chính xác cần indexer đọc event `StationSet` (để sau) |
| `closedSessions`, `ChainClosedSession.chargedSeconds/chargedAmount` | `net_sessions` → `fetchClosedSessions` (`chargedSeconds`, `charged`) |
| `sessionHourly` (starts, ends, usageSeconds) | `usageByHourOfDay(sessionIntervals(closed) + liveSessionIntervals(floor, now))` |
| `daily[].usageSeconds`, `sessions` | `usageByDay` |
| `daily[].onlineStationPct` | `usageByDay(uptimeIntervals(fetchUptimes) + đợt đang bật)` ÷ (số máy × 86.400) |
| `peakConcurrent.peaks`, `activeNow` | `peakConcurrentByDay`; `activeNow` = số máy `inUse` |
| `stationUsage` | `usageByStation` |
| `catalog` (`ChainCatalogGame`) | `fetchAppCatalog` (`installs` = số máy cài, `createdAt` = lần đầu thấy); `plays` toàn thời gian = `countAppRuns` |
| `games` (`ChainGameRange`) | `usageByApp(fetchAppRuns + lần chạy đang mở)` ghép tên / thể loại / nhà phát hành từ danh mục |

Khoảng thời gian: `[from, to)` theo giây; ngày / giờ theo `tzOffsetMinutes` của chi nhánh. Đọc mặc định tối đa 5.000 bản ghi mỗi loại; khi có indexer thì thay nguồn, contract không đổi.

### 12.7 Kiểm thử

`test/modules/net/NetActivity.t.sol` (21 test): mọi chuyển trạng thái hiện diện (Offline→Online, Online→Online, Shutdown, Stale qua `closeStale`, Stale khi báo cáo lại, shutdown sau khi im), heartbeat phiên NET giữ Online, từ chối sai khoá / máy chưa thêm / máy `Retired` / NET `Paused`; danh mục (tạo, trùng, sai tên/loại, chỉ Manager, máy tự khai, trần 128); cài đặt (đồng bộ, bỏ qua, sai chi nhánh, ứng dụng tắt, gỡ khi đang chạy, lô quá lớn); lần chạy (mở/đóng + bản ghi FullDB, không phiên, từ chối, trần 8 + swap-pop, shutdown đóng hết, Stale đóng ở lần thấy cuối, `closeStale`); gas. `NetCatalog.t.sol`: `test_retireAndReactivate`. `NetSessions.t.sol`: `chargedMinutes`, `chargedSeconds` không gồm phần bỏ qua `MAX_CHUNK`. `DeployNet.t.sol`: cắm `NetActivity`, diễn tập mở game.

### 12.8 Để sau

- Chuỗi thêm / ngừng / kích hoạt lại máy theo ngày chính xác: indexer đọc `StationSet` (hoặc kind FullDB riêng nếu cần trước khi có indexer).
- Thành viên hoạt động theo ngày (`activeMembers`): cộng ví khác nhau từ `net_sessions` (`W`) — client làm được, chưa viết helper.
- Nếu đọc FullDB theo trang quá chậm cho khoảng dài: ADR mới cho bộ đếm ngày (phương án B của ADR 0037) hoặc indexer.
