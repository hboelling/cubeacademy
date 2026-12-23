import {reactive} from 'vue';
import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {solutionDialogAction,solutionDialogView,cleanSolutionDialog,emptySolutionDialog,replaySolutionDialog,evaluateDialogPlan,dialogPieces,dialogStats,dialogBadges,positionOptions,DIALOG_GOALS,DIALOG_LIMIT} from '../src/solution-dialog.js';
import {transferTask,transferOption,tasksFor,transferMet,nextTransferGoal} from '../src/transfer-catalog.js';
import {solveBeginner} from '../src/beginner-solver.js';
import {inspectCube} from '../src/physical-rules.js';
import {SOLVED,movesOf,geometricMove,applyMove} from '../src/cube-rules.js';
import {assessGoal} from '../src/coach.js';
import {navigatorAction} from '../src/navigator.js';
const now=Date.UTC(2026,11,23,10),uuid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const seq=movesOf("R U F2 D L B' R2 U' F D2 L' B U R' F2 L D' B2 U2 R");
let id=10;
const replay=p=>replaySolutionDialog(p.solutionDialog.active);
function action(p,kind,extra={}){const data=solutionDialogAction(p,{kind,...(kind==='start'?{}:{runId:p.solutionDialog.active.runId}),...extra},now,()=>uuid(id++),()=>seq);assert.ok(data,kind);return {...p,solutionDialog:data};}
function start(goal='cross',p=emptyProfile()){return action(p,'start',{mode:'practice',goal});}
function choose(p){let v=replay(p);if(v.phase==='goal')p=action(p,'goal',{choice:v.firstOpen});v=replay(p);if(v.phase==='piece')p=action(p,'piece',{choice:dialogPieces(v.state,v.goal).find(p=>p.correct).key});assert.equal(replay(p).phase,'plan');return p;}
function plan(p,moves){p=action(p,'plan',{moves});assert.equal(replay(p).phase,'position');return p;}
function predict(p,wrong=false){const e=replay(p).evaluation;const key=replay(p).round.piece;p=action(p,'position',{choice:wrong?positionOptions(key).find(x=>x.id!==e.position).id:e.position});p=action(p,'effect',{choice:wrong?(e.effect==='more'?'less':'more'):e.effect});return p;}
function play(p,moves,wrong=false){p=choose(p);p=plan(p,moves);p=predict(p,wrong);return action(p,'apply');}
const reference=p=>transferOption(transferTask(p.solutionDialog.active.taskId).reference).moves;
test('State-derived goal and piece choices accept any displayed missing stone; wrong choices do not move cube',()=>{
 let p=start(),v=replay(p);assert.equal(v.firstOpen,'cross');const initial=v.state;
 p=action(p,'goal',{choice:'middle'});assert.equal(replay(p).phase,'goal');assert.equal(replay(p).goalMisses,1);
 p=action(p,'goal',{choice:'cross'});v=replay(p);const options=dialogPieces(v.state,v.goal),missing=assessGoal(v.state,v.goal).pending.map(p=>p.key);
 assert.ok(options.some(p=>!p.correct));assert.ok(options.filter(p=>p.correct).every(p=>missing.includes(p.key)));
 p=action(p,'piece',{choice:options.find(p=>!p.correct).key});assert.equal(replay(p).phase,'piece');assert.equal(replay(p).pieceMisses,1);
 p=action(p,'piece',{choice:options.filter(p=>p.correct).at(-1).key});assert.equal(replay(p).phase,'plan');assert.equal(replay(p).state,initial);
});
test('Prediction and actual application are separate, legal alternate plans accepted and correct evidence derived',()=>{
 let p=choose(start()),v=replay(p),initial=v.state;
 const moves=reference(p);assert.ok(moves.length<=DIALOG_LIMIT.plan);
 p=plan(p,moves);v=replay(p);assert.equal(v.state,initial);assert.equal(v.evaluation.afterState,moves.reduce(geometricMove,initial));assert.ok(inspectCube(v.evaluation.afterState).ok);
 assert.equal(solutionDialogAction(p,{kind:'apply',runId:p.solutionDialog.active.runId},now),null);
 p=predict(p);assert.equal(replay(p).state,initial);p=action(p,'apply');v=replay(p);
 assert.ok(v.done);assert.equal(p.solutionDialog.active.state,'Bestanden');assert.equal(v.correct,1);assert.equal(v.independent,1);assert.ok(dialogBadges[1].earned(p));assert.equal(xpOf(p),0);
 assert.deepEqual(sanitizeProfile(p).solutionDialog,p.solutionDialog);
 // Another valid move sequence ending at the same goal is accepted, not a recipe matcher.
 p=choose(start('cross',p));const alt=['D','D\'',...reference(p)];p=plan(p,alt);p=predict(p);p=action(p,'apply');assert.ok(replay(p).done);
});
test('Wrong predictions, discard, and repeat of a known plan do not grant independent evidence',()=>{
 let p=choose(start()),initial=replay(p).state,moves=reference(p);
 p=plan(p,moves);p=predict(p,true);p=action(p,'discard');let v=replay(p);
 assert.equal(v.state,initial);assert.equal(v.turns,0);assert.equal(v.independent,0);assert.equal(v.lastPlan.positionCorrect,false);assert.equal(v.lastPlan.effectCorrect,false);
 p=choose(p);p=plan(p,moves);p=predict(p);p=action(p,'apply');v=replay(p);
 assert.ok(v.done);assert.equal(v.lastPlan.novel,false);assert.equal(v.independent,0);assert.equal(dialogStats(p.solutionDialog).discarded,1);
 const stats=dialogStats(p.solutionDialog);assert.equal(stats.skills[0].positionErrors,1);assert.equal(stats.skills[0].effectErrors,1);
 assert.equal(solutionDialogView(p).suggested,'cross');
});
test('Denkhilfe and concrete hint are persisted and cannot yield independent proof',()=>{
 let p=choose(start());p=action(p,'hint');p=action(p,'hint');
 assert.equal(solutionDialogAction(p,{kind:'hint',runId:p.solutionDialog.active.runId},now),null);
 p=plan(p,reference(p));p=predict(p);p=action(p,'apply');assert.ok(replay(p).done);assert.equal(replay(p).independent,0);assert.equal(dialogBadges[1].earned(p),false);
});
test('Every beginner catalog goal has legal states, correct predictions, cumulative score and actual target piece geometry',()=>{
 for(const g of DIALOG_GOALS)for(const task of tasksFor('beginner',g)){
  assert.equal(nextTransferGoal('beginner',task.initial),g);
  const piece=dialogPieces(task.initial,g).find(x=>x.correct);assert.ok(piece);
  const moves=transferOption(task.reference).moves.slice(0,DIALOG_LIMIT.plan);
  const e=evaluateDialogPlan(task.initial,g,piece.key,moves);
  assert.ok(e);assert.equal(e.afterState,moves.reduce(geometricMove,task.initial));assert.ok(inspectCube(e.afterState).ok);
  assert.ok(positionOptions(piece.key).some(p=>p.id===e.position));assert.equal(e.afterCount,assessGoal(e.afterState,g).correct);
  assert.equal(e.reached,transferMet(g,e.afterState));
 }
});
test('A complete 20-turn scramble can be solved through the dialogue with arbitrary legal plan segments',()=>{
 let p=action(emptyProfile(),'start',{mode:'full'}),initial=replay(p).state;
 const solution=solveBeginner(initial).flatMap(s=>s.moves);
 for(let i=0;i<solution.length;i+=DIALOG_LIMIT.plan)p=play(p,solution.slice(i,i+DIALOG_LIMIT.plan));
 assert.ok(replay(p).done);assert.equal(replay(p).state,SOLVED);assert.equal(replay(p).turns,solution.length);assert.equal(p.solutionDialog.active.state,'Bestanden');
 assert.ok(dialogBadges[0].earned(p));assert.deepEqual(cleanSolutionDialog(p.solutionDialog),p.solutionDialog);
});
test('Invalid actions: forged scores, cube, task, extra fields, stale run, wrong phase, invalid moves and overlong plans',()=>{
 let p=emptyProfile();for(const i of [{kind:'start',mode:'practice',goal:'__proto__'},{kind:'start',mode:'full',initial:SOLVED},{kind:'start',mode:'practice',goal:'cross',taskId:'beginner-cross-0'}])assert.equal(solutionDialogAction(p,i,now),null);
 p=start();const runId=p.solutionDialog.active.runId;
 for(const i of [{kind:'goal',runId:uuid(999),choice:'cross'},{kind:'goal',runId,choice:'__proto__'},{kind:'goal',runId,choice:'cross',correct:true},{kind:'piece',runId,choice:'FR'},{kind:'start',mode:'full'}])assert.equal(solutionDialogAction(p,i,now),null);
 p=choose(p);for(const moves of [[],['M'],Array(DIALOG_LIMIT.plan+1).fill('R')])assert.equal(solutionDialogAction(p,{kind:'plan',runId,moves},now),null);
 p=plan(p,reference(p));assert.equal(solutionDialogAction(p,{kind:'position',runId,choice:'__proto__'},now),null);
 p=action(p,'position',{choice:replay(p).evaluation.position});assert.equal(solutionDialogAction(p,{kind:'effect',runId,choice:'__proto__'},now),null);
 const old=p.solutionDialog.active;
 assert.equal(cleanSolutionDialog({...p.solutionDialog,active:{...old,state:'Bestanden',finishedAt:now}}).active,null);
 assert.equal(cleanSolutionDialog({...p.solutionDialog,active:{...old,initial:SOLVED}}).active,null);
 assert.equal(cleanSolutionDialog({...p.solutionDialog,active:{...old,events:Array(DIALOG_LIMIT.events+1).fill('hint')}}).active,null);
 assert.deepEqual(sanitizeProfile(p).solutionDialog,p.solutionDialog);
 const pre=emptyProfile();delete pre.solutionDialog;assert.deepEqual(sanitizeProfile(pre).solutionDialog,emptySolutionDialog());
});
test('Dialog recommends a fällige real weakness from V37 and never changes the previous module',()=>{
 let p=emptyProfile();
 const nav=(kind,extra={})=>{p.navigator=navigatorAction(p.navigator,{kind,...(kind==='start'?{}:{runId:p.navigator.active.runId}),...extra},now,()=>uuid(1),()=>seq);assert.ok(p.navigator);};
 nav('start',{track:'beginner'});nav('goal',{choice:'cross'});nav('turn',{move:'R'});nav('turn',{move:"R'"});nav('check');
 const before=structuredClone(p.navigator);assert.match(solutionDialogView(p).recommendation,/Wiederholungsplan/);p=start('cross',p);assert.deepEqual(p.navigator,before);
});
test('A closed loop can teach cause and effect but never grants novelty proof; temporary layer losses are restored',()=>{
 let p=choose(start('first')),v=replay(p),initial=v.state;
 assert.ok(transferMet('cross',initial));
 p=plan(p,['R',"R'"]);const e=replay(p).evaluation;
 assert.equal(e.changed,false);assert.equal(e.effect,'same');assert.ok(e.restored.includes('cross'));assert.equal(e.displaced.length,0);
 p=predict(p);p=action(p,'apply');v=replay(p);assert.equal(v.state,initial);assert.equal(v.independent,0);assert.equal(v.loops,1);
});
test('A replay terminates at the bounded round count and refuses further events',()=>{
 const p=start(),run=p.solutionDialog.active,goal='cross',piece=dialogPieces(run.initial,goal).find(p=>p.correct).key,plan=['R',"R'"],e=evaluateDialogPlan(run.initial,goal,piece,plan);
 const events=[{goal}];for(let i=0;i<DIALOG_LIMIT.rounds;i++)events.push({piece},{plan},{position:e.position},{effect:e.effect},'discard');
 const ended={...run,events,state:'Limit',finishedAt:now};
 assert.equal(replaySolutionDialog(ended).limited,true);assert.equal(replaySolutionDialog(ended).turns,0);
 assert.deepEqual(cleanSolutionDialog({version:1,active:ended,records:[]}).active,ended);
 assert.equal(replaySolutionDialog({...ended,events:[...events,{piece}]}),null);
});

test('Reactive Vue profiles are safely copied and replayed without structured-cloning proxies',()=>{
 let p=choose(start());p=plan(p,reference(p));const reactiveProfile=reactive(p);assert.equal(solutionDialogView(reactiveProfile).replay.phase,'position');assert.deepEqual(sanitizeProfile(reactiveProfile).solutionDialog,p.solutionDialog);const next=solutionDialogAction(reactiveProfile,{kind:'position',runId:p.solutionDialog.active.runId,choice:replay(p).evaluation.position},now);assert.ok(next);
});
