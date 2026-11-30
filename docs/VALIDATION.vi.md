# Kết quả kiểm tra trước triển khai — 30/11/2026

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

## Chưa thể xác nhận

- Môi trường hiện tại không được truy cập Docker daemon (`permission denied` tại `/var/run/docker.sock`). Chưa build image Docker hoặc chạy stack container ở đây; chưa chạy toàn bộ integration suite PostgreSQL/Kafka/MinIO/Valkey/Meilisearch. Workflow CI đã được viết để thực hiện các kiểm tra trong runner có Docker. Không coi việc build C# thành công là toàn bộ test suite đạt.
- Tại thời điểm kiểm tra ban đầu, CI/Release trên GitHub chưa chạy vì code chưa được push. Sau đó chủ repo đã xác nhận công khai code; credential của MinLD đã được xác nhận hợp lệ qua GitHub API. Việc gh/git báo lỗi trên máy này còn liên quan giới hạn mạng; không đưa token vào log hoặc tài liệu. Trạng thái CI thực tế xem tại tab Actions của repo đích.
- `.env` thật đã tạo với khóa nội bộ mới nhưng các giá trị Firebase, SMTP, ngân hàng, domain và điều khoản còn cần điền. `preflight.py` hiện **trả lỗi đúng dự kiến** cho các mục này; không dùng cấu hình đó để deploy.
- Chưa SSH hoặc thay đổi VPS. Chưa kiểm tra DNS, cấp chứng chỉ HTTPS, kết nối SMTP, Firebase/Google đăng nhập thật, webhook SePay hoặc tải thực tế trên VPS 4 GB RAM.
- Chưa restore dữ liệu từ hệ thống cũ, chạy seed dữ liệu vào production hoặc thiết lập backup offsite/lịch backup. Mã nguồn đầy đủ không đồng nghĩa có sẵn dữ liệu người dùng hoặc file upload.

Chỉ đánh dấu sẵn sàng deploy sau khi điền đủ cấu hình, chạy CI trên GitHub thành công và kiểm tra image/stack. Sau deploy vẫn cần smoke test nghiệp vụ thật theo DEPLOYMENT.vi.md.

## Bổ sung sau lần chạy CI đầu tiên

FE và hạ tầng đạt trên GitHub. Các lỗi BE đầu tiên gồm thiếu cấu hình test cho Auth/Analytics, thiếu database/MinIO của Media, database Review chưa migrate và SDK runner mới phát hiện timer/JSON document chưa được giải phóng trong các test.

Đã bổ sung hạ tầng test và khóa dùng một lần; chốt .NET SDK 10.0.404 có image chính thức; cập nhật test để quản lý tài nguyên mà giữ nguyên assertions; sửa Notification design-time factory để migration nhận đúng connection string được cấu hình thay cho localhost cố định. Các thay đổi này là phần tích hợp CI của monorepo, ngoài snapshot nguồn ban đầu.

Kiểm tra tại máy sau sửa: cả 11 solution build bằng SDK 10.0.404 đạt 0 warning/0 error; 11 DbContext không có pending changes; 7 test middleware Auth, 1 test CORS production Catalog và 15 test Kafka coordination Recommendation đạt. Ba test của script cấu hình đạt. Self-test của hook Payment cũ đạt khi chạy trong fixture Git tạm độc lập (script gốc giả định service ở Git root). Kiểm tra format cho file Recommendation đã sửa đạt. Toàn bộ suite có PostgreSQL/Kafka/MinIO được xác nhận bằng lần chạy CI mới; không coi các kiểm tra tại máy là kết quả full suite.
