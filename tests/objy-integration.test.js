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
import {stateFromMoves,SOLVED} from '../src/cube-rules.js';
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
test('Single database bootstrap, native metadata and primary CAS through HTTP',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const log=await runBootstrap(mock);assert.match(log,/Bootstrap abgeschlossen/);assert.deepEqual([...mock.databases.keys()],['_global','cubeacademy']);
 assert.deepEqual([...mock.databases.get(dbName).keys()].sort(),['academyConfig','adminAudit','adminSecurity','adminSettings','competitionEvents','competitionRecords','duels','physicalSessions','playerProgress','players','sessions','users']);
 for(const c of ['academyConfig','adminAudit','adminSecurity','adminSettings','competitionEvents','competitionRecords','duels','physicalSessions','playerProgress','players','sessions'])assert.equal(mock.databases.get(dbName).get(c).meta.template.version,['players','competitionEvents','adminSettings'].includes(c)?'1.1':'1.0');
 await runBootstrap(mock);assert.equal(mock.calls.filter(c=>c.method==='POST'&&c.path==='/api/databases').length,1);
 const db=new ObjyClient({url:mock.url,db:dbName,username:'service',password:'test'}),row=await db.read('academyConfig','academy-v1');
 await db.replace('academyConfig',row.data._id,row.version,row.data);
 await assert.rejects(db.replace('academyConfig',row.data._id,row.version,row.data),e=>e.status===412);
 assert.ok(mock.calls.some(c=>c.cas==='1'));assert.ok(mock.calls.some(c=>c.ifVersion));
});
test('Registration, email verification, login, CAS progress, ownership, reset, persistence',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());await runBootstrap(mock);
 const db=new ObjyClient({url:mock.url,db:dbName,username:'service',password:'test'}),mail=[];
 const mailer={async send(payload){mail.push(payload);}};
 let app=await start(db,mailer);t.after(()=>app.close());
 const post=(path,data,cookie,originHeader)=>req(app.url,path,{data,cookie,originHeader});
 const account=cookie=>req(app.url,'account',{cookie});
 expect(await account(),200);assert.equal((await account()).data.account,null);
 expect(await post('auth/register',{email:emailA,displayName:'Spieler A',password},undefined,'https://evil.example'),403);
 expect(await post('auth/register',{email:emailA,displayName:'Spieler A',password}),202);
 expect(await post('auth/register',{email:emailA,displayName:'Impostor',password:password2}),202);
 assert.equal(mail.length,1);
 expect(await post('auth/login',{email:emailA,password}),401);
 const token=mail.find(m=>m.kind==='confirm'&&m.to===emailA).token;
 expect(await post('auth/confirm',{token}),200);expect(await post('auth/confirm',{token}),400);
 const login=expect(await post('auth/login',{email:emailA,password}),200);const cookieA=login.cookie;
 assert.match(login.fullCookie,/HttpOnly/);assert.match(login.fullCookie,/SameSite=Strict/);assert.equal(login.data.account.displayName,'Spieler A');assert.equal(login.data.revision,0);
 assert.ok(!JSON.stringify(login.data).includes('passwordHash'));
 let game=expect(await post('game/start',{mode:'basics',practice:false,revision:0,actionId:randomUUID()},cookieA),200).data;
 const action=async(kind,rest={})=>{const r=expect(await post('game/action',{runId:game.run.id,kind,revision:game.revision,actionId:randomUUID(),...rest},cookieA),200);game=r.data;return game;};
 expect(await post('game/action',{runId:game.run.id,kind:'complete',revision:game.revision,actionId:randomUUID(),xp:9999},cookieA),400);
 await action('turn',{move:'U'});await action('undo');assert.equal(game.run.history.length,0);
 await action('turn',{move:"R'"});assert.equal(game.run.facelets,SOLVED);
 const complete={runId:game.run.id,kind:'complete',revision:game.revision,actionId:randomUUID()};
 game=expect(await post('game/action',complete,cookieA),200).data;assert.equal(game.xp,30);assert.equal(game.profile.mastered.length,0);
 assert.equal(expect(await post('game/action',complete,cookieA),200).data.xp,30);
 game=expect(await post('game/start',{mode:'basics',practice:true,revision:game.revision,actionId:randomUUID()},cookieA),200).data;
 for(const move of createExercise('basics',game.run.variant).moves)await action('turn',{move});
 await action('complete');assert.equal(game.xp,100);assert.ok(game.profile.mastered.includes('basics'));
 expect(await post('game/start',{mode:'exam',practice:true,revision:game.revision,actionId:randomUUID()},cookieA),403);
 // Two devices race: exactly one start wins.
 const revision=game.revision;
 const r=await Promise.all([post('game/start',{mode:'cross',practice:false,revision,actionId:randomUUID()},cookieA),post('game/start',{mode:'cross',practice:false,revision,actionId:randomUUID()},cookieA)]);
 assert.deepEqual(r.map(x=>x.status).sort(),[200,409]);game=r.find(x=>x.status===200).data;
 await action('demo');for(const move of createExercise('cross',game.run.variant).moves)await action('turn',{move});await action('complete');assert.equal(game.xp,100);assert.ok(!game.profile.completed.includes('cross'));
 // A second player sees no first player data and cannot mutate first run.
 expect(await post('auth/register',{email:emailB,displayName:'Spieler B',password}),202);
 expect(await post('auth/confirm',{token:mail.find(m=>m.kind==='confirm'&&m.to===emailB).token}),200);
 const b=expect(await post('auth/login',{email:emailB,password}),200);const cookieB=b.cookie;assert.equal(b.data.xp,0);assert.equal(b.data.run,null);
 expect(await post('game/action',{kind:'turn',move:'R',runId:game.run.id,revision:b.data.revision,actionId:randomUUID(),player:emailA},cookieB),409);
 assert.equal((await account(cookieA)).data.xp,100);
 // Recreate application server: session and progress are database-backed, not RAM.
 await app.close();app=await start(db,mailer);
 const restored=expect(await account(cookieA),200).data;assert.equal(restored.xp,100);assert.equal(restored.run.id,game.run.id);
 expect(await post('auth/request-reset',{email:emailA}),202);const reset=mail.find(m=>m.kind==='reset'&&m.to===emailA).token;
 expect(await post('auth/reset',{token:reset,password:password2}),200);expect(await post('auth/reset',{token:reset,password:password}),400);
 assert.equal((await account(cookieA)).data.account,null);
 expect(await post('auth/login',{email:emailA,password}),401);
 const newLogin=expect(await post('auth/login',{email:emailA,password:password2}),200);assert.equal(newLogin.data.xp,100);
 expect(await post('auth/logout',{},newLogin.cookie),200);assert.equal((await account(newLogin.cookie)).data.account,null);
 assert.equal((await account(cookieB)).data.account.displayName,'Spieler B');
});
test('Native shared move replay matches canonical cubie model',async()=>{const {createCube,scramble}=await import('../src/model.js');for(let i=0;i<50;i++){const moves=scramble(30);assert.equal(stateFromMoves(moves),createCube(moves).asString());}});
test('Understanding quiz: server validates choices, protects progression, persists and prevents duplicate knowledge XP',async t=>{
 const {questionFor}=await import('../src/quiz.js');
 const mock=await makeMockObjy();t.after(()=>mock.close());await runBootstrap(mock);
 const db=new ObjyClient({url:mock.url,db:dbName,username:'service',password:'test'}),mail=[];
 const app=await start(db,{async send(p){mail.push(p)}});t.after(()=>app.close());
 const post=(path,data,cookie)=>req(app.url,path,{data,cookie});
 expect(await post('auth/register',{email:emailA,displayName:'Quiz Test',password}),202);
 expect(await post('auth/confirm',{token:mail[0].token}),200);
 const login=expect(await post('auth/login',{email:emailA,password}),200),cookie=login.cookie;
 let g=expect(await post('game/start',{mode:'basics',practice:false,understanding:true,revision:0,actionId:randomUUID()},cookie),200).data;
 const data=(kind,rest={})=>({kind,...rest,runId:g.run.id,revision:g.revision,actionId:randomUUID()});
 const action=async(kind,rest={})=>{g=expect(await post('game/action',data(kind,rest),cookie),200).data;return g;};
 expect(await post('game/action',data('turn',{move:'R'}),cookie),409);
 expect(await post('game/action',data('quizNext',{index:0}),cookie),400);
 for(let i=0;i<3;i++){
  const q=questionFor('basics',g.run.variant,i);
  expect(await post('game/action',data('quizAnswer',{index:i,choice:'bad',earned:10000}),cookie),400);
  const a=data('quizAnswer',{index:i,choice:q.answer,earned:10000});
  if(i===0){const concurrent=await Promise.all([post('game/action',a,cookie),post('game/action',{...a,actionId:randomUUID()},cookie)]);assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);g=concurrent.find(r=>r.status===200).data;}
  else g=expect(await post('game/action',a,cookie),200).data;
  assert.equal(g.xp,(i+1)*10);assert.equal(g.run.quiz.results[i].earned,10);
  assert.equal(expect(await req(app.url,'account',{cookie}),200).data.run.quiz.index,i);
  expect(await post('game/action',data('quizAnswer',{index:i,choice:q.answer}),cookie),400);
  await action('quizNext',{index:i});
 }
 assert.equal(g.profile.knowledge.length,3);assert.equal(g.profile.completed.length,0);
 for(const move of createExercise('basics',g.run.variant).moves)await action('turn',{move});
 await action('complete');assert.equal(g.xp,60);
 g=expect(await post('game/start',{mode:'basics',practice:false,understanding:true,revision:g.revision,actionId:randomUUID()},cookie),200).data;
 await action('quizAnswer',{index:0,choice:questionFor('basics',g.run.variant,0).answer});
 assert.equal(g.xp,60);assert.equal(g.run.quiz.results[0].earned,0);
});
test('Two real authenticated players see the same cube and live SSE progress across independent server instances',async t=>{
 const {inverseSeq,applyMove}=await import('../src/cube-rules.js');
 const mock=await makeMockObjy();t.after(()=>mock.close());await runBootstrap(mock);
 const config={url:mock.url,db:dbName,username:'service',password:'test'},mail=[];
 const a=await start(new ObjyClient(config),{async send(p){mail.push(p)}}),b=await start(new ObjyClient(config),{async send(p){mail.push(p)}});t.after(()=>a.close());t.after(()=>b.close());
 async function user(app,email,name){
  expect(await req(app.url,'auth/register',{data:{email,displayName:name,password}}),202);
  expect(await req(app.url,'auth/confirm',{data:{token:mail.find(m=>m.to===email).token}}),200);
  return expect(await req(app.url,'auth/login',{data:{email,password}}),200).cookie;
 }
 const ca=await user(a,emailA,'Spieler A'),cb=await user(b,emailB,'Spieler B'),cc=await user(a,'academy-c@example.invalid','Spieler C');
 const post=(app,cookie,path,data)=>req(app.url,'duel/'+path,{cookie,data});
 let ma=expect(await post(a,ca,'create',{difficulty:5}),201).data;
 assert.equal(ma.state,'Wartend');assert.equal(ma.players.length,1);
 expect(await req(a.url,'duel/state?code='+ma.code,{cookie:cc}),404);
 let mb=expect(await post(b,cb,'join',{code:ma.code}),200).data;
 assert.equal(mb.you,1);assert.equal(mb.players[0].facelets,mb.players[1].facelets);assert.equal(mb.players[0].facelets,stateFromMoves(mb.scramble));
 assert.ok(mb.startsAt>mb.serverNow);assert.ok(!JSON.stringify(mb).includes('@example.invalid'));
 expect(await post(a,cc,'join',{code:ma.code}),409);
 const move=(seq,move,actionId=randomUUID())=>({code:ma.code,seq,move,actionId});
 const solution=inverseSeq(mb.scramble);
 expect(await post(a,ca,'turn',move(0,solution[0])),409);
 const ctrl=new AbortController();t.after(()=>ctrl.abort());
 const response=await fetch(b.url+'/api/v1/duel/events?code='+ma.code,{headers:{Cookie:cb},signal:ctrl.signal});
 assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/event-stream/);
 const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
 const readEvent=async predicate=>{
  while(true){let end=buffer.indexOf('\n\n');if(end<0){const {done,value}=await reader.read();if(done)throw Error('Stream closed');buffer+=decoder.decode(value,{stream:true});continue;}
   const event=buffer.slice(0,end);buffer=buffer.slice(end+2);
   if(event.startsWith('event: snapshot')){const data=JSON.parse(event.split('\ndata: ')[1]);if(predicate(data))return data;}
  }
 };
 assert.equal((await readEvent(d=>d.players.length===2)).startsAt,mb.startsAt);
 await new Promise(r=>setTimeout(r,Math.max(0,mb.startsAt-Date.now())+35));
 const first=move(0,solution[0]);ma=expect(await post(a,ca,'turn',first),200).data;assert.equal(ma.players[0].moves,1);
 const live=await Promise.race([readEvent(d=>d.players[0].moves===1),new Promise((_,reject)=>setTimeout(()=>reject(Error('No live snapshot')),4000))]);
 assert.equal(live.players[0].facelets,applyMove(mb.players[0].facelets,solution[0]));assert.equal(live.players[1].moves,0);
 assert.equal(expect(await post(a,ca,'turn',first),200).data.players[0].moves,1);
 expect(await post(a,ca,'turn',move(0,solution[1])),409);
 // Distinct players may submit concurrently; CAS must preserve both moves.
 const [ra,rb]=await Promise.all([post(a,ca,'turn',move(1,solution[1])),post(b,cb,'turn',move(0,solution[0]))]);
 expect(ra,200);expect(rb,200);
 for(let i=2;i<solution.length;i++)ma=expect(await post(a,ca,'turn',move(i,solution[i])),200).data;
 assert.equal(ma.winner,0);assert.equal(ma.players[0].facelets,SOLVED);assert.ok(ma.players[0].finishedAt>=mb.startsAt);
 assert.equal(ma.players[1].moves,1);
 for(let i=1;i<solution.length;i++)mb=expect(await post(b,cb,'turn',move(i,solution[i])),200).data;
 assert.equal(mb.state,'Beendet');assert.equal(mb.winner,0);assert.ok(mb.players.every(p=>p.solved));
 expect(await post(b,cb,'turn',move(solution.length,'R')),409);
 ctrl.abort();
});
test('Adaptive profile evidence and training XP survive server reload and cannot be awarded twice',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());await runBootstrap(mock);
 const config={url:mock.url,db:dbName,username:'service',password:'test'},mail=[];
 const a=await start(new ObjyClient(config),{async send(p){mail.push(p)}});t.after(()=>a.close());
 const post=(path,data,cookie)=>req(a.url,path,{data,cookie});
 expect(await post('auth/register',{email:'adaptive-new@example.invalid',displayName:'Adaptive',password}),202);
 expect(await post('auth/confirm',{token:mail[0].token}),200);
 const login=expect(await post('auth/login',{email:'adaptive-new@example.invalid',password}),200),cookie=login.cookie;
 let g=login.data;
 const begin=async (practice,understanding=false)=>{g=expect(await post('game/start',{mode:'basics',practice,understanding,revision:g.revision,actionId:randomUUID()},cookie),200).data;};
 const action=async(kind,rest={})=>{g=expect(await post('game/action',{kind,...rest,runId:g.run.id,revision:g.revision,actionId:randomUUID()},cookie),200).data;};
 const solve=async()=>{for(const move of createExercise('basics',g.run.variant).moves){if(g.run.facelets===SOLVED)break;await action('turn',{move});}await action('complete');};
 await begin(false,true);
 for(let i=0;i<3;i++){await action('quizAnswer',{index:i,choice:questionFor('basics',g.run.variant,i).answer});await action('quizNext',{index:i});}
 await solve();assert.equal(g.xp,60);
 await begin(true);const v=g.run.variant;await solve();assert.equal(g.xp,130);
 await begin(true);assert.notEqual(g.run.variant,v);await solve();assert.equal(g.xp,180);
 await begin(true);await solve();assert.equal(g.xp,180);
 const b=await start(new ObjyClient(config),{async send(){}});t.after(()=>b.close());
 const restored=expect(await req(b.url,'account',{cookie}),200).data;
 assert.equal(restored.xp,180);assert.equal(restored.profile.training.basics.independent.length,3);assert.equal(restored.profile.training.basics.quizCorrect,3);assert.ok(restored.profile.training.basics.dueAt>0);
});
test('Ranked competition HTTP API uses authentication, central server state and authenticated personal records',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());await runBootstrap(mock);
 const config={url:mock.url,db:dbName,username:'service',password:'test'},mail=[];
 const a=await start(new ObjyClient(config),{async send(p){mail.push(p)}}),b=await start(new ObjyClient(config),{async send(p){mail.push(p)}});t.after(()=>a.close());t.after(()=>b.close());
 const email='ranking-v8@example.invalid';
 const post=(path,data,cookie)=>req(a.url,path,{data,cookie});
 expect(await req(a.url,'competition/overview'),401);
 expect(await post('auth/register',{email,displayName:'Ranked Player',password}),202);
 expect(await post('auth/confirm',{token:mail[0].token}),200);
 const cookie=expect(await post('auth/login',{email,password}),200).cookie;
 const overview=expect(await req(a.url,'competition/overview',{cookie}),200).data;
 assert.equal(overview.daily.run,null);assert.equal(overview.daily.roundCount,1);assert.equal(overview.tournament.roundCount,3);
 const input={kind:'daily',eventId:overview.daily.id,round:0};
 let started=expect(await post('competition/start',input,cookie),200).data;
 assert.ok(started.run.facelets!==SOLVED);assert.ok(!('rounds' in started));
 const other=expect(await req(b.url,'competition/event?kind=daily&eventId='+overview.daily.id,{cookie}),200).data;
 assert.equal(other.run.startsAt,started.run.startsAt);
 const {Cube}=await import('../src/model.js');Cube.initSolver();
 const seq=Cube.fromString(started.run.facelets).solve().split(' ').filter(Boolean);
 const turn=(i,move)=>({...input,seq:i,move,actionId:randomUUID(),durationMs:0,points:99999});
 // Submit a move before countdown ends (solver may have consumed some time: only check if still early).
 if(Date.now()<started.run.startsAt-100)expect(await post('competition/turn',turn(0,seq[0]),cookie),409);
 await new Promise(r=>setTimeout(r,Math.max(0,started.run.startsAt-Date.now())+20));
 // The solver may return a redundant suffix. The server stops at the first solved state.
 for(let i=0;i<seq.length&&started.run.state!=='Beendet';i++)started=expect(await post('competition/turn',turn(i,seq[i]),cookie),200).data;
 assert.equal(started.run.state,'Beendet');assert.ok(started.run.result.durationMs>0);
 expect(await post('competition/start',input,cookie),409);
 const restored=expect(await req(b.url,'competition/overview',{cookie}),200).data;
 assert.ok(restored.records.daily.time.durationMs>0);assert.equal(restored.season.own.points,150);assert.equal(restored.season.own.rank,1);
 assert.ok(!JSON.stringify(restored).includes(email));
});
