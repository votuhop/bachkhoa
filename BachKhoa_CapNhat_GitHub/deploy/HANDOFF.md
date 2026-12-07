# Triển khai tracuu.nhadatbachkhoa.com

Đây là cấu hình triển khai đã chuẩn bị, chưa phải xác nhận website đang hoạt động ở tên miền này.

## Phạm vi đã chốt

- Website nhadatbachkhoa.com hiện tại tiếp tục chạy.
- tracuu.nhadatbachkhoa.com chạy bản đồ, kho thành quả CAD/PDF và tài khoản riêng.
- Chỉ lưu hồ sơ đã có kết quả. AppSheet tiếp tục quản lý giao việc và tiến độ.
- Cloud có 24 hồ sơ minh họa riêng và kho 155 PDF trích lục thật, trong đó 52 vị trí được xác minh bằng đối chiếu tọa độ. Production mặc định khởi tạo kho sạch; chuyển kho thật riêng theo KHO_TRICH_LUC.md, không đưa tài liệu minh họa hoặc mật khẩu đã chia sẻ trong chat lên máy chủ thật.
- Chưa có kết nối tự động AppSheet, cổng thanh toán hoặc phiên bản pháp lý nhà đất đầy đủ. Google Maps đang để trống khóa do chưa xác nhận điều kiện cung cấp; không bật bằng cách khai sai khu vực.

## Thông tin đơn vị làm web cần xác nhận

1. Nhà cung cấp hosting/VPS, loại gói và ai có quyền quản trị máy chủ.
2. Có môi trường chạy Node.js, Docker Compose và PostgreSQL/PostGIS hay chỉ là hosting PHP/WordPress. Tài khoản quản trị WordPress không tự cấp quyền chạy các dịch vụ này.
3. Ai quản lý DNS của nhadatbachkhoa.com và có thể tạo bản ghi cho riêng nhánh tracuu.
4. Nếu dùng VPS mới: IP public, dung lượng dự kiến CAD/PDF, chính sách sao lưu và nơi lưu bản sao độc lập. Cấu hình khởi điểm để đánh giá: 2 vCPU / 4 GB RAM, SSD theo dung lượng hồ sơ; đây chưa phải kết quả đo tải hoặc báo giá.
5. Nếu máy chủ đã dùng Nginx/Apache trên 80/443: tích hợp qua reverse proxy hiện có; không chạy Caddy giành các cổng đó. compose.production.yml dành cho máy chủ riêng có cổng 80/443 trống.

## DNS

Sau khi đã có IP máy chủ thật và kiểm tra staging, tạo:

| Type | Name | Value |
| --- | --- | --- |
| A | tracuu | IP_MAY_CHU_DA_XAC_NHAN |

Chỉ thêm AAAA nếu máy chủ IPv6 và firewall đã được cấu hình/kiểm chứng. Không thay đổi bản ghi gốc @, www, MX/email hay các bản ghi AppSheet đang dùng. Không trỏ DNS về URL preview OpenAI. Tạo bản ghi DNS không tự di chuyển ứng dụng hoặc bỏ đăng nhập OpenAI.

## Triển khai máy chủ riêng

Sao chép mã nguồn sang thư mục do đơn vị vận hành chọn trên máy chủ. Không sao chép .env, .postgres.env, node_modules, tài liệu demo, backups hoặc storage của Cloud theo mặc định.

Máy chủ cần Docker/Compose và Node.js để chạy script khởi tạo cấu hình. Xác minh chủ sở hữu có quyền truy cập các địa chỉ email sẽ dùng cho quản trị và thông báo chứng chỉ.

```sh
node scripts/prepare-production.mjs admin@nhadatbachkhoa.com EMAIL_NHAN_THONG_BAO_TLS
# Kiểm tra cấu hình không in biến bí mật ra màn hình:
docker compose --env-file .env.production -f compose.production.yml config --quiet
# Sau khi DNS và firewall 80/443 đã sẵn sàng:
docker compose --env-file .env.production -f compose.production.yml up -d --build
```

Điền email thật thay EMAIL_NHAN_THONG_BAO_TLS. Script tạo mật khẩu riêng ngẫu nhiên trong .env.production, quyền file 0600, từ chối ghi đè. Dùng email quản trị đã xác nhận; ví dụ trên không tự tạo hộp thư email.

Caddy tự xin/gia hạn HTTPS khi DNS và kết nối ngoài đáp ứng yêu cầu. App/database không mở cổng trực tiếp ra Internet. Ứng dụng dùng cookie Secure và allowlist origin đúng tên miền. TRUST_PROXY_HOPS=1 chỉ phù hợp một lớp Caddy như cấu hình này; nếu thêm CDN/proxy, đơn vị vận hành phải kiểm tra lại chuỗi proxy, không tùy ý tăng giá trị.

Biến ADMIN_PASSWORD chỉ khởi tạo tài khoản lần đầu, không đổi mật khẩu đã lưu khi khởi động lại. Chức năng tự đổi/quên mật khẩu chưa có giao diện; cần quy trình quản trị trước khi mở cho nhiều nhân viên. Không dùng tài khoản demo cho vận hành.

## Nghiệm thu trước khi mở cho nhân viên

- https://tracuu.nhadatbachkhoa.com hiển thị ứng dụng, HTTPS hợp lệ và không chuyển về OpenAI.
- Chỉ tài khoản hệ thống đăng nhập được; trang hồ sơ và đường tải tài liệu yêu cầu đăng nhập, đúng quyền công ty.
- Kiểm tra mẫu PDF/DXF được tải lên, xem/tải lại đúng nội dung; thử tài khoản chỉ xem.
- Kiểm tra bản đồ nền và quyền sử dụng nguồn nền trước khi mở thương mại.
- Sao lưu đồng thời PostgreSQL và volume documents; phục hồi thử vào môi trường độc lập. Có lịch sao lưu ngoài máy chủ và thời gian lưu rõ ràng. scripts/backup.sh của Cloud không tự nhắm vào stack production.
- Ghi lại đơn vị vận hành, nơi giữ cấu hình và quy trình cập nhật. Thống nhất thời gian bảo trì nếu nâng cấp.

Khi đã nghiệm thu, mới thêm liên kết Tra cứu hồ sơ trên menu website chính tới tên miền phụ. Tài khoản WordPress và tài khoản hệ thống tra cứu hiện độc lập; chưa có SSO.

## Cập nhật phần mềm

Quy trình kiểm tra GitHub, triển khai bản thử nghiệm, chọn bản chính thức và sao lưu trước nâng cấp ở [CAP_NHAT_QUA_GITHUB.md](CAP_NHAT_QUA_GITHUB.md). Tài liệu này cũng ghi rõ các thông tin Hợp cần cấu hình một lần. Workflow chỉ thay image ứng dụng, không xóa hay thay thế volume database/tài liệu.
