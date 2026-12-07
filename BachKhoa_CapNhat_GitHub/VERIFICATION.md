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

## Kho trích lục — 07/12/2026

- Đã kiểm kê đầy đủ nguồn người dùng chỉ định qua các trang danh mục: 155 PDF trong 20 thư mục con, 75.795.092 byte. Đã tải qua Google Drive connector và kiểm tra chữ ký PDF, dung lượng; lưu tên gốc, đường dẫn, nguồn Drive, SHA-256. Nguồn Drive không bị sửa hoặc đổi quyền.
- Lượt nhập đầu: 155 mới, 0 lỗi. Nhập lại: 0 mới, 155 không đổi, 0 lỗi; kiểm tra lại SHA-256 của bản lưu.
- Kho tài liệu có bảng riêng, không thêm tọa độ giả hoặc gắn vào hồ sơ minh họa. 155 mục chưa đối chiếu vị trí. Không kết luận tệp đã được duyệt pháp lý từ việc có trong thư mục.
- API: 13 kiểm tra qua, gồm tải đúng bytes, tìm không dấu, phân trang, cô lập công ty, chặn tài khoản vào mẫu, yêu cầu đăng nhập và sandbox PDF. Build Vite qua.
- Kho hiện nhập trên môi trường Cloud nội bộ; chưa triển khai tên miền công ty. Gói mã nguồn loại storage, manifest nhập, bí mật và dữ liệu thật. Chuyển production cần bàn giao database + documents qua kênh riêng được phép.

## Bản đồ trích lục — 07/12/2026

- Chủ nguồn xác nhận VN-2000, kinh tuyến trục 105°45′, múi 3°. Dùng EPSG:9210 từ dữ liệu CRS của PROJ/pyproj 3.7.2; X trong PDF là northing, Y là easting. Chọn phép VN-2000 to WGS 84 (2), độ chính xác công bố 1 m. Không gán trực tiếp X/Y thành longitude/latitude hoặc dùng nhầm UTM.
- Đã quét 155 PDF: 60 bảng qua sàng lọc khép kín, thứ tự đỉnh và kiểm tra cạnh. Lượt đọc ở độ phân giải thứ hai khớp toàn bộ X/Y của 52 tài liệu. 8 bảng đọc lần hai chưa khớp và 95 tài liệu còn lại được giữ chờ đối chiếu.
- 52 đa giác qua ST_IsValid, kiểm tra diện tích theo tọa độ gốc và vùng TP.HCM, SHA-256 PDF, số đỉnh; điểm hiển thị dùng ST_PointOnSurface. Chạy nhập lại không tạo thêm/ghi đè. API chỉ xuất 52 hàng verified; không xuất tọa độ candidate hoặc hàng chưa xác minh.
- 13 kiểm tra API qua, bổ sung kiểm tra ẩn candidate, lọc bản đồ theo năm, cô lập công ty và chặn người vào mẫu. 6 kiểm tra Python qua cho cạnh đọc ở dòng trước/dòng sau, ranh hở, số OCR sai và nguồn thiếu tọa độ. Build qua.
- Số liệu được kiểm tra theo PDF, chưa phải xác minh ranh thực địa hoặc xác nhận pháp lý. Không gán vị trí đại diện theo phường cho 103 tài liệu chờ.
- 6 luồng Playwright qua sau thay đổi bản đồ: hiển thị số đa giác/điểm khớp GeoJSON, chọn điểm mở chi tiết, nền ảnh vệ tinh tải được, tìm/lọc, tải đúng PDF, responsive, chặn người vào mẫu; kiểm tra lại cả bộ bản đồ Google giả lập và giao diện cũ. 52 ranh có WKB khác nhau, không có đa giác không hợp lệ. Tài khoản công ty mở kho trích lục làm trang đầu.

## Lưu trữ PostGIS và tải PDF từ giao diện — 07/12/2026

- Chủ hệ thống chọn giữ PostgreSQL/PostGIS. Database hiện tại có 155 PDF, 52 ranh đã đối chiếu và 24 hồ sơ minh họa; database được gắn Docker volume atlas-postgres. Tài liệu ở storage riêng, không đưa nội dung nhị phân vào bảng SQL.
- Đã phục hồi dump database-20261207T051130Z.dump vào database tạm độc lập: 155 PDF, 52 mapped và 0 ranh không hợp lệ. Database tạm được xóa sau kiểm tra; database đang phục vụ không bị thay thế. Archive documents tương ứng đã được kiểm tra SHA-256 trước đó. Chưa chứng nhận backup ngoài môi trường Cloud.
- Thêm POST /api/extracts và form tải PDF 50 MB. Vai trò editor/admin mới được thêm; viewer không được ghi; dữ liệu và tải xuống vẫn cô lập công ty. Tệp mới luôn unlocated, kể cả payload yêu cầu verified. Chỉ gán tọa độ qua luồng đối chiếu riêng.
- Metadata và activity được commit trong transaction; file riêng có UUID, kiểm tra magic PDF và SHA-256. Ghi chú tùy chọn. Kiểm tra trùng nội dung và khóa khi tải đồng thời; lỗi metadata/định dạng được dọn tệp tạm.
- 14 kiểm tra API qua, gồm lưu bằng kết nối SQL mới, tải đúng bytes, Unicode, quyền ghi, báo trùng, hai request cùng nội dung đồng thời, từ chối tệp giả và tọa độ chưa được kiểm tra. Luồng UI tải lên, reload và thông báo trùng qua trên màn hình điện thoại. Build qua.
- Toàn bộ 7 luồng Playwright qua sau cập nhật lưu trữ, gồm giao diện upload trên điện thoại, reload đọc lại SQL, phản hồi trùng, kho thật/bản đồ, cô lập tài khoản mẫu và các luồng cũ. Các fixture thử nghiệm đã dọn; nguồn vẫn có 155 PDF và 52 ranh.
# Quy trình cập nhật GitHub / máy chủ — 07/12/2026

- Thêm `.github/workflows/release.yml`: kiểm tra trên PostGIS riêng, build image GHCR theo commit, cập nhật staging khi bật biến triển khai. PR không được quyền xuất bản image/triển khai.
- Thêm `promote.yml`: thao tác thủ công trên main, kiểm tra digest khớp bản staging đã triển khai thành công, rồi mới cập nhật production bằng cùng image.
- Updater dùng khóa chống chạy đồng thời, kiểm tra SQL schema hash trước khi dừng app, sao lưu nhất quán database/documents, kiểm tra app mới và thử khởi động image cũ khi thất bại. Không xóa volume hoặc tự phục hồi database cũ.
- Chín bài kiểm tra updater đạt: thứ tự sao lưu, lỗi pull, schema đổi, lỗi dump/tar, app không khỏe, kiểm tra xác thực thất bại, từ chối image tag/cú pháp shell, giữ thông tin phiên bản cũ khi phục hồi. Đây là các kiểm tra với Docker giả lập để chủ động tạo lỗi.
- Kiểm tra Docker thật trên project/volumes QA riêng: build image, tạo hồ sơ SQL và PDF, dừng app, pg_dump + tar, thay image, kiểm tra byte PDF và hồ sơ không đổi, xác minh SHA256SUMS và `pg_restore --list`. Đạt; container/volumes QA đã được dọn, dữ liệu công ty không dùng cho bài này. Chỉ thao tác tra/pull GHCR được thay bằng image cục bộ trong bài tích hợp; SSH, registry của công ty và DNS chưa được xác minh.
- Phát hiện health check socket của PostgreSQL có thể đánh dấu sẵn sàng khi entrypoint còn dùng database tạm lúc khởi tạo. Đổi health check Compose và CI sang TCP `127.0.0.1`, thử lại khởi tạo/cập nhật thành công.
- Docker build trên Cloud cần CA proxy của phiên được mount bằng BuildKit secret trong Dockerfile tạm; không thêm CA/khóa của Cloud vào Dockerfile chính, image hoặc gói nguồn. Dockerfile chính giữ cấu hình chuẩn cho máy chủ và GitHub runner.
- Actionlint 1.7.7, YAML của workflow/composite action, Bash syntax và hai Compose release overlays kiểm tra đạt. Parser tọa độ có 6 bài đạt; import parser không còn đọc manifest riêng hoặc tạo thư mục dữ liệu lúc CI chỉ kiểm tra hàm phân tích.
- Cấu hình Actions và tài liệu đã chuẩn bị trong workspace. Chưa push gói mới lên GitHub, chưa chạy Actions từ xa, chưa cập nhật Cloudflare/production và chưa tạo URL dùng chung. Cần Hợp cài đặt hạ tầng, GitHub Environments/Secrets và bật biến triển khai theo `deploy/CAP_NHAT_QUA_GITHUB.md`.

