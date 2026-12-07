# Vận hành kho trích lục

Kho trích lục được nhập vào bảng extract_sources/extract_files, tệp ở storage/extracts. Không dùng chung hồ sơ minh họa hoặc tự đặt vị trí đại diện khi chưa có tọa độ.

## Quyền truy cập

- Tài khoản riêng của công ty xem và tải được tài liệu thuộc công ty; kiểm tra quyền trên mỗi API và đường tải.
- Tài khoản vào mẫu bị chặn cả giao diện lẫn API.
- Không đổi quyền công khai của nguồn Drive. Liên kết Nguồn Drive tiếp tục dùng quyền Google Drive của người mở. Bản PDF đã sao chép được phục vụ bằng quyền ứng dụng.
- Chưa hỗ trợ chia sẻ trả phí, cập nhật tọa độ hoặc ghi đè phiên bản nguồn qua giao diện.

## Sao lưu và chuyển máy chủ

Sao lưu PostgreSQL cùng toàn bộ volume storage, gồm extract_files và storage/extracts. Kiểm tra phục hồi tệp theo SHA-256 và dung lượng, không chỉ kiểm tra tên tệp. Không đưa tài liệu thật, manifest hoặc đường dẫn tệp tải vào GitHub/gói mã nguồn. Gói mã nguồn trống không tự chứa các tài liệu đã nhập trên Cloud.

Bản inventory trong storage/extract-import/ chỉ là hồ sơ quản trị lượt nhập. Các đường dẫn download-batch trỏ tệp tạm của môi trường hiện tại, không thể chạy lại trên máy khác nếu không tải lại nguồn qua kết nối được phép. Chuyển môi trường bằng quy trình backup/restore thay vì gửi manifest làm thay thế cho PDF.

## Nhập lại

Script import-extracts.mjs yêu cầu inventory hoàn chỉnh, kiểm tra định dạng PDF, kích thước và hash. Khóa nguồn theo company + Drive file ID. Bản có cùng nội dung được giữ; khác nội dung dừng mục đó để duyệt phiên bản riêng. Không tự xóa theo dữ liệu thiếu của nguồn. Danh mục không tự đồng bộ hoặc cập nhật khi bấm Tải lại trên UI.

## Lớp bản đồ

`coordinate_status=verified` là kết quả đối chiếu số liệu nguồn và phép chuyển hệ tọa độ. `boundary`, `location`, `coordinate_evidence` và `coordinate_verified_at` cần đi cùng database khi sao lưu/phục hồi. GeoJSON chỉ lấy hàng verified có ranh và điểm; người vào mẫu không xem được. Điểm đại diện nằm trong ranh thửa, không phải tâm phường.

Không cho một nguồn mới chạy bộ chuyển VN-2000 hiện tại nếu chưa xác nhận CRS riêng cho nguồn đó. File storage/extract-import/crs-confirmation.json phải khớp root Drive trong manifest. Phần mềm hiện đối chiếu EPSG:9210 (105°45′, k=0.9999), đổi trục X/Y đúng quy ước bảng PDF và lưu bằng chứng hash/đỉnh/cạnh/phép biến đổi. Nhà vận hành cần thẩm định quy trình trước khi cung cấp dữ liệu ra ngoài hoặc dùng làm căn cứ pháp lý.

## Tải PDF trực tiếp

Nguồn provider=upload được tạo riêng trong extract_sources khi admin/editor tải tài liệu. Không dùng chung ID thư mục Drive và không có source_url Drive cho các tệp này. Tệp mới có coordinate_status=unlocated, không hiện trên bản đồ. Sau khi triển khai mã mới, app khởi động sẽ thêm cột provider và notes bằng migration cộng thêm, không thay database hay xóa dữ liệu hiện có.

Sao lưu đồng thời các bảng extract_sources/extract_files/activity và volume storage. Không xóa volume khi nâng phiên bản. Khôi phục thử vào database riêng trước khi thay máy chủ thật; đối chiếu số lượng, hash PDF và ST_IsValid của ranh đã đối chiếu. Mã nguồn/gói triển khai không chứa database, PDF thật hoặc mật khẩu. Các bản dữ liệu chuyển được bàn giao riêng.
