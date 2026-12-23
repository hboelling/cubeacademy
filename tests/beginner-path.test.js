import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {emptyBeginner,beginnerAction,beginnerView,cleanBeginner,INTRO_TASKS,INTRO_LIMIT,FIRST_CUBE_LIMIT,correctIndices,correctPick,replayIntro,replayFirstCube,beginnerBadges,BEGINNER_PHASES,phaseFor} from '../src/beginner-path.js';
import {verifiedRoute,advanceRoute,phaseMoves} from '../src/beginner-path-coach.js';
import {solveBeginner} from '../src/beginner-solver.js';
import {goals} from '../src/course.js';
import {SOLVED,applyMove,stateFromMoves,inverseSeq,movesOf,grid} from '../src/cube-rules.js';
const NOW=Date.UTC(2026,11,22,18);
const GUIDED=movesOf("R U2 F D L2 B R2 U F' D2 L B'");
const SOLO=movesOf("B U2 R D' F2 L B2 U L' D2 R F' B U' R2 D F' L2 B' U");
const ALTERNATE=movesOf("F U R' D2 B L' F2 U' R2 D L B2");
const action=(p,input,makeScramble=n=>n===12?GUIDED:SOLO)=>beginnerAction(p,input,NOW,randomUUID,makeScramble);
function completeIntro(p=emptyBeginner()){
 for(let i=0;i<INTRO_TASKS.length;i++){
  const t=INTRO_TASKS[i],a=t.kind==='pick'?{kind:'pick',index:correctIndices(t)[0]}:{kind:'introTurn',move:t.move};
  p=action(p,{...a,taskId:t.id});assert.ok(p);
  if(i<INTRO_TASKS.length-1){p=action(p,{kind:'next',taskId:t.id});assert.ok(p);}
 }
 return p;
}
function start(p,mode){const q=action(p,{kind:'start',mode});assert.ok(q);return q;}
function turn(p,mode,move){
 const q=action(p,{kind:'turn',mode,runId:p[mode].runId,move});assert.ok(q);return q;
}
function solve(p,mode,seq){for(const move of seq){if(p[mode].state==='Bestanden')break;p=turn(p,mode,move);}return p;}

test('Five beginner tasks identify actual physical pieces or require a solved legal cube',()=>{
 const sizes=[1,2,3];
 for(let i=0;i<3;i++){
  const t=INTRO_TASKS[i],indices=correctIndices(t);
  assert.equal(indices.length,sizes[i]);assert.equal(new Set(indices.map(i=>grid[i].pos.join(','))).size,1);
  for(let n=0;n<54;n++)assert.equal(correctPick(t,n),indices.includes(n));
  assert.equal(correctPick(t,54),false);
 }
 for(const t of INTRO_TASKS.slice(3)){
  assert.notEqual(t.initial,SOLVED);assert.equal(applyMove(t.initial,t.move),SOLVED);
 }
 assert.equal(beginnerView(emptyBeginner()).completed,0);
 assert.equal(beginnerView(completeIntro()).introDone,true);
});
test('Intro completion requires correct picks, not clicking next; errors increase help and progress persists',()=>{
 let p=emptyBeginner(),task=INTRO_TASKS[0];
 assert.equal(action(p,{kind:'next',taskId:task.id}),null);
 assert.equal(action(p,{kind:'start',mode:'guided'}),null);
 assert.equal(action(p,{kind:'pick',taskId:'corner',index:22}),null);
 for(const index of [0,1])p=action(p,{kind:'pick',taskId:task.id,index});
 assert.equal(beginnerView(p).completed,0);assert.equal(beginnerView(p).extraSupport,true);
 p=action(p,{kind:'pick',taskId:task.id,index:correctIndices(task)[0]});
 assert.equal(beginnerView(p).completed,1);
 assert.equal(action(p,{kind:'pick',taskId:task.id,index:22}),null);
 assert.deepEqual(cleanBeginner(p),p);
 p=action(p,{kind:'next',taskId:task.id});assert.equal(beginnerView(p).task.id,'edge');
});
test('Bounded intro retries preserve previous completed tasks and correct undo restores actual state',()=>{
 let p=emptyBeginner();
 for(let i=0;i<INTRO_LIMIT;i++)p=action(p,{kind:'pick',taskId:'center',index:0});
 assert.equal(beginnerView(p).intro.limited,true);assert.equal(action(p,{kind:'pick',taskId:'center',index:22}),null);
 p=action(p,{kind:'introRetry',taskId:'center'});assert.equal(p.intro[0].retries,1);
 p=completeIntro(p);assert.equal(beginnerView(p).introDone,true);assert.equal(p.intro[0].retries,1);
 const task=INTRO_TASKS[3],initial=task.initial;
 assert.equal(replayIntro(task,{events:['U','undo']}).state,initial);
 assert.equal(replayIntro(task,{events:['undo']}),null);
 assert.equal(replayIntro(INTRO_TASKS[4],{events:['F','F']}).done,true);
});
test('The guided route uses real seven-stage solver, preserves cumulative goals and handles temporary changes',()=>{
 let p=start(completeIntro(),'guided');
 assert.deepEqual(p.guided.mix,GUIDED);assert.equal(beginnerView(p).mode,'guided');
 const initial=beginnerView(p).view.state,solution=solveBeginner(initial),route=verifiedRoute(initial,solution);
 assert.ok(route.length>0&&route.length<FIRST_CUBE_LIMIT);
 assert.equal(route.at(-1).after,SOLVED);
 let remain=route,state=initial;
 for(const phase of solution){
  for(const move of phase.moves){
   if(p.guided.state==='Bestanden')break;
   assert.equal(remain[0].before,state);const next=applyMove(state,move);
   assert.ok(phaseMoves(remain).length);
   remain=advanceRoute(remain,state,move,next);assert.ok(remain);
   p=turn(p,'guided',move);state=next;
  }
  assert.ok(goals[phase.id](state));
 }
 assert.equal(p.guided.state,'Bestanden');
 assert.equal(beginnerView(p).mode,'solo');assert.equal(beginnerView(p).guidedDone,true);
 assert.equal(beginnerBadges[0].earned({beginner:p}),true);
 assert.equal(beginnerBadges[1].earned({beginner:p}),false);
 assert.equal(xpOf({...emptyProfile(),beginner:p}),0);
});
test('A different legal path is allowed; off-route turns invalidate cached instructions and undo restores',()=>{
 let p=start(completeIntro(),'guided'),state=beginnerView(p).view.state;
 const route=verifiedRoute(state,solveBeginner(state));
 const alternative=route[0].move==='U'?'R':'U';
 p=turn(p,'guided',alternative);
 assert.equal(advanceRoute(route,state,alternative,beginnerView(p).view.state),null);
 p=action(p,{kind:'undo',mode:'guided',runId:p.guided.runId});assert.ok(p);assert.equal(beginnerView(p).view.state,state);
 assert.equal(beginnerView(p).view.undos,1);
 const solved=solve(p,'guided',inverseSeq(GUIDED));assert.equal(solved.guided.state,'Bestanden');
});
test('Solo test is locked until guided solve, uses a distinct fresh state, disallows undo and hints, never awards duplicate XP',()=>{
 let p=start(completeIntro(),'guided');
 assert.equal(action(p,{kind:'start',mode:'solo'}),null);
 p=solve(p,'guided',inverseSeq(GUIDED));
 p=start(p,'solo');assert.notEqual(stateFromMoves(p.solo.mix),stateFromMoves(p.guided.mix));
 for(const kind of ['undo','hint','solve','complete','plan'])assert.equal(action(p,{kind,mode:'solo',runId:p.solo.runId}),null);
 p=solve(p,'solo',inverseSeq(SOLO));
 assert.equal(p.solo.state,'Bestanden');assert.equal(beginnerView(p).done,true);assert.ok(beginnerBadges.every(b=>b.earned({beginner:p})));
 assert.equal(action(p,{kind:'restart',mode:'solo',runId:p.solo.runId}),null);
 assert.equal(action(p,{kind:'start',mode:'solo'}),null);
 assert.deepEqual(sanitizeProfile({...emptyProfile(),beginner:p}).beginner,p);
 assert.equal(xpOf({...emptyProfile(),beginner:p}),0);
});
test('Run identity and action schemas reject forged progress, custom initial states and invalid actions',()=>{
 let p=completeIntro();
 for(const x of [{kind:'start',mode:'guided',mix:GUIDED},{kind:'start',mode:'guided',initial:SOLVED},{kind:'start',mode:'guided',xp:200},{kind:'start',mode:'solo'},{kind:'complete',mode:'guided'}])assert.equal(action(p,x),null);
 p=start(p,'guided');
 const base={kind:'turn',mode:'guided',runId:p.guided.runId,move:'R'};
 for(const patch of [{runId:randomUUID()},{move:'X'},{move:'U3'},{state:SOLVED},{success:true},{xp:100},{mode:'solo'}])assert.equal(action(p,{...base,...patch}),null);
 assert.equal(action(p,{kind:'start',mode:'guided'}),null);
 const first=p.guided.runId;
 assert.equal(action(p,{kind:'restart',mode:'guided',runId:randomUUID()},()=>ALTERNATE),null);
 p=action(p,{kind:'restart',mode:'guided',runId:first},()=>ALTERNATE);
 assert.ok(p);assert.notEqual(p.guided.runId,first);assert.equal(p.guided.attempts,2);assert.equal(p.guided.events.length,0);
 assert.equal(action(p,{...base,runId:first}),null);
});
test('Limit bounds legal replay and can restart without claiming success',()=>{
 let p=start(completeIntro(),'guided');
 for(let i=0;i<FIRST_CUBE_LIMIT;i++)p=turn(p,'guided','U');
 assert.equal(p.guided.state,'Limit');assert.equal(beginnerView(p).view.limited,true);
 assert.equal(action(p,{kind:'turn',mode:'guided',runId:p.guided.runId,move:'U'}),null);
 assert.equal(beginnerBadges[0].earned({beginner:p}),false);
 p=action(p,{kind:'restart',mode:'guided',runId:p.guided.runId},()=>ALTERNATE);
 assert.equal(p.guided.state,'Aktiv');assert.equal(p.guided.attempts,2);
});
test('Corrupt stored data must not fabricate stage or solve evidence',()=>{
 const p=start(completeIntro(),'guided'),bad={...p.guided,state:'Bestanden',finishedAt:NOW};
 assert.equal(cleanBeginner({...p,guided:bad}).guided,null);
 assert.equal(cleanBeginner({...p,intro:[{events:[54]}]}).intro[0].events.length,0);
 assert.equal(cleanBeginner({...p,intro:[{events:[]},...p.intro.slice(1)]}).guided,null);
 assert.equal(cleanBeginner({...p,guided:{...p.guided,events:Array(FIRST_CUBE_LIMIT+1).fill('U')}}).guided,null);
 assert.equal(replayFirstCube({...p.guided,events:['undo']},'solo'),null);
 assert.equal(sanitizeProfile({version:2,completed:['basics']}).beginner.intro.length,1);
});
test('Failed or invalid worker results do not become hints',()=>{
 const state=stateFromMoves(GUIDED),p=solveBeginner(state);
 assert.equal(verifiedRoute(state,p.slice(1)),null);
 for(const patch of [{id:'wrong'},{moves:['X']},{moves:[],groups:[]},{groups:[0]},{groups:[999]}]){
  assert.equal(verifiedRoute(state,[{...p[0],...patch},...p.slice(1)]),null);
 }
 assert.equal(verifiedRoute('invalid',p),null);
 assert.equal(phaseFor(SOLVED),null);
});
