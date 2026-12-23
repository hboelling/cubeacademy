import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {solutionDialogView,replaySolutionDialog,dialogPieces} from '../src/solution-dialog.js';
import {transferTask,transferOption} from '../src/transfer-catalog.js';
import {applyMove,SOLVED} from '../src/cube-rules.js';
const origin='http://127.0.0.1:3000',password='Dialogue-test-password-2026';

test('Solution dialogue API: authoritative questions, plans, event replay, CAS, restart and isolation',async t=>{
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
 async function register(email){expect(await req('auth/register',{email,displayName:'Dialogue Test',password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}
 const learner=await register('dialogue-learner@example.invalid'),other=await register('dialogue-other@example.invalid');

 let g=learner.data;
 const ep='game/solution-dialog',startInput={kind:'start',mode:'practice',goal:'cross'};
 const request=(input,revision=g.revision,actionId=randomUUID(),cookie=learner.cookie)=>req(ep,{...input,revision,actionId},cookie);
 const take=async input=>{g=expect(await request(input),200).data;};
 const view=()=>solutionDialogView(g.profile),replay=()=>replaySolutionDialog(g.profile.solutionDialog.active);
 expect(await req(ep,{...startInput,revision:0,actionId:randomUUID()}),401);
 expect(await request({...startInput,initial:SOLVED}),400);
 const actionId=randomUUID(),revision=g.revision;
 g=expect(await request(startInput,revision,actionId),200).data;
 assert.equal(expect(await request(startInput,revision,actionId),200).data.revision,g.revision);
 expect(await request(startInput,revision,randomUUID()),409);
 const runId=g.profile.solutionDialog.active.runId,initial=replay().state;
 const act=(kind,extra={})=>take({kind,runId,...extra});
 expect(await request({kind:'goal',runId,choice:'cross'},other.data.revision,randomUUID(),other.cookie),400);
 expect(await request({kind:'goal',runId,choice:'cross',correct:true}),400);
 expect(await request({kind:'apply',runId}),400);
 await act('goal',{choice:'cross'});
 await act('piece',{choice:dialogPieces(replay().state,'cross').find(p=>p.correct).key});
 const moves=transferOption(transferTask(g.profile.solutionDialog.active.taskId).reference).moves;
 expect(await request({kind:'plan',runId,moves,score:100}),400);
 await act('plan',{moves});assert.equal(replay().state,initial);
 expect(await request({kind:'apply',runId}),400);
 const saved=g.profile.solutionDialog;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;
 assert.deepEqual(g.profile.solutionDialog,saved);assert.equal(replay().phase,'position');assert.equal(replay().state,initial);
 await act('position',{choice:replay().evaluation.position});
 await act('effect',{choice:replay().evaluation.effect});assert.equal(replay().phase,'result');assert.equal(replay().state,initial);
 const mid=g.profile.solutionDialog;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;
 assert.deepEqual(g.profile.solutionDialog,mid);assert.equal(replay().phase,'result');
 await act('apply');assert.ok(replay().done);assert.equal(replay().state,moves.reduce(applyMove,initial));assert.equal(view().evidence,1);assert.equal(g.xp,0);
 expect(await request({kind:'apply',runId}),400);
 const isolated=expect(await req('account',undefined,other.cookie),200).data.profile;assert.equal(solutionDialogView(isolated).evidence,0);assert.equal(isolated.solutionDialog.active,null);
 const proof=g.profile.solutionDialog;
 await close();await start();g=expect(await req('account',undefined,learner.cookie),200).data;assert.deepEqual(g.profile.solutionDialog,proof);
});
