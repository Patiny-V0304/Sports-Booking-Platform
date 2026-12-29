# Sân Nhà — Frontend

React + Vite, giao diện tiếng Việt, responsive cho desktop, tablet và điện thoại. Mặc định kết nối API thật qua Gateway tại localhost:8080. Chế độ dữ liệu mẫu được bật riêng bằng `npm run dev:demo`.

## Khởi động

```powershell
npm install
npm run dev
```

Mở **http://127.0.0.1:5173** và đăng nhập tài khoản backend. Các service và hạ tầng Docker phải chạy theo README ở thư mục cha. Nếu chỉ muốn xem dữ liệu mẫu không gọi backend, dùng `npm run dev:demo` rồi chọn **Tiếp tục trải nghiệm**.

```powershell
npm test
node scripts/check-render.mjs
npm run build
npm run preview
```

`npm test` kiểm tra lọc sân, chính sách hủy, luồng dữ liệu mẫu và hợp đồng API thật bằng phản hồi giả lập: JWT, gửi yêu cầu, chủ sân xác nhận, tạo thanh toán, check-in, rút tiền, phiên hết hạn và trạng thái tiền. `check-render.mjs` kiểm tra các route và 3 vai trò đăng nhập bằng React server rendering; không thay thế kiểm thử tương tác hoặc kiểm tra hình ảnh trên trình duyệt.

## Các màn hình

**Hỏi Sân Nhà** có mặt trên mọi trang, kể cả khi chưa đăng nhập. Thử “Sân bóng bàn ở Tân Bình ngày mai” rồi “Từ 18h”. Nút xóa ở đầu cửa sổ giúp bắt đầu tìm mới. Lịch trò chuyện chỉ tồn tại trong bộ nhớ của trang, tối đa 20 lượt và được xóa khi tải lại hoặc đổi người dùng. Câu trả lời ghi rõ khi AI hỗ trợ hiểu câu hỏi. Xem [cấu hình Gateway và chế độ tra cứu cục bộ](../README.md#trợ-lý-sân-nhà).

| Trang | Chức năng |
| --- | --- |
| Tìm sân `/` | Bộ lọc môn, khu vực, ngày, giờ, tên sân, ngân sách, trong nhà, đánh giá; sắp xếp, bản đồ, lưu yêu thích. |
| Chi tiết `/san/:id` | Xem sân con, chọn ngày/giờ, điền tên/số điện thoại/ghi chú và gửi yêu cầu miễn phí; chờ chủ sân xác nhận. |
| Lịch đặt `/lich-dat` | Theo dõi xác nhận, cọc 40.000đ, QR check-in, trả phần còn lại qua VietQR; tự cập nhật trạng thái 10 giây và khi quay lại tab; xem hoàn cọc và đổi lịch. |
| Check-in `/check-in#token=...` | Chủ sân kiểm tra thông tin vé, tích xác nhận khách đến sân rồi xác nhận check-in; hỗ trợ nhập token cũ hoặc đường dẫn QR. |
| Đồng đội `/dong-doi` | Phòng mở, xin tham gia, phòng cá nhân, mở phòng từ đơn hợp lệ, host duyệt thành viên/xác nhận tiền. |
| Yêu thích `/yeu-thich` | Bộ sưu tập sân đã lưu trên thiết bị. |
| Tài khoản `/tai-khoan` | Hồ sơ, điểm uy tín, trình độ từng môn, đăng xuất; chuyển vai trò chủ sân trong demo. |
| Chủ sân `/chu-san` | Chọn cụm sân, xem lịch hôm nay, xác nhận vé, check-in, quản lý ca và giá, tạo ưu đãi, theo dõi doanh thu và rút tiền. |
| Admin `/admin` | Xem tổng quan 7 ngày, quản lý tài khoản, duyệt sân, đối soát VietQR, hoàn tiền, xử lý yêu cầu rút tiền, tạo mã toàn sàn và xem báo cáo. |
| Liên kết cũ `/quan-ly` | Chuyển đến đúng khu vực theo vai trò khi đã đăng nhập. |

## Sân và vị trí

Xem [12 cụm sân, tài khoản quản lý, nguồn tọa độ và biểu phí mô phỏng](../docs/san-va-bang-gia.md). Chọn khu vực **Dĩ An** để xem 6 cụm sân ở Bình Dương. Mở sơ đồ để chọn vị trí, phóng to hoặc tải ảnh SVG. Thẻ Google Maps cho phép xem vị trí và chỉ đường tới khuôn viên. Mức phí và vé thử không áp dụng tại sân thật.

## Kết nối backend thật

Không cần tạo `.env` để dùng cấu hình local mặc định. Nếu cần đổi địa chỉ API, sao chép `.env.example` thành `.env` với các giá trị:

```dotenv
VITE_DATA_MODE=live
VITE_API_BASE_URL=/api/v1
VITE_API_PROXY_TARGET=http://localhost:8080
```

Khởi động lại Vite sau khi đổi `.env`. Vite proxy `/api` đến Gateway để dùng cùng origin. Backend không chạy thì UI báo lỗi và cho thử lại; **không tự đổi sang dữ liệu mẫu**. Tài khoản/đơn demo không được gửi lên API thật.

Với bản build production, cấu hình reverse proxy cùng origin cho `/api`, hoặc đặt `VITE_API_BASE_URL` là URL HTTPS của Gateway và cấu hình `FRONTEND_ORIGIN` bên backend. Reverse proxy phải fallback các route frontend về `index.html`.

Backend dùng VietQR và admin đối soát thủ công. Cấu hình theo `../booking-service/bank.env.example` và `../docs/vietqr-manual.txt`. Giao diện tạo QR từ payload backend bằng thư viện có sẵn, không gửi số tài khoản đến API tạo ảnh ngoài.

Luồng trên giao diện:

1. Khách gửi yêu cầu miễn phí kèm thông tin liên hệ.
2. Chủ sân mở **Chủ sân → Danh sách đơn**, gọi khách rồi xác nhận; sân được giữ 5 phút chờ cọc.
3. Khách mở **Lịch đặt → Tiếp tục thanh toán**, quét VietQR cọc 40.000đ rồi bấm **Tôi đã chuyển khoản**; admin mở **Duyệt chuyển khoản VietQR** để đối soát và nhập mã giao dịch. Cửa sổ thanh toán kiểm tra kết quả từ backend mỗi 3 giây và khi quay lại trang.
4. Đến sân, khách xuất trình QR. Chủ sân quét bằng camera điện thoại để mở trang **Xác nhận check-in**, đăng nhập tài khoản quản lý đúng sân, kiểm tra vé rồi tích **Tôi đã kiểm tra vé và xác nhận khách đã đến đúng sân** và bấm xác nhận. Host nhận thông báo qua biểu tượng chuông, mở **Thanh toán phần còn lại** để trả qua VietQR; admin duyệt khoản thu tương tự.
5. Sau giờ chơi và khi nhận đủ tiền, chủ sân bấm **Hoàn tất lượt chơi** để quyết toán doanh thu 90/10.
6. Chủ sân nhập thông tin nhận tiền ở **Số dư và rút tiền**. Admin xem yêu cầu, chuyển khoản thật rồi nhập mã giao dịch để xác nhận; từ chối sẽ trả số dư.

Khách hủy trước ít nhất 2 tiếng hoặc chủ sân hủy: hoàn đủ cọc. Khách hủy muộn/vắng mặt: cọc chia 20.000đ cho chủ sân, 20.000đ cho admin. Số dư và hàng chờ rút tự cập nhật mỗi 10 giây.

### Quét QR check-in bằng điện thoại

QR trên vé chứa đường dẫn frontend `/check-in#token=...`. Mở đường dẫn chỉ kiểm tra vé, không tự check-in. Chủ sân cũng có thể mở **Chủ sân → Check-in khách** và dán token hoặc đường dẫn QR để kiểm tra. Hệ thống chỉ cho tài khoản quản lý đúng cụm sân hoặc admin xác nhận vé đã cọc, trong khoảng 30 phút trước giờ bắt đầu đến hết ca. Xác nhận lặp giữ nguyên thời gian check-in và không tạo thêm sự kiện.

Mặc định đường dẫn QR dùng địa chỉ đang mở frontend. Khi thử từ điện thoại, frontend phải có địa chỉ điện thoại truy cập được. Có thể đặt `VITE_PUBLIC_WEB_URL=https://ten-mien-cua-ban` trong `.env`, hoặc dùng địa chỉ LAN của máy chạy Vite với `npm run dev -- --host 0.0.0.0`. Đặt `VITE_PUBLIC_WEB_URL=http://<IP-LAN>:5173` nếu xuất trình vé từ trang localhost. Khởi động lại Vite sau khi đổi cấu hình; bản production cần build lại. Reverse proxy phải trả `index.html` khi mở trực tiếp `/check-in`.

Thông báo thanh toán nằm trong hệ thống ở biểu tượng chuông trên mọi trang sau đăng nhập và trong **Vé đặt sân**. Thông báo dành cho host/người đặt vé, cập nhật mỗi 10 giây và khi quay lại tab, còn sau tải lại trang và tự hết khi backend xác minh đã trả đủ. Không cần host ở sẵn trang lịch đặt; thông báo không gửi qua SMS, email hoặc push khi đóng website. Vé có số dư bằng 0 không hiện yêu cầu trả thêm.

Trong môi trường đồ án, đăng nhập admin để duyệt giao dịch mô phỏng với mã SIM...; không cần chuyển tiền thật. Người chơi không thể tự xác nhận đã thanh toán. Hộp thoại VietQR trong môi trường mô phỏng nhắc người chơi không chuyển tiền thật. Admin cũng có mục **Hoàn tiền cho khách** để ghi nhận khoản hoàn.

## Dữ liệu và bảo mật

- Frontend giữ JWT và mã phiên trong bộ nhớ trang. Trong sessionStorage, ứng dụng chỉ lưu mã chọn phiên của tab cho mục đích xác thực. Mã này cần đi cùng cookie khi tải lại trang. Refresh token được gửi qua cookie `HttpOnly`. Trình duyệt làm mới phiên khi nhận 401 và thử lại yêu cầu một lần. Mục Tài khoản có nút đăng xuất trên tất cả thiết bị.
- Dùng đường dẫn `/api/v1` qua proxy cùng trang để trình duyệt gửi được cookie. Chế độ `prod` cần HTTPS.
- Yêu thích và dữ liệu demo lưu trong `localStorage` trên thiết bị. Không có tài khoản thật hoặc mật khẩu nào được lưu trong bộ dữ liệu demo.
- Ảnh sân là ảnh minh họa từ Unsplash và đồ họa SVG tự dựng; không phải ảnh được chủ sân cung cấp. Nhãn ảnh tại trang chi tiết thể hiện điều này.
- Ảnh đã được lưu trong `public/images`. Google Fonts và Google Maps cần Internet. Nếu font không tải được, giao diện dùng sans-serif của hệ thống.
- Mỗi đơn tương ứng một slot theo hợp đồng backend. QR check-in chứa đường dẫn xác nhận và token backend. QR thanh toán chứa payload VietQR của đúng lệnh; mở trang thanh toán không đồng nghĩa đã nhận tiền.

Kiểm tra hình ảnh/tương tác trực tiếp trên Chrome và thiết bị thật vẫn cần thực hiện trước khi phát hành. Nếu không có kết nối công cụ trình duyệt, cần kiểm tra thủ công bổ sung; build, render và hợp đồng API được kiểm tra riêng.

### Cấu hình máy chủ web

Bản dựng web tạo tệp `dist/_headers`. Với dịch vụ hỗ trợ định dạng này, triển khai cả tệp cùng thư mục `dist`. Trên máy chủ khác, cấu hình các tiêu đề tương ứng cho phản hồi HTML tại reverse proxy. Kiểm tra phản hồi thực trên HTTPS, gồm CSP với `frame-ancestors 'none'`, HSTS, Referrer-Policy, Permissions-Policy, X-Frame-Options và X-Content-Type-Options. Vite Preview áp dụng cùng bộ tiêu đề. CSP trong thẻ meta chỉ hỗ trợ một phần khi máy chủ thiếu cấu hình.

QR mới đặt mã vé sau dấu #. Trang đọc mã rồi xóa phần này khỏi thanh địa chỉ. Hai API `POST /bookings/check-in-preview` và `POST /bookings/verify-qr` nhận JSON `{"qrToken":"..."}`. Khi cập nhật, triển khai đồng bộ backend, web và APK. Trang vẫn nhận đường dẫn QR cũ. Cấu hình nhật ký tránh lưu tham số của các đường dẫn cũ và nội dung yêu cầu.
