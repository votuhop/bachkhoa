import {readFile,writeFile,copyFile,mkdir,stat,unlink,readdir} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {pool,COMPANY} from '../server/db.js';
import {normalizeSearch} from '../server/extracts.js';
const input=path.resolve(process.argv[2]||'storage/extract-import');
const storage=path.resolve(process.env.STORAGE_DIR||'storage');
const manifest=JSON.parse(await readFile(path.join(input,'manifest.json'),'utf8'));
if(!manifest.complete)throw Error('Complete folder inventory required; source files will never be deleted.');
const downloaded=new Map();
for(const name of (await readdir(input)).filter(name=>/^download-batch-\d+\.json$/.test(name))){
 for(const item of JSON.parse(await readFile(path.join(input,name),'utf8')))downloaded.set(item.id,item);
}
await mkdir(path.join(storage,'extracts'),{recursive:true});
const createdKeys=[];
const report={source:manifest.rootId,imported:0,unchanged:0,errors:[]};
const client=await pool.connect();
try{
 await client.query('BEGIN');
 // Serialize repeated imports of this source in this company.
 await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[COMPANY+manifest.rootId]);
 const source=(await client.query(`INSERT INTO extract_sources(id,company_id,drive_root_id,name,source_url,scanned_at,scan_complete) VALUES($1,$2,$3,$4,$5,$6,true) ON CONFLICT(company_id,drive_root_id) DO UPDATE SET scanned_at=EXCLUDED.scanned_at,scan_complete=true RETURNING id`,[randomUUID(),COMPANY,manifest.rootId,manifest.rootName,manifest.rootUrl,manifest.scannedAt])).rows[0].id;
 for(const file of manifest.files){
  const local=downloaded.get(file.id);
  if(!local){report.errors.push({id:file.id,error:'Chưa tải được tệp nguồn'});continue;}
  let key;
  await client.query('SAVEPOINT extract_file');
  try{
   if(file.mime_type!=='application/pdf')throw Error('Chưa hỗ trợ loại tệp này trong lượt nhập PDF');
   const bytes=await readFile(local.path);
   if(bytes.length!==Number(file.size)||bytes.length!==local.bytes||bytes.subarray(0,5).toString()!=='%PDF-')throw Error('Sai dung lượng hoặc định dạng PDF');
   const hash=createHash('sha256').update(bytes).digest('hex');
   const existing=(await client.query('SELECT sha256,storage_key,size_bytes FROM extract_files WHERE company_id=$1 AND drive_file_id=$2',[COMPANY,file.id])).rows[0];
   if(existing){
    if(existing.sha256!==hash)throw Error('Nguồn đã thay đổi; cần duyệt phiên bản mới, không tự ghi đè');
    const saved=await readFile(path.join(storage,existing.storage_key));
    if(createHash('sha256').update(saved).digest('hex')!==hash)throw Error('Bản lưu không khớp; cần kiểm tra phục hồi');
    report.unchanged++;await client.query('RELEASE SAVEPOINT extract_file');continue;
   }
   key='extracts/'+randomUUID()+'.pdf';createdKeys.push(key);await copyFile(local.path,path.join(storage,key),1);
   const year=file.path.match(/\/Năm (20\d{2})(?:\/|$)/)?.[1]||'Khác';
   await client.query(`INSERT INTO extract_files(id,company_id,source_id,drive_file_id,name,source_path,source_url,year_label,size_bytes,mime_type,storage_key,sha256,search_text,source_modified_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,[randomUUID(),COMPANY,source,file.id,file.title,file.path,file.url,year,bytes.length,file.mime_type,key,hash,normalizeSearch(file.title+' '+file.path),file.modified_time||null]);
   await client.query('RELEASE SAVEPOINT extract_file');report.imported++;
  }catch(error){await client.query('ROLLBACK TO SAVEPOINT extract_file');await client.query('RELEASE SAVEPOINT extract_file');if(key)await unlink(path.join(storage,key)).catch(()=>{});report.errors.push({id:file.id,error:error.message});}
 }
 await client.query('COMMIT');
}catch(error){await client.query('ROLLBACK');for(const key of createdKeys)await unlink(path.join(storage,key)).catch(()=>{});throw error;}finally{client.release();await pool.end();}
await writeFile(path.join(input,'import-report.json'),JSON.stringify(report,null,2),{mode:0o600});
console.log(JSON.stringify({imported:report.imported,unchanged:report.unchanged,errors:report.errors.length}));
if(report.errors.length)process.exitCode=1;
