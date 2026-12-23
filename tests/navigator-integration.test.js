import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {navigatorView,replayNavigator} from '../src/navigator.js';
import {solveBeginner} from '../src/beginner-solver.js';
import {applyMove,SOLVED} from '../src/cube-rules.js';
const origin='http://127.0.0.1:3000',password='Navigator-test-password-2026';

test('Navigator API: authenticated full-cube planning, comparison, CAS, isolation and restart',async t=>{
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
 async function register(email){expect(await req('auth/register',{email,displayName:'Navigator Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}
 const learner=await register('navigator-learner@example.invalid'),other=await register('navigator-other@example.invalid');
 const endpoint='game/navigator';let g=learner.data;
 const at=(input,revision=g.revision,actionId=randomUUID(),cookie=learner.cookie)=>req(endpoint,{...input,revision,actionId},cookie);
 const send=async input=>{g=expect(await at(input),200).data;};



 const active=()=>g.profile.navigator.active;
 const view=()=>replayNavigator(active());
 const act=(kind,extra={})=>send({kind,runId:active().runId,...extra});
 const request={kind:'start',track:'beginner'};
 expect(await req(endpoint,{...request,revision:0,actionId:randomUUID()}),401);
 expect(await at({...request,initial:SOLVED}),400);
 expect(await at({...request,player:randomUUID()}),400);
 const actionId=randomUUID(),revision=g.revision;
 g=expect(await at(request,revision,actionId),200).data;
 assert.equal(expect(await at(request,revision,actionId),200).data.revision,g.revision);
 expect(await at({kind:'goal',runId:active().runId,choice:'cross'},revision,randomUUID()),409);
 expect(await at({kind:'goal',runId:active().runId,choice:'cross'},other.data.revision,randomUUID(),other.cookie),400);
 expect(await at({kind:'turn',runId:active().runId,move:'R'}),400);
 await act('goal',{choice:'cross'});
 const initial=view().state;
 await act('compare',{a:['R'],b:['U2']});assert.equal(view().state,initial);
 assert.equal(view().comparison.options[0].state,applyMove(initial,'R'));
 await act('hint');await act('hint');
 expect(await at({kind:'hint',runId:active().runId}),400);
 expect(await at({kind:'turn',runId:active().runId,move:'R',solved:true}),400);
 await act('turn',{move:'R'});
 const saved=g.profile.navigator;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;
 assert.deepEqual(g.profile.navigator,saved);assert.equal(view().state,applyMove(initial,'R'));assert.equal(view().help,2);
 await act('check');assert.equal(view().help,0);
 // Solve the actual arbitrary state, not a supplied initial or a client claim.
 await act('goal',{choice:'solved'});
 for(const move of solveBeginner(view().state).flatMap(p=>p.moves)){if(active().state!=='Aktiv')break;await act('turn',{move});}
 assert.equal(active().state,'Bestanden');assert.equal(view().state,SOLVED);assert.equal(view().independent,false);
 assert.equal(g.profile.navigator.proofs.length,0);assert.ok(g.profile.navigator.completion);
 assert.equal(g.xp,0);assert.deepEqual(g.profile.completed,[]);
 expect(await at({kind:'turn',runId:active().runId,move:'R'}),400);
 assert.equal(navigatorView(expect(await req('account',undefined,other.cookie),200).data.profile).solved,0);
 const proof=g.profile.navigator;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;assert.deepEqual(g.profile.navigator,proof);
});
