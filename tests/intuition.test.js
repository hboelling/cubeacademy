import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {tasks,taskById,taskState,traceTurn,predictionAnswer,evaluatePlan,locatePiece,selectTask,intuitionAction,intuitionStats,cleanIntuition,emptyIntuition} from '../src/intuition.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {grid,normal,angle,rotateVector,applyMove,stateFromMoves} from '../src/cube-rules.js';
import {objectiveMet} from '../src/course.js';
import {createCube} from '../src/model.js';
const at=Date.UTC(2026,11,22);
test('All 18 prediction tasks have distinct options, valid cubes and exact physical destination corroborated by cubie model',()=>{
 let moving=0,stationary=0;
 for(const t of tasks.filter(x=>x.kind==='predict')){
  const state=taskState(t),tr=traceTurn(state,t.move,t.key);
  assert.equal(t.options.length,4);assert.equal(new Set(t.options).size,4);assert.ok(t.options.includes(predictionAnswer(t)));
  assert.equal(tr.afterState,createCube([...t.base,t.move]).asString());assert.equal(tr.before.key,tr.after.key);
  const n=normal[t.move[0]],on=tr.before.pos.reduce((s,v,i)=>s+v*n[i],0)===1;
  assert.equal(tr.after.pos.join(),(on?rotateVector(tr.before.pos,n,angle(t.move)):tr.before.pos).join());
  if(on)moving++;else{stationary++;assert.equal(tr.before.orientation,tr.after.orientation);}
 }
 assert.ok(moving&&stationary);
});
test('Every prepared plan is unsolved initially, has a legal bounded solution and verified intermediate transitions',()=>{
 for(const t of tasks.filter(x=>x.kind==='plan')){
  assert.equal(objectiveMet(t.goal,taskState(t)),false);
  const e=evaluatePlan(t,t.example);assert.equal(e.success,true);assert.equal(e.alternative,false);assert.equal(e.after,e.total);
  assert.equal(e.states.at(-1),createCube([...t.base,...t.example]).asString());
  assert.equal(e.intermediate.length,t.example.length);
  assert.equal(evaluatePlan(t,[]),null);assert.equal(evaluatePlan(t,['X']),null);assert.equal(evaluatePlan(t,Array(t.limit+1).fill('R')),null);
 }
});
test('Commuting opposite faces are accepted as alternative, cycles do not inflate alternative evidence, partial target does not demand solved cube',()=>{
 const t=taskById('s4');const alternate=["R'","L'"],e=evaluatePlan(t,alternate);
 assert.equal(e.success,true);assert.equal(e.alternative,true);assert.equal(objectiveMet('exam',e.states.at(-1)),false);
 const padded=evaluatePlan(t,['U','R',"R'","U'",...t.example]);assert.equal(padded.success,true);assert.equal(padded.alternative,false);
 assert.equal(evaluatePlan(t,['D']).success,false);
});
test('Server reducer rejects wrong task identity and malformed plan; result and XP earned once per task',()=>{
 let p=emptyIntuition();p=intuitionAction(p,{kind:'start',type:'predict',level:0},at,randomUUID,()=>0);const a=p.active,t=taskById(a.taskId);
 assert.equal(intuitionAction(p,{kind:'answer',runId:randomUUID(),choice:predictionAnswer(t)},at),null);
 assert.equal(intuitionAction(p,{kind:'answer',runId:a.runId,choice:'bad'},at),null);
 p=intuitionAction(p,{kind:'answer',runId:a.runId,choice:predictionAnswer(t)},at);
 assert.equal(intuitionStats(p).xp,5);assert.equal(intuitionAction(p,{kind:'answer',runId:a.runId,choice:predictionAnswer(t)},at),null);
 const old=p;const next=intuitionAction(p,{kind:'start',type:'plan',level:2},at,randomUUID,()=>0);
 assert.equal(intuitionAction(next,{kind:'plan',runId:next.active.runId,sequence:['bad']},at),null);
 const t2=taskById(next.active.taskId),passed=intuitionAction(next,{kind:'plan',runId:next.active.runId,sequence:t2.example,success:false,xp:9000},at);
 assert.equal(intuitionStats(passed).xp,20);
 assert.equal(xpOf(sanitizeProfile({...emptyProfile(),intuition:passed})),20);
 assert.equal(intuitionStats(old).xp,5);assert.deepEqual(cleanIntuition(JSON.parse(JSON.stringify(passed))),passed);
});
test('Adaptive selection chooses unmastered tasks, constrained difficulty; V14 migration has no fabricated evidence',()=>{
 const raw=emptyProfile();delete raw.intuition;assert.equal(intuitionStats(sanitizeProfile(raw).intuition).attempts,0);
 let p=intuitionAction(null,{kind:'start',type:'predict',level:1},at,randomUUID,()=>0),t=taskById(p.active.taskId);assert.equal(t.level,1);
 p=intuitionAction(p,{kind:'answer',runId:p.active.runId,choice:t.options.find(x=>x!==predictionAnswer(t))},at);
 assert.equal(intuitionStats(p).correct,0);assert.equal(p.items[t.id].wrong,1);
 assert.notEqual(selectTask(p,'predict',1,()=>0).id,t.id);
 assert.equal(selectTask(p,'predict',3),null);
});
