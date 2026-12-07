import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {unlink} from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import {pool} from '../server/db.js';
const base='http://127.0.0.1:3000';
const login=async(email,password)=>{const r=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];};
const form=(bytes,name,year='2026',notes='')=>{const f=new FormData();f.append('year',year);f.append('notes',notes);f.append('coordinate_status','verified');f.append('file',new Blob([bytes],{type:'application/pdf'}),name);return f;};
test('archive uploads persist in SQL and private files, require write permission and prevent duplicate races',async()=>{
 const company=randomUUID(),editor=randomUUID(),viewer=randomUUID(),password=randomUUID(),name='trích-lục-kiểm-thử-'+randomUUID()+'.pdf';const cookies=[];
 const bytes=Buffer.from('%PDF-1.4\n% SQL persistence fixture '+randomUUID()+'\n%%EOF');
 try{
  await pool.query('INSERT INTO companies VALUES($1,$2)',[company,'QA persistent uploads']);
  const hash=await bcrypt.hash(password,10);
  for(const [id,role] of [[editor,'editor'],[viewer,'viewer']])await pool.query('INSERT INTO users VALUES($1,$2,$3,$4,$5,$6)',[id,company,id+'@example.test',hash,'QA '+role,role]);
  const editCookie=await login(editor+'@example.test',password),viewCookie=await login(viewer+'@example.test',password);cookies.push(editCookie,viewCookie);
  assert.equal((await fetch(base+'/api/extracts',{method:'POST',body:form(bytes,name)})).status,401);
  assert.equal((await fetch(base+'/api/extracts',{method:'POST',headers:{Cookie:viewCookie},body:form(bytes,name)})).status,403);
  const upload=await fetch(base+'/api/extracts',{method:'POST',headers:{Cookie:editCookie},body:form(bytes,name,'2026','Ghi chú không bắt buộc')});assert.equal(upload.status,201);const result=await upload.json();assert.equal(result.name,name);assert.equal(result.coordinate_status,'unlocated');
  const fresh=new pg.Pool({connectionString:process.env.DATABASE_URL});
  try{const saved=(await fresh.query('SELECT f.name,f.sha256,f.notes,f.coordinate_status,f.location,s.provider FROM extract_files f JOIN extract_sources s ON s.id=f.source_id AND s.company_id=f.company_id WHERE f.id=$1 AND f.company_id=$2',[result.id,company])).rows[0];assert.equal(saved.name,name);assert.equal(saved.sha256,createHash('sha256').update(bytes).digest('hex'));assert.equal(saved.notes,'Ghi chú không bắt buộc');assert.equal(saved.coordinate_status,'unlocated');assert.equal(saved.location,null);assert.equal(saved.provider,'upload');}finally{await fresh.end();}
  const listing=await (await fetch(base+'/api/extracts/?q='+encodeURIComponent(name),{headers:{Cookie:viewCookie}})).json();assert.equal(listing.total,1);assert.equal(listing.items[0].source_url,'');assert.equal(listing.items[0].has_location,false);
  const download=await fetch(base+'/api/extracts/'+result.id+'/download',{headers:{Cookie:viewCookie}});assert.equal(download.status,200);assert.deepEqual(Buffer.from(await download.arrayBuffer()),bytes);
  const duplicate=await fetch(base+'/api/extracts',{method:'POST',headers:{Cookie:editCookie},body:form(bytes,'different-name.pdf')});assert.equal(duplicate.status,409);assert.equal((await duplicate.json()).existing_id,result.id);
  assert.equal((await fetch(base+'/api/extracts',{method:'POST',headers:{Cookie:editCookie},body:form(Buffer.from('not a PDF'),'disguised.pdf')})).status,400);
  assert.equal((await fetch(base+'/api/extracts',{method:'POST',headers:{Cookie:editCookie},body:form(bytes,'wrong.txt')})).status,400);
  assert.equal((await fetch(base+'/api/extracts',{method:'POST',headers:{Cookie:editCookie},body:form(bytes,name,'invalid-year')})).status,400);
  const second=Buffer.from('%PDF-1.4\n% Concurrent fixture '+randomUUID()+'\n%%EOF');
  const concurrent=await Promise.all([1,2].map(i=>fetch(base+'/api/extracts',{method:'POST',headers:{Cookie:editCookie},body:form(second,'concurrent-'+i+'.pdf')})));assert.deepEqual(concurrent.map(r=>r.status).sort(),[201,409]);
  const summary=await (await fetch(base+'/api/extracts/summary',{headers:{Cookie:viewCookie}})).json();assert.equal(summary.total,2);assert.equal(summary.awaiting_location,2);assert.equal(summary.mapped,0);assert.equal(summary.sources[0].provider,'upload');assert.equal((await (await fetch(base+'/api/extracts/map',{headers:{Cookie:viewCookie}})).json()).features.length,0);
 }finally{
  for(const cookie of cookies)await fetch(base+'/api/logout',{method:'POST',headers:{Cookie:cookie}});
  const docs=(await pool.query('DELETE FROM extract_files WHERE company_id=$1 RETURNING storage_key',[company])).rows;for(const d of docs)await unlink(path.join(process.env.STORAGE_DIR||'storage',d.storage_key));
  await pool.query('DELETE FROM activity WHERE company_id=$1',[company]);await pool.query('DELETE FROM extract_sources WHERE company_id=$1',[company]);await pool.query('DELETE FROM sessions WHERE user_id=ANY($1::uuid[])',[[editor,viewer]]);await pool.query('DELETE FROM users WHERE company_id=$1',[company]);await pool.query('DELETE FROM companies WHERE id=$1',[company]);await pool.end();
 }
});
