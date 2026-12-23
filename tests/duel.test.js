import test from 'node:test';
import assert from 'node:assert/strict';
import {DuelService} from '../backend/duel.mjs';
import {duelStats} from '../src/duel-rules.js';
import {SOLVED,stateFromMoves} from '../src/cube-rules.js';
import {randomUUID} from 'node:crypto';
class DB{
 constructor(){this.rows=new Map();}
 async read(c,id){return this.rows.has(id)?structuredClone(this.rows.get(id)):null;}
 async create(c,data){if(this.rows.has(data._id))throw Object.assign(Error(),{status:409});this.rows.set(data._id,{data:structuredClone(data),version:'1'});}
 async replace(c,id,v,data){const row=this.rows.get(id);if(row.version!==v)throw Object.assign(Error(),{status:412});const next={data:structuredClone(data),version:String(Number(v)+1)};this.rows.set(id,next);return structuredClone(next);}
}
const a={_id:'a',name:'A'},b={_id:'b',name:'B'},c={_id:'c',name:'C'};
test('Lobby expiry, zero early moves, and forfeits are server-authoritative',async()=>{
 let now=1000000;const db=new DB(),service=new DuelService(db,()=>now);
 const m=await service.create(a,{difficulty:5});
 await assert.rejects(service.get(c,m.code),e=>e.status===404);
 now+=15*60*1000;assert.equal((await service.get(a,m.code)).state,'Abgebrochen');
 const n=await service.create(a,{difficulty:5});const joined=await service.join(b,{code:n.code});
 await assert.rejects(service.turn(a,{code:n.code,seq:0,actionId:randomUUID(),move:'R'}),e=>e.code==='DUEL_NOT_ACTIVE');
 now=joined.startsAt;const left=await service.leave(b,{code:n.code});assert.equal(left.winner,0);assert.equal(left.players[1].forfeited,true);assert.equal(left.state,'Beendet');
 const x=await service.create(a,{difficulty:5}),y=await service.join(b,{code:x.code});now=y.expiresAt+1;const expired=await service.get(a,x.code);assert.equal(expired.state,'Beendet');assert.equal(expired.winner,null);
});
test('Progress counts physical cubies, not just colored stickers',()=>{assert.equal(duelStats(SOLVED).correct,20);assert.equal(duelStats(stateFromMoves(['R'])).correct,12);assert.equal(duelStats(stateFromMoves(['R'])).solved,false);});
test('Learning duel uses identical validated partial goal and ends without requiring the whole cube',async()=>{
 const {createExercise,variantsFor,objectiveMet}=await import('../src/course.js');
 let now=100000;const db=new DB(),service=new DuelService(db,()=>now);
 await assert.rejects(service.create(a,{lesson:'exam'}),e=>e.code==='INVALID_LESSON');
 const m=await service.create(a,{lesson:'cross'}),joined=await service.join(b,{code:m.code});
 assert.equal(m.lesson,'cross');assert.deepEqual(m.scramble,[]);assert.equal(joined.players[0].facelets,joined.players[1].facelets);
 const ex=variantsFor('cross').map(v=>createExercise('cross',v)).find(e=>stateFromMoves(e.startSeq)===m.players[0].facelets);
 assert.ok(ex);assert.equal(m.players[0].total,4);now=joined.startsAt;
 let r=joined;
 for(let i=0;i<ex.moves.length&&!r.players[0].solved;i++)r=await service.turn(a,{code:m.code,seq:i,move:ex.moves[i],actionId:randomUUID()});
 assert.equal(r.winner,0);assert.ok(objectiveMet('cross',r.players[0].facelets));assert.notEqual(r.players[0].facelets,SOLVED);
});
