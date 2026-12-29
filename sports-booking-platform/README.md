# Sân Nhà — Sports Booking Platform

Ứng dụng đặt sân cầu lông, pickleball, bóng bàn và ghép đồng đội. Backend Java 25 / Spring Boot 3.5, Gateway WebFlux, PostgreSQL, Redis, RabbitMQ; frontend React / Vite.

## Chia sẻ bản demo qua HTTPS

Bản dành cho buổi trình bày chạy bốn dịch vụ nghiệp vụ và Gateway trên Docker Compose, cùng PostgreSQL/PostGIS, Redis và RabbitMQ. Nginx phục vụ React và chuyển tiếp API. [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) cung cấp URL HTTPS tạm thời. Máy chủ phải bật, có Internet và Docker đang chạy. Link thay đổi mỗi lần tạo tunnel. Đây là cấu hình trình diễn có mã truy cập, không dùng cho vận hành thật.

Cần Docker Compose v2 trở lên, Python 3.10+, JDK 25, Maven và Node.js có npm. Tại thư mục `sports-booking-platform`, lần đầu cài phụ thuộc giao diện rồi đóng gói và chia sẻ.

```powershell
npm ci --prefix frontend-web
python scripts/deploy-demo.py --build --share
```

Mở `.local/deploy/access.txt` để lấy URL, mã vào trang và tài khoản mẫu. Chỉ chia sẻ với người tham dự. Người có mã có thể dùng cả tài khoản quản trị thử. Không nhập thông tin cá nhân hoặc chuyển tiền thật. Sau 12 giờ, nhập lại mã để tiếp tục.

| Thao tác | Lệnh |
| --- | --- |
| Bật lại, dùng bản đã đóng gói và lấy link mới | `python scripts/deploy-demo.py --share` |
| Kiểm tra lại đường dẫn đang chạy | `python scripts/deploy-demo.py --verify-link` |
| Kiểm tra React và năm tiến trình Java qua cổng nội bộ | `python scripts/deploy-demo.py --check` |
| Dừng chia sẻ và toàn bộ container của bản demo | `python scripts/deploy-demo.py --stop` |

Mỗi lần chạy `--share`, script nạp tài khoản mẫu, bổ sung lịch 30 ngày cho 12 cụm sân và kiểm tra đăng nhập trước khi mở tunnel. Docker dùng project riêng `sannha-demo`. Dữ liệu được giữ trong volume sau khi dừng. Giữ tệp `.local/deploy/demo.env` cùng volume, không đưa tệp này lên Git. Muốn đổi mã, dừng demo, thay cả `SN_CODE` và `SN_COOKIE` bằng hai chuỗi hex ngẫu nhiên mới trong tệp đó rồi chạy lại `--share`.

Bản demo chỉ mở Nginx trên `127.0.0.1:18180`. Không dùng dữ liệu thanh toán của máy phát triển, thông tin ngân hàng thật, khóa AI hoặc dịch vụ email bên ngoài. Trợ lý dùng tra cứu cục bộ. Dùng `--build` khi thay đổi mã nguồn. Để chạy bộ kiểm thử năm kịch bản riêng biệt, dùng hướng dẫn mô phỏng ở dưới.

## Ứng dụng điện thoại

[Sân Nhà cho Android](android-app/README.md) dùng chung giao diện React với web. APK có dữ liệu mẫu để trình bày độc lập và có thể kết nối Gateway qua USB.

## Chạy kiểm thử backend

Yêu cầu JDK 25 và Maven 3.9.16, hoặc dùng Maven Wrapper đã kèm trong dự án:

```powershell
mvn test
# Hoặc: .\mvnw.cmd test
mvn package -DskipTests
```

Các test dùng H2, không cần khởi động Docker. Kiểm thử giữ chỗ chạy hai transaction đồng thời; Redis và client liên dịch vụ trong các bài kiểm tra này được mock. Xem [báo cáo rà soát backend](docs/backend-review.md) để biết giới hạn.

### Năm kịch bản demo môn học

Sau khi bật Docker Desktop, chạy tại thư mục `sports-booking-platform` trong PowerShell.

```powershell
./scripts/start-simulation.ps1 -Build
python scripts/check-simulation.py --check-coursework
./scripts/stop-simulation.ps1
```

Lệnh kiểm tra chỉ chạy với môi trường mô phỏng có xác minh chữ ký phiên. Nó tạo tài khoản mẫu nếu thiếu, dùng sân kỹ thuật, rút ngắn hạn của các đơn vừa tạo và giữ dữ liệu thử sau khi dừng. Không chuyển tiền thật. Nếu vừa đóng gói bằng `mvn package`, có thể bỏ `-Build`.

| Kịch bản | Kết quả cần quan sát |
| --- | --- |
| Hai khách cùng gửi yêu cầu, chủ sân xác nhận đồng thời | Một đơn chờ cọc, một đơn hết hiệu lực. Ca chỉ bị giữ một lần. |
| Khách không cọc | Đơn hết hạn, ca tự mở lại. |
| Khách báo chuyển, admin duyệt hai lần sau hạn | Tra đúng giao dịch theo mã vé, chỉ một khoản hoàn 40.000đ, vé vẫn hết hạn. |
| Đổi lịch khi thành viên đã góp tiền | Ca cũ mở lại, ca mới đã đặt. Thành viên thấy giờ mới qua RabbitMQ, có thể rời đội và xác nhận nhận lại tiền góp. |
| Chủ sân hủy vé đã cọc | Phòng chuyển sang CANCELLED. Admin hoàn cọc cho khách, chủ phòng hoàn tiền góp cho thành viên. |

Ngày 29/12/2026, cả 30 bước kiểm tra trong năm kịch bản đều đạt. Kết quả này tính riêng với 104 kiểm thử Java, 68 kiểm thử web và 66 lần kiểm tra kết xuất giao diện. Xem [phụ lục kiểm thử](../So-do-va-kiem-thu-San-Nha.zip).

## Chạy backend local

Khởi động Docker Desktop trước, sau đó:

```powershell
docker compose up -d
```

Sau khi build `mvn package`, mở 5 terminal tại thư mục này, chạy mỗi lệnh trong một terminal:

```powershell
java -jar identity-service/target/identity-service-1.0.0.jar
java -jar facility-service/target/facility-service-1.0.0.jar
java -jar booking-service/target/booking-service-1.0.0.jar
java -jar matchmaking-service/target/matchmaking-service-1.0.0.jar
java -jar api-gateway/target/api-gateway-1.0.0.jar
```

| Service | Cổng local |
| --- | --- |
| Gateway (frontend gọi cổng này) | 8080 |
| Identity | 8081 |
| Facility | 8082 |
| Booking | 8083 |
| Matchmaking | 8084 |

Swagger của từng service servlet: `http://localhost:8081/swagger-ui/index.html` (thay cổng tương ứng). Các API nghiệp vụ phải được gọi qua Gateway. Không đưa khóa nội bộ vào frontend hoặc Postman của người dùng cuối.

DB local dùng tài khoản `postgres`, mật khẩu `password123`; Compose chỉ mở các cổng hạ tầng trên loopback. Không dùng những giá trị này khi triển khai thật.

### Đặt sân, thanh toán VietQR và số dư chủ sân

Khách gửi yêu cầu miễn phí trước giờ chơi ít nhất 30 phút. Hạn chờ chủ sân là mốc sớm hơn giữa 30 phút sau khi gửi và 20 phút trước giờ chơi. Ví dụ, yêu cầu lúc 17h30 cho ca 18h hết hạn lúc 17h40. Sân vẫn trống trong lúc chờ. Chủ sân gọi xác nhận, sau đó giữ sân 5 phút chờ cọc cố định **40.000đ**. Khách quét VietQR và báo đã chuyển. Hạn đối soát cọc là 15 phút tính từ lần báo đầu. Admin kiểm tra sao kê rồi xác nhận cọc. Sau check-in, khách thanh toán phần còn lại qua VietQR và admin duyệt tương tự. Lượt chơi hoàn tất được quyết toán **90% cho chủ sân, 10% cho admin**.

Khi khách báo chuyển, vé chuyển sang hiển thị “Đang đối soát” và dừng nhắc thanh toán. Admin có thể tra cứu theo mã vé đầy đủ qua `GET /api/v1/admin/bank-transfers?bookingCode=BK-…`. Chỉ lệnh REPORTED mới được duyệt. Nếu từ chối, admin ghi lý do để khách kiểm tra và báo lại trong hạn cũ.

Vé đã cọc được đổi một lần khi cả ca cũ và mới còn ít nhất 120 phút, cùng cụm sân, môn và giá gốc. Chủ sân nhận khách từ 30 phút trước giờ chơi đến trước phút thứ 15 sau khi bắt đầu, trong thời gian ca còn hiệu lực. Từ phút thứ 15, chủ sân có thể ghi vắng khách chưa nhận sân. Chỉ hoàn tất sau khi hết ca, đã check-in và đã xác minh đủ tiền.

Khách hủy trước ít nhất **2 tiếng** hoặc chủ sân hủy: hoàn đủ cọc. Khách hủy muộn/vắng mặt: cọc chia **20.000đ cho chủ sân, 20.000đ cho admin**. Web gửi kèm `expectedRefund` khi khách hủy. Nếu tiền hoàn thay đổi, hệ thống giữ vé và yêu cầu xác nhận lại. Chủ sân yêu cầu rút số dư, admin chuyển tiền thật rồi ghi mã giao dịch.

Cấu hình ngân hàng theo [booking-service/bank.env.example](booking-service/bank.env.example); hướng dẫn vận hành: [docs/vietqr-manual.txt](docs/vietqr-manual.txt). Backend tạo nội dung VietQR, giao diện hiển thị mã để người chơi quét bằng ứng dụng ngân hàng.

Môi trường đồ án dùng profile simulation và DB riêng. Giao diện thể hiện rõ dữ liệu mô phỏng. Dù mô phỏng, người chơi vẫn báo đã chuyển và admin duyệt qua UI; chưa nhận tiền thì chưa cập nhật đã thanh toán. Mã giao dịch SIM... chỉ dành cho demo.

DB cũ cần chạy [migration thanh toán](init-db/migrations/20261206-booking-payments.sql) sau khi sao lưu, trước khi chạy `prod`. Sau đó chạy [migration VietQR](init-db/migrations/20261207-vietqr-manual.sql) và [migration giữ ca](init-db/migrations/20261217-booking-slots.sql). Mỗi migration chỉ áp dụng một lần. Dữ liệu tiền thật lịch sử cần đối soát riêng; không tự đưa giao dịch mô phỏng vào số dư rút tiền.

Với cơ sở dữ liệu đã có, sao lưu trước khi nâng cấp. Chạy lần lượt [phiên đăng nhập](init-db/migrations/20261226-identity-sessions.sql), [khôi phục mật khẩu](init-db/migrations/20261226-identity-recovery.sql) và [refresh token](init-db/migrations/20261227-identity-refresh.sql) trên `identity_db`. Chạy [cập nhật phòng ghép đội](init-db/migrations/20261226-matchmaking-updates.sql) trên `matchmaking_db`.

### Đăng nhập và quản lý phiên

- Sau nâng cấp, đăng nhập lại để nhận JWT có mã phiên. Access token mặc định có hiệu lực 15 phút (`ACCESS_TOKEN_TTL_MS`). Phiên có thời hạn cố định 7 ngày (`APP_SESSION_LIFETIME=7d`). Dùng HTTPS và proxy cùng trang khi chạy `prod`.
- `POST /api/v1/auth/refresh` nhận cookie HttpOnly và header `X-Refresh-Session` chứa `sessionId` từ phản hồi đăng nhập. Sau mỗi lần làm mới phải dùng cookie mới. Nếu dùng lại token cũ, hệ thống thu hồi phiên đó.
- Với JWT còn hiệu lực, gọi `POST /api/v1/auth/logout` để kết thúc phiên hiện tại hoặc thêm `?all=true` để thu hồi mọi phiên của tài khoản. Khóa tài khoản và đặt lại mật khẩu cũng làm mất hiệu lực các phiên cũ.
- Gateway mặc định nhận tối đa 10 yêu cầu đăng nhập từ một IP trong 60 giây. Cấu hình bằng `APP_LOGIN_MAX_ATTEMPTS` và `APP_LOGIN_WINDOW_SECONDS`. Khi nhận HTTP 429, chờ số giây trong `Retry-After`. Mỗi Gateway đếm độc lập trong bộ nhớ theo IP kết nối trực tiếp. Nếu có reverse proxy, nhiều người dùng có thể chung hạn mức.
- Chủ sân tạo và chỉnh giá ca từ 40.000 đồng. Khách kiểm tra mã qua `POST /api/v1/bookings/quote`, gửi `expectedTotal` khi đặt để phát hiện thay đổi giá. Danh sách kèo công khai không trả thông tin nhận tiền. Thành viên được duyệt xem VietQR tại `GET /api/v1/lobbies/{id}/members/me` khi cần góp tiền trước giờ chơi.


### Tài khoản và dữ liệu

Để thử thanh toán VietQR và đối soát thủ công, dùng môi trường riêng: `./scripts/start-simulation.ps1 -Build` (chỉ cần `-Build` khi JAR thiếu/cũ), rồi `python scripts/check-simulation.py --seed-only`. Script dùng DB/Redis/RabbitMQ riêng ở cổng 15432/16379/15673 và profile `simulation`; frontend vẫn mở ở `http://127.0.0.1:5173`. Dùng các tài khoản mẫu bên dưới. Để dừng: `./scripts/stop-simulation.ps1`; dữ liệu thử được giữ lại. Kiểm tra xuyên API bằng `python scripts/check-simulation.py` sẽ tạo thêm giao dịch và số dư **mô phỏng**, đồng thời điều chỉnh giờ của các đơn kiểm thử để không phải chờ hết trận. Các yêu cầu hoàn cọc có thể được admin duyệt bằng mã SIM... trong môi trường demo, không chuyển tiền thật.

Xem [65 tài khoản thử](TAI_KHOAN_TEST.txt) và [12 cụm sân, vị trí, ảnh sơ đồ và bảng giá](docs/san-va-bang-gia.md). File [seed-test-accounts.sql](init-db/seed-test-accounts.sql) bổ sung tài khoản và hồ sơ thể thao còn thiếu, giữ nguyên thông tin đã có. Lệnh `--seed-only` tạo thêm lịch mô phỏng trong 30 ngày cho 72 sân con và bàn, trong đó có 36 sân tại Dĩ An, Bình Dương.

Để thử với dữ liệu người chơi, chạy `python scripts/check-simulation.py --seed-activity` sau khi bật môi trường mô phỏng. Lệnh này nạp cả tài khoản và sân, tạo 50 lịch tập có cọc giả lập (8 lịch đã đổi giờ), 12 lượt hủy và 12 phòng ghép đội. Chạy lại sẽ bỏ qua các đơn mẫu đã tạo. Phòng sẽ ẩn khỏi danh sách mở khi đến giờ chơi. Không chuyển tiền thật.

- Đăng ký qua frontend hoặc `POST /api/v1/auth/register`, gồm `phone`, `email`, `password` (8–72 ký tự, tối đa 72 byte UTF-8), `fullName`, `role` (`PLAYER` hoặc `FACILITY_MANAGER`).
- Đăng nhập bằng `phoneOrEmail` và `password`; gửi `Authorization: Bearer <accessToken>` khi gọi API cần đăng nhập.
- DB thật không tự sinh sân/tài khoản demo. Chủ sân đăng ký cụm sân, admin duyệt rồi chủ sân thêm sân con cùng các khung giờ tương lai.
- Với máy phát triển riêng, có thể nâng một tài khoản đã đăng ký lên admin bằng SQL trong `identity_db`: `UPDATE users SET role = 'ADMIN' WHERE email = 'email-cua-ban';` Sau đó đăng nhập lại để nhận JWT mới. Không cho phép tự đăng ký ADMIN qua API.

## Chạy frontend

```powershell
cd frontend-web
npm install
npm run dev
```

Mở `http://127.0.0.1:5173`. Hướng dẫn chế độ dữ liệu mẫu và kết nối API nằm trong [frontend-web/README.md](frontend-web/README.md).

## Trợ lý Sân Nhà

Khách có thể mở **Hỏi Sân Nhà** ở góc dưới bên phải mà không cần đăng nhập. Thử hỏi “Tìm sân cầu lông ngày mai”, sau đó nhập “Quận 11 từ 18h dưới 125k”. Trợ lý giữ tiêu chí của lần tìm liền trước và hiển thị tối đa ba cụm sân, mỗi cụm một ca trống. Khi mở gợi ý, trang chi tiết kiểm tra lại ca trước khi chọn. Khách vẫn phải tự gửi yêu cầu.

Ở chế độ live, **api-gateway** ưu tiên Google Gemini. Gateway đọc `GEMINI_API_KEY` hoặc tệp `~/.sannha/gemini.key` bên ngoài dự án. Trên máy phát triển, chỉ cấp quyền đọc tệp cho tài khoản chạy Gateway. Profile `prod` bỏ qua tệp này. Biến `GEMINI_MODEL` mặc định là `gemini-3.1-flash-lite`. Sau khi đổi khóa, khởi động lại Gateway.

Nếu đã lưu khóa cục bộ, chỉ cần chạy lệnh Java bên dưới. Để dùng khóa tạm cho phiên PowerShell hiện tại, nhập qua dòng đầu tiên.

```powershell
$env:GEMINI_API_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'Gemini API key' -AsSecureString)).Password
java -jar api-gateway/target/api-gateway-1.0.0.jar
```

Không ghi khóa vào mã nguồn, tệp Vite hoặc biến `VITE_*`. Nếu không cấu hình Gemini, Gateway có thể dùng `OPENAI_API_KEY` và `SUPPORT_AI_MODEL` (mặc định `gpt-4.1-mini`). Khi Gemini lỗi, ứng dụng chuyển sang tra cứu cục bộ. Gọi API có thể phát sinh chi phí. Khi dùng địa chỉ web riêng, đặt `FRONTEND_ORIGIN` trùng với origin của frontend.

- `POST /api/v1/support/chat` nhận `message` dài 1–500 ký tự và `previousTopic` tùy chọn. Gateway gửi câu hỏi hiện tại, tên chủ đề trước, ngày tại Việt Nam và hướng dẫn phân loại đến nhà cung cấp đã chọn. Ứng dụng không đính kèm JWT, lịch sử trò chuyện, hồ sơ hay vé. Bộ lọc chỉ nhận diện một số mẫu thông tin riêng tư, vì vậy khách nên tránh nhập dữ liệu nhạy cảm.
- AI phân loại chủ đề và tách môn, khu vực, ngày, giờ bắt đầu sớm nhất và ngân sách mỗi ca. Lời hướng dẫn lấy từ nội dung có sẵn của Sân Nhà. Giá và ca trống lấy từ cùng nguồn dữ liệu với trang Tìm sân. Trợ lý không có quyền đặt, hủy hay xác nhận thanh toán.
- Khi thiếu khóa, quá thời gian 8 giây, hết hạn mức hoặc dịch vụ AI gặp lỗi, trình duyệt dùng từ khóa và hướng dẫn có sẵn. Nếu API sân lỗi, trợ lý báo rõ chưa tải được lịch. Bản `npm run dev:demo` luôn tra cứu cục bộ bằng dữ liệu mẫu.
- Gateway giới hạn 10 yêu cầu AI mỗi phút theo địa chỉ kết nối trực tiếp và 60 yêu cầu mỗi phút trên mỗi tiến trình. Với reverse proxy, nhiều khách có thể dùng chung một địa chỉ. Khi chạy nhiều bản sao, nên đặt hạn mức dùng chung tại proxy và theo dõi chi phí.

## Trước khi triển khai

Profile `prod` yêu cầu `JWT_SECRET` (Gateway/Identity), `INTERNAL_API_KEY` (tất cả service), `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD` (từng service có DB), `FRONTEND_ORIGIN` (Gateway), `PAYMENT_BANK_BIN`, `PAYMENT_BANK_NAME`, `PAYMENT_BANK_ACCOUNT_NUMBER`, `PAYMENT_BANK_ACCOUNT_NAME` (Booking). Các biến Spring chuẩn dùng để cấu hình Redis/RabbitMQ. Các URL liên dịch vụ có thể đổi qua `IDENTITY_SERVICE_URL`, `FACILITY_SERVICE_URL`, `BOOKING_SERVICE_URL` và biến cấu hình route Gateway.

Khi chạy `prod`, Gateway và Identity yêu cầu hai khóa khác nhau, mỗi khóa ít nhất 32 ký tự. Tạo hai giá trị ngẫu nhiên độc lập và cấp qua môi trường. Gateway yêu cầu `FRONTEND_ORIGIN` ở dạng `https://ten-mien` không kèm đường dẫn. Identity yêu cầu cookie Secure. Cấu hình tiêu đề HTTP tại máy chủ phục vụ HTML theo [hướng dẫn web](frontend-web/README.md).

Chuẩn bị migration/schema và backfill dữ liệu cũ trước khi bật `prod`, vì profile này kiểm tra schema bằng `ddl-auto=validate`. Đọc các giới hạn đối soát, thanh toán và giao dịch liên dịch vụ trong báo cáo rà soát; bản local không thay thế kiểm thử tích hợp trên hạ tầng thật.
