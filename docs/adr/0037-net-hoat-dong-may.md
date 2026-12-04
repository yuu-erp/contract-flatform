# 0037. NET ghi nhận hoạt động máy và ứng dụng — `NetActivity`, thống kê qua FullDB

- Trạng thái: **Đề xuất** — chờ người dùng duyệt (chạm chi phí vận hành: số giao dịch của máy trạm)
- Ngày: 2026-12-04
- Người duyệt: người dùng (chi phí vận hành), Claude (kỹ thuật)

## Bối cảnh

Dashboard `frontend/apps/platform-v2` (UI connect-wallet) cần: trạng thái từng máy (online/offline, đang có khách, bảo trì, thêm/ngừng/kích hoạt lại, lần hoạt động cuối), phiên mở máy (bắt đầu/kết thúc, giây tính phí, số tiền), giờ dùng theo giờ trong ngày và theo ngày, số máy đồng thời cao nhất, danh mục game/app cài trên máy, từng lần mở game/app và tổng lượt/thời gian theo game.

Hệ cũ (meta-iqr `NetCafeStation`, `BranchDashboard`) cộng dồn mọi số đó vào storage ngay trong luồng nóng (bộ đếm theo giờ, ngày, tháng, năm, theo game, theo máy). Đó đúng là thứ luật L6 cấm (`docs/02` mục 4, `docs/05` mục 2).

Hệ mới đang có:
- `NetCatalog`: máy ↔ khu, trạng thái `Idle / Reserved / Maintenance`, cờ `inUse`. **Thiếu** trạng thái ngừng dùng, thời điểm thêm máy.
- `NetSessions` (19,1 KB): phiên đang mở; phiên đóng ghi FullDB `net_sessions`. **Thiếu** "giây tính phí" trong bản ghi. Chỉ có tín hiệu sống của máy khi đang có phiên (`heartbeat`).
- Không có chỗ cho: máy bật/tắt khi không có khách, danh mục ứng dụng, lần chạy ứng dụng.

## Quyết định

1. **Contract mới trong module NET (T3): `NetActivity`** — câu hỏi: *"Máy nào đang bật, đang chạy ứng dụng gì; máy nào cài ứng dụng nào?"*. Không nhét vào `NetSessions` (gần trần 20 KB, câu hỏi khác) hay `NetCatalog` (cấu hình giá/khu).
2. **Storage chỉ giữ trạng thái đang sống và cấu hình** (đúng L6):
   - hiện diện máy: `onlineSince`, `lastSeen` (đang bật từ khi nào, thấy lần cuối khi nào);
   - danh mục ứng dụng theo chi nhánh (tên, loại game/app, thể loại, nhà phát hành, đang dùng) + số máy đang cài (trạng thái sống, không phải lịch sử);
   - ứng dụng cài trên từng máy (danh sách có vị trí, swap-pop, trần);
   - lần chạy ứng dụng **đang mở** (xoá khi đóng).
3. **Lịch sử và thống kê chỉ đi FullDB + event**, không bộ đếm on-chain:
   - `net_app_runs`: mỗi lần chạy ứng dụng đã đóng (máy, ứng dụng, phiên, khách, bắt đầu, kết thúc, thời lượng, lý do).
   - `net_uptime`: mỗi đợt máy bật (bật lúc, thấy lần cuối, lý do tắt).
   - `net_sessions` (đã có): nối thêm trường `chargedUntil` để ra "giây tính phí".
   - Giờ dùng theo giờ/ngày, máy đồng thời cao nhất, tổng lượt/thời gian theo game, theo máy: client (hoặc indexer sau này) cộng từ các bản ghi trên. `HistoryIndex.search` trả `total` nên "số lượt" trong khoảng chỉ cần một truy vấn.
4. **`NetCatalog`**: thêm trạng thái `Retired` (ngừng dùng máy; kích hoạt lại về `Idle`) và nối thêm `addedAt`, `stateAt` vào `Station`. Máy `Retired` vẫn chiếm suất trong trần 256 như thiết bị Disabled của `Resource` (ADR 0036).
5. **Ai báo**: khoá máy trạm (`Resource.requireActiveDevice`) báo bật/tắt, ứng dụng cài, mở/đóng ứng dụng. Quản lý danh mục ứng dụng (tạo, sửa, tắt) là Manager (quyền NET 5). Máy treo: ai cũng gọi `closeStale` được, kết thúc ở lần thấy cuối — giống `NetSessions.closeStale`.
6. **Nhịp báo**: đang có phiên thì `NetSessions.heartbeat` đã là tín hiệu sống (`NetActivity` đọc `lastBeat`), máy không phải gửi thêm. Không có phiên thì máy gửi `ping` thưa (đề xuất 2–4 phút, `PRESENCE_TTL` = 5 phút).

## Phương án đã cân nhắc

| | Cách | Vì sao không chọn |
|---|---|---|
| A | Chép bộ đếm của hệ cũ vào storage (giờ, ngày, game, máy) | Vi phạm L6; hàm ghi nóng đắt dần; hệ cũ đã chứng minh khó bảo trì |
| B | Ngoại lệ L6 như bộ đếm ngày của Ledger: chỉ đỉnh đồng thời + giờ dùng theo giờ/ngày on-chain | Đỉnh đồng thời và giờ dùng tính lại được chính xác từ `net_sessions` (sweep line); không có quyết định ghi nào cần số đó. Giữ làm phương án dự phòng nếu đọc FullDB quá chậm (cần ADR mới) |
| C | Máy báo lần chạy ứng dụng **sau khi** xong (một giao dịch) | Rẻ hơn một nửa, nhưng mất "đang chạy gì" và thời điểm do máy tự khai, không theo `block.timestamp` |
| **D (chọn)** | `NetActivity` giữ trạng thái sống; lịch sử FullDB | Đúng L4, L6; dashboard đọc được ngay qua FullDB khi chưa có indexer |

## Hệ quả

- Thêm `NetActivity` vào bảng `docs/02` mục 3; module NET có 3 contract. `DeployNet` cắm cả ba (NET chưa deploy lên chain 991 nên không cần script cắm thêm).
- Quyền: không thêm bit mới; danh mục ứng dụng dùng quyền NET 5 (Manager).
- Chi phí vận hành: mỗi lần chạy ứng dụng = 2 giao dịch của máy (mở, đóng) + 1 bản ghi FullDB; mỗi đợt bật máy = 1 bản ghi FullDB. Relayer trả gas hộ cho khoá máy trạm cần tính thêm khoản này.
- Đọc dashboard phụ thuộc tốc độ `HistoryIndex.search` theo trang (100 bản ghi/trang). Khi có indexer thì chuyển sang indexer, contract không đổi.
- Không chuyển dữ liệu thống kê từ meta-iqr (giống `net_sessions`, `docs/modules/net.md` mục 9); danh mục game cũ nhập được bằng `createApp`.
