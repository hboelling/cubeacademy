import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {transferTrainingView,replayTransfer} from '../src/transfer-training.js';
import {goalOrder,transferOption,evaluateTransferOption,transferMet} from '../src/transfer-catalog.js';
import {applyMove,inverse} from '../src/cube-rules.js';
const origin='http://127.0.0.1:3000',password='Transfer-test-password-2026';

test('Transfer API: authenticated diagnosis, pattern validation, legal alternatives, CAS, isolation and restart',async t=>{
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
 async function register(email){expect(await req('auth/register',{email,displayName:'Transfer Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}
 const learner=await register('transfer-learner@example.invalid'),other=await register('transfer-other@example.invalid');
 const endpoint='game/transfer-training';let g=learner.data;
 const at=(input,revision=g.revision,actionId=randomUUID(),cookie=learner.cookie)=>req(endpoint,{...input,revision,actionId},cookie);
 const send=async input=>{g=expect(await at(input),200).data;};


 const active=()=>g.profile.transferTraining.active;
 const view=()=>replayTransfer(active());
 const act=(kind,extra={})=>send({kind,runId:active().runId,...extra});
 const identify=()=>act('goal',{choice:view().task.goal});
 const choose=()=>act('pattern',{choice:view().task.reference});
 const solve=async()=>{for(const move of transferOption(view().chosen).moves){if(view().finished)break;await act('turn',{move});}assert.ok(view().success);};
 const request={kind:'start',track:'beginner'};
 expect(await req(endpoint,{...request,revision:0,actionId:randomUUID()}),401);
 expect(await at({...request,taskId:'beginner-cross-0'}),400);
 expect(await at({...request,goal:'cross'}),400);
 expect(await at({...request,player:randomUUID()}),400);
 const actionId=randomUUID(),revision=g.revision;
 g=expect(await at(request,revision,actionId),200).data;
 assert.equal(expect(await at(request,revision,actionId),200).data.revision,g.revision);
 expect(await at({kind:'goal',runId:active().runId,choice:view().task.goal},revision,randomUUID()),409);
 expect(await at({kind:'goal',runId:active().runId,choice:view().task.goal},other.data.revision,randomUUID(),other.cookie),400);
 expect(await at({kind:'turn',runId:active().runId,move:'R'}),400);
 const first=view().task;
 const wrongGoal=goalOrder(first.track).find(x=>x!==first.goal);
 await act('goal',{choice:wrongGoal});await identify();
 const wrong=first.options.find(id=>!evaluateTransferOption(first,id).success);
 await act('pattern',{choice:wrong});assert.equal(view().phase,'pattern');assert.equal(view().state,first.initial);
 await act('hint');await choose();await solve();assert.equal(view().independent,false);
 await send(request);assert.notEqual(view().task.id,first.id);assert.equal(view().task.goal,first.goal);
 await identify();await choose();
 const initial=view().state,goal=view().task.goal;
 const m=['R','U','F','D','L','B'].find(m=>!transferMet(goal,applyMove(initial,m)));
 await act('turn',{move:m});
 const saved=g.profile.transferTraining;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;assert.deepEqual(g.profile.transferTraining,saved);assert.equal(view().state,applyMove(initial,m));
 expect(await at({kind:'turn',runId:active().runId,move:'M'}),400);expect(await at({kind:'turn',runId:active().runId,move:inverse(m),solved:true}),400);
 await act('turn',{move:inverse(m)});await solve();assert.equal(view().independent,true);
 assert.equal(transferTrainingView(g.profile).independent,1);
 await send(request);await identify();await choose();await solve();assert.equal(transferTrainingView(g.profile).confirmed,1);
 assert.equal(g.xp,0);assert.deepEqual(g.profile.completed,[]);
 expect(await at({kind:'turn',runId:active().runId,move:'R'}),400);
 assert.equal(transferTrainingView(expect(await req('account',undefined,other.cookie),200).data.profile).independent,0);
 const proof=g.profile.transferTraining;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;assert.deepEqual(g.profile.transferTraining,proof);
});
