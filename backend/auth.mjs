import {betaAllowed,validBetaInvite} from './beta-access.mjs';
import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {ApiError,fail} from './errors.mjs';
import {createGate} from './operational.mjs';
import {mutate} from './objy.mjs';
import {singleMailbox} from './mail.mjs';
const derive=promisify(scrypt),gate=createGate(4);
export const digest=value=>createHash('sha256').update(value).digest('hex');
const token=()=>randomBytes(32).toString('hex');
const isHex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export const emailId=email=>digest('cubeacademy:'+email);
export const normalizeEmail=value=>typeof value==='string'?value.trim().toLowerCase():'';
export const passwordOK=p=>typeof p==='string'&&p.length>=14&&p.length<=256&&Buffer.byteLength(p,'utf8')<=1024;
const passwordInput=p=>typeof p==='string'&&p.length<=256&&Buffer.byteLength(p,'utf8')<=1024;
export const nameOK=n=>typeof n==='string'&&n.trim().length>=2&&n.trim().length<=60&&!/[\p{Cc}]/u.test(n);
export async function hashPassword(password){const salt=randomBytes(16).toString('hex');const hash=await gate(()=>derive(password,salt,64));return salt+':'+hash.toString('hex');}
export async function verifyPassword(password,stored){
 if(!passwordInput(password))return false;
 // A missing user still performs equivalent work.
 const format=typeof stored==='string'&&/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored);
 const [salt,hash]=format?stored.split(':'):['0'.repeat(32),'0'.repeat(128)];
 const computed=await gate(()=>derive(password,salt,64));return format&&timingSafeEqual(computed,Buffer.from(hash,'hex'));
}
const parseMailToken=value=>{
 if(typeof value!=='string')fail(400,'INVALID_CONFIRMATION');
 const parts=value.split('.');if(parts.length!==2||!parts.every(isHex))fail(400,'INVALID_CONFIRMATION');return parts;
};
const publicPlayer=p=>({displayName:p.name,email:p.email,rankingVisible:p.rankingVisible===true});
export class AuthService{
 constructor(db,mailer,config,now=Date.now){this.db=db;this.mailer=mailer;this.config=config;this.now=now;}
 async send(to,kind,id,raw){
  try{await this.mailer.send({to,kind,token:id+'.'+raw});}catch{console.error('Cube Academy: Mailversand nicht erfolgreich ('+kind+').');}
 }
 async register(input){
  const email=normalizeEmail(input?.email),name=input?.displayName,password=input?.password;
  if(!singleMailbox(email)||!nameOK(name)||!passwordOK(password))fail(400,'INVALID_REGISTRATION');
  if(!validBetaInvite(this.config,email,input?.inviteCode,this.now()))fail(403,'BETA_INVITE_REQUIRED');
  const id=emailId(email);if(await this.db.read('players',id))return {accepted:true};
  const raw=token(),now=this.now(),passwordHash=await hashPassword(password);
  const object={_id:id,name:name.trim(),email,passwordHash,state:'Ausstehend',rankingVisible:false,confirmHash:digest(raw),confirmExpiresAt:now+86400000,confirmSentAt:now,authVersion:1,createdAt:now,updatedAt:now};
  try{await this.db.create('players',object);}catch(e){if(e.status===409||e.status===412)return {accepted:true};throw e;}
  await this.send(email,'confirm',id,raw);return {accepted:true};
 }
 async resend(input){
  const email=normalizeEmail(input?.email);if(!singleMailbox(email))fail(400,'INVALID_EMAIL');
  if(!betaAllowed(this.config,email))return {accepted:true};
  const id=emailId(email),row=await this.db.read('players',id),now=this.now();
  if(!row||row.data.state!=='Ausstehend'||now-(row.data.confirmSentAt||0)<60000)return {accepted:true};
  const raw=token();try{await this.db.replace('players',id,row.version,{...row.data,confirmHash:digest(raw),confirmExpiresAt:now+86400000,confirmSentAt:now,updatedAt:now});}catch(e){if(e.status===412)return {accepted:true};throw e;}
  await this.send(email,'confirm',id,raw);return {accepted:true};
 }
 async confirm(input){
  const [id,raw]=parseMailToken(input?.token),now=this.now();
  await mutate(this.db,'players',id,p=>{
   if(!betaAllowed(this.config,p.email)||p.state!=='Ausstehend'||p.confirmHash!==digest(raw)||p.confirmExpiresAt<=now)fail(400,'INVALID_CONFIRMATION');
   const {confirmHash,confirmExpiresAt,confirmSentAt,...rest}=p;return {...rest,state:'Aktiv',updatedAt:now};
  }).catch(e=>{if(e.status===404)fail(400,'INVALID_CONFIRMATION');throw e;});
  return {confirmed:true};
 }
 async login(input){
  const email=normalizeEmail(input?.email),password=input?.password;
  if(!singleMailbox(email)||!passwordInput(password))fail(401,'INVALID_LOGIN');
  const row=await this.db.read('players',emailId(email));const p=row?.data;
  if(!await verifyPassword(password,p?.passwordHash)||p.state!=='Aktiv'||!betaAllowed(this.config,p.email))fail(401,'INVALID_LOGIN');
  const raw=token(),now=this.now(),expiresAt=now+this.config.sessionDays*86400000,id=digest(raw);
  await this.db.create('sessions',{_id:id,name:'Anmeldesitzung',player:p._id,authVersion:p.authVersion,state:'Aktiv',createdAt:now,expiresAt});
  return {raw,player:p,expiresAt};
 }
 async session(raw){
  if(!isHex(raw))return null;
  const row=await this.db.read('sessions',digest(raw));if(!row||row.data.state!=='Aktiv'||row.data.expiresAt<=this.now()||!isHex(row.data.player))return null;
  const p=(await this.db.read('players',row.data.player))?.data;
  if(!p||!betaAllowed(this.config,p.email)||p.state!=='Aktiv'||p.authVersion!==row.data.authVersion)return null;
  return {player:p,session:row.data};
 }
 async logout(raw){
  if(!isHex(raw))return;
  const row=await this.db.read('sessions',digest(raw));if(!row)return;
  // Revocation is persisted and version guarded.
  await mutate(this.db,'sessions',row.data._id,s=>s.state==='Widerrufen'?null:{...s,state:'Widerrufen'});
 }
 async requestReset(input){
  const email=normalizeEmail(input?.email);if(!singleMailbox(email))fail(400,'INVALID_EMAIL');
  if(!betaAllowed(this.config,email))return {accepted:true};
  const id=emailId(email),row=await this.db.read('players',id),now=this.now();
  if(!row||!['Aktiv','Ausstehend'].includes(row.data.state)||now-(row.data.resetSentAt||0)<60000)return {accepted:true};
  const raw=token();try{await this.db.replace('players',id,row.version,{...row.data,resetHash:digest(raw),resetExpiresAt:now+1800000,resetSentAt:now,updatedAt:now});}catch(e){if(e.status===412)return {accepted:true};throw e;}
  await this.send(email,'reset',id,raw);return {accepted:true};
 }
 async reset(input){
  if(!passwordOK(input?.password))fail(400,'INVALID_PASSWORD');
  const [id,raw]=parseMailToken(input?.token),now=this.now();
  const row=await this.db.read('players',id);
  if(!row||!betaAllowed(this.config,row.data.email)||row.data.resetHash!==digest(raw)||row.data.resetExpiresAt<=now||!['Aktiv','Ausstehend'].includes(row.data.state))fail(400,'INVALID_CONFIRMATION');
  const hash=await hashPassword(input.password);
  await mutate(this.db,'players',id,p=>{
   if(!betaAllowed(this.config,p.email)||p.resetHash!==digest(raw)||p.resetExpiresAt<=this.now()||!['Aktiv','Ausstehend'].includes(p.state))fail(400,'INVALID_CONFIRMATION');
   const {resetHash,resetExpiresAt,resetSentAt,confirmHash,confirmExpiresAt,confirmSentAt,...rest}=p;
   return {...rest,passwordHash:hash,authVersion:p.authVersion+1,state:'Aktiv',updatedAt:this.now()};
  });
  return {reset:true};
 }
 publicPlayer(p){return publicPlayer(p);}
}
const COOKIE='cubeSession';
export function cookieRaw(req){const values=(req.headers.cookie||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(COOKIE+'=')).map(s=>s.slice(COOKIE.length+1));return values.length===1&&isHex(values[0])?values[0]:null;}
export function sessionCookie(raw,secure,maxAge){return COOKIE+'='+raw+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(secure?'; Secure':'');}
