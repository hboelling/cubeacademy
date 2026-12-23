import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {INTRO_TASKS,correctIndices,beginnerView} from '../src/beginner-path.js';
import {inverseSeq} from '../src/cube-rules.js';
const origin='http://127.0.0.1:3000',password='Beginner-test-password-2026';

test('Beginner API: authenticated, replay-validated course and solo proof, strict actions, CAS, isolation and restart',async t=>{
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
 async function register(email){expect(await req('auth/register',{email,displayName:'Beginner Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}
 const learner=await register('beginner-learner@example.invalid'),other=await register('beginner-other@example.invalid');
 const endpoint='game/beginner';let g=learner.data;
 const at=(input,revision=g.revision,actionId=randomUUID(),cookie=learner.cookie)=>req(endpoint,{...input,revision,actionId},cookie);
 const send=async input=>{g=expect(await at(input),200).data;};
 expect(await req(endpoint,{kind:'start',mode:'guided',revision:0,actionId:randomUUID()}),401);
 expect(await at({kind:'start',mode:'guided'}),400);
 for(let i=0;i<INTRO_TASKS.length;i++){
  const task=INTRO_TASKS[i],input={taskId:task.id,...(task.kind==='pick'?{kind:'pick',index:correctIndices(task)[0]}:{kind:'introTurn',move:task.move})};
  if(i===0){
   const revision=g.revision,actionId=randomUUID();
   g=expect(await at(input,revision,actionId),200).data;
   assert.equal(expect(await at(input,revision,actionId),200).data.revision,g.revision);
   expect(await at(input,revision,randomUUID()),409);
  }else await send(input);
  if(i<INTRO_TASKS.length-1)await send({kind:'next',taskId:task.id});
 }
 assert.equal(beginnerView(g.profile.beginner).introDone,true);
 expect(await at({kind:'start',mode:'guided',mix:['R']}),400);
 expect(await at({kind:'start',mode:'guided',player:randomUUID()}),400);
 expect(await at({kind:'start',mode:'solo'}),400);
 await send({kind:'start',mode:'guided'});
 const id=g.profile.beginner.guided.runId,mix=g.profile.beginner.guided.mix;
 const move={kind:'turn',mode:'guided',runId:id,move:'R'};
 expect(await at(move,other.data.revision,randomUUID(),other.cookie),400);
 expect(await at({...move,state:'Bestanden'}),400);
 // Persist a legal intermediate action, reconnect, then solve the actual state.
 await send(move);const saved=g.profile.beginner.guided;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;
 assert.deepEqual(g.profile.beginner.guided,saved);
 for(const m of ["R'",...inverseSeq(mix)]){
  if(g.profile.beginner.guided.state==='Bestanden')break;
  await send({...move,move:m});
 }
 assert.equal(g.profile.beginner.guided.state,'Bestanden');
 await send({kind:'start',mode:'solo'});
 const solo=g.profile.beginner.solo;
 expect(await at({kind:'undo',mode:'solo',runId:solo.runId}),400);
 expect(await at({kind:'hint',mode:'solo',runId:solo.runId}),400);
 expect(await at({kind:'turn',mode:'solo',runId:solo.runId,move:'U',success:true}),400);
 for(const m of inverseSeq(solo.mix)){
  if(g.profile.beginner.solo.state==='Bestanden')break;
  await send({kind:'turn',mode:'solo',runId:solo.runId,move:m});
 }
 assert.equal(beginnerView(g.profile.beginner).done,true);assert.equal(g.xp,0);
 const proof=g.profile.beginner;
 expect(await at({kind:'start',mode:'solo'}),400);
 assert.equal(beginnerView(expect(await req('account',undefined,other.cookie),200).data.profile.beginner).completed,0);
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;assert.deepEqual(g.profile.beginner,proof);
});
