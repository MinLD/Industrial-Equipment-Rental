# Yêu cầu backend cho lịch sử dụng thiết bị

Trang frontend: `/own/products/calendar` và tab Lịch sử dụng tại `/own/products/{id}`. Các mục 1–7 lưu yêu cầu ban đầu. Frontend đã được nối theo contract backend bàn giao; trạng thái đối chiếu và phần còn thiếu nằm ở mục 8.

**Phạm vi nghiệp vụ:** xem lịch thuê theo từng máy vật lý và quản lý khoảng chặn lịch. Không bổ sung nghiệp vụ khách đặt trước máy. Lịch thuê phát sinh từ đơn hàng; người dùng chỉ tạo/sửa/xóa khoảng chặn trên trang lịch.

## 1. Kiểm tra và tận dụng API hiện có

Frontend đã khai báo và có action gọi các API sau:

- `GET /api/v1/inventory/equipment-listings/{listingId}/calendar?from=...&to=...`: số lượng khả dụng/chiếm dụng/bị chặn theo ngày của một sản phẩm.
- `GET /api/v1/inventory/assets/{assetId}/calendar`: lịch của một máy vật lý.
- `POST /api/v1/inventory/assets/{assetId}/calendar-blocks`: tạo khoảng chặn.
- `DELETE /api/v1/inventory/assets/{assetId}/calendar-blocks/{blockId}`: xóa khoảng chặn.

BE kiểm tra API thực tế để tái sử dụng hoặc mở rộng. Chưa thấy API sửa khoảng chặn và API lịch tổng trong phần khai báo frontend; cần BE xác nhận trước khi tạo mới. Các tên endpoint bổ sung bên dưới là đề xuất.

## 2. Cung cấp dữ liệu lịch tổng theo tổ chức

Cần API đọc gộp để hiển thị lịch của nhiều sản phẩm và nhiều máy, thay vì FE phải gọi lịch riêng cho từng máy.

Có thể bổ sung `GET /api/v1/inventory/owner-calendar` hoặc mở rộng API tương đương đang có.

### Tham số cần hỗ trợ

- Khoảng ngày `from`, `to` và ngày dùng tính thống kê `snapshotDate`.
- Lọc theo sản phẩm, danh mục và trạng thái khả dụng.
- Tìm theo tên sản phẩm, model, mã máy hoặc số serial.
- Phân trang, có tổng số kết quả và thứ tự ổn định.

Phạm vi tổ chức phải xác định từ phiên đăng nhập và quyền của người gọi, không tin trực tiếp ID tổ chức do client gửi.

### Dữ liệu cần trả

**Sản phẩm/nhóm máy:** ID sản phẩm, tên, model, ảnh đại diện, danh mục và số lượng máy. Nhóm bằng ID sản phẩm, không gộp các sản phẩm chỉ vì trùng chuỗi model.

**Từng máy vật lý:** ID máy, mã máy, serial, trạng thái nhận thuê (`acceptingBookings`), lý do ngừng nhận thuê nếu có và các mục lịch giao với khoảng đang xem.

**Mục lịch thuê:** ID mục lịch, ID máy, ngày bắt đầu/kết thúc, ID/mã đơn con, ID dòng thuê, ID gán máy và trạng thái đơn liên quan. Một đơn thuê hai máy phải thể hiện đúng hai máy đã gán, không nhầm số dòng thiết bị với số lượng máy.

**Mục chặn lịch:** ID khoảng chặn dùng được cho thao tác sửa/xóa, ID máy, ngày bắt đầu/kết thúc, lý do, ghi chú và phiên bản dữ liệu để kiểm soát cập nhật đồng thời.

**Thông tin xem chi tiết:** trả kèm hoặc có API đọc theo nhu cầu để lấy thông tin máy, kỳ thuê, đơn thuê, tên khách và địa chỉ giao máy/ghi chú nếu có. BE xác nhận nguồn tên khách; không mặc định lấy tên người nhận máy làm tên khách thuê. Không cần tạo thực thể “công trình” mới chỉ để khớp dữ liệu mock.

### Thống kê và tổng hợp

- Thống kê đầu trang tính trên toàn bộ máy thuộc phạm vi tổ chức tại `snapshotDate`, độc lập bộ lọc như giao diện hiện tại.
- Tổng hợp theo ngày và theo nhóm tính trên toàn bộ kết quả khớp bộ lọc, không chỉ trên trang dữ liệu đang trả.
- Phân biệt số máy toàn nhóm, số máy khớp lọc và số máy trong trang; không đếm một máy nhiều lần khi có nhiều mục lịch.
- Khi phân trang máy, vẫn trả đủ các mục lịch của máy đó giao với khoảng xem hoặc có cơ chế tải tiếp rõ ràng; không cắt dữ liệu rồi khiến FE hiểu nhầm là máy trống.

Ý nghĩa bộ lọc hiện tại: **Sẵn sàng** là khả dụng trong toàn bộ khoảng xem; **Lịch thuê/Chặn lịch** là có ít nhất một mục tương ứng giao với khoảng xem. Khác với thống kê tại một ngày.

## 3. Hoàn thiện tạo, sửa và xóa khoảng chặn

### Tạo khoảng chặn

Tái sử dụng POST hiện có với dữ liệu:

```json
{
  "startDate": "2026-12-03",
  "endDate": "2026-12-05",
  "reason": "Maintenance",
  "note": "Bảo dưỡng định kỳ."
}
```

Giữ đúng bốn lý do hiện có:

- `Maintenance`: Bảo trì.
- `OwnerReserved`: Dùng nội bộ; không phải khách đặt trước.
- `Inspection`: Kiểm định.
- `Other`: Khác.

### Sửa khoảng chặn

Nếu backend chưa có, bổ sung API tương đương:

`PATCH /api/v1/inventory/assets/{assetId}/calendar-blocks/{blockId}`

Cho sửa ngày bắt đầu/kết thúc, lý do và ghi chú. Khuyến nghị truyền thêm `expectedVersion` để phát hiện dữ liệu đã được người khác sửa.

Update phải nguyên tử; không dùng cách xóa khoảng cũ rồi tạo khoảng mới. Khi sửa bị lỗi, khoảng chặn cũ phải còn nguyên. Kiểm tra trùng lịch phải bỏ qua chính khoảng chặn đang sửa.

Mock hiện cho chọn lại máy khi sửa. Đề xuất khi nối thật giữ nguyên máy của khoảng chặn; FE sẽ khóa trường này. Nếu cần chuyển khoảng chặn sang máy khác, phải thống nhất thao tác chuyển nguyên tử riêng, không ngầm xử lý bằng DELETE + POST.

### Xóa khoảng chặn

Tái sử dụng DELETE hiện có. Kiểm tra khoảng chặn thuộc đúng máy/tổ chức và xử lý cạnh tranh phiên bản nếu có. Không xóa nhầm lịch thuê hoặc giải phóng các ràng buộc khác của máy.

### Kiểm tra bắt buộc tại backend

- Kiểm quyền đọc/ghi và quyền sở hữu máy, khoảng chặn.
- Kiểm ngày hợp lệ, ngày kết thúc không trước ngày bắt đầu và lý do đúng enum.
- Kiểm xung đột với lịch thuê, khoảng chặn khác và các ràng buộc chiếm dụng còn hiệu lực.
- Kiểm tra xung đột và ghi dữ liệu phải cùng cơ chế đồng bộ với luồng cấp máy/thuê máy; hai request đồng thời không được tạo overbooking.
- Trả lỗi dữ liệu theo field; lỗi trùng lịch cần thông tin đủ để FE báo cho người dùng. Đề xuất HTTP 409 cho trùng lịch; lỗi phiên bản dùng mã thống nhất với hệ thống.
- Trả ID thật và dữ liệu sau khi lưu; thống nhất version/updatedAt cho thao tác tiếp theo.

## 4. Xác nhận quy tắc khả dụng với luồng thuê hiện có

BE cần cung cấp quy tắc chuẩn cho các trường hợp sau:

- Đơn chờ thanh toán, đã thanh toán, chờ nhà cung cấp xác nhận, chờ bàn giao, đang thuê: thời điểm nào giữ công suất, thời điểm nào đã gán máy.
- Đơn chưa gán máy: không tự gán một máy giả để vẽ timeline; cần thể hiện công suất chưa gán ở cấp sản phẩm nếu hệ thống đã giữ.
- Đơn hủy/từ chối/hết hạn, trả sớm, trả trễ, thu hồi: thời điểm nào giải phóng công suất.
- Máy ngừng nhận thuê hoặc sản phẩm không hoạt động: không tính là sẵn sàng chỉ vì không có lịch thuê/chặn.
- Giữ chỗ kỹ thuật (`hold`, `holdExpiresAt`) đã có trong DTO lịch hiện tại: phải xử lý hiệu lực/hết hạn theo engine tồn kho, không biến thành nghiệp vụ khách đặt trước và cũng không bỏ qua khi tính khả dụng.

Nếu các ràng buộc kỹ thuật cần hiển thị thêm trạng thái “Không sẵn sàng”, BE/FE thống nhất cách trả dữ liệu và nhãn hiển thị trước khi nối thật. Không gộp mọi trường hợp thành khoảng chặn thủ công.

Lịch quản lý và API kiểm tra khả dụng khi khách thuê phải dùng cùng quy tắc công suất. Tạo khoảng chặn phải có tác dụng với khả dụng thực tế, không chỉ xuất hiện trên trang lịch.

## 5. Cập nhật realtime, không polling định kỳ

Cần sự kiện báo lịch thay đổi để phiên khác đang mở lịch cập nhật được. Có thể dùng hub hiện có nếu phù hợp hoặc bổ sung hub/event riêng, ví dụ `InventoryCalendarChanged`.

Sự kiện cần xác định được:

- ID sự kiện để chống xử lý lặp.
- Sản phẩm và các máy bị ảnh hưởng.
- Khoảng ngày bị ảnh hưởng; khi sửa lịch phải bao phủ cả khoảng cũ và mới.
- Loại thay đổi và thời điểm phát sinh.

Phát sau khi dữ liệu đã commit: tạo/sửa/xóa chặn, gán/đổi/giải phóng máy, thay đổi kỳ thuê, hold hết hạn, ngừng/mở nhận thuê và các thay đổi thực sự ảnh hưởng khả dụng. Chỉ gửi tới tổ chức có quyền.

FE sẽ đọc dữ liệu lần đầu qua SSR, gọi API khi đổi bộ lọc/khoảng ngày hoặc thao tác, và tải lại phần bị ảnh hưởng khi nhận sự kiện. Không thêm cơ chế tự gọi API lịch mỗi 30 giây. Khi reconnect cần có khả năng đọc snapshot mới để đối soát.

## 6. Danh sách lịch sắp tới

Cần dữ liệu các lịch bắt đầu từ ngày hiện tại, gồm lịch thuê và khoảng chặn, sắp xếp ổn định theo ngày bắt đầu. Giao diện hiện hiển thị ba mục và có “Xem tất cả”.

BE có thể trả preview cùng API lịch tổng, kèm API/phân trang khi xem thêm. Thống nhất giới hạn khoảng tương lai; không tải toàn bộ lịch sử. Phần này hiện độc lập bộ lọc của timeline.

## 7. Những điểm BE cần trả lời để FE bắt đầu nối

1. API lịch tổng, chi tiết và sửa chặn đã có chưa? Gửi contract/request/response thực tế để tránh tạo trùng.
2. Xác nhận các ngày bắt đầu/kết thúc có bao gồm hai đầu và quy tắc thuê/chặn lại cùng ngày. Giao diện mock đang tính inclusive; cần khớp nghiệp vụ hiện có.
3. Xác nhận ngày nghiệp vụ theo `Asia/Ho_Chi_Minh`; dữ liệu lịch hiện là ngày, không yêu cầu thêm thuê theo giờ chỉ vì chế độ ngày trong mock có cột giờ minh họa.
4. Chốt trạng thái đơn/ràng buộc nào chiếm công suất và thời điểm giải phóng.
5. Chốt cách xử lý máy ngừng nhận thuê, hold và đơn chưa gán máy.
6. Chốt version, lỗi xung đột, quyền thao tác, giới hạn ngày/ghi chú và việc có cho sửa/chặn ngày quá khứ.
7. Chốt hub/event và payload realtime thực tế.

**Điều kiện nghiệm thu chính:** đúng máy và số lượng; tổng hợp không sai do phân trang; chặn trùng bị từ chối kể cả request song song; không đọc/sửa chéo tổ chức; thay đổi cập nhật giữa hai phiên; khả dụng khách thuê khớp với lịch quản lý.

> Tài liệu được đối chiếu với mã nguồn frontend. Những API mới và quy tắc đề xuất cần backend xác nhận; không khẳng định backend chưa triển khai chỉ vì frontend chưa khai báo.


## 8. Đối chiếu contract backend bàn giao ngày 03/12/2026

Đã đọc `lich-thiet-bi-api-frontend.md` và đối chiếu mã nguồn Inventory `4c963750`, Rental `57ad23ef`, Gateway `d0247f45` trong kho backend. Đây là đối chiếu contract/mã nguồn, không thay cho xác nhận phiên bản đang chạy.

### Phần frontend đã nối

- Trang lịch tổng lấy dữ liệu đầu tiên qua SSR. Trong trang chi tiết sản phẩm, lịch theo `listingId` chỉ tải bằng server action khi người dùng mở tab Lịch sử dụng, không chặn tải tab Máy vật lý. Tìm kiếm, lọc, đổi ngày và phân trang đọc qua server action. KPI dùng `statistics` toàn kho; Tổng quan dùng `days` trên toàn bộ kết quả lọc, không cộng từ trang máy hiện tại. Tab trong sản phẩm dùng số liệu lọc theo sản phẩm tại ngày đã chọn và có ghi rõ phạm vi.
- Hiển thị `Allocated`, `Held`, máy ngừng nhận thuê và listing không hoạt động; giữ `endDate: null` là chưa thu hồi. Thiếu metadata Rental không làm mất thanh lịch hoặc biến máy đang bận thành sẵn sàng. Chi tiết phân biệt `renterName` với `delivery.recipientName`.
- POST/PATCH/DELETE khoảng chặn; khóa máy khi sửa; PATCH/DELETE gửi version; lỗi xung đột giữ form, lỗi `STALE_INVENTORY_WRITE` bắt buộc đọc lại trước lần ghi tiếp theo. Không DELETE rồi POST để sửa.
- Sidebar dùng preview; danh sách sắp tới dùng endpoint phân trang riêng, độc lập bộ lọc timeline. Click khoảng chặn sắp tới đọc lịch máy để có reason/note/version trước khi cho sửa.
- Hub `/api/v1/rental/hubs/orders` qua proxy cùng domain, cookie phiên, WebSockets và negotiate. Gộp sự kiện 250 ms, chống lặp eventId, xử lý cận null và đọc lại snapshot khi reconnect sau khi mất kết nối; lần kết nối đầu tiên dùng nguyên dữ liệu SSR, không tự gọi lại API nếu chưa có sự kiện thay đổi. Không polling lịch định kỳ. Khi đọc lại lỗi giữ dữ liệu lần thành công trước, báo lỗi và cho tải lại.
- Kho không có máy: “Bạn chưa có thiết bị nào”. Bộ lọc không khớp: “Không tìm thấy thiết bị”. API lỗi: báo không tải được lịch; không coi là kho trống.

### BE cần bổ sung để hoàn thiện chế độ Theo model

Contract hiện có `days` toàn bộ tập lọc và `totalAssetCount`, `matchedAssetCount`, `pageAssetCount` từng nhóm, **chưa có tổng hợp theo ngày của riêng từng nhóm**. Vì máy được phân trang, FE không thể suy ra chính xác số khả dụng theo ngày của nhóm nếu nhóm có máy nằm ở trang khác.

Đề nghị thêm `groups[].days`, cùng định dạng `{ date, counts: { total, available, rental, blocked, unavailable } }` như `days` ở cấp response. Tính trên toàn bộ máy khớp bộ lọc của nhóm, trước phân trang máy; vẫn trả khi `assets: []`; `counts.total` bằng `matchedAssetCount`; giữ cùng thứ tự ưu tiên Rental → Blocked → Unavailable → Available. Đây là đề xuất mở rộng, chưa phải field đã có trong contract.

Trong lúc chờ BE, nhóm chưa tải đủ máy hiển thị “—” thay vì suy ra số sai từ trang hiện tại. Nhóm đã có đủ máy có thể tính chính xác từ đầy đủ entries; Tổng quan vẫn dùng số tổng hợp do BE trả.

### Cần xác nhận trên môi trường triển khai thật

- API đã chạy đúng phiên bản/migration trong tài liệu BE và hub proxy trỏ đúng Gateway. `RENTAL_API_BASE_URL` tùy chọn, mặc định dùng `NEXT_PUBLIC_API_URL`, cấu hình khi build.
- Hai phiên cùng chủ kho nhận thay đổi lịch sau tạo/sửa/xóa chặn, cấp/nhả/thu hồi máy và hết hold; phiên khác chủ kho không đọc/ghi/nhận sự kiện chéo.
- Đối chiếu khả dụng khi checkout với lịch quản lý bằng dữ liệu thật, gồm trả từng máy và máy quá hạn. Kiểm tra ghi song song/xung đột bằng backend integration test và môi trường triển khai.

Kiểm tra tự động phía FE dùng backend fixture theo contract; không khẳng định đã nghiệm thu các điều kiện vận hành thật ở trên.
