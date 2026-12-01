# Industrial Equipment Rental

Monorepo chuẩn bị triển khai DPRental lên VPS Debian 12. Frontend và toàn bộ backend được nhập thành **file mã nguồn thật**, không phụ thuộc submodule hoặc quyền truy cập hai repo cũ khi clone repo này.

- `frontend/`: Next.js 16, React 19, Firebase Authentication, giao diện Việt/Anh.
- `backend/`: Auth, Catalog, Gateway, Inventory, Media, Rental, Payment, Recommendation, Notification, Review, Analytics. Payment có thêm tiến trình IntegrityHost giữ khóa ký riêng.
- `compose.yaml`: stack triển khai gồm API, frontend, Caddy HTTPS, PostgreSQL, Valkey, Kafka, MinIO, Meilisearch và các job migration.
- `deploy/services.json`: danh sách project, DLL và DbContext dùng chung cho CI và build image.
- `sources.lock.json`: repo, nhánh và commit nguồn. Backend dùng từng nhánh `<service>/develop`; nhánh `main` nguồn không chứa toàn bộ ứng dụng.
- `upstream/platform/`: cấu hình và công cụ platform gốc để tham khảo. **Cấu hình triển khai của repo mới là `compose.yaml` tại thư mục gốc.**

Mã nguồn này không bao gồm database, tài khoản người dùng, file upload, secrets hoặc các thay đổi chưa commit trong checkout cũ. Công cụ seed gốc được giữ trong `upstream/platform/deploy/dev/scripts/seed-data/`; chỉ chạy với database test riêng sau khi đọc README của công cụ đó.

## Bắt đầu

```bash
python3 scripts/env.py
# Điền các thông tin ngoài hệ thống vào .env và đặt Firebase JSON vào secrets/.
python3 scripts/preflight.py
docker compose --env-file .env config --quiet
```

File `.env` thật và khóa được sinh tại máy, được Git bỏ qua. Repo chỉ lưu `.env.example`. Không chạy lại bộ sinh để thay khóa của hệ thống đã có dữ liệu.

SMTP mặc định tắt với `SMTP_ENABLED=false`: thông báo trong ứng dụng và SignalR vẫn hoạt động; không cần credentials SMTP. Khi muốn gửi email, bật cờ này và điền cấu hình SMTP theo hướng dẫn chuẩn bị.

Đọc [hướng dẫn chuẩn bị](docs/PREPARATION.vi.md) để tạo Firebase/Google, SMTP, SePay và GitHub Environment; đọc [quy trình triển khai/backup/khôi phục](docs/DEPLOYMENT.vi.md) trước khi chạy workflow Release.

## Kiểm tra và CI/CD

Backend dùng .NET SDK **10.0.404**, được cố định trong `global.json` và Dockerfile triển khai. CI sinh khóa test riêng, áp dụng migration lên database test trước khi chạy suite; Media có PostgreSQL/MinIO riêng theo fixture của dịch vụ.

```bash
cd frontend
npm ci
npm audit --audit-level=high
npm run lint
npm test
npm run build
# Quay lại thư mục gốc:
cd ..
python3 scripts/build-backend.py
python3 -m unittest discover -s tests -v
python3 scripts/scan-secrets.py
```

`CI` chạy trên push/PR: kiểm tra frontend, cấu hình, secrets, build và test đầy đủ 11 dịch vụ trên các runner tách biệt có PostgreSQL/Kafka/Valkey/Meilisearch. Một số test nguồn tự tạo thêm container qua Testcontainers. CI còn build thử bốn image đại diện từ cùng manifest của Release: frontend, Auth API, Payment migrator và IntegrityHost; container frontend phải vượt qua healthcheck. CI không cần secrets production hoặc tên miền thật.

`Release` được chạy thủ công trên `main`: chạy lại CI, build và push 23 image ứng dụng/migrator lên GHCR với tag commit SHA. Tùy chọn `deploy` mặc định tắt; chỉ bật sau khi VPS và cấu hình production đã sẵn sàng. Khi bật, pipeline tải image, dừng tiến trình ghi, backup PostgreSQL/MinIO, chạy migration tuần tự và kiểm tra health trước khi ghi nhận release thành công.

Kết quả kiểm tra tại máy và các mục chưa xác nhận được ghi trong [VALIDATION.vi.md](docs/VALIDATION.vi.md). CI/CD được cấu hình trong repo; trạng thái chạy thật trên GitHub chỉ có sau khi push và chạy workflow.
