# Sân Nhà — Sports Booking Platform

Ứng dụng đặt sân cầu lông, pickleball, bóng bàn và ghép đồng đội. Backend Java 25 / Spring Boot 3.5, Gateway WebFlux, PostgreSQL, Redis, RabbitMQ; frontend React / Vite.

## Chạy kiểm thử backend

Yêu cầu JDK 25 và Maven 3.9.16, hoặc dùng Maven Wrapper đã kèm trong dự án:

```powershell
mvn test
# Hoặc: .\mvnw.cmd test
mvn package -DskipTests
```

Các test dùng H2, không cần khởi động Docker. Kiểm thử giữ chỗ chạy hai transaction đồng thời; Redis và client liên dịch vụ trong các bài kiểm tra này được mock. Xem [báo cáo rà soát backend](docs/backend-review.md) để biết giới hạn.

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

Khách gửi yêu cầu miễn phí kèm thông tin liên hệ. Chủ sân gọi xác nhận, sau đó giữ sân 5 phút chờ cọc cố định **40.000đ**. Khách quét VietQR và báo đã chuyển; admin đối soát để xác nhận cọc. Sau check-in, khách thanh toán phần còn lại qua VietQR và admin duyệt tương tự. Lượt chơi hoàn tất được quyết toán **90% cho chủ sân, 10% cho admin**.

Khách hủy trước ít nhất **2 tiếng** hoặc chủ sân hủy: hoàn đủ cọc. Khách hủy muộn/vắng mặt: cọc chia **20.000đ cho chủ sân, 20.000đ cho admin**. Chủ sân yêu cầu rút số dư, admin chuyển tiền thật rồi ghi mã giao dịch.

Cấu hình ngân hàng theo [booking-service/bank.env.example](booking-service/bank.env.example); hướng dẫn vận hành: [docs/vietqr-manual.txt](docs/vietqr-manual.txt). QR được tạo offline, không cần tài khoản MoMo Business hay khóa dịch vụ thanh toán.

Môi trường đồ án dùng profile simulation và DB riêng. Giao diện thể hiện rõ dữ liệu mô phỏng. Dù mô phỏng, người chơi vẫn báo đã chuyển và admin duyệt qua UI; chưa nhận tiền thì chưa cập nhật đã thanh toán. Mã giao dịch SIM... chỉ dành cho demo.

DB cũ cần chạy [migration thanh toán](init-db/migrations/20261206-booking-payments.sql) sau khi sao lưu, trước khi chạy `prod`. Sau migration trên, chạy thêm [migration VietQR](init-db/migrations/20261207-vietqr-manual.sql). Dữ liệu tiền thật lịch sử cần đối soát riêng; không tự đưa giao dịch mô phỏng vào số dư rút tiền.

### Tài khoản và dữ liệu

Để thử thanh toán khi chưa có khóa MoMo, dùng môi trường riêng: `./scripts/start-simulation.ps1 -Build` (chỉ cần `-Build` khi JAR thiếu/cũ), rồi `python scripts/check-simulation.py --seed-only`. Script dùng DB/Redis/RabbitMQ riêng ở cổng 15432/16379/15673 và profile `simulation`; frontend vẫn mở ở `http://127.0.0.1:5173`. Dùng các tài khoản mẫu bên dưới. Để dừng: `./scripts/stop-simulation.ps1`; dữ liệu thử được giữ lại. Kiểm tra xuyên API bằng `python scripts/check-simulation.py` sẽ tạo thêm giao dịch và số dư **mô phỏng**, đồng thời điều chỉnh giờ của các đơn kiểm thử để không phải chờ hết trận. Các yêu cầu hoàn cọc có thể được admin duyệt bằng mã SIM... trong môi trường demo, không chuyển tiền thật.

Danh sách đăng nhập và cách nạp 7 tài khoản local: [TAI_KHOAN_TEST.txt](TAI_KHOAN_TEST.txt). File nạp: [seed-test-accounts.sql](init-db/seed-test-accounts.sql). Script chỉ thêm tài khoản mẫu, không tự chạy và không ghi đè tài khoản đã tồn tại.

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

## Trước khi triển khai

Profile `prod` yêu cầu `JWT_SECRET` (Gateway/Identity), `INTERNAL_API_KEY` (tất cả service), `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD` (từng service có DB), `FRONTEND_ORIGIN` (Gateway), `PAYMENT_BANK_BIN`, `PAYMENT_BANK_NAME`, `PAYMENT_BANK_ACCOUNT_NUMBER`, `PAYMENT_BANK_ACCOUNT_NAME` (Booking). Các biến Spring chuẩn dùng để cấu hình Redis/RabbitMQ. Các URL liên dịch vụ có thể đổi qua `IDENTITY_SERVICE_URL`, `FACILITY_SERVICE_URL`, `BOOKING_SERVICE_URL` và biến cấu hình route Gateway.

Chuẩn bị migration/schema và backfill dữ liệu cũ trước khi bật `prod`, vì profile này kiểm tra schema bằng `ddl-auto=validate`. Đọc các giới hạn đối soát, thanh toán và giao dịch liên dịch vụ trong báo cáo rà soát; bản local không thay thế kiểm thử tích hợp trên hạ tầng thật.
