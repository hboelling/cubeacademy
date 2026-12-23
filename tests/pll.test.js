import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {applyMove,SOLVED,stateFromMoves,inverseSeq,movesOf} from '../src/cube-rules.js';
import {goals} from '../src/course.js';
import {ollGoal,analyzeOLL} from '../src/oll-engine.js';
import {analyzeF2L} from '../src/f2l-engine.js';
import {inspectCube} from '../src/physical-rules.js';
import {analyzePLL,pllCases,pllCaseId,pllVariant,pllPattern,pllPatternKey,pllGoal,permutationCoverage,pllStates,pllCornersHome,PLL_ALIGNMENT_ID,pllQuizChoices,pllTurnImpact} from '../src/pll-engine.js';
import {emptyPLL,cleanPLL,pllAction,pllState,pllStats,pllBadges,PLL_LIMIT} from '../src/pll-training.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';

const bank=pllCases(),id=bank[0].id,DAY=86400000,now=1700000000000;
const start=(p,caseId=id,guided=false,t=now)=>pllAction(p,{kind:'start',source:'case',guided,caseId},t,randomUUID);
const act=(p,kind,extra={},t=now)=>pllAction(p,{kind,runId:p.active.runId,...extra},t);
function recognize(p,correct=true,t=now){
 const pattern=pllPattern(p.active.initial),options=pllQuizChoices(p.active.caseId,p.active.variant??0);
 return act(p,'recognize',{headlights:pattern.headlights,bars:pattern.bars,caseChoice:correct?pattern.id:options.find(c=>c.id!==pattern.id).id},t);
}
function finish(p,t=now){
 const path=analyzePLL(pllState(p.active)).paths[0];
 for(const move of path.moves){if(p.active.state!=='Aktiv')break;p=act(p,'turn',{move},t);assert.ok(p);}
 assert.equal(p.active.state,'Bestanden');return p;
}

test('PLL full pattern recognition and two distinct independent variants give bounded XP',()=>{
 let p=start(emptyPLL());p=recognize(p);assert.ok(p.active.recognition.correct);
 const v=p.active.variant;assert.equal(recognize(p),null);p=finish(p);assert.equal(pllStats(p,now).xp,0);assert.equal(p.items[id].dueAt,now+DAY);
 p=start(p,id,false,now+DAY);assert.notEqual(p.active.variant,v);p=recognize(p,true,now+DAY);p=finish(p,now+DAY);
 assert.equal(pllStats(p,now).xp,15);assert.equal(p.items[id].dueAt,now+4*DAY);
 assert.equal(p.items[id].independent.length,2);
 for(let i=0;i<5;i++)p=finish(recognize(start(p)));
 assert.equal(pllStats(p,now).xp,15);assert.equal(p.items[id].independent.length,4);assert.equal(p.items[id].streak,4);
 assert.equal(xpOf(sanitizeProfile({...emptyProfile(),pll:p})),15);
});

test('PLL adaptive repetition selects due patterns before new patterns',()=>{
 let p=finish(recognize(start(emptyPLL())));
 const tomorrow=now+DAY;
 assert.equal(pllStats(p,tomorrow).due,1);
 let review=pllAction(p,{kind:'start',source:'adaptive',guided:false},tomorrow,randomUUID);assert.equal(review.active.caseId,id);
 let newCase=pllAction(p,{kind:'start',source:'adaptive',guided:false},now,randomUUID);assert.notEqual(newCase.active.caseId,id);
 review=finish(recognize(review,true,tomorrow),tomorrow);
 assert.equal(review.items[id].dueAt,tomorrow+3*DAY);
 assert.equal(pllStats(review,tomorrow).due,0);
});

test('PLL wrong pattern, guidance, imports and omitted recognition cannot earn competence XP',()=>{
 let p=start(emptyPLL());p=recognize(p,false);assert.equal(p.active.recognition.correct,false);p=finish(p);assert.equal(p.items[id].independent.length,0);
 p=start(p);p=recognize(p);p=act(p,'hint');p=finish(p);assert.equal(p.items[id].independent.length,0);
 p=pllAction(p,{kind:'start',source:'import',initial:bank[0].state},now,randomUUID);assert.ok(p.active.assisted);p=finish(p);assert.equal(p.items[id].guided,2);
 p=finish(start(p));assert.equal(p.items[id].independent.length,0);assert.equal(pllStats(p).xp,0);
});

test('PLL strict inputs, revision-friendly replay, undo cost, bounded histories and migration',()=>{
 let p=start(emptyPLL()),a=p.active,before=pllState(a);
 assert.equal(pllAction(p,{kind:'turn',runId:randomUUID(),move:'R'}),null);
 assert.equal(act(p,'turn',{move:'X'}),null);assert.equal(act(p,'turn',{move:'R',xp:999}),null);
 assert.equal(act(p,'recognize',{headlights:5,bars:1,caseChoice:'x'}),null);
 assert.equal(pllAction(emptyPLL(),{kind:'start',source:'case',caseId:id,guided:false,initial:a.initial}),null);
 p=act(p,'turn',{move:'D'});p=act(p,'undo');assert.equal(pllState(p.active),before);assert.equal(p.active.turns,2);assert.equal(recognize(p),null);
 p.active.turns=PLL_LIMIT;assert.equal(act(p,'turn',{move:'D'}),null);assert.ok(act(p,'abandon'));
 assert.equal(cleanPLL({...p,active:{...p.active,state:'Bestanden'}}).active,null);
 assert.deepEqual(sanitizeProfile({version:2}).pll,emptyPLL());
 const raw={version:1,items:Object.fromEntries(bank.map(c=>[c.id,{independent:[0,1]}]))};
 assert.equal(pllStats(raw).xp,315);assert.ok(pllBadges.every(b=>b.earned({pll:raw})));
});

test('PLL exhaustively covers 288 legal states, 21 classes and alignment; both plans solve the whole cube',()=>{
 assert.deepEqual(permutationCoverage(),{permutations:288,corners:288,edges:12,cases:21});
 const states=pllStates();assert.equal(new Set(states).size,288);
 const classes=new Set();let align=0;
 for(const s of states){
  assert.ok(inspectCube(s).ok);assert.ok(ollGoal(s));
  const a=analyzePLL(s);classes.add(pllCaseId(s));
  if(pllCaseId(s)===PLL_ALIGNMENT_ID)align++;
  if(s===SOLVED){assert.equal(a.stage,'done');continue;}
  assert.equal(a.stage,pllCaseId(s)===PLL_ALIGNMENT_ID?'alignment':'pll');
  assert.ok(a.paths[1].moves.length<=a.paths[0].moves.length);
  for(const path of a.paths){
   let current=s;
   for(const block of path.blocks){
    assert.equal(block.beforeState,current);
    if(block.stage==='Kanten platzieren')assert.ok(pllCornersHome(current));
    current=block.moves.reduce(applyMove,current);
    assert.equal(current,block.endState);assert.ok(ollGoal(current));assert.ok(inspectCube(current).ok);
    if(block.stage==='Kanten platzieren')assert.ok(pllCornersHome(current));
   }
   assert.equal(current,SOLVED);assert.equal(path.endState,SOLVED);
  }
  assert.equal(pllCaseId(applyMove(s,'D')),pllCaseId(s));
 }
 assert.equal(classes.size,22);assert.equal(align,4);
 for(const c of bank){
  const variants=Array.from({length:4},(_,v)=>pllVariant(c.id,v));
  assert.equal(new Set(variants).size,4);
  for(let v=0;v<4;v++){assert.equal(pllCaseId(variants[v]),c.id);assert.equal(new Set(pllQuizChoices(c.id,v).map(x=>x.id)).size,4);}
 }
});
test('PLL checks prerequisites, actual turn impact and alignment-only imports',()=>{
 assert.equal(analyzePLL(applyMove(SOLVED,'R')).stage,'f2l');
 const unoriented=stateFromMoves(movesOf("R D R' D R D2 R'"));
 assert.ok(goals.middle(unoriented));assert.equal(analyzePLL(unoriented).stage,'oll');
 assert.throws(()=>analyzePLL(''));
 const s=bank[0].state,move=analyzePLL(s).paths[0].moves[0],effect=pllTurnImpact(s,move);
 assert.equal(effect.next,applyMove(s,move));assert.equal(effect.protected,ollGoal(effect.next));assert.deepEqual(effect.after,pllPattern(effect.next));
 assert.equal(pllAction(emptyPLL(),{kind:'start',source:'import',initial:unoriented}),null);
 assert.equal(pllAction(emptyPLL(),{kind:'start',source:'case',guided:false,caseId:PLL_ALIGNMENT_ID}),null);
 let p=pllAction(emptyPLL(),{kind:'start',source:'import',initial:applyMove(SOLVED,'D')},now,randomUUID);
 assert.ok(p.active.assisted);p=finish(p);assert.equal(pllState(p.active),SOLVED);assert.equal(pllStats(p).xp,0);assert.equal(p.items[PLL_ALIGNMENT_ID].guided,1);assert.equal(p.items[PLL_ALIGNMENT_ID].dueAt,0);assert.deepEqual(p.items[PLL_ALIGNMENT_ID].independent,[]);
});
test('CFOP from 36 deterministic scrambles: cross, four F2L pairs, OLL, PLL',()=>{
 const moves=movesOf("U U' U2 R R' R2 F F' F2 D D' D2 L L' L2 B B' B2");
 for(let i=1;i<=36;i++){
  let seed=i*8371,initial=SOLVED;
  for(let j=0;j<20;j++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;initial=applyMove(initial,moves[seed%moves.length]);}
  let s=initial;
  for(let k=0;k<5&&!goals.middle(s);k++){const a=analyzeF2L(s);assert.ok(a.candidates.length);s=a.candidates[0].moves.reduce(applyMove,s);assert.ok(goals.cross(s));}
  assert.ok(goals.middle(s));
  if(!ollGoal(s)){const a=analyzeOLL(s);s=a.paths[0].moves.reduce(applyMove,s);}
  assert.ok(ollGoal(s));
  if(s!==SOLVED){const a=analyzePLL(s);s=a.paths[0].moves.reduce(applyMove,s);}
  assert.equal(s,SOLVED);
 }
});
