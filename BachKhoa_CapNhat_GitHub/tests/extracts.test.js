import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import {pool} from '../server/db.js';
import {normalizeSearch} from '../server/extracts.js';
const base='http://127.0.0.1:3000';
const login=async(email,password)=>{
 const response=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});assert.equal(response.status,200);return response.headers.get('set-cookie').split(';')[0];
};
test('extract archive preserves bytes, requires company login and never exposes files to sample users',async()=>{
 const company=randomUUID(),user=randomUUID(),source=randomUUID(),file=randomUUID(),password=randomUUID(),email=user+'@example.test';
 const name='tptđ-trường thọ-68-26.pdf',key='extracts/'+randomUUID()+'.pdf',folder=path.resolve(process.env.STORAGE_DIR||'storage');
 const bytes=Buffer.from('%PDF-1.4\n1 0 obj <</Type /Catalog>> endobj\n%%EOF\n');let cookie;
 await mkdir(path.join(folder,'extracts'),{recursive:true});await writeFile(path.join(folder,key),bytes);
 try{
  await pool.query('INSERT INTO companies VALUES($1,$2)',[company,'QA extract archive']);
  await pool.query('INSERT INTO users VALUES($1,$2,$3,$4,$5,$6)',[user,company,email,await bcrypt.hash(password,10),'QA viewer','viewer']);
  await pool.query('INSERT INTO extract_sources(id,company_id,drive_root_id,name,source_url,scanned_at,scan_complete) VALUES($1,$2,$3,$4,$5,now(),true)',[source,company,'qa-'+source,'QA source','https://drive.google.com/drive/folders/qa']);
  await pool.query(`INSERT INTO extract_files(id,company_id,source_id,drive_file_id,name,source_path,source_url,year_label,size_bytes,mime_type,storage_key,sha256,search_text) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,[file,company,source,'qa-'+file,name,'FILE TRICH LUC/Năm 2025/'+name,'https://drive.google.com/file/d/qa/view','2025',bytes.length,'application/pdf',key,createHash('sha256').update(bytes).digest('hex'),normalizeSearch(name)]);
  assert.equal((await fetch(base+'/api/extracts')).status,401);
  assert.equal((await fetch(base+'/api/extracts/'+file+'/download')).status,401);
  cookie=await login(email,password);
  const summary=await (await fetch(base+'/api/extracts/summary',{headers:{Cookie:cookie}})).json();assert.equal(summary.total,1);assert.equal(summary.awaiting_location,1);assert.deepEqual(summary.years,['2025']);
  const list=await (await fetch(base+'/api/extracts/?q=truong%20tho&year=2025',{headers:{Cookie:cookie}})).json();assert.equal(list.total,1);assert.equal(list.items[0].id,file);assert.equal(list.items[0].has_location,false);assert.equal(list.items[0].storage_key,undefined);
  const page=await (await fetch(base+'/api/extracts/?limit=1&offset=1',{headers:{Cookie:cookie}})).json();assert.equal(page.items.length,0);assert.equal(page.total,1);
  assert.equal((await fetch(base+'/api/extracts/?limit=0',{headers:{Cookie:cookie}})).status,400);
  const download=await fetch(base+'/api/extracts/'+file+'/download?inline=true',{headers:{Cookie:cookie}});assert.equal(download.status,200);assert.equal(download.headers.get('content-security-policy'),'sandbox');assert.match(download.headers.get('cache-control'),/no-store/);assert.deepEqual(Buffer.from(await download.arrayBuffer()),bytes);
  assert.equal((await (await fetch(base+'/api/extracts/map',{headers:{Cookie:cookie}})).json()).features.length,0);
  const shape=JSON.stringify({type:'Polygon',coordinates:[[[106.7,10.8],[106.7001,10.8],[106.7001,10.8001],[106.7,10.8001],[106.7,10.8]]]});
  await pool.query("UPDATE extract_files SET boundary=ST_SetSRID(ST_GeomFromGeoJSON($1),4326),location=ST_SetSRID(ST_MakePoint(106.70005,10.80005),4326),coordinate_status='candidate' WHERE id=$2",[shape,file]);
  assert.equal((await (await fetch(base+'/api/extracts/map',{headers:{Cookie:cookie}})).json()).features.length,0);
  await pool.query("UPDATE extract_files SET coordinate_status='verified',coordinate_evidence=$1::jsonb,coordinate_verified_at=now() WHERE id=$2",[JSON.stringify({source_crs:'EPSG:9210',verification_method:'QA fixture',area_m2:10}),file]);
  const mapped=await (await fetch(base+'/api/extracts/map?year=2025',{headers:{Cookie:cookie}})).json();assert.equal(mapped.features.length,1);assert.equal(mapped.features[0].id,file);assert.equal(mapped.features[0].geometry.type,'Polygon');assert.equal(mapped.features[0].properties.source_crs,'EPSG:9210');
  assert.equal((await (await fetch(base+'/api/extracts/map?year=2026',{headers:{Cookie:cookie}})).json()).features.length,0);
  const mappedSummary=await (await fetch(base+'/api/extracts/summary',{headers:{Cookie:cookie}})).json();assert.equal(mappedSummary.mapped,1);assert.equal(mappedSummary.awaiting_location,0);
  const admin=await login(process.env.ADMIN_EMAIL,process.env.ADMIN_PASSWORD);assert.equal((await fetch(base+'/api/extracts/'+file+'/download',{headers:{Cookie:admin}})).status,404);const otherMap=await (await fetch(base+'/api/extracts/map',{headers:{Cookie:admin}})).json();assert.equal(otherMap.features.some(f=>f.id===file),false);await fetch(base+'/api/logout',{method:'POST',headers:{Cookie:admin}});
  const demo=await fetch(base+'/api/demo',{method:'POST'});if(demo.ok){const demoCookie=demo.headers.get('set-cookie').split(';')[0];assert.equal((await fetch(base+'/api/extracts/summary',{headers:{Cookie:demoCookie}})).status,403);assert.equal((await fetch(base+'/api/extracts/map',{headers:{Cookie:demoCookie}})).status,403);assert.equal((await fetch(base+'/api/extracts/'+file+'/download',{headers:{Cookie:demoCookie}})).status,403);await fetch(base+'/api/logout',{method:'POST',headers:{Cookie:demoCookie}});}
 }finally{
  if(cookie)await fetch(base+'/api/logout',{method:'POST',headers:{Cookie:cookie}});
  await pool.query('DELETE FROM activity WHERE company_id=$1',[company]);await pool.query('DELETE FROM extract_files WHERE company_id=$1',[company]);await pool.query('DELETE FROM extract_sources WHERE company_id=$1',[company]);await pool.query('DELETE FROM sessions WHERE user_id=$1',[user]);await pool.query('DELETE FROM users WHERE id=$1',[user]);await pool.query('DELETE FROM companies WHERE id=$1',[company]);await unlink(path.join(folder,key));await pool.end();
 }
});
