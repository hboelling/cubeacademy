/** Closed-beta admissions granted in the Administration Center. They are stored in one
 * CAS-guarded adminSettings object next to the fixed BETA_ALLOWED_EMAILS configuration.
 * The admission check runs on every request, so the list is held in this process and
 * updated from the confirmed database result (single Node instance, like the rate limits). */
import {BETA_MAX_ADDRESSES,closedBeta} from './beta-access.mjs';
import {ApiError,fail} from './errors.mjs';
import {singleMailbox} from './mail.mjs';
import {mutate,readOrCreate} from './objy.mjs';

const COLLECTION='adminSettings',ID='betaInvites';
const empty=()=>({_id:ID,name:'Beta-Einladungen',invites:[],revision:0});
const valid=i=>!!i&&singleMailbox(i.email)&&i.email===i.email.toLowerCase()&&Number.isSafeInteger(i.invitedAt)&&Number.isSafeInteger(i.expiresAt);
const invitesOf=doc=>Array.isArray(doc?.invites)?doc.invites.filter(valid).map(({email,invitedAt,expiresAt})=>({email,invitedAt,expiresAt})):[];

export class BetaInvites{
 constructor(db,config){this.db=db;this.config=config;this.entries=[];this.revision=-1;}
 get fixed(){return this.config.beta?.allowedEmails||[];}
 apply(doc){
  // Two parallel changes may be confirmed out of order; never fall back to an older list.
  if(!Number.isSafeInteger(doc?.revision)||doc.revision<this.revision)return;
  this.revision=doc.revision;this.entries=invitesOf(doc);
  if(closedBeta(this.config))this.config.beta.invited=new Set(this.entries.map(i=>i.email));
 }
 async load(){if(closedBeta(this.config))this.apply((await this.db.read(COLLECTION,ID))?.data);}
 /** Fixed addresses first, then the newest invitations. */
 list(){
  const byEmail=new Map(this.entries.map(i=>[i.email,i]));
  return [...this.fixed.map(email=>({email,fixed:true,invitedAt:0,expiresAt:0})),
   ...[...byEmail.values()].filter(i=>!this.fixed.includes(i.email)).sort((a,b)=>b.invitedAt-a.invitedAt||(a.email<b.email?-1:1)).map(i=>({...i,fixed:false}))];
 }
 async grant(email,invitedAt,expiresAt){
  if(this.fixed.includes(email))return;
  await readOrCreate(this.db,COLLECTION,ID,empty);
  this.apply(await mutate(this.db,COLLECTION,ID,doc=>{
   const others=invitesOf(doc).filter(i=>i.email!==email&&!this.fixed.includes(i.email));
   if(this.fixed.length+others.length>=BETA_MAX_ADDRESSES)fail(409,'BETA_LIMIT');
   return {...doc,invites:[...others,{email,invitedAt,expiresAt}],revision:doc.revision+1};
  }));
 }
 async revoke(email){
  if(this.fixed.includes(email))fail(409,'BETA_FIXED');
  if(!await removeInvite(this.db,email,doc=>this.apply(doc)))fail(404,'BETA_INVITE_NOT_FOUND');
 }
}
/** Also used by the offline account purge, so a deleted person's address does not remain. */
export async function removeInvite(db,email,onChange=()=>{}){
 let removed=false;
 try{
  onChange(await mutate(db,COLLECTION,ID,doc=>{
   const all=invitesOf(doc),rest=all.filter(i=>i.email!==email);
   removed=rest.length<all.length;
   return removed?{...doc,invites:rest,revision:doc.revision+1}:null;
  }));
 }catch(error){if(!(error instanceof ApiError)||error.status!==404)throw error;}
 return removed;
}
export async function hasInvite(db,email){return invitesOf((await db.read(COLLECTION,ID))?.data).some(i=>i.email===email);}
