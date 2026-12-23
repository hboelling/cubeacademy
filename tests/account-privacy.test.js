import test from 'node:test';
import assert from 'node:assert/strict';
import {guestData,clearGuestData,GUEST_KEYS,GUEST_SESSION_KEYS} from '../src/account-privacy.js';
import {removeDuelMember,removeCompetitionMember} from '../backend/privacy-maintenance.mjs';
import {stateFromMoves} from '../src/cube-rules.js';
const store=initial=>{const m=new Map(initial);return {getItem:k=>m.get(k)??null,removeItem:k=>m.delete(k)};};
test('Guest export and deletion only affect explicitly owned keys',()=>{
 const local=store([[GUEST_KEYS[0],'{"xp":5}'],['unrelated','secret']]),session=store([[GUEST_SESSION_KEYS[0],'DEMO'],['foreign','private']]);
 assert.deepEqual(guestData(local,session).local[GUEST_KEYS[0]],{xp:5});
 assert.equal(guestData(local,session).local.unrelated,undefined);
 clearGuestData(local,session);assert.equal(local.getItem('unrelated'),'secret');assert.equal(session.getItem('foreign'),'private');
 assert.deepEqual(guestData(local,session).local,{});
});
test('Deletion anonymizes shared duel without affecting opponent and aborts active game',()=>{
 const opponent={player:'other',name:'Other',facelets:stateFromMoves(['R']),seq:3};
 const duel={_id:'A',state:'Aktiv',revision:4,scramble:['U'],players:[{player:'deleted',name:'Name',facelets:stateFromMoves(['F']),seq:2,lastActionId:'secret'},opponent]};
 const next=removeDuelMember(duel,'deleted',20);
 assert.equal(next.state,'Abgebrochen');assert.equal(next.players[0].player,null);assert.equal(next.players[0].lastActionId,null);assert.deepEqual(next.players[1],opponent);assert.equal(next.players[0].facelets,stateFromMoves(['U']));
 assert.equal(removeDuelMember({...duel,players:[duel.players[0]]},'deleted',20),null);
 assert.deepEqual(removeCompetitionMember({players:[{player:'deleted'},opponent],revision:0},'deleted').players,[opponent]);
});
