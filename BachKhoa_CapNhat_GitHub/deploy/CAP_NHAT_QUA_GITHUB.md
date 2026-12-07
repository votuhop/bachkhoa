# Cập nhật website qua GitHub

Gói này chuẩn bị quy trình; **chưa kết nối GitHub Actions với máy chủ công ty và chưa tạo URL dùng chung**. Link Cloud hiện tại vẫn là preview dành cho chủ phiên.

## Cách nhóm cùng làm

| Người | Công việc | Tài khoản |
| --- | --- | --- |
| Hợp | Lập trình, kiểm tra thay đổi, triển khai | GitHub `votuhop`, chủ kho `votuhop/bachkhoa` |
| Quốc | Bổ sung và kiểm tra dữ liệu kết quả | `truongtanquoc2108@gmail.com`, quyền editor |
| Hằng | Bổ sung và kiểm tra dữ liệu kết quả | `ho6714405@gmail.com`, quyền editor |
| Chủ công ty | Quản trị dữ liệu và quyền truy cập | Tài khoản admin riêng |

Tài khoản Quốc/Hằng đã tạo ở Cloud; không tự xuất hiện trên máy chủ mới. Khi chuyển, người vận hành chuyển dữ liệu có kiểm soát hoặc tạo tài khoản bằng `scripts/create-user.js`, bàn giao mật khẩu riêng. Không đưa các tệp mật khẩu vào GitHub. Hai bạn nhập dữ liệu trên **cùng một web đang dùng** thì dữ liệu được lưu ngay vào PostGIS và kho tài liệu của web đó.

Sửa mã ở Cloud chưa tự cập nhật máy chủ. Hợp đưa mã vào GitHub, mở pull request và ghép vào `main` sau khi kiểm tra. Không đồng bộ database giữa thử nghiệm/chính thức theo mỗi lần cập nhật mã.

## Luồng cập nhật đã chuẩn bị

1. Pull request: GitHub Actions tạo PostGIS thử nghiệm, build giao diện, chạy các bài kiểm tra API/phân quyền/tài liệu và quy trình cập nhật. Không sử dụng dữ liệu công ty trong CI.
2. Push vào `main`: nếu kiểm tra đạt, build Docker image lên GHCR với nhãn commit; triển khai bằng **digest cố định** `ghcr.io/votuhop/bachkhoa@sha256:...`, không dùng `latest`.
3. Nếu `STAGING_DEPLOY_ENABLED=true`, máy chủ thử nghiệm tự nhận image qua SSH. App tạm dừng ghi, sao lưu cặp database/tài liệu, khởi động image mới và kiểm tra sức khỏe, chặn xem hồ sơ khi chưa đăng nhập, tắt đăng nhập mẫu công khai. Có một khoảng bảo trì ngắn trong lúc sao lưu/cập nhật.
4. Hợp, Quốc và Hằng kiểm tra giao diện và dữ liệu trên bản thử nghiệm.
5. Hợp chọn **Actions → Deploy tested image to production → Run workflow** trên nhánh `main`, dán digest vừa kiểm tra. Workflow xác nhận digest khớp bản staging đã triển khai thành công rồi cập nhật production. Đây không phải kiểm chứng tự động rằng người dùng đã nghiệm thu; Hợp thực hiện bước đó trước khi bấm. Bản chính thức không tự thay đổi theo mỗi push.

Nếu image mới không chạy/không qua kiểm tra, script thử khởi động lại image cũ và giữ dữ liệu hiện tại, đồng thời báo workflow thất bại. Không tự phục hồi bản database cũ vì có thể làm mất dữ liệu mới; người vận hành đánh giá và phục hồi khi thực sự cần. Nếu image cũ cũng không khởi động được, cần Hợp can thiệp.

Nếu `db/schema.sql` khác phiên bản đang chạy, cập nhật tự động **dừng trước khi tắt app**. Hợp kiểm tra migration, thử với bản sao dữ liệu, sao lưu và nâng cấp thủ công. Các thay đổi cấu trúc/di chuyển dữ liệu không được đặt âm thầm trong mã khởi động để vượt kiểm tra này. Không cập nhật PostGIS hoặc cấu hình Caddy trong workflow cập nhật app.

## Hợp cấu hình một lần

### 1. Đưa gói mã mới vào repo

Mã trong gói phải ở **thư mục gốc của repository**, gồm `.github/`, `package.json`, `Dockerfile`, `compose.*.yml`, `src/`, `server/`, `db/`, `scripts/`, `tests/`, `public/`. Phiên bản repo trước đây nằm trong `Tracuu_BachKhoa_Demo_DungChung/`; chuyển phần mã ứng dụng lên gốc bằng một nhánh/PR riêng, giữ lịch sử Git. Không lồng thêm một thư mục bọc quanh gói mới.

Không commit `.env*` thật, `storage/`, `backups/`, `deliverables/`, mật khẩu nhân sự hoặc dữ liệu khách hàng. File `.env.example` chỉ chứa giá trị mẫu. Có thể bật bảo vệ `main` và yêu cầu job `check` đạt trước khi ghép.

GitHub → Settings → Actions: cho phép workflow chạy. Quyền ghi package được khai báo riêng ở job build image. Workflow dùng `GITHUB_TOKEN` sẵn có, không đặt token cá nhân trong mã. GHCR thường tạo package private ban đầu: trên máy chủ chạy `docker login ghcr.io` bằng thông tin chỉ đọc package của công ty; hoặc Hợp chủ động chọn public cho **image chỉ chứa mã, không dữ liệu** nếu phù hợp. Không công khai package có dữ liệu thật.

### 2. Chuẩn bị hai môi trường

Đường dẫn cố định:

- Thử nghiệm: `/srv/bachkhoa/staging`.
- Chính thức: `/srv/bachkhoa/production`, phục vụ `tracuu.nhadatbachkhoa.com`.

Mỗi nơi có Docker Engine, Compose v2 hỗ trợ `--wait`, Bash, `flock`, `sha256sum`; Node.js 22 để tạo cấu hình. Cấp SSH user riêng có quyền vận hành stack Docker; quyền Docker có quyền rất cao trên máy chủ, nên giữ key ở GitHub Environment Secrets và chỉ cấp cho người phụ trách.

Hai compose mặc định đều dùng 80/443. Dùng hai máy chủ riêng; nếu dùng chung một máy, Hợp phải cấu hình một reverse proxy chung thay vì chạy hai Caddy tranh cổng. Database và tài liệu nằm trên volume riêng, hai tên project `bachkhoa-tracuu-staging` và `bachkhoa-tracuu` không được đổi sau khi đã nhập dữ liệu. Chỉ app này được ghi các volume trong lúc script sao lưu; tạm ngưng cả công cụ import/đồng bộ độc lập khi nâng cấp.

Sao chép các file compose, `deploy/`, `scripts/` và mã nguồn sạch vào từng đường dẫn. Tạo `.env.staging`/`.env.production` theo [hướng dẫn thử nghiệm](DEMO_DUNG_CHUNG.md) và [hướng dẫn chính thức](HANDOFF.md); giữ file riêng quyền 0600. Lần đầu vẫn cần cấu hình DNS, HTTPS và khởi tạo stack, script cập nhật không làm thay việc này.

Khởi tạo theo image do job build công bố. Ví dụ **Bash trên máy thử nghiệm**, trong `/srv/bachkhoa/staging`, sau khi đã tạo `.env.staging` và DNS/HTTPS sẵn sàng:

```bash
set -euo pipefail
umask 077
read -r -p 'Digest image từ GitHub Actions: ' RELEASE_IMAGE
[[ "$RELEASE_IMAGE" =~ ^ghcr\.io/votuhop/bachkhoa@sha256:[a-f0-9]{64}$ ]]
export RELEASE_IMAGE
docker pull "$RELEASE_IMAGE"
docker compose --env-file .env.staging -f compose.staging.yml -f compose.release.yml config --quiet
docker compose --env-file .env.staging -f compose.staging.yml -f compose.release.yml up -d --no-build --wait --wait-timeout 180
# Chỉ ghi nhận sau khi HTTPS, tài khoản riêng và /api/demo trả 404 đã kiểm tra đạt:
printf 'RELEASE_IMAGE=%s\n' "$RELEASE_IMAGE" > .release.env
```

Production làm tương tự với `.env.production` và `compose.production.yml`, dùng cùng digest đã nghiệm thu trên thử nghiệm. Không thay biến `ADMIN_PASSWORD` để đặt lại tài khoản có sẵn: biến chỉ khởi tạo người quản trị lần đầu.

Để thao tác stack sau này bằng Compose, luôn nạp cả file chứa image đã triển khai và overlay, tránh vô tình build/chạy bản khác:

```bash
docker compose --env-file .env.staging --env-file .release.env -f compose.staging.yml -f compose.release.yml ps
```

### 3. GitHub Environments và SSH

Tạo hai Environments có tên chính xác **staging** và **production**. Mỗi môi trường lưu các secrets riêng:

| Secret | Nội dung |
| --- | --- |
| `SSH_HOST` | IP IPv4 hoặc hostname máy chủ, không có `https://` |
| `SSH_PORT` | Cổng SSH, mặc định 22 nếu để trống |
| `SSH_USER` | User triển khai, không dùng chung tài khoản nhân viên tra cứu |
| `SSH_PRIVATE_KEY` | Khóa riêng được cấp cho triển khai ở môi trường này |
| `SSH_KNOWN_HOSTS` | Dòng host key OpenSSH của máy chủ đã xác minh qua đơn vị vận hành |

Nếu SSH khác cổng 22, dòng known_hosts phải đúng dạng `[hostname]:port`. Không tắt StrictHostKeyChecking; không lấy host key từ một lần kết nối chưa xác minh rồi coi đó là bằng chứng danh tính máy chủ. Có thể đặt người duyệt cho Environment production nếu gói GitHub hỗ trợ.

Ở **Repository → Settings → Secrets and variables → Actions → Variables**, tạo:

- `STAGING_DEPLOY_ENABLED=true` sau khi bootstrap staging và thử SSH thành công.
- `PRODUCTION_DEPLOY_ENABLED=true` sau khi bootstrap/kiểm tra production và thống nhất người chịu trách nhiệm triển khai.

Chưa bật các biến này thì chỉ kiểm tra/build image, không triển khai từ xa. Workflow không tự tạo máy chủ, sửa DNS hoặc nhập dữ liệu công ty.

### 4. Dữ liệu và sao lưu

Sao lưu mỗi lần cập nhật nằm tại `backups/release-TIMESTAMP-PID/`, gồm `database.dump`, `documents.tar.gz`, `SHA256SUMS`, `release.txt`; `status=success` khi cập nhật thành công. Đây là bản sao trên cùng máy chủ: đơn vị vận hành cần thêm lịch sao lưu ngoài máy chủ, thời gian lưu và diễn tập phục hồi. Không tự xóa các bản sao trong script cập nhật.

Gói mã không chứa 155 PDF của công ty, 52 vị trí đã xác minh hoặc tài khoản đã tạo ở Cloud. Chuyển riêng dữ liệu theo [KHO_TRICH_LUC.md](KHO_TRICH_LUC.md). Không phục hồi nguyên database staging vào production trong mỗi lần cập nhật. Dữ liệu nhân sự nhập ở môi trường nào thuộc môi trường đó; khi đi vào vận hành, thống nhất một địa chỉ chính thức để tránh nhập hai nơi.

Không chạy `docker compose down -v`, xóa volume hoặc `docker system prune --volumes` trên máy có dữ liệu cần giữ. Khi cần quay lại ứng dụng cũ, chọn digest cũ đã kiểm thử và dùng script cập nhật (nếu cấu trúc SQL tương thích); script tạo bản sao mới trước khi thay. Phục hồi database/tài liệu là thao tác riêng có thể ghi đè dữ liệu, chỉ thực hiện có kế hoạch.

## Trạng thái kiểm chứng

Các bài kiểm tra cục bộ kiểm tra thứ tự sao lưu, chặn thay đổi schema, phục hồi image khi lỗi sao lưu/khởi động và xác thực. Chưa có bằng chứng workflow đã chạy trên GitHub hay SSH/HTTPS đã nghiệm thu trên hạ tầng công ty. Chỉ bàn giao URL cho Quốc/Hằng sau khi kiểm tra đăng nhập bằng cửa sổ ẩn danh trên máy khác, không qua OpenAI.
