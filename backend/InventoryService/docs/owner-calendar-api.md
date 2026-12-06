# API lịch thiết bị cho chủ kho

Trang `/own/products/calendar` dùng JWT của chủ kho cho cả Inventory và Rental. Chủ kho được xác định từ `sub`. API lịch không nhận ID tổ chức hoặc ID chủ kho làm bộ lọc quyền.

## Đọc lịch và lịch sắp tới

```http
GET /api/v1/inventory/owner-calendar?from=2026-12-01&to=2026-12-31&snapshotDate=2026-12-03&page=1&pageSize=20
GET /api/v1/inventory/owner-calendar/upcoming?page=1&pageSize=20
```

`from` và `to` bao gồm cả hai đầu, cách nhau tối đa 6 tháng. Dùng ngày nghiệp vụ `Asia/Ho_Chi_Minh`. Có thể lùi về ngày đã qua để đọc các mục giao kỳ xem. Máy đã nhả xem trong đơn hàng. `snapshotDate` mặc định là hôm nay. `page` bắt đầu từ 1 và `pageSize` từ 1 đến 100, mặc định 20.

Bộ lọc tùy chọn gồm `listingId`, `equipmentTypeId`, `categoryId`, `q` và `status`. Từ khóa tối đa 200 ký tự và tìm trên tên, model, mã máy hoặc serial. Khi lọc danh mục, backend lấy các loại thiết bị tương ứng từ Catalog. Nếu Catalog không trả được thông tin danh mục để hiển thị, nhóm vẫn có `equipmentTypeId` và `categoryIds` có thể là `null`. Backend dùng tối đa 2 giây để bổ sung danh mục cho toàn bộ phản hồi.

| `status` | Điều kiện |
| --- | --- |
| `Available` | Máy và listing nhận thuê, rảnh trong toàn bộ khoảng xem |
| `Rental` | Có phân bổ thuê giao khoảng xem |
| `Blocked` | Có chặn thủ công giao khoảng xem |
| `Unavailable` | Máy tạm dừng, listing không hoạt động hoặc có hold kỹ thuật giao khoảng xem |

Trong response:

- `totalCount` là số máy khớp lọc trước phân trang. `statistics` gồm `total`, `available`, `rental`, `blocked`, `unavailable` trên toàn kho tại `snapshotDate`. `days` có các bộ đếm tương tự cho toàn bộ máy khớp lọc. Mỗi máy được đếm theo thứ tự thuê, chặn, không sẵn sàng, sẵn sàng. Một máy có thể khớp nhiều bộ lọc nếu có các mục khác nhau trong kỳ.
- Mỗi phần tử `groups` có `listing`, `thumbnailUrl`, `categoryIds`, và `assets`. Dùng `listing.listingId` làm khóa. `listing` có `totalAssetCount`, `matchedAssetCount` và `pageAssetCount`. Nhóm không có máy trên trang trả `assets: []` và vẫn có số tổng hợp.
- Mỗi phần tử `groups[].assets[]` có `asset` với các trường `assetId`, `listingId`, `assetCode`, `serialNumber`, `acceptingBookings`, `suspensionReason`, và mảng `entries` đầy đủ cho khoảng xem.
- `entries[].type` là `Allocated`, `Held` hoặc `CalendarBlock`. `endDate: null` biểu thị máy đã bàn giao, quá hạn và chưa trả. `Held` có `holdExpiresAt` (UTC), kể cả khi chưa có đơn thanh toán. `CalendarBlock` trả `reason`, `note`, `version` và `updatedAt`. `Allocated` và `Held` dùng ID phân bổ làm ID mục.
- `entries[].order` có thể rỗng. Khi có, response gồm `subOrderId`, `subOrderCode`, `rentalItemId`, `assignmentId`, `assetId`, `allocationId`, `itemStatus` và `subOrderStatus`. `orderMetadataComplete: false` báo chưa đọc đủ metadata từ Rental. Ngày và công suất vẫn do Inventory xác định.
- `upcoming` có `totalCount`, `page`, `pageSize` và `items`. Preview cùng API lịch trả tối đa ba mục. Endpoint danh sách lấy lịch thuê đã phân bổ và chặn bắt đầu từ hôm nay đến 6 tháng tiếp theo, sắp theo ngày bắt đầu rồi ID, độc lập bộ lọc timeline. Mục thuê sắp tới cũng có `order` để mở chi tiết.

Checkout giữ từng máy thật trước khi thanh toán. Hold còn thời hạn vẫn giữ công suất khi đơn đã thanh toán và chờ chủ kho xác nhận. Sau xác nhận cấp máy, Inventory chuyển mục thành `Allocated`. Hủy, từ chối hoặc hết hạn trả công suất khi hold hết hiệu lực hoặc Inventory áp dụng lệnh nhả. Trả từng máy chỉ nhả máy đã được Inventory ghi nhận trả. Máy đã bàn giao và quá ngày cuối vẫn bận đến khi có xác nhận trả hoặc thu hồi.

Khi mở một mục thuê có `order`, dùng `GET /api/v1/rental/supplier/sub-orders/{subOrderId}` và khi cần bằng chứng hoặc chi tiết của một máy dùng `GET /api/v1/rental/supplier/sub-orders/{subOrderId}/items/{rentalItemId}/units/{assignmentId}`. Đọc địa chỉ và ghi chú từ `delivery`. `renterName` là tên hồ sơ người thuê được chụp khi checkout, có thể là `null` với đơn cũ. `delivery.recipientName` là tên người nhận.

Ví dụ phần dữ liệu trả khi bộ lọc không khớp máy nào, trong khi kho vẫn có hai máy:

```json
{
  "from": "2026-12-03",
  "to": "2026-12-03",
  "snapshotDate": "2026-12-03",
  "page": 1,
  "pageSize": 20,
  "totalCount": 0,
  "statistics": { "total": 2, "available": 1, "rental": 1, "blocked": 0, "unavailable": 0 },
  "days": [
    { "date": "2026-12-03", "counts": { "total": 0, "available": 0, "rental": 0, "blocked": 0, "unavailable": 0 } }
  ],
  "groups": [],
  "upcoming": { "totalCount": 0, "page": 1, "pageSize": 3, "items": [], "orderMetadataComplete": true },
  "orderMetadataComplete": true
}
```

## Ghi chặn lịch

```http
POST /api/v1/inventory/assets/{assetId}/calendar-blocks
PATCH /api/v1/inventory/assets/{assetId}/calendar-blocks/{blockId}
DELETE /api/v1/inventory/assets/{assetId}/calendar-blocks/{blockId}?expectedVersion=7341
```

Ví dụ nội dung PATCH:

```json
{
  "startDate": "2026-12-03",
  "endDate": "2026-12-05",
  "reason": "Maintenance",
  "note": "Bảo dưỡng định kỳ",
  "expectedVersion": 7341
}
```

POST dùng cùng nội dung, bỏ `expectedVersion`. POST và PATCH trả bản ghi sau khi lưu, với `id`, `assetId`, `startDate`, `endDate`, `reason`, `note`, `createdAt`, `updatedAt` và `version`. Dùng version mới cho lần ghi tiếp theo. FE khóa trường máy khi sửa.

Giá trị `reason` gồm `Maintenance`, `OwnerReserved`, `Inspection`, `Other`. Giới hạn ghi chú 500 ký tự. Chặn bắt đầu từ hôm nay, kết thúc tối đa 6 tháng sau. Chặn đang diễn ra có thể giữ nguyên ngày bắt đầu cũ khi sửa. Chặn đã kết thúc chỉ có thể xóa.

- `400` là lỗi đầu vào, xem `errors` theo trường. Lỗi nghiệp vụ dùng mã ở `ProblemDetails.title`, nội dung ở `detail`. Lỗi bind JSON có thể trả `errors` dạng map theo tên trường.
- `403` là thiếu quyền chủ kho hoặc danh tính service; `404` là không tìm thấy máy hoặc chặn trên đúng máy.
- `409 ASSET_BLOCKED` hoặc `409 ASSET_UNAVAILABLE` là giao ngày với chặn hoặc lượt phân bổ còn chiếm máy. Khoảng trùng nằm trong `detail`. `409 STALE_INVENTORY_WRITE` yêu cầu đọc lại trước khi ghi.
- DELETE thành công trả `204`. Client lịch mới gửi version. Request DELETE cũ không có version giữ hợp đồng hiện tại.

## Realtime và triển khai

Kết nối SignalR qua `/api/v1/rental/hubs/orders`. Đăng ký `InventoryCalendarChanged` và `SupplierSubOrderChanged`. Sự kiện lịch có `eventId`, `listingId`, `assetIds`, `from`, `to`, `changeType`, `occurredAt`. `assetIds: []` chỉ thay đổi cấp listing. Khoảng ngày gồm hai đầu; cận `null` biểu thị không giới hạn về phía đó. PATCH bao phủ cả khoảng cũ và mới.

Trên cùng domain ứng dụng, dùng cookie phiên hiện có và kết nối đúng đường dẫn hub, gồm cả bước `negotiate`. Dùng ID để gộp sự kiện lặp. Sau khi kết nối hoặc kết nối lại, lấy snapshot mới. SSR dùng API lịch để lấy dữ liệu đầu tiên. Khi nhận sự kiện, so cận ngày bao gồm hai đầu và coi cận `null` là mở.
- Làm mới timeline nếu khoảng sự kiện giao `from..to` và có thể ảnh hưởng bộ lọc hiện tại. Một máy đổi trạng thái có thể mới vào tập kết quả.
- Làm mới KPI nếu khoảng sự kiện chứa `snapshotDate`, độc lập bộ lọc timeline.
- Làm mới lịch sắp tới nếu khoảng sự kiện giao từ hôm nay đến 6 tháng tới, độc lập bộ lọc timeline.
- Vì `owner-calendar` trả cả ba phần, gộp thay đổi trong khoảng 250 ms thành một lần tải lại nếu bất kỳ phần nào cần cập nhật. Nếu có sự kiện mới khi request đang chạy, tải lại một lần nữa sau khi request kết thúc. `SupplierSubOrderChanged` làm mới dữ liệu đơn liên quan.

Áp dụng migration của Inventory và Rental trước khi FE dùng contract. Lần rollout đầu của Inventory phải ngừng toàn bộ replica cũ ghi dữ liệu trước khi chạy migration, rồi khởi động bản mới. Script `scripts/deploy-inventoryservice.sh` đã dừng service trước bước migration đối với môi trường Compose. Với môi trường nhiều replica, giữ cùng thứ tự để giữ đúng lịch phát hold hết hạn khi chuyển phiên bản. Inventory cần `Services__Rental__BaseUrl` và khóa nội bộ khớp Rental. Gateway chặn endpoint metadata nội bộ. Topic mới `inventory.calendar.events.v1` do Inventory provision khi cơ chế provision topic được bật. Các môi trường quản lý topic riêng cần tạo topic trước rollout. Những lượt giữ và bàn giao đang có khi chạy migration được đưa vào lịch phát. Rental dùng `OrderHub__BackplaneConnectionString` trỏ Valkey để phát tới các kết nối trên nhiều replica. Theo dõi độ trễ outbox, consumer lag và lỗi kết nối SignalR.
