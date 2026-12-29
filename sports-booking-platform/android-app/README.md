# Sân Nhà cho Android

Ứng dụng hybrid dùng một Activity Java và Android WebView. APK chứa giao diện React, ảnh, sơ đồ sân và dữ liệu mẫu. Máy không cần chạy Vite. Android quản lý nút Quay lại, chia sẻ sân, mở bản đồ và chuyển lịch đã đặt sang ứng dụng lịch.

## Cài và trình bày trên điện thoại

Dùng Android 8 trở lên với Android System WebView được cập nhật. Chép tệp `android-app/build/SanNha.apk` sang điện thoại, mở tệp và chọn cài đặt. Bản thử nghiệm được ký cục bộ. Không cần USB để chạy bản mẫu.

1. Mở **Sân Nhà**, chọn **Đăng nhập** rồi **Vào sân với tài khoản mẫu**. Dòng dưới logo ghi **Dữ liệu mẫu**.
2. Vào **Tìm sân**, chọn cụm sân, chọn ngày mai và một ca còn trống. Nhập số liên hệ thử nghiệm, ví dụ 0901234567. Chọn **Gửi yêu cầu 0đ**.
3. Trong **Lịch đặt**, chọn **Xử lý với vai trò chủ sân mẫu** ngay trên vé vừa tạo. Cuộn đến đơn, chọn **Gọi khách & giữ sân**, đánh dấu đã liên hệ theo tình huống mô phỏng rồi xác nhận. Không cần gọi điện thật.
4. Chọn **Về vé của người chơi mẫu**. Trong 5 phút, chọn **Đặt cọc 40.000đ** → **Tiếp tục với giao dịch mẫu** → **Mô phỏng thanh toán**. Xuất trình vé QR và thử **Thêm vào lịch máy**. Android mở màn hình soạn sự kiện để người dùng kiểm tra trước khi lưu.
5. Vào **Ghép đội** để xem các phòng. Nhấn biểu tượng hội thoại để hỏi trợ lý về sân. Trong chi tiết sân, **Chia sẻ sân** mở bảng chia sẻ Android với tên, địa chỉ, ngày và liên kết bản đồ.

Các vé mẫu nằm trên thiết bị và không có giá trị giao dịch. Chuyển vai trò mẫu chỉ xuất hiện khi chạy dữ liệu mẫu. Mã QR trên APK chứa mã check-in nếu chưa cấu hình URL web công khai. Chủ sân có thể nhập mã ở mục Check-in. Bản đồ và chia sẻ dùng ứng dụng ngoài, có thể cần Internet.

## Kết nối với microservice qua USB

Dùng chế độ này để trình bày tài khoản, phân quyền, voucher, đối soát và đồng bộ với máy tính. Dùng tài khoản thử nghiệm và máy tính tin cậy. Phiên USB dùng cổng cục bộ dành cho buổi trình bày.

1. Chạy hệ thống trên máy tính như trong [hướng dẫn dự án](../README.md). Kiểm tra Gateway tại cổng 8080 và các dịch vụ đã sẵn sàng.
2. Trên điện thoại thử nghiệm, bật gỡ lỗi USB, cắm cáp dữ liệu và xác nhận đúng máy tính của bạn. Chỉ kết nối một điện thoại. Trong PowerShell tại thư mục chứa tệp hướng dẫn này, chạy `.\connect-usb.ps1`.
3. Mở menu ☰ → **Chuyển chế độ kết nối** → **Kết nối**. Ứng dụng kiểm tra `/api/v1/payments/config`. Khi kết nối được, dòng dưới logo đổi sang **Máy chủ USB**. Đăng nhập bằng tài khoản thử nghiệm của backend. Dữ liệu mẫu và phiên máy chủ được lưu tách biệt.
4. Đăng xuất và trở về dữ liệu mẫu trước khi ngắt cáp. Ngắt chuyển tiếp và tắt gỡ lỗi USB khi hoàn tất. Mỗi lần khởi động mới, ứng dụng bắt đầu ở chế độ mẫu.

| Công việc | Lệnh |
| --- | --- |
| Cài APK bằng cáp nếu chưa cài | `.\connect-usb.ps1 -Install` |
| Chuyển tiếp cổng tới Gateway | `.\connect-usb.ps1` |
| Ngắt chuyển tiếp sau buổi trình bày | `.\connect-usb.ps1 -Disconnect` |

Lệnh chuyển tiếp dùng `adb -d reverse tcp:5173 tcp:8080`. Cổng 5173 ở phía điện thoại. Chỉ các yêu cầu `/api/v1/` đi tới máy chủ. Không cần mở cổng ra mạng LAN. Nếu chưa kết nối được, kiểm tra gỡ lỗi USB, cáp và dịch vụ Booking. Nếu backend đã đặt riêng cấu hình nguồn web, kiểm tra tương thích với `http://localhost:5173`. Đây là cấu hình trình diễn nội bộ. Khi phát hành cần cấu hình máy chủ HTTPS, quản lý khóa phát hành riêng và kiểm thử lại trên điện thoại.

## Đóng gói lại trên Windows

Cần JDK 25 với biến `JAVA_HOME`, Node.js tương thích với frontend, Android SDK Platform 35, Build Tools 35.0.0 và Platform Tools nếu dùng ADB. SDK được tìm qua `ANDROID_HOME`, thư mục `.local/android-sdk` của dự án hoặc thư mục Android SDK mặc định của Windows.

```powershell
Set-Location ..\frontend-web
npm ci
Set-Location ..\android-app
.\build.ps1
```

Tệp cài đặt nằm tại `build/SanNha.apk`. Giữ khóa thử nghiệm `build/demo.keystore` trên máy nếu cần cài bản cập nhật cùng chữ ký. Mã nguồn không chứa khóa. Không dùng khóa này để phát hành. Lệnh đóng gói dùng Vite ở chế độ Android, AAPT2, javac, D8, zipalign và apksigner.

## Phạm vi kiểm tra

Đã xác minh chữ ký v2 và v3 của APK. Giao diện trích từ APK được chạy trong Chrome với màn hình cảm ứng mô phỏng, kiểm tra các kích thước từ 320 đến 768 px, thao tác quay lại, đăng nhập, tạo yêu cầu, chuyển vai trò, nhận cọc mẫu và hiển thị QR. Kiểm tra chế độ máy chủ ở bước này dùng phản hồi API giả lập.

Khi có thiết bị, cần thử cài APK, xác nhận vùng hiển thị quanh camera và bàn phím, thử nút Quay lại, chia sẻ, mở lịch và kết nối dữ liệu qua cáp. Chưa có kết quả kiểm thử thiết bị thật.
