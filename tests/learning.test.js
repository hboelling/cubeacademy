import test from 'node:test';
import assert from 'node:assert/strict';
import {required,createExercise,variantsFor,objectiveMet} from '../src/course.js';
import {stateFromMoves,applyMove,SOLVED} from '../src/cube-rules.js';
import {assessGoal,diagnoseTurn} from '../src/coach.js';
import {emptyProfile,sanitizeProfile,recordAttempt,recordKnowledge,xpOf} from '../src/progress.js';
import {learningEvent,competence,selectVariant,recommendation} from '../src/learning.js';
test('Every adaptive variant is unique, starts at its previous learning objective and solves its actual target',()=>{
 for(let i=0;i<required.length;i++){
  const id=required[i].id,vs=variantsFor(id),seen=new Set();assert.ok(vs.length>=4);
  for(const v of vs){
   const e=createExercise(id,v),s=stateFromMoves(e.startSeq);
   assert.equal(e.variant,v);assert.ok(!seen.has(s));seen.add(s);
   assert.ok(!objectiveMet(id,s));
   if(i>1)assert.ok(objectiveMet(required[i-1].id,s));
   const target=e.moves.reduce(applyMove,s);
   assert.equal(target,e.target);assert.ok(objectiveMet(id,target));
   assert.equal(assessGoal(target,id).correct,assessGoal(target,id).total);
   const report=diagnoseTurn(s,applyMove(s,e.moves[0]),id);
   assert.equal(report.after-report.before,report.gained.length-report.lost.length);
  }
 }
});
test('Legacy profile preserves rewards; evidence uses different variants and all three knowledge answers, 50 XP once',()=>{
 let p=recordAttempt(emptyProfile(),{id:'basics',success:true,independent:true});
 const now=100000;
 assert.equal(xpOf(p),100);assert.equal(competence(p,'basics',now).stage,4);
 p=learningEvent(p,'basics',{kind:'complete',variant:0,independent:true},now);
 p=learningEvent(p,'basics',{kind:'complete',variant:0,independent:true},now);
 assert.equal(competence(p,'basics',now).independent,1);
 for(const k of ['position','target','prediction'])p=recordKnowledge(p,'basics:'+k);
 assert.equal(xpOf(p),130);assert.equal(competence(p,'basics',now).stage,4);
 p=learningEvent(p,'basics',{kind:'complete',variant:1,independent:false},now);assert.equal(xpOf(p),130);
 p=learningEvent(p,'basics',{kind:'complete',variant:1,independent:true,demo:true},now);assert.equal(xpOf(p),130);
 p=learningEvent(p,'basics',{kind:'complete',variant:1,independent:true},now);
 assert.equal(competence(p,'basics',now).stage,5);assert.equal(xpOf(p),180);
 assert.equal(xpOf(learningEvent(p,'basics',{kind:'complete',variant:1,independent:true},now)),180);
 assert.equal(xpOf(sanitizeProfile(JSON.parse(JSON.stringify(p)))),180);
});
test('Adaptive assignment prioritizes missing knowledge, unused variants and due review; locked lessons cannot gain evidence',()=>{
 const t=100000;
 let p=emptyProfile();assert.equal(recommendation(p,t).kind,'learn');
 p=learningEvent(p,'cross',{kind:'start',variant:2},t);assert.equal(p.training.cross,undefined);
 p=recordAttempt(p,{id:'basics',success:true,independent:false});
 assert.equal(recommendation(p,t).kind,'understand');
 for(const k of ['position','target','prediction'])p=recordKnowledge(p,'basics:'+k);
 assert.equal(recommendation(p,t).kind,'practice');
 p=learningEvent(p,'basics',{kind:'complete',variant:0,independent:true},t);
 assert.notEqual(selectVariant(p,'basics',{independent:true},()=>0),0);
 p=learningEvent(p,'basics',{kind:'complete',variant:1,independent:true},t);
 assert.equal(recommendation(p,t).id,'cross');
 assert.equal(recommendation(p,t+4*86400000).id,'basics');
 assert.equal(recommendation(p,t+4*86400000).kind,'practice');
});
test('Diagnosis distinguishes actual gain from temporary displacement',()=>{
 const turned=applyMove(SOLVED,'R'),a=diagnoseTurn(SOLVED,turned,'cross'),b=diagnoseTurn(turned,SOLVED,'cross');
 assert.equal(a.lost.length,1);assert.equal(a.gained.length,0);
 assert.equal(b.gained[0].key,'RU');assert.equal(b.after,4);
});
