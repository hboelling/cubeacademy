import test from 'node:test';
import assert from 'node:assert/strict';
import {required,createExercise,objectiveMet} from '../src/course.js';
import {applyMove,stateFromMoves,grid,SOLVED,scramble} from '../src/cube-rules.js';
import {explainMove} from '../src/coach.js';
function validate(x,s,m){
 assert.ok(x);assert.equal(x.beforeState,s);assert.equal(x.afterState,applyMove(s,m));
 const colors=(state,ix)=>ix.map(i=>state[i]).sort().join('');
 assert.equal(colors(s,x.fromIndices),x.pieceKey);assert.equal(colors(x.afterState,x.toIndices),x.pieceKey);
 assert.ok(x.fromIndices.every(i=>grid[i].pos.join()===x.position.join()));
 assert.ok(x.toIndices.every(i=>grid[i].pos.join()===x.toPosition.join()));
 assert.equal(x.afterCount-x.beforeCount,x.gained-x.lost);
 assert.ok(x.beforeCount<=x.max&&x.afterCount<=x.max);
 if(x.kind==='direct')assert.ok(x.gained>0);
 if(x.kind==='setup')assert.ok(x.later>0);
 if(x.lost)assert.ok(x.caution);
}
test('Every animated lesson move identifies the same physical cubie before and after, in all 32 variants',()=>{
 let direct=0,setup=0,warnings=0,moves=0;
 for(const l of required)for(let variant=0;variant<4;variant++){
  const e=createExercise(l.id,variant);let s=stateFromMoves(e.startSeq);
  for(let i=0;i<e.moves.length;i++){
   const x=explainMove(s,e.moves.slice(i),l.id);validate(x,s,e.moves[i]);moves++;
   direct+=x.kind==='direct';setup+=x.kind==='setup';warnings+=!!x.caution;
   if(x.kind==='setup')assert.ok(x.later<e.moves.length-i);
   s=x.afterState;
  }
  assert.ok(objectiveMet(l.id,s));
 }
 assert.ok(direct>0&&setup>0&&warnings>0&&moves>200);
});
test('White cross example identifies exact green-white edge and improves correct target edges',()=>{
 const e=createExercise('cross'),s=stateFromMoves(e.startSeq),x=explainMove(s,e.moves,'cross');
 assert.equal(x.kind,'direct');assert.equal(x.pieceKey,'FU');assert.equal(x.beforeCount,2);assert.equal(x.afterCount,3);assert.equal(x.max,4);
});
test('Free-mode explanations follow actual cube geometry after random turns',()=>{
 for(let i=0;i<50;i++){const m=scramble(9),s=stateFromMoves(m),p=scramble(3);validate(explainMove(s,p,'free'),s,p[0]);}
 assert.equal(explainMove(SOLVED,[]),null);
});
