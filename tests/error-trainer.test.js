import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {errorGroups,drillVariants,drillFor,oppositeGuidedTurn} from '../src/error-catalog.js';
import {errorTrainerAction,errorTrainerStats,errorTrainerXP,errorTrainerBadges,observedDirection,cleanErrorTrainer,recommendError} from '../src/error-trainer.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {Cube} from '../src/model.js';
import {faces,grid,SOLVED} from '../src/cube-rules.js';
const allMoves=faces.flatMap(f=>['',"'","2"].map(s=>f+s));
const pieceIndices=(state,key)=>grid.flatMap((g,i)=>{const at=grid.flatMap((x,j)=>x.pos.join()===g.pos.join()?[state[j]]:[]).sort().join('');return at===key?[i]:[];});
const position=(state,key)=>pieceIndices(state,key).map(i=>grid[i].face).sort().join('');
const action=(p,input)=>{const next=errorTrainerAction(p,input,Date.now(),randomUUID);assert.ok(next,JSON.stringify(input));return {...p,errorTrainer:next};};
const start=(p,id)=>action(p,{kind:'start',...(id?{group:id}:{})});
const active=p=>p.errorTrainer.active;
const task=p=>drillFor(active(p).group,active(p).variant);
const answer=(p,choice=task(p).answer)=>action(p,{kind:'answer',runId:active(p).runId,choice});
const hint=p=>action(p,{kind:'hint',runId:active(p).runId});
test('all generated drills legal, independently verifiable in cubejs, correct and unique options',()=>{
 let n=0;
 for(const g of errorGroups)for(const v of drillVariants(g.id)){
  const q=drillFor(g.id,v);n++;assert.equal(new Set(q.options.map(o=>o.id)).size,q.options.length);assert.ok(q.options.some(o=>o.id===q.answer));assert.ok(q.options.length>=3);
  const c=Cube.fromString(q.initial);for(const move of q.moves)c.move(move);const end=c.asString();
  if(g.category==='direction'){assert.equal(end,q.target);assert.deepEqual(allMoves.filter(m=>{const x=Cube.fromString(q.initial);x.move(m);return x.asString()===q.target;}),[q.answer]);}
  else if(g.category==='position')assert.equal(position(q.initial,q.key),q.answer);
  else if(g.category==='target')assert.equal(position(SOLVED,q.key),q.answer);
  else if(g.category==='prediction')assert.equal(position(end,q.key),q.answer);
  else if(g.category==='result'){const pos=position(end,q.key)===position(SOLVED,q.key),exact=pieceIndices(end,q.key).every(i=>end[i]===SOLVED[i]);assert.equal(q.answer,exact?'exact':pos?'twisted':'elsewhere');}
  else if(g.category==='orientation'){const t=q.prompt.match(/der (.*)-Sticker/);assert.ok(t);const colors={Weiß:'U',Rot:'R',Grün:'F',Gelb:'D',Orange:'L',Blau:'B'};const sticker=pieceIndices(end,q.key).find(i=>end[i]===colors[t[1]]);assert.equal(q.answer,grid[sticker].face);}
 }
 assert.equal(errorGroups.length,48);assert.equal(n,480);
 assert.equal(drillFor('__proto__',0),null);assert.equal(drillFor('basics:position',1000),null);
});
test('legacy errors select targeted drills without fabricating evidence or XP',()=>{
 const p=emptyProfile();p.coach.concepts['cross:target']={wrong:4,correct:1,open:true};p.technique.items['basics:orientation']={wrong:2,correct:0,lastAt:1};
 const migrated=sanitizeProfile(p);
 assert.equal(recommendError(migrated).id,'cross:target');
 assert.equal(errorTrainerStats(migrated).open,2);
 assert.equal(errorTrainerXP(migrated.errorTrainer),0);
});
test('observed direction counts opposite quarters only on guided original prefix, not unknown alternatives, exams or demos',()=>{
 const context={lesson:'basics',variant:0,history:[],move:'R',guided:true,practice:false,demo:false};
 assert.ok(oppositeGuidedTurn(context));
 for(const override of [{move:'U'},{move:"R'"},{move:'R2'},{history:['U']},{guided:false},{practice:true},{demo:true},{lesson:'exam'}])assert.equal(oppositeGuidedTurn({...context,...override}),false);
 const p=observedDirection(emptyProfile(),context);assert.equal(p.errorTrainer.direction.basics,1);assert.equal(recommendError(p).id,'basics:direction');
});
test('wrong and helped answers reset evidence; two independent distinct variants yield unique XP; new source error reopens',()=>{
 let p=emptyProfile();p=observedDirection(p,{lesson:'basics',variant:0,history:[],move:'R',guided:true,practice:false,demo:false});
 p=start(p);assert.equal(active(p).group,'basics:direction');p=hint(p);p=answer(p);assert.equal(errorTrainerXP(p.errorTrainer),0);
 p=start(p);p=answer(p,task(p).options.find(o=>o.id!==task(p).answer).id);assert.equal(errorTrainerStats(p).open,1);
 p=start(p);const first=active(p).variant;p=answer(p);assert.equal(errorTrainerXP(p.errorTrainer),0);
 p=start(p,'basics:direction');assert.notEqual(active(p).variant,first);p=answer(p);assert.equal(errorTrainerStats(p).recovered,1);assert.equal(errorTrainerXP(p.errorTrainer),10);
 p=start(p,'basics:direction');p=answer(p);assert.equal(errorTrainerXP(p.errorTrainer),10);
 p=observedDirection(p,{lesson:'basics',variant:0,history:[],move:'R',guided:true,practice:false,demo:false});assert.equal(errorTrainerStats(p).open,1);assert.equal(errorTrainerStats(p).confirmed,0);assert.equal(errorTrainerXP(p.errorTrainer),10);assert.ok(errorTrainerBadges[0].earned(p));
 p=start(p);p=answer(p);p=start(p);p=answer(p);assert.equal(errorTrainerStats(p).recovered,1);assert.equal(errorTrainerXP(p.errorTrainer),10);
 assert.deepEqual(sanitizeProfile(p).errorTrainer,p.errorTrainer);assert.equal(xpOf(p),10);
});
test('invalid input, foreign run, stale/repeated answers, forged XP and unknown fields rejected, bounded sanitizer',()=>{
 let p=start(emptyProfile(),'basics:position'),id=active(p).runId,q=task(p);
 for(const bad of [null,[],{kind:'start'},{kind:'answer',runId:randomUUID(),choice:q.answer},{kind:'answer',runId:id,choice:'bad'},{kind:'answer',runId:id,choice:q.answer,earned:9999},{kind:'hint',runId:id,player:'other'},{kind:'answer',runId:id,choice:['x']}])assert.equal(errorTrainerAction(p,bad),null);
 p=answer(p);assert.equal(errorTrainerAction(p,{kind:'answer',runId:id,choice:q.answer}),null);
 const sanitized=cleanErrorTrainer({version:1,direction:{basics:Infinity,exam:40},items:{'basics:position':{correct:1,wrong:1e12,earned:true,variants:[999,0,1]},'__proto__':{correct:10}},active:{group:'basics:position',variant:0,runId:'wrong'}});
 assert.equal(sanitized.items['basics:position'].wrong,1000000);assert.equal(sanitized.items['basics:position'].earned,false);assert.equal(sanitized.items['basics:position'].variants.length,1);assert.deepEqual(sanitized.direction,{});assert.equal(sanitized.active,null);
});

test('adaptive repeats cycle through the complete variant bank instead of alternating between two memorized prompts',()=>{
 let p=emptyProfile();const group='basics:position',variants=drillVariants(group),seen=[];
 for(let i=0;i<variants.length;i++){p=start(p,group);seen.push(active(p).variant);p=answer(p,task(p).options.find(o=>o.id!==task(p).answer).id);}
 assert.equal(new Set(seen).size,variants.length);
});
