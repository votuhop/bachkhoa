import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile,unlink} from 'node:fs/promises';
import pg from 'pg';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
test.afterAll(async()=>{await pool.end();});
test('company user searches real archive and downloads the exact private PDF on desktop and mobile',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const login=await page.request.post('/api/login',{data:{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD}});expect(login.ok()).toBe(true);
 await page.setViewportSize({width:1440,height:1000});await page.goto('/#extracts');await expect(page.getByRole('heading',{name:'Kho trích lục',exact:true,level:1})).toBeVisible();await expect(page.locator('.extract-result')).toContainText('155 tài liệu');await expect(page.locator('tbody tr')).toHaveCount(50);
 const mapData=await (await page.request.get('/api/extracts/map')).json();expect(mapData.features.length).toBeGreaterThan(0);await expect(page.locator('.extract-map-section')).toBeVisible();await expect(page.locator('.extract-pin')).toHaveCount(mapData.features.length);await expect(page.locator('.leaflet-tile-loading')).toHaveCount(0,{timeout:20000});await page.locator('.extract-map-section').screenshot({path:'/tmp/bachkhoa-trichluc-overview.png'});const topMarker=await page.locator('.extract-pin').evaluateAll(nodes=>nodes.map((node,index)=>({index,z:Number(getComputedStyle(node).zIndex)||0})).sort((a,b)=>b.z-a.z||b.index-a.index)[0].index);await page.locator('.extract-pin').nth(topMarker).click();await expect(page.locator('.extract-map-detail')).toContainText('Đã đối chiếu tọa độ PDF');await page.locator('.extract-map-detail').getByRole('button',{name:'Đóng',exact:true}).click();await expect(page.locator('.leaflet-tile-loaded').first()).toBeVisible({timeout:20000});await page.locator('.extract-map-section').screenshot({path:'/tmp/bachkhoa-trichluc-map.png'});

 await page.getByLabel('Tìm trích lục').fill('truong tho');await expect(page.locator('tbody tr').first()).toContainText(/trường thọ/i);await expect(page.locator('.extract-result')).not.toContainText('Đang tìm');
 const file=(await pool.query("SELECT id,name,sha256 FROM extract_files WHERE name ILIKE '%trường thọ%' ORDER BY source_path,id LIMIT 1")).rows[0];
 const downloadResponse=await page.request.get('/api/extracts/'+file.id+'/download');expect(downloadResponse.ok()).toBe(true);expect(createHash('sha256').update(await downloadResponse.body()).digest('hex')).toBe(file.sha256);
 const firstRow=page.locator('tbody tr').first();const downloadPromise=page.waitForEvent('download');await firstRow.getByRole('link',{name:/^Tải /}).click();const download=await downloadPromise;const local=await download.path();expect((await readFile(local)).subarray(0,5).toString()).toBe('%PDF-');
 await page.getByLabel('Tìm trích lục').fill('');await page.getByLabel('Năm thư mục').selectOption('2026');await expect(page.locator('tbody tr').first()).toContainText('Năm 2026');await page.getByLabel('Năm thư mục').selectOption('');await expect(page.locator('.extract-result')).toContainText('155 tài liệu');
 await page.getByRole('button',{name:'Trang sau',exact:true}).click();await expect(page.locator('.extract-pagination')).toContainText('51–100 / 155');
 await page.screenshot({path:'/tmp/bachkhoa-extracts-desktop.png',fullPage:false});await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);await page.locator('.extract-card').scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/bachkhoa-extracts-mobile.png',fullPage:false});expect(errors).toEqual([]);
 await page.request.post('/api/logout');
});
test('password-free sample does not offer the real extract archive',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Vào không gian mẫu'}).click();await expect(page.getByRole('button',{name:'Kho trích lục',exact:true})).toHaveCount(0);expect((await page.request.get('/api/extracts/summary')).status()).toBe(403);expect((await page.request.get('/api/extracts/map')).status()).toBe(403);await page.request.post('/api/logout');
});
