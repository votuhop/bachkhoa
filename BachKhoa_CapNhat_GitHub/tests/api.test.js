import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import pg from 'pg';
import bcrypt from 'bcryptjs';
const base='http://127.0.0.1:3000/api';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
async function login(email,password){const r=await fetch(base+'/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];}
async function call(url,cookie,method='GET',body){return fetch(base+url,{method,headers:{...(cookie&&{Cookie:cookie}),...(body&&!(body instanceof FormData)&&{'Content-Type':'application/json'})},body:body instanceof FormData?body:body?JSON.stringify(body):undefined});}
test('PostGIS workflows, document integrity and access isolation',async t=>{
 const company=randomUUID(),admin=randomUUID(),viewer=randomUUID(),outsider=randomUUID(),otherCompany=randomUUID();const pass=randomUUID();const suffix=randomUUID().slice(0,8);let recordId,docIds=[];
 try{
 await pool.query('INSERT INTO companies VALUES($1,$2),($3,$4)',[company,'Test company',otherCompany,'Other test company']);
 const hash=await bcrypt.hash(pass,10);
 for(const [id,cid,role] of [[admin,company,'admin'],[viewer,company,'viewer'],[outsider,otherCompany,'editor']])await pool.query('INSERT INTO users VALUES($1,$2,$3,$4,$5,$6)',[id,cid,id+'@test.local',hash,'Test',role]);
 const cookie=await login(admin+'@test.local',pass),readCookie=await login(viewer+'@test.local',pass),otherCookie=await login(outsider+'@test.local',pass);
 await t.test('health verifies real spatial database; unauthenticated access denied',async()=>{const health=await(await call('/health')).json();assert.match(health.postgis,/3\./);assert.equal((await call('/records')).status,401);});
 const data={code:'TEST-'+suffix,title:'Kiểm thử hồ sơ',district:'Khu vực thử',sheet:'12',parcel:'108',status:'completed',recorded_on:'2026-12-06',lat:10.78,lng:106.72};
 await t.test('create and prevent duplicate identifiers',async()=>{let r=await call('/records',cookie,'POST',data);assert.equal(r.status,201);recordId=(await r.json()).id;assert.equal((await call('/records',cookie,'POST',data)).status,409);assert.equal((await call('/records',cookie,'POST',{...data,code:'BAD',lat:100})).status,400);});
 await t.test('edit metadata and preserve identity',async()=>{assert.equal((await call('/records/'+recordId,cookie,'PATCH',{...data,title:'Hồ sơ đã cập nhật'})).status,200);const r=await(await call('/records/'+recordId,cookie)).json();assert.equal(r.title,'Hồ sơ đã cập nhật');assert.equal((await call('/records/'+recordId,readCookie,'PATCH',data)).status,403);assert.equal((await call('/records/'+recordId,otherCookie,'PATCH',data)).status,404);});
 await t.test('text, status and bounding-box filters use saved coordinates',async()=>{assert.equal((await(await call('/records?q='+suffix,cookie)).json()).length,1);assert.equal((await(await call('/records?status=pending',cookie)).json()).length,0);assert.equal((await(await call('/records?bbox=106.7,10.7,106.8,10.8',cookie)).json()).length,1);assert.equal((await(await call('/records?bbox=105,9,106,10',cookie)).json()).length,0);});
 await t.test('viewer cannot write; another company cannot read, update or upload',async()=>{assert.equal((await call('/records',readCookie,'POST',{...data,code:'VIEWER'})).status,403);assert.equal((await call('/records/'+recordId,otherCookie)).status,404);assert.equal((await call('/records/'+recordId+'/status',otherCookie,'PATCH',{status:'completed'})).status,404);assert.equal((await(await call('/records',otherCookie)).json()).length,0);});
 await t.test('archive rejects task states and retires status workflow',async()=>{assert.equal((await call('/records',cookie,'POST',{...data,code:'PENDING-'+suffix,status:'pending'})).status,400);assert.equal((await call('/records/'+recordId,cookie,'PATCH',{...data,status:'registered'})).status,400);assert.equal((await call('/records/'+recordId+'/status',cookie,'PATCH',{status:'pending'})).status,410);const record=await(await call('/records/'+recordId,cookie)).json();assert.equal(record.status,'completed');assert.ok(record.activity.length>=2);});
await t.test('legacy pending data is preserved but excluded from archive',async()=>{
 const hidden=randomUUID(),doc=randomUUID();
 await pool.query(`INSERT INTO records(id,company_id,code,title,district,status,recorded_on,location) VALUES($1,$2,$3,'Legacy pending','Legacy area','pending','2026-12-06',ST_SetSRID(ST_MakePoint(106.72,10.78),4326))`,[hidden,company,'LEGACY-'+suffix]);
 await pool.query(`INSERT INTO documents(id,record_id,company_id,original_name,storage_key,mime_type,size_bytes,version,uploaded_by) VALUES($1,$2,$3,'legacy.pdf',$4,'application/pdf',10,1,$5)`,[doc,hidden,company,'nonexistent-'+doc,admin]);
 assert.equal((await(await call('/records',cookie)).json()).length,1);
 assert.equal((await call('/records/'+hidden,cookie)).status,404);
 assert.equal((await call('/documents/'+doc+'/download',cookie)).status,404);
 assert.equal((await(await call('/documents',cookie)).json()).length,0);
 const stats=await(await call('/stats',cookie)).json();assert.equal(stats.total,1);assert.equal(stats.documents,0);assert.ok(!stats.districts.includes('Legacy area'));
 assert.equal((await pool.query('SELECT 1 FROM records WHERE id=$1',[hidden])).rowCount,1);
 });
  const pdf=new Blob(['%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF'],{type:'application/pdf'});
 await t.test('upload, version, exact download and private storage',async()=>{for(let i=0;i<2;i++){const form=new FormData();form.append('file',pdf,'test.pdf');const response=await call('/records/'+recordId+'/documents',cookie,'POST',form);assert.equal(response.status,201);}const r=await(await call('/records/'+recordId,cookie)).json();assert.deepEqual(r.documents.map(d=>d.version).sort(),[1,2]);docIds=r.documents.map(d=>d.id);const download=await call('/documents/'+docIds[0]+'/download',readCookie);assert.equal(await download.text(),await pdf.text());assert.equal((await call('/documents/'+docIds[0]+'/download',otherCookie)).status,404);assert.equal((await call('/documents/'+docIds[0]+'/download')).status,401);});
 await t.test('reject disguised PDF, invalid extension and cross-site write',async()=>{for(const [name,content] of [['invalid.pdf','not a PDF'],['file.exe','MZ']]){const form=new FormData();form.append('file',new Blob([content]),name);assert.equal((await call('/records/'+recordId+'/documents',cookie,'POST',form)).status,400);}const result=await fetch(base+'/records',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json',Origin:'https://other.example'},body:JSON.stringify(data)});assert.equal(result.status,403);});
 }finally{
 const keys=(await pool.query('SELECT storage_key FROM documents WHERE company_id=$1',[company])).rows;const {unlink}=await import('node:fs/promises');for(const k of keys)await unlink(new URL('../storage/'+k.storage_key,import.meta.url)).catch(()=>{});
 await pool.query('DELETE FROM activity WHERE company_id IN ($1,$2)',[company,otherCompany]);await pool.query('DELETE FROM documents WHERE company_id=$1',[company]);await pool.query('DELETE FROM records WHERE company_id=$1',[company]);await pool.query('DELETE FROM sessions WHERE user_id IN ($1,$2,$3)',[admin,viewer,outsider]);await pool.query('DELETE FROM users WHERE company_id IN ($1,$2)',[company,otherCompany]);await pool.query('DELETE FROM companies WHERE id IN ($1,$2)',[company,otherCompany]);await pool.end();
 }
});
