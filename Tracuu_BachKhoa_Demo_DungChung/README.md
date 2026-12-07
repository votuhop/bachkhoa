> **Phạm vi hiện tại:** AppSheet quản lý công việc. Web chỉ lưu và tra cứu hồ sơ đã có kết quả, tài liệu thành quả, vị trí và phiên bản. Đã bỏ phân công và quy trình trạng thái đang chờ/đã đăng ký. Chưa có kết nối tự động AppSheet. Những mô tả kiểm thử và bộ mẫu trước đây là lịch sử của bản đầu; không dùng để mô tả quy trình mới.

# Hệ thống tra cứu hồ sơ — hệ thống bản đồ hồ sơ

## Lưu dữ liệu bằng Microsoft SQL Server trên Windows

Ứng dụng hỗ trợ SQL Server và PostgreSQL. Để dùng SQL Server LocalDB, chạy Node.js bằng tài khoản Windows sở hữu instance. Cài thư viện với `npm ci`, tạo một database trống trong LocalDB rồi thêm các dòng sau vào tệp môi trường của ứng dụng. Giữ các thiết lập tài khoản quản trị, chế độ demo và thư mục tài liệu của môi trường đó.

```dotenv
DB_ENGINE=sqlserver
SQLSERVER_INSTANCE=BachKhoa
SQLSERVER_DATABASE=BachKhoa_NoiBo
```

Ứng dụng tự tạo bảng khi khởi động. Với SQL Server qua ODBC, có thể đặt `SQLSERVER_CONNECTION_STRING` thay cho hai biến instance và database. Với PostgreSQL, dùng `DB_ENGINE=postgres` và `DATABASE_URL`.

Khi chuyển từ PostgreSQL, dùng `node --env-file=<cấu-hình> scripts/migrate-sqlserver.js --rehearse` để thử sao chép và đối chiếu từng trường. Tệp cấu hình cần có `DATABASE_URL` của nguồn và thông tin SQL Server đích. Dừng ứng dụng nguồn trước khi chạy lại với `--copy`. Đích phải trống. Giữ nguyên thư mục `STORAGE_DIR` chứa PDF/CAD hoặc sao chép thư mục này khi chuyển máy. Sao lưu database SQL Server và thư mục tài liệu cùng thời điểm.

Bản đầu chạy được với React, Leaflet, Express, PostgreSQL 16/PostGIS 3.5. Tài liệu nằm ngoài webroot; cơ sở dữ liệu chỉ lưu thông tin, khóa lưu trữ và phiên bản.

### Khôi phục bản sao SQL Server trên máy Linux

Trên máy Linux x86-64 có Docker Compose, đặt hai bản sao lưu `BachKhoa_Demo.bak` và `BachKhoa_NoiBo.bak` vào `deploy/cloud/sqlserver/`. Đặt các tệp PDF/CAD tương ứng vào `deploy/cloud/documents/chia-se/` và `deploy/cloud/documents/noi-bo/`. Chạy `bash deploy/cloud/start-cloud.sh` từ thư mục ứng dụng. Lần đầu, script tạo mật khẩu dịch vụ trong `deploy/cloud/.cloud.env` và khôi phục các database chưa tồn tại. Bản web dùng `BachKhoa_Demo` và lắng nghe tại `127.0.0.1:3000` trên máy chủ. Dùng HTTPS qua reverse proxy để người khác đăng nhập.

## Chạy tại Cloud hiện tại

```sh
cd /workspace/atlas
npm ci --cache /workspace/.npm-cache
npm run build
npm start
```

PostGIS đang chạy trong container `atlas-db`, chỉ mở cổng PostgreSQL trên loopback. Dữ liệu nằm trong Docker volume `atlas-postgres`. Cấu hình thật và mật khẩu quản trị được tạo ngẫu nhiên trong `.env` (không đưa lên Git). Có thể thử bằng nút **Vào không gian mẫu** khi `SEED_DEMO=true`. Nút này cấp quyền biên tập cho không gian thử nghiệm; không nhập thông tin nhạy cảm vào chế độ mẫu.

## Đã có

- Đăng nhập bằng mật khẩu băm bcrypt, phiên cookie HTTP-only 12 giờ, giới hạn thử đăng nhập, kiểm tra Origin cho yêu cầu ghi.
- Ba vai trò `admin`, `editor`, `viewer`; API kiểm tra công ty và quyền truy cập.
- Tìm theo mã, tiêu đề, địa chỉ, khu vực, số tờ/thửa; lọc trạng thái, khu vực, phạm vi bản đồ bằng PostGIS.
- Tạo và chỉnh sửa hồ sơ; gắn điểm WGS84 trên bản đồ; theo dõi đã đăng ký / đang chờ / hoàn thành.
- Kho PDF, DWG, DXF: tối đa 50 MB/tệp, kiểm tra phần đầu nội dung, lưu bản mới khi trùng tên, xem PDF, tải tệp có xác thực và nhật ký.
- Danh sách tài liệu, lịch sử, quy trình nội bộ minh họa, giao diện điện thoại.
- Mỗi truy vấn hồ sơ/tài liệu phân tách theo công ty. Chưa có giao diện quản lý nhiều công ty.

## Triển khai riêng bằng Docker Compose

Sao chép `.env.example` thành `.env`, đặt `POSTGRES_PASSWORD`, `ADMIN_PASSWORD`, `ADMIN_EMAIL` riêng. Dùng mật khẩu PostgreSQL dạng hex hoặc URL-safe để đưa vào URL kết nối. Đặt `SEED_DEMO=false` trước lần chạy đầu tiên với dữ liệu thật. Tạo cơ sở dữ liệu mới cho vận hành, không dùng lẫn với kho demo.

```sh
docker compose up -d --build
```

Ứng dụng mở ở loopback 3000, đặt sau reverse proxy HTTPS, cấu hình `APP_ORIGINS=https://ten-mien-cua-ban` (đúng origin, không có đường dẫn; nhiều origin cách nhau bằng dấu phẩy) và bật `COOKIE_SECURE=true`. Giữ database không có cổng public. Chỉ công bố cho nhân viên sau khi cấu hình tên miền, TLS, tài khoản và sao lưu. Thay đổi `ADMIN_PASSWORD` sau khi khởi tạo KHÔNG tự đổi mật khẩu trong cơ sở dữ liệu.

Thêm tài khoản trên Cloud (truyền mật khẩu qua biến môi trường, tránh ghi giá trị vào lịch sử shell):

```sh
read -rs NEW_USER_PASSWORD
export NEW_USER_PASSWORD
node --env-file=.env scripts/create-user.js staff@example.vn 'Tên nhân viên' viewer
unset NEW_USER_PASSWORD
```

## Sao lưu và phục hồi

Dừng ứng dụng trong lúc tạo cặp sao lưu nhất quán. Giữ PostgreSQL đang chạy. Với Cloud preview:

```sh
bash scripts/backup.sh
```

Sao lưu cả `database-TIMESTAMP.dump` lẫn `documents-TIMESTAMP.tar.gz`. Sao chép bản mã hóa sang nơi lưu độc lập, đặt lịch theo chính sách công ty và kiểm tra phục hồi định kỳ. Script hiện tạo bản sao cục bộ, chưa tự lên lịch hay chuyển ra ngoài.

Phục hồi vào một database sạch trong môi trường thử trước, giữ app dừng: dùng `pg_restore --no-owner --no-acl -U atlas -d atlas` với bản dump, giải nén kho tệp vào thư mục storage tương ứng, kiểm tra quyền sở hữu và đối chiếu tải được tài liệu rồi khởi động app. Với Compose, sao lưu/phục hồi volume `documents` riêng; script Cloud không nhắm vào volume Compose.

## Giới hạn hiện tại và bước đưa 2.000 hồ sơ vào

- 24 hồ sơ và 3 quy trình là dữ liệu minh họa. Ba hồ sơ đã được gắn PDF/DXF mẫu, mỗi tệp ghi rõ dữ liệu giả lập và không phải hồ sơ đo đạc thực tế. Mọi điểm mẫu không phải địa chính chính thức. Không gian mẫu không phải cổng bán dữ liệu.
- Hiện chỉ gắn điểm WGS84 (EPSG:4326). Không tự chuyển VN-2000, không đọc ranh CAD, không coi số tờ/thửa là khóa định danh cố định qua thời gian. Lưu CAD gốc, thông tin địa chỉ tại thời điểm lập và mã hồ sơ riêng.
- Chưa có nhập hàng loạt, quản lý ranh/tách hợp thửa, giao diện biên tập quy trình hay chức năng thanh toán. API trả tối đa 5.000 hồ sơ trong công ty, cần phân trang/tiles khi mở rộng lớn hơn.
- Bản đồ đường phố và ảnh vệ tinh Esri cần Internet, hiển thị nguồn; kiểm tra điều khoản/công suất hoặc mua dịch vụ tiles có cấp phép phù hợp khi vận hành thương mại. Nền không phải bản đồ địa chính.
- Trước khi nhập thật: lấy 100 hồ sơ đại diện; lập danh mục mã, tờ/thửa, địa chỉ lịch sử, hệ tọa độ VN-2000 đầy đủ, lớp ranh, quyền cung cấp; xác minh chuyển đổi và chống trùng; sau đó xây bộ nhập hàng loạt có báo lỗi từng hồ sơ.
- Muốn bán quyền tra cứu: duyệt nguồn và quyền phân phối, tách nội dung nội bộ/công bố, kiểm tra thông tin cá nhân, thêm tài khoản khách, gói truy cập và thanh toán. `review` hiện chỉ là đề nghị duyệt, không mở dữ liệu bên ngoài.
- Trước production cần chính sách lưu trữ, sao lưu ngoài máy, rà soát bảo mật, giám sát, quét tệp tải lên nếu nhận từ khách ngoài và cơ chế phục hồi được kiểm chứng.

## Kiểm thử

`npm test` kiểm tra API qua server đang chạy trên cổng 3000: xác thực, lọc không gian, tạo hồ sơ, trạng thái, tệp/phiên bản, phân quyền và cô lập công ty. Dùng database thử/demo; bài kiểm thử tự dọn dữ liệu nó tạo. `node --env-file=.env node_modules/@playwright/test/cli.js test` kiểm tra giao diện với Chromium hệ thống.

## Nền Google Maps

Đã bổ sung Maps JavaScript API chính thức, chế độ vệ tinh kèm tên đường, đường phố, điểm hồ sơ, chọn vị trí WGS84 và xử lý lỗi có lựa chọn quay lại nền hiện tại. Cần khóa browser đã giới hạn referrer/API và Map ID để bật. Xem [Hướng dẫn Google Maps](GOOGLE_MAPS_SETUP.md). Chưa có khóa thật nên chưa xác minh ảnh nền Google hoặc thanh toán thực tế.

**Đính chính khả dụng Google Maps:** Việt Nam hiện được Google liệt kê trong Prohibited Territories của Maps Platform. Chưa bật Google và không tiếp tục đăng ký thanh toán khi chưa xác nhận điều kiện cung cấp. Xem phần đính chính đầu GOOGLE_MAPS_SETUP.md. Hệ thống hiện tiếp tục dùng nền Esri; cần chọn dịch vụ/giấy phép chính thức phù hợp trước vận hành thương mại.

## Bộ hồ sơ mẫu

Trong `deliverables/Bo_mau_ho_so.zip`: Excel 5 trang (hướng dẫn, nhập danh mục, 3 dòng mẫu, kiểm tra CAD, danh sách 6 tệp), CSV và 3 thư mục hồ sơ có PDF/DXF minh họa. Các mã HS-2026-0001, HS-2026-0002, HS-2026-0005 đã có tài liệu trên web. DXF dùng tọa độ cục bộ mét; điểm WGS84 gắn riêng, chưa chuyển VN-2000 hoặc thể hiện ranh CAD trên bản đồ. Excel là mẫu chuẩn bị dữ liệu, chưa có chức năng tự nhập hàng loạt.

## Nhận diện Bách Khoa

Giao diện demo đồng bộ nhadatbachkhoa.com: màu chính #F05829, font Inter (lưu cùng ứng dụng), logo chính thức của công ty, nền trắng, tiêu đề xám đậm, dải tiêu đề cam và bo góc 8px. Giữ bố cục bản đồ/danh sách phục vụ tra cứu; không chỉnh sửa website WordPress đang hoạt động. Tài liệu CAD/PDF mẫu giữ nguyên nội dung.

## Demo dùng chung ngoài OpenAI

Gói staging dùng `compose.staging.yml`, hostname được đơn vị vận hành xác nhận, dữ liệu minh họa và tài khoản riêng. `DEMO_LOGIN_ENABLED=false` tắt đăng nhập mẫu cả API lẫn giao diện mà vẫn giữ dấu hiệu dữ liệu demo. Xem [bàn giao demo](deploy/DEMO_DUNG_CHUNG.md). Chưa triển khai công khai khi chưa có máy chủ; link Cloud vẫn chỉ dành cho chủ môi trường.
