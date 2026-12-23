import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {navigatorAction} from '../src/navigator.js';
import {solutionAnalysisAction,caseKey} from '../src/solution-analysis.js';
import {reviewTrainingAction,reviewTrainingView,cleanReviewTraining,emptyReviewTraining,reviewBadges,reviewSchedule,REVIEW_DAY,REVIEW_LIMIT,reviewObservations} from '../src/review-training.js';
import {transferTask,transferOption,tasksFor,applySequence} from '../src/transfer-catalog.js';
import {practiceGoal} from '../src/solution-analysis.js';
import {inspectCube} from '../src/physical-rules.js';
import {solveBeginner} from '../src/beginner-solver.js';
import {movesOf,SOLVED,applyMove} from '../src/cube-rules.js';
const now=Date.UTC(2026,11,23,9),key='beginner:cross';
const uuid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const seq=movesOf("R U F2 D L B' R2 U' F D2 L' B U R' F2 L D' B2 U2 R");
let id=10;
function nav(p,kind,extra={}){const data=navigatorAction(p.navigator,{kind,...(kind==='start'?{}:{runId:p.navigator.active.runId}),...extra},now,()=>uuid(1),()=>seq);assert.ok(data,kind);return {...p,navigator:data};}
function setup(checked=true){let p=nav(emptyProfile(),'start',{track:'beginner'});p=nav(p,'goal',{choice:'cross'});p=nav(p,'turn',{move:'R'});p=nav(p,'turn',{move:"R'"});return checked?nav(p,'check'):p;}
function action(p,kind,extra={},at=now){const next=reviewTrainingAction(p,{kind,...(kind==='start'?{}:{runId:p.reviewTraining.active.runId}),...extra},at,()=>uuid(id++));assert.ok(next,kind);const out={...p,reviewTraining:next};assert.deepEqual(cleanReviewTraining(next),next);return out;}
function start(p,at=now,k=key){return action(p,'start',{key:k},at);}
function finish(p,at=now){
 const a=p.reviewTraining.active,v=reviewTrainingView(p,at);
 const moves=a.taskId?transferOption(transferTask(a.taskId).reference).moves:solveBeginner(v.replay.state).flatMap(x=>x.moves);
 for(const move of moves){if(!p.reviewTraining.active)break;p=action(p,'turn',{move},at);}
 assert.equal(p.reviewTraining.active,null);return p;
}
function cycle(p,at=now,k=key){p=finish(start(p,at,k),at);const r=reviewTrainingView(p,at).rows.find(r=>r.key===k);assert.equal(r.phase,'transfer');p=start(p,at,k);assert.equal(p.reviewTraining.active.fresh,true);return finish(p,at);}
test('Only observed closed weaknesses become personal plans; V36 snapshots survive navigator pruning',()=>{
 let p=setup(false);assert.equal(reviewTrainingView(p,now).personal,0);
 p=nav(p,'check');const v=reviewTrainingView(p,now);assert.equal(v.personal,1);assert.equal(v.due,1);assert.equal(v.rows[0].row.source.initial,p.navigator.active.initial);
 const a=solutionAnalysisAction(p,{kind:'capture',sourceId:p.navigator.active.runId,index:0},now,()=>uuid(2));
 p={...p,solutionAnalysis:a,navigator:emptyProfile().navigator};assert.equal(reviewTrainingView(p,now).personal,1);
 p=start(p);p.solutionAnalysis=emptyProfile().solutionAnalysis;assert.equal(reviewTrainingView(p,now).personal,1);assert.deepEqual(sanitizeProfile(p).reviewTraining,p.reviewTraining);
});
test('Source pass alone does not count; fresh variant legal, distinct and independent; day intervals advance and reject early replay',()=>{
 let p=setup(),at=now,used=new Set();
 for(const interval of [1,3,7,14,30,30]){
  p=finish(start(p,at),at);
  let r=reviewTrainingView(p,at).rows[0];assert.equal(r.phase,'transfer');assert.equal(r.due,true);
  p=start(p,at);const a=p.reviewTraining.active,t=transferTask(a.taskId);assert.ok(a.fresh);assert.ok(inspectCube(t.initial).ok);assert.notEqual(t.initial,p.reviewTraining.items[key].source.initial);assert.ok(!used.has(t.initial));used.add(t.initial);
  p=finish(p,at);r=reviewTrainingView(p,at).rows[0];assert.equal(r.interval,interval);assert.equal(r.dueAt,at+interval*REVIEW_DAY);assert.equal(r.due,false);assert.equal(reviewTrainingAction(p,{kind:'start',key},r.dueAt-1),null);at=r.dueAt;
 }
 assert.equal(reviewTrainingView(p,at).rows[0].level,5);assert.ok(reviewBadges[0].earned(p));assert.ok(reviewBadges[1].earned(p));assert.equal(xpOf(p),0);
});
test('Help, stop, and lapse shorten interval; source or transfer alone cannot promote',()=>{
 let p=cycle(setup()),at=now+REVIEW_DAY;
 p=start(p,at);p=action(p,'hint',{},at);
 assert.equal(reviewTrainingAction(p,{kind:'hint',runId:p.reviewTraining.active.runId},at),null);
 p=finish(p,at);let r=reviewTrainingView(p,at).rows[0];assert.equal(r.level,0);assert.equal(r.phase,'source');assert.equal(r.dueAt,at+REVIEW_DAY);
 at=r.dueAt;p=finish(start(p,at),at);p=start(p,at);p=action(p,'hint',{},at);p=finish(p,at);r=reviewTrainingView(p,at).rows[0];assert.equal(r.level,0);assert.equal(r.dueAt,at+REVIEW_DAY);
 at=r.dueAt;p=cycle(p,at);at+=REVIEW_DAY;p=cycle(p,at);r=reviewTrainingView(p,at).rows[0];assert.equal(r.level,2);
 at=r.dueAt+30*REVIEW_DAY;assert.ok(reviewTrainingView(p,at).rows[0].returning);p=cycle(p,at);assert.equal(reviewTrainingView(p,at).rows[0].level,1);
 at+=REVIEW_DAY;p=start(p,at);p=action(p,'stop',{},at);assert.equal(reviewTrainingView(p,at).rows[0].level,0);
});
test('V34 known variants are excluded from new evidence, fallback is explicitly familiar',()=>{
 let p=setup();const tasks=tasksFor('beginner','cross');
 p.transferTraining.items[key]={seen:tasks.map(t=>t.id)};
 p=finish(start(p),now);p=start(p);assert.equal(p.reviewTraining.active.fresh,false);p=finish(p);
 assert.equal(reviewTrainingView(p,now).rows[0].level,0);assert.equal(reviewBadges[0].earned(p),false);
});
test('Example is playable but never counts as personal evidence; additive migration',()=>{
 const old=emptyProfile();delete old.reviewTraining;assert.deepEqual(sanitizeProfile(old).reviewTraining,emptyReviewTraining());
 let p=cycle(old,now,'example');const v=reviewTrainingView(p,now);assert.equal(v.rows[0].example,true);assert.equal(v.confirmed,0);assert.equal(v.personal,0);assert.equal(reviewBadges[0].earned(p),false);
});
test('Reject foreign keys, extra scores, arbitrary states, invalid moves, stale run IDs, duplicate starts, malformed records',()=>{
 let p=setup();for(const input of [{kind:'start',key:'__proto__'},{kind:'start',key:'cfop:cross'},{kind:'start',key,initial:SOLVED},{kind:'start',key,level:5}])assert.equal(reviewTrainingAction(p,input,now),null);
 p=start(p);const a=p.reviewTraining.active;
 for(const input of [{kind:'turn',runId:uuid(999),move:'R'},{kind:'turn',runId:a.runId,move:'M'},{kind:'turn',runId:a.runId,move:'R',done:true},{kind:'start',key},{kind:'hint',runId:a.runId,dueAt:now}])assert.equal(reviewTrainingAction(p,input,now),null);
 assert.equal(cleanReviewTraining({...p.reviewTraining,active:{...a,key:'__proto__'}}).active,null);
 assert.equal(cleanReviewTraining({...p.reviewTraining,active:{...a,events:Array(REVIEW_LIMIT.events+1).fill('R')}}).active,null);
 p=action(p,'turn',{move:'R'});assert.equal(reviewTrainingView(sanitizeProfile(p),now).replay.state,applyMove(p.navigator.active.initial,'R'));
});
test('All variant references satisfy the goal preserving any earlier solved goals when accepted',()=>{
 for(const t of ['beginner','cfop'])for(const g of ['cross','first','middle','yellowCross','yellowEdges','yellowCorners','oll','solved'])for(const task of tasksFor(t,g)){
  assert.ok(inspectCube(task.initial).ok);assert.ok(inspectCube(task.target).ok);
  assert.equal(applySequence(task.initial,transferOption(task.reference).moves),task.target);
 }
});
