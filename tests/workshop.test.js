import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {required,objectiveMet} from '../src/course.js';
import {inspectCube} from '../src/physical-rules.js';
import {applyMove,inverse,faces} from '../src/cube-rules.js';
import {cleanWorkshop,workshopAction,workshopView,replayWorkshop,WORKSHOP_LIMIT} from '../src/workshop.js';
import {workshopTask,workshopVariants,workshopRoute,WORKSHOP_PHASES} from '../src/workshop-catalog.js';

const NOW=Date.UTC(2026,0,1),DAY=86400000;
function trainer(profile=emptyProfile()){
 let p=profile,now=NOW;
 const send=input=>{const next=workshopAction(p,input,now,randomUUID);assert.ok(next,JSON.stringify(input));p=sanitizeProfile({...p,workshop:next});return p.workshop;};
 const active=()=>p.workshop.active;
 const view=()=>workshopView(p,now);
 const start=(lesson)=>send({kind:'start',...(lesson?{lesson}:{})});
 const action=(kind,data={})=>send({kind,runId:active().runId,...data});
 const solve=()=>{const t=view().replay.task;if(t.phase==='check')action('answer',{choice:t.answer});else for(const move of t.reference){if(view().replay.finished)break;action('turn',{move});}assert.equal(view().replay.success,true);};
 return {send,active,view,start,action,solve,get p(){return p;},set p(x){p=x;},set now(n){now=n;}};
}
test('Every exercise is legal; mini and transfer variants have distinct initial states and real goals',()=>{
 for(const l of required)for(const category of ['position','target','prediction','orientation','result','direction'])for(const phase of Object.keys(WORKSHOP_PHASES)){
  const variants=workshopVariants(l.id,phase,category);assert.ok(variants.length>=2,l.id+phase+category);
  const initials=new Set();
  for(const v of variants){
   const q=workshopTask(l.id,phase,v,category);assert.equal(inspectCube(q.initial).ok,true);assert.ok(!initials.has(q.initial));initials.add(q.initial);
   if(phase==='check'){assert.ok(q.options.some(o=>o.id===q.answer));assert.ok(q.options.length>=2);}
   else{assert.equal(q.met(q.initial),false);const end=q.reference.reduce(applyMove,q.initial);assert.equal(inspectCube(end).ok,true);assert.equal(q.met(end),true);assert.equal(objectiveMet(l.id,end),true);if(phase==='mini')assert.ok(q.reference.length<=3);}
  }
 }
});
test('Staged learning requires a correct check, actual mini target and two distinct full goal states',()=>{
 const t=trainer();assert.equal(t.view().next.id,'basics');
 assert.equal(workshopAction(t.p,{kind:'start',lesson:'middle'},NOW,randomUUID),null);
 for(const l of required){
  for(const phase of ['check','mini','transfer','transfer']){
   t.start(l.id);assert.equal(t.active().phase,phase);t.solve();
  }
  const i=t.p.workshop.items[l.id];assert.equal(i.proofs.length,2);assert.notEqual(i.proofs[0],i.proofs[1]);assert.equal(i.dueAt,NOW+DAY);
 }
 assert.equal(t.view().confirmed,8);assert.equal(xpOf(t.p),0);assert.equal(t.p.completed.length,0);
});
test('Wrong answer increases support, supported success fades support; independent proof is required',()=>{
 const t=trainer();t.start();const q=t.view().replay.task;t.action('answer',{choice:q.options.find(o=>o.id!==q.answer).id});assert.equal(t.view().replay.success,false);
 assert.equal(t.p.workshop.items.basics.support,1);t.start('basics');assert.equal(t.active().hint,1);t.action('hint');assert.equal(t.active().hint,2);t.solve();
 assert.equal(t.p.workshop.items.basics.checked,false);assert.equal(t.p.workshop.items.basics.support,1);t.start('basics');t.solve();assert.equal(t.p.workshop.items.basics.support,0);t.start('basics');t.solve();assert.equal(t.p.workshop.items.basics.checked,true);assert.equal(t.p.workshop.items.basics.helped,2);
});
test('Alternative legal turns and paths are accepted; exact mini target is not a recipe match',()=>{
 const t=trainer();t.start();t.solve();t.start();const q=t.view().replay.task;
 const other=faces.find(f=>f!==q.reference[0][0]);t.action('turn',{move:other});assert.equal(t.view().replay.finished,false);
 const route=workshopRoute(q,t.active().moves,t.view().replay.state);assert.equal(route.returning,true);assert.equal(route.moves.reduce(applyMove,t.view().replay.state),q.target);
 t.action('turn',{move:inverse(other)}); // execute reference after alternate moves
 for(const m of q.reference)t.action('turn',{move:m});
 assert.equal(t.view().replay.success,true);assert.equal(t.p.workshop.items.basics.mini,true);assert.equal(t.p.workshop.items.basics.wrong,0);
});
test('Assisted transfer resets evidence and returns to a short practice round, no free start after a hint',()=>{
 const t=trainer();for(let i=0;i<3;i++){t.start('basics');t.solve();}
 assert.equal(t.p.workshop.items.basics.proofs.length,1);t.start('basics');t.action('hint');t.action('stop');t.start('basics');assert.equal(t.active().hint,1);t.solve();
 assert.equal(t.p.workshop.items.basics.proofs.length,0);assert.equal(t.view().rows[0].phase,'mini');
});
test('Due review uses new state, postpones only an actually due independently solved review',()=>{
 const t=trainer();for(let i=0;i<4;i++){t.start('basics');t.solve();}
 let due=t.p.workshop.items.basics.dueAt;const last=t.p.workshop.items.basics.lastVariants.transfer;
 t.start('basics');assert.equal(t.active().phase,'review');assert.notEqual(t.active().variant,last);t.solve();assert.equal(t.p.workshop.items.basics.dueAt,due);
 t.now=NOW+DAY;assert.equal(t.view().next.id,'basics');assert.equal(t.view().due,1);
 t.start();t.solve();assert.equal(t.p.workshop.items.basics.dueAt,NOW+4*DAY);assert.equal(t.p.workshop.items.basics.reviews,1);
});
test('Observed errors from other modules prioritize a targeted check and reopen old evidence',()=>{
 const t=trainer();for(let i=0;i<4;i++){t.start('basics');t.solve();}
 t.p=sanitizeProfile({...t.p,errorTrainer:{...t.p.errorTrainer,direction:{basics:2}}});
 assert.equal(t.view().next.id,'basics');assert.equal(t.view().next.phase,'check');assert.equal(t.view().next.category,'direction');assert.equal(t.view().confirmed,0);
 t.start();assert.equal(t.active().category,'direction');assert.equal(t.p.workshop.items.basics.proofs.length,0);assert.equal(t.p.workshop.items.basics.sourceAt,2);
});
test('Strict actions, foreign run, forged scores or phase, invalid turns and duplicate transitions rejected',()=>{
 const t=trainer();t.start();const a=t.active(),actionId={runId:a.runId};
 for(const input of [{kind:'start'},{kind:'hint',runId:randomUUID()},{kind:'hint',...actionId,level:2},{kind:'answer',...actionId,choice:'bad'},{kind:'turn',...actionId,move:'R'},{kind:'answer',...actionId,choice:t.view().replay.task.answer,correct:true},{kind:'complete',...actionId}])assert.equal(workshopAction(t.p,input,NOW,randomUUID),null);
 t.solve();assert.equal(workshopAction(t.p,{kind:'answer',...actionId,choice:t.view().replay.task.answer},NOW,randomUUID),null);assert.equal(workshopAction(t.p,{kind:'start',lesson:'basics',variant:1},NOW,randomUUID),null);
});
test('Replay limit, corrupt profile sanitization and additive migration are bounded',()=>{
 const t=trainer();t.start();t.solve();t.start();const a=t.active(),q=t.view().replay.task,f=faces.find(f=>f!==q.reference[0][0]);
 for(let i=0;i<WORKSHOP_LIMIT;i++)t.action('turn',{move:i%2?inverse(f):f});
 assert.equal(t.view().replay.limited,true);assert.equal(t.p.workshop.items.basics.mini,false);assert.equal(t.p.workshop.items.basics.support,1);
 assert.equal(replayWorkshop({...a,moves:Array(WORKSHOP_LIMIT+1).fill('R')}),null);
 const corrupt=cleanWorkshop({version:1,items:{basics:{checked:false,mini:true,proofs:[0,1],dueAt:NOW}},active:{...a,runId:'wrong'}});
 assert.equal(corrupt.active,null);assert.deepEqual(corrupt.items.basics.proofs,[]);assert.equal(corrupt.items.basics.mini,false);
 const legacy=emptyProfile();delete legacy.workshop;assert.deepEqual(sanitizeProfile(legacy).workshop,{version:1,items:{},active:null});
});
