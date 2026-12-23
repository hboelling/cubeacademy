import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {algorithmTrainingView,replayAlgorithm} from '../src/algorithm-training.js';
import {applyMove} from '../src/cube-rules.js';
const origin='http://127.0.0.1:3000',password='Algorithm-test-password-2026';

test('Algorithm API: authenticated staged training, hints, replay, CAS, isolation and restart',async t=>{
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
 async function register(email){expect(await req('auth/register',{email,displayName:'Algorithm Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}
 const learner=await register('algorithm-learner@example.invalid'),other=await register('algorithm-other@example.invalid');
 const endpoint='game/algorithm-training';let g=learner.data;
 const at=(input,revision=g.revision,actionId=randomUUID(),cookie=learner.cookie)=>req(endpoint,{...input,revision,actionId},cookie);
 const send=async input=>{g=expect(await at(input),200).data;};

 const active=()=>g.profile.algorithmTraining.active;
 const view=()=>algorithmTrainingView(g.profile);
 const act=(kind,extra={})=>send({kind,runId:active().runId,...extra});
 const lesson='course-first';
 const startGroup=()=>send({kind:'start',caseId:lesson,groupIndex:0});
 const solve=async()=>{for(const move of replayAlgorithm(active()).seq.moves.slice(active().history.length))await act('turn',{move});assert.ok(view().replay.done);};
 expect(await req(endpoint,{kind:'start',revision:0,actionId:randomUUID()}),401);
 expect(await at({kind:'start',caseId:lesson,groupIndex:null}),400);
 expect(await at({kind:'start',caseId:lesson,groupIndex:0,level:3}),400);
 expect(await at({kind:'start',caseId:lesson,groupIndex:0,player:other.data.player?._id||randomUUID()}),400);
 const actionId=randomUUID(),revision=g.revision,request={kind:'start',caseId:lesson,groupIndex:0};
 g=expect(await at(request,revision,actionId),200).data;
 assert.equal(expect(await at(request,revision,actionId),200).data.revision,g.revision);
 expect(await at({kind:'turn',runId:active().runId,move:'R'},revision,randomUUID()),409);
 expect(await at({kind:'turn',runId:active().runId,move:'R'},other.data.revision,randomUUID(),other.cookie),400);
 expect(await at({kind:'turn',runId:active().runId,move:'R',solved:true}),400);
 expect(await at({kind:'turn',runId:active().runId,move:'M'}),400);
 await act('turn',{move:'R'});
 const saved=g.profile.algorithmTraining;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;assert.deepEqual(g.profile.algorithmTraining,saved);await solve();
 await startGroup();assert.equal(active().mode,'recall');await act('hint');await solve();
 assert.equal(g.profile.algorithmTraining.items[lesson].groups[0].level,0);
 await startGroup();await solve();await startGroup();const initial=view().replay.state;await act('turn',{move:'U'});assert.equal(view().replay.wrong,true);assert.equal(view().replay.state,applyMove(initial,'U'));
 for(const mode of ['guided','recall','memory']){await startGroup();assert.equal(active().mode,mode);await solve();}
 assert.equal(view().groups,1);await send({kind:'start',caseId:lesson,groupIndex:null});assert.equal(active().mode,'chain');expect(await at({kind:'hint',runId:active().runId}),400);await solve();
 assert.equal(view().chains,1);assert.equal(g.xp,0);assert.deepEqual(g.profile.completed,[]);
 expect(await at({kind:'turn',runId:active().runId,move:'R'}),400);
 assert.equal(algorithmTrainingView(expect(await req('account',undefined,other.cookie),200).data.profile).chains,0);
 const proof=g.profile.algorithmTraining;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;assert.deepEqual(g.profile.algorithmTraining,proof);
});
