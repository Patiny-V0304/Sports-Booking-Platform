# Kiểm tra bảo mật web và cookie của Sân Nhà

Ngày 27/12/2026 · Mã nguồn ứng dụng `dda4506` · Phạm vi trình duyệt, API Gateway và Identity

**Kết luận.** Trên cấu hình `prod` thử nghiệm, trình duyệt nhận cookie làm mới phiên có đủ ba thuộc tính `Secure`, `HttpOnly` và `SameSite=Strict`. Khi đăng xuất tất cả, máy chủ từ chối phiên cũ ngay cả khi trình duyệt còn giữ cookie. Trước khi triển khai công khai, ưu tiên giảm dữ liệu xác thực mà JavaScript đọc được và kiểm tra chính sách bảo vệ trang HTML ngay tại máy chủ phục vụ web.

## Kết quả quan sát trên trình duyệt

Dùng bản dựng React của dự án, Chrome chạy qua Playwright, Gateway và Identity thật tại địa chỉ vòng lặp, dữ liệu H2 tạm. So sánh HTTP với cấu hình mặc định và HTTPS với cấu hình `prod` qua Vite Preview dùng chứng chỉ thử cục bộ. Các API ngoài tài khoản được thay bằng phản hồi mẫu. Để kiểm tra hết hạn nhanh, đặt thời gian sống JWT là 8 giây trong bài thử. Mặc định ứng dụng là 15 phút.

| Mục kiểm tra | Quan sát |
| --- | --- |
| Đăng ký, đăng nhập | HTTP 201 và 200. Phản hồi cấp phiên có `Cache-Control: no-store`. Không thấy refresh token trong JSON. |
| Phạm vi cookie | Tên theo phiên `sn_rt_<sid>`, đường dẫn `/api/v1/auth`, không đặt `Domain`. Không có cookie làm mới trong phạm vi `/api/v1/users/me`. |
| Thuộc tính bảo vệ | Cả hai cấu hình có `HttpOnly` và `SameSite=Strict`. Chỉ cấu hình `prod` bật `Secure` trong hai lần thử này. |
| Thời hạn | `Max-Age` lúc cấp là 604.799 giây, xấp xỉ 7 ngày. Mỗi lần làm mới thay giá trị và giữ nguyên mốc hết hạn, chênh lệch quan sát 0 giây. |
| Hết hạn JWT | Đọc hồ sơ trả 401, làm mới trả 200, đọc lại hồ sơ trả 200. |
| Đăng xuất một phiên | HTTP 200. Cookie hiện tại được xóa và ứng dụng bỏ dữ liệu trong `sessionStorage`. |
| Đóng tab, mở tab mới | Còn một cookie. Tab mới không có dữ liệu đăng nhập của tab cũ. Đăng nhập lại tạo cookie thứ hai. |
| Đăng xuất tất cả sau tình huống trên | Máy chủ trả 200, trình duyệt còn một cookie cũ. Phản hồi chỉ xóa cookie của phiên gửi lệnh. |
| Hai tab độc lập, cùng tài khoản, HTTPS | Đăng xuất tất cả ở tab thứ hai rồi tải lại tab thứ nhất. Cả `users/me` và `auth/refresh` đều trả 401. Tab thứ nhất hiện yêu cầu đăng nhập, cookie của phiên vừa bị từ chối được xóa. |

Lệnh đăng xuất tất cả tăng phiên bản đăng nhập của tài khoản. Gateway kiểm tra phiên với Identity khi gọi API riêng tư. Các phiên cũ mất hiệu lực dù một số cookie có thể tồn tại cho đến lúc trình duyệt sử dụng lại chúng hoặc đến ngày hết hạn. Đóng tab đơn thuần không gửi yêu cầu thu hồi phiên.

## Các việc cần ưu tiên

| Ưu tiên | Phát hiện và tác động | Khuyến nghị và tiêu chí kiểm tra lại |
| --- | --- | --- |
| 1 | `App.jsx` ghi cả access token vào `sessionStorage`. JavaScript chạy cùng nguồn có thể đọc giá trị này. `HttpOnly` chỉ bảo vệ cookie làm mới. Chưa có bằng chứng mã độc đã thực thi hoặc token đã bị lộ. | Giữ access token trong bộ nhớ và thiết kế khôi phục phiên khi tải lại, hoặc dùng backend trung gian quản lý phiên. Kiểm tra đăng nhập, tải lại, nhiều tab, hết hạn và đăng xuất mà không lưu JWT vào Web Storage. Xem [OWASP về quản lý phiên](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). |
| 1 | Phản hồi HTML cục bộ tại `/tai-khoan` thiếu CSP, X-Content-Type-Options, Referrer-Policy, HSTS, Permissions-Policy và X-Frame-Options. Chưa có kết quả từ máy chủ công khai. | Kiểm tra ở reverse proxy phục vụ HTML. Triển khai CSP ở chế độ báo cáo trước khi áp dụng, giới hạn nhúng trang bằng `frame-ancestors`, bật `nosniff`, hạn chế referrer và các quyền không dùng. Chỉ triển khai HSTS khi HTTPS đã ổn định. Kiểm tra lại Google Maps, phông chữ, QR và trang đăng nhập. Xem [OWASP về HTTP headers](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html). |
| 1 | Cấu hình phát triển cho phép nhiều cổng localhost, có giá trị dự phòng cho khóa và mặc định tắt `Secure`. Cấu hình `prod` đọc khóa từ môi trường và dùng `FRONTEND_ORIGIN`. | Chạy công khai bằng HTTPS với `prod`, đặt nguồn giao diện chính xác và khóa riêng qua môi trường. Giữ Gateway và Identity cùng site với web để cookie Strict hoạt động. Kiểm tra ngoài máy phát triển. Xem [MDN về Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie). |
| 2 | Cookie theo từng phiên có thể tích lũy nếu người dùng đóng tab rồi đăng nhập lại nhiều lần. Khi đăng xuất tất cả, cookie cũ đã bị vô hiệu hóa trên máy chủ vẫn có thể chiếm chỗ trong yêu cầu xác thực. | Dọn cookie cũ thuộc cùng tài khoản khi thu hồi tất cả. Giữ nguyên phiên của tài khoản khác trong cùng trình duyệt. Thử lại với nhiều tab và hai tài khoản khác nhau. |
| 2 | URL check-in có tham số `token` và các API xác nhận dùng `qrToken` trong chuỗi truy vấn. Mã vé có thể xuất hiện trong lịch sử hoặc nhật ký nếu hệ thống lưu URL đầy đủ. | Ẩn các trường này ở proxy và nhật ký, hạn chế referrer. Cân nhắc chuyển dữ liệu xác nhận sang thân yêu cầu và xóa tham số khỏi thanh địa chỉ khi đã tiếp nhận. Xem [OWASP về bảo vệ dữ liệu trên URL](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html). |

## Các biện pháp đã đối chiếu trong mã nguồn

- [IdentityController](../identity-service/src/main/java/com/sportsplatform/identity/controller/IdentityController.java) cấp và xóa cookie cùng đường dẫn. Endpoint làm mới yêu cầu cả cookie và tiêu đề `X-Refresh-Session`. [SessionService](../identity-service/src/main/java/com/sportsplatform/identity/service/SessionService.java) lưu giá trị băm, thay mã sau mỗi lần làm mới và thu hồi phiên khi phát hiện mã cũ đã dùng.
- [Gateway](../api-gateway/src/main/java/com/sportsplatform/gateway/filter/JwtAuthenticationFilter.java) kiểm tra JWT, vai trò và tình trạng phiên. Identity có bộ lọc yêu cầu khóa nội bộ. Bộ đếm đăng nhập mặc định giới hạn 10 yêu cầu trên mỗi IP trong 60 giây, lưu riêng theo tiến trình Gateway.
- [Mã gọi API](../frontend-web/src/api/transport.js) dùng Bearer cho thao tác riêng tư. Spring Security của Identity tắt bộ lọc CSRF mặc định. Luồng làm mới dùng cookie Strict và tiêu đề tùy chỉnh, nên cần giới hạn CORS ở những nguồn tin cậy. Cần đánh giá lại CSRF nếu chuyển thêm API sang xác thực bằng cookie. Xem [hướng dẫn CSRF của OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- [Giao diện](../frontend-web/src/App.jsx) cảnh báo nếu không liên hệ được máy chủ khi đăng xuất. Khi có cảnh báo này, chỉ xác nhận ứng dụng đã xóa dữ liệu cục bộ. Chưa thể kết luận máy chủ đã thu hồi phiên.

## Kiểm thử tự động

| Phạm vi | Đạt | Lỗi hoặc bỏ qua |
| --- | ---: | ---: |
| Identity, gồm hai kiểm thử HTTP cookie mới | 14 | 0 |
| API Gateway | 13 | 0 |
| Hai bộ kiểm thử frontend về transport và API đặt sân | 14 | 0 |
| Tổng số ca chạy trong đợt này | 41 | 0 |

Các ca trên có cả kiểm thử chức năng thông thường. Không cộng lần chạy lại hoặc kịch bản Chrome vào tổng 41. Hai ca mới tại [SessionCookieTest](../identity-service/src/test/java/com/sportsplatform/identity/SessionCookieTest.java) chạy với cấu hình `prod`, MockMvc và H2 tạm. Các ca này kiểm tra việc cấp, xoay vòng, xóa và từ chối cookie đã bị thu hồi.

Từ thư mục `sports-booking-platform`, chạy lại bằng các lệnh sau khi máy đã có các gói Maven cần thiết.

```powershell
mvn -o test -pl identity-service,api-gateway -am
Set-Location frontend-web
node --test src/api/transport.test.js src/api/booking-api.test.js
```

**Giới hạn.** Chưa kiểm tra tên miền thật, chứng chỉ triển khai, reverse proxy công khai, thiết bị Android hay toàn bộ dịch vụ nghiệp vụ. Báo cáo ghi nhận kết quả trong môi trường thử. Không lưu mã phiên, mật khẩu, giá trị cookie hoặc JWT thực tế trong tài liệu.
