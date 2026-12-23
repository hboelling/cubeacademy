import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {analyzeF2L,solvedPairs,pairStatus,turnImpact} from '../src/f2l-engine.js';
import {emptyF2L,f2lAction,f2lState,f2lStats,cleanF2L,F2L_LIMIT,f2lBadges} from '../src/f2l-training.js';
import {applyMove,stateFromMoves,SOLVED,faces} from '../src/cube-rules.js';
import {goals} from '../src/course.js';
import {inspectCube} from '../src/physical-rules.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';

let seed=2600;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;}
function mixing(n=20){const seq=[];while(seq.length<n){const face=faces[Math.floor(random()*6)];if(face!==seq.at(-1)?.[0])seq.push(face+['',"'","2"][Math.floor(random()*3)]);}return seq;}
const practice=stateFromMoves(["R","D","R'","F'","D2","F","L","D'","L'","D"]);
const start=(raw,seq,guide=false)=>f2lAction(raw,{kind:'start',source:'random',guided:guide},1,randomUUID,()=>seq);
const action=(p,kind,extra={})=>f2lAction(p,{kind,runId:p.active.runId,...extra},2);
function finish(p){
 for(let stage=0;p.active.state==='Aktiv'&&stage<6;stage++){
  const result=analyzeF2L(f2lState(p.active));
  assert.ok(result.candidates.length);
  for(const move of result.candidates[0].moves){if(p.active.state!=='Aktiv')break;p=action(p,'turn',{move});assert.ok(p);}
 }
 assert.equal(p.active.state,'Bestanden');
 return p;
}
test('F2L: four labelled corner-edge pairs and sample with cross',()=>{
 assert.equal(goals.cross(practice),true);assert.equal(goals.middle(practice),false);
 const a=analyzeF2L(practice);
 assert.equal(a.stage,'pairs');assert.equal(a.pairs.length,4);assert.ok(a.candidates.length>0);
 assert.equal(pairStatus(SOLVED).filter(x=>x.solved).length,4);
 assert.equal(analyzeF2L(SOLVED).stage,'done');
});
test('F2L: every open pair gets a verified candidate for 120 arbitrary scrambles',()=>{
 for(let i=0;i<120;i++){
  let state=stateFromMoves(mixing()),rounds=0;
  while(!goals.middle(state)){
   const a=analyzeF2L(state);assert.ok(rounds++<5);
   if(a.stage==='pairs'){
    assert.equal(a.candidates.length,4-a.protected.length);
    assert.equal(a.candidates[0].moves.length,Math.min(...a.candidates.map(c=>c.moves.length)));
    for(const c of a.candidates){
     let next=state,offset=0;
     for(const count of c.groups){
      for(const move of c.moves.slice(offset,offset+count)){const effect=turnImpact(next,move,c.id,c.protected);assert.equal(effect.pieces.length,2);next=applyMove(next,move);}
      offset+=count;assert.ok(goals.cross(next));assert.ok(c.protected.every(id=>solvedPairs(next).includes(id)));
     }
     assert.equal(offset,c.moves.length);
     assert.ok(solvedPairs(next).includes(c.id));assert.deepEqual(solvedPairs(next),c.completed);
     assert.ok(inspectCube(next).ok);
    }
   }
   state=a.candidates[0].moves.reduce(applyMove,state);
   assert.ok(goals.cross(state));
  }
  assert.ok(goals.middle(state));
 }
});
test('F2L: malformed facelets and impossible flipped edge are rejected',()=>{
 const flipped=[...SOLVED];[flipped[5],flipped[10]]=[flipped[10],flipped[5]];
 for(const invalid of ['',null,'U'.repeat(54),flipped.join('')]){
  assert.throws(()=>analyzeF2L(invalid));assert.equal(f2lAction(emptyF2L(),{kind:'start',source:'import',initial:invalid}),null);
 }
});
test('F2L: imports and hints never earn competence XP, undo counts and run limit is enforced',()=>{
 let p=f2lAction(emptyF2L(),{kind:'start',source:'import',initial:practice});
 assert.equal(p.active.assisted,true);assert.equal(action(p,'turn',{move:'X'}),null);
 assert.equal(action(p,'turn',{move:'R',xp:999}),null);
 const before=f2lState(p.active);p=action(p,'turn',{move:'D'});p=action(p,'undo');assert.equal(f2lState(p.active),before);assert.equal(p.active.turns,2);
 p=finish(p);assert.equal(f2lStats(p).xp,0);assert.equal(p.guided,1);
 p=start(p,mixing());p=action(p,'hint');p=finish(p);assert.equal(p.independent.length,0);assert.equal(p.guided,2);
 p=start(p,mixing());p.active.turns=F2L_LIMIT;assert.equal(action(p,'turn',{move:'R'}),null);assert.ok(action(p,'abandon'));
});
test('F2L: two different server-generated independent starts earn a one-time award',()=>{
 const seq=mixing();let p=finish(start(emptyF2L(),seq));assert.equal(f2lStats(p).xp,0);
 p=finish(start(p,seq));assert.equal(p.independent.length,1);
 p=finish(start(p,mixing()));assert.equal(f2lStats(p).xp,30);assert.ok(f2lBadges[0].earned({f2l:p}));
 p=finish(start(p,mixing()));assert.equal(f2lStats(p).xp,30);
 const profile=sanitizeProfile({...emptyProfile(),f2l:p});assert.equal(xpOf(profile),30);assert.deepEqual(profile.f2l,cleanF2L(p));
});
test('F2L: strict action ownership, fields and migration',()=>{
 const p=start(emptyF2L(),mixing()),id=p.active.runId;
 assert.equal(f2lAction(p,{kind:'turn',runId:randomUUID(),move:'R'}),null);
 assert.equal(f2lAction(p,{kind:'start',source:'random',guided:false}),null);
 assert.equal(f2lAction(emptyF2L(),{kind:'start',source:'random',guided:false,initial:practice}),null);
 assert.equal(f2lAction(p,{kind:'turn',runId:id,move:'R',history:[]}),null);
 assert.equal(cleanF2L({...p,active:{...p.active,state:'Bestanden'}}).active,null);
 assert.deepEqual(sanitizeProfile({version:2}).f2l,emptyF2L());
});
