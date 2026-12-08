# Triển khai và vận hành

Sau khi hoàn tất [PREPARATION.vi.md](PREPARATION.vi.md), push hoặc merge vào `main` để GitHub Actions kiểm tra và triển khai VPS. VPS chạy Debian 12 với Docker Engine, Compose và tài khoản SSH `deploy`.

Cấu hình Release dùng HTTPS với hai hostname. Nếu chưa có tên miền riêng, có thể dùng `indurental.103-252-137-121.sslip.io` và `api.indurental.103-252-137-121.sslip.io` tạm thời. Hai hostname đã phân giải về IP VPS. Kiểm tra từ ngoài VPS sau deploy để xác nhận HTTPS đã cấp chứng chỉ và frontend gọi được API.

## Chuẩn bị VPS một lần

VPS trong ảnh: Debian 12, 2 vCPU, 4 GB RAM, ổ 40 GB. Đây là stack 11 API .NET cộng IntegrityHost, Next.js và các dịch vụ dữ liệu. Chưa đo tải hoặc xác nhận dung lượng RAM thực tế của toàn stack; build trên GitHub runner để VPS chỉ pull và chạy image. Trước mở cho người dùng thật cần theo dõi `docker stats`, `free -h`, `df -h` và chạy thử các luồng chính. Kafka giới hạn retention, Docker log có rotation; vẫn cần kiểm tra dung lượng backup/image định kỳ.

1. Cài Docker Engine và Compose plugin theo [hướng dẫn Docker cho Debian](https://docs.docker.com/engine/install/debian/). Cài `python3`, `openssl`, `gzip`, `tar`, `util-linux` (có `flock`). Xác nhận `docker compose version` và user triển khai chạy được `docker info`.
2. Tạo user `deploy`, cấu hình SSH public key; tài khoản thuộc nhóm Docker có quyền quản trị máy qua Docker nên chỉ cấp cho user triển khai tin cậy. Tạo `/opt/dprental/{shared,releases,backups}`, cho user này sở hữu. Không đổi SSH/firewall hiện tại khi chưa kiểm tra được kết nối mới.
3. DNS A của hai domain trỏ tới IP VPS. Cho phép public TCP 80/443 và cổng SSH. Compose chỉ publish 80/443; PostgreSQL, Redis, Kafka, MinIO console, Meilisearch không có port public. Caddy tự cấp/gia hạn HTTPS khi DNS và inbound ports hoạt động. Nếu DNS có AAAA thì IPv6 cũng phải trỏ đúng máy.
4. Đổi mật khẩu root đã hiển thị trong ảnh và chuyển sang SSH key trước khi mở ứng dụng. Không tái sử dụng mật khẩu đó cho database.
5. Đăng nhập GHCR bằng credential đọc package nếu image private.

## Chuẩn bị release và cấu hình

Có thể chạy workflow **Release** thủ công trên `main` với `deploy=false` để kiểm tra và build image. CI kiểm tra toàn bộ code trước khi build và push image. Tất cả image của một release dùng cùng tag SHA đầy đủ.

Chuẩn bị một checkout/bundle của **đúng commit** này để lấy các script. Trên VPS chạy:

```bash
python3 /path/to/checkout/scripts/env.py --output /opt/dprental/shared/.env
```

Điền cấu hình ngoài hệ thống và Firebase JSON theo hướng dẫn chuẩn bị. File `.env` có thể được sinh trên máy hiện tại rồi chuyển qua SSH, nhưng lúc đó phải đổi `SECRETS_DIR` thành `/opt/dprental/shared/secrets` và bảo toàn toàn bộ khóa tương ứng. Không sinh một bộ khóa thứ hai sau khi đã có dữ liệu.

`IMAGE_PREFIX` mặc định là `ghcr.io/minld/industrial-equipment-rental`. Biến `RELEASE_SHA` trong `.env` ban đầu là placeholder; pipeline truyền commit SHA chính xác lúc triển khai. Chạy kiểm tra bằng SHA đã publish:

```bash
RELEASE_SHA=<40-character-sha> python3 /path/to/checkout/scripts/preflight.py \
  --env-file /opt/dprental/shared/.env --release
```

Để kiểm tra cấu trúc Compose mà không in ra password, dùng `config --quiet`. `docker compose config` không có `--quiet` sẽ in cấu hình đã nội suy, bao gồm secrets dạng environment. Xem [quy tắc nội suy Compose](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/).

## Triển khai

Push lên `main` sẽ tự chạy **Release** để triển khai. Khi chạy workflow bằng tay, bật `deploy=true` để triển khai commit hiện tại trên `main`. Workflow chạy CI, build image và chuyển bundle của đúng commit qua SSH có kiểm tra host key. GitHub Actions và khóa `flock` trên VPS chạy tuần tự các lần deploy.

Trình tự script: preflight → đảm bảo có đủ image → dừng ứng dụng/Caddy để ngừng ghi → backup khi có bản đang chạy → khởi động hạ tầng → tạo các Kafka topic trong `deploy/kafka-topics.txt` nếu chưa có → provision database → migration từng DbContext → khởi động API/frontend/HTTPS → kiểm tra readiness. Có downtime trong lúc backup và migration. Database init không thay password của user đã tồn tại; đổi password cần quy trình xoay credentials riêng.

Sau thành công, `/opt/dprental/current` trỏ tới bundle hiện tại và `/opt/dprental/shared/current-sha` ghi SHA đã chạy. Kiểm tra:

```bash
cd /opt/dprental/current
export DPR_ENV_FILE=/opt/dprental/shared/.env
export RELEASE_SHA=$(cat /opt/dprental/shared/current-sha)
bash scripts/compose.sh ps
curl --fail https://<API_DOMAIN>/health/ready
curl --fail https://<APP_DOMAIN>/
```

Tạo admin bằng endpoint bootstrap và khóa `AUTH_ADMIN_BOOTSTRAP_CREATION_KEY` theo tài liệu AuthService nguồn. Không có tài khoản admin/password mặc định được tự seed. Kiểm tra tối thiểu đăng ký/đăng nhập mật khẩu, Google login, upload ảnh/CCCD, catalog/listing, tìm kiếm, đặt thuê, QR thanh toán, webhook thật, SignalR, email và quyền admin/supplier/renter. Tạo giao dịch thử SePay sau khi cấu hình webhook, không coi HTTP healthcheck là xác nhận nghiệp vụ thanh toán.

## Backup và khôi phục

Mỗi deploy trên hệ thống có PostgreSQL đang chạy tạo dump toàn bộ database/roles tại `/opt/dprental/backups/<UTC>-postgres.sql.gz` và snapshot volume MinIO tại `<UTC>-minio.tar.gz`. Các file mode 0600 chứa dữ liệu nhạy cảm. `backup.sh` dừng MinIO để snapshot; muốn backup thủ công phải dừng ứng dụng và Caddy như `deploy.sh` rồi khởi động lại sau khi hoàn tất.

Sao lưu `.env`, JWT keys, khóa AES, khóa ECDSA và Firebase credentials qua nơi lưu **mã hóa ngoài VPS**, gắn cùng thời điểm/bộ dữ liệu. Backup nằm trên cùng VPS không bảo vệ khỏi mất toàn bộ máy. Thiết lập lịch/offsite sau khi chọn nơi lưu backup; repo chưa có quyền truy cập một dịch vụ backup bên ngoài và chưa tạo cron trên VPS.

Nếu migration hoặc health thất bại, script trả exit code lỗi và không ghi nhận SHA mới thành công. Không tự restore database hoặc rollback schema. Xem log của container cụ thể qua `bash scripts/compose.sh logs --tail 100 <service>` và xử lý lỗi. Chỉ chạy lại image cũ khi schema còn tương thích; migration mới có thể làm image cũ không chạy được. Với migration không tương thích, cần dừng stack, chọn đúng backup và thực hiện restore PostgreSQL/MinIO/khóa đồng bộ có kiểm chứng. Việc restore ghi đè dữ liệu phải được người vận hành quyết định; không chạy `docker compose down -v` trên production.

Không xóa image release trước đó trước khi xác nhận bản mới. Theo dõi disk 40 GB và di chuyển backup cũ ra offsite trước khi dọn. Chưa cấu hình tự động xóa dữ liệu, volume, backup hay image trong các script production.

## Dữ liệu mẫu InduRental

Bộ dữ liệu danh mục gồm sáu nhà cung cấp, mỗi bên có 10 model thiết bị công nghiệp. Mỗi bài có ảnh bìa, bốn ảnh góc máy hoặc chi tiết, thông số theo nhóm, giá tham khảo theo ngày/tuần/tháng và serial phục vụ kiểm thử. Các tình huống nhận xét trong bộ dữ liệu độc lập với đánh giá từ đơn thuê. Hồ sơ pháp lý cần được bổ sung bằng tài liệu của nhà cung cấp trước khi dùng dữ liệu để nhận đơn thật.

Chạy `scripts/demo/seed.py` sau khi API ở trạng thái ready. Lần đầu, truyền khóa khởi tạo admin qua stdin và chỉ định một tệp mật khẩu riêng. Chạy lại với đúng tệp đã tạo để tiếp tục thao tác hoặc kiểm tra dữ liệu sau khi gián đoạn.

```bash
python3 scripts/demo/seed.py \
  --base-url https://<API_DOMAIN> \
  --credentials secrets/indurental-demo-accounts.json \
  --bootstrap-key-stdin < /path/to/private/bootstrap-key
```

Tệp mật khẩu được tạo với quyền 0600. Các lần chạy sau có thể bỏ `--bootstrap-key-stdin`. Script dùng API thông thường để tạo và duyệt tổ chức, nhập catalog, cấu hình kho và xuất bản thiết bị.

Dùng `--references` để xuất nguồn thông số và tình huống đánh giá theo ID bài đăng. Dùng `--supplier-contacts` với JSON chứa thông tin liên hệ được phép công khai cho từng nhóm `site` và `tools`.

Dùng `--galleries-only` để gắn thêm bốn ảnh vào bài đã mở thuê mà không nhập lại catalog. Khi phân lại nhà cung cấp, script mở bài dưới chủ mới rồi chuyển bài cũ sang trạng thái tạm dừng để giữ lịch sử.
