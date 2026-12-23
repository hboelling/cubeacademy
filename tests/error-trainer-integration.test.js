import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {drillFor} from '../src/error-catalog.js';
const origin='http://127.0.0.1:3000',password='Trainer-test-password-2026',admin='trainer-other@example.invalid',learner='trainer-learner@example.invalid';
test('V23 error trainer API: server-selected variants, auth, CAS, replay protection, isolation and persistence',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const bootstrap=spawn(process.execPath,['scripts/init-db.mjs'],{env:{...process.env,OBJYDB_URL:mock.url,OBJYDB_DATABASE:'cubeacademy',OBJYDB_SERVICE_USER:'service',OBJYDB_SERVICE_PASSWORD:'service-test',OBJYDB_BOOTSTRAP_USER:'admin',OBJYDB_BOOTSTRAP_PASSWORD:'admin-test',APP_PUBLIC_URL:origin}});let stderr='';bootstrap.stderr.on('data',d=>stderr+=d);assert.equal((await once(bootstrap,'exit'))[0],0,stderr);
 const db=new ObjyClient({url:mock.url,db:'cubeacademy',username:'service',password:'test'}),mail=[],config={enabled:true,origin,secure:false,sessionDays:7,db:'cubeacademy'};
 let server,url;async function start(){server=await createServer({config,db,mailer:{async send(p){mail.push(p)}}});server.listen(0,'127.0.0.1');await once(server,'listening');url='http://127.0.0.1:'+server.address().port;}
 async function close(){await new Promise(ok=>{server.close(ok);server.closeAllConnections?.();});}
 await start();t.after(close);
 async function req(path,data,cookie){const r=await fetch(url+'/api/v1/'+path,{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json',Origin:origin})},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 const expect=(r,n)=>{assert.equal(r.status,n,JSON.stringify(r.data));return r;};
 async function register(email){expect(await req('auth/register',{email,displayName:'Trainer Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}

 const a=await register(admin),l=await register(learner);
 expect(await req('game/error-trainer',{kind:'start'},undefined),401);
 const badOrigin=await fetch(url+'/api/v1/game/error-trainer',{method:'POST',headers:{Cookie:l.cookie,Origin:'https://example.invalid','Content-Type':'application/json'},body:JSON.stringify({kind:'start',revision:l.data.revision,actionId:randomUUID()})});assert.equal(badOrigin.status,403);
 const large=await fetch(url+'/api/v1/game/error-trainer',{method:'POST',headers:{Cookie:l.cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({kind:'start',group:'x'.repeat(17000)})});assert.equal(large.status,413);
 let g=l.data;
 const action=async(kind,x={})=>{g=expect(await req('game/error-trainer',{kind,revision:g.revision,actionId:randomUUID(),...x},l.cookie),200).data;};
 const q=()=>drillFor(g.profile.errorTrainer.active.group,g.profile.errorTrainer.active.variant),id=()=>g.profile.errorTrainer.active.runId;
 await action('start',{group:'basics:direction'});const old=g.revision,firstRun=id(),firstVariant=q().variant;
 expect(await req('game/error-trainer',{kind:'answer',runId:id(),choice:q().answer,xp:500,revision:g.revision,actionId:randomUUID()},l.cookie),400);
 expect(await req('game/error-trainer',{kind:'answer',runId:randomUUID(),choice:q().answer,revision:g.revision,actionId:randomUUID()},l.cookie),400);
 expect(await req('game/error-trainer',{kind:'answer',runId:id(),choice:q().answer,revision:a.data.revision,actionId:randomUUID()},a.cookie),400);
 await action('hint',{runId:id()});await action('answer',{runId:id(),choice:q().answer});assert.equal(g.xp,0);
 expect(await req('game/error-trainer',{kind:'start',revision:old,actionId:randomUUID()},l.cookie),409);
 await action('start',{group:'basics:direction'});assert.notEqual(id(),firstRun);assert.notEqual(q().variant,firstVariant);const v=q().variant;
 await action('answer',{runId:id(),choice:q().answer});assert.equal(g.xp,0);
 await action('start',{group:'basics:direction'});assert.notEqual(q().variant,v);
 const input={kind:'answer',runId:id(),choice:q().answer,revision:g.revision,actionId:randomUUID()};
 const race=await Promise.all([req('game/error-trainer',input,l.cookie),req('game/error-trainer',input,l.cookie)]);
 assert.ok(race.every(r=>r.status===200));g=race[0].data;assert.equal(g.xp,10);assert.equal(race[1].data.xp,10);
 assert.equal(expect(await req('account',undefined,a.cookie),200).data.xp,0);
 await close();await start();g=expect(await req('account',undefined,l.cookie),200).data;assert.equal(g.xp,10);assert.equal(g.profile.errorTrainer.items['basics:direction'].variants.length,2);
 // A real guided opposite turn reopens the evidence, without deleting earned XP.
 g=expect(await req('game/start',{mode:'basics',practice:false,revision:g.revision,actionId:randomUUID()},l.cookie),200).data;
 g=expect(await req('game/action',{kind:'turn',move:'R',runId:g.run.id,revision:g.revision,actionId:randomUUID()},l.cookie),200).data;
 assert.equal(g.profile.errorTrainer.direction.basics,1);assert.equal(g.xp,10);
});
