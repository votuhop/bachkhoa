# Bật nền Google Maps

> **Đính chính về khả dụng tại Việt Nam:** Google hiện liệt kê Việt Nam trong Google Maps Platform Prohibited Territories: https://cloud.google.com/maps-platform/terms/maps-prohibited-territories . Điều khoản Maps Platform cũng có hạn chế phân phối/tiếp thị ứng dụng trong các khu vực này. Không thực hiện các bước đăng ký thanh toán bên dưới cho trường hợp công ty tại Việt Nam khi chưa được Google xác nhận bằng văn bản về điều kiện cung cấp áp dụng. Không khai sai quốc gia hoặc dùng tài khoản mượn để vượt hạn chế. Các bước bên dưới chỉ mô tả kỹ thuật cho tài khoản và phạm vi triển khai đủ điều kiện; biểu phí không xác nhận quyền sử dụng dịch vụ. Phân biệt Maps Platform/API với ứng dụng Google Maps thông thường.

Phần tích hợp đã có trong mã nguồn, chưa kích hoạt vì chưa có khóa Google Maps Platform của công ty. Khi khóa được cấu hình, bản đồ tra cứu và bản đồ chọn vị trí đều tự dùng Google, mặc định Hybrid (ảnh vệ tinh kèm tên đường). Hồ sơ, tọa độ WGS84 và tài liệu không cần nhập lại. Không gọi trực tiếp endpoint ảnh nền Google không qua API chính thức.

## Tạo dự án và khóa

1. Mở https://console.cloud.google.com/ bằng tài khoản Google do công ty quản lý. Chọn **Select a project → New project**, đặt tên ví dụ `He thong tra cuu ho so`.
2. Vào **Billing**, liên kết tài khoản thanh toán của anh. Đây là dịch vụ có thể phát sinh phí theo sử dụng; không tự mở hoặc thanh toán thay chủ tài khoản.
3. Trong **APIs & Services → Library**, tìm và bật **Maps JavaScript API**. Chức năng bản đồ hiện tại không cần bật Places, Routes hoặc Geocoding.
4. Vào **APIs & Services → Credentials → Create credentials → API key**. Sửa khóa: **Application restrictions → Websites (HTTP referrers)**, thêm chính xác website chạy thử:

   `https://5cece37dacb481919d8a7e2f9536f31b--3000--preview.chatgpt.site/*`

   Khi có tên miền chính thức, thêm origin đó kèm `/*`; không cho phép tất cả website. Chỉ thêm `http://localhost:3000/*` nếu thực sự phát triển trên máy cá nhân.
5. **API restrictions → Restrict key → Maps JavaScript API** rồi lưu. Khóa trình duyệt sẽ xuất hiện trong yêu cầu mạng khi dùng; giới hạn website và API là bắt buộc cho khóa này. Không tái sử dụng khóa backend không giới hạn.
6. Trong phần Google Maps Platform **Map Management**, tạo **Map ID**, loại **JavaScript**. Dùng Map ID của dự án khi vận hành. `DEMO_MAP_ID` chỉ phục vụ kiểm thử tích hợp.

## Gắn vào hệ thống

Đặt cấu hình trên máy chủ (không đưa `.env` lên Git):

```dotenv
GOOGLE_MAPS_BROWSER_KEY=KHOA_DA_GIOI_HAN_WEBSITE_VA_API
GOOGLE_MAP_ID=MAP_ID_CUA_CONG_TY
```

Khởi động lại server. Nếu chạy bằng Compose, các biến này đã có trong `compose.yml`; chạy lại dịch vụ app để nhận biến mới.

Sau khi gắn khóa, kiểm tra trên chính URL website được giới hạn: tải được ảnh vệ tinh thật; mở tên đường, ghim hồ sơ và chọn vị trí; không có lỗi API key, billing, referrer hay CSP; không che logo/ghi nguồn Google. Kiểm thử trình duyệt tự động trong repo dùng SDK giả để kiểm tra luồng ứng dụng, không thay thế kiểm chứng Google thực tế bằng khóa đã bật thanh toán.

Nếu chưa có khóa, hệ thống tiếp tục dùng Esri và ghi rõ trạng thái chờ Google ở Không gian công ty. Nếu Google từ chối xác thực hoặc không kết nối được, ứng dụng thông báo lỗi và cho người dùng chọn nền hiện tại, không gắn nhãn nền đó là Google.

## Theo dõi sử dụng

Xem Billing, đặt ngân sách/cảnh báo theo nhu cầu và kiểm tra quota của API. Cảnh báo ngân sách không tự ngăn phát sinh phí. Xác minh biểu phí trong tài khoản của anh; tài liệu này không giả định có gói miễn phí cố định.

Tài liệu Google:

- https://developers.google.com/maps/documentation/javascript/get-api-key
- https://developers.google.com/maps/documentation/javascript/advanced-markers/start
- https://developers.google.com/maps/documentation/javascript/content-security-policy
