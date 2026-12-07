import {test} from 'node:test';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:3000';
const preview=process.env.APP_ORIGINS?.split(',')[0];
test('configured preview origin works behind rewritten Host; hostile origins remain blocked',{skip:!preview},async()=>{
 const response=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:preview},body:JSON.stringify({email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD})});
 assert.equal(response.status,200);assert.equal((await response.json()).role,'admin');
 for(const origin of ['https://attacker.example','null','invalid-url',preview+'.attacker.example']){
 const blocked=await fetch(base+'/api/demo',{method:'POST',headers:{Origin:origin,'X-Forwarded-Host':new URL(preview).host}});assert.equal(blocked.status,403);
 }
 const demo=await fetch(base+'/api/demo',{method:'POST',headers:{Origin:preview}});assert.equal(demo.status,200);
});
