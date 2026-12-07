# Kiểm chứng bản đầu

- Build production thành công bằng `npm run build`.
- `npm test`: 9 kiểm thử đạt (gồm bài bao và các trường hợp API). Xác thực, PostGIS, tạo/sửa, chống trùng, lọc không gian, quyền chỉ xem, cô lập công ty, trạng thái, phiên bản tệp, tải xuống và từ chối tệp sai định dạng.
- Playwright trên Chromium hệ thống: 2 luồng đạt. Máy tính: đăng nhập mẫu, bản đồ nền, tìm hồ sơ, xem/sửa trạng thái, tạo/sửa hồ sơ, tải tài liệu, lịch sử, kho tài liệu và quy trình. Điện thoại 390×844: không tràn ngang, chuyển danh sách, điều hướng và kho tài liệu.
- Đã xem ảnh chụp thực tế, xác nhận đường phố TP.HCM hiển thị. Nguồn Esri thay cho nguồn trước trả ảnh yêu cầu khóa; phản hồi tải ảnh đơn thuần không đủ xác nhận nội dung bản đồ.
- Đã dừng app khi sao lưu, phục hồi PostgreSQL vào database thử riêng, xác nhận đủ 24 hồ sơ và PostGIS 3.5, xóa database thử và khởi động lại app. Kiểm tra gzip kho tài liệu đạt. Kho hiện chưa có tài liệu thật; cần kiểm tra phục hồi cặp dữ liệu/tệp khi nhập dữ liệu công ty.
- Dữ liệu do kiểm thử tạo đã được dọn; còn 24 hồ sơ minh họa, không có tài liệu giả.

Chưa kiểm chứng dữ liệu CAD/VN-2000 của công ty vì chưa nhận tệp nguồn. Chưa triển khai máy chủ vận hành lâu dài, nhập hàng loạt, trích ranh CAD, cổng khách hàng, thu phí hoặc tự động sao lưu ngoài máy. Docker Compose đã kiểm tra cấu hình; chưa kiểm thử build/run toàn bộ stack Compose riêng.

## Bổ sung Google Maps

Build thành công sau tích hợp Google Maps JavaScript API. Playwright kiểm thử bằng SDK giả: chế độ hybrid mặc định, đổi lớp, mở hồ sơ từ marker, lọc bounding box, chọn tọa độ WGS84 và lỗi xác thực có lựa chọn dùng nền hiện tại. Các luồng desktop/mobile hiện có tiếp tục được kiểm tra. SDK giả không xác minh tải ảnh Google thực tế, API key, billing hay tương thích CSP với toàn bộ dịch vụ Google. Chưa có khóa công ty, cấu hình live vẫn để trống Google; bước nghiệm thu nền thực tế chỉ thực hiện sau khi cấu hình khóa bị giới hạn và Map ID.

## Bộ mẫu tài liệu

Đã bổ sung 3 PDF và 3 DXF giả lập vào 3 hồ sơ demo sẵn có. Đã xem PDF được render; đọc lại Excel và kiểm tra 3 dòng mẫu, 6 liên kết tệp, 5 bộ ràng buộc nhập liệu; mở lại/audit DXF không lỗi. Qua trình duyệt, tìm hồ sơ được 2 tài liệu, mở tab và tải DXF; so SHA-256 với tệp nguồn khớp. Không dùng tọa độ giả lập như VN-2000 thật; không có ranh CAD được chuyển đổi lên bản đồ.

## Điều chỉnh theo mô hình AppSheet + kho thành quả

API chỉ nhận trạng thái completed (mặc định), không ghi phân công từ dữ liệu gửi lên; route chuyển tiến độ đã ngừng dùng. Mọi đường đọc hồ sơ, danh sách tài liệu, tải tệp và số liệu chỉ lấy hồ sơ hoàn thành. Giữ lại dữ liệu đang chờ cũ trong database, không xóa. Dữ liệu demo được đổi thành kết quả giả lập. Bộ kiểm thử mới: 11 kiểm thử API đạt, gồm tình huống dữ liệu cũ chưa hoàn thành được giữ nhưng không xuất hiện trên kho thành quả; 4 luồng Playwright đạt (Google adapter giả, lỗi Google, desktop, mobile). Chưa kết nối AppSheet, chưa đổi khóa Google hay nguồn nền bản đồ.

## Chuẩn bị tên miền riêng

Đã chuẩn bị compose.production.yml và Caddyfile cho tracuu.nhadatbachkhoa.com, tắt demo, cookie Secure, allowlist origin và một lớp reverse proxy. Caddy validate đạt; Docker Compose config đạt. Kiểm thử server cục bộ với cấu hình production: đăng nhập đúng origin được chấp nhận, cookie Secure/HTTP-only, origin lạ bị chặn, demo trả 404. Script sinh mật khẩu ngẫu nhiên, không ghi đè file cũ và không log bí mật đã kiểm tra. Gói triển khai không có .env, tài liệu hoặc backup. Chưa chạy toàn bộ stack production trên máy chủ công ty, chưa thay DNS, chưa có chứng chỉ thực cho tên miền và chưa công bố website ở tên miền phụ.

## Đồng bộ thương hiệu Bách Khoa

Đã đối chiếu CSS website chính (màu #F05829, font Inter, tiêu đề #1F2937, bo góc 8px). Dùng logo từ tài nguyên công khai của chính website công ty, lưu trong public để không phụ thuộc tải chéo. Dockerfile đã bổ sung public. Build đạt; 4 luồng Playwright hiện có đạt. Kiểm tra font thực tế Inter, biến màu đúng #F05829, logo tải đủ, không tràn ngang; đã xem ảnh desktop, trang đăng nhập và mobile. Chỉ chỉnh demo, không thay nội dung hoặc cấu hình nhadatbachkhoa.com.
