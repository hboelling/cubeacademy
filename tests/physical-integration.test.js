import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {createExercise} from '../src/course.js';
import {questionFor} from '../src/quiz.js';
import {recognizeTurn,faceOf} from '../src/live-check.js';
import {stateFromMoves,SOLVED,applyMove,inverse} from '../src/cube-rules.js';
const emailA='academy-a@example.invalid',emailB='academy-b@example.invalid',password='Academy-Testpasswort-123',password2='Academy-Neues-Testpasswort-456';
const origin='http://127.0.0.1:3000';
const dbName='cubeacademy';
function runBootstrap(mock){
 return new Promise((ok,fail)=>{
  const p=spawn(process.execPath,['scripts/init-db.mjs'],{env:{...process.env,OBJYDB_URL:mock.url,OBJYDB_DATABASE:dbName,OBJYDB_SERVICE_USER:'service',OBJYDB_SERVICE_PASSWORD:'service-test',OBJYDB_BOOTSTRAP_USER:'admin',OBJYDB_BOOTSTRAP_PASSWORD:'admin-test',APP_PUBLIC_URL:origin}});
  let log='';p.stdout.on('data',d=>log+=d);p.stderr.on('data',d=>log+=d);p.on('exit',code=>code===0?ok(log):fail(Error(log)));
 });
}
async function start(db,mailer){const config={enabled:true,origin,secure:false,sessionDays:7,db:dbName};const server=await createServer({config,db,mailer});server.listen(0,'127.0.0.1');await once(server,'listening');return {url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(ok=>{server.close(ok);server.closeAllConnections?.();})};}
const req=async(url,path,{data,cookie,originHeader=origin}={})=>{
 const r=await fetch(url+'/api/v1/'+path,{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json',Origin:originHeader})},body:data===undefined?undefined:JSON.stringify(data)});
 return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],fullCookie:r.headers.get('set-cookie')};
};
function expect(r,code){assert.equal(r.status,code,JSON.stringify(r.data));return r;}
import {solveBeginner} from '../src/beginner-solver.js';
import {sessionState,flatMoves} from '../src/physical-session.js';
test('Physical guide stores only legal validated plans and CAS cursor, persists across servers and isolates users',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());await runBootstrap(mock);
 const db=new ObjyClient({url:mock.url,db:dbName,username:'service',password:'test'}),mail=[];const mailer={async send(p){mail.push(p)}};
 const appA=await start(db,mailer),appB=await start(db,mailer);t.after(()=>Promise.all([appA.close(),appB.close()]));
 const post=(path,data,cookie,app=appA)=>req(app.url,path,{data,cookie});
 async function login(email){expect(await post('auth/register',{email,displayName:'Physischer Würfel',password}),202);expect(await post('auth/confirm',{token:mail.at(-1).token}),200);return expect(await post('auth/login',{email,password}),200).cookie;}
 const a=await login('physical-a@example.invalid'),b=await login('physical-b@example.invalid');
 expect(await req(appA.url,'physical'),401);assert.equal(expect(await req(appA.url,'physical',{cookie:a}),200).data.session,null);
 const initial=stateFromMoves(['R','U','F']),phases=solveBeginner(initial),input={initial,phases,revision:0,actionId:randomUUID()};
 expect(await post('physical/start',{...input,initial:'U'.repeat(54)},a),400);
 expect(await post('physical/start',{...input,phases:phases.map(p=>({...p,moves:[]}))},a),400);
 let result=expect(await post('physical/start',input,a),200).data;assert.equal(result.session.cursor,0);assert.equal(result.revision,1);
 assert.equal(expect(await req(appB.url,'physical',{cookie:b}),200).data.session,null);
 const step={direction:1,cursor:0,revision:1,actionId:randomUUID()};const res=await Promise.all([post('physical/step',step,a,appA),post('physical/step',{...step,actionId:randomUUID()},a,appB)]);assert.deepEqual(res.map(r=>r.status).sort(),[200,409]);
 result=expect(await req(appB.url,'physical',{cookie:a}),200).data;assert.equal(result.session.cursor,1);assert.equal(result.revision,2);assert.equal(sessionState(result.session),flatMoves(result.session).slice(0,1).reduce((s,m)=>{return stateFromMoves(['R','U','F',m])},initial));
 const winning=res[0].status===200?step:null;if(winning)assert.equal(expect(await post('physical/step',winning,a,appB),200).data.session.cursor,1);
 result=expect(await post('physical/step',{direction:-1,cursor:1,revision:2,actionId:randomUUID()},a,appB),200).data;assert.equal(sessionState(result.session),initial);
 const expected=flatMoves(result.session)[0],wrong=expected[0]==='R'?'F':'R';
 function scan(base,target,actual){const observations=[],after=applyMove(base,actual);for(let i=0;i<6;i++){const r=recognizeTurn(base,target,observations);if(r.kind!=='collect')break;observations.push({face:r.requestFace,stickers:faceOf(after,r.requestFace)});}return observations;}
 const check={cursor:0,revision:result.revision,actionId:randomUUID(),observations:scan(initial,expected,wrong)};
 expect(await post('physical/check',{...check,observations:[]},a),400);
 expect(await post('physical/check',check,b),409);
 result=expect(await post('physical/check',check,a),200).data;assert.equal(result.session.cursor,0);assert.equal(result.session.live.pending.move,wrong);
 assert.equal(expect(await post('physical/check',check,a,appB),200).data.session.live.mistakes,1);
 expect(await post('physical/step',{direction:1,cursor:0,revision:result.revision,actionId:randomUUID()},a),409);
 expect(await post('physical/check',{...check,actionId:randomUUID()},a,appB),409);
 result=expect(await post('physical/check',{cursor:0,revision:result.revision,actionId:randomUUID(),observations:scan(applyMove(initial,wrong),inverse(wrong),inverse(wrong))},a,appB),200).data;assert.equal(result.session.live.recovered,1);assert.equal(result.session.cursor,0);
 result=expect(await post('physical/check',{cursor:0,revision:result.revision,actionId:randomUUID(),observations:scan(initial,expected,expected)},a),200).data;assert.equal(result.session.cursor,1);assert.equal(result.session.live.verified,1);assert.equal(result.session.live.ar.streak,1);
 for(let i=1;i<6;i++){const state=sessionState(result.session),move=flatMoves(result.session)[result.session.cursor];assert.ok(move);result=expect(await post('physical/check',{cursor:result.session.cursor,revision:result.revision,actionId:randomUUID(),observations:scan(state,move,move)},a,i%2?appB:appA),200).data;}
 assert.equal(result.session.live.ar.streak,6);assert.equal(result.session.live.ar.bestStreak,6);
 assert.equal(expect(await req(appB.url,'physical',{cookie:a}),200).data.session.live.ar.streak,6);
 result=expect(await post('physical/step',{direction:-1,cursor:result.session.cursor,revision:result.revision,actionId:randomUUID()},a),200).data;assert.equal(result.session.live.ar.streak,0);assert.equal(result.session.live.ar.bestStreak,6);
 const beforeVoice=result.session.cursor,voiceRevision=result.revision,voice={version:1,rate:.8,autoExplain:false};
 expect(await post('physical/voice',{voice:{...voice,rate:8},revision:voiceRevision,actionId:randomUUID()},a),400);
 expect(await post('physical/voice',{voice,revision:voiceRevision,actionId:randomUUID()},b),409);
 const voiceAction={voice,revision:voiceRevision,actionId:randomUUID()};
 result=expect(await post('physical/voice',voiceAction,a),200).data;assert.equal(result.session.cursor,beforeVoice);assert.deepEqual(result.session.voice,voice);
 assert.equal(expect(await post('physical/voice',voiceAction,a,appB),200).data.revision,result.revision);
 expect(await post('physical/voice',{...voiceAction,actionId:randomUUID()},a,appB),409);
 assert.deepEqual(expect(await req(appB.url,'physical',{cookie:a}),200).data.session.voice,voice);
 assert.equal(expect(await req(appB.url,'physical',{cookie:b}),200).data.session,null);
 assert.equal(expect(await req(appA.url,'account',{cookie:a}),200).data.xp,0);
});
