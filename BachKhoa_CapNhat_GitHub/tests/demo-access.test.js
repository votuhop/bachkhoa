import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import net from 'node:net';

test('shared staging keeps sample data but requires individual login',async()=>{
 const listener=net.createServer();listener.listen(0,'127.0.0.1');await once(listener,'listening');
 const port=listener.address().port;await new Promise(resolve=>listener.close(resolve));
 const storage=await mkdtemp(path.join(tmpdir(),'bachkhoa-staging-'));
 const server=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:String(port),SEED_DEMO:'true',DEMO_LOGIN_ENABLED:'false',NODE_ENV:'production',COOKIE_SECURE:'false',APP_ORIGINS:'',TRUST_PROXY_HOPS:'0',STORAGE_DIR:storage},stdio:['ignore','pipe','pipe']});
 const exited=once(server,'exit');let output='';server.stdout.on('data',b=>output+=b);server.stderr.on('data',b=>output+=b);
 const base=`http://127.0.0.1:${port}`;
 try{
  for(let i=0;i<100;i++){
   if(server.exitCode!==null)throw new Error('Staging test server exited');
   try{if((await fetch(base+'/api/health')).ok)break;}catch{}
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  const config=await (await fetch(base+'/api/config')).json();assert.equal(config.demo,true);assert.equal(config.demoLogin,false);
  assert.equal((await fetch(base+'/api/demo',{method:'POST'})).status,404);
  assert.equal((await fetch(base+'/api/records')).status,401);
  const login=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD})});
  assert.equal(login.status,200);assert.equal((await login.json()).role,'admin');
  const cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await fetch(base+'/api/records',{headers:{Cookie:cookie}})).status,200);
  await fetch(base+'/api/logout',{method:'POST',headers:{Cookie:cookie}});
 }finally{server.kill('SIGTERM');await exited;await rm(storage,{recursive:true,force:true});}
});
