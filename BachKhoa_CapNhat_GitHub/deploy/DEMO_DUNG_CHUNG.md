# Demo dùng chung cho nhóm Bách Khoa

Trạng thái: gói triển khai đã chuẩn bị; chưa có máy chủ, chưa cấp địa chỉ truy cập mới. Không dùng link Cloud preview để chia sẻ cho nhóm.

## Yêu cầu gửi đơn vị làm web

Đề nghị cấp môi trường thử nghiệm riêng cho Hệ thống tra cứu hồ sơ Bách Khoa:

- Máy chủ Linux chạy Docker Engine và Docker Compose, đủ khả năng chạy Node.js 22 và PostgreSQL 16/PostGIS 3.5. Có thể bắt đầu đánh giá từ 2 vCPU, RAM 4 GB; dung lượng SSD tùy dữ liệu thử nghiệm. Đây chưa phải kết quả đo tải hoặc báo giá.
- Một địa chỉ HTTPS, có thể dùng tên miền thử nghiệm của đơn vị cung cấp. Nếu công ty đồng ý dùng `demo-tracuu.nhadatbachkhoa.com`, đơn vị quản lý DNS tạo riêng bản ghi cho tên đó sau khi có IP và kiểm tra dịch vụ. Tên này mới là đề xuất, chưa được tạo.
- Máy chủ riêng có cổng 80/443 trống để dùng Caddy trong gói. Nếu máy chủ đã chạy Nginx/Apache, tích hợp qua proxy hiện có và giữ app/database không mở công khai; không chạy thêm Caddy tranh cổng.
- Cấp quyền triển khai qua tài khoản SSH riêng hoặc đơn vị làm web tự chạy gói. Không gửi mật khẩu máy chủ trong nhóm Zalo/chat; dùng kênh bàn giao bảo mật.
- Cung cấp địa chỉ thật, thông tin đơn vị vận hành, thời hạn môi trường và báo phí trước khi phát sinh chi phí.

Không thay đổi website WordPress, email hoặc AppSheet đang hoạt động. Máy chủ mới khởi tạo có dữ liệu minh họa; không tự nhận dữ liệu thật từ Cloud và chưa tự đồng bộ Google Sheets. Kho Cloud đã có trích lục thật và vị trí đã xác minh, cần chuyển riêng theo KHO_TRICH_LUC.md. Google Maps chưa bật khi chưa có điều kiện cung cấp và khóa hợp lệ.

## Triển khai

Sao chép mã nguồn trong gói sạch sang máy chủ, không lấy `.env`, storage, backups hoặc dữ liệu từ Cloud. Stack dùng tên dự án `bachkhoa-tracuu-staging`, tách volume khỏi production. Chỉ dùng hostname do công ty và đơn vị vận hành đã xác nhận.

```sh
node scripts/prepare-staging.mjs TEN_MIEN_THU_NGHIEM EMAIL_QUAN_TRI EMAIL_LIEN_HE_TLS
docker compose --env-file .env.staging -f compose.staging.yml config --quiet
docker compose --env-file .env.staging -f compose.staging.yml up -d --build
```

Thay các giá trị viết hoa bằng thông tin thật. Script tạo file `.env.staging` quyền 0600 và mật khẩu ngẫu nhiên, không ghi đè. Người vận hành giữ file này bằng kênh bảo mật. ADMIN_PASSWORD chỉ khởi tạo lần đầu; sửa biến không đổi mật khẩu đã tồn tại trong database.

Cấu hình tạo 24 hồ sơ minh họa và quy trình mẫu khi kho trống. Các tệp PDF/DXF của Cloud không tự chuyển sang môi trường mới; có thể tải bộ mẫu lên sau khi đăng nhập. `SEED_DEMO=true` giữ dữ liệu minh họa, `DEMO_LOGIN_ENABLED=false` tắt đường vào mẫu không cần mật khẩu cả trên giao diện và API. Dữ liệu gốc của công ty chưa được đưa lên đây.

## Tài khoản từng người

Dùng email do từng thành viên cung cấp, không cần tài khoản OpenAI. Chỉ anh/chị phụ trách được dùng quyền admin. Người kiểm tra nhập và sửa mẫu dùng editor; người tra cứu dùng viewer. Không gửi tài khoản admin vào nhóm.

Người vận hành tạo một tài khoản mỗi lần; mật khẩu nhập kín, không gõ trong dòng lệnh hoặc ghi vào lịch sử shell. Ví dụ bên dưới yêu cầu Bash; thay email và tên trước khi chạy. Mật khẩu tối thiểu 12 ký tự, cấp riêng cho từng người qua kênh bảo mật.

```bash
read -rs -p 'Mật khẩu riêng: ' NEW_USER_PASSWORD
export NEW_USER_PASSWORD
printf '\n'
docker compose --env-file .env.staging -f compose.staging.yml exec -T -e NEW_USER_PASSWORD app node scripts/create-user.js EMAIL_THANH_VIEN 'TEN_THANH_VIEN' viewer
unset NEW_USER_PASSWORD
```

Đổi `viewer` thành `editor` nếu được phép thử lưu/sửa thành quả. Script không tự gửi email, không tạo hộp thư và không ghi đè tài khoản đã có. Chưa có giao diện tự đổi/quên mật khẩu; đơn vị vận hành xử lý qua quản trị trước khi dùng dữ liệu thật.

## Nghiệm thu địa chỉ dùng chung

- Mở URL bằng cửa sổ ẩn danh trên một máy khác: thấy trang đăng nhập của hệ thống, không chuyển tới OpenAI.
- Chưa đăng nhập không xem được API hồ sơ hoặc tải tài liệu; POST `/api/demo` trả 404.
- Thử hai tài khoản riêng: viewer tra cứu được nhưng không lưu/sửa/upload; editor lưu thành quả mẫu và xem lại được từ máy khác.
- Kiểm tra HTTPS/cookie Secure, tải PDF/DXF mẫu, lịch sử người thao tác và sao lưu cả database lẫn documents. Không dùng `docker compose down -v` khi còn cần dữ liệu.
- Ghi rõ đây là demo; không tải dữ liệu khách hàng thật trước khi thống nhất quyền truy cập và vận hành.

Sau khi đơn vị làm web triển khai và bàn giao địa chỉ thật, kiểm tra các mục trên rồi mới gửi link cho nhóm Zalo. Chưa có bằng chứng nghiệm thu máy chủ/HTTPS công khai trong gói này.

## Cập nhật sau lần triển khai đầu

Xem [CAP_NHAT_QUA_GITHUB.md](CAP_NHAT_QUA_GITHUB.md) để Hợp thiết lập cập nhật staging từ GitHub, triển khai production bằng phiên bản đã kiểm tra và sao lưu cặp database/tài liệu trước mỗi lần thay app. Không dùng database staging thay thế database production khi cập nhật phần mềm.
