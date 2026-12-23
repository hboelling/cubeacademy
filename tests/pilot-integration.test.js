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
import {preQuestions,postQuestions,pilotAction,emptyPilot} from '../src/pilot.js';
import {faces,applyMove,SOLVED,inverseSeq} from '../src/cube-rules.js';
const origin='http://127.0.0.1:3000',password='Pilot-test-password-2026',admin='pilot-admin@example.invalid',learner='pilot-learner@example.invalid',cohort=[learner,...Array.from({length:4},(_,i)=>'pilot-fixture-'+i+'@example.invalid')];
const moves=faces.flatMap(f=>['',"'",'2'].map(s=>f+s)),correct=q=>q.choices?q.correct:moves.find(m=>applyMove(q.initial,m)===SOLVED);
test('pilot API: authenticated CAS actions, protected aggregate, opt-in and withdrawal across restart',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const bootstrap=spawn(process.execPath,['scripts/init-db.mjs'],{env:{...process.env,OBJYDB_URL:mock.url,OBJYDB_DATABASE:'cubeacademy',OBJYDB_SERVICE_USER:'service',OBJYDB_SERVICE_PASSWORD:'service-test',OBJYDB_BOOTSTRAP_USER:'admin',OBJYDB_BOOTSTRAP_PASSWORD:'admin-test',APP_PUBLIC_URL:origin}});let stderr='';bootstrap.stderr.on('data',d=>stderr+=d);assert.equal((await once(bootstrap,'exit'))[0],0,stderr);
 const db=new ObjyClient({url:mock.url,db:'cubeacademy',username:'service',password:'test'}),mail=[],config={enabled:true,origin,secure:false,sessionDays:7,db:'cubeacademy',pilotAdmins:[admin],pilotCohort:cohort};
 let server,url;async function start(){server=await createServer({config,db,mailer:{async send(p){mail.push(p)}}});server.listen(0,'127.0.0.1');await once(server,'listening');url='http://127.0.0.1:'+server.address().port;}
 async function close(){await new Promise(ok=>{server.close(ok);server.closeAllConnections?.();});}
 await start();t.after(close);
 async function req(path,data,cookie){const r=await fetch(url+'/api/v1/'+path,{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json',Origin:origin})},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 const expect=(r,n)=>{assert.equal(r.status,n,JSON.stringify(r.data));return r;};
 async function register(email){expect(await req('auth/register',{email,displayName:'Pilot Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}
 const a=await register(admin),l=await register(learner);assert.equal(a.data.account.pilotAdmin,true);assert.equal(l.data.account.pilotAdmin,false);
 expect(await req('pilot/report',undefined),401);expect(await req('pilot/report',undefined,l.cookie),403);
 let g=l.data;async function action(kind,x={}){g=expect(await req('game/pilot',{kind,runId:g.profile.pilot.run?.id,revision:g.revision,actionId:randomUUID(),...x},l.cookie),200).data;}
 await action('start',{beginner:true});const old=g.revision,runId=g.profile.pilot.run.id;await action('answer',{phase:'pre',index:0,answer:correct(preQuestions[0]),score:6});
 expect(await req('game/pilot',{kind:'answer',phase:'pre',index:1,answer:correct(preQuestions[1]),runId,revision:old,actionId:randomUUID()},l.cookie),409);
 for(let i=1;i<6;i++)await action('answer',{phase:'pre',index:i,answer:correct(preQuestions[i])});
 await action('postStart');for(let i=0;i<6;i++)await action('answer',{phase:'post',index:i,answer:correct(postQuestions[i])});await action('challenge');
 for(const m of inverseSeq(g.profile.pilot.run.challenge.base))await action('turn',{index:g.profile.pilot.run.challenge.history.length,move:m});
 assert.equal(g.profile.pilot.run.challenge.state,'Gelöst');assert.equal(g.xp,0);assert.equal(g.run,null);
 await action('share',{enabled:true});
 for(const email of cohort.slice(1)){const id=emailId(email);const pilot=pilotAction({...emptyPilot(),share:true},{kind:'start',beginner:true},{makeId:randomUUID,now:1});await db.create('playerProgress',{_id:id,name:'Test Fixture',player:id,profile:{...emptyProfile(),pilot},revision:0,run:null,updatedAt:1});}
 const report=expect(await req('pilot/report',undefined,a.cookie),200).data;assert.equal(report.participants,5);assert.equal(report.paired,null);assert.ok(!JSON.stringify(report).includes(learner));assert.ok(!JSON.stringify(report).includes(runId));
 await close();await start();g=expect(await req('account',undefined,l.cookie),200).data;assert.equal(g.profile.pilot.run.id,runId);assert.equal(g.profile.pilot.run.challenge.state,'Gelöst');await action('share',{enabled:false});assert.equal(expect(await req('pilot/report',undefined,a.cookie),200).data.state,'ZuWenigDaten');
 await action('reset');assert.deepEqual(g.profile.pilot,emptyPilot());assert.equal(g.xp,0);
});
