import {pool, transaction, isSqlServer, point, limitRows} from './database.js';
export {pool} from './database.js';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import bcrypt from 'bcryptjs';
export const COMPANY='0b4ca19b-7b6b-47ad-9320-6b88fc0ade01';
export async function initialize(){
 if(!process.env.ADMIN_PASSWORD) throw new Error('ADMIN_PASSWORD must be configured');
 const schema = isSqlServer ? '../db/schema-sqlserver.sql' : '../db/schema.sql';
 await pool.query(await readFile(new URL(schema, import.meta.url), 'utf8'));
 return transaction(async client => {
 const insertCompany = isSqlServer
   ? 'INSERT INTO companies SELECT $1,$2 WHERE NOT EXISTS (SELECT 1 FROM companies WITH (UPDLOCK,HOLDLOCK) WHERE id=$1)'
   : 'INSERT INTO companies VALUES($1,$2) ON CONFLICT DO NOTHING';
 await client.query(insertCompany,[COMPANY,'Hệ thống tra cứu hồ sơ • Không gian nội bộ']);
 const insertUser = isSqlServer
   ? 'INSERT INTO users SELECT $1,$2,$3,$4,$5,$6 WHERE NOT EXISTS (SELECT 1 FROM users WITH (UPDLOCK,HOLDLOCK) WHERE email=$3)'
   : 'INSERT INTO users VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(email) DO NOTHING';
 await client.query(insertUser,[randomUUID(),COMPANY,process.env.ADMIN_EMAIL,await bcrypt.hash(process.env.ADMIN_PASSWORD,12),'Quản trị viên','admin']);
 if(process.env.SEED_DEMO!=='true') return;
 await client.query(insertUser,[randomUUID(),COMPANY,'demo@diaho.local',await bcrypt.hash(randomUUID(),10),'Nguyễn Minh Anh','editor']);
 if((await client.query(limitRows('SELECT 1 AS present FROM records',1))).rows.length) return;
 const areas=[['TP. Thủ Đức',10.7915,106.742],['Bình Thạnh',10.805,106.711],['Quận 7',10.738,106.723],['Nhà Bè',10.695,106.74],['Bình Chánh',10.725,106.591],['Quận 12',10.86,106.655]];
 const streets=['Đường Nguyễn Duy Trinh','Đường Bình Quới','Đường Nguyễn Thị Thập','Đường Lê Văn Lương','Đường Nguyễn Văn Linh','Đường Hà Huy Giáp'];
 const titles=['Đo vẽ hiện trạng nhà đất','Trích lục bản đồ địa chính','Đo vẽ phục vụ cấp giấy','Kiểm tra ranh hiện trạng'];
 for(let i=0;i<24;i++){
 const a=areas[i%6],status='completed';
 await client.query(`INSERT INTO records(id,company_id,code,title,district,address,sheet,parcel,status,work_type,assignee,recorded_on,location,notes,is_demo) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$4,$10,$11,${point('$12','$13')},$14,$15)`,[randomUUID(),COMPANY,`HS-2026-${String(i+1).padStart(4,'0')}`,titles[i%4],a[0],`${38+i*7} ${streets[i%6]}`,String(12+i%9),String(108+i*13),status,['Nguyễn Minh Anh','Trần Quốc Huy','Lê Hoàng Nam'][i%3],`2026-11-${String(28-i).padStart(2,'0')}`,a[2]+Math.sin(i*2)*.012,a[1]+Math.cos(i*3)*.009,'Hồ sơ minh họa. Vị trí giả lập, không phải dữ liệu địa chính chính thức.',true]);
 }
 for(const [title,category,summary,body] of [
 ['Chuẩn bị hồ sơ đo vẽ hiện trạng','Đo vẽ','Danh mục kiểm tra trước khi tiếp nhận một yêu cầu đo vẽ.','1. Ghi nhận mục đích đo vẽ và phạm vi công việc.\n2. Thu thập tài liệu khách hàng cung cấp và kiểm tra quyền sử dụng.\n3. Kiểm tra thông tin vị trí, hệ tọa độ và hiện trạng.\n4. Phân công khảo sát, kiểm tra chất lượng và lưu thành quả.\n\nĐây là mẫu quy trình nội bộ, chưa phải hướng dẫn thủ tục hành chính.'],
 ['Lưu thành quả trích lục','Trích lục','Lưu kết quả trích lục đã nhận vào đúng hồ sơ.','1. Xác nhận kết quả đã hoàn thành trên AppSheet.\n2. Kiểm tra mã hồ sơ, số tờ, số thửa và tài liệu kết quả.\n3. Lưu thành quả cùng PDF/CAD được phép sử dụng.\n4. Kiểm tra vị trí và quyền truy cập trước khi chia sẻ.\n\nGiao việc, theo dõi yêu cầu và tiến độ tiếp tục thực hiện trên AppSheet. Đây là mẫu nội bộ, cần công ty thẩm định.'],
 ['Kiểm tra và lưu trữ bản vẽ CAD','Quản lý dữ liệu','Các bước kiểm tra dữ liệu trước khi đưa lên bản đồ.','1. Kiểm tra mã hồ sơ và phiên bản bản vẽ.\n2. Xác định đơn vị đo, hệ tọa độ, kinh tuyến trục và múi chiếu.\n3. Kiểm tra lớp ranh, hình học và vị trí đối chiếu.\n4. Xuất PDF để xem nhanh, lưu CAD gốc và ghi nguồn.\n\nBản đầu hiện gắn điểm WGS84 thủ công; không tự chuyển đổi VN-2000.']]) await client.query('INSERT INTO articles VALUES($1,$2,$3,$4,$5,$6,$7,NULL,$8)',[randomUUID(),COMPANY,title,category,summary,body,'Mẫu nội bộ • cần công ty thẩm định',true]);
 });
}
