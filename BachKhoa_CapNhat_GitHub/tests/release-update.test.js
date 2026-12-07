import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,readdir,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const updater=new URL('../scripts/release-update.sh',import.meta.url).pathname;
const target='ghcr.io/votuhop/bachkhoa@sha256:'+'b'.repeat(64);
const previous='sha256:'+'a'.repeat(64);
// A fake Docker executable verifies failure ordering without touching real data.
const docker=`#!/usr/bin/env node
const fs=require('fs');
const args=process.argv.slice(2),image=process.env.RELEASE_IMAGE;
fs.appendFileSync(process.env.QA_LOG,JSON.stringify({args,image})+'\\n');
const mode=process.env.QA_MODE;
if(args[0]==='inspect')console.log(args.includes('{{.State.Running}}')?'true':'${previous}');
else if(args[0]==='exec')console.log('c'.repeat(64));
else if(args[0]==='run'){
 if(args.includes('tar')){if(mode==='files-fail')process.exit(1);process.stdout.write('document archive fixture');}
 else console.log((mode==='schema-change'?'d':'c').repeat(64));
}else if(args[0]==='pull'){if(mode==='pull-fail')process.exit(1);}
else if(args[0]==='compose'){
 const a=args.slice(7);
 if(a[0]==='ps')console.log('qa-app-container');
 else if(a.includes('pg_dump')){if(mode==='backup-fail')process.exit(1);process.stdout.write('database dump fixture');}
 else if(a[0]==='up'&&image==='${target}'&&mode==='unhealthy')process.exit(1);
 else if(a[0]==='exec'&&a.includes('node')&&image==='${target}'&&mode==='smoke-fail')process.exit(1);
}
`;
async function scenario(mode,check,image=target,withState=false){
 const root=await mkdtemp(path.join(tmpdir(),'bachkhoa-release-'));
 try{
  await writeFile(path.join(root,'docker'),docker,{mode:0o700});
  for(const file of ['.env.staging','compose.staging.yml','compose.release.yml'])await writeFile(path.join(root,file),'fixture');
  if(withState)await writeFile(path.join(root,'.release.env'),'RELEASE_IMAGE=previous-recorded-digest\n');
  const log=path.join(root,'calls.jsonl');
  const result=spawnSync('bash',[updater,root,'staging',image],{env:{...process.env,PATH:root+':'+process.env.PATH,QA_LOG:log,QA_MODE:mode},encoding:'utf8'});
  const calls=await readFile(log,'utf8').then(s=>s.trim().split('\n').map(JSON.parse)).catch(()=>[]);
  await check({root,result,calls});
 }finally{await rm(root,{recursive:true,force:true});}
}
const operation=(c,name)=>c.args[0]==='compose'&&c.args[7]===name;
test('release retains data, backs up before replacement and records a healthy digest',()=>scenario('success',async({root,result,calls})=>{
 assert.equal(result.status,0,result.stderr);
 assert.equal(await readFile(path.join(root,'.release.env'),'utf8'),'RELEASE_IMAGE='+target+'\n');
 const [dir]=await readdir(path.join(root,'backups'));const backup=path.join(root,'backups',dir);
 assert.equal(await readFile(path.join(backup,'status'),'utf8'),'success\n');
 assert.match(await readFile(path.join(backup,'SHA256SUMS'),'utf8'),/database.dump/);
 assert.equal((await stat(path.join(backup,'database.dump'))).mode&0o777,0o600);
 const stop=calls.findIndex(c=>operation(c,'stop')),dump=calls.findIndex(c=>c.args.includes('pg_dump')),files=calls.findIndex(c=>c.args.includes('tar')),up=calls.findIndex(c=>operation(c,'up'));
 assert.ok(stop>=0&&dump>stop&&files>dump&&up>files);
 assert.ok(calls.every(c=>!c.args.includes('down')&&!c.args.includes('rm')&&!c.args.includes('pg_restore')));
 assert.ok(calls.filter(c=>operation(c,'up')).every(c=>c.args.includes('--no-build')&&c.args.includes('--no-deps')&&c.args.at(-1)==='app'));
}));
for(const mode of ['pull-fail','schema-change'])test('release refuses '+mode+' before stopping writers',()=>scenario(mode,async({root,result,calls})=>{
 assert.notEqual(result.status,0);assert.equal(calls.some(c=>operation(c,'stop')),false);assert.equal(calls.some(c=>operation(c,'up')),false);
 await assert.rejects(readFile(path.join(root,'.release.env')));
}));
for(const mode of ['backup-fail','files-fail','unhealthy','smoke-fail'])test('release recovers previous image after '+mode+' without restoring or deleting data',()=>scenario(mode,async({root,result,calls})=>{
 assert.notEqual(result.status,0);
 assert.equal(calls.filter(c=>operation(c,'up')).at(-1)?.image,previous);
 assert.equal(calls.some(c=>c.args.includes('pg_restore')||c.args.includes('down')),false);
 await assert.rejects(readFile(path.join(root,'.release.env')));
 if(mode.includes('fail')&&['backup-fail','files-fail'].includes(mode))assert.equal(calls.some(c=>operation(c,'up')&&c.image===target),false);
}));
test('release rejects mutable image tags and shell syntax before any Docker action',async()=>{
 for(const image of ['ghcr.io/votuhop/bachkhoa:latest',target+';echo invalid'])await scenario('success',async({result,calls})=>{assert.notEqual(result.status,0);assert.deepEqual(calls,[]);},image);
});
test('failed release preserves the previously recorded image for future Compose operations',()=>scenario('unhealthy',async({root,result})=>{
 assert.notEqual(result.status,0);
 assert.equal(await readFile(path.join(root,'.release.env'),'utf8'),'RELEASE_IMAGE=previous-recorded-digest\n');
},target,true));
