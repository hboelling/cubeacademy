import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createCube} from '../src/model.js';
import {required,variantsFor} from '../src/course.js';
import {grid,SOLVED} from '../src/cube-rules.js';
import {pieceKeys,pieceAt,simulateTechnique,traceTechnique,compareTechnique,techniqueTasks,techniqueAction,emptyTechnique,techniqueStats,techniqueBadges,recommendTechnique} from '../src/technique.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';

test('all eight techniques and variants reach the goal; every frame agrees with cubejs and physical sticker identities',()=>{
 assert.equal(required.length,8);assert.equal(pieceKeys.length,20);
 for(const l of required)for(const v of variantsFor(l.id)){
  const s=simulateTechnique(l.id,v);assert.ok(s.goal,l.id+':'+v);
  for(let i=0;i<s.states.length;i++)assert.equal(s.states[i],createCube([...s.e.startSeq,...s.moves.slice(0,i)]).asString());
  for(const key of pieceKeys){const trace=traceTechnique(s,key);assert.equal(trace.length,s.states.length);
   for(const p of trace){const state=s.states[p.index];assert.equal(p.indices.map(i=>state[i]).sort().join(''),key);for(const j of p.indices)assert.equal(pieceAt(state,j),key);for(const o of p.orientation)assert.ok(p.indices.some(j=>state[j]===o.color&&grid[j].face===o.face));assert.equal(p.exact,p.indices.every(j=>state[j]===SOLVED[j]));assert.equal(p.moved,p.index>0&&p.position!==trace[p.index-1].position);}
  }
 }
});
test('24 prediction tasks have distinct IDs, plausible choices and actual computed outcomes',()=>{
 assert.equal(new Set(techniqueTasks.map(t=>t.id)).size,24);
 for(const t of techniqueTasks){const s=simulateTechnique(t.lesson,t.variant,t.moves,0);assert.equal(s.states[0],t.initial);const p=traceTechnique(s,t.key).at(-1);assert.equal(t.answer,t.type==='position'?p.position:t.type==='orientation'?p.orientation.find(o=>o.color===t.color).face:p.exact?'exact':p.home?'twisted':'elsewhere');assert.equal(new Set(t.options).size,t.options.length);assert.ok(t.options.includes(t.answer));}
});
test('branch comparison is based on actual states, not number of moves',()=>{
 for(const l of required){const s=simulateTechnique(l.id,0),n=Math.min(1,s.moves.length);const c=compareTechnique(l.id,0,n,s.moves.slice(n));assert.ok(c.same&&c.goal);const x=compareTechnique(l.id,0,n,['R',"R'"]);assert.equal(x.alternative.states.at(-1),s.states[n]);assert.equal(x.alternativeMoves,2);}
 assert.equal(compareTechnique('basics',0,-1,[]),null);assert.equal(compareTechnique('basics',0,0,['bad']),null);assert.equal(compareTechnique('basics',0,0,Array(81).fill('R')),null);
});
test('prediction answers are bound to a run, wrong attempts earn no XP, correct rewards are unique and migratable',()=>{
 let p=emptyTechnique(),q=techniqueTasks[0];const start=()=>p=techniqueAction(p,{kind:'start',taskId:q.id},1,randomUUID);const answer=choice=>techniqueAction(p,{kind:'answer',runId:p.active.runId,choice},2,randomUUID);
 start();assert.equal(techniqueAction(p,{kind:'answer',runId:randomUUID(),choice:q.answer}),null);assert.equal(answer('invalid'),null);p=answer(q.options.find(x=>x!==q.answer));assert.equal(techniqueStats(p).xp,0);assert.equal(answer(q.answer),null);
 start();p=answer(q.answer);assert.equal(techniqueStats(p).xp,10);start();p=answer(q.answer);assert.equal(techniqueStats(p).xp,10);assert.equal(techniqueStats(p).wrong,1);assert.ok(techniqueBadges[0].earned({technique:p}));assert.notEqual(recommendTechnique(p,q.lesson).id,q.id);
 const old=emptyProfile();delete old.technique;assert.equal(sanitizeProfile(old).technique.version,1);const profile=sanitizeProfile({...old,technique:p});assert.deepEqual(profile.technique,p);assert.equal(xpOf(profile),xpOf(sanitizeProfile(old))+10);
 for(const t of techniqueTasks){p=techniqueAction(p,{kind:'start',taskId:t.id},3,randomUUID);p=techniqueAction(p,{kind:'answer',runId:p.active.runId,choice:t.answer},4,randomUUID);}
 assert.equal(techniqueStats(p).xp,240);assert.ok(techniqueBadges.every(b=>b.earned({technique:p})));
});
