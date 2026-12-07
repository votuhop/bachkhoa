import {Router} from 'express';
import {stat,mkdir,open,unlink} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import multer from 'multer';
import path from 'node:path';
import {z} from 'zod';
export const normalizeSearch=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
export function extractRoutes({pool,storage}){
 const router=Router();
 // The password-free sample identity never receives real company documents.
 router.use((req,res,next)=>req.user.email==='demo@diaho.local'?res.status(403).json({error:'Kho trích lục thật cần tài khoản riêng của công ty.'}):next());
 const editor=(req,res,next)=>['admin','editor'].includes(req.user.role)?next():res.status(403).json({error:'Bạn chỉ có quyền xem tài liệu.'});
 const upload=multer({storage:multer.diskStorage({destination:(req,file,cb)=>mkdir(path.join(storage,'extracts'),{recursive:true}).then(()=>cb(null,path.join(storage,'extracts')),cb),filename:(req,file,cb)=>cb(null,randomUUID()+'.pdf')}),limits:{fileSize:50*1024*1024,files:1,fields:4},fileFilter:(req,file,cb)=>cb(null,path.extname(file.originalname).toLowerCase()==='.pdf')});
 router.post('/',editor,upload.single('file'),async(req,res,next)=>{
  if(!req.file)return res.status(400).json({error:'Chọn một tệp PDF, tối đa 50 MB.'});
  let client,committed=false;
  try{
   const meta=z.object({year:z.string().regex(/^(?:19|20)\d{2}$|^Khác$/).default('Khác'),notes:z.string().trim().max(3000).default('')}).parse(req.body);
   const file=req.file;let name=file.originalname;
   try{name=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(name,'latin1')).normalize('NFC');}catch{}
   name=z.string().min(1).max(240).parse(name.replace(/[\x00-\x1f\x7f]/g,'').replace(/[\\/]/g,'_').trim());
   const handle=await open(file.path,'r');let header;
   try{const buffer=Buffer.alloc(5);await handle.read(buffer,0,5,0);header=buffer.toString();}finally{await handle.close();}
   if(header!=='%PDF-'){const error=new Error('Nội dung tệp không đúng định dạng PDF.');error.status=400;throw error;}
   const hash=createHash('sha256');for await(const part of createReadStream(file.path))hash.update(part);const sha=hash.digest('hex');
   client=await pool.connect();await client.query('BEGIN');
   await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[req.user.company_id+':upload:'+sha]);
   const duplicate=(await client.query('SELECT id FROM extract_files WHERE company_id=$1 AND sha256=$2 LIMIT 1',[req.user.company_id,sha])).rows[0];
   if(duplicate){const error=new Error('Tệp này đã có trong kho. Không tạo thêm bản trùng.');error.status=409;error.existingId=duplicate.id;throw error;}
   const source=(await client.query(`INSERT INTO extract_sources(id,company_id,drive_root_id,name,source_url,scanned_at,scan_complete,provider) VALUES($1,$2,$3,$4,'',now(),false,'upload') ON CONFLICT(company_id,drive_root_id) DO UPDATE SET scanned_at=now() RETURNING id`,[randomUUID(),req.user.company_id,'upload:'+req.user.company_id,'Trích lục tải lên từ website'])).rows[0].id;
   const id=randomUUID(),sourcePath='Trích lục tải lên/'+meta.year+'/'+name;
   await client.query(`INSERT INTO extract_files(id,company_id,source_id,drive_file_id,name,source_path,source_url,year_label,size_bytes,mime_type,storage_key,sha256,search_text,notes) VALUES($1,$2,$3,$4,$5,$6,'',$7,$8,'application/pdf',$9,$10,$11,$12)`,[id,req.user.company_id,source,'upload_'+id,name,sourcePath,meta.year,file.size,'extracts/'+file.filename,sha,normalizeSearch(name+' '+sourcePath+' '+meta.notes),meta.notes]);
   await client.query('INSERT INTO activity(company_id,user_id,action) VALUES($1,$2,$3)',[req.user.company_id,req.user.id,'Thêm tài liệu trích lục '+id]);
   await client.query('COMMIT');committed=true;res.status(201).json({id,name,coordinate_status:'unlocated'});
  }catch(error){if(client&&!committed)await client.query('ROLLBACK');if(!committed)await unlink(req.file.path).catch(()=>{});if(error.status)return res.status(error.status).json({error:error.message,...(error.existingId?{existing_id:error.existingId}:{})});next(error);}finally{client?.release();}
 });
 router.get('/summary',async(req,res)=>{
  const counts=(await pool.query(`SELECT count(*)::int AS total,COALESCE(sum(size_bytes),0)::text AS bytes,count(*) FILTER(WHERE coordinate_status<>'verified')::int AS awaiting_location,count(*) FILTER(WHERE coordinate_status='verified')::int AS mapped,array_agg(DISTINCT year_label ORDER BY year_label) AS years FROM extract_files WHERE company_id=$1`,[req.user.company_id])).rows[0];
  const sources=(await pool.query('SELECT id,name,source_url,scanned_at,scan_complete,provider FROM extract_sources WHERE company_id=$1 ORDER BY scanned_at DESC',[req.user.company_id])).rows;
  res.json({...counts,sources});
 });
 router.get('/map',async(req,res)=>{
  const query=z.object({q:z.string().max(200).default(''),year:z.string().max(20).default('')}).parse(req.query);
  const values=[req.user.company_id],where=["company_id=$1","coordinate_status='verified'","location IS NOT NULL","boundary IS NOT NULL"];
  if(query.q){values.push('%'+normalizeSearch(query.q)+'%');where.push(`search_text LIKE $${values.length}`);}
  if(query.year){values.push(query.year);where.push(`year_label=$${values.length}`);}
  const rows=(await pool.query(`SELECT id,name,source_path,ST_AsGeoJSON(boundary)::json AS geometry,ST_X(location) AS lng,ST_Y(location) AS lat,coordinate_evidence,coordinate_verified_at FROM extract_files WHERE ${where.join(' AND ')} ORDER BY name,id LIMIT 5000`,values)).rows;
  res.json({type:'FeatureCollection',features:rows.map(r=>({type:'Feature',id:r.id,geometry:r.geometry,properties:{id:r.id,name:r.name,source_path:r.source_path,lng:r.lng,lat:r.lat,source_crs:r.coordinate_evidence?.source_crs||'',method:r.coordinate_evidence?.verification_method||'',area_m2:r.coordinate_evidence?.area_m2??null,verified_at:r.coordinate_verified_at}}))});
 });
 router.get('/',async(req,res)=>{
  const query=z.object({q:z.string().max(200).default(''),year:z.string().max(20).default(''),offset:z.coerce.number().int().min(0).max(100000).default(0),limit:z.coerce.number().int().min(1).max(100).default(50)}).parse(req.query);
  const values=[req.user.company_id],where=['company_id=$1'];
  if(query.q){values.push('%'+normalizeSearch(query.q)+'%');where.push(`search_text LIKE $${values.length}`);}
  if(query.year){values.push(query.year);where.push(`year_label=$${values.length}`);}
  const clause=where.join(' AND ');
  const total=(await pool.query('SELECT count(*)::int AS total FROM extract_files WHERE '+clause,values)).rows[0].total;
  const items=(await pool.query(`SELECT id,name,source_path,source_url,year_label,size_bytes,mime_type,source_modified_at,created_at,notes,(coordinate_status='verified' AND location IS NOT NULL) AS has_location,coordinate_status FROM extract_files WHERE ${clause} ORDER BY year_label DESC,source_path,id LIMIT $${values.length+1} OFFSET $${values.length+2}`,[...values,query.limit,query.offset])).rows;
  res.json({items,total,limit:query.limit,offset:query.offset});
 });
 router.get('/:id/download',async(req,res)=>{
  const id=z.uuid().parse(req.params.id);
  const file=(await pool.query('SELECT * FROM extract_files WHERE id=$1 AND company_id=$2',[id,req.user.company_id])).rows[0];
  if(!file)return res.status(404).json({error:'Không tìm thấy tài liệu.'});
  const filePath=path.join(storage,file.storage_key);
  const info=await stat(filePath);if(info.size!==Number(file.size_bytes))return res.status(503).json({error:'Tài liệu cần được kiểm tra lại. Vui lòng liên hệ quản trị.'});
  await pool.query('INSERT INTO activity(company_id,user_id,action) VALUES($1,$2,$3)',[req.user.company_id,req.user.id,'Mở tài liệu trích lục '+file.id]);
  if(req.query.inline==='true'&&file.mime_type==='application/pdf'){
   res.type('pdf');res.set('Content-Security-Policy','sandbox');res.set('Content-Disposition',"inline; filename*=UTF-8''"+encodeURIComponent(file.name));res.sendFile(filePath);
  }else res.download(filePath,file.name);
 });
 return router;
}
