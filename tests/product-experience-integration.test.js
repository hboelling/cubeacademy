import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {emptyProfile} from '../src/progress.js';
const origin='http://127.0.0.1:3000',password='Beginner-test-password-2026';

test('V40 experience API: authenticated choice, voluntary guest import, CAS, restart, reward isolation and foreign account isolation',async t=>{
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

 const endpoint='game/experience';let g=learner.data;
 const summary={completed:['basics'],mastered:['basics'],intro:5,guided:true,solo:true,focus:'Vertiefen'};
 const at=(input,revision=g.revision,actionId=randomUUID(),cookie=learner.cookie)=>req(endpoint,{...input,revision,actionId},cookie);
 expect(await req(endpoint,{kind:'choose',focus:'Anfangen',revision:0,actionId:randomUUID()}),401);
 expect(await at({kind:'choose',focus:'Wettkampf',player:randomUUID()}),400);
 expect(await at({kind:'importGuest',summary,xp:10000}),400);
 const initial=g.revision,id=randomUUID();
 g=expect(await at({kind:'choose',focus:'Anfangen'},initial,id),200).data;
 assert.equal(g.profile.experience.focus,'Anfangen');
 assert.equal(expect(await at({kind:'choose',focus:'Anfangen'},initial,id),200).data.revision,g.revision);
 expect(await at({kind:'choose',focus:'Wettkampf'},initial,randomUUID()),409);
 g=expect(await at({kind:'importGuest',summary}),200).data;
 assert.deepEqual(g.profile.experience.guest.summary,summary);assert.equal(g.profile.experience.focus,'Anfangen');
 assert.equal(g.xp,0);assert.deepEqual(g.profile.completed,[]);assert.deepEqual(g.profile.mastered,[]);assert.equal(g.profile.examPassed,false);
 expect(await req('game/start',{mode:'cross',practice:false,difficulty:12,revision:g.revision,actionId:randomUUID()},learner.cookie),403);
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;
 assert.deepEqual(g.profile.experience.guest.summary,summary);assert.equal(g.xp,0);
 const isolated=expect(await req('account',undefined,other.cookie),200).data;
 assert.deepEqual(isolated.profile.experience,emptyProfile().experience);
 const bad={...summary,solo:true,guided:false};
 expect(await at({kind:'importGuest',summary:bad}),400);
});
