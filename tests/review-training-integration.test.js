import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {replayNavigator} from '../src/navigator.js';
import {reviewTrainingView,REVIEW_DAY} from '../src/review-training.js';
import {transferTask,transferOption} from '../src/transfer-catalog.js';
import {solveBeginner} from '../src/beginner-solver.js';
import {applyMove,SOLVED} from '../src/cube-rules.js';
const origin='http://127.0.0.1:3000',password='Review-test-password-2026';

test('Review API: authoritative observations, paired evidence, CAS, restart and isolation',async t=>{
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
 async function register(email){expect(await req('auth/register',{email,displayName:'Review Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}
 const learner=await register('review-learner@example.invalid'),other=await register('review-other@example.invalid');
 const endpoint='game/navigator';let g=learner.data;
 const at=(input,revision=g.revision,actionId=randomUUID(),cookie=learner.cookie)=>req(endpoint,{...input,revision,actionId},cookie);
 const send=async input=>{g=expect(await at(input),200).data;};




 await send({kind:'start',track:'beginner'});
 const sourceId=g.profile.navigator.active.runId,initial=g.profile.navigator.active.initial;
 await send({kind:'goal',runId:sourceId,choice:'cross'});
 await send({kind:'turn',runId:sourceId,move:'R'});
 await send({kind:'turn',runId:sourceId,move:"R'"});
 await send({kind:'check',runId:sourceId});

 const ep='game/review-training',startInput={kind:'start',key:'beginner:cross'};
 const request=(input,revision=g.revision,actionId=randomUUID(),cookie=learner.cookie)=>req(ep,{...input,revision,actionId},cookie);
 const take=async input=>{g=expect(await request(input),200).data;};
 const view=()=>reviewTrainingView(g.profile);
 expect(await req(ep,{...startInput,revision:0,actionId:randomUUID()}),401);
 expect(await request({...startInput,initial:SOLVED}),400);
 expect(await request(startInput,other.data.revision,randomUUID(),other.cookie),400);
 assert.equal(view().personal,1);assert.equal(view().due,1);
 const actionId=randomUUID(),revision=g.revision;
 g=expect(await request(startInput,revision,actionId),200).data;
 assert.equal(expect(await request(startInput,revision,actionId),200).data.revision,g.revision);
 expect(await request(startInput,revision,randomUUID()),409);
 const runId=g.profile.reviewTraining.active.runId;
 assert.equal(view().replay.initial,initial);
 const act=(kind,extra={})=>take({kind,runId:g.profile.reviewTraining.active.runId,...extra});
 expect(await request({kind:'turn',runId,move:'R',done:true}),400);
 expect(await request({kind:'turn',runId:randomUUID(),move:'R'}),400);
 await act('turn',{move:'R'});
 const saved=g.profile.reviewTraining;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;
 assert.deepEqual(g.profile.reviewTraining,saved);assert.equal(view().replay.state,applyMove(initial,'R'));
 await act('turn',{move:"R'"});
 for(const move of solveBeginner(view().replay.state).flatMap(p=>p.moves)){if(!g.profile.reviewTraining.active)break;await act('turn',{move});}
 assert.equal(view().rows[0].phase,'transfer');assert.equal(view().confirmed,0);
 await take(startInput);const a=g.profile.reviewTraining.active;
 assert.equal(a.fresh,true);assert.notEqual(view().replay.initial,initial);
 for(const move of transferOption(transferTask(a.taskId).reference).moves){if(!g.profile.reviewTraining.active)break;await act('turn',{move});}
 assert.equal(view().confirmed,1);assert.equal(view().rows[0].interval,1);assert.ok(view().rows[0].dueAt>Date.now());assert.ok(view().rows[0].dueAt<=Date.now()+REVIEW_DAY);assert.equal(g.xp,0);
 expect(await request(startInput),400);
 assert.equal(reviewTrainingView(expect(await req('account',undefined,other.cookie),200).data.profile).confirmed,0);
 assert.equal(replayNavigator(g.profile.navigator.active).state,initial);
 const proof=g.profile.reviewTraining;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;assert.deepEqual(g.profile.reviewTraining,proof);
});
