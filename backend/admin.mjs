import {createHmac,randomUUID} from 'node:crypto';
import {rolesFor} from './admin-config.mjs';
import {matchingStep} from './admin-totp.mjs';
import {digest,emailId,normalizeEmail} from './auth.mjs';
import {BETA_MAX_ADDRESSES,BETA_MAX_DAYS,closedBeta,issueBetaInvite} from './beta-access.mjs';
import {invitation,singleMailbox} from './mail.mjs';
import {fail} from './errors.mjs';
import {readOrCreate,mutate,ObjyError} from './objy.mjs';
import {PrivacyService} from './privacy.mjs';
import {pilotReport} from './pilot-report.mjs';

const PAGE=20,STATES=['Ausstehend','Aktiv','Gesperrt','LöschungBeantragt'];
const objectId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const shape=(input,keys)=>{if(!input||Object.keys(input).some(k=>!keys.includes(k)))fail(400,'ADMIN_INVALID');};
const publicPlayer=(p,protectedAccount)=>({id:p._id,name:p.name,email:p.email,state:p.state,createdAt:p.createdAt,protected:protectedAccount,rankingVisible:p.rankingVisible===true});
const publicEvent=(e,now)=>({id:e._id,name:e.name,kind:e.kind,startsAt:e.startsAt,endsAt:e.endsAt,participants:e.players.length,finished:e.players.filter(p=>p.state==='Beendet').length,registrationClosed:e.registrationClosed===true,ended:e.endsAt<=now});
const defaultSettings=()=>({_id:'runtime',name:'Betriebseinstellungen',registrationPaused:false,revision:0});
export async function adminSettings(db){
 return (await db.read('adminSettings','runtime'))?.data||defaultSettings();
}
export async function validateAdminSchema(db){
 for(const c of ['adminSecurity','adminAudit','adminSettings'])await db.search(c,{$limit:1});
}
export class AdminService{
 constructor(db,config,monitor,{mailer,invites,now=Date.now}={}){this.mailer=mailer;this.invites=invites;this.db=db;this.config=config;this.monitor=monitor;this.now=now;this.privacy=new PrivacyService(db,config,now);}
 async identity(session,role){
  const row=await this.privacy.fresh(session),roles=rolesFor(this.config,row.data);
  if(!roles.length||role&&!roles.includes(role))fail(403,'FORBIDDEN');
  return {player:row.data,roles};
 }
 tag(value){return createHmac('sha256',this.config.adminCenter.auditKey).update(value).digest('hex');}
 binding(session){return this.tag('session:'+session.session._id);}
 secretVersion(player){return digest(this.config.adminCenter.secrets.get(player.email));}
 async status(session){
  const {player,roles}=await this.identity(session);
  const security=(await this.db.read('adminSecurity',player._id))?.data;
  const unlocked=security?.sessionBinding===this.binding(session)&&security?.secretVersion===this.secretVersion(player)&&security?.expiresAt>this.now();
  return {roles,unlocked:!!unlocked,expiresAt:unlocked?security.expiresAt:0,name:player.name};
 }
 async require(session,role){
  const identity=await this.identity(session,role),security=(await this.db.read('adminSecurity',identity.player._id))?.data;
  if(!security||security.sessionBinding!==this.binding(session)||security?.secretVersion!==this.secretVersion(identity.player)||!(security.expiresAt>this.now()))fail(403,'ADMIN_MFA_REQUIRED');
  return identity.player;
 }
 async audit(actor,action,target,run){
  const id=String(this.now()).padStart(13,'0')+'-'+randomUUID();
  await this.db.create('adminAudit',{_id:id,name:action,action,actorKey:this.tag('actor:'+actor._id),targetKey:target?this.tag('target:'+target):'',state:'Begonnen',createdAt:this.now(),finishedAt:0});
  let result;
  try{result=await run();}
  catch(error){await mutate(this.db,'adminAudit',id,r=>({...r,state:'Prüfen',finishedAt:this.now()})).catch(()=>{});throw error;}
  await mutate(this.db,'adminAudit',id,r=>({...r,state:'Erfolgreich',finishedAt:this.now()}));
  return result;
 }
 async unlock(session,input){
  shape(input,['currentPassword','code']);
  if(typeof input.currentPassword!=='string'||typeof input.code!=='string')fail(400,'ADMIN_INVALID');
  const {player}=await this.identity(session);
  await this.privacy.fresh(session,input.currentPassword);
  const step=matchingStep(this.config.adminCenter.secrets.get(player.email),input.code,this.now());
  if(step===null)fail(403,'ADMIN_CODE_INVALID');
  const version=this.secretVersion(player);
  await readOrCreate(this.db,'adminSecurity',player._id,()=>({_id:player._id,name:'MFA',player:player._id,lastStep:-1,secretVersion:version,sessionBinding:'',expiresAt:0}));
  return this.audit(player,'MFA entsperrt',null,async()=>{
   await mutate(this.db,'adminSecurity',player._id,s=>{
    if(s.player!==player._id)fail(403,'FORBIDDEN');
    if(s.secretVersion===version&&step<=s.lastStep)fail(403,'ADMIN_CODE_REPLAY');
    return {...s,secretVersion:version,lastStep:step,sessionBinding:this.binding(session),expiresAt:this.now()+600000};
   });
   return this.status(session);
  });
 }
 async lock(session){
  const {player}=await this.identity(session);
  const row=await this.db.read('adminSecurity',player._id);
  if(row)await mutate(this.db,'adminSecurity',player._id,s=>s.sessionBinding===this.binding(session)?{...s,sessionBinding:'',expiresAt:0}:null);
  return {ok:true};
 }
 protected(p){return rolesFor(this.config,{...p,state:'Aktiv'}).length>0;}
 async page(collection,filter,cursor,belongs){
  if(cursor&&!objectId(cursor))fail(400,'ADMIN_INVALID_CURSOR');
  const rows=await this.db.search(collection,{...filter,...(cursor?{_id:{$gt:cursor}}:{}),$sort:{_id:1},$limit:PAGE+1});
  if(rows.length>PAGE+1)throw new ObjyError(502,'OBJYDB_INVALID_SEARCH_RESPONSE');
  let last=cursor||'';
  for(const item of rows){if(!objectId(item._id)||item._id<=last||!belongs(item))throw new ObjyError(502,'OBJYDB_INVALID_SEARCH_SCOPE');last=item._id;}
  return {rows:rows.slice(0,PAGE),next:rows.length>PAGE?rows[PAGE-1]._id:null};
 }
 async players(session,input){
  const actor=await this.require(session,'konten');shape(input,['email','state','cursor']);
  const state=input.state||'',email=normalizeEmail(input.email),cursor=input.cursor||'';
  if(input.email!==undefined&&typeof input.email!=='string'||input.state!==undefined&&typeof input.state!=='string'||input.cursor!==undefined&&typeof input.cursor!=='string'||state&&!STATES.includes(state)||email&&!singleMailbox(email))fail(400,'ADMIN_INVALID');
  return this.audit(actor,'Konten eingesehen',email?emailId(email):null,async()=>{
   const page=email?{rows:[(await this.db.read('players',emailId(email)))?.data].filter(p=>p&&p.email===email&&(!state||p.state===state)),next:null}:await this.page('players',state?{state}:{},cursor,p=>STATES.includes(p.state)&&(!state||p.state===state));
   return {...page,rows:page.rows.map(p=>publicPlayer(p,this.protected(p)))};
  });
 }
 async playerState(session,input){
  const actor=await this.require(session,'konten');shape(input,['email','state','currentPassword']);
  const email=normalizeEmail(input.email);
  if(!singleMailbox(email)||!['Aktiv','Gesperrt'].includes(input.state)||typeof input.currentPassword!=='string')fail(400,'ADMIN_INVALID');
  await this.privacy.fresh(session,input.currentPassword);
  await this.require(session,'konten');
  const id=emailId(email);
  if(this.protected({email})||id===actor._id)fail(403,'FORBIDDEN');
  return this.audit(actor,input.state==='Aktiv'?'Konto freigegeben':'Konto gesperrt',id,async()=>{
   const p=await mutate(this.db,'players',id,r=>{
    if(r.email!==email||this.protected(r))fail(403,'FORBIDDEN');
    if(!['Aktiv','Gesperrt'].includes(r.state))fail(409,'ACCOUNT_CONFLICT');
    if(r.state===input.state)return null;
    const {resetHash,resetExpiresAt,resetSentAt,confirmHash,confirmExpiresAt,confirmSentAt,...rest}=r;
    return {...rest,state:input.state,authVersion:r.authVersion+1,updatedAt:this.now()};
   });
   return publicPlayer(p,false);
  });
 }
 async revokeSessions(session,input){
  const actor=await this.require(session,'konten');shape(input,['email','currentPassword']);
  const email=normalizeEmail(input.email);
  if(!singleMailbox(email)||typeof input.currentPassword!=='string')fail(400,'ADMIN_INVALID');
  await this.privacy.fresh(session,input.currentPassword);
  await this.require(session,'konten');
  const id=emailId(email);
  if(this.protected({email})||id===actor._id)fail(403,'FORBIDDEN');
  return this.audit(actor,'Sitzungen widerrufen',id,async()=>{
   const p=await mutate(this.db,'players',id,r=>{
    if(r.email!==email||this.protected(r))fail(403,'FORBIDDEN');
    if(r.state!=='Aktiv')fail(409,'ACCOUNT_CONFLICT');
    const {resetHash,resetExpiresAt,resetSentAt,...rest}=r;
    return {...rest,authVersion:r.authVersion+1,updatedAt:this.now()};
   });
   return publicPlayer(p,false);
  });
 }
 async inviteList(session,input){
  const actor=await this.require(session,'konten');shape(input,['cursor']);
  if(input.cursor!==undefined&&typeof input.cursor!=='string'||input.cursor&&!objectId(input.cursor))fail(400,'ADMIN_INVALID_CURSOR');
  const closed=closedBeta(this.config),limits={closed,limit:BETA_MAX_ADDRESSES,registrationPaused:(await adminSettings(this.db)).registrationPaused===true};
  if(!closed)return {...limits,total:0,rows:[],next:null};
  return this.audit(actor,'Einladungen eingesehen',null,async()=>{
   const all=this.invites.list().map(i=>({...i,id:emailId(i.email)})),start=input.cursor?all.findIndex(i=>i.id===input.cursor)+1:0,page=all.slice(start,start+PAGE);
   const players=await Promise.all(page.map(i=>this.db.read('players',i.id)));
   const rows=page.map((i,n)=>({...i,protected:this.protected(i),name:players[n]?.data.name||'',state:players[n]?.data.state||(i.fixed?'Zugelassen':i.expiresAt>this.now()?'Eingeladen':'Abgelaufen')}));
   return {...limits,total:all.length,rows,next:all.length>start+PAGE?page.at(-1).id:null};
  });
 }
 async invite(session,input){
  const actor=await this.require(session,'konten');shape(input,['email','days','currentPassword']);
  const email=normalizeEmail(input.email),{days}=input;
  if(!singleMailbox(email)||!Number.isInteger(days)||days<1||days>BETA_MAX_DAYS||typeof input.currentPassword!=='string')fail(400,'ADMIN_INVALID');
  if(!closedBeta(this.config))fail(409,'BETA_OPEN');
  await this.privacy.fresh(session,input.currentPassword);
  await this.require(session,'konten');
  const id=emailId(email);
  return this.audit(actor,'Einladung erstellt',id,async()=>{
   const player=(await this.db.read('players',id))?.data;
   if(player?.state==='LöschungBeantragt')fail(409,'BETA_ACCOUNT_DELETING');
   const now=this.now(),expiresAt=Math.floor((now+days*86400000)/1000)*1000;
   await this.invites.grant(email,now,expiresAt);
   // An existing account needs no code: it can sign in again as soon as it is admitted.
   if(player)return {email,account:player.state,mailed:false};
   const code=issueBetaInvite(this.config,email,days,now),{link,text}=invitation({origin:this.config.origin,to:email,code,expiresAt});
   let mailed=true;
   try{await this.mailer.send({to:email,kind:'invite',token:code,expiresAt});}
   catch{mailed=false;console.error('Cube Academy: Mailversand nicht erfolgreich (invite).');}
   return {email,account:null,mailed,link,text,expiresAt};
  });
 }
 async revokeInvite(session,input){
  const actor=await this.require(session,'konten');shape(input,['email','currentPassword']);
  const email=normalizeEmail(input.email);
  if(!singleMailbox(email)||typeof input.currentPassword!=='string')fail(400,'ADMIN_INVALID');
  await this.privacy.fresh(session,input.currentPassword);
  await this.require(session,'konten');
  const id=emailId(email);
  if(this.protected({email})||id===actor._id)fail(403,'FORBIDDEN');
  return this.audit(actor,'Einladung zurückgezogen',id,async()=>{
   await this.invites.revoke(email);
   // Access is already closed. Old sessions and reset links must not revive after a new invitation.
   if(await this.db.read('players',id))await mutate(this.db,'players',id,r=>{
    if(r.email!==email)fail(403,'FORBIDDEN');
    if(r.state==='LöschungBeantragt')return null;
    const {resetHash,resetExpiresAt,resetSentAt,...rest}=r;
    return {...rest,authVersion:r.authVersion+1,updatedAt:this.now()};
   });
   return {email,revoked:true};
  });
 }
 async events(session,input){
  await this.require(session,'betrieb');shape(input,['kind','cursor']);
  const kind=input.kind||'';
  if(input.kind!==undefined&&typeof input.kind!=='string'||input.cursor!==undefined&&typeof input.cursor!=='string'||kind&&!['daily','tournament'].includes(kind))fail(400,'ADMIN_INVALID');
  const page=await this.page('competitionEvents',kind?{kind}:{},input.cursor,p=>['daily','tournament'].includes(p.kind)&&(!kind||p.kind===kind));
  return {...page,rows:page.rows.map(e=>publicEvent(e,this.now()))};
 }
 async eventState(session,input){
  const actor=await this.require(session,'betrieb');shape(input,['id','registrationClosed','currentPassword']);
  if(!objectId(input.id)||typeof input.registrationClosed!=='boolean'||typeof input.currentPassword!=='string')fail(400,'ADMIN_INVALID');
  await this.privacy.fresh(session,input.currentPassword);
  await this.require(session,'betrieb');
  return this.audit(actor,input.registrationClosed?'Wettbewerbsanmeldung geschlossen':'Wettbewerbsanmeldung geöffnet',input.id,async()=>{
   const e=await mutate(this.db,'competitionEvents',input.id,r=>{
    if(r.endsAt<=this.now())fail(409,'COMPETITION_CLOSED');
    return r.registrationClosed===input.registrationClosed?null:{...r,registrationClosed:input.registrationClosed,revision:r.revision+1};
   });
   return publicEvent(e,this.now());
  });
 }
 async settings(session){
  await this.require(session,'betrieb');
  const settings=await adminSettings(this.db);
  return {registrationPaused:settings.registrationPaused===true,betaMode:this.config.beta?.mode||'open',rolesManagedBy:'Serverkonfiguration',revision:settings.revision};
 }
 async updateSettings(session,input){
  const actor=await this.require(session,'betrieb');shape(input,['registrationPaused','revision','currentPassword']);
  if(typeof input.registrationPaused!=='boolean'||!Number.isSafeInteger(input.revision)||typeof input.currentPassword!=='string')fail(400,'ADMIN_INVALID');
  await this.privacy.fresh(session,input.currentPassword);
  await this.require(session,'betrieb');
  return this.audit(actor,input.registrationPaused?'Registrierung pausiert':'Registrierung freigegeben',null,async()=>{
   await readOrCreate(this.db,'adminSettings','runtime',defaultSettings);
   await mutate(this.db,'adminSettings','runtime',r=>{
    if(r.revision!==input.revision)fail(409,'CONCURRENT_UPDATE');
    return {...r,registrationPaused:input.registrationPaused,revision:r.revision+1};
   });
   return this.settings(session);
  });
 }
 async auditPage(session,input){
  await this.require(session,'betrieb');shape(input,['state','cursor']);
  const state=input.state||'';
  if(input.state!==undefined&&typeof input.state!=='string'||input.cursor!==undefined&&typeof input.cursor!=='string'||state&&!['Begonnen','Erfolgreich','Prüfen'].includes(state))fail(400,'ADMIN_INVALID');
  const page=await this.page('adminAudit',state?{state}:{},input.cursor,p=>!state||p.state===state);
  return {...page,rows:page.rows.map(({_id,action,actorKey,targetKey,state,createdAt,finishedAt})=>({id:_id,action,actorKey,targetKey,state,createdAt,finishedAt}))};
 }
 async learning(session){await this.require(session,'lernen');return pilotReport(this.db,this.config);}
 async dashboard(session){
  const actor=await this.require(session,'betrieb');
  const samples=await Promise.all(STATES.map(async state=>({state,...await this.page('players',{state},'',p=>p.state===state)})));
  const settings=await this.settings(session);
  return {operator:actor.name,accounts:samples.map(p=>({state:p.state,count:p.rows.length,more:!!p.next})),settings,system:this.monitor?.snapshot()||null,serverNow:this.now()};
 }
}
