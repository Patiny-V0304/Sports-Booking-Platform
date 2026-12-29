# Rà soát backend — 02/12/2026

Đã đọc cấu hình, controller, DTO, entity, repository, client liên dịch vụ và nghiệp vụ của cả 5 service cùng common-library. Báo cáo này phân biệt lỗi đã sửa với phần cần kiểm tra khi có hạ tầng thật.

## Kiểm tra bổ sung ngày 29/12/2026

Đã đóng gói bằng `mvn package` với 104 kiểm thử Java đạt, chạy 68 kiểm thử web, build Vite và 66 lần kiểm tra kết xuất thành công. Lệnh `python scripts/check-simulation.py --check-coursework` đã chạy qua Gateway với PostgreSQL, Redis và RabbitMQ riêng. Cả 30 bước trong [năm kịch bản](../README.md#năm-kịch-bản-demo-môn-học) đều đạt. Chưa thử ngắt mạng hoặc dừng tiến trình giữa giao dịch. Các phần ghi ngày cũ dưới đây mô tả kết quả của từng đợt trước.

## Các lỗi đã sửa

| Khu vực | Thay đổi |
| --- | --- |
| Khởi động | Chuyển FacilityServiceApplication vào đúng package; bỏ Swagger MVC khỏi dependency dùng chung để Gateway chạy WebFlux; sửa Maven Wrapper trên Windows và dùng Maven 3.9.16. |
| Xác thực | Chặn đăng ký ADMIN; chuẩn hóa email; không serialize passwordHash hoặc User lồng trong SportProfile. |
| Gateway | Xóa header danh tính do client tự gửi, giới hạn chính xác API công khai, kiểm tra vai trò cho thao tác chủ sân/admin, thu hẹp CORS. |
| Giao tiếp nội bộ | Mỗi service kiểm tra X-Internal-Key; Gateway và Feign tự gắn khóa. Client không được tự giả X-User-Id để gọi trực tiếp service. |
| Phân quyền đơn | Kiểm tra người đặt khi đọc, thanh toán, hủy, đổi lịch; kiểm tra chủ sở hữu cụm sân khi check-in, hoàn tất, ghi vắng mặt, tạo voucher và đọc doanh thu. |
| Giữ chỗ | Khóa hàng DB cùng Redis TTL, mã reservation riêng, thời hạn 5 phút và kiểm tra reservation khi xác nhận/giải phóng. Request cũ không thể giải phóng giữ chỗ mới. |
| Thanh toán | Ghi nhận báo chuyển của người chơi, đối chiếu số tiền và mã giao dịch khi quản trị viên duyệt VietQR. Khoản đến muộn được ghi chờ hoàn. |
| Hoàn tiền | Ghi PENDING khi phát sinh khoản hoàn. Quản trị viên chuyển tiền và nhập mã giao dịch để ghi nhận SUCCESS. |
| Voucher | Kiểm tra ngày bắt đầu/kết thúc, khóa khi dùng lượt, trả lượt khi đơn chưa trả tiền hết hạn, giới hạn khuyến mãi sàn vào phần phí sàn và ngăn chủ sân tạo voucher toàn sàn. |
| Lịch sân | Chặn đặt giờ đã qua, sân chưa hoạt động, giờ ngược/chồng lấn, giá âm và DTO lồng không hợp lệ. Đổi lịch phải cùng cụm sân, môn và giá. |
| Ghép kèo | Khóa phòng khi duyệt để tránh vượt số người; chặn thao tác trên phòng đóng/trận đã bắt đầu; không cho hạ PAID xuống REPORTED_PAID. |
| Đánh giá | Kiểm tra trận đã hoàn tất, phòng thuộc đúng đơn, người đánh giá và đối tượng là thành viên đã duyệt; chủ đơn mới được đánh giá sân. |
| Uy tín | Khóa người dùng khi cập nhật; không áp dụng lặp cùng lý do/đơn để tránh trừ điểm nhiều lần khi dịch vụ gọi lại. |
| Sự kiện | Lưu booking outbox trong cùng giao dịch DB, gửi lại khi RabbitMQ lỗi, chờ broker confirm. Consumer đối chiếu trạng thái đơn mới nhất để tránh cập nhật lùi do sự kiện đến trễ. |
| API frontend | Bổ sung lịch đặt cá nhân/chi tiết đơn, lịch đặt chủ sân, sân của chủ sân, danh sách duyệt sân, phòng cá nhân và danh sách thành viên cho host. |

## Phạm vi kiểm chứng

Kết quả đợt rà soát ngày 02/12/2026: **42 kiểm thử backend đạt**, không có failure/error; các service đóng gói thành JAR thành công. Frontend có **14 kiểm thử logic đạt**, kiểm tra render 7 route và build production thành công.

- Unit test cho Gateway, Identity, chữ ký thanh toán và Matchmaking.
- Kiểm tra khởi động Gateway với WebFlux và các service servlet với H2.
- Kiểm thử giữ chỗ đồng thời bằng hai transaction riêng; Redis được mock trong kiểm tra này.
- Kiểm thử tích hợp Booking với H2 và client liên dịch vụ được mock: tạo đơn, xác nhận lại giao dịch, hủy, hết hạn và bảo mật API.
- Docker Engine chưa chạy trên máy lúc rà soát. Chưa xác minh trực tiếp PostgreSQL/PostGIS, Redis, RabbitMQ hoặc luồng xuyên 5 service với hạ tầng thật.

Khi cập nhật luồng VietQR ngày 26/12/2026, `mvn clean package` chạy thành công 75 kiểm thử backend. Cả 47 kiểm thử frontend và bản build Vite đều đạt. Kiểm thử xác minh số tiền, báo chuyển lặp, đối soát trễ và hoàn tiền dùng dữ liệu thử.

## Giới hạn còn lại trước khi triển khai thật

- VietQR yêu cầu quản trị viên đối chiếu sao kê trước khi duyệt tiền vào hoặc xác nhận đã hoàn. Trước khi triển khai, cần kiểm tra tài khoản nhận, tắt chế độ mô phỏng và đối soát các khoản đang chờ.
- Giao dịch HTTP giữa nhiều service không phải distributed transaction. Đã thêm kiểm tra reservation, bù giải phóng khi rollback và idempotency ở các điểm chính; lỗi mạng/tiến trình chết giữa hai lần ghi ở các service vẫn cần đối soát/saga cho môi trường sản xuất.
- Outbox cung cấp gửi lại, có thể gửi trùng; consumer phải tiếp tục giữ tính idempotent. Đã kiểm tra đồng bộ phòng qua RabbitMQ khi đổi lịch và hủy. Cần thử sự cố broker và thống nhất chính sách dọn outbox.
- Profile local dùng `ddl-auto=update`. Profile prod dùng `validate`; cần chuẩn bị migration/schema, backfill dữ liệu cũ có reservation/name/sport còn null và kiểm thử trên PostgreSQL trước khi chuyển profile.
- Khóa nội bộ/JWT mặc định chỉ dành cho máy phát triển. Profile prod yêu cầu biến môi trường riêng. Cần quản lý secrets, TLS, giới hạn tốc độ đăng nhập và cơ chế thu hồi JWT trước khi công khai hệ thống.

Xem README ở thư mục dự án để chạy và kiểm thử.
