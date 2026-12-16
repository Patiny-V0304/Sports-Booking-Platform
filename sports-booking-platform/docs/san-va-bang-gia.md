# Sân, bản đồ và giá thử nghiệm

Dùng `./scripts/start-simulation.ps1` rồi `python scripts/check-simulation.py --seed-only` từ thư mục dự án. Lệnh thứ hai bổ sung các ca còn thiếu trong 30 ngày tính từ hôm nay theo giờ Việt Nam. Các ca đã tạo, giá đã ghi nhận và vé hiện có được giữ nguyên. Chạy lại để mở thêm ngày. Tài khoản và mật khẩu thử nằm trong [TAI_KHOAN_TEST.txt](../TAI_KHOAN_TEST.txt).

Tên và địa chỉ được đối chiếu từ các nguồn dưới đây. Ghim trên bản đồ có thể nằm ở khuôn viên chung. Tên quận cũ được giữ để tra cứu. Tài khoản chủ sân chỉ phục vụ thử nghiệm, không thể hiện quan hệ hợp tác. Số sân con, sơ đồ, lịch và giá là dữ liệu mô phỏng. Vé thử không có giá trị tại các địa điểm này.

| Chủ sân mẫu | Địa điểm và nguồn địa chỉ | Nguồn tọa độ | Sơ đồ |
| --- | --- | --- | --- |
| owner01@sannha.test | [Sân cầu lông Kỳ Hòa](https://shopvnb.com/danh-sach-san-cau-long-quan-10.html) · 238 Đường 3 Tháng 2, Quận 10, TP. Hồ Chí Minh | [10.77286, 106.67427](https://mapcarta.com/vi/W263444621) | [8 vị trí](../frontend-web/public/images/plans/ky-hoa.svg) |
| owner02@sannha.test | [Pickleball 426](https://pickleballplus.vn/san-tap/237) · 16/15 Bình Lợi, Bình Thạnh, TP. Hồ Chí Minh | [10.82675, 106.70767](https://mapcarta.com/vi/W1350606729) | [4 vị trí](../frontend-web/public/images/plans/pickleball-426.svg) |
| owner03@sannha.test | [Ông Địa Pickleball Club](https://courts.thepicklebase.com/vn/vietnam/thu-duc/ong-dia-pickleball) · 93 Nguyễn Hoàng, An Phú, TP. Thủ Đức, TP. Hồ Chí Minh | [10.795898, 106.745768](https://mapcarta.com/vi/N12497875023) | [6 vị trí](../frontend-web/public/images/plans/ong-dia.svg) |
| owner04@sannha.test | [CLB bóng bàn Hoa Lư](https://clbbongbanhoalu.com/) · 2 Đinh Tiên Hoàng, Quận 1, TP. Hồ Chí Minh | [10.78791, 106.70162](https://mapcarta.com/vi/W165567733) | [6 vị trí](../frontend-web/public/images/plans/hoa-lu.svg) |
| owner05@sannha.test | [Sân cầu lông Phú Thọ](https://tuanviet.vn/danh-sach-san-cau-long-quan-11) · 1 Lữ Gia, Quận 11, TP. Hồ Chí Minh | [10.769403, 106.657804](https://streetdb.vn/spots/nha-thi-dau-phu-tho) | [4 vị trí](../frontend-web/public/images/plans/phu-tho.svg) |
| owner06@sannha.test | [CLB bóng bàn Botanica Premier](https://bongbantphcm.vn/clb-hoi-vien) · 108 Hồng Hà, Tân Bình, TP. Hồ Chí Minh | [10.81156, 106.6695](https://mapcarta.com/vi/W621721318) | [8 vị trí](../frontend-web/public/images/plans/botanica.svg) |

## Giá mỗi ca 60 phút

Các cột giá ghi theo **nghìn đồng**. Trong mỗi ô, số đầu áp dụng từ thứ Hai đến thứ Sáu, số sau áp dụng thứ Bảy và Chủ nhật.

| Cụm sân | 07–17h | 17–19h | 19–22h |
| --- | ---: | ---: | ---: |
| Sân cầu lông Kỳ Hòa | 120 / 150 | 200 / 250 | 150 / 180 |
| Ông Địa Pickleball Club | 180 / 220 | 250 / 300 | 210 / 250 |
| CLB bóng bàn Hoa Lư | 80 / 90 | 110 / 130 | 90 / 110 |
| Sân cầu lông Phú Thọ | 100 / 110 | 120 / 120 | 110 / 115 |
| Pickleball 426 | 150 / 180 | 210 / 250 | 180 / 210 |
| CLB bóng bàn Botanica Premier | 60 / 70 | 85 / 100 | 70 / 80 |

[Danh mục dùng chung](../frontend-web/src/api/venues.json) cấp dữ liệu cho cả môi trường mô phỏng và bản demo. Sau khi sửa vị trí hoặc số sân, chạy `node scripts/render-venue-plans.mjs` trong thư mục `frontend-web` để cập nhật ảnh SVG. Tọa độ của các vị trí có nguồn Mapcarta dựa trên [dữ liệu OpenStreetMap](https://www.openstreetmap.org/copyright).

Chọn **Tìm sân → Xem bản đồ** để chuyển giữa các vị trí. Trong trang chi tiết, chọn **Google Maps → Chỉ đường**. Mở **Sơ đồ & đặt sân**, bấm vị trí rồi chọn ngày và giờ. Nút **Tải ảnh** lưu bản SVG có thể phóng to.
