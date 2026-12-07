import express from 'express';
import {EnvHttpProxyAgent} from 'undici';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {mkdir,readFile,unlink,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {z} from 'zod';
import {pool,initialize} from './db.js';
import {extractRoutes} from './extracts.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const storage=path.resolve(process.env.STORAGE_DIR||path.join(root,'storage'));
await mkdir(storage,{recursive:true});await initialize();
const app=express();app.disable('x-powered-by');
// Production stack exposes the app only to one trusted Caddy hop.
if(process.env.TRUST_PROXY_HOPS==='1') app.set('trust proxy',1);
app.use(helmet({contentSecurityPolicy:process.env.NODE_ENV==='development'?false:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'",'https://maps.googleapis.com','https://maps.gstatic.com',...(process.env.GOOGLE_MAPS_BROWSER_KEY?["'unsafe-eval'",'blob:']:[])],styleSrc:["'self'","'unsafe-inline'",'https://fonts.googleapis.com'],imgSrc:["'self'",'data:','blob:','https://*.googleapis.com','https://*.gstatic.com','https://*.google.com','https://*.googleusercontent.com'],fontSrc:["'self'",'https://fonts.gstatic.com'],connectSrc:["'self'",'data:','blob:','https://*.googleapis.com','https://*.google.com','https://*.gstatic.com'],workerSrc:["'self'",'blob:'],frameSrc:['https://*.google.com'],objectSrc:["'none'"],frameAncestors:["'self'"],upgradeInsecureRequests:null}},crossOriginResourcePolicy:{policy:'same-origin'}}));
app.use(express.json({limit:'1mb'}));app.use(cookieParser());
const allowedOrigins=new Set((process.env.APP_ORIGINS||'').split(',').filter(Boolean).map(value=>new URL(value.trim()).origin));
app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');if(!['GET','HEAD','OPTIONS'].includes(req.method)){
 const origin=req.get('origin');if(origin){let valid=false;try{const parsed=new URL(origin);valid=origin===parsed.origin&&(allowedOrigins.has(origin)||origin===`${req.protocol}://${req.get('host')}`);}catch{}if(!valid)return res.status(403).json({error:'Nguồn yêu cầu không hợp lệ.'});}
}next();});
const outbound=new EnvHttpProxyAgent();
const demoLoginEnabled=process.env.SEED_DEMO==='true'&&process.env.DEMO_LOGIN_ENABLED!=='false';
const digest=t=>createHash('sha256').update(t).digest('hex');
async function session(res,user){const token=randomBytes(32).toString('hex');await pool.query("INSERT INTO sessions VALUES($1,$2,now()+interval '12 hours')",[digest(token),user.id]);res.cookie('atlas_session',token,{httpOnly:true,sameSite:'lax',secure:process.env.COOKIE_SECURE==='true',maxAge:43200000});return {id:user.id,name:user.name,role:user.role,email:user.email};}
app.get('/api/config',(req,res)=>res.json({demo:process.env.SEED_DEMO==='true',demoLogin:demoLoginEnabled,maps:{googleKey:process.env.GOOGLE_MAPS_BROWSER_KEY||'',mapId:process.env.GOOGLE_MAP_ID||'DEMO_MAP_ID'}}));
app.get('/api/health',async(req,res)=>{const {rows}=await pool.query('SELECT PostGIS_Version() AS version');res.json({ok:true,database:'PostgreSQL / PostGIS',postgis:rows[0].version});});
const loginLimit=rateLimit({windowMs:900000,limit:30,standardHeaders:true,legacyHeaders:false});
app.post('/api/login',loginLimit,async(req,res)=>{const {email,password}=req.body;const user=(await pool.query('SELECT * FROM users WHERE email=$1',[String(email||'').toLowerCase()])).rows[0];if(!user||!await bcrypt.compare(String(password||''),user.password_hash))return res.status(401).json({error:'Email hoặc mật khẩu chưa đúng.'});res.json(await session(res,user));});
app.post('/api/demo',loginLimit,async(req,res)=>{if(!demoLoginEnabled)return res.sendStatus(404);const user=(await pool.query("SELECT * FROM users WHERE email='demo@diaho.local'")).rows[0];res.json(await session(res,user));});
app.use('/api',async(req,res,next)=>{const user=(await pool.query('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()',[digest(req.cookies.atlas_session||'')])).rows[0];if(!user)return res.status(401).json({error:'Vui lòng đăng nhập.'});req.user=user;next();});
app.use('/api/extracts',extractRoutes({pool,storage}));
app.get('/api/me',(req,res)=>res.json({id:req.user.id,name:req.user.name,email:req.user.email,role:req.user.role}));
app.post('/api/logout',async(req,res)=>{await pool.query('DELETE FROM sessions WHERE token_hash=$1',[digest(req.cookies.atlas_session||'')]);res.clearCookie('atlas_session');res.json({ok:true});});
const editor=(req,res,next)=>['admin','editor'].includes(req.user.role)?next():res.status(403).json({error:'Bạn chỉ có quyền xem.'});
const idSchema=z.uuid();
const recordSchema=z.object({code:z.string().trim().min(1).max(60),title:z.string().trim().min(1).max(200),district:z.string().trim().min(1).max(100),address:z.string().max(300).default(''),sheet:z.string().max(40).default(''),parcel:z.string().max(40).default(''),status:z.literal('completed').default('completed'),work_type:z.string().max(100).default('Đo vẽ hiện trạng'),recorded_on:z.iso.date(),lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180),notes:z.string().max(5000).default(''),visibility:z.enum(['internal','review']).default('internal')});
const recordSelect=`SELECT r.*, ST_Y(location) AS lat,ST_X(location) AS lng, (SELECT count(*)::int FROM documents d WHERE d.record_id=r.id) AS document_count FROM records r`;
async function record(req){return (await pool.query(recordSelect+" WHERE r.id=$1 AND r.company_id=$2 AND r.status='completed'",[idSchema.parse(req.params.id),req.user.company_id])).rows[0];}
// Fixed upstream only: never accept arbitrary URLs or credentials from callers.
const tileCache=new Map();
app.get('/api/tiles/:style/:z/:x/:y',async(req,res)=>{
 const style=z.enum(['light','satellite']).parse(req.params.style);
 const zoom=z.coerce.number().int().min(0).max(19).parse(req.params.z);
 const tileNumber=z.coerce.number().int().min(0).max(2**zoom-1);
 const x=tileNumber.parse(req.params.x),y=tileNumber.parse(req.params.y),key=`${style}/${zoom}/${x}/${y}`;
 let cached=tileCache.get(key);
 if(!cached||cached.until<Date.now()){
  const response=await fetch(`https://server.arcgisonline.com/ArcGIS/rest/services/${style==='light'?'World_Street_Map':'World_Imagery'}/MapServer/tile/${zoom}/${y}/${x}`,{dispatcher:outbound,signal:AbortSignal.timeout(12000)});
  if(!response.ok||!['image/png','image/jpeg'].includes(response.headers.get('content-type')?.split(';')[0]))return res.sendStatus(502);
  const buffer=Buffer.from(await response.arrayBuffer());
  if(buffer.length>2*1024*1024)return res.sendStatus(502);
  cached={buffer,type:response.headers.get('content-type'),until:Date.now()+3600000};
  if(tileCache.size>=256)tileCache.delete(tileCache.keys().next().value);
  tileCache.set(key,cached);
 }
 res.set('Cache-Control','private,max-age=3600').type(cached.type).send(cached.buffer);
});
app.get('/api/records',async(req,res)=>{let values=[req.user.company_id],where=['r.company_id=$1',"r.status='completed'"];const add=(value,sql)=>{values.push(value);where.push(sql.replaceAll('?',`$${values.length}`));};
if(req.query.q)add(`%${String(req.query.q).slice(0,200)}%`,"(r.code ILIKE ? OR r.title ILIKE ? OR r.address ILIKE ? OR r.parcel ILIKE ? OR r.sheet ILIKE ? OR r.district ILIKE ?)");
if(req.query.status)add(req.query.status,'r.status=?');if(req.query.district)add(req.query.district,'r.district=?');
if(req.query.bbox){const b=z.array(z.coerce.number()).length(4).parse(String(req.query.bbox).split(','));if(b[0]>b[2]||b[1]>b[3])return res.status(400).json({error:'Phạm vi bản đồ không hợp lệ.'});const offset=values.length;values.push(...b);where.push(`ST_Intersects(r.location,ST_MakeEnvelope($${offset+1},$${offset+2},$${offset+3},$${offset+4},4326))`);}
res.json((await pool.query(recordSelect+' WHERE '+where.join(' AND ')+' ORDER BY r.recorded_on DESC,r.code LIMIT 5000',values)).rows);});
app.get('/api/stats',async(req,res)=>{res.json((await pool.query(`SELECT array_agg(DISTINCT district ORDER BY district) AS districts,count(*)::int AS total,count(DISTINCT district)::int AS area_count,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM documents d WHERE d.record_id=r.id))::int AS with_documents,(SELECT count(*)::int FROM documents d JOIN records rr ON rr.id=d.record_id WHERE d.company_id=$1 AND rr.status='completed') AS documents FROM records r WHERE r.company_id=$1 AND r.status='completed'`,[req.user.company_id])).rows[0]);});
app.get('/api/records/:id',async(req,res)=>{const r=await record(req);if(!r)return res.sendStatus(404);const docs=await pool.query('SELECT id,original_name,size_bytes,version,created_at,mime_type FROM documents WHERE record_id=$1 AND company_id=$2 ORDER BY created_at DESC',[r.id,req.user.company_id]);const events=await pool.query('SELECT a.action,a.created_at,u.name FROM activity a LEFT JOIN users u ON u.id=a.user_id WHERE a.record_id=$1 AND a.company_id=$2 ORDER BY a.created_at DESC LIMIT 40',[r.id,req.user.company_id]);res.json({...r,documents:docs.rows,activity:events.rows});});
app.post('/api/records',editor,async(req,res)=>{const d=recordSchema.parse(req.body),id=randomUUID();const client=await pool.connect();try{await client.query('BEGIN');await client.query(`INSERT INTO records(id,company_id,code,title,district,address,sheet,parcel,status,work_type,assignee,recorded_on,location,notes,visibility) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,ST_SetSRID(ST_MakePoint($13,$14),4326),$15,$16)`,[id,req.user.company_id,d.code,d.title,d.district,d.address,d.sheet,d.parcel,d.status,d.work_type,'',d.recorded_on,d.lng,d.lat,d.notes,d.visibility]);await client.query('INSERT INTO activity(company_id,record_id,user_id,action) VALUES($1,$2,$3,$4)',[req.user.company_id,id,req.user.id,'Lưu hồ sơ đã có kết quả']);await client.query('COMMIT');res.status(201).json({id});}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}});
app.patch('/api/records/:id',editor,async(req,res)=>{
 const r=await record(req);if(!r)return res.sendStatus(404);const d=recordSchema.parse(req.body);
 const client=await pool.connect();try{await client.query('BEGIN');
 await client.query(`UPDATE records SET code=$1,title=$2,district=$3,address=$4,sheet=$5,parcel=$6,status=$7,work_type=$8,assignee=$9,recorded_on=$10,location=ST_SetSRID(ST_MakePoint($11,$12),4326),notes=$13,visibility=$14,updated_at=now() WHERE id=$15 AND company_id=$16`,[d.code,d.title,d.district,d.address,d.sheet,d.parcel,d.status,d.work_type,r.assignee,d.recorded_on,d.lng,d.lat,d.notes,d.visibility,r.id,req.user.company_id]);
 await client.query('INSERT INTO activity(company_id,record_id,user_id,action) VALUES($1,$2,$3,$4)',[req.user.company_id,r.id,req.user.id,'Cập nhật thông tin hồ sơ']);await client.query('COMMIT');res.json({id:r.id});
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
});
app.patch('/api/records/:id/status',editor,async(req,res)=>{const r=await record(req);if(!r)return res.sendStatus(404);res.status(410).json({error:'Web chỉ lưu thành quả đã hoàn thành. Theo dõi công việc trên AppSheet.'});});
const upload=multer({storage:multer.diskStorage({destination:storage,filename:(req,file,cb)=>cb(null,randomUUID()+path.extname(file.originalname).toLowerCase())}),limits:{fileSize:50*1024*1024,files:1},fileFilter:(req,file,cb)=>cb(null,['.pdf','.dwg','.dxf'].includes(path.extname(file.originalname).toLowerCase()))});
app.post('/api/records/:id/documents',editor,async(req,res,next)=>{const r=await record(req);if(!r)return res.sendStatus(404);req.targetRecord=r;next();},upload.single('file'),async(req,res)=>{if(!req.file)return res.status(400).json({error:'Chọn tệp PDF, DWG hoặc DXF (tối đa 50 MB).'});const f=req.file;try{f.originalname=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(f.originalname,'latin1')).normalize('NFC');}catch{}const ext=path.extname(f.originalname).toLowerCase();const handle=await import('node:fs/promises').then(fs=>fs.open(f.path,'r'));const header=Buffer.alloc(1024);await handle.read(header,0,1024,0);await handle.close();const signature=header.toString('latin1');if((ext==='.pdf'&&!signature.startsWith('%PDF-'))||(ext==='.dwg'&&!signature.startsWith('AC10'))||(ext==='.dxf'&&!signature.includes('SECTION')&&!signature.startsWith('AutoCAD Binary DXF'))){await unlink(f.path);return res.status(400).json({error:'Nội dung tệp không đúng định dạng đã chọn.'});}
const client=await pool.connect();try{await client.query('BEGIN');await client.query('SELECT id FROM records WHERE id=$1 FOR UPDATE',[req.targetRecord.id]);const v=(await client.query('SELECT COALESCE(MAX(version),0)+1 AS version FROM documents WHERE record_id=$1 AND original_name=$2',[req.targetRecord.id,f.originalname])).rows[0].version;await client.query('INSERT INTO documents VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now())',[randomUUID(),req.targetRecord.id,req.user.company_id,f.originalname,f.filename,ext==='.pdf'?'application/pdf':'application/octet-stream',f.size,v,req.user.id]);await client.query('INSERT INTO activity(company_id,record_id,user_id,action) VALUES($1,$2,$3,$4)',[req.user.company_id,req.targetRecord.id,req.user.id,`Tải lên ${f.originalname} · phiên bản ${v}`]);await client.query('COMMIT');res.status(201).json({ok:true});}catch(e){await client.query('ROLLBACK');await unlink(f.path);throw e;}finally{client.release();}});
app.get('/api/documents',async(req,res)=>res.json((await pool.query("SELECT d.id,d.record_id,d.original_name,d.size_bytes,d.version,d.created_at,r.code,r.title FROM documents d JOIN records r ON r.id=d.record_id WHERE d.company_id=$1 AND r.status='completed' ORDER BY d.created_at DESC",[req.user.company_id])).rows));
app.get('/api/documents/:id/download',async(req,res)=>{const d=(await pool.query("SELECT d.* FROM documents d JOIN records r ON r.id=d.record_id WHERE d.id=$1 AND d.company_id=$2 AND r.status='completed'",[idSchema.parse(req.params.id),req.user.company_id])).rows[0];if(!d)return res.sendStatus(404);await pool.query('INSERT INTO activity(company_id,record_id,user_id,action) VALUES($1,$2,$3,$4)',[req.user.company_id,d.record_id,req.user.id,`Tải tài liệu ${d.original_name}`]);const file=path.join(storage,d.storage_key);await stat(file);if(req.query.inline==='true'&&d.mime_type==='application/pdf'){res.type('pdf');res.set('Content-Security-Policy',"sandbox");res.set('Content-Disposition',"inline; filename*=UTF-8''"+encodeURIComponent(d.original_name));res.sendFile(file);}else res.download(file,d.original_name);});
app.get('/api/articles',async(req,res)=>res.json((await pool.query('SELECT * FROM articles WHERE company_id=$1 ORDER BY title',[req.user.company_id])).rows));
app.use('/api',(req,res)=>res.status(404).json({error:'Không tìm thấy chức năng.'}));
if(process.env.NODE_ENV==='development'){const {createServer}=await import('vite');const vite=await createServer({server:{middlewareMode:true},appType:'spa'});app.use(vite.middlewares);}else{app.use(express.static(path.join(root,'dist')));app.get('/{*path}',(req,res)=>res.sendFile(path.join(root,'dist/index.html')));}
app.use((err,req,res,next)=>{if(err instanceof z.ZodError)return res.status(400).json({error:'Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường bắt buộc.'});if(err.code==='23505')return res.status(409).json({error:'Mã hồ sơ này đã tồn tại.'});if(err.code==='LIMIT_FILE_SIZE')return res.status(413).json({error:'Tệp vượt quá 50 MB.'});console.error(err.message);res.status(500).json({error:'Không thể xử lý yêu cầu. Vui lòng thử lại.'});});
app.listen(Number(process.env.PORT||3000),'0.0.0.0',err=>{if(err){console.error('Cannot bind app port:',err.message);process.exitCode=1;pool.end();return;}console.log('Hệ thống tra cứu hồ sơ listening on port '+(process.env.PORT||3000));});
