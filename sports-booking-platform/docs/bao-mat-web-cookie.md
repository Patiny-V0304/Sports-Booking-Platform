# Kiểm tra bảo mật web và cookie của Sân Nhà

Ngày 27/12/2026 · Kiểm tra lại sau khi cập nhật quản lý phiên, chính sách HTTP và vé QR

## Kết quả kiểm tra lại

Dùng Chrome qua Playwright với bản dựng React, Gateway và Identity trên máy cục bộ, H2 tạm và phản hồi mẫu cho API ngoài tài khoản. Chạy hai lần qua Vite Preview, một lần HTTP mặc định và một lần HTTPS với cấu hình `prod` và chứng chỉ thử. Thời hạn JWT trong bài thử là 8 giây.

| Tình huống | Kết quả quan sát |
| --- | --- |
| Đăng ký và đăng nhập | HTTP 201 và 200. Phản hồi có `Cache-Control: no-store`. JSON không có refresh token. |
| Cookie làm mới | `HttpOnly`, `SameSite=Strict`, đường dẫn `/api/v1/auth`, không đặt Domain. Cấu hình `prod` có thêm `Secure`. Cookie nằm ngoài phạm vi `/api/v1/users/me`. |
| Tải lại sau khi JWT hết hạn | Trình duyệt dùng mã chọn phiên của tab và cookie. API làm mới trả 200, thay cookie và tải được hồ sơ. Không còn bản ghi `sannha-session` trong Web Storage. |
| Đăng xuất một phiên | HTTP 200, xóa cookie hiện tại và mã chọn phiên. |
| Đóng tab và đăng nhập ở tab mới | Một cookie còn lại sau khi đóng tab. Lần đăng nhập mới tạo cookie thứ hai. Đăng xuất tất cả xóa cả hai cookie của tài khoản trong trình duyệt này. |
| Hai tab cùng tài khoản | Sau khi tab thứ hai đăng xuất tất cả, tab đầu tải lại và nhận 401 từ API làm mới. |
| Bảo vệ HTML | Vite Preview trả về CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy và Permissions-Policy. Kiểm tra lại tại tên miền triển khai. |

## Phạm vi của các biện pháp

- JWT chỉ tồn tại trong bộ nhớ trang. `sannha-tab` chọn phiên khi tải lại và không tự cấp quyền. Thẻ trình duyệt dùng Web Locks khi có hỗ trợ để tránh làm mới đồng thời cùng phiên. Mã JavaScript chạy trong trang vẫn có khả năng gửi yêu cầu dưới danh nghĩa người dùng. Tham khảo [OWASP về quản lý phiên](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
- Cơ chế thu hồi tăng phiên bản tài khoản trên máy chủ. Trên thiết bị khác, cookie đã mất hiệu lực có thể tồn tại đến lần làm mới kế tiếp hoặc khi hết hạn. Ca kiểm thử dịch vụ xác nhận cookie của tài khoản khác được giữ nguyên.
- Gateway và Identity kiểm tra khóa khi khởi động với `prod`. Đối chiếu thiết lập triển khai trong [README](../README.md) và [cấu hình web](../frontend-web/README.md).
- QR mới truyền mã ở phần fragment và dùng nội dung JSON khi kiểm tra hoặc xác nhận vé. Vé cũ có tham số truy vấn vẫn cần che thông tin trong nhật ký truy cập.

## Các biện pháp đã đối chiếu trong mã nguồn

- [IdentityController](../identity-service/src/main/java/com/sportsplatform/identity/controller/IdentityController.java) cấp và xóa cookie cùng đường dẫn. Endpoint làm mới yêu cầu cả cookie và tiêu đề `X-Refresh-Session`. [SessionService](../identity-service/src/main/java/com/sportsplatform/identity/service/SessionService.java) lưu giá trị băm, thay mã sau mỗi lần làm mới và thu hồi phiên khi phát hiện mã cũ đã dùng.
- [Gateway](../api-gateway/src/main/java/com/sportsplatform/gateway/filter/JwtAuthenticationFilter.java) kiểm tra JWT, vai trò và tình trạng phiên. Identity có bộ lọc yêu cầu khóa nội bộ. Bộ đếm đăng nhập mặc định giới hạn 10 yêu cầu trên mỗi IP trong 60 giây, lưu riêng theo tiến trình Gateway.
- [Mã gọi API](../frontend-web/src/api/transport.js) dùng Bearer cho thao tác riêng tư. Spring Security của Identity tắt bộ lọc CSRF mặc định. Luồng làm mới dùng cookie Strict và tiêu đề tùy chỉnh, nên cần giới hạn CORS ở những nguồn tin cậy. Cần đánh giá lại CSRF nếu chuyển thêm API sang xác thực bằng cookie. Xem [hướng dẫn CSRF của OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- [Giao diện](../frontend-web/src/App.jsx) cảnh báo nếu không liên hệ được máy chủ khi đăng xuất. Khi có cảnh báo này, chỉ xác nhận ứng dụng đã xóa dữ liệu cục bộ. Chưa thể kết luận máy chủ đã thu hồi phiên.

## Kiểm thử tự động

| Phạm vi | Đạt | Lỗi hoặc bỏ qua |
| --- | ---: | ---: |
| Identity, gồm bốn kiểm thử cookie HTTP | 16 | 0 |
| API Gateway | 14 | 0 |
| Booking, Facility và Matchmaking | 70 | 0 |
| Giao diện web | 64 | 0 |
| Tổng cộng | 164 | 0 |

Các ca trên bao gồm cả kiểm thử chức năng. Kịch bản Chrome và 66 lượt kiểm tra kết xuất được tính riêng. [SessionCookieTest](../identity-service/src/test/java/com/sportsplatform/identity/SessionCookieTest.java) dùng MockMvc và H2 tạm để kiểm tra cấp, thay, xóa và từ chối cookie đã bị thu hồi.

Từ thư mục `sports-booking-platform`, chạy lại bằng các lệnh sau khi máy đã có các gói Maven cần thiết.

```powershell
mvn -o -T 2 -fae package
Set-Location frontend-web
npm test
node scripts/check-render.mjs
npm run build
```

**Giới hạn.** Chưa kiểm tra tên miền thật, chứng chỉ triển khai, reverse proxy công khai, thiết bị Android hay toàn bộ dịch vụ nghiệp vụ. Báo cáo ghi nhận kết quả trong môi trường thử. Không lưu mã phiên, mật khẩu, giá trị cookie hoặc JWT thực tế trong tài liệu.
