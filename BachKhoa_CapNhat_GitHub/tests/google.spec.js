import {test,expect} from '@playwright/test';
async function config(page){await page.route('**/api/config',route=>route.fulfill({json:{demo:true,maps:{googleKey:'TEST_BROWSER_KEY',mapId:'DEMO_MAP_ID'}}}));}
const sdk=`
window.sdkState={maps:[],markers:[]};
class FakeMap {
 constructor(node,options){this.options=options;this.node=node;this.handlers={};node.innerHTML='<div data-testid="sdk-map">SDK mock, not real Google imagery</div>';window.sdkState.maps.push(this);}
 addListener(event,fn){this.handlers[event]=fn;setTimeout(()=>{if(event==='idle')fn()},0);return {remove:()=>{delete this.handlers[event]}};}
 getBounds(){return {getSouthWest:()=>({lat:()=>10.6,lng:()=>106.5}),getNorthEast:()=>({lat:()=>10.9,lng:()=>106.9})};}
 panTo(position){this.position=position;}setZoom(zoom){this.zoom=zoom;}setMapTypeId(type){this.type=type;}fitBounds(bounds){this.fitted=true;}
}
class Pin extends HTMLElement{constructor(options){super();this.options=options;}}
class Marker extends HTMLElement{
 constructor(options){super();this.options=options;this.handlers={};window.sdkState.markers.push(this);}
 addListener(event,fn){this.handlers[event]=fn;return {remove:()=>{}};}
}
customElements.define('test-google-pin',Pin);customElements.define('test-google-marker',Marker);
class Bounds{extend(){}}
window.google={maps:{importLibrary:async name=>name==='maps'?{Map:FakeMap}:{AdvancedMarkerElement:Marker,PinElement:Pin},marker:{AdvancedMarkerElement:Marker,PinElement:Pin},LatLngBounds:Bounds}};
window.atlasGoogleReady();`;
test('Google SDK adapter: hybrid, selection, bounds, layer switch and picking WGS84',async({page})=>{
 await config(page);await page.route('https://maps.googleapis.com/maps/api/js?**',route=>route.fulfill({contentType:'application/javascript',body:sdk}));
 await page.goto('/');await page.getByRole('button',{name:'Vào không gian mẫu'}).click();await expect(page.getByTestId('sdk-map')).toBeVisible();await expect(page.locator('.record-card')).toHaveCount(24);
 expect(await page.evaluate(()=>window.sdkState.maps[0].options.mapTypeId)).toBe('hybrid');
 await page.getByRole('button',{name:'Lớp bản đồ',exact:true}).click();await page.getByRole('button',{name:'Bản đồ đường phố',exact:true}).click();expect(await page.evaluate(()=>window.sdkState.maps[0].type)).toBe('roadmap');
 await page.getByRole('button',{name:'Bộ lọc bản đồ'}).click();await page.getByLabel('Chỉ hiển thị hồ sơ trong vùng bản đồ đang xem').check();await expect(page.locator('.record-card')).toHaveCount(24);
 await page.evaluate(()=>window.sdkState.markers[0].handlers.click());await expect(page.locator('.detail-drawer')).toBeVisible();await page.getByRole('button',{name:'Đóng hồ sơ'}).click();
 await page.getByRole('button',{name:'Lưu thành quả'}).click();await expect(page.getByTestId('sdk-map')).toHaveCount(2);
 await page.evaluate(()=>window.sdkState.maps[1].handlers.click({latLng:{lat:()=>10.812345,lng:()=>106.712345}}));
 await expect(page.getByLabel('Vĩ độ WGS84 *')).toHaveValue('10.812345');await expect(page.getByLabel('Kinh độ WGS84 *')).toHaveValue('106.712345');
 await page.getByRole('button',{name:'Hủy',exact:true}).click();
});
test('Google authentication failure offers explicit fallback without blocking lookup',async({page})=>{
 await config(page);await page.route('https://maps.googleapis.com/maps/api/js?**',route=>route.fulfill({contentType:'application/javascript',body:'window.gm_authFailure();'}));
 await page.goto('/');await page.getByRole('button',{name:'Vào không gian mẫu'}).click();await expect(page.getByRole('alert')).toContainText('Chưa mở được nền Google');
 await expect(page.locator('.record-card')).toHaveCount(24);await page.getByRole('button',{name:'Dùng nền hiện tại'}).click();await expect(page.locator('.leaflet-container')).toBeVisible();
});
