import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {TRANSFER_TRACKS,transferTasks,transferTask,transferOption,goalOrder,tasksFor,transferMet,nextTransferGoal,evaluateTransferOption,applySequence,transferRoute} from '../src/transfer-catalog.js';
import {TRANSFER_LIMIT,emptyTransferTraining,cleanTransferTraining,replayTransfer,transferTrainingAction,transferTrainingView,transferBadges} from '../src/transfer-training.js';
import {algorithmCases,algorithmCase} from '../src/algorithm-training-catalog.js';
import {required,createExercise,variantsFor} from '../src/course.js';
import {methodLessons,methodCase} from '../src/method-catalog.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {inspectCube} from '../src/physical-rules.js';
import {SOLVED,geometricMove,stateFromMoves,applyMove,inverse,validMoves} from '../src/cube-rules.js';
const now=1780000000000;
function trainer(profile=emptyProfile()){
 let p=profile;
 const send=input=>{const result=transferTrainingAction(p,input,now,randomUUID);assert.ok(result,JSON.stringify(input));p={...p,transferTraining:result};return result;};
 const active=()=>p.transferTraining.active;
 const view=()=>replayTransfer(active());
 const start=(track='beginner')=>send({kind:'start',track});
 const act=(kind,extra={})=>send({kind,runId:active().runId,...extra});
 const identify=()=>act('goal',{choice:view().task.goal});
 const choose=(option=view().task.reference)=>act('pattern',{choice:option});
 const solve=(moves=transferOption(view().chosen).moves)=>{for(const move of moves){if(view().finished)break;act('turn',{move});}assert.ok(view().success);};
 const invalid=input=>assert.equal(transferTrainingAction(p,input,now,randomUUID),null);
 return {send,active,start,act,identify,choose,solve,view,profile:()=>p,invalid};
}
const known=new Set(algorithmCases.map(c=>c.initial));
for(const l of required)for(const v of variantsFor(l.id))known.add(stateFromMoves(createExercise(l.id,v).startSeq));
for(const l of methodLessons)for(let v=0;v<4;v++)known.add(methodCase(l.id,v).initial);

test('188 unique-per-route new legal tasks, every goal covered, candidate effects verified by independent geometry',()=>{
 assert.equal(transferTasks.length,188);
 for(const track of Object.keys(TRANSFER_TRACKS))for(const goal of goalOrder(track)){
  const ts=tasksFor(track,goal);assert.ok(ts.length>=12);assert.equal(new Set(ts.map(t=>t.initial)).size,ts.length);
 }
 for(const t of transferTasks){
  assert.ok(inspectCube(t.initial).ok);assert.ok(!known.has(t.initial));assert.equal(nextTransferGoal(t.track,t.initial),t.goal);
  assert.equal(transferMet(t.goal,t.initial),false);assert.ok(t.options.includes(t.reference));assert.equal(new Set(t.options).size,t.options.length);
  const successful=t.options.filter(id=>evaluateTransferOption(t,id).success);assert.ok(successful.includes(t.reference));assert.ok(successful.length<t.options.length);
  for(const id of t.options){const option=transferOption(id);assert.ok(validMoves(option.moves,60));const state=option.moves.reduce(geometricMove,t.initial);assert.ok(inspectCube(state).ok);const e=evaluateTransferOption(t,id);assert.equal(e.state,state);assert.equal(e.success,transferMet(t.goal,state));}
  assert.equal(applySequence(t.initial,transferOption(t.reference).moves),t.target);
 }
 for(const track of Object.keys(TRANSFER_TRACKS)){const ts=transferTasks.filter(t=>t.track===track);assert.equal(new Set(ts.map(t=>t.initial)).size,ts.length);}
 assert.ok(tasksFor('cfop','middle').some(t=>transferOption(t.reference).caseId==='method-pairSeparated'));
 assert.ok(tasksFor('beginner','solved').some(t=>t.reference.startsWith('twist:')));
});
test('all displayed alternative correct patterns are accepted; failed simulated patterns do not alter the real cube',()=>{
 const t=trainer();t.start();t.identify();const task=t.view().task;
 const wrong=task.options.find(id=>!evaluateTransferOption(task,id).success);
 t.act('pattern',{choice:wrong});assert.equal(t.view().phase,'pattern');assert.equal(t.view().state,task.initial);assert.equal(t.view().lastChoice.success,false);
 t.choose();assert.equal(t.view().phase,'apply');t.solve();assert.equal(t.view().independent,false);
 const altTask=transferTasks.find(x=>x.options.filter(id=>evaluateTransferOption(x,id).success).length>1);
 const alternative=altTask.options.find(id=>id!==altTask.reference&&evaluateTransferOption(altTask,id).success);
 const p=emptyProfile(),runId=randomUUID();p.transferTraining={version:1,lastTrack:altTask.track,items:{[altTask.track+':'+altTask.goal]:{seen:[altTask.id]}},active:{runId,taskId:altTask.id,goalChoices:[altTask.goal],patternChoices:[],moves:[],hints:[]}};
 const a=trainer(p);a.choose(alternative);assert.equal(a.view().chosen,alternative);a.solve();assert.equal(a.view().success,true);
});
test('two distinct independent proofs per goal and all route abilities unlocked by target-state success',()=>{
 const t=trainer();for(const track of Object.keys(TRANSFER_TRACKS)){
  const seen=new Set();
  for(let i=0;i<goalOrder(track).length*2;i++){
   t.start(track);const task=t.view().task;assert.ok(!seen.has(task.id));seen.add(task.id);
   t.identify();t.choose();t.solve();assert.ok(t.view().independent);
  }
  assert.equal(transferTrainingView(t.profile(),track,now).confirmed,goalOrder(track).length);
 }
 assert.equal(transferTrainingView(t.profile(),null,now).independent,24);
 assert.ok(transferBadges.every(b=>b.earned(t.profile())));
 assert.equal(xpOf(t.profile()),0);
 assert.deepEqual(t.profile().workshop,emptyProfile().workshop);
 assert.deepEqual(t.profile().algorithmTraining,emptyProfile().algorithmTraining);
 assert.deepEqual(t.profile().completed,[]);
});
test('a different legal route is accepted, not a string match against the selected algorithm',()=>{
 const t=trainer();t.start();t.identify();t.choose();const initial=t.view().state,goal=t.view().task.goal;
 const m=['U','R','F','D','L','B'].find(m=>!transferMet(goal,applyMove(initial,m)));
 t.act('turn',{move:m});t.act('turn',{move:inverse(m)});assert.equal(t.view().state,initial);
 t.solve();assert.ok(t.view().independent);assert.ok(t.active().moves.length>=3);
});
test('wrong goal and hint are sticky, adaptive retry uses a different start image, no independent credit',()=>{
 const t=trainer();t.start();const first=t.view().task;
 const wrong=goalOrder(first.track).find(g=>g!==first.goal);
 t.act('goal',{choice:wrong});assert.equal(t.view().phase,'goal');t.invalid({kind:'goal',runId:t.active().runId,choice:wrong});
 t.identify();t.act('hint');t.invalid({kind:'hint',runId:t.active().runId});t.choose();t.solve();
 assert.equal(t.view().goalFirst,false);assert.equal(t.view().patternFirst,false);assert.equal(t.view().independent,false);
 t.start();assert.equal(t.view().task.goal,first.goal);assert.notEqual(t.view().task.id,first.id);assert.notEqual(t.view().task.initial,first.initial);
});
test('hints in each phase do not earn independent evidence, verified route recovers from alternative moves',()=>{
 const t=trainer();t.start();t.act('hint');t.identify();t.act('hint');t.choose();t.act('hint');
 const initial=t.view().state,goal=t.view().task.goal;
 const move=['R','U','F','D'].find(m=>!transferMet(goal,applyMove(initial,m))&&m!==transferOption(t.view().chosen).moves[0]);
 t.act('turn',{move});const r=transferRoute(t.view().task,t.active().moves,t.view().state,t.view().chosen);
 assert.ok(r.returning);assert.ok(transferMet(goal,applySequence(t.view().state,r.moves)));
 t.solve(r.moves);assert.equal(t.view().independent,false);assert.equal(transferTrainingView(t.profile()).independent,0);
});
test('start is server selected, rejects out-of-order actions, invalid moves, extra fields, foreign run and false proofs',()=>{
 const t=trainer();t.invalid({kind:'start',track:'__proto__'});t.invalid({kind:'start',track:'beginner',taskId:'beginner-cross-0'});
 t.start();const id=t.active().runId;
 for(const i of [{kind:'start',track:'cfop'},{kind:'turn',runId:id,move:'R'},{kind:'pattern',runId:id,choice:t.view().task.reference},{kind:'goal',runId:randomUUID(),choice:t.view().task.goal},{kind:'goal',runId:id,choice:t.view().task.goal,success:true},{kind:'hint',runId:id,phase:'apply'}])t.invalid(i);
 t.identify();t.invalid({kind:'goal',runId:id,choice:t.view().task.goal});t.invalid({kind:'pattern',runId:id,choice:'bad'});
 t.choose();t.invalid({kind:'turn',runId:id,move:'M'});t.invalid({kind:'turn',runId:id,move:'R',state:SOLVED});t.invalid({kind:'complete',runId:id});t.solve();t.invalid({kind:'turn',runId:id,move:'R'});
});
test('150-move limit, active history sanitation, no proof for abandoned or limited attempt',()=>{
 const t=trainer();t.start();t.identify();t.choose();
 const start=t.view().state,g=t.view().task.goal,m=['R','U','F','D','L','B'].find(x=>!transferMet(g,applyMove(start,x)));
 for(let i=0;i<TRANSFER_LIMIT;i++)t.act('turn',{move:i%2?inverse(m):m});
 assert.ok(t.view().limited);assert.equal(t.view().success,false);assert.equal(transferTrainingView(t.profile()).independent,0);
 t.start();t.act('stop');assert.equal(t.active(),null);assert.equal(transferTrainingView(t.profile()).independent,0);
});
test('V33 migration, corruption rejection and exact partial-state persistence',()=>{
 const p=emptyProfile();delete p.transferTraining;assert.deepEqual(sanitizeProfile(p).transferTraining,emptyTransferTraining());
 const t=trainer(p);t.start();t.identify();t.choose();
 const goal=t.view().task.goal,move=['U','R','F','D'].find(x=>!transferMet(goal,applyMove(t.view().state,x)));
 t.act('turn',{move});
 const saved=JSON.parse(JSON.stringify(t.profile()));
 assert.deepEqual(sanitizeProfile(saved).transferTraining,saved.transferTraining);
 assert.equal(replayTransfer(saved.transferTraining.active).state,t.view().state);
 const key=t.view().task.track+':'+goal;saved.transferTraining.items[key].proofs=['bad',t.view().task.id];saved.transferTraining.active.moves=['M'];const clean=cleanTransferTraining(saved.transferTraining);
 assert.equal(clean.active,null);assert.deepEqual(clean.items[key].proofs,[]);
});
test('V33 chain evidence influences transfer recommendation but never creates proof',()=>{
 const p=emptyProfile(),c=algorithmCase('course-middle');p.algorithmTraining.items[c.id]={groups:c.groups.map(()=>({level:3,passes:3,lastAt:now})),chainPassed:true,chainAt:now};
 const v=transferTrainingView(p,'beginner',now);assert.equal(v.next.goal,'middle');assert.equal(v.independent,0);
 const t=trainer(p);t.start();assert.equal(t.view().task.goal,'middle');
});
