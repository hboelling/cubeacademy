import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {autonomyTrainingView,replayAutonomy} from '../src/autonomy-training.js';
import {transferTask,transferOption} from '../src/transfer-catalog.js';
import {applyMove,SOLVED} from '../src/cube-rules.js';
const origin='http://127.0.0.1:3000',password='Autonomy-test-password-2026';

test('Autonomy API: server-selected levels, actual turns, hints, CAS, restart and isolation',async t=>{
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
 async function register(email){expect(await req('auth/register',{email,displayName:'Autonomy Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}
 const learner=await register('autonomy-learner@example.invalid'),other=await register('autonomy-other@example.invalid');


 let g=learner.data;
 const ep='game/autonomy-training',startInput={kind:'start',scope:'cross'};
 const request=(input,revision=g.revision,actionId=randomUUID(),cookie=learner.cookie)=>req(ep,{...input,revision,actionId},cookie);
 const take=async input=>{g=expect(await request(input),200).data;};
 const view=()=>autonomyTrainingView(g.profile),replay=()=>replayAutonomy(g.profile.autonomyTraining.active);
 const run=()=>g.profile.autonomyTraining.active;
 const act=(kind,extra={})=>take({kind,runId:run().runId,...extra});
 const solve=async()=>{const moves=transferOption(transferTask(run().taskId).reference).moves;for(const move of moves){if(!run())break;await act('turn',{move});}};
 expect(await req(ep,{...startInput,revision:0,actionId:randomUUID()}),401);
 expect(await request({...startInput,level:0}),400);
 expect(await request({...startInput,initial:SOLVED}),400);
 const actionId=randomUUID(),revision=g.revision;
 g=expect(await request(startInput,revision,actionId),200).data;
 assert.equal(expect(await request(startInput,revision,actionId),200).data.revision,g.revision);
 expect(await request(startInput,revision,randomUUID()),409);
 const firstId=run().runId;assert.equal(run().level,2);
 expect(await request({kind:'turn',runId:firstId,move:'R'},other.data.revision,randomUUID(),other.cookie),400);
 expect(await request({kind:'turn',runId:firstId,move:'R',solved:true}),400);
 const initial=replay().initial;
 await act('turn',{move:'U'});const saved=g.profile.autonomyTraining;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;
 assert.deepEqual(g.profile.autonomyTraining,saved);assert.equal(replay().state,applyMove(initial,'U'));
 await act('turn',{move:"U'"});assert.equal(replay().state,initial);
 await solve();assert.equal(view().last.state,'Bestanden');assert.equal(view().skills[0].level,1);
 expect(await request({kind:'turn',runId:firstId,move:'R'}),400);
 await take(startInput);assert.equal(run().level,1);assert.notEqual(replay().initial,initial);
 await act('hint');await act('hint');
 expect(await request({kind:'hint',runId:run().runId}),400);
 const hinted=g.profile.autonomyTraining;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;
 assert.deepEqual(g.profile.autonomyTraining,hinted);assert.equal(replay().hints,2);
 await solve();assert.equal(view().last.state,'Bestanden');assert.equal(view().skills[0].level,2);assert.equal(view().skills[0].proofs,0);
 await take({kind:'start',scope:'full'});assert.equal(run().level,0);assert.equal(run().mix.length,20);
 expect(await request({kind:'hint',runId:run().runId}),400);
 expect(await request({kind:'undo',runId:run().runId}),400);
 await act('stop');assert.equal(view().fullProofs,0);assert.equal(g.xp,0);
 const isolated=expect(await req('account',undefined,other.cookie),200).data.profile;assert.equal(autonomyTrainingView(isolated).mastered,0);assert.equal(isolated.autonomyTraining.active,null);assert.deepEqual(isolated.autonomyTraining.records,{});
 const proof=g.profile.autonomyTraining;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;assert.deepEqual(g.profile.autonomyTraining,proof);
});
