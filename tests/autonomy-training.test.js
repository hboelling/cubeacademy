import test from 'node:test';
import assert from 'node:assert/strict';
import {reactive} from 'vue';
import {autonomyTrainingAction,autonomyTrainingView,cleanAutonomyTraining,emptyAutonomyTraining,replayAutonomy,autonomyBadges,AUTONOMY_GOALS,AUTONOMY_LIMIT} from '../src/autonomy-training.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {transferTask,transferOption,tasksFor,transferMet} from '../src/transfer-catalog.js';
import {stateFromMoves,inverseSeq,movesOf,applyMove,SOLVED} from '../src/cube-rules.js';
import {inspectCube} from '../src/physical-rules.js';
import {solutionDialogAction,dialogPieces,replaySolutionDialog,positionOptions} from '../src/solution-dialog.js';
import {solveBeginner} from '../src/beginner-solver.js';
let serial=1,now=Date.UTC(2026,11,23,11);
const id=()=> '00000000-0000-4000-8000-'+String(serial++).padStart(12,'0');
const seq=movesOf("R U F2 D L B' R2 U' F D2 L' B U R' F2 L D' B2 U2 R");
const seq2=movesOf("F U R2 D' B2 L F' U2 L' B D2 R U' B' R2 D F L2 U F2");
const v=p=>autonomyTrainingView(p);
const active=p=>p.autonomyTraining.active;
const run=p=>replayAutonomy(active(p));
function action(p,kind,extra={},mix=seq){
 const data=autonomyTrainingAction(p,{kind,...(kind==='start'?{}:{runId:active(p).runId}),...extra},++now,id,()=>mix);
 assert.ok(data,kind);return {...p,autonomyTraining:data};
}
const start=(p=emptyProfile(),scope='cross',mix=seq)=>action(p,'start',{scope},mix);
const reference=p=>transferOption(transferTask(active(p).taskId).reference).moves;
function turns(p,moves){for(const move of moves){if(!active(p))break;p=action(p,'turn',{move});}return p;}
function pass(p,goal='cross'){p=start(p,goal);const initial=run(p).initial;p=turns(p,reference(p));assert.equal(v(p).last.state,'Bestanden');assert.equal(v(p).lastReplay.initial,initial);return p;}
const row=(p,g='cross')=>v(p).skills.find(s=>s.goal===g);

test('Every beginner technique adapts from explained to reduced to independent; valid distinct starts and cumulative endpoints',()=>{
 let p=emptyProfile();
 for(const goal of AUTONOMY_GOALS){
  const starts=[];
  for(const level of [2,1,0,0]){
   p=start(p,goal);assert.equal(active(p).level,level);assert.ok(inspectCube(run(p).state).ok);starts.push(run(p).initial);
   p=turns(p,reference(p));assert.equal(v(p).last.state,'Bestanden');assert.ok(transferMet(goal,v(p).lastReplay.state));
  }
  assert.equal(new Set(starts).size,4);assert.equal(row(p,goal).proofs,2);assert.ok(row(p,goal).mastered);
 }
 assert.equal(v(p).mastered,7);assert.equal(v(p).recommendation.goal,null);assert.ok(autonomyBadges[0].earned(p));assert.equal(xpOf(p),0);
});
test('A requested hint or stopped session restores support, clears independent technique evidence, then fades again',()=>{
 let p=emptyProfile();for(let i=0;i<4;i++)p=pass(p);
 assert.ok(row(p).mastered);p=start(p);assert.equal(active(p).level,0);
 p=action(p,'hint');p=turns(p,reference(p));assert.equal(v(p).lastReplay.hints,1);assert.equal(row(p).level,1);assert.equal(row(p).proofs,0);
 p=start(p);p=action(p,'stop');assert.equal(row(p).level,2);assert.equal(v(p).recommendation.goal,'cross');
 p=pass(p);assert.equal(row(p).level,1);p=pass(p);assert.equal(row(p).level,0);assert.equal(row(p).proofs,0);
});
test('Loop signals offer optional assistance without changing level or classifying a temporary move as a mistake',()=>{
 let p=start(),initial=run(p).state;p=turns(p,["U","U'","U","U'"]);assert.equal(run(p).state,initial);
 assert.ok(run(p).offerHelp);assert.equal(run(p).hints,0);assert.equal(active(p).level,2);
 p=turns(p,reference(p));assert.equal(v(p).last.state,'Bestanden');assert.equal(row(p).level,1);
});
test('Full test excludes hints and undo, permits independent arbitrary legal solutions and counts two different full starts',()=>{
 let p=start(emptyProfile(),'full');assert.equal(active(p).level,0);
 const a=active(p),initial=run(p).state;assert.ok(inspectCube(initial).ok);assert.equal(a.mix.length,20);
 for(const kind of ['hint','undo'])assert.equal(autonomyTrainingAction(p,{kind,runId:a.runId},now,id),null);
 const phases=solveBeginner(initial);
 assert.ok(phases?.length);p=turns(p,phases.flatMap(x=>x.moves));assert.equal(v(p).lastReplay.state,SOLVED);assert.equal(v(p).fullProofs,1);
 assert.equal(autonomyTrainingAction(p,{kind:'start',scope:'full'},now,id,()=>seq),null);
 p=start(p,'full',seq2);p=turns(p,inverseSeq(seq2));assert.equal(v(p).fullProofs,2);assert.ok(autonomyBadges[1].earned(p));assert.equal(v(p).mastered,0);assert.equal(xpOf(p),0);
});
test('Full test stop recommends the observed first open goal without issuing a technique proof',()=>{
 let p=start(emptyProfile(),'first');p=action(p,'stop');assert.equal(v(p).recommendation.goal,'first');p=start(p,'full');p=action(p,'stop');assert.equal(v(p).fullProofs,0);
 assert.equal(v(p).recommendation.goal,'cross');assert.match(v(p).recommendation.reason,/keine Fehlerdiagnose/);
 assert.equal(row(p).level,2);
});
test('Strict actions reject forged support, task, moves, scores, duplicate starts, foreign run, hints in excess and post-terminal actions',()=>{
 let p=emptyProfile();for(const extra of [{level:0},{taskId:'beginner-cross-0'},{initial:SOLVED},{score:100},{mix:seq}])assert.equal(autonomyTrainingAction(p,{kind:'start',scope:'cross',...extra},now,id),null);
 p=start(p);const a=active(p);
 assert.equal(autonomyTrainingAction(p,{kind:'start',scope:'cross'},now,id),null);
 for(const input of [{kind:'turn',move:'X'},{kind:'turn',move:'R',solved:true},{kind:'turn',move:'R',runId:id()},{kind:'finish'},{kind:'undo'}])assert.equal(autonomyTrainingAction(p,{runId:a.runId,...input},now,id),null);
 p=action(p,'hint');p=action(p,'hint');assert.equal(autonomyTrainingAction(p,{kind:'hint',runId:a.runId},now,id),null);
 p=turns(p,reference(p));assert.equal(autonomyTrainingAction(p,{kind:'turn',runId:a.runId,move:'R'},now,id),null);
});
test('Practice accepts a legal non-recipe path; temporary opened goals are permitted and final actual goals restored',()=>{
 let p=start(emptyProfile(),'first'),initial=run(p).initial;const suffix=reference(p);
 p=turns(p,["R","R'",...suffix]);assert.equal(v(p).lastReplay.done,true);assert.ok(transferMet('cross',v(p).lastReplay.state));assert.ok(transferMet('first',v(p).lastReplay.state));
});
test('Replay sanitizes corrupt records, caps per-scope history and prevents duplicate start proof',()=>{
 let p=emptyProfile();for(let i=0;i<10;i++)p=pass(p);
 const raw=p.autonomyTraining,records=raw.records.cross;assert.equal(records.length,AUTONOMY_LIMIT.history);
 const dup={...records[0],runId:id(),startedAt:records[0].finishedAt+1,finishedAt:records[0].finishedAt+2};
 const only={version:1,active:null,records:{cross:[dup,records[0]]},lastRunId:dup.runId};
 assert.equal(row({...p,autonomyTraining:only}).proofs,1);
 const bad={...records[0],events:['R'],state:'Bestanden'};
 assert.equal(cleanAutonomyTraining({version:1,records:{cross:[bad]}}).records.cross,undefined);
 assert.ok(!cleanAutonomyTraining({...raw,active:{...records[0],state:'Aktiv',finishedAt:0}}).active);
});
test('Limits terminate legal cycles without awarding mastery or accepting more turns',()=>{
 let p=start();const movePair=["U","U'"];
 for(let i=0;i<AUTONOMY_LIMIT.practiceTurns;i++)p=action(p,'turn',{move:movePair[i%2]});
 assert.equal(v(p).last.state,'Limit');assert.equal(v(p).lastReplay.turns,AUTONOMY_LIMIT.practiceTurns);assert.equal(row(p).proofs,0);
});
test('Existing V38 observed errors prioritize an untrained technique without granting proof',()=>{
 let p=emptyProfile();
 const d=(kind,extra={})=>{const r=solutionDialogAction(p,{kind,...(kind==='start'?{}:{runId:p.solutionDialog.active.runId}),...extra},++now,id);assert.ok(r);p={...p,solutionDialog:r};};
 d('start',{mode:'practice',goal:'first'});d('goal',{choice:'first'});let q=replaySolutionDialog(p.solutionDialog.active);
 d('piece',{choice:dialogPieces(q.state,q.goal).find(p=>p.correct).key});d('plan',{moves:['R']});q=replaySolutionDialog(p.solutionDialog.active);
 d('position',{choice:positionOptions(q.round.piece).find(x=>x.id!==q.evaluation.position).id});d('effect',{choice:q.evaluation.effect});d('discard');
 assert.equal(v(p).recommendation.goal,'first');assert.equal(row(p,'first').proofs,0);assert.equal(row(p,'first').level,2);
 const previous=q.state;p=start(p,'first');assert.notEqual(run(p).initial,previous);
});
test('Migration and Vue reactive local storage roundtrip preserve active attempt, move and hints',()=>{
 const old=emptyProfile();delete old.autonomyTraining;assert.deepEqual(sanitizeProfile(old).autonomyTraining,emptyAutonomyTraining());
 let p=start();p=action(p,'hint');p=action(p,'turn',{move:'U'});const saved=JSON.parse(JSON.stringify(p));
 assert.deepEqual(sanitizeProfile(reactive(saved)).autonomyTraining,p.autonomyTraining);
 assert.equal(run(saved).state,applyMove(run(p).initial,'U'));assert.equal(run(saved).hints,1);
 p=action(reactive(saved),'turn',{move:"U'"});assert.equal(run(p).state,run(p).initial);
});
