import test from 'node:test';
import assert from 'node:assert/strict';
import Cube from '../vendor/cubejs/index.js';
import {strategyGoals,emptyStrategy,cleanStrategy,strategyAction,strategyStats,strategyState,nextGoal,recommendedHint,analyzeRoute,goalPrefix} from '../src/strategy.js';
import {solveBeginner} from '../src/beginner-solver.js';
import {goals} from '../src/course.js';
import {SOLVED,stateFromMoves,scramble,inverseSeq,applyMove,movesOf} from '../src/cube-rules.js';
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',id2='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const base=['D','R2','D2','F2','D','L2'];
const make=(p,goal='cross')=>strategyAction(p,{kind:'start',source:'random',difficulty:6,goal},100,()=>id,()=>base);
const act=(p,kind,rest={})=>strategyAction(p,{kind,runId:p.active.runId,...rest},200);
test('V18 all seven hierarchical target prefixes verified from random legal states',()=>{
 for(let i=0;i<8;i++){const initial=stateFromMoves(scramble(20)),phases=solveBeginner(initial),seq=phases.flatMap(x=>x.moves);
  for(const g of strategyGoals){const p=goalPrefix(initial,seq,g.id);assert.ok(p);assert.ok(goals[g.id](p.reduce(applyMove,initial)));if(p.length)assert.ok(!goals[g.id](p.slice(0,-1).reduce(applyMove,initial)));}
 }
});
test('V18 Two-Phase prefix and layer prefix reach the same target from arbitrary valid facelets',()=>{
 const initial=stateFromMoves(movesOf("L2 F' R U2 B D2 R' F U"));Cube.initSolver();const fast=movesOf(Cube.fromString(initial).solve());
 const layer=solveBeginner(initial).flatMap(x=>x.moves);
 for(const g of strategyGoals){for(const seq of [fast,layer]){const p=goalPrefix(initial,seq,g.id);assert.ok(p);assert.equal(analyzeRoute(initial,p,g.id).success,true);}}
});
test('V18 loop removal and adjacent compression preserve every end sticker',()=>{
 const initial=stateFromMoves(['R2']);const seq=['F',"F'",'R','R','D','D','D','D'];const x=analyzeRoute(initial,seq,'cross');
 assert.equal(x.state,SOLVED);assert.equal(x.success,true);assert.equal(x.loopMoves,6);assert.equal(x.adjacentRemoved,1);assert.equal(x.reduction,7);assert.deepEqual(x.compact,['R2']);assert.equal(x.compact.reduce(applyMove,initial),x.state);
 for(let i=0;i<30;i++){const state=stateFromMoves(scramble(8)),q=scramble(18),a=analyzeRoute(state,[...q,'F',"F'"],'middle');assert.equal(a.compact.reduce(applyMove,state),a.state);assert.equal(a.reduction,a.moves-a.compact.length);}
});
test('V18 generated attempt earns 30 XP once, validates legal turns and preserves continuation',()=>{
 let p=make(emptyStrategy());assert.equal(p.active.ranked,true);assert.equal(act(p,'turn',{move:'X'}),null);assert.equal(strategyAction(p,{kind:'turn',runId:id2,move:'R2'}),null);
 const seq=goalPrefix(p.active.initial,inverseSeq(base),'cross');for(const move of seq)p=act(p,'turn',{move,xp:9999});assert.equal(p.active.state,'Bestanden');assert.equal(strategyStats(p).xp,30);assert.equal(act(p,'turn',{move:'U'}),null);
 const last=strategyState(p.active);const goal=nextGoal(last);if(goal){const q=strategyAction(p,{kind:'start',source:'continue',goal:'auto',runId:id},300,()=>id2);assert.equal(q.active.initial,last);assert.equal(q.active.goal,goal.id);assert.equal(q.active.ranked,true);}
 p=make(p);for(const move of seq)p=act(p,'turn',{move});assert.equal(strategyStats(p).xp,30);assert.equal(p.items.cross.independent,2);assert.deepEqual(cleanStrategy(p),p);
});
test('V18 help escalates at most three times, no independent XP after hints',()=>{
 let p=make(emptyStrategy());for(let i=0;i<3;i++){p=act(p,'hint');assert.equal(p.active.hintLevel,i+1);}assert.equal(act(p,'hint'),null);
 for(const move of goalPrefix(p.active.initial,inverseSeq(base),'cross'))p=act(p,'turn',{move});assert.equal(p.items.cross.guided,1);assert.equal(strategyStats(p).xp,0);assert.equal(recommendedHint(p,'cross'),2);
});
test('V18 imported states validated and free practice cannot grant XP/evidence',()=>{
 const initial=stateFromMoves(['R2']);let p=strategyAction(emptyStrategy(),{kind:'start',source:'import',goal:'auto',initial,ranked:true},100,()=>id);assert.equal(p.active.ranked,false);p=act(p,'turn',{move:'R2'});assert.equal(p.active.state,'Bestanden');assert.equal(strategyStats(p).xp,0);assert.deepEqual(p.items,{});
 assert.equal(strategyAction(p,{kind:'start',source:'import',goal:'cross',initial:SOLVED}),null);assert.equal(strategyAction(p,{kind:'start',source:'import',goal:'auto',initial:'x'.repeat(54)}),null);
 const impossible=[...SOLVED];[impossible[5],impossible[10]]=[impossible[10],impossible[5]];assert.equal(strategyAction(p,{kind:'start',source:'import',goal:'auto',initial:impossible.join('')}),null);
});
test('V18 migration, abandonment, failure and hint recommendation',()=>{
 assert.deepEqual(cleanStrategy({}),emptyStrategy());let p=make(emptyStrategy());p=make(p);assert.equal(p.items.cross.abandoned,1);p=act(p,'stop');assert.equal(p.items.cross.failed,1);assert.equal(recommendedHint(p,'cross'),1);assert.equal(strategyStats(p).xp,0);
});
