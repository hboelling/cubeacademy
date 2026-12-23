/** Offline-only account purge and expired record cleanup.
 * Do not run while any application writer or replica can reintroduce data.
 * Repeated runs are safe. Accounts are deleted last, after a verification sweep. */
import {ObjyError} from './objy.mjs';
import {hasInvite,removeInvite} from './beta-invites.mjs';
import {duelSequence} from '../src/duel-rules.js';
import {stateFromMoves} from '../src/cube-rules.js';
const PAGE=20,MAX_PAGES=10000;
const idOK=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
async function* scan(db,collection,filter={}){
 let cursor=null;
 for(let page=0;page<MAX_PAGES;page++){
  const rows=await db.search(collection,{...filter,...(cursor?{_id:{$gt:cursor}}:{}),$sort:{_id:1},$limit:PAGE});
  if(rows.length>PAGE)throw new ObjyError(502,'OBJYDB_INVALID_SEARCH_RESPONSE');
  for(const row of rows){if(cursor!==null&&row._id<=cursor)throw new ObjyError(502,'OBJYDB_INVALID_SEARCH_SCOPE');cursor=row._id;yield row;}
  if(rows.length<PAGE)return;
 }
 throw new ObjyError(503,'PRIVACY_SCAN_LIMIT');
}
async function removeOwned(db,c,key,owner){
 const r=await db.read(c,key);if(!r)return false;
 if(r.data.player!==owner)throw new ObjyError(503,'OBJYDB_INVALID_SEARCH_SCOPE');
 await db.delete(c,key,r.version);return true;
}
const matches=(r,id)=>Array.isArray(r.players)&&r.players.some(p=>p.player===id);
export function removeDuelMember(duel,id,now){
 if(!matches(duel,id))return undefined;
 const remaining=duel.players.filter(p=>p.player&&p.player!==id);
 if(!remaining.length)return null;
 const initial=stateFromMoves(duelSequence(duel));
 const players=duel.players.map(p=>p.player===id?{player:null,name:'Gelöschtes Konto',facelets:initial,seq:0,finishedAt:null,forfeited:true,lastActionId:null}:p);
 const active=['Wartend','Aktiv'].includes(duel.state);
 return {...duel,players,revision:duel.revision+1,...(active?{state:'Abgebrochen',endedAt:now,endReason:'Konto nicht verfügbar',winner:null}:{})};
}
export function removeCompetitionMember(event,id){
 if(!matches(event,id))return undefined;
 return {...event,players:event.players.filter(p=>p.player!==id),revision:event.revision+1};
}
async function scrubShared(db,collection,id,fn){
 let count=0;
 // An intentionally complete keyset scan does not depend on nested-array query coverage.
 for await(const hit of scan(db,collection)){
  if(!matches(hit,id))continue;
  const row=await db.read(collection,hit._id);if(!row)continue;
  const next=fn(row.data,id);if(next===undefined)continue;
  if(next===null)await db.delete(collection,hit._id,row.version);
  else await db.replace(collection,hit._id,row.version,next);
  count++;
 }
 return count;
}
async function verifyNoReferences(db,id,email){
 if(await hasInvite(db,email))throw new ObjyError(503,'PRIVACY_REFERENCE_REMAINING');
 for(const c of ['playerProgress','competitionRecords','physicalSessions','adminSecurity'])if(await db.read(c,id))throw new ObjyError(503,'PRIVACY_REFERENCE_REMAINING');
 // Verify all direct and shared associations during the maintenance window.
 for await(const s of scan(db,'sessions'))if(s.player===id)throw new ObjyError(503,'PRIVACY_REFERENCE_REMAINING');
 for(const c of ['duels','competitionEvents'])for await(const r of scan(db,c))if(matches(r,id))throw new ObjyError(503,'PRIVACY_REFERENCE_REMAINING');
}
export async function purgeAccount(db,id,now=Date.now()){
 if(!idOK(id))throw new ObjyError(400,'PRIVACY_INVALID_ID');
 const player=await db.read('players',id);
 if(!player)return {alreadyRemoved:true};
 if(player.data.state!=='LöschungBeantragt'||!Number.isSafeInteger(player.data.deletionRequestedAt)||player.data.deletionRequestedAt<=0)throw new ObjyError(409,'PRIVACY_NOT_REQUESTED');
 const counts={sessions:0,privateRecords:0,duels:0,competitionEvents:0};
 for await(const s of scan(db,'sessions'))if(s.player===id&&await removeOwned(db,'sessions',s._id,id))counts.sessions++;
 for(const c of ['playerProgress','competitionRecords','physicalSessions','adminSecurity'])if(await removeOwned(db,c,id,id))counts.privateRecords++;
 counts.duels=await scrubShared(db,'duels',id,(d,key)=>removeDuelMember(d,key,now));
 counts.competitionEvents=await scrubShared(db,'competitionEvents',id,removeCompetitionMember);
 await removeInvite(db,player.data.email);
 await verifyNoReferences(db,id,player.data.email);
 // Re-read and compare the original version before removing identity.
 const current=await db.read('players',id);
 if(!current||current.version!==player.version||current.data.state!=='LöschungBeantragt')throw new ObjyError(409,'PRIVACY_ACCOUNT_CHANGED');
 await db.delete('players',id,current.version);
 return counts;
}
export async function pendingAccounts(db,limit=20){
 const out=[];
 for await(const row of scan(db,'players',{state:'LöschungBeantragt'})){
  if(row.state!=='LöschungBeantragt'||!idOK(row._id))throw new ObjyError(502,'OBJYDB_INVALID_SEARCH_SCOPE');
  out.push(row._id);if(out.length>=limit)break;
 }
 return out;
}
/** Expired/revoked sessions and stale unconfirmed signups only. No fixed log retention policy imposed. */
export async function cleanupExpired(db,{now=Date.now(),unconfirmedDays=7,sessionRetentionDays=7,apply=false}={}){
 const DAY=86400000;
 if(!Number.isInteger(unconfirmedDays)||unconfirmedDays<2||unconfirmedDays>365||!Number.isInteger(sessionRetentionDays)||sessionRetentionDays<1||sessionRetentionDays>365)throw new ObjyError(400,'PRIVACY_INVALID_RETENTION');
 let sessions=0,unconfirmed=0;
 for await(const s of scan(db,'sessions')){
  if(!Number.isSafeInteger(s.expiresAt)||s.expiresAt>now-sessionRetentionDays*DAY)continue;
  sessions++;if(apply){const r=await db.read('sessions',s._id);if(r&&r.data.expiresAt<=now-sessionRetentionDays*DAY)await db.delete('sessions',s._id,r.version);}
 }
 for await(const p of scan(db,'players',{state:'Ausstehend'})){
  if(p.state!=='Ausstehend'||!Number.isSafeInteger(p.createdAt)||p.createdAt>now-unconfirmedDays*DAY||!Number.isSafeInteger(p.confirmExpiresAt)||p.confirmExpiresAt>now||p.resetExpiresAt>now)continue;
  unconfirmed++;
  if(apply){
   const row=await db.read('players',p._id);
   if(row?.data.state==='Ausstehend'&&row.data.confirmExpiresAt<=now&&!(row.data.resetExpiresAt>now)&&row.data.createdAt<=now-unconfirmedDays*DAY)await db.delete('players',p._id,row.version);
  }
 }
 return {sessions,unconfirmed,apply};
}
