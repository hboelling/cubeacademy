import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {applyMove,SOLVED,stateFromMoves,inverseSeq,movesOf} from '../src/cube-rules.js';
import {goals} from '../src/course.js';
import {inspectCube} from '../src/physical-rules.js';
import {analyzeOLL,ollCases,ollCaseId,ollVariant,ollPattern,ollPatternKey,ollGoal,orientationCoverage,ollQuizChoices,ollTurnImpact} from '../src/oll-engine.js';
import {emptyOLL,cleanOLL,ollAction,ollState,ollStats,ollBadges,OLL_LIMIT} from '../src/oll-training.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';

const bank=ollCases(),id=bank[0].id,DAY=86400000,now=1700000000000;
const start=(p,caseId=id,guided=false,t=now)=>ollAction(p,{kind:'start',source:'case',guided,caseId},t,randomUUID);
const act=(p,kind,extra={},t=now)=>ollAction(p,{kind,runId:p.active.runId,...extra},t);
function recognize(p,correct=true,t=now){
 const pattern=ollPattern(p.active.initial),options=ollQuizChoices(p.active.caseId,p.active.variant??0);
 return act(p,'recognize',{shape:pattern.shape,corners:pattern.cornerCount,caseChoice:correct?pattern.id:options.find(c=>c.id!==pattern.id).id},t);
}
function finish(p,t=now){
 const path=analyzeOLL(ollState(p.active)).paths[0];
 for(const move of path.moves){if(p.active.state!=='Aktiv')break;p=act(p,'turn',{move},t);assert.ok(p);}
 assert.equal(p.active.state,'Bestanden');return p;
}

test('OLL covers all 216 legal orientation patterns and 57 rotational classes',()=>{
 assert.deepEqual(orientationCoverage(),{patterns:216,corners:27,edges:216,cases:57});
 assert.equal(new Set(bank.map(c=>c.id)).size,57);
 const patterns=new Set([ollPatternKey(SOLVED)]);
 for(const c of bank){
  const variants=[];
  for(let v=0;v<4;v++){
   const s=ollVariant(c.id,v);assert.ok(inspectCube(s).ok);assert.ok(goals.middle(s));assert.ok(!ollGoal(s));
   assert.equal(ollCaseId(s),c.id);patterns.add(ollPatternKey(s));variants.push(s);
   const options=ollQuizChoices(c.id,v);assert.equal(new Set(options.map(o=>o.id)).size,4);assert.ok(options.some(o=>o.id===c.id));
  }
  assert.equal(new Set(variants).size,4);
 }
 assert.equal(patterns.size,216);
});

test('both OLL routes solve all 228 variants, including different last-layer permutations',()=>{
 // Two legal, already-oriented last layers with different permutations.
 const pll=stateFromMoves(movesOf("R D' R D R D R D' R' D' R2"));
 assert.ok(ollGoal(pll));assert.notEqual(pll,SOLVED);
 for(const c of bank)for(let v=0;v<4;v++){
  const initial=ollVariant(c.id,v),baseline=analyzeOLL(initial);
  const permuted=inverseSeq(baseline.paths.find(p=>p.id==='direct').moves).reduce(applyMove,pll);
  assert.equal(ollPatternKey(permuted),ollPatternKey(initial));assert.notEqual(permuted,initial);
  for(const s of [initial,permuted]){
   const a=analyzeOLL(s),direct=a.paths.find(p=>p.id==='direct'),staged=a.paths.find(p=>p.id==='twoLook');
   assert.ok(direct.moves.length<=staged.moves.length);
   for(const p of a.paths){
    let state=s,edgePhase=true;
    for(const block of p.blocks){
     assert.equal(block.beforeState,state);
     if(p.id==='twoLook'&&block.stage==='Gelbe Ecken'){assert.ok(goals.yellowCross(state));edgePhase=false;}
     state=block.moves.reduce(applyMove,state);
     assert.equal(state,block.endState);assert.ok(goals.middle(state));assert.ok(inspectCube(state).ok);
     if(!edgePhase)assert.ok(goals.yellowCross(state));
    }
    assert.equal(state,p.endState);assert.ok(ollGoal(state));
   }
  }
 }
});

test('OLL prerequisite, impossible state, oriented but unsolved PLL, and actual turn effect',()=>{
 const mixed=applyMove(SOLVED,'R');
 assert.equal(analyzeOLL(mixed).stage,'f2l');assert.equal(analyzeOLL(applyMove(SOLVED,'D')).stage,'done');assert.ok(ollGoal(applyMove(SOLVED,'D')));assert.ok(!goals.solved(applyMove(SOLVED,'D')));
 const invalid=[...SOLVED];[invalid[5],invalid[10]]=[invalid[10],invalid[5]];
 assert.throws(()=>analyzeOLL(invalid.join('')));assert.throws(()=>analyzeOLL(''));
 const s=bank[0].state,move=analyzeOLL(s).paths[0].moves[0],effect=ollTurnImpact(s,move);
 assert.equal(effect.next,applyMove(s,move));assert.equal(effect.protected,goals.middle(effect.next));assert.deepEqual(effect.after,ollPattern(effect.next));
 assert.equal(ollAction(emptyOLL(),{kind:'start',source:'import',initial:mixed}),null);
 assert.equal(ollAction(emptyOLL(),{kind:'start',source:'import',initial:invalid.join('')}),null);
 assert.equal(ollAction(emptyOLL(),{kind:'start',source:'import',initial:SOLVED}),null);
});

test('OLL full pattern recognition and two distinct independent variants give bounded XP',()=>{
 let p=start(emptyOLL());p=recognize(p);assert.ok(p.active.recognition.correct);
 const v=p.active.variant;assert.equal(recognize(p),null);p=finish(p);assert.equal(ollStats(p,now).xp,0);assert.equal(p.items[id].dueAt,now+DAY);
 p=start(p,id,false,now+DAY);assert.notEqual(p.active.variant,v);p=recognize(p,true,now+DAY);p=finish(p,now+DAY);
 assert.equal(ollStats(p,now).xp,10);assert.equal(p.items[id].dueAt,now+4*DAY);
 assert.equal(p.items[id].independent.length,2);
 for(let i=0;i<5;i++)p=finish(recognize(start(p)));
 assert.equal(ollStats(p,now).xp,10);assert.equal(p.items[id].independent.length,4);assert.equal(p.items[id].streak,4);
 assert.equal(xpOf(sanitizeProfile({...emptyProfile(),oll:p})),10);
});

test('OLL adaptive repetition selects due patterns before new patterns',()=>{
 let p=finish(recognize(start(emptyOLL())));
 const tomorrow=now+DAY;
 assert.equal(ollStats(p,tomorrow).due,1);
 let review=ollAction(p,{kind:'start',source:'adaptive',guided:false},tomorrow,randomUUID);assert.equal(review.active.caseId,id);
 let newCase=ollAction(p,{kind:'start',source:'adaptive',guided:false},now,randomUUID);assert.notEqual(newCase.active.caseId,id);
 review=finish(recognize(review,true,tomorrow),tomorrow);
 assert.equal(review.items[id].dueAt,tomorrow+3*DAY);
 assert.equal(ollStats(review,tomorrow).due,0);
});

test('OLL wrong pattern, guidance, imports and omitted recognition cannot earn competence XP',()=>{
 let p=start(emptyOLL());p=recognize(p,false);assert.equal(p.active.recognition.correct,false);p=finish(p);assert.equal(p.items[id].independent.length,0);
 p=start(p);p=recognize(p);p=act(p,'hint');p=finish(p);assert.equal(p.items[id].independent.length,0);
 p=ollAction(p,{kind:'start',source:'import',initial:bank[0].state},now,randomUUID);assert.ok(p.active.assisted);p=finish(p);assert.equal(p.items[id].guided,2);
 p=finish(start(p));assert.equal(p.items[id].independent.length,0);assert.equal(ollStats(p).xp,0);
});

test('OLL strict inputs, revision-friendly replay, undo cost, bounded histories and migration',()=>{
 let p=start(emptyOLL()),a=p.active,before=ollState(a);
 assert.equal(ollAction(p,{kind:'turn',runId:randomUUID(),move:'R'}),null);
 assert.equal(act(p,'turn',{move:'X'}),null);assert.equal(act(p,'turn',{move:'R',xp:999}),null);
 assert.equal(act(p,'recognize',{shape:'Kreuz',corners:1,caseChoice:'x'}),null);
 assert.equal(ollAction(emptyOLL(),{kind:'start',source:'case',caseId:id,guided:false,initial:a.initial}),null);
 p=act(p,'turn',{move:'D'});p=act(p,'undo');assert.equal(ollState(p.active),before);assert.equal(p.active.turns,2);assert.equal(recognize(p),null);
 p.active.turns=OLL_LIMIT;assert.equal(act(p,'turn',{move:'D'}),null);assert.ok(act(p,'abandon'));
 assert.equal(cleanOLL({...p,active:{...p.active,state:'Bestanden'}}).active,null);
 assert.deepEqual(sanitizeProfile({version:2}).oll,emptyOLL());
 const raw={version:1,items:Object.fromEntries(bank.map(c=>[c.id,{independent:[0,1]}]))};
 assert.equal(ollStats(raw).xp,570);assert.ok(ollBadges.every(b=>b.earned({oll:raw})));
});
