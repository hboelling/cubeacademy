import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {recommendDaily,plannerAction,settlePlanner,plannerView,taskLaunch,taskEvidence,cleanPlanner,plannerBadges} from '../src/daily-planner.js';
import {journeyAction,journeyQuestions} from '../src/journey.js';
import {learningEvent} from '../src/learning.js';
import {techniqueAction,techniqueTask} from '../src/technique.js';
import {errorTrainerAction} from '../src/error-trainer.js';
import {drillFor} from '../src/error-catalog.js';
import {required} from '../src/course.js';
import {ollCases} from '../src/oll-engine.js';
import {pllCases} from '../src/pll-engine.js';
const NOW=Date.UTC(2026,11,22,12),DAY=86400000;
function prepare(p=emptyProfile(),target=3,now=NOW){
 p={...p,planner:plannerAction(p,{kind:'target',target},now)};
 return {...p,planner:plannerAction(p,{kind:'prepare'},now)};
}
const tick=(p,now=NOW)=>settlePlanner(p,now);
function journey(p,kind,extra={},time=NOW){
 const next=journeyAction(p.journey,{kind,...extra},time,randomUUID);assert.ok(next);
 return tick({...p,journey:next},time);
}
function diagnostic(p,time=NOW){
 p=journey(p,'start',{},time);
 for(let index=0;index<journeyQuestions.length;index++){
  const runId=p.journey.active.id,q=journeyQuestions[index];
  p=journey(p,'answer',{runId,index,answer:q.correct||(index===2?"R'":'F2')},time);
  p=journey(p,'next',{runId,index},time);
 }
 return p;
}
test('Beginner has an actionable, deterministic daily plan without locked or advanced tasks',()=>{
 const p=emptyProfile(),tasks=recommendDaily(p,NOW,3);
 assert.deepEqual(tasks,recommendDaily(p,NOW,3));
 assert.deepEqual(tasks.map(t=>t.type),['diagnostic','academy','technique']);
 assert.equal(tasks[1].target,'basics');
 assert.ok(tasks.every(t=>taskLaunch(p,t)));
 assert.equal(plannerView(p,NOW).prepared,false);
 assert.equal(p.planner.current,null);
});
test('Preferences migrate from old journey and changes do not replace the activated plan',()=>{
 const p=emptyProfile();p.journey.dailyTarget=1;
 assert.equal(plannerView(p,NOW).target,1);
 let q={...p,planner:plannerAction(p,{kind:'prepare'},NOW)};
 assert.equal(q.planner.current.tasks.length,1);
 const current=q.planner.current;
 q={...q,planner:plannerAction(q,{kind:'target',target:3},NOW)};
 assert.deepEqual(q.planner.current,current);
 assert.deepEqual(plannerAction(q,{kind:'prepare'},NOW).current,current);
 assert.equal(plannerAction(q,{kind:'prepare'},NOW-DAY),null);
 assert.equal(plannerView(q,NOW+DAY).tasks.length,3);
});
test('Opening diagnostic and answering questions do not count until submitted; completion is idempotent',()=>{
 let p=prepare(emptyProfile(),1),oldXP=xpOf(p);
 p=journey(p,'start');assert.equal(plannerView(p,NOW).completed,0);
 for(let i=0;i<6;i++){
  const q=journeyQuestions[i],runId=p.journey.active.id;
  p=journey(p,'answer',{runId,index:i,answer:q.choices?q.choices.find(x=>x[0]!==q.correct)[0]:'U'});
  assert.equal(plannerView(p,NOW).completed,0);
  p=journey(p,'next',{runId,index:i});
 }
 const v=plannerView(p,NOW);assert.equal(v.completed,1);assert.equal(v.done,true);assert.equal(v.days,1);assert.equal(v.streak,1);
 assert.equal(tick(p),p);assert.equal(xpOf(p),oldXP);
 assert.deepEqual(sanitizeProfile(p).planner,p.planner);
});
test('Academy practice evidence requires a completed independent attempt; quiz and guided evidence stay separate',()=>{
 let p=emptyProfile();
 const t={type:'academy',target:'basics',mode:'practice'};
 assert.equal(taskEvidence(p,t),0);
 p=learningEvent(p,'basics',{kind:'quiz',correct:true},NOW);
 assert.equal(taskEvidence(p,t),0);
 assert.equal(taskEvidence(p,{...t,mode:'understand'}),1);
 p=learningEvent(p,'basics',{kind:'complete',independent:false,variant:0},NOW);
 assert.equal(taskEvidence(p,t),0);
 assert.equal(taskEvidence(p,{...t,mode:'learn'}),1);
 p=learningEvent(p,'basics',{kind:'complete',independent:true,variant:0},NOW);
 assert.equal(taskEvidence(p,t),1);
});
test('Exact technique answer and exact error drill are required; wrong or hinted answers never count',()=>{
 let p=prepare(),task=p.planner.current.tasks.find(t=>t.type==='technique');
 let a=techniqueAction(p.technique,taskLaunch(p,task).input,NOW,randomUUID);assert.ok(a);
 p=tick({...p,technique:a});
 assert.equal(plannerView(p,NOW).completed,0);
 const t=techniqueTask(a.active.taskId);
 a=techniqueAction(a,{kind:'answer',runId:a.active.runId,choice:t.options.find(x=>x!==t.answer)},NOW);
 p=tick({...p,technique:a});assert.equal(plannerView(p,NOW).completed,0);
 a=techniqueAction(a,taskLaunch(p,task).input,NOW,randomUUID);
 const good=techniqueAction(a,{kind:'answer',runId:a.active.runId,choice:t.answer},NOW);
 p=tick({...p,technique:good});assert.equal(plannerView(p,NOW).completed,1);
 let e=emptyProfile();e.errorTrainer.direction.basics=4;e=diagnostic(e);
 e=prepare(e,1);const target=e.planner.current.tasks[0];assert.equal(target.type,'error');
 const apply=(kind,x={})=>{const next=errorTrainerAction(e,{kind,...x},NOW,randomUUID);assert.ok(next);e=tick({...e,errorTrainer:next});};
 apply('start',{group:target.target});let run=e.errorTrainer.active;apply('hint',{runId:run.runId});
 apply('answer',{runId:run.runId,choice:drillFor(run.group,run.variant).answer});assert.equal(plannerView(e,NOW).completed,0);
 apply('start',{group:target.target});run=e.errorTrainer.active;
 apply('answer',{runId:run.runId,choice:drillFor(run.group,run.variant).answer});assert.equal(plannerView(e,NOW).done,true);
});
test('Previous evidence is the baseline; no pre-start activity satisfies a new plan',()=>{
 let p=diagnostic(emptyProfile());p.errorTrainer.direction.basics=3;
 let a=errorTrainerAction(p,{kind:'start',group:'basics:direction'},NOW,randomUUID);
 p={...p,errorTrainer:a};a=errorTrainerAction(p,{kind:'answer',runId:a.active.runId,choice:drillFor(a.active.group,a.active.variant).answer},NOW);
 p=prepare({...p,errorTrainer:a},1);
 assert.equal(p.planner.current.tasks[0].baseline,1);
 assert.equal(tick(p),p);
 assert.equal(plannerView(p,NOW).completed,0);
});
test('Due case-specific OLL/PLL reviews and observed gaps rank ahead of optional extension training',()=>{
 const p=diagnostic(emptyProfile());p.completed=required.map(l=>l.id);p.mastered=[...p.completed];
 const oll=ollCases()[4].id,pll=pllCases()[3].id;
 p.oll.items[oll]={attempts:2,guided:1,dueAt:NOW-10};
 p.pll.items[pll]={attempts:2,guided:1,dueAt:NOW-10};
 p.errorTrainer.direction.basics=3;
 const tasks=recommendDaily(p,NOW,3);
 assert.equal(tasks[0].type,'error');
 for(const [type,id] of [['oll',oll],['pll',pll]]){const t=tasks.find(t=>t.type===type);assert.equal(t.target,id);assert.equal(t.mode,'solo');assert.deepEqual(taskLaunch(p,t).input,{kind:'start',source:'case',caseId:id,guided:false});}
});
test('Matching active exercise resumes and conflicting run is not overwritten',()=>{
 const p=emptyProfile(),target={type:'technique',target:'basics:position',mode:'predict'};
 p.technique=techniqueAction(p.technique,{kind:'start',taskId:'basics:orientation'},NOW,randomUUID);
 assert.equal(taskLaunch(p,target).conflict,true);
 assert.equal(taskLaunch(p,target).input,null);
 assert.equal(taskLaunch(p,{...target,target:'basics:orientation'}).resume,true);
});
test('UUID evidence excludes unrelated cases, open runs, imports and assisted independent runs',()=>{
 const p=emptyProfile(),id=randomUUID(),caseId=ollCases()[0].id;
 const t={type:'oll',target:caseId,mode:'solo'};
 p.oll.active={runId:id,state:'Bestanden',source:'case',caseId,assisted:false,recognition:{correct:true}};
 assert.equal(taskEvidence(p,t),id);
 for(const patch of [{state:'Aktiv'},{source:'import'},{caseId:ollCases()[1].id},{assisted:true},{recognition:{correct:false}}]){
  const q={...p,oll:{...p.oll,active:{...p.oll.active,...patch}}};
  assert.equal(taskEvidence(q,t),'');
 }
 p.independence.active={runId:id,state:'Bestanden',mode:'guided',scope:'full'};
 assert.equal(taskEvidence(p,{type:'independence',target:'full',mode:'solo'}),'');
 assert.equal(taskEvidence(p,{type:'independence',target:'full',mode:'guided'}),id);
});
test('UTC rollover archives only actual status; late completion never backfills old plan',()=>{
 let p=prepare(emptyProfile(),1);
 p=diagnostic(p,NOW+DAY);
 assert.equal(p.planner.completedDays,0);
 p={...p,planner:plannerAction(p,{kind:'prepare'},NOW+DAY)};
 assert.deepEqual(p.planner.history,[{day:'2026-12-22',target:1,done:0}]);
 assert.equal(plannerView(p,NOW+DAY).streak,0);
});
test('Finished days persist exactly once and drive routine badges, streak and bounded history',()=>{
 let p=emptyProfile();
 for(let d=0;d<7;d++){
  const now=NOW+d*DAY;
  p=prepare(p,1,now);
  const c=p.planner.current,t=c.tasks[0];
  // Use module evidence, not a planner completion action.
  if(t.type==='diagnostic')p=diagnostic(p,now);
  else if(t.type==='academy'){p=tick(learningEvent(p,t.target,{kind:t.mode==='understand'?'quiz':'complete',correct:true,independent:t.mode==='practice',variant:0},now),now);}
  else if(t.type==='technique'){
   const a=techniqueAction(p.technique,{kind:'start',taskId:t.target},now,randomUUID),next=techniqueAction(a,{kind:'answer',runId:a.active.runId,choice:techniqueTask(t.target).answer},now);
   p=tick({...p,technique:next},now);
  }
  assert.equal(plannerView(p,now).done,true);
  assert.equal(p.planner.completedDays,d+1);
  assert.equal(tick(p,now),p);
 }
 assert.equal(plannerView(p,NOW+6*DAY).streak,7);
 assert.equal(plannerView(p,NOW+8*DAY).streak,0);
 assert.ok(plannerBadges.every(b=>b.earned(p)));
 assert.equal(p.planner.history.length,6);
});
test('Malformed objectives and forged action payloads fail closed',()=>{
 const p=prepare(),c=p.planner.current;
 for(const input of [{kind:'complete'},{kind:'prepare',tasks:[]},{kind:'target',target:0},{kind:'target',target:2,completedDays:9},{kind:'prepare',xp:500}]){
  assert.equal(plannerAction(p,input,NOW),null);
 }
 for(const tasks of [[{...c.tasks[0],target:'unknown'}],[c.tasks[0],c.tasks[0]],[{...c.tasks[0],baseline:5}],[{...c.tasks[0],completedAt:NOW+DAY}]]){
  assert.equal(cleanPlanner({...p.planner,current:{...c,tasks}}).current,null);
 }
 assert.equal(sanitizeProfile({...p,planner:undefined}).planner.current,null);
});
