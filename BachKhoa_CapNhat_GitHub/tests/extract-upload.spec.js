import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {unlink} from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import pg from 'pg';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
test.afterAll(async()=>{await pool.end();});
test('editor saves PDF through the interface, reloads persisted data and sees duplicate feedback',async({page})=>{
 const company=randomUUID(),user=randomUUID(),password=randomUUID(),email=user+'@example.test',filename='trích-lục-giao-diện-'+randomUUID()+'.pdf';
 const content=Buffer.from('%PDF-1.4\n% UI archive persistence '+randomUUID()+'\n%%EOF');
 try{
  await pool.query('INSERT INTO companies VALUES($1,$2)',[company,'QA UI archive uploads']);await pool.query('INSERT INTO users VALUES($1,$2,$3,$4,$5,$6)',[user,company,email,await bcrypt.hash(password,10),'QA upload editor','editor']);
  expect((await page.request.post('/api/login',{data:{email,password}})).ok()).toBe(true);await page.goto('/');
  await page.getByRole('button',{name:'Thêm tài liệu trích lục',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByLabel('Tệp trích lục PDF').setInputFiles({name:filename,mimeType:'application/pdf',buffer:content});await page.getByLabel('Năm tài liệu mới').selectOption('2026');await page.getByLabel('Ghi chú tài liệu').fill('Tài liệu thử nghiệm giao diện');
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);await page.screenshot({path:'/tmp/bachkhoa-upload-pdf.png',fullPage:false});
  await page.getByRole('button',{name:'Lưu tài liệu',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.getByRole('status')).toContainText('Đã lưu tài liệu');await expect(page.locator('tbody tr')).toHaveCount(1);await expect(page.locator('tbody')).toContainText(filename);await expect(page.locator('tbody')).toContainText('Chờ đối chiếu');await expect(page.locator('tbody')).toContainText('Tải lên từ website');
  await page.reload();await expect(page.locator('tbody tr')).toHaveCount(1);await expect(page.locator('tbody')).toContainText(filename);await expect(page.locator('tbody')).toContainText('Tài liệu thử nghiệm giao diện');
  const saved=(await pool.query('SELECT id,coordinate_status,location FROM extract_files WHERE company_id=$1',[company])).rows;expect(saved).toHaveLength(1);expect(saved[0].coordinate_status).toBe('unlocated');expect(saved[0].location).toBeNull();
  const downloaded=await page.request.get('/api/extracts/'+saved[0].id+'/download');expect(await downloaded.body()).toEqual(content);
  await page.getByRole('button',{name:'Thêm tài liệu trích lục',exact:true}).click();await page.getByLabel('Tệp trích lục PDF').setInputFiles({name:filename,mimeType:'application/pdf',buffer:content});await page.getByRole('button',{name:'Lưu tài liệu',exact:true}).click();await expect(page.getByRole('alert')).toContainText('đã có trong kho');await page.getByRole('button',{name:'Đóng thêm tài liệu'}).click();
 }finally{
  await page.request.post('/api/logout');const rows=(await pool.query('DELETE FROM extract_files WHERE company_id=$1 RETURNING storage_key',[company])).rows;for(const row of rows)await unlink(path.join(process.env.STORAGE_DIR||'storage',row.storage_key));await pool.query('DELETE FROM activity WHERE company_id=$1',[company]);await pool.query('DELETE FROM extract_sources WHERE company_id=$1',[company]);await pool.query('DELETE FROM sessions WHERE user_id=$1',[user]);await pool.query('DELETE FROM users WHERE id=$1',[user]);await pool.query('DELETE FROM companies WHERE id=$1',[company]);
 }
});
