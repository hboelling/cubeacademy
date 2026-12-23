import test from 'node:test';
import assert from 'node:assert/strict';
import {createCube} from '../src/model.js';
import {createExercise,required,lessons,objectiveMet,isUnlocked,goals} from '../src/course.js';
import {emptyProfile,recordAttempt,xpOf,streakOf,badgeCatalog,sanitizeProfile} from '../src/progress.js';
test('All 8 lessons have 4 valid rotated variations with objective, prerequisite and verified goal',()=>{
 for(let i=0;i<required.length;i++)for(let v=0;v<4;v++){const l=required[i],e=createExercise(l.id,v),cube=createCube(e.startSeq);
 assert.equal(e.test(cube.asString()),false,l.id+' initial');if(i>1)assert.ok(objectiveMet(required[i-1].id,cube.asString()),l.id+' prerequisite');
 cube.move(e.moves.join(' '));assert.equal(cube.asString(),e.target);assert.ok(e.test(cube.asString()),l.id+' final');}
});
test('Stages are linked, and early stages need not solve entire cube',()=>{for(let i=1;i<required.length-1;i++){const e=createExercise(required[i].id);assert.equal(e.target,createCube(createExercise(required[i+1].id).startSeq).asString());assert.equal(goals.solved(e.target),false);}});
test('No unlock or XP before success, no repeat XP, assisted and mastery distinct',()=>{let p=emptyProfile();assert.equal(isUnlocked('cross',p),false);p=recordAttempt(p,{id:'cross',success:true,independent:true});assert.equal(xpOf(p),0);p=recordAttempt(p,{id:'basics',success:true,independent:false});assert.equal(xpOf(p),30);assert.ok(isUnlocked('cross',p));p=recordAttempt(p,{id:'basics',success:true,independent:false});assert.equal(xpOf(p),30);p=recordAttempt(p,{id:'basics',success:true,independent:true});assert.equal(xpOf(p),100);assert.equal(p.mastered.length,1);p=recordAttempt(p,{id:'basics',success:true,independent:true});assert.equal(xpOf(p),100);});
test('Exam requires all mastery and independent pass, daily activity and badges',()=>{let p=emptyProfile();for(const l of required)p=recordAttempt(p,{id:l.id,success:true,independent:true},new Date(2026,11,20,12));assert.ok(isUnlocked('exam',p));p=recordAttempt(p,{id:'exam',success:true,independent:false},new Date(2026,11,21,12));assert.equal(p.examPassed,false);p=recordAttempt(p,{id:'exam',success:true,independent:true},new Date(2026,11,22,12));assert.ok(p.examPassed);assert.equal(xpOf(p),1000);assert.equal(streakOf(p,new Date(2026,11,22,12)),3);assert.ok(badgeCatalog.filter(b=>!['aha','understanding'].includes(b.id)).every(b=>b.earned(p)));assert.equal(streakOf(p,new Date(2026,11,24,12)),0);});
test('Malformed profile is normalized and unknown completion ignored',()=>{assert.equal(xpOf(sanitizeProfile({version:2,completed:['bad','basics','basics'],mastered:['bogus'],examPassed:true})),30);});
