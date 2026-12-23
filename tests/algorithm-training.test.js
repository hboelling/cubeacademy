import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {algorithmCases,algorithmCase,splitAlgorithm,groupEffect,patternKey,matchingGroups,sequenceFor} from '../src/algorithm-training-catalog.js';
import {emptyAlgorithmTraining,cleanAlgorithmTraining,replayAlgorithm,algorithmTrainingAction,algorithmTrainingView,algorithmBadges} from '../src/algorithm-training.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {applyMove,geometricMove,SOLVED,grid,inverse} from '../src/cube-rules.js';
import {inspectCube} from '../src/physical-rules.js';
import {locatePiece} from '../src/intuition.js';
import {rotateMove} from '../src/course.js';
const now=1780000000000;
function trainer(profile=emptyProfile()){
 let p=profile;
 const send=input=>{const result=algorithmTrainingAction(p,input,now,randomUUID);assert.ok(result,JSON.stringify(input));p={...p,algorithmTraining:result};return result;};
 const active=()=>p.algorithmTraining.active;
 const start=(caseId='course-first',groupIndex=0)=>send({kind:'start',caseId,groupIndex});
 const act=(kind,extra={})=>send({kind,runId:active().runId,...extra});
 const solve=()=>{for(const move of replayAlgorithm(active()).seq.moves.slice(active().history.length))act('turn',{move});assert.ok(replayAlgorithm(active()).done);};
 return {send,active,start,act,solve,profile:()=>p,invalid:input=>assert.equal(algorithmTrainingAction(p,input,now,randomUUID),null)};
}
test('all catalogue examples and groups are legal, contiguous and meet original goals',()=>{
 assert.equal(algorithmCases.length,15);assert.equal(new Set(algorithmCases.map(c=>c.id)).size,15);
 assert.equal(algorithmCases.reduce((n,c)=>n+c.groups.length,0),45);
 for(const c of algorithmCases){assert.ok(inspectCube(c.initial).ok);assert.deepEqual(c.groups.flatMap(g=>g.moves),c.moves);
  let s=c.initial,offset=0;
  for(const g of c.groups){assert.equal(g.initial,s);assert.equal(g.offset,offset);assert.ok(g.moves.length>=1&&g.moves.length<=4);
   for(const [i,m] of g.moves.entries()){s=geometricMove(s,m);assert.equal(s,g.states[i+1]);assert.ok(inspectCube(s).ok);}
   assert.equal(g.end,s);offset+=g.moves.length;
  }assert.ok(c.met(s));assert.equal(c.target,s);
 }
});
test('piece comparisons detect true positions, orientations and temporarily restored stones',()=>{
 let temp=0;
 for(const c of algorithmCases)for(const g of c.groups){
  assert.equal(g.pieces.length,20);
  for(const p of g.pieces){
   const locate=s=>{const q=locatePiece(s,p.key);return [q.pos.join(),...p.key.split('').map(k=>grid[q.indices.find(i=>s[i]===k)].face)].join(':');};
   const before=locate(g.initial),after=locate(g.end);
   assert.equal(p.changed,before!==after);
   assert.equal(p.temporary,before===after&&g.states.slice(1,-1).some(s=>locate(s)!==before));
   const b=locatePiece(g.initial,p.key).indices.every(i=>g.initial[i]===SOLVED[i]),a=locatePiece(g.end,p.key).indices.every(i=>g.end[i]===SOLVED[i]);
   assert.equal(p.gained,!b&&a);assert.equal(p.lost,b&&!a);temp+=Number(p.temporary);
  }
 }assert.ok(temp>0);assert.equal(groupEffect('invalid',['R']),null);
});
test('yaw preserves patterns but inverse directions and different order do not silently match',()=>{
 const m=['R','D',"R'","D'"];for(let i=0;i<4;i++)assert.equal(patternKey(m),patternKey(m.map(x=>rotateMove(x,i))));
 assert.notEqual(patternKey(m),patternKey(m.map(inverse)));assert.notEqual(patternKey(m),patternKey([...m].reverse()));
 assert.ok(matchingGroups('course-first',0).some(m=>m.family==='F2L'));
 assert.ok(matchingGroups('course-first',0).some(m=>m.family==='OLL'));
 assert.ok(matchingGroups('course-solved',0).some(m=>m.caseId==='course-solved'));
 assert.equal(patternKey(['M']),null);assert.equal(splitAlgorithm(['M']),null);assert.equal(splitAlgorithm([]),null);
});
test('all 15 examples reach independent full-sequence proof through three group levels',()=>{
 const t=trainer();
 for(const c of algorithmCases){
  t.invalid({kind:'start',caseId:c.id,groupIndex:null});
  for(const g of c.groups)for(const mode of ['guided','recall','memory']){
   t.start(c.id,g.index);assert.equal(t.active().mode,mode);t.solve();
  }
  t.start(c.id,null);assert.equal(t.active().mode,'chain');t.invalid({kind:'hint',runId:t.active().runId});t.solve();
 }
 const v=algorithmTrainingView(t.profile(),null,now);
 assert.equal(v.chains,15);assert.equal(v.groups,45);assert.ok(algorithmBadges.every(b=>b.earned(t.profile())));
 assert.equal(xpOf(t.profile()),0);assert.deepEqual(t.profile().workshop,emptyProfile().workshop);assert.deepEqual(t.profile().completed,[]);
});
test('a different legal turn shows actual and expected states, ends practice and lowers guidance level',()=>{
 const t=trainer();t.start();t.solve();t.start();assert.equal(t.active().mode,'recall');const v=replayAlgorithm(t.active());t.act('turn',{move:'U'});
 const r=replayAlgorithm(t.active());assert.equal(r.wrong,true);assert.equal(r.state,applyMove(v.state,'U'));assert.equal(r.expectedState,applyMove(v.state,v.next));
 assert.equal(t.profile().algorithmTraining.items['course-first'].groups[0].level,0);
 t.invalid({kind:'turn',runId:t.active().runId,move:v.next});
});
test('hint is sticky and assisted success or stopping cannot advance memory mastery',()=>{
 const t=trainer();t.start();t.invalid({kind:'hint',runId:t.active().runId});t.solve();t.start();t.act('hint');t.invalid({kind:'hint',runId:t.active().runId});t.solve();
 assert.equal(t.profile().algorithmTraining.items['course-first'].groups[0].level,0);
 t.start();t.solve();t.start();t.act('hint');t.act('stop');assert.equal(t.profile().algorithmTraining.items['course-first'].groups[0].level,0);
 assert.equal(t.profile().algorithmTraining.items['course-first'].groups[0].assisted,2);
});
test('full-sequence error weakens responsible group and removes previous chain proof',()=>{
 const t=trainer(),c=algorithmCase('course-middle');
 for(const g of c.groups)for(let i=0;i<3;i++){t.start(c.id,g.index);t.solve();}
 t.start(c.id,null);t.solve();t.start(c.id,null);
 for(const m of c.groups[0].moves)t.act('turn',{move:m});
 const wrong=replayAlgorithm(t.active()).next==='U'?'R':'U';t.act('turn',{move:wrong});
 const item=t.profile().algorithmTraining.items[c.id];assert.equal(item.chainPassed,false);
 assert.equal(item.groups[0].level,3);assert.equal(item.groups[1].level,2);assert.equal(item.chainWrong,1);
 t.invalid({kind:'start',caseId:c.id,groupIndex:null});
});
test('strict action fields, server run identity and valid move/history limits',()=>{
 const t=trainer();for(const index of [-1,0.5,'0',50,undefined,null])t.invalid({kind:'start',caseId:'course-first',groupIndex:index});
 t.invalid({kind:'start',caseId:'__proto__',groupIndex:0});t.invalid({kind:'start',caseId:'course-first',groupIndex:0,level:3});
 t.start();t.invalid({kind:'start',caseId:'course-first',groupIndex:0});
 for(const input of [{kind:'turn',runId:randomUUID(),move:'R'},{kind:'turn',runId:t.active().runId,move:'M'},{kind:'turn',runId:t.active().runId,move:'R',state:SOLVED},{kind:'complete',runId:t.active().runId},{kind:'hint',runId:t.active().runId,level:3}])t.invalid(input);
 const a={...t.active(),history:['U','R']};assert.equal(replayAlgorithm(a),null);
 assert.equal(replayAlgorithm({...a,history:Array(49).fill('R')}),null);
});
test('V32 migration, bounded normalization and exact partial-run replay',()=>{
 const p=emptyProfile();delete p.algorithmTraining;assert.deepEqual(sanitizeProfile(p).algorithmTraining,emptyAlgorithmTraining());
 const t=trainer(p);t.start();t.act('turn',{move:'R'});const saved=JSON.parse(JSON.stringify(t.profile()));
 assert.deepEqual(sanitizeProfile(saved).algorithmTraining,saved.algorithmTraining);
 assert.equal(replayAlgorithm(saved.algorithmTraining.active).state,replayAlgorithm(t.active()).state);
 saved.algorithmTraining.active.history=['R','U','U'];assert.equal(sanitizeProfile(saved).algorithmTraining.active,null);
 saved.algorithmTraining.items['course-first'].groups[0]={level:3,passes:0};assert.equal(sanitizeProfile(saved).algorithmTraining.items['course-first'].groups[0].level,0);
 assert.equal(sequenceFor('course-first','0'),null);
});
test('workshop and explicit lesson select relevant recommended uncompleted examples',()=>{
 const p=emptyProfile();assert.equal(algorithmTrainingView(p,'middle',now).next.lesson,'middle');
 assert.equal(algorithmTrainingView(p,'basics',now).next.id,'course-basics');
});
