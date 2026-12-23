import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {guideFor} from '../src/independence-guide.js';
import {replayIndependence,independenceStats} from '../src/independence.js';
import {applyMove,SOLVED} from '../src/cube-rules.js';
const origin='http://127.0.0.1:3000',password='Pilot-test-password-2026',admin='pilot-admin@example.invalid',learner='pilot-learner@example.invalid',cohort=[learner,...Array.from({length:4},(_,i)=>'pilot-fixture-'+i+'@example.invalid')];
test('Independence API: server-replayed full solo proof, strict actions, CAS, and restart',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const bootstrap=spawn(process.execPath,['scripts/init-db.mjs'],{env:{...process.env,OBJYDB_URL:mock.url,OBJYDB_DATABASE:'cubeacademy',OBJYDB_SERVICE_USER:'service',OBJYDB_SERVICE_PASSWORD:'service-test',OBJYDB_BOOTSTRAP_USER:'admin',OBJYDB_BOOTSTRAP_PASSWORD:'admin-test',APP_PUBLIC_URL:origin}});let stderr='';bootstrap.stderr.on('data',d=>stderr+=d);assert.equal((await once(bootstrap,'exit'))[0],0,stderr);
 const db=new ObjyClient({url:mock.url,db:'cubeacademy',username:'service',password:'test'}),mail=[],config={enabled:true,origin,secure:false,sessionDays:7,db:'cubeacademy',pilotAdmins:[admin],pilotCohort:cohort};
 let server,url;async function start(){server=await createServer({config,db,mailer:{async send(p){mail.push(p)}}});server.listen(0,'127.0.0.1');await once(server,'listening');url='http://127.0.0.1:'+server.address().port;}
 async function close(){await new Promise(ok=>{server.close(ok);server.closeAllConnections?.();});}
 await start();t.after(close);
 async function req(path,data,cookie){const r=await fetch(url+'/api/v1/'+path,{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json',Origin:origin})},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 const expect=(r,n)=>{assert.equal(r.status,n,JSON.stringify(r.data));return r;};
 async function register(email){expect(await req('auth/register',{email,displayName:'Pilot Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}

 const a=await register(admin),l=await register(learner);
 expect(await req('game/independence',{kind:'start',mode:'solo',scope:'full'}),401);
 let g=l.data;
 const send=async(kind,x={})=>{g=expect(await req('game/independence',{kind,revision:g.revision,actionId:randomUUID(),...x},l.cookie),200).data;};
 await send('start',{scope:'full',mode:'solo'});
 const runId=g.profile.independence.active.runId,old=g.revision,base={kind:'turn',runId,move:'R',revision:old,actionId:randomUUID()};
 expect(await req('game/independence',{...base,xp:9999},l.cookie),400);
 expect(await req('game/independence',{...base,revision:a.data.revision},a.cookie),400);
 expect(await req('game/independence',{...base,runId:randomUUID()},l.cookie),400);
 for(const kind of ['hint','undo','plan'])expect(await req('game/independence',{kind,runId,revision:old,actionId:randomUUID(),...(kind==='plan'?{moves:['R'],predict:false}:{})},l.cookie),400);
 let s=g.profile.independence.active.initial,steps=0;
 for(let i=0;i<30&&s!==SOLVED;i++){
  const path=guideFor(s);
  for(const move of path.moves){
   if(g.profile.independence.active.state==='Bestanden')break;
   const input={kind:'turn',runId,move,revision:g.revision,actionId:randomUUID()};
   g=expect(await req('game/independence',input,l.cookie),200).data;
   if(steps++===0)assert.equal(expect(await req('game/independence',input,l.cookie),200).data.revision,g.revision);
   s=applyMove(s,move);
  }
 }
 assert.equal(s,SOLVED);assert.equal(g.profile.independence.active.state,'Bestanden');assert.equal(g.xp,100);
 expect(await req('game/independence',{...base,revision:old,actionId:randomUUID()},l.cookie),409);
 assert.equal(expect(await req('account',undefined,a.cookie),200).data.xp,0);
 await send('start',{mode:'guided',scope:'f2l'});
 const guidedId=g.profile.independence.active.runId,initial=g.profile.independence.active.initial;
 await send('plan',{runId:guidedId,moves:['U2'],predict:false});
 assert.equal(replayIndependence(g.profile.independence.active).state,initial);
 assert.equal(replayIndependence(g.profile.independence.active).lastPlan.correct,true);
 await send('hint',{runId:guidedId});
 await close();await start();g=expect(await req('account',undefined,l.cookie),200).data;
 assert.equal(g.xp,100);assert.equal(independenceStats(g.profile.independence).proofs,1);
 assert.equal(g.profile.independence.active.runId,guidedId);assert.equal(replayIndependence(g.profile.independence.active).state,initial);
 assert.equal(replayIndependence(g.profile.independence.active).plans,1);
});
