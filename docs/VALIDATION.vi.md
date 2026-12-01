# Kết quả kiểm tra trước triển khai

Các mục đầu ghi lại lần kiểm tra ngày 30/11/2026. Kết quả ngày 01/12/2026 ở cuối tài liệu cập nhật các giới hạn Docker, CI và tình trạng VPS.

## Đã xác nhận tại máy

| Hạng mục | Kết quả |
|---|---|
| Nội dung backend từ 11 nhánh dịch vụ và platform | 3.457 file được so SHA blob với GitHub, không thiếu và không sai nội dung khi nhập |
| Frontend | Xuất đúng commit `21b26b9070b30bfeca0b360e486c134374ea4521` của `develop` |
| Frontend dependencies | `npm ci --ignore-scripts` thành công |
| Frontend ESLint | Thành công |
| Frontend unit tests | 191/191 đạt |
| Frontend production build | Thành công, gồm kiểm tra TypeScript; dùng Firebase config giả dành riêng cho kiểm tra build |
| Backend build | Cả 11 solution thành công, mỗi solution 0 lỗi/0 cảnh báo |
| Payment unit tests | 164/164 đạt, không có test bị skip trong tập được chọn `FullyQualifiedName~Unit` |
| EF Core | Cả 11 DbContext không có pending model changes; có cả Payment và Integrity |
| Script tạo cấu hình | Test kiểm tra keypair, khóa AES, khóa nội bộ riêng, quyền file và chống ghi đè đạt |
| Image build plan | 23 image ứng dụng/migrator, có đủ Notification/Review/Analytics và IntegrityHost |
| Compose | `config --quiet` đạt cho cấu hình production 32 services/jobs và cấu hình CI |
| Shell scripts | `bash -n` đạt |
| Secrets | `.env` và file khóa được Git bỏ qua; quét file sẽ publish không phát hiện private credential theo bộ nhận diện trong repo |

Backend được kiểm tra bằng .NET SDK 10.0.115 / EF tool 10.0.12. Do môi trường giới hạn kết nối NuGet trực tiếp, các package còn thiếu được tải vào feed tạm và restore từ đó cùng cache máy; không thay phiên bản package nguồn. Log build, migration và Payment test nằm tại `/tmp/dprental-validation/` trên máy làm việc; frontend lint tại `/tmp/dprental-import/frontend-lint.log`.

Hai thay đổi chủ đích trong snapshot frontend: Dockerfile nhận thêm build args cho Notification/Analytics hub; `.env.example` bổ sung `RENTAL_TERMS_VERSION`. Các file backend giữ nguyên nội dung nhánh nguồn khi nhập. Trước khi công khai đã xóa giá trị MediaService API key có sẵn trong appsettings.Production.json của CatalogService; production nhận khóa mới từ .env qua Compose. Cấu hình tích hợp mới nằm tại thư mục gốc, không dùng các Compose cũ ở từng service.

## Giới hạn tại lần kiểm tra ban đầu — 30/11/2026

- Môi trường hiện tại không được truy cập Docker daemon (`permission denied` tại `/var/run/docker.sock`). Chưa build image Docker hoặc chạy stack container ở đây; chưa chạy toàn bộ integration suite PostgreSQL/Kafka/MinIO/Valkey/Meilisearch. Workflow CI đã được viết để thực hiện các kiểm tra trong runner có Docker. Không coi việc build C# thành công là toàn bộ test suite đạt.
- Tại thời điểm kiểm tra ban đầu, CI/Release trên GitHub chưa chạy vì code chưa được push. Sau đó chủ repo đã xác nhận công khai code; credential của MinLD đã được xác nhận hợp lệ qua GitHub API. Việc gh/git báo lỗi trên máy này còn liên quan giới hạn mạng; không đưa token vào log hoặc tài liệu. Trạng thái CI thực tế xem tại tab Actions của repo đích.
- `.env` thật đã tạo với khóa nội bộ mới nhưng các giá trị Firebase, SMTP, ngân hàng, domain và điều khoản còn cần điền. `preflight.py` hiện **trả lỗi đúng dự kiến** cho các mục này; không dùng cấu hình đó để deploy.
- Chưa SSH hoặc thay đổi VPS. Chưa kiểm tra DNS, cấp chứng chỉ HTTPS, kết nối SMTP, Firebase/Google đăng nhập thật, webhook SePay hoặc tải thực tế trên VPS 4 GB RAM.
- Chưa restore dữ liệu từ hệ thống cũ, chạy seed dữ liệu vào production hoặc thiết lập backup offsite/lịch backup. Mã nguồn đầy đủ không đồng nghĩa có sẵn dữ liệu người dùng hoặc file upload.

Chỉ đánh dấu sẵn sàng deploy sau khi điền đủ cấu hình, chạy CI trên GitHub thành công và kiểm tra image/stack. Sau deploy vẫn cần smoke test nghiệp vụ thật theo DEPLOYMENT.vi.md.

## Bổ sung sau lần chạy CI đầu tiên

FE và hạ tầng đạt trên GitHub. Các lỗi BE đầu tiên gồm thiếu cấu hình test cho Auth/Analytics, thiếu database/MinIO của Media, database Review chưa migrate và SDK runner mới phát hiện timer/JSON document chưa được giải phóng trong các test.

Đã bổ sung hạ tầng test và khóa dùng một lần; chốt .NET SDK 10.0.404 có image chính thức; cập nhật test để quản lý tài nguyên mà giữ nguyên assertions; sửa Notification design-time factory để migration nhận đúng connection string được cấu hình thay cho localhost cố định. Các thay đổi này là phần tích hợp CI của monorepo, ngoài snapshot nguồn ban đầu.

Kiểm tra tại máy sau sửa: cả 11 solution build bằng SDK 10.0.404 đạt 0 warning/0 error; 11 DbContext không có pending changes; 7 test middleware Auth, 1 test CORS production Catalog và 15 test Kafka coordination Recommendation đạt. Ba test của script cấu hình đạt. Self-test của hook Payment cũ đạt khi chạy trong fixture Git tạm độc lập (script gốc giả định service ở Git root). Kiểm tra format cho file Recommendation đã sửa đạt. Các kiểm tra này chưa chứng minh toàn bộ CI đạt; lần CI tiếp theo vẫn thất bại như ghi nhận bên dưới.

## Kiểm tra và sửa lỗi CI — 01/12/2026

GitHub `main` tại commit `3ea49c499e70e408beab26c52b5ead7dbb56c656` có [CI run 46367993657](https://github.com/MinLD/Industrial-Equipment-Rental/actions/runs/46367993657) thất bại: 15 test ở Gateway, Catalog, Inventory, Recommendation, Rental và Payment. Frontend, hạ tầng và năm dịch vụ backend còn lại đạt trong run đó. Chưa có run Release; GitHub API trả về không có environment, repository variables hoặc repository secrets cho repo. Chưa xác minh image GHCR vì credential đọc hiện tại thiếu scope `read:packages`.

Các sửa đổi ở working tree được kiểm tra bằng SDK **10.0.404** và EF **10.0.12**, với PostgreSQL 17, Kafka 4.3.1, Valkey và Meilisearch thật trong Docker. Mỗi suite dùng database/khóa test riêng; không dùng dữ liệu hay credentials production.

- Gateway Rental/Analytics nhận connection string PostgreSQL từ fixture CI thay cho cổng/user cố định; thông báo lỗi không in connection string chứa mật khẩu. Host Rental của test dùng đồng hồ khớp ngày tạo đơn trong fixture, tránh biến luồng thanh toán đúng hạn thành quá hạn khi lịch thực tế thay đổi.
- Catalog đồng bộ hai request ở thời điểm lưu để kiểm tra optimistic concurrency có chủ đích; Inventory chờ PostgreSQL dọn session sau khi socket đóng; Recommendation đọc đủ log broker thay vì chỉ 30 dòng cuối.
- Rental gửi Payment event có publication proof hợp lệ, kiểm tra lưu proof và nhận lại cùng message là `Duplicate`; Inventory event chứa `rentalOrderId`, và các topic test được tạo trước khi consumer subscribe. Không bỏ kiểm tra chữ ký trong code ứng dụng.
- Payment kiểm chứng các sửa đổi replay hoàn tiền đang có, bổ sung healthcheck database mất kết nối và sửa fixture EF để không lỗi do nhiều service provider của toàn suite. Test tranh chấp hủy/thanh toán xác nhận cả giao dịch ngân hàng được lưu chờ review khi hủy thắng; không buộc invoice đã hủy nhận `PaymentRef`.
- Một test Inventory giữ ngày thuê cố định 01/12/2026 trong khi lấy thời gian hiện tại; fixture được đổi sang ngày tương lai theo giờ Việt Nam để giữ đúng ràng buộc hạn giữ chỗ.
- CI bổ sung build bốn image đại diện và kiểm tra frontend container healthy; vẫn không cần production secrets hoặc tên miền thật.

Đóng gói frontend phát hiện 16 cảnh báo npm, gồm 8 high và 1 critical. Đã nâng Next.js/eslint-config-next từ `16.3.5` lên `16.4.6`, cập nhật các bản vá tương thích trong lockfile và override `@grpc/grpc-js` lên `1.13.6` do Firebase còn ghim bản cũ. Không hạ Firebase hoặc chạy `npm audit fix --force`. Sau cập nhật, `npm audit fix --ignore-scripts` báo **0 vulnerabilities**. CI thêm `npm audit --audit-level=high` để chặn hồi quy. Các bản vá dựa trên [Next.js advisory](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j) và [gRPC advisory](https://github.com/advisories/GHSA-m9gg-hp2v-232j), cùng kết quả npm audit tại thời điểm chạy.

Notification dùng SignalR Redis/Client `10.0.15`; các client test Gateway/Rental cũng lên `10.0.15`. Đã bỏ các dòng che cảnh báo NuGet `NU1902/NU1903/NU1904`; restore/build sẽ hiển thị lại các cảnh báo này. Audit NuGet gồm dependencies bắc cầu của Notification sau nâng cấp không còn mục vulnerable; bản mới giải quyết các cảnh báo [SignalR](https://github.com/advisories/GHSA-wr8v-9x5q-ggcm) và [MessagePack](https://github.com/advisories/GHSA-qhrr-8q5h-9q3h) phát hiện ở bản cũ.

Docker đã dùng được ở lần kiểm tra này. Đã build image frontend, Auth API/migrator, Payment API/migrator và IntegrityHost. Đã chạy migration Auth và cả hai Payment/Integrity context lên database test; frontend, Auth, Payment và IntegrityHost đều healthy khi chạy bằng user không phải root. Firebase/Kafka được tắt ở các container smoke tương ứng; Kafka được kiểm tra riêng trong các suite backend. Đây là kiểm tra đóng gói và khởi động, chưa phải toàn stack 19 container hoặc smoke test nghiệp vụ thật.

Kết quả cuối tại máy sau các bản vá dependencies:

| Kiểm tra | Kết quả |
|---|---|
| Gateway | 228 đạt |
| Catalog | 687 đạt |
| Inventory | 1.342 đạt |
| Notification | 344 đạt |
| Payment | 334 đạt |
| Recommendation | 139 đạt |
| Rental | 1.365 đạt, 5 benchmark có sẵn được skip |
| Tổng backend được chạy lại | 4.439 đạt, 0 lỗi, 5 skip |
| Frontend | 191/191 test, lint 0 lỗi/13 cảnh báo có sẵn, production build đạt |
| Frontend đã vá dependencies | Image build đạt, container healthy, HTTP 200 |
| Hạ tầng | 3 test Python đạt; Compose/shell syntax/actionlint/git diff đạt |
| Kiểm tra thêm | Format các file C# đã sửa đạt; Payment pre-push hook self-tests đạt trong Git fixture riêng |

Log và báo cáo audit của lần kiểm tra này nằm tại `/tmp/dprental-ready/`; TRX của các suite tại `TestResults/`. Các đường dẫn này ở máy làm việc, không được commit vào repo.

VPS được kiểm tra qua SSH, chỉ đọc: Debian 12, khoảng 3,5 GB RAM khả dụng, 36 GB ổ đĩa trống, không có swap, chưa có Docker. Chưa cài đặt hoặc deploy trên VPS; chưa đo tải toàn stack trên máy 4 GB RAM.

Kết quả local phải được đối chiếu với CI trên GitHub của đúng commit sau khi đưa bản sửa lên nhánh để review. Tên miền để sau theo yêu cầu; cấu hình production, tài khoản Firebase/SMTP/SePay, thiết lập GitHub production và backup offsite vẫn phải hoàn thiện trước khi mở ứng dụng cho người dùng thật.

## Cập nhật cấu hình Firebase và SMTP tùy chọn — 01/12/2026

Theo yêu cầu không dùng SMTP, template triển khai mặc định `SMTP_ENABLED=false`. Notification tiếp tục lưu inbox và phát SignalR, không tạo email job mới và không chạy worker gửi/đối soát email; delivery service cũng không claim job cũ khi tắt. Không đánh dấu email là đã gửi. Nếu bật SMTP trở lại, preflight yêu cầu điền đủ cấu hình gửi email.

Kiểm tra sau thay đổi: Notification build 0 warning/0 error, **347/347 test đạt**, gồm chế độ tắt SMTP, vẫn phát realtime, giữ idempotency, không claim job hoặc gọi dịch vụ ngoài. Bốn test Python triển khai đạt; Compose và format C# đạt.

Firebase web config người dùng cung cấp đã được lưu vào các file env được Git bỏ qua và bốn GitHub production variables. Google API chấp nhận API key và trả cấu hình project/authorized domains; đây chưa phải xác nhận Google sign-in hoặc Admin SDK hoạt động. Backend vẫn cần service account JSON của cùng project. Frontend local trỏ Gateway `localhost:5050`; public API origin production sẽ chốt khi thiết lập hosting.

Thông tin ngân hàng người dùng được giữ riêng trong `secrets/`, không đưa vào repo. Chưa chọn chế độ SePay Test/Live hoặc cấu hình thanh toán Live. Với MSB qua API cần xác nhận VA và mapping `accountNumber`/`subAccount` từ payload SePay trước khi chốt tài khoản nhận tiền trong cấu hình.
