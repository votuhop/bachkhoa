from pathlib import Path
import json,csv,zipfile,math
from datetime import date
import ezdxf
from openpyxl import Workbook,load_workbook
from openpyxl.styles import Font,PatternFill,Alignment,Border,Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.table import Table,TableStyleInfo
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor,white
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pypdf import PdfReader

root=Path(__file__).resolve().parents[1]
out=root/'deliverables'/'bo-mau-ho-so'
rows=json.loads((out/'du-lieu-mau.json').read_text())
pdfmetrics.registerFont(TTFont('Noto','/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf'))
pdfmetrics.registerFont(TTFont('NotoBold','/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf'))
status={'registered':'Đã đăng ký','pending':'Đang chờ','completed':'Hoàn thành'}
TEAL='#216F5C';INK='#24443A';MUTED='#73877B'
manifest=[]
def text(c,x,y,s,size=9,bold=False,color=INK):
 c.setFillColor(HexColor(color));c.setFont('NotoBold' if bold else 'Noto',size);c.drawString(x,y,str(s))
def wrap(c,s,x,y,width=495,size=9,leading=15,color=MUTED):
 words=s.split();line=''
 for w in words:
  candidate=(line+' '+w).strip()
  if pdfmetrics.stringWidth(candidate,'Noto',size)>width and line:
   text(c,x,y,line,size,color=color);y-=leading;line=w
  else:line=candidate
 if line:text(c,x,y,line,size,color=color);y-=leading
 return y

for i,r in enumerate(rows):
 code=r['code'];folder=out/code;folder.mkdir(exist_ok=True)
 width,height=[(20,30),(25,40),(18,24)][i]
 points=[(0,0),(width,0),(width,height),(0,height)]
 dxf=folder/f'MAU_{code}_RANH_v01.dxf';pdf=folder/f'MAU_{code}_THONG_TIN_v01.pdf'
 doc=ezdxf.new('R2010');doc.units=ezdxf.units.M
 for name,color in [('RANH_MAU',3),('DIEM_GOC',1),('GHI_CHU',7)]:doc.layers.new(name,dxfattribs={'color':color})
 ms=doc.modelspace();ms.add_lwpolyline(points,close=True,dxfattribs={'layer':'RANH_MAU'})
 for n,(x,y) in enumerate(points,1):
  ms.add_circle((x,y),.3,dxfattribs={'layer':'DIEM_GOC'})
  ms.add_text(f'P{n}',dxfattribs={'height':.6,'insert':(x+.6,y+.6),'layer':'GHI_CHU'})
 for content,y in [(f'{code} - DU LIEU GIA LAP',height+8),('KHONG PHAI BAN VE DO DAC / TRICH LUC THUC TE',height+6),('HE TOA DO CUC BO - DON VI MET - KHONG PHAI VN-2000',height+4),('DIEM WGS84 TREN BAN DO DUOC GAN RIENG, CHUA CHUYEN DOI',height+2)]:
  ms.add_text(content,dxfattribs={'height':.55,'insert':(0,y),'layer':'GHI_CHU'})
 ms.add_text(f'{width} m',dxfattribs={'height':.7,'insert':(width/2-2,-2),'layer':'GHI_CHU'})
 ms.add_text(f'{height} m',dxfattribs={'height':.7,'insert':(width+1,height/2),'layer':'GHI_CHU'})
 ms.add_text(f'DIEN TICH HINH MAU: {width*height} m2',dxfattribs={'height':.6,'insert':(0,-5),'layer':'GHI_CHU'})
 doc.saveas(dxf)
 c=canvas.Canvas(str(pdf),pagesize=(595.28,841.89));c.setTitle(f'{code} - Ho so minh hoa');c.setAuthor('Hệ thống tra cứu hồ sơ')
 c.setFillColor(HexColor(TEAL));c.rect(0,747,596,95,fill=1,stroke=0)
 text(c,42,807,'HỆ THỐNG TRA CỨU HỒ SƠ',10,True,'#D9E8DD')
 text(c,42,778,'TỜ THÔNG TIN HỒ SƠ MẪU',20,True,'#FFFFFF')
 text(c,42,727,'DỮ LIỆU GIẢ LẬP • KHÔNG PHẢI HỒ SƠ ĐỊA CHÍNH THỰC TẾ',8,True,'#B16E22')
 y=697
 for label,value in [('Mã hồ sơ',code),('Nội dung',r['title']),('Trạng thái minh họa',status[r['status']]),('Khu vực gắn điểm',r['district']+' (tên khu vực trong dữ liệu mẫu)'),('Tờ / thửa minh họa',f"{r['sheet']} / {r['parcel']}"),('Ngày trong hồ sơ mẫu',r['recorded_on']),('Điểm ghim WGS84',f"{r['lat']:.6f}, {r['lng']:.6f} (giả lập)")]:
  text(c,42,y,label,8,color=MUTED);text(c,180,y,value,8.5);y-=24
 c.setStrokeColor(HexColor('#DFE7DD'));c.line(42,518,553,518)
 text(c,42,496,'SƠ ĐỒ HÌNH HỌC MINH HỌA',10,True)
 scale=min(235/height,260/width);x0,y0=68,222
 c.setFillColor(HexColor('#E6F2E8'));c.setStrokeColor(HexColor(TEAL));c.setLineWidth(1.6)
 c.rect(x0,y0,width*scale,height*scale,fill=1,stroke=1)
 for n,(x,y) in enumerate(points,1):
  sx,sy=x0+x*scale,y0+y*scale;c.circle(sx,sy,3,fill=1,stroke=0);text(c,sx+7,sy+7,f'P{n}',8,True)
 text(c,x0+width*scale/2-15,y0-20,f'{width} m',9)
 text(c,x0+width*scale+12,y0+height*scale/2,f'{height} m',9)
 text(c,350,451,'TỌA ĐỘ CỤC BỘ (MÉT)',8,True)
 for n,(x,y) in enumerate(points,1):text(c,350,425-(n-1)*22,f'P{n}: ({x:.2f}; {y:.2f})',8)
 wrap(c,'Hình chữ nhật giả lập, chỉ dùng để thử lưu và tải bản vẽ. Không thể hiện ranh của vị trí ghim trên bản đồ.',350,320,195,8,14)
 text(c,350,232,f'Diện tích hình mẫu: {width*height} m²',8,True)
 text(c,42,178,'PHẠM VI SỬ DỤNG BỘ MẪU',9,True)
 wrap(c,'DXF dùng hệ tọa độ cục bộ (mét), không phải VN-2000. Điểm WGS84 được gắn riêng để trình diễn tra cứu; chưa chuyển đổi tọa độ hoặc xác minh ranh. Sơ đồ không theo tỷ lệ in.',42,158,510,8,14)
 wrap(c,'Bản mẫu không có xác nhận đo đạc, không phải trích lục chính thức, không dùng cho giao dịch hoặc quyết định pháp lý.',42,103,510,8,14,'#A07945')
 c.setStrokeColor(HexColor('#DFE7DD'));c.line(42,54,553,54);text(c,42,36,code+' • Bản mẫu 01',8,color=MUTED);text(c,488,36,'Trang 1 / 1',8,color=MUTED)
 c.save()
 assert len(PdfReader(pdf).pages)==1
 reloaded=ezdxf.readfile(dxf);assert len(reloaded.modelspace().query('LWPOLYLINE'))==1
 for file,kind in [(pdf,'Thông tin PDF'),(dxf,'Bản vẽ DXF')]:manifest.append({'code':code,'file':str(file.relative_to(out)),'kind':kind,'version':1})

headers=['Mã hồ sơ *','Tên / nội dung *','Loại công việc','Trạng thái *','Ngày thực hiện *','Người phụ trách','Khu vực tại thời điểm lập *','Địa chỉ lịch sử','Số tờ','Số thửa','Vĩ độ WGS84','Kinh độ WGS84','Nguồn vị trí','Độ chính xác vị trí','Phạm vi sử dụng','Thư mục tài liệu','Ghi chú']
wb=Workbook();guide=wb.active;guide.title='Huong_dan'
for row in [
 ['BỘ MẪU CHUẨN HÓA HỒ SƠ CÔNG TY'],
 ['Mục đích','Thống nhất mã hồ sơ, danh mục và cách xếp tài liệu trước khi nhập hàng loạt.'],
 ['Bắt đầu','Điền dữ liệu thật vào Nhap_ho_so; giữ Ho_so_mau riêng để tham khảo.'],
 ['Dữ liệu mẫu','3 hồ sơ, vị trí, sơ đồ và số tờ/thửa đều là giả lập; không đại diện thửa thực tế.'],
 ['Tọa độ CAD','DXF mẫu dùng tọa độ cục bộ mét, KHÔNG PHẢI VN-2000.'],
 ['Tọa độ bản đồ','Vĩ/kinh độ WGS84 chỉ là điểm ghim giả lập, chưa gắn ranh từ DXF.'],
 ['Ngày','Dùng YYYY-MM-DD, ví dụ 2026-12-06.'],
 ['Mã hồ sơ','Duy nhất, ổn định; không dùng riêng số tờ/thửa làm khóa hồ sơ.'],
 ['Trạng thái','Đã đăng ký / Đang chờ / Hoàn thành; hoàn thành chỉ là trạng thái minh họa trong mẫu.'],
 ['Quyền sử dụng','Mặc định Nội bộ; đề nghị duyệt không có nghĩa được công bố hoặc bán dữ liệu.'],
 ['VN-2000 thật','Điền đầy đủ tham số có nguồn kiểm chứng tại Kiem_tra_CAD; không tự đoán kinh tuyến trục/múi chiếu.'],
 ['Tài liệu','Mỗi hồ sơ một thư mục; tên tệp gồm mã, loại và phiên bản. Giữ nguyên CAD nguồn.'],
 ['Quan hệ','Mẫu bắt đầu từ một dòng/hồ sơ. Hồ sơ liên quan nhiều thửa cần bảng liên kết, không nhân bản mã tùy ý.'],
 ['Nhập hệ thống','Excel hiện là mẫu chuẩn bị dữ liệu; bản đầu CHƯA có nút tự nhập Excel hàng loạt.'],
 ['Tra cứu thử','Tìm HS-2026-0001, HS-2026-0002, HS-2026-0005 trên web, mở tab Tài liệu.'],
 ['Các trường dấu *','Cần có trước khi tạo hồ sơ; tọa độ chỉ điền khi đã xác định đúng hệ.'],
 ['Bảo quản','Không đưa thông tin khách hàng thật vào không gian mẫu.']]:guide.append(row)
guide.column_dimensions['A'].width=27;guide.column_dimensions['B'].width=115
for row in guide:
 for cell in row:cell.alignment=Alignment(vertical='top',wrap_text=True)
for n in range(1,guide.max_row+1):guide.row_dimensions[n].height=34 if n>1 else 40
for name in ['Nhap_ho_so','Ho_so_mau']:
 ws=wb.create_sheet(name);ws.append(headers)
 if name=='Ho_so_mau':
  for r in rows:ws.append([r['code'],r['title'],r['work_type'],status[r['status']],r['recorded_on'],r['assignee'],r['district'],r['address'],r['sheet'],r['parcel'],r['lat'],r['lng'],'Điểm giả lập để trình diễn','Chưa xác minh','Nội bộ',r['code']+'/','DỮ LIỆU MẪU; DXF tọa độ cục bộ; chưa chuyển VN-2000.'])
 else:
  for _ in range(30):ws.append([None]*17)
 ws.freeze_panes='C2';ws.auto_filter.ref=f'A1:Q{ws.max_row}'
 for i,h in enumerate(headers,1):ws.column_dimensions[ws.cell(1,i).column_letter].width=19 if i not in [2,8,13,17] else 38
 ws.row_dimensions[1].height=38
 for r in ws.iter_rows(min_row=2):
  for c in r:c.alignment=Alignment(wrap_text=True,vertical='top');c.number_format='@'
  ws.row_dimensions[r[0].row].height=42
 if name=='Nhap_ho_so':
  for col,formula in [('D','"Đã đăng ký,Đang chờ,Hoàn thành"'),('N','"Chưa xác minh,Điểm tham khảo,Vị trí đã kiểm tra"'),('O','"Nội bộ,Đề nghị duyệt công bố"')]:
   dv=DataValidation(type='list',formula1=formula,allow_blank=True);dv.errorTitle='Chọn giá trị trong danh sách';dv.error='Vui lòng chọn một giá trị hợp lệ.';dv.showErrorMessage=True;ws.add_data_validation(dv);dv.add(f'{col}2:{col}2001')
  for col,lo,hi in [('K',-90,90),('L',-180,180)]:
   dv=DataValidation(type='decimal',operator='between',formula1=lo,formula2=hi,allow_blank=True);dv.showErrorMessage=True;dv.error='Chỉ nhập kinh/vĩ độ WGS84, không nhập X/Y VN-2000.';ws.add_data_validation(dv);dv.add(f'{col}2:{col}2001')
  for col in ['K','L']:
   for cell in ws[col][1:]:cell.number_format='0.000000'
 ws.print_title_rows='1:1';ws.sheet_properties.pageSetUpPr.fitToPage=True;ws.page_setup.orientation='landscape';ws.page_setup.paperSize=ws.PAPERSIZE_A3;ws.page_setup.fitToWidth=1;ws.page_setup.fitToHeight=0
cad=wb.create_sheet('Kiem_tra_CAD');cad.append(['Mã hồ sơ','Tên CAD nguồn','Hệ tọa độ khai báo','Kinh tuyến trục','Múi chiếu / k0','Đơn vị CAD','Lớp ranh','Nguồn thông số tọa độ','Người kiểm tra','Kết quả kiểm tra'])
for r in rows:cad.append([r['code'],f"{r['code']}/MAU_{r['code']}_RANH_v01.dxf",'Cục bộ giả lập; KHÔNG PHẢI VN-2000','Không áp dụng','Không áp dụng','Mét','RANH_MAU','Bản mẫu do hệ thống tạo','Chưa phân công','Không chuyển đổi; cần CAD thật để kiểm chứng'])
files=wb.create_sheet('Tai_lieu_mau');files.append(['Mã hồ sơ','Đường dẫn tương đối','Loại tài liệu','Phiên bản','Phạm vi','Ghi chú'])
for d in manifest:files.append([d['code'],d['file'],d['kind'],d['version'],'Nội bộ','DỮ LIỆU GIẢ LẬP'])
for ws in wb:
 ws.sheet_view.showGridLines=False
 for c in ws[1]:c.fill=PatternFill('solid',fgColor='216F5C');c.font=Font(name='Calibri',size=11,bold=True,color='FFFFFF');c.alignment=Alignment(wrap_text=True,vertical='center')
 if ws.title not in ['Huong_dan','Nhap_ho_so','Ho_so_mau']:
  ws.freeze_panes='B2';ws.auto_filter.ref=ws.dimensions
  for col in ws.columns:ws.column_dimensions[col[0].column_letter].width=24 if col[0].column<3 else 30
  ws.row_dimensions[1].height=35
 for row in ws.iter_rows(min_row=2):
  for c in row:
   c.font=Font(name='Calibri',size=11,color='24443A');c.alignment=Alignment(wrap_text=True,vertical='top')
   if c.row%2==0:c.fill=PatternFill('solid',fgColor='F0F5F1')
  if ws.title not in ['Huong_dan','Nhap_ho_so','Ho_so_mau']:ws.row_dimensions[row[0].row].height=44
xlsx=out/'Mau_danh_muc_ho_so.xlsx';wb.save(xlsx)
assert load_workbook(xlsx).sheetnames==['Huong_dan','Nhap_ho_so','Ho_so_mau','Kiem_tra_CAD','Tai_lieu_mau']
with (out/'Danh_muc_mau.csv').open('w',encoding='utf-8-sig',newline='') as f:
 writer=csv.writer(f);writer.writerow(headers)
 for row in wb['Ho_so_mau'].iter_rows(min_row=2,values_only=True):writer.writerow(row)
(out/'danh-sach-tai-lieu.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
(out/'HUONG_DAN.txt').write_text('''BỘ MẪU HỒ SƠ — HỆ THỐNG TRA CỨU HỒ SƠ

1. Mở Mau_danh_muc_ho_so.xlsx, đọc Huong_dan.
2. Ho_so_mau có 3 dòng giả lập; Nhap_ho_so dành cho dữ liệu thật.
3. Kiem_tra_CAD để ghi hệ tọa độ, đơn vị, lớp ranh và nguồn xác minh.
4. Mỗi thư mục HS-2026-xxxx có PDF thông tin và DXF hình chữ nhật giả lập.
5. DXF dùng tọa độ cục bộ mét; KHÔNG PHẢI VN-2000. Điểm ghim bản đồ là giả lập, gắn riêng; chưa chuyển hoặc gắn ranh DXF lên bản đồ.
6. Tìm HS-2026-0001, HS-2026-0002, HS-2026-0005 trên ứng dụng, mở Tài liệu để xem/tải.
7. Excel là mẫu chuẩn bị danh mục. Chưa có chức năng tự nhập Excel hàng loạt.
8. Không có DWG trong bộ mẫu. DXF có thể mở bằng phần mềm CAD hỗ trợ; PDF dùng xem nhanh.
9. Đây không phải bản vẽ đã được duyệt hay trích lục do cơ quan nhà nước cấp. Không dùng để giao dịch hoặc xác nhận ranh.
''',encoding='utf-8')
archive=root/'deliverables'/'Bo_mau_ho_so.zip'
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
 for f in sorted(out.rglob('*')):
  if f.is_file():z.write(f,Path('bo-mau-ho-so')/f.relative_to(out))
 assert z.testzip() is None
print(json.dumps({'excel':str(xlsx),'zip':str(archive),'records':len(rows),'documents':len(manifest)},ensure_ascii=False))
