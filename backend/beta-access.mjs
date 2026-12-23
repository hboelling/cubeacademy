import {createHmac,timingSafeEqual} from 'node:crypto';
import {singleMailbox} from './mail.mjs';

export const BETA_MAX_DAYS=30,BETA_MAX_ADDRESSES=100;
const DAY=86400000;
export function readBetaConfig(env){
 const mode=env.BETA_MODE||'open';
 if(!['open','closed'].includes(mode))throw Error('INVALID_BETA_MODE');
 if(mode==='open')return {mode};
 const inviteKey=env.BETA_INVITE_KEY||'';
 if(!/^[a-f0-9]{64}$/i.test(inviteKey)||/^([a-f0-9])\1{63}$/i.test(inviteKey))throw Error('INVALID_BETA_INVITE_KEY');
 const allowedEmails=[...new Set((env.BETA_ALLOWED_EMAILS||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean))];
 if(!allowedEmails.length||allowedEmails.length>BETA_MAX_ADDRESSES||allowedEmails.some(email=>!singleMailbox(email)))throw Error('INVALID_BETA_ALLOWED_EMAILS');
 return {mode,inviteKey,allowedEmails};
}
export const closedBeta=config=>config?.beta?.mode==='closed';
export const betaAllowed=(config,email)=>!closedBeta(config)||(config.beta.allowedEmails||[]).includes(email)||config.beta.invited?.has(email)===true;
function mac(config,email,expiry){
 return createHmac('sha256',Buffer.from(config.beta.inviteKey,'hex')).update(JSON.stringify(['cube-academy-beta-v1',config.db,email,expiry])).digest();
}
export function issueBetaInvite(config,email,days=7,now=Date.now()){
 if(!closedBeta(config)||!singleMailbox(email)||!betaAllowed(config,email)||!Number.isInteger(days)||days<1||days>BETA_MAX_DAYS)throw Error('BETA_INVITE_NOT_ISSUABLE');
 const expiry=Math.floor((now+days*DAY)/1000);
 return 'v1.'+expiry+'.'+mac(config,email,expiry).toString('base64url');
}
export function validBetaInvite(config,email,code,now=Date.now()){
 if(!closedBeta(config))return true;
 if(!betaAllowed(config,email)||typeof code!=='string'||!/^v1\.\d{10,11}\.[A-Za-z0-9_-]{43}$/.test(code))return false;
 const [,rawExpiry,signature]=code.split('.'),expiry=Number(rawExpiry);
 if(!Number.isSafeInteger(expiry)||expiry*1000<=now||expiry*1000>now+BETA_MAX_DAYS*DAY)return false;
 const expected=mac(config,email,expiry),actual=Buffer.from(signature,'base64url');
 return actual.length===expected.length&&actual.toString('base64url')===signature&&timingSafeEqual(expected,actual);
}
