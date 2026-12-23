import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyProfile,sanitizeProfile,xpOf,recordAttempt} from '../src/progress.js';
import {DAY,intervals,examEvent,longTermDashboard,longTermBadges} from '../src/long-term.js';
import {learningEvent,selectVariant} from '../src/learning.js';
const t=Date.UTC(2026,11,22,12),key='basics:position';
const quiz=(p,now,variant,correct=true,skipped=false)=>learningEvent(p,'basics',{kind:'quiz',key,variant,correct,skipped},now);
test('Spaced retrieval requires the due date and a different variant; six bounded intervals',()=>{
 let p=quiz(emptyProfile(),t,0),now=t;
 assert.equal(p.longTerm.items[key].dueAt,t+DAY);
 for(let i=0;i<10;i++)p=quiz(p,t+1000+i,1);
 assert.equal(p.longTerm.items[key].stage,1);assert.equal(p.longTerm.items[key].dueAt,t+DAY);
 now+=DAY;p=quiz(p,now,0);assert.equal(p.longTerm.items[key].reviews,0);
 assert.notEqual(selectVariant(p,'basics',{understanding:true,now},()=>0),0);
 for(let s=1;s<6;s++){p=quiz(p,now,s%2);assert.equal(p.longTerm.items[key].stage,s+1);assert.equal(p.longTerm.items[key].dueAt,now+intervals[s]*DAY);now+=intervals[s]*DAY;}
 assert.equal(longTermDashboard(p,now-1).retained,1);
 p=quiz(p,now,0,false);assert.equal(p.longTerm.items[key].stage,0);assert.equal(p.longTerm.items[key].dueAt,now);
 p=quiz(p,now,0,false,true);assert.equal(p.longTerm.items[key].skipped,1);assert.equal(p.longTerm.items[key].wrong,1);
 p=quiz(p,now,1);assert.equal(p.longTerm.items[key].stage,1);
 assert.deepEqual(sanitizeProfile(JSON.parse(JSON.stringify(p))).longTerm,p.longTerm);
});
test('Guided practice is not independent retrieval; demonstrations grant no evidence',()=>{
 let p=recordAttempt(emptyProfile(),{id:'basics',success:true,independent:false});
 p=learningEvent(p,'basics',{kind:'complete',variant:0,independent:false},t);
 assert.equal(p.longTerm.items['basics:practice'].stage,0);
 assert.equal(p.longTerm.items['basics:practice'].assisted,1);
 const old=p.longTerm;p=learningEvent(p,'basics',{kind:'complete',variant:1,independent:false,demo:true},t+DAY);assert.deepEqual(p.longTerm,old);
 p=learningEvent(p,'basics',{kind:'complete',variant:1,independent:true},t+DAY);
 assert.equal(p.longTerm.items['basics:practice'].reviews,1);
});
test('V13 migration schedules existing knowledge without inventing evidence or XP',()=>{
 let p=emptyProfile();delete p.longTerm;p.knowledge=[key];p.training={basics:{lastAt:t,independent:[0],reviews:9}};
 const m=sanitizeProfile(p);assert.equal(xpOf(m),10);assert.equal(m.longTerm.items[key].dueAt,1);
 assert.equal(m.longTerm.items['basics:practice'].dueAt,t+DAY);assert.equal(longTermDashboard(m,t).reviewTotal,0);
 assert.equal(longTermDashboard(m,t).retained,0);
});
test('Trial and official examinations have separate counters and badge',()=>{
 let p=emptyProfile();p=examEvent(p,{kind:'start',trial:true},t);p=examEvent(p,{kind:'complete',trial:true,moves:100},t);
 assert.equal(p.longTerm.exam.trialPassed,1);assert.equal(p.longTerm.exam.passed,0);assert.equal(xpOf(p),0);
 const badge=longTermBadges.find(b=>b.id==='strictExam');assert.equal(badge.earned(p),false);
 p=examEvent(p,{kind:'start'},t);p=examEvent(p,{kind:'abandon'},t);
 p=examEvent(p,{kind:'start'},t);p=examEvent(p,{kind:'complete',moves:80},t);
 p=examEvent(p,{kind:'start'},t);p=examEvent(p,{kind:'complete',moves:90},t);
 assert.equal(p.longTerm.exam.bestMoves,80);assert.equal(p.longTerm.exam.abandoned,1);assert.equal(badge.earned(p),true);
});
