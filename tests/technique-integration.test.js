import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {emailId} from '../backend/auth.mjs';
import {createServer} from '../server.mjs';
import {emptyProfile} from '../src/progress.js';
import {techniqueTasks} from '../src/technique.js';
import {faces,applyMove,SOLVED,inverseSeq} from '../src/cube-rules.js';
const origin='http://127.0.0.1:3000',password='Pilot-test-password-2026',admin='pilot-admin@example.invalid',learner='pilot-learner@example.invalid',cohort=[learner,...Array.from({length:4},(_,i)=>'pilot-fixture-'+i+'@example.invalid')];
const moves=faces.flatMap(f=>['',"'",'2'].map(s=>f+s)),correct=q=>q.choices?q.correct:moves.find(m=>applyMove(q.initial,m)===SOLVED);
test('technique API: authenticated CAS actions, per-player rewards and restart persistence',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const bootstrap=spawn(process.execPath,['scripts/init-db.mjs'],{env:{...process.env,OBJYDB_URL:mock.url,OBJYDB_DATABASE:'cubeacademy',OBJYDB_SERVICE_USER:'service',OBJYDB_SERVICE_PASSWORD:'service-test',OBJYDB_BOOTSTRAP_USER:'admin',OBJYDB_BOOTSTRAP_PASSWORD:'admin-test',APP_PUBLIC_URL:origin}});let stderr='';bootstrap.stderr.on('data',d=>stderr+=d);assert.equal((await once(bootstrap,'exit'))[0],0,stderr);
 const db=new ObjyClient({url:mock.url,db:'cubeacademy',username:'service',password:'test'}),mail=[],config={enabled:true,origin,secure:false,sessionDays:7,db:'cubeacademy',pilotAdmins:[admin],pilotCohort:cohort};
 let server,url;async function start(){server=await createServer({config,db,mailer:{async send(p){mail.push(p)}}});server.listen(0,'127.0.0.1');await once(server,'listening');url='http://127.0.0.1:'+server.address().port;}
 async function close(){await new Promise(ok=>{server.close(ok);server.closeAllConnections?.();});}
 await start();t.after(close);
 async function req(path,data,cookie){const r=await fetch(url+'/api/v1/'+path,{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json',Origin:origin})},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 const expect=(r,n)=>{assert.equal(r.status,n,JSON.stringify(r.data));return r;};
 async function register(email){expect(await req('auth/register',{email,displayName:'Pilot Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}
 const a=await register(admin),l=await register(learner),q=techniqueTasks[0];
 expect(await req('game/technique',{kind:'start',taskId:q.id}),401);
 let g=l.data;
 const action=async(kind,x={})=>{g=expect(await req('game/technique',{kind,revision:g.revision,actionId:randomUUID(),...x},l.cookie),200).data;};
 await action('start',{taskId:q.id});const old=g.revision,runId=g.profile.technique.active.runId;
 expect(await req('game/technique',{kind:'answer',runId:randomUUID(),revision:g.revision,actionId:randomUUID(),choice:q.answer},l.cookie),400);
 await action('answer',{runId,choice:q.options.find(x=>x!==q.answer),xp:9999});assert.equal(g.xp,0);
 expect(await req('game/technique',{kind:'start',taskId:q.id,revision:old,actionId:randomUUID()},l.cookie),409);
 await action('start',{taskId:q.id});const input={kind:'answer',runId:g.profile.technique.active.runId,choice:q.answer,revision:g.revision,actionId:randomUUID()};
 g=expect(await req('game/technique',input,l.cookie),200).data;assert.equal(g.xp,10);assert.equal(expect(await req('game/technique',input,l.cookie),200).data.xp,10);
 assert.equal(expect(await req('account',undefined,a.cookie),200).data.xp,0);
 await close();await start();g=expect(await req('account',undefined,l.cookie),200).data;assert.equal(g.xp,10);assert.equal(g.profile.technique.items[q.id].correct,1);assert.equal(g.profile.technique.items[q.id].wrong,1);
});
