import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {emailId} from '../backend/auth.mjs';

const DAY=86400000,address=name=>name+'@example.invalid';
test('Nightly cleanup removes exactly requested accounts and overdue records; one failure does not block the others',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 // Port 9 answers no health check, so the script sees a stopped application.
 const env={...process.env,OBJYDB_URL:mock.url,OBJYDB_DATABASE:'cubeacademy',OBJYDB_SERVICE_USER:'runtime',OBJYDB_SERVICE_PASSWORD:'service-test',APP_PUBLIC_URL:'http://127.0.0.1:3000',APP_MODE:'development',BETA_MODE:'open',PORT:'9'};
 async function run(script,args=[],more={}){
  const child=spawn(process.execPath,['scripts/'+script,...args],{env:{...env,...more}});let out='',err='';
  child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>err+=d);
  const [code]=await once(child,'close');return {code,out,err};
 }
 assert.equal((await run('init-db.mjs',[],{OBJYDB_BOOTSTRAP_USER:'bootstrap',OBJYDB_BOOTSTRAP_PASSWORD:'bootstrap-test'})).code,0);
 const db=new ObjyClient({url:mock.url,db:'cubeacademy',username:'runtime',password:'service-test'}),now=Date.now();
 const player=(name,state,createdAt,more={})=>db.create('players',{_id:emailId(address(name)),name,email:address(name),state,authVersion:1,createdAt,...more});
 const session=(id,name,expiresAt)=>db.create('sessions',{_id:id.repeat(64),name:'Anmeldesitzung',player:emailId(address(name)),authVersion:1,state:'Aktiv',createdAt:1,expiresAt});
 await player('active','Aktiv',now-90*DAY);await player('locked','Gesperrt',now-90*DAY);
 await player('leaving','LöschungBeantragt',now-90*DAY,{deletionRequestedAt:now-1});
 await player('broken','LöschungBeantragt',now-90*DAY); // Without a valid request time it must never be deleted.
 await player('stale','Ausstehend',now-8*DAY,{confirmExpiresAt:now-7*DAY});await player('recent','Ausstehend',now-6*DAY,{confirmExpiresAt:now-5*DAY});
 await player('resent','Ausstehend',now-8*DAY,{confirmExpiresAt:now+DAY/2});
 await session('a','active',now-8*DAY);await session('b','active',now-6*DAY);await session('c','active',now+DAY);await session('d','leaving',now+DAY);
 const names=async()=>(await db.search('players',{})).map(p=>p.name).sort(),sessions=async()=>(await db.search('sessions',{})).map(s=>s._id[0]).sort().join('');

 const dry=await run('privacy-maintenance.mjs',['--cleanup-expired']);
 assert.equal(dry.code,0,dry.err);assert.deepEqual(JSON.parse(dry.out),{mode:'dry-run',pendingBatch:2,completed:0,failed:0,cleanup:{sessions:1,unconfirmed:1,apply:false}});
 assert.equal((await names()).length,7);assert.equal(await sessions(),'abcd');
 assert.equal((await run('privacy-maintenance.mjs',['--apply'])).code,1);assert.equal((await names()).length,7);

 const args=['--apply','--offline-confirmed','--cleanup-expired'],applied=await run('privacy-maintenance.mjs',args);
 assert.equal(applied.code,1);assert.deepEqual(JSON.parse(applied.out),{mode:'apply',pendingBatch:2,completed:1,failed:1,cleanup:{sessions:1,unconfirmed:1,apply:true}});
 assert.deepEqual(await names(),['active','broken','locked','recent','resent']);assert.equal(await sessions(),'bc');
 assert.ok(!(applied.out+applied.err).includes('@')&&!(applied.out+applied.err).includes(emailId(address('broken'))));

 const row=await db.read('players',emailId(address('broken')));await db.delete('players',row.data._id,row.version);
 const repeated=await run('privacy-maintenance.mjs',args);assert.equal(repeated.code,0,repeated.err);
 assert.deepEqual(await names(),['active','locked','recent','resent']);assert.equal(await sessions(),'bc');
});
