# Chuẩn bị trước khi deploy

## 1. Repo và phiên bản nguồn

Repo đích: `MinLD/Industrial-Equipment-Rental`. Tại thời điểm nhập code, repo đích trống và **public**, còn hai repo nguồn private. Chủ repo đã xác nhận chủ đích công khai toàn bộ mã nguồn; giữ repo đích public. Không đưa `.env`, Firebase JSON, SSH private key hoặc database dump lên GitHub.

Frontend: `develop`, commit ghi trong `sources.lock.json`. Backend không có một nhánh develop chung: repo này nhập bản đầu nhánh `auth/develop`, `catalog/develop`, `gateway/develop`, `inventory/develop`, `media/develop`, `rental/develop`, `payment/develop`, `recommendation/develop`, `notification/develop`, `review/develop`, `analytic/develop`. Platform được giữ riêng để tham khảo, các gitlink cũ đã được thay bằng mã nguồn thật tại `backend/`.

GitHub CLI có thể báo token không hợp lệ khi môi trường chặn kết nối mạng của lệnh `gh`. Việc xác thực qua GitHub API đã xác nhận tài khoản MinLD có credential hợp lệ với quyền repo/workflow. Không gửi token trong chat. Khi làm việc từ terminal thông thường, dùng `gh auth status` để kiểm tra, chỉ chạy `gh auth login -h github.com` và `gh auth setup-git` nếu thực sự cần đăng nhập lại.

## 2. Tự sinh các giá trị nội bộ

Chạy từ thư mục repo:

```bash
python3 scripts/env.py
```

Script tạo `.env` mode 0600 và `secrets/` mode 0700. Nó không in giá trị bí mật và từ chối ghi đè cấu hình/khóa có sẵn.

| Nội dung | Cách tạo |
|---|---|
| Mật khẩu PostgreSQL quản trị và 11 database/user riêng | Script sinh ngẫu nhiên 32 byte cho từng giá trị |
| Valkey, MinIO, Meilisearch, khóa bootstrap admin, khóa HTTP nội bộ | Script sinh riêng từng khóa |
| Rental → Payment và Payment → Integrity | Hai khóa độc lập, không dùng lại khóa nội bộ chung |
| JWT Auth | RSA 3072-bit, private/public PEM tại `secrets/` |
| Mã hóa dữ liệu Payment | AES-256 key dạng Base64 tại `secrets/payment-encryption.b64` |
| Chữ ký bằng chứng Payment | ECDSA P-256 PKCS#8; private chỉ mount vào IntegrityHost, public truyền cho Payment/Rental/Analytics |
| SePay webhook API key | Script sinh; bạn nhập cùng giá trị vào cấu hình webhook SePay |

Khóa Payment dùng để đọc dữ liệu và xác minh lịch sử: phải backup cùng database. Không xóa rồi sinh lại khi nâng cấp. Giữ `PAYMENT_SIGNING_KEY_ID=payment-proof-v1`; thay khóa cần quy trình rotation giữ khóa public cũ cho mọi consumer.

File khóa có mode 0444 trong thư mục host 0700 để UID không phải root trong container đọc được file được mount. Firebase JSON đặt tại `SECRETS_DIR/firebase-service-account.json`, mode 0444; thư mục cha vẫn 0700. Không chia sẻ thư mục này cho tài khoản không liên quan.

## 3. Những phần bạn cần tạo trên web

| Dịch vụ | Bạn cần cung cấp | Điền vào đâu |
|---|---|---|
| Tên miền/DNS | Hai hostname ứng dụng và API, email liên hệ TLS tùy chọn | `APP_DOMAIN`, `API_DOMAIN`, `ACME_EMAIL`; đặt `AUTH_JWT_ISSUER=https://<API_DOMAIN>` |
| Firebase Authentication/Google | Firebase project, một Web App, bật provider Google, thêm domain ứng dụng vào Authorized domains | `FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_APP_ID` |
| Firebase Admin | Project settings → Service accounts → Generate new private key của **cùng project** | File `secrets/firebase-service-account.json`, chỉ mount vào AuthService |
| SMTP (tùy chọn) | Mặc định tắt theo yêu cầu. Khi cần gửi email mới bật và cấu hình nhà cung cấp SMTP | `SMTP_ENABLED=false`; khi bật dùng `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_ENABLE_SSL`, `SMTP_SENDER_EMAIL`, `SMTP_SENDER_NAME` |
| Ngân hàng/SePay | Tài khoản SePay, liên kết tài khoản ngân hàng, webhook nhận giao dịch | `PAYMENT_BANK`, `PAYMENT_ACCOUNT`; webhook dùng `PAYMENT_SEPAY_WEBHOOK_KEY` do script sinh |

Firebase dùng cho đăng nhập Google; code hiện tại không yêu cầu Firestore, Firebase Storage hoặc một bộ Google OAuth client secret riêng. Bật Google theo [tài liệu Firebase](https://firebase.google.com/docs/auth/web/google-signin). Web config Firebase là cấu hình public được đóng vào frontend khi build; service account JSON là bí mật và không được đưa vào build args.

`SMTP_ENABLED=false` giữ thông báo trong ứng dụng và SignalR, không tạo thêm email delivery job, tạm dừng xử lý các email job đã có và không khởi động hai worker gửi email/đối soát lease. Preflight không yêu cầu credentials SMTP khi tắt. Đây là chế độ không gửi email; không dùng SMTP giả hoặc đánh dấu email là đã gửi thành công.

Frontend local dùng `frontend/.env.local` và Gateway theo launch profile `http://localhost:5050`; Next.js ở `http://localhost:3000`. Khi deploy Docker, root `.env` và GitHub Environment `production` là nguồn cấu hình: các biến server-side `PAYMENT_API_BASE_URL`, `NOTIFICATION_API_BASE_URL`, `ANALYTICS_API_BASE_URL`, `BACKEND_API_URL` dùng `http://gateway:8080`, còn `NEXT_PUBLIC_API_URL` là URL công khai của Gateway được chọn khi cấu hình hosting. Không dùng lại API domain của hệ thống nguồn.

Firebase cần hai nhóm dữ liệu riêng:

- Web config gồm `apiKey`, `authDomain`, `projectId`, `appId`. Đưa vào root `.env`, frontend local và bốn Firebase variables của GitHub production. Những giá trị này không thay thế credentials backend.
- Trong đúng Firebase project, vào Project settings → Service accounts → Generate new private key. Lưu JSON tại `secrets/firebase-service-account.json` hoặc cung cấp đường dẫn file đã tải trên máy để cấu hình. Backend kiểm tra `project_id` phải khớp root `FIREBASE_PROJECT_ID`. Không đưa JSON vào Git hoặc frontend.

Nếu chưa có file Firebase Admin, bản công khai có thể dùng đăng nhập bằng mật khẩu với `FIREBASE_ENABLED=false` và `FIREBASE_SERVICE_ACCOUNT_FILE=/dev/null`. Trang đăng nhập và đăng ký sẽ ẩn nút Google. Khi có JSON và hostname được cấp quyền trong Firebase, đặt `FIREBASE_ENABLED=true`, để trống `FIREBASE_SERVICE_ACCOUNT_FILE` để dùng vị trí mặc định, rồi cập nhật container Auth và frontend.

Để chuẩn bị SePay, đăng ký tại dashboard SePay, liên kết ngân hàng nhận tiền và cung cấp tên ngân hàng/số tài khoản/tên chủ tài khoản. Mật khẩu Internet Banking và OTP được nhập trực tiếp ở luồng xác thực của ngân hàng. Backend hiện nhận giao dịch qua webhook API Key, chưa cần SePay REST API token. Giá trị `PAYMENT_SEPAY_WEBHOOK_KEY` được sinh trong root `.env`; bản sao phục vụ nhập dashboard có thể lưu riêng trong `secrets/sepay-webhook-api-key.txt`. URL webhook được chốt khi có endpoint công khai; chưa trỏ SePay về server nguồn hoặc URL chưa hoạt động.

Code Payment sử dụng **SePay/VietQR**, không phải Stripe. URL webhook theo Gateway/controller nguồn là `POST https://<API_DOMAIN>/api/v1/payment/webhooks` (không có đuôi `/sepay`). SePay gọi HTTP webhook có header `Authorization: Apikey <PAYMENT_SEPAY_WEBHOOK_KEY>`. Không tự tạo tài khoản ngân hàng giả hay dùng số tài khoản mẫu trong appsettings nguồn. Phải kiểm tra giao dịch thử thực tế sau deploy; hoàn tiền/chi tiền cần đối chiếu quy trình admin của ứng dụng.

Khi nhận tiền qua VA chính thức, đặt `PAYMENT_ACCOUNT` thành số VA hiển thị trên QR và `PAYMENT_SEPAY_VA_PARENT_ACCOUNT` thành số tài khoản ngân hàng đã liên kết với SePay. Payment đối chiếu `accountNumber` với tài khoản liên kết và `subAccount` với VA của hóa đơn. Chọn đúng VA trong cấu hình nhận tiền vào của webhook. Khi nhận tiền trực tiếp vào tài khoản chính, để trống `PAYMENT_SEPAY_VA_PARENT_ACCOUNT`.

Tham khảo [SePay developer](https://developer.sepay.vn/). Credentials dịch vụ này không thể được suy ra từ code hoặc tự sinh thay cho tài khoản của bạn.

Ngoài credentials, Rental yêu cầu bản điều khoản đang áp dụng: `RENTAL_TERMS_VERSION`, `RENTAL_TERMS_DOCUMENT_REF`, `RENTAL_TERMS_CONTENT_HASH`. Chọn đúng tài liệu hiển thị cho người thuê, cố định phiên bản và lấy SHA-256 nội dung bằng `sha256sum <file>`. Không dùng hash ngẫu nhiên cho bằng chứng đồng ý điều khoản.

Khi chưa nhận thanh toán, đặt `RENTAL_CHECKOUT_ENABLED=false` để trang đặt thuê thông báo tạm dừng và Rental từ chối tạo đơn. Có thể để trống ba biến điều khoản trong chế độ này. Khi mở đặt thuê, điền điều khoản đã chọn và kiểm tra giao dịch SePay thật trước khi cho khách thanh toán.

Sau khi điền:

```bash
python3 scripts/preflight.py
```

Lệnh này chỉ kiểm tra cấu hình cục bộ, không chứng minh tài khoản SMTP/Firebase/SePay hoặc DNS đã hoạt động.

## 4. GitHub Actions Environment `production`

Tạo tại repo → Settings → Environments → New environment → `production`.

**Environment variables** dùng để build frontend:

| Variable | Giá trị |
|---|---|
| `PUBLIC_API_ORIGIN` | `https://<API_DOMAIN>`, khớp `.env` trên VPS |
| `FIREBASE_API_KEY` | Khớp `NEXT_PUBLIC_FIREBASE_API_KEY` |
| `FIREBASE_AUTH_DOMAIN` | Khớp `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` |
| `FIREBASE_PROJECT_ID` | Khớp `FIREBASE_PROJECT_ID` |
| `FIREBASE_APP_ID` | Khớp `NEXT_PUBLIC_FIREBASE_APP_ID` |
| `SUPPORT_EMAIL` | Email hỗ trợ InduRental hiển thị công khai, tùy chọn |

**Environment secrets** dùng cho SSH khi bật tùy chọn deploy:

| Secret | Giá trị |
|---|---|
| `VPS_HOST` | IP VPS hoặc hostname, không có `ssh://` |
| `VPS_PORT` | Cổng SSH, thường `22` |
| `VPS_USER` | User triển khai riêng, ví dụ `deploy` |
| `VPS_SSH_KEY` | Toàn bộ private key Ed25519 của CI, không đặt passphrase cho key dùng tự động |
| `VPS_KNOWN_HOSTS` | Dòng known_hosts của VPS, kiểm tra fingerprint bằng console nhà cung cấp trước khi lưu |

Sinh SSH key trên máy bằng `ssh-keygen -t ed25519 -f /tmp/dprental-deploy-key -C dprental-github-actions -N ''`. Đặt public key vào `~deploy/.ssh/authorized_keys` trên VPS và private key vào secret `VPS_SSH_KEY`; giữ bản sao an toàn hoặc xóa file tạm sau khi lưu. Không dùng mật khẩu root trong workflow.

Workflow Release dùng `GITHUB_TOKEN` với quyền `packages: write` để publish và `packages: read` để kéo image trên VPS. Credential kéo image chỉ tồn tại trong thư mục cấu hình Docker tạm của lần deploy. Nếu một package đã tồn tại và thuộc repo khác, kiểm tra quyền Actions của package trước.

Workflow chỉ chạy Release trên `main`. Có thể bật branch protection yêu cầu CI trước khi merge; hạn chế người có quyền chỉnh workflow và quyền vào environment production. [Tài liệu GitHub về environment và concurrency](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/control-deployments).
