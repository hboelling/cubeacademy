import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {applyMove,stateFromMoves,movesOf,inverseSeq,SOLVED} from '../src/cube-rules.js';
import {inspectCube} from '../src/physical-rules.js';
import {goals} from '../src/course.js';
import {ollGoal} from '../src/oll-engine.js';
import {PHASES,MAX_EVENTS,MAX_MOVES,MAX_PLANS,emptyIndependence,cleanIndependence,replayIndependence,independenceStats,independenceAction,independenceBadges} from '../src/independence.js';
import {guideFor,patternFeedback} from '../src/independence-guide.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
const NOW=1700000000000,DAY=86400000;
const seq1=movesOf("R U2 F D L2 B R2 U F' D2 L B' R U' F2 D L' B2 R' U");
const seq2=movesOf("B U2 R D' F2 L B2 U L' D2 R F' B U' R2 D F' L2 B' U");
const start=(p,scope='full',mode='guided',seq=seq1,random=()=>0,t=NOW)=>independenceAction(p,{kind:'start',scope,mode},t,randomUUID,random,()=>scope==='cross'?seq.slice(0,12):seq);
const act=(p,kind,extra={},t=NOW)=>independenceAction(p,{kind,runId:p.active.runId,...extra},t);
function turnSeq(p,seq,t=NOW){for(const move of seq){if(p.active.state!=='Aktiv')break;p=act(p,'turn',{move},t);assert.ok(p);}return p;}
function solve(p,t=NOW){
 for(let i=0;i<30&&p.active.state==='Aktiv';i++){
  const path=guideFor(replayIndependence(p.active).state);assert.ok(path?.moves.length);
  p=turnSeq(p,path.moves,t);
 }
 assert.equal(p.active.state,'Bestanden');return p;
}

test('All five scopes start from legal exact prerequisite states and can reach their goal',()=>{
 for(const scope of ['full',...PHASES.map(p=>p.id)]){
  let p=start(emptyIndependence(),scope);
  assert.ok(p);assert.ok(inspectCube(p.active.initial).ok);
  const a=replayIndependence(p.active);assert.equal(a.phase,scope==='full'?'cross':scope);
  p=solve(p);const r=replayIndependence(p.active);assert.ok(r.done);
  assert.ok(PHASES[scope==='full'?3:PHASES.findIndex(x=>x.id===scope)].check(r.state));
  assert.equal(independenceStats(p).xp,0);
 }
});
test('Two distinct full solo solutions earn exactly 200 XP; proofs survive rolling history',()=>{
 let p=start(emptyIndependence(),'full','solo',seq1);
 assert.deepEqual(p.active.scaffold,[0,0,0,0]);assert.equal(act(p,'hint'),null);assert.equal(act(p,'plan',{moves:['R'],predict:false}),null);assert.equal(act(p,'undo'),null);
 p=turnSeq(p,inverseSeq(seq1));assert.equal(p.active.state,'Bestanden');assert.equal(independenceStats(p).xp,100);
 assert.equal(start(p,'full','solo',seq1),null);
 p=start(p,'full','solo',seq2);p=turnSeq(p,inverseSeq(seq2));assert.equal(p.active.state,'Bestanden');assert.equal(independenceStats(p).xp,200);
 for(let i=0;i<16;i++){p=start(p,'f2l','guided',seq1,()=>i%7/7);assert.ok(p);p=act(p,'abandon');}
 assert.equal(p.records.length,12);assert.equal(independenceStats(p).xp,200);assert.equal(xpOf(sanitizeProfile({...emptyProfile(),independence:p})),200);
 assert.ok(independenceBadges.every(b=>b.earned({independence:p})));
 const forged=structuredClone(p);forged.proofs[0].events=[];assert.equal(independenceStats(forged).xp,100);
});
test('Progressive adaptive help, due dates and targeted recommendation follow actual phase evidence',()=>{
 let p=start(emptyIndependence(),'f2l','guided');assert.equal(replayIndependence(p.active).help,1);
 p=act(p,'hint');assert.equal(replayIndependence(p.active).help,2);
 p=act(p,'hint');assert.equal(replayIndependence(p.active).help,3);assert.equal(act(p,'hint'),null);
 p=act(p,'abandon');let stats=independenceStats(p,NOW);assert.equal(stats.recommended,'f2l');assert.equal(stats.rows[1].scaffold,2);
 p=start(p,'f2l','guided');assert.equal(replayIndependence(p.active).help,2);p=act(p,'abandon');
 p=solve(start(p,'f2l','solo',seq1,()=>.15));stats=independenceStats(p,NOW);assert.equal(stats.rows[1].scaffold,1);assert.equal(stats.rows[1].dueAt,NOW+DAY);assert.ok(!stats.rows[1].due);
 p=solve(start(p,'f2l','solo',seq1,()=>.3,NOW+DAY),NOW+DAY);stats=independenceStats(p,NOW+DAY);assert.equal(stats.rows[1].scaffold,0);assert.equal(stats.rows[1].dueAt,NOW+4*DAY);assert.equal(independenceStats(p,NOW+4*DAY).rows[1].due,true);
 p=start(p,'f2l','guided');assert.equal(replayIndependence(p.active).help,0);
});
test('Hypothetical plans are evaluated against real cube geometry without changing the cube',()=>{
 let p=start(emptyIndependence(),'f2l','guided'),a=replayIndependence(p.active),state=a.state;
 const path=guideFor(state).moves;const moves=path.slice(0,4);const after=moves.reduce(applyMove,state),actual=goals.middle(after);
 p=act(p,'plan',{moves,predict:actual});let r=replayIndependence(p.active);assert.equal(r.state,state);assert.equal(r.turns,0);assert.equal(r.lastPlan.after,after);assert.equal(r.lastPlan.correct,true);
 p=act(p,'plan',{moves,predict:!actual});r=replayIndependence(p.active);assert.equal(r.lastPlan.correct,false);assert.equal(r.rows[1].correct,1);assert.equal(r.rows[1].plans,2);
 for(let i=2;i<MAX_PLANS;i++)p=act(p,'plan',{moves,predict:actual});
 assert.equal(act(p,'plan',{moves,predict:actual}),null);assert.equal(act(p,'plan',{moves:['X'],predict:false}),null);
 p=act(p,'turn',{move:'U'});r=replayIndependence(p.active);assert.equal(r.lastPlan,null);assert.equal(r.state,applyMove(state,'U'));
});
test('Loop/Undo analysis uses state equality and never equates temporary layer disruption with failure',()=>{
 let p=start(emptyIndependence(),'pll','guided'),initial=p.active.initial;
 p=act(p,'turn',{move:'U'});assert.ok(!goals.middle(replayIndependence(p.active).state));assert.equal(replayIndependence(p.active).phase,'pll');
 p=act(p,'turn',{move:"U'"});assert.equal(replayIndependence(p.active).rows[3].loops,1);assert.equal(replayIndependence(p.active).state,initial);
 p=act(p,'turn',{move:'U'});p=act(p,'undo');const a=replayIndependence(p.active);assert.equal(a.state,initial);assert.equal(a.rows[3].undos,1);assert.equal(a.turns,4);
 assert.ok(patternFeedback(applyMove(initial,'U'),'pll').includes('vor')||patternFeedback(applyMove(initial,'U'),'pll').includes('geöffnet'));
 assert.equal(solve(p).active.state,'Bestanden');
});
test('Strict bounds, run ownership, invalid payloads, active preservation and profile migration',()=>{
 let p=start(emptyIndependence(),'pll','guided');
 assert.equal(start(p),null);assert.equal(independenceAction(p,{kind:'turn',runId:randomUUID(),move:'R'}),null);assert.equal(act(p,'turn',{move:'R',xp:1000}),null);
 assert.equal(independenceAction(emptyIndependence(),{kind:'start',scope:'full',mode:'solo',initial:SOLVED}),null);
 assert.equal(independenceAction(emptyIndependence(),{kind:'start',scope:'invalid',mode:'solo'}),null);
 assert.equal(act(p,'plan',{moves:['R','R','R','R','R'],predict:true}),null);
 assert.equal(act(p,'plan',{moves:['R'],predict:'true'}),null);
 assert.deepEqual(sanitizeProfile({version:2}).independence,emptyIndependence());
 const a=structuredClone(p.active);a.events=Array(MAX_EVENTS+1).fill('U2');assert.equal(replayIndependence(a),null);
 for(let i=0;i<MAX_MOVES;i++){p=act(p,'turn',{move:'U2'});assert.ok(p);}
 assert.equal(p.active.state,'Limit');assert.equal(act(p,'turn',{move:'R'}),null);assert.equal(independenceStats(p).xp,0);
 const b=structuredClone(p.active);b.state='Bestanden';assert.equal(cleanIndependence({version:1,active:b}).active,null);
 const c=start(emptyIndependence(),'f2l','solo');const invalid=structuredClone(c.active);invalid.events=['R','undo'];assert.equal(replayIndependence(invalid),null);
});
test('Guide completes 24 varied deterministic mixed cubes; actual milestones all reached and never exceed budget',()=>{
 const moves=movesOf("U U' U2 R R' R2 F F' F2 D D' D2 L L' L2 B B' B2");
 for(let i=1;i<=24;i++){
  let seed=i*8371,seq=[];for(let j=0;j<20;j++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;seq.push(moves[seed%moves.length]);}
  const p=start(emptyIndependence(),'full','guided',seq);
  if(!p)throw Error('invalid fixture '+i);
  let s=p.active.initial;const events=[];
  for(let j=0;j<30&&s!==SOLVED;j++){const guide=guideFor(s);assert.ok(guide?.moves.length);events.push(...guide.moves);s=guide.moves.reduce(applyMove,s);}
  assert.equal(s,SOLVED);const view=replayIndependence({...p.active,events});assert.ok(view?.done);assert.ok(view.rows.every(r=>r.reached));assert.ok(view.turns<=MAX_MOVES);
 }
});
