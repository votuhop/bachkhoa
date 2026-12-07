from pathlib import Path
import csv,json,zipfile
from openpyxl import load_workbook
root=Path(__file__).resolve().parents[1]/'deliverables'
folder=root/'bo-mau-ho-so';file=folder/'Mau_danh_muc_ho_so.xlsx'
wb=load_workbook(file)
for name in ['Nhap_ho_so','Ho_so_mau']:
 ws=wb[name]
 for col in range(ws.max_column,0,-1):
  if ws.cell(1,col).value in ['Người phụ trách','Trạng thái *']:ws.delete_cols(col)
 ws.data_validations.dataValidation=[]
 for c in ws[1]:
  if c.value=='Ngày thực hiện *':c.value='Ngày có kết quả *'
  if c.value=='Loại công việc':c.value='Loại thành quả'
 ws.auto_filter.ref=ws.dimensions
for row in wb['Huong_dan']:
 if row[0].value=='Trạng thái':row[0].value='Phạm vi website';row[1].value='Chỉ đưa hồ sơ đã có kết quả lên kho tra cứu. Giao việc và tiến độ quản lý trên AppSheet.'
 if row[0].value=='Bắt đầu':row[1].value='Điền hồ sơ đã có kết quả vào Nhap_ho_so; giữ Ho_so_mau riêng để tham khảo.'
 if row[0].value=='Nhập hệ thống':row[1].value='Excel là mẫu chuẩn bị dữ liệu thành quả; chưa tự đồng bộ AppSheet hoặc tự nhập Excel hàng loạt.'
wb.save(file)
with (folder/'Danh_muc_mau.csv').open('w',encoding='utf-8-sig',newline='') as f:
 writer=csv.writer(f)
 for row in wb['Ho_so_mau'].iter_rows(values_only=True):writer.writerow(row)
p=folder/'HUONG_DAN.txt';s=p.read_text();s+='\nPHẠM VI MỚI: AppSheet quản lý công việc; web chỉ lưu kết quả. Excel đã bỏ cột phân công và tiến độ. Tài liệu PDF cũ được giữ làm ví dụ lịch sử, không có chức năng giao việc trên web.\n';p.write_text(s)
with zipfile.ZipFile(root/'Bo_mau_ho_so.zip','w',zipfile.ZIP_DEFLATED) as z:
 for f in sorted(folder.rglob('*')):
  if f.is_file():z.write(f,Path('bo-mau-ho-so')/f.relative_to(folder))
 assert z.testzip() is None
print('Đã điều chỉnh Excel/CSV và gói mẫu theo kho thành quả, không có cột phân công/tiến độ.')
