# Cùng phát triển Hệ thống tra cứu hồ sơ Bách Khoa

Kho mã nên thuộc tài khoản/tổ chức GitHub của công ty và đặt Private. Chủ kho tự mời tài khoản GitHub của các thành viên với quyền phù hợp. Không dùng chung tài khoản quản trị hoặc token.

## Phạm vi sản phẩm

Website lưu và tra cứu thành quả đã hoàn thành, bản đồ và tài liệu PDF/CAD. AppSheet tiếp tục giao việc và theo dõi tiến độ. Kết nối Google Sheets hiện mới có ánh xạ cấu trúc đọc; chưa tự đồng bộ. Dữ liệu mẫu là giả lập; Google Maps chưa được bật.

## Chạy demo bằng Docker

Cần Docker Engine và Docker Compose. Sao chép `.env.example` thành `.env`, thay hai mật khẩu bằng giá trị ngẫu nhiên riêng rồi chạy:

```sh
docker compose --env-file .env up -d --build
```

Ứng dụng mở tại http://localhost:3000 trên máy chạy Docker. Đăng nhập bằng ADMIN_EMAIL và ADMIN_PASSWORD đã đặt; không cần OpenAI. PostgreSQL và tài liệu dùng volume riêng. ADMIN_PASSWORD chỉ khởi tạo lần đầu, không đặt lại mật khẩu đã tồn tại. Không chạy `down -v` khi còn cần dữ liệu.

Tạo tài khoản riêng cho các thành viên bằng scripts/create-user.js; cách nhập mật khẩu kín và phân quyền có trong deploy/DEMO_DUNG_CHUNG.md. Với máy chủ dùng chung, dùng cấu hình staging HTTPS trong tài liệu đó, không mở trực tiếp bản local ra Internet.

## Quy trình làm việc

Hợp (`votuhop`) phụ trách mã nguồn và triển khai. Quốc/Hằng bổ sung và kiểm tra thành quả bằng tài khoản editor trên web dùng chung, không cần sửa GitHub. Xem [quy trình cập nhật qua GitHub](deploy/CAP_NHAT_QUA_GITHUB.md): mã trên `main` được kiểm tra/build; staging chỉ tự cập nhật khi đã cấu hình máy chủ và bật biến triển khai; production triển khai thủ công bằng digest đã chạy thành công ở staging.

1. Mỗi thay đổi có mô tả mục tiêu, tạo nhánh riêng từ nhánh chính.
2. Phân công theo phần: src/ giao diện; server/ API; db/ dữ liệu; deploy/ vận hành. Thống nhất API trước khi sửa hai phía.
3. Mở pull request để một người khác xem lại. Không sửa trực tiếp nhánh chính khi đang phối hợp.
4. Chạy npm run build cho thay đổi giao diện; npm test cần file .env, máy chủ ở cổng 3000 và database thử nghiệm sẵn sàng. Các bài kiểm tra có ghi dữ liệu tạm và dọn sau khi chạy, chỉ chạy trên môi trường thử nghiệm riêng. Cấu hình Playwright trong playwright.config.js.
5. Ghi rõ đã kiểm tra gì và điểm còn thiếu trước khi ghép. Chủ kho có thể bật bảo vệ nhánh chính khi gói GitHub cho phép.

## Dữ liệu và cấu hình

Không commit .env thật, mật khẩu, khóa API, tệp CAD/PDF khách hàng, bản sao database, storage hoặc backups. Giữ nguồn Google Sheets chỉ đọc; không thay đổi nguồn AppSheet hoặc đồng bộ dữ liệu thật nếu chưa thống nhất phạm vi. Bản nguồn đưa lên GitHub không chứa dữ liệu vận hành.

GitHub quản lý mã nguồn; GitHub Pages không chạy trực tiếp Express/PostgreSQL/PostGIS của dự án. Link demo dùng chung cần triển khai qua máy chủ và HTTPS. Không đổi DNS/email/website chính khi chỉ phát triển mã nguồn.

## Chuyển mã vào kho mới

Bạn kỹ thuật tạo kho Private trống và clone về máy, sau đó chép các file nguồn từ gói sạch vào thư mục đã clone (gồm các file bắt đầu bằng dấu chấm). Kiểm tra git status và danh sách git diff --cached --name-only trước khi commit. Commit/push bằng tài khoản có quyền trên kho; không dùng force push. Nếu kho đã có mã, đưa thay đổi lên nhánh riêng để xem lại trước khi ghép.
