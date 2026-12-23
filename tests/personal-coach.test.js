import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyProfile,sanitizeProfile,recordAttempt,recordKnowledge,xpOf} from '../src/progress.js';
import {learningEvent,selectVariant} from '../src/learning.js';
import {coachDashboard,coachBadges} from '../src/personal-coach.js';
import {cleanCoach} from '../src/coach-profile.js';
const now=Date.UTC(2026,11,22,12),DAY=86400000;
const quiz=(p,correct,variant=0,skipped=false,key='basics:position',t=now)=>learningEvent(p,'basics',{kind:'quiz',key,correct,variant,skipped},t);
const complete=(p,independent=false,t=now,extra={})=>learningEvent(recordAttempt(p,{id:'basics',success:true,independent},new Date(t)),'basics',{kind:'complete',variant:0,independent,...extra},t);
const badge=(p,id)=>coachBadges.find(b=>b.id===id).earned(p);
test('Empty and legacy profiles preserve XP, show honest defaults and ignore unknown evidence',()=>{
 let p=recordAttempt(emptyProfile(),{id:'basics',success:true,independent:false});delete p.coach;
 const migrated=sanitizeProfile(p);assert.equal(xpOf(migrated),30);assert.equal(coachDashboard(migrated,now).open.length,0);assert.equal(coachDashboard(migrated,now).tasks[0].kind,'understand');
 assert.deepEqual(cleanCoach({version:1,concepts:{'fake:position':{wrong:100},'basics:position':{wrong:-2,correct:1,lastMissVariant:200}}}).concepts,{'basics:position':{wrong:0,skipped:0,correct:1,open:false,lastMissVariant:null,recovered:false}});
});
test('Wrong concept prioritizes targeted quiz; skip is distinct; different variant correct earns recovery only once',()=>{
 let p=quiz(emptyProfile(),false,0,true);assert.equal(coachDashboard(p,now).open.length,0);assert.equal(p.coach.concepts['basics:position'].skipped,1);
 p=quiz(p,false);assert.equal(coachDashboard(p,now).tasks[0].priority,'Fehler gezielt klären');assert.equal(coachDashboard(p,now).tasks[0].kind,'understand');assert.notEqual(selectVariant(p,'basics',{understanding:true},()=>0),0);
 p=quiz(p,true);assert.equal(coachDashboard(p,now).open.length,1);assert.equal(badge(p,'ahaRecovery'),false);
 p=quiz(p,true,1);assert.equal(coachDashboard(p,now).open.length,0);assert.equal(badge(p,'ahaRecovery'),true);p=quiz(p,false,2);assert.equal(coachDashboard(p,now).open.length,1);assert.equal(badge(p,'ahaRecovery'),true);
 assert.equal(learningEvent(p,'cross',{kind:'quiz',key:'cross:target',correct:false,variant:0},now),p);
});
test('Daily goals require validated correct answer and non-demo completion, counted once each UTC day',()=>{
 let p=emptyProfile();p=quiz(p,true);p=quiz(p,true);assert.equal(p.coach.daily['2026-12-22'].knowledge.length,1);assert.equal(p.coach.goalDays,0);
 p=learningEvent(p,'basics',{kind:'complete',demo:true},now);assert.equal(p.coach.goalDays,0);
 p=complete(p);p=complete(p);assert.equal(p.coach.goalDays,1);assert.equal(p.coach.daily['2026-12-22'].solved.length,1);
 for(let i=1;i<=2;i++){p=quiz(p,true,1,false,'basics:position',now+i*DAY);p=complete(p,false,now+i*DAY);}
 assert.equal(p.coach.goalDays,3);assert.equal(badge(p,'dailyRoutine'),true);assert.equal(coachDashboard(p,now+3*DAY).today.solved.length,0);
 assert.deepEqual(sanitizeProfile(JSON.parse(JSON.stringify(p))).coach,p.coach);
});
test('Hints and undo are learning signals, only a later independent solve and due review earn badges',()=>{
 let p=complete(emptyProfile());p=learningEvent(p,'basics',{kind:'undo'},now);assert.equal(coachDashboard(p,now).open.length,0);assert.equal(badge(p,'withoutSupport'),false);
 p=learningEvent(p,'basics',{kind:'hint'},now);assert.equal(coachDashboard(p,now).tasks[0].priority,'Hilfe abbauen');p=complete(p,false);assert.equal(badge(p,'withoutSupport'),false);
 p=complete(p,true,now+DAY);assert.equal(badge(p,'withoutSupport'),true);assert.equal(badge(p,'reviewChampion'),true);assert.equal(p.coach.supportPending.length,0);
});
