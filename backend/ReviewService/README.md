# ReviewService

Dịch vụ ReviewService cho hệ sinh thái DPRENTAL, được xây dựng bằng .NET 10 theo kiến trúc phân lớp sạch (Clean Architecture) tham khảo cấu trúc RentalService.

## Cấu trúc

```text
ReviewService/
  src/
    Common/          # Kiểu dùng chung, Result/Error và utility
    Domain/          # Entities, repository contracts và EF Core persistence
    Application/     # DTOs, services, mapping
    Api/             # Controllers, Filters, HTTP composition root
  tests/             # Kiểm thử
Directory.Build.props
Directory.Packages.props
Dockerfile
docker-compose.yml
docs/                # Tài liệu kỹ thuật
scripts/             # Scripts hỗ trợ và Git hooks
```

Cấu trúc chi tiết và trách nhiệm từng thư mục: [docs/README.md](docs/README.md).
Quy tắc làm việc trong repository: [AGENTS.md](AGENTS.md).

## Chạy hạ tầng cục bộ

```bash
cp .env.example .env
# Đặt POSTGRES_PASSWORD riêng trong .env; đổi POSTGRES_PORT nếu cổng đã được dùng.
docker compose up -d
```

PostgreSQL lắng nghe ở cổng cấu hình trong `.env`. File `.env` không được commit.

## Chạy API cục bộ

Nạp thông tin PostgreSQL từ `.env` vào môi trường của tiến trình API:

```bash
set -a
. ./.env
set +a
export ConnectionStrings__Postgres="Host=127.0.0.1;Port=${POSTGRES_PORT};Database=${POSTGRES_DB};Username=${POSTGRES_USER};Password=${POSTGRES_PASSWORD}"
dotnet run --project ReviewService/src/Api/ReviewService.Api.csproj
```

API dùng cổng riêng trong `launchSettings.json`. Cấu hình kết nối trống sẽ làm API dừng ngay lúc khởi động.

## Build và Test

```bash
dotnet build ReviewService.sln
dotnet test ReviewService.sln
```

## Git hook

Sau khi khởi tạo Git trong thư mục service, chạy `./scripts/setup-git-hooks.sh` (hoặc bản `.ps1` trên PowerShell). Hook kiểm tra branch nền `origin/review/develop`, rồi build và test trước khi push.

## Common và xử lý lỗi

Template có `Result`/`Result<T>` và `Error`/`ErrorType` (tham khảo AuthService).
Application trả `Result` cho lỗi dự kiến; controller dùng `this.ToProblem(result.Error)`
để ánh xạ sang 400/401/403/404/409/410/422/500. Không gọi `ToProblem(Error.None)`.
`GlobalExceptionHandler` đã đăng ký tại API, trả 500 ProblemDetails kèm `traceId`,
không trả exception message hoặc payload; request bị hủy không chuyển thành lỗi nghiệp vụ.

`Domain/IRepositories/IRepo<TEntity, TKey>` là contract CRUD có CancellationToken,
không phụ thuộc EF/HTTP. Repository theo aggregate chỉ kế thừa khi cần đủ các thao tác;
nếu không, định nghĩa contract nhỏ theo use case. Implementation persistence ở
`Domain/Repositories` theo bố cục hiện tại của RentalService; không sinh generic EF
repository hoặc entity nghiệp vụ giả. `GetAllAsync` chỉ dùng cho tập dữ liệu nhỏ;
với dữ liệu lớn, contract chuyên biệt phải hỗ trợ phân trang.

Template test kiểm tra Result invariant, ánh xạ error và exception qua HTTP ở
Production, gồm fallback khi client không nhận JSON. Không sao chép mã lỗi,
constraint database hay dependency đặc thù nghiệp vụ AuthService.

## Review Outbox pilot

From the repository root, restore the packages from NuGet.org and build.

```sh
dotnet restore ReviewService.sln
dotnet build ReviewService.sln -c Release --no-restore
dotnet test ReviewService.sln -c Release --no-build
```

The hosted Outbox runs one claim batch per process and can wake after the outer
transaction commits. Signals are enabled with a 10-second fallback. For a polling
comparison or rollback, use `Workers__Outbox__AcceptSignals=false` and
`Workers__Outbox__FallbackInterval=00:00:00.500`. The real integration tests
require the PostgreSQL and Kafka endpoints configured in
`RealPostgreSqlAndKafkaIntegrationTests`. The pilot tests create and drop their
own PostgreSQL databases.

For the Review-only staging campaign, specify `Timeout=5;Command Timeout=5`
in the isolated PostgreSQL connection string. The Outbox worker requests batch
cancellation after 20 seconds, Kafka delivery has a 10-second budget, and the
claim lease lasts 30 seconds. Allow at least 35 seconds before Compose forcibly
stops Review. A delivery that races cancellation can still reach Kafka, so
reconciliation must check stable event identity and downstream deduplication.
Use the same image and keep the database and Kafka topic when rolling back
to polling. See the qualification runbook in AdaptiveBackgroundProcessing.

## Theo dõi tác vụ nền

Đặt `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` hoặc `OTEL_EXPORTER_OTLP_ENDPOINT`
khi host có máy thu OpenTelemetry. Với HTTP protobuf, đặt
`OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf` và dùng đường dẫn `/v1/metrics`
nếu dùng endpoint riêng cho metrics. Các chỉ số dùng tên dịch vụ
`dprental-review` mặc định và có thuộc tính `worker`.
Theo dõi `worker.batch_failures` và `worker.empty_scans` cùng số liệu tồn
đọng hoặc tuổi tác vụ của hàng đợi nghiệp vụ.
