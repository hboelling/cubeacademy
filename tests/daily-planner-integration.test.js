import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {journeyQuestions} from '../src/journey.js';
const origin='http://127.0.0.1:3000',password='Planner-test-password-2026';

test('Daily plan API: auth, ownership, strict actions, CAS, authoritative completion and persistence on restart',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const bootstrap=spawn(process.execPath,['scripts/init-db.mjs'],{env:{...process.env,OBJYDB_URL:mock.url,OBJYDB_DATABASE:'cubeacademy',OBJYDB_SERVICE_USER:'service',OBJYDB_SERVICE_PASSWORD:'service-test',OBJYDB_BOOTSTRAP_USER:'admin',OBJYDB_BOOTSTRAP_PASSWORD:'admin-test',APP_PUBLIC_URL:origin}});
 let stderr='';bootstrap.stderr.on('data',d=>stderr+=d);assert.equal((await once(bootstrap,'exit'))[0],0,stderr);
 const db=new ObjyClient({url:mock.url,db:'cubeacademy',username:'service',password:'test'}),mail=[],config={enabled:true,origin,secure:false,sessionDays:7,db:'cubeacademy'};
 let server,url;
 async function start(){server=await createServer({config,db,mailer:{async send(p){mail.push(p)}}});server.listen(0,'127.0.0.1');await once(server,'listening');url='http://127.0.0.1:'+server.address().port;}
 async function close(){await new Promise(ok=>{server.close(ok);server.closeAllConnections?.();});}
 await start();t.after(close);
 async function req(path,data,cookie){
  const r=await fetch(url+'/api/v1/'+path,{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json',Origin:origin})},body:data===undefined?undefined:JSON.stringify(data)});
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
 }
 const expect=(r,n)=>{assert.equal(r.status,n,JSON.stringify(r.data));return r;};
 async function register(email){expect(await req('auth/register',{email,displayName:'Plan Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}
 const learner=await register('planner-learner@example.invalid'),other=await register('planner-other@example.invalid');
 expect(await req('game/planner',{kind:'prepare',revision:0,actionId:randomUUID()}),401);
 let g=learner.data;
 const send=async(path,kind,extra={})=>{g=expect(await req('game/'+path,{kind,revision:g.revision,actionId:randomUUID(),...extra},learner.cookie),200).data;};
 await send('planner','target',{target:1});
 const prepare={kind:'prepare',revision:g.revision,actionId:randomUUID()};
 g=expect(await req('game/planner',prepare,learner.cookie),200).data;
 assert.equal(g.profile.planner.current.tasks.length,1);assert.equal(g.profile.planner.current.tasks[0].type,'diagnostic');
 assert.equal(expect(await req('game/planner',prepare,learner.cookie),200).data.revision,g.revision);
 expect(await req('game/planner',{...prepare,actionId:randomUUID()},learner.cookie),409);
 for(const bad of [{kind:'complete'},{kind:'prepare',completedDays:10},{kind:'target',target:4},{kind:'target',target:3,player:randomUUID()}]){
  expect(await req('game/planner',{...bad,revision:g.revision,actionId:randomUUID()},learner.cookie),400);
 }
 await send('planner','target',{target:3});assert.equal(g.profile.planner.current.tasks.length,1);
 await send('journey','start');assert.equal(g.profile.planner.current.tasks[0].completedAt,0);
 const runId=g.profile.journey.active.id;
 for(let index=0;index<journeyQuestions.length;index++){
  await send('journey','answer',{runId,index,answer:journeyQuestions[index].correct||(index===2?"R'":'F2')});
  assert.equal(g.profile.planner.current.tasks[0].completedAt,0);
  await send('journey','next',{runId,index});
 }
 assert.ok(g.profile.planner.current.completedAt>0);assert.equal(g.profile.planner.completedDays,1);assert.equal(g.xp,0);
 const before=g.profile.planner;
 await send('planner','prepare');assert.deepEqual(g.profile.planner,before);
 const b=expect(await req('account',undefined,other.cookie),200).data;assert.equal(b.profile.planner.current,null);
 await close();await start();
 g=expect(await req('account',undefined,learner.cookie),200).data;
 assert.deepEqual(g.profile.planner,before);assert.equal(g.profile.planner.completedDays,1);
});
