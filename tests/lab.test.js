import test from 'node:test';
import assert from 'node:assert/strict';
import Cube from '../vendor/cubejs/index.js';
import {labExamples,labTasks,labTask,parseSequence,buildAlgorithm,analyzeAlgorithm,compareAlgorithms,labAction,labStats,emptyLab,cleanLab,recommendLab,evaluateLab} from '../src/lab.js';
import {inverseSeq,SOLVED,scramble} from '../src/cube-rules.js';
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
test('V17 strict parser and exact inverse blocks',()=>{
 assert.deepEqual(parseSequence("R U’ F2"),['R',"U'",'F2']);assert.equal(parseSequence('R X'),null);assert.equal(parseSequence('R '.repeat(49)),null);
 const a=['R','U'],b=['F2'];assert.deepEqual(buildAlgorithm('commutator',a,b).seq,['R','U','F2',"U'","R'",'F2']);assert.deepEqual(buildAlgorithm('conjugate',a,b).seq,['R','U','F2',"U'","R'"]);assert.equal(buildAlgorithm('invalid',a,b),null);assert.equal(buildAlgorithm('commutator',[],b),null);
});
test('V17 physical identity, affected pieces, cycles and temporary restoration',()=>{
 const x=analyzeAlgorithm(labExamples[0].seq);assert.equal(x.changed.length,7);assert.equal(x.edges,3);assert.equal(x.corners,4);assert.equal(x.unchanged,13);assert.equal(x.moved+x.twisted,7);assert.equal(x.cycles.flat().length,x.moved);
 const y=analyzeAlgorithm(labExamples[1].seq);assert.equal(y.state,SOLVED);assert.equal(y.changed.length,0);assert.equal(y.temporary.length,16);
 const z=analyzeAlgorithm(labExamples[2].seq);assert.equal(z.changed.length,3);assert.equal(z.edges,0);assert.equal(z.corners,3);
});
test('V17 random algorithm analysis agrees with independent cubejs cubie arrays',()=>{
 for(let i=0;i<80;i++){const seq=scramble(18),c=new Cube();c.move(seq.join(' '));const x=analyzeAlgorithm(seq),raw=c.toJSON();assert.equal(x.state,c.asString());assert.equal(x.corners,raw.cp.filter((p,j)=>p!==j||raw.co[j]!==0).length);assert.equal(x.edges,raw.ep.filter((p,j)=>p!==j||raw.eo[j]!==0).length);assert.equal(x.cycles.flat().length,x.moved);assert.equal(x.changed.length+x.unchanged,20);assert.equal(analyzeAlgorithm([...seq,...inverseSeq(seq)]).identity,true);}
});
test('V17 equivalence uses full orientation and permutation; metrics and adjacent simplification',()=>{
 const x=compareAlgorithms(['R','R'],['R2']);assert.equal(x.equivalent,true);assert.equal(x.htmDelta,-1);assert.equal(x.qtmDelta,0);assert.deepEqual(x.a.compact,['R2']);assert.equal(compareAlgorithms(['R','U'],['U','R']).equivalent,false);
});
test('V17 all 12 challenge solutions independently validated; special identity pattern',()=>{
 assert.equal(labTasks.length,12);for(const t of labTasks)assert.equal(evaluateLab(t,t.kind==='predict'?{choice:t.answer}:{sequence:t.seq}).correct,true,t.id);
 assert.equal(evaluateLab(labTask('b1'),{sequence:['R',"R'"]}).correct,false);
 assert.equal(evaluateLab(labTask('b1'),{sequence:['F','B',"F'","B'"]}).correct,true);
 assert.equal(evaluateLab(labTask('b0'),{sequence:['X']}),null);
 assert.equal(evaluateLab(labTask('p0'),{choice:'invalid'}),null);
});
test('V17 XP once per task, server evaluates submitted answers and denies stale or duplicate actions',()=>{
 let p=labAction(emptyLab(),{kind:'start',taskId:'p0'},100,()=>id);const t=labTask('p0');assert.equal(labAction(p,{kind:'submit',runId:'wrong',choice:t.answer}),null);
 p=labAction(p,{kind:'submit',runId:id,choice:t.answer,correct:false,xp:9999},200);assert.equal(p.active.correct,true);assert.equal(labStats(p).xp,10);assert.equal(labAction(p,{kind:'submit',runId:id,choice:t.answer}),null);
 p=labAction(p,{kind:'start',taskId:'p0'},300,()=>id);p=labAction(p,{kind:'submit',runId:id,choice:t.answer},400);assert.equal(labStats(p).xp,10);
 p=labAction(p,{kind:'start',taskId:'b0'},500,()=>id);p=labAction(p,{kind:'submit',runId:id,sequence:labTask('b0').seq},600);assert.equal(labStats(p).xp,30);assert.deepEqual(cleanLab(p),p);
 assert.notEqual(recommendLab(p).id,'p0');
});
test('V17 private collection input bounds, save/remove and old profiles',()=>{
 assert.deepEqual(cleanLab({}),emptyLab());let p=emptyLab();assert.equal(labAction(p,{kind:'save',name:'',sequence:['R']}),null);assert.equal(labAction(p,{kind:'save',name:'x',sequence:['X']}),null);
 for(let i=0;i<24;i++)p=labAction(p,{kind:'save',name:' A '+i,sequence:['R']},i+1,()=>id.slice(0,-2)+i.toString(16).padStart(2,'0'));
 assert.equal(p.library.length,24);assert.equal(labAction(p,{kind:'save',name:'full',sequence:['R']}),null);assert.equal(labStats(p).xp,0);assert.equal(labAction(p,{kind:'delete',id:'unknown'}),null);p=labAction(p,{kind:'delete',id:p.library[0].id});assert.equal(p.library.length,23);assert.deepEqual(cleanLab(p),p);
});
