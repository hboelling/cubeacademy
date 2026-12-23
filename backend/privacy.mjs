/** Account/privacy service. The browser never supplies a subject for self-service.
 * Fields and queries are allowlisted; all writes are CAS protected. */
import {digest,emailId,normalizeEmail,nameOK,passwordOK,hashPassword,verifyPassword} from './auth.mjs';
import {singleMailbox} from './mail.mjs';
import {fail} from './errors.mjs';
import {mutate,ObjyError} from './objy.mjs';
import {sanitizeProfile} from '../src/progress.js';

const ownShape=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const assertShape=(v,keys)=>{if(!ownShape(v,keys))fail(400,'ACCOUNT_INVALID');};
const idOK=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const sessionHandle=s=>digest('cube-session-handle:'+s._id);
const publicAccount=p=>({displayName:p.name,email:p.email,rankingVisible:p.rankingVisible===true,state:p.state,createdAt:p.createdAt,updatedAt:p.updatedAt});
export const isAccountAdmin=(config,p)=>!!p&&p.state==='Aktiv'&&Array.isArray(config.accountAdmins)&&config.accountAdmins.includes(p.email);
const withoutTokens=p=>{
 const {resetHash,resetExpiresAt,resetSentAt,confirmHash,confirmExpiresAt,confirmSentAt,...rest}=p;
 return rest;
};
const MAX_EXPORT_ROWS=500,PAGE_SIZE=20;
export async function collectOwned(db,collection,filter,belongs,max=MAX_EXPORT_ROWS){
 const out=[];let cursor=null;
 for(;;){
  const rows=await db.search(collection,{...filter,...(cursor?{_id:{$gt:cursor}}:{}),$sort:{_id:1},$limit:PAGE_SIZE});
  if(rows.length>PAGE_SIZE)throw new ObjyError(502,'OBJYDB_INVALID_SEARCH_RESPONSE');
  for(const row of rows){
   if(!belongs(row)||cursor!==null&&row._id<=cursor)throw new ObjyError(502,'OBJYDB_INVALID_SEARCH_SCOPE');
   cursor=row._id;out.push(row);if(out.length>max)fail(409,'ACCOUNT_EXPORT_TOO_LARGE');
  }
  if(rows.length<PAGE_SIZE)return out;
 }
}
const member=(row,id)=>Array.isArray(row.players)&&row.players.some(p=>p.player===id);
const sessionPublic=(s,current)=>({handle:sessionHandle(s),current:s._id===current._id,createdAt:s.createdAt,expiresAt:s.expiresAt});
const ownCompetition=(e,id)=>{
 const p=e.players.find(x=>x.player===id);
 return {eventId:e._id,kind:e.kind,startsAt:e.startsAt,endsAt:e.endsAt,state:p.state,round:p.round,rounds:p.rounds.map(r=>({durationMs:r.durationMs,moves:r.moves})),facelets:p.facelets,moves:p.moves,startedAt:p.startsAt,finishedAt:p.finishedAt};
};
const ownDuel=(e,id)=>{
 const i=e.players.findIndex(x=>x.player===id),p=e.players[i];
 return {code:e._id,state:e.state,createdAt:e.createdAt,startsAt:e.startsAt,endedAt:e.endedAt,expiresAt:e.expiresAt,facelets:p.facelets,moves:p.seq,finishedAt:p.finishedAt,forfeited:p.forfeited,result:e.winner===null?null:e.winner===i?'Gewonnen':'Nicht gewonnen'};
};
export class PrivacyService{
 constructor(db,config,now=Date.now){this.db=db;this.config=config;this.now=now;}
 async fresh(session,inputPassword=null){
  const [row,live]=await Promise.all([this.db.read('players',session.player._id),this.db.read('sessions',session.session._id)]);
  if(!live||live.data.player!==session.player._id||live.data.state!=='Aktiv'||live.data.expiresAt<=this.now()||live.data.authVersion!==session.session.authVersion||!row||row.data.state!=='Aktiv'||row.data.authVersion!==session.session.authVersion)fail(401,'LOGIN_REQUIRED');
  if(inputPassword!==null&&!await verifyPassword(inputPassword,row.data.passwordHash))fail(403,'ACCOUNT_PASSWORD_REQUIRED');
  return row;
 }
 async replacePlayer(row,next){
  try{return (await this.db.replace('players',row.data._id,row.version,{...next,updatedAt:this.now()})).data;}
  catch(e){if(e.status===412)fail(409,'ACCOUNT_CONFLICT');throw e;}
 }
 async settings(session){
  const row=await this.fresh(session);
  const sessions=await this.sessions(session,row.data);
  return {account:publicAccount(row.data),sessions:sessions.items,moreSessions:sessions.more,accountAdmin:!this.config.adminCenter?.enabled&&isAccountAdmin(this.config,row.data)};
 }
 async sessions(session,p){
  // Fetch only active sessions for this account, exact owner and current authVersion.
  const rows=await this.db.search('sessions',{player:p._id,state:'Aktiv',authVersion:p.authVersion,expiresAt:{$gt:this.now()},$sort:{_id:1},$limit:101});
  if(rows.length>101||rows.some(s=>s.player!==p._id||s.state!=='Aktiv'||s.authVersion!==p.authVersion||s.expiresAt<=this.now()||!idOK(s._id)))throw new ObjyError(502,'OBJYDB_INVALID_SEARCH_SCOPE');
  const current=rows.find(s=>s._id===session.session._id)||session.session;
  const items=[current,...rows.filter(s=>s._id!==current._id)].slice(0,100).map(s=>sessionPublic(s,session.session)).sort((a,b)=>Number(b.current)-Number(a.current)||b.createdAt-a.createdAt);
  return {items,more:rows.length>100||(!rows.some(s=>s._id===current._id)&&rows.length>=100)};
 }
 async profile(session,input){
  assertShape(input,['displayName','rankingVisible']);
  if(!nameOK(input.displayName)||typeof input.rankingVisible!=='boolean')fail(400,'ACCOUNT_INVALID');
  const row=await this.fresh(session);
  const p=await this.replacePlayer(row,{...row.data,name:input.displayName.trim(),rankingVisible:input.rankingVisible});
  return {account:publicAccount(p)};
 }
 async password(session,input){
  assertShape(input,['currentPassword','newPassword']);
  if(typeof input.currentPassword!=='string'||!passwordOK(input.newPassword)||input.currentPassword===input.newPassword)fail(400,'INVALID_PASSWORD');
  const row=await this.fresh(session,input.currentPassword),hash=await hashPassword(input.newPassword);
  await this.replacePlayer(row,{...withoutTokens(row.data),passwordHash:hash,authVersion:row.data.authVersion+1});
  return {signedOut:true};
 }
 async revoke(session,input){
  assertShape(input,['handle']);
  if(!idOK(input.handle))fail(400,'ACCOUNT_INVALID');
  const row=await this.fresh(session);
  const rows=await this.db.search('sessions',{player:row.data._id,state:'Aktiv',authVersion:row.data.authVersion,expiresAt:{$gt:this.now()},$sort:{_id:1},$limit:101});
  if(rows.length>101||rows.some(s=>s.player!==row.data._id||!idOK(s._id)))throw new ObjyError(502,'OBJYDB_INVALID_SEARCH_SCOPE');
  const target=rows.find(s=>sessionHandle(s)===input.handle);
  if(!target)fail(404,'ACCOUNT_SESSION_NOT_FOUND');
  await mutate(this.db,'sessions',target._id,s=>{
   if(s.player!==row.data._id)fail(403,'FORBIDDEN');
   return s.state==='Widerrufen'?null:{...s,state:'Widerrufen'};
  });
  return {signedOut:target._id===session.session._id};
 }
 async revokeAll(session,input){
  assertShape(input,['currentPassword']);
  if(typeof input.currentPassword!=='string')fail(400,'ACCOUNT_INVALID');
  const row=await this.fresh(session,input.currentPassword);
  await this.replacePlayer(row,{...withoutTokens(row.data),authVersion:row.data.authVersion+1});
  return {signedOut:true};
 }
 async requestDeletion(session,input){
  assertShape(input,['currentPassword','confirm']);
  if(typeof input.currentPassword!=='string'||input.confirm!=='KONTO LÖSCHEN')fail(400,'ACCOUNT_INVALID');
  const row=await this.fresh(session,input.currentPassword);
  await this.replacePlayer(row,{...withoutTokens(row.data),rankingVisible:false,state:'LöschungBeantragt',deletionRequestedAt:this.now(),authVersion:row.data.authVersion+1});
  return {signedOut:true,deletionRequested:true};
 }
 async export(session,input){
  assertShape(input,['currentPassword']);
  if(typeof input.currentPassword!=='string')fail(400,'ACCOUNT_INVALID');
  const row=await this.fresh(session,input.currentPassword),id=row.data._id;
  const owned=(c)=>this.db.read(c,id).then(r=>{if(r&&r.data.player!==id)throw new ObjyError(502,'OBJYDB_INVALID_SEARCH_SCOPE');return r?.data||null;});
  const [progress,physical,records,sessions,duels,events]=await Promise.all([
   owned('playerProgress'),owned('physicalSessions'),owned('competitionRecords'),
   collectOwned(this.db,'sessions',{player:id},r=>r.player===id),
   collectOwned(this.db,'duels',{players:{$elemMatch:{player:id}}},r=>member(r,id)),
   collectOwned(this.db,'competitionEvents',{players:{$elemMatch:{player:id}}},r=>member(r,id))
  ]);
  // Recheck account/session after long collection reads, before disclosing data.
  await this.fresh(session);
  const result={format:'Cube Academy persönlicher Datenexport',version:1,exportedAt:this.now(),account:publicAccount(row.data),
   learning:progress?{profile:sanitizeProfile(progress.profile),run:progress.run,updatedAt:progress.updatedAt}:null,
   physical:physical?{session:physical.session,updatedAt:physical.updatedAt}:null,
   competitionRecords:records?{records:records.records,pending:records.pending,updatedAt:records.updatedAt}:null,
   sessions:sessions.map(s=>({state:s.state,createdAt:s.createdAt,expiresAt:s.expiresAt,valid:s.state==='Aktiv'&&s.authVersion===row.data.authVersion&&s.expiresAt>this.now()})),
   duels:duels.map(d=>ownDuel(d,id)),competitions:events.map(e=>ownCompetition(e,id))};
  if(Buffer.byteLength(JSON.stringify(result))>8*1024*1024)fail(409,'ACCOUNT_EXPORT_TOO_LARGE');
  return result;
 }
 async adminLookup(session,input){
  assertShape(input,['email']);const own=await this.fresh(session);
  if(!isAccountAdmin(this.config,own.data))fail(403,'FORBIDDEN');
  const email=normalizeEmail(input.email);if(!singleMailbox(email))fail(400,'INVALID_EMAIL');
  const subject=await this.db.read('players',emailId(email));
  return {account:subject?publicAccount(subject.data):null,protected:!!subject&&(subject.data._id===own.data._id||this.config.accountAdmins.includes(subject.data.email))};
 }
 async adminState(session,input){
  assertShape(input,['email','currentPassword','state']);
  if(typeof input.currentPassword!=='string'||!['Aktiv','Gesperrt'].includes(input.state))fail(400,'ACCOUNT_INVALID');
  const own=await this.fresh(session,input.currentPassword);
  if(!isAccountAdmin(this.config,own.data))fail(403,'FORBIDDEN');
  const email=normalizeEmail(input.email);if(!singleMailbox(email))fail(400,'INVALID_EMAIL');
  const id=emailId(email);if(id===own.data._id||this.config.accountAdmins.includes(email))fail(403,'FORBIDDEN');
  const row=await this.db.read('players',id);
  if(!row)fail(404,'NOT_FOUND');
  if(!['Aktiv','Gesperrt'].includes(row.data.state))fail(409,'ACCOUNT_CONFLICT');
  if(row.data.state===input.state)return {account:publicAccount(row.data)};
  const p=await this.replacePlayer(row,{...withoutTokens(row.data),state:input.state,authVersion:row.data.authVersion+1});
  return {account:publicAccount(p)};
 }
}
