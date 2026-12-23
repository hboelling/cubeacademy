import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {workshopView} from '../src/workshop.js';
import {inverse} from '../src/cube-rules.js';
const origin='http://127.0.0.1:3000',password='Workshop-test-password-2026';

test('Workshop API: authenticated stages, hints, replay-based evidence, CAS, isolation and restart',async t=>{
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
 async function register(email){expect(await req('auth/register',{email,displayName:'Workshop Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}
 const learner=await register('workshop-learner@example.invalid'),other=await register('workshop-other@example.invalid');
 const endpoint='game/workshop';let g=learner.data;
 const at=(input,revision=g.revision,actionId=randomUUID(),cookie=learner.cookie)=>req(endpoint,{...input,revision,actionId},cookie);
 const send=async input=>{g=expect(await at(input),200).data;};
 const active=()=>g.profile.workshop.active;
 const view=()=>workshopView(g.profile);
 const act=(kind,extra={})=>send({kind,runId:active().runId,...extra});
 const solve=async()=>{const q=view().replay.task;if(q.phase==='check')await act('answer',{choice:q.answer});else for(const move of q.reference){if(view().replay.finished)break;await act('turn',{move});}assert.equal(view().replay.success,true);};
 expect(await req(endpoint,{kind:'start',revision:0,actionId:randomUUID()}),401);
 expect(await at({kind:'start',lesson:'middle'}),400);
 expect(await at({kind:'start',phase:'transfer'}),400);
 expect(await at({kind:'start',player:randomUUID()}),400);
 const actionId=randomUUID(),revision=g.revision;
 g=expect(await at({kind:'start'},revision,actionId),200).data;
 assert.equal(expect(await at({kind:'start'},revision,actionId),200).data.revision,g.revision);
 expect(await at({kind:'hint',runId:active().runId},revision,randomUUID()),409);
 const foreign={kind:'answer',runId:active().runId,choice:view().replay.task.answer};
 expect(await at(foreign,other.data.revision,randomUUID(),other.cookie),400);
 expect(await at({...foreign,correct:true}),400);
 await act('hint');await solve();assert.equal(g.profile.workshop.items.basics.checked,false);
 await send({kind:'start',lesson:'basics'});assert.equal(active().hint,0);await solve();
 await send({kind:'start',lesson:'basics'});assert.equal(active().phase,'mini');
 const expected=view().replay.task.reference;
 const wrong=expected[0][0]==='R'?'U':'R';await act('turn',{move:wrong});
 const saved=g.profile.workshop;await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;assert.deepEqual(g.profile.workshop,saved);
 expect(await at({kind:'turn',runId:active().runId,move:'bad'}),400);
 expect(await at({kind:'turn',runId:active().runId,move:expected[0],state:'Bestanden'}),400);
 await act('turn',{move:inverse(wrong)});await solve();
 for(let i=0;i<2;i++){await send({kind:'start',lesson:'basics'});assert.equal(active().phase,'transfer');await solve();}
 assert.equal(view().confirmed,1);assert.equal(g.xp,0);assert.deepEqual(g.profile.completed,[]);
 assert.equal(view().rows.find(r=>r.id==='cross').available,true);
 const proof=g.profile.workshop;
 expect(await at({kind:'turn',runId:active().runId,move:'R'}),400);
 assert.equal(workshopView(expect(await req('account',undefined,other.cookie),200).data.profile).confirmed,0);
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;assert.deepEqual(g.profile.workshop,proof);
});
