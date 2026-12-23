import test from 'node:test';
import assert from 'node:assert/strict';
import Cube from '../vendor/cubejs/index.js';
import {speedCases,speedCase,phaseGoal,speedState,speedAction,emptySpeed,speedStats,cleanSpeed,referenceMove,recommendSpeed} from '../src/speed.js';
import {stateFromMoves,inverseSeq,SOLVED,movesOf} from '../src/cube-rules.js';
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const begin=(p,caseId,guided=false,now=1000,makeScramble)=>speedAction(p,{kind:'start',caseId,guided},now,()=>id,makeScramble);
const act=(p,kind,now,rest={})=>speedAction(p,{kind,runId:p.active.runId,...rest},now);
test('V16 all 25 CFOP cases are legal, distinct, reach exact goals, and preserve prior phase at start',()=>{
 assert.equal(speedCases.length,25);
 const states=new Set();
 for(const c of speedCases){
  const base=stateFromMoves(c.base);assert.ok(!phaseGoal(c.phase,base),c.title);
  assert.ok(!states.has(base),c.title);states.add(base);
  if(c.phase==='f2l')assert.ok(phaseGoal('cross',base),c.title);
  if(c.phase==='oll')assert.ok(phaseGoal('f2l',base),c.title);
  if(c.phase==='pll')assert.ok(phaseGoal('oll',base),c.title);
  const external=new Cube();external.move(c.base.join(' '));assert.equal(external.asString(),base,c.title);
  assert.equal(stateFromMoves([...c.base,...c.moves]),SOLVED,c.title);
 }
});
test('V16 independent alternative path is accepted and awards XP once',()=>{
 let p=begin(emptySpeed(),'cf2');p=act(p,'turn',2000,{move:'R2'});p=act(p,'turn',2500,{move:'L2'});
 assert.equal(p.active.state,'Bestanden');assert.equal(p.active.elapsedMs,1500);assert.equal(p.items.cf2.bestMoves,2);assert.equal(speedStats(p).xp,20);
 assert.ok(p.active.deviations>0);assert.equal(act(p,'turn',2600,{move:'U'}),null);
 p=begin(p,'cf2',false,3000);for(const move of speedCase('cf2').moves)p=act(p,'turn',4000,{move});
 assert.equal(speedStats(p).xp,20);assert.equal(p.items.cf2.independent,2);
});
test('V16 guided attempt and late hint never award records or XP',()=>{
 let p=begin(emptySpeed(),'cf0',true);p=act(p,'turn',3000,{move:'R2'});
 assert.equal(p.items.cf0.guided,1);assert.equal(p.items.cf0.bestMs,0);assert.equal(speedStats(p).xp,0);
 p=begin(p,'cf0',false,4000);p=act(p,'hint',5000);assert.equal(act(p,'hint',5100),null);p=act(p,'turn',6000,{move:'R2'});
 assert.equal(p.items.cf0.hints,1);assert.equal(speedStats(p).xp,0);
});
test('V16 reference recovery returns to known path through a multi-turn detour',()=>{
 let p=begin(emptySpeed(),'cf0',true);p=act(p,'turn',1100,{move:'U'});p=act(p,'turn',1200,{move:'F'});
 for(let i=0;i<5&&p.active.state==='Aktiv';i++){const r=referenceMove(p.active);assert.ok(r);p=act(p,'turn',1300+i*100,{move:r.move});}
 assert.equal(p.active.state,'Bestanden');assert.equal(speedStats(p).xp,0);
});
test('V16 full run has verified intermediate goals, first-turn clock and separate records',()=>{
 const base=movesOf("R U F2 L D B2 R' U2 L' B D2 F R2 U' B' L2 D' F' R U");
 let p=begin(emptySpeed(),'full',false,1000,()=>base);assert.equal(act(p,'hint',1100),null);
 const inv=inverseSeq(base);for(let i=0;i<inv.length;i++)p=act(p,'turn',2000+i*100,{move:inv[i],xp:9999,elapsedMs:1});
 assert.equal(speedState(p.active),SOLVED);assert.equal(p.active.state,'Bestanden');assert.equal(p.active.elapsedMs,1900);assert.equal(p.items.full.bestMoves,20);assert.equal(speedStats(p).xp,50);
 for(const phase of ['cross','f2l','oll','pll'])assert.ok(Number.isInteger(p.active.splits[phase]));
});
test('V16 migration, invalid actions, abandoned runs, failed attempts, recommendations',()=>{
 assert.deepEqual(cleanSpeed({}),emptySpeed());
 let p=begin(emptySpeed(),'cf0');assert.equal(act(p,'turn',1100,{move:'X'}),null);
 assert.equal(speedAction(p,{kind:'turn',runId:'wrong',move:'R2'},1100),null);
 p=begin(p,'cf1',false,1200);assert.equal(p.items.cf0.abandoned,1);
 p=act(p,'turn',1300,{move:'U'});p=act(p,'stop',1400);assert.equal(p.items.cf1.failed,1);assert.equal(recommendSpeed(p,'cross').id,'cf1');assert.equal(speedStats(p).xp,0);
 assert.deepEqual(cleanSpeed(p),p);
});
