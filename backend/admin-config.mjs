import {singleMailbox} from './mail.mjs';

export const rolesFor=(config,player)=>{
 if(player?.state!=='Aktiv'||!config.adminCenter?.enabled)return [];
 const email=player.email;
 if(config.adminCenter.operators.includes(email))return ['betrieb','konten','lernen'];
 return [...(config.accountAdmins?.includes(email)?['konten']:[]),...(config.pilotAdmins?.includes(email)?['lernen']:[])];
};
export function readAdminConfig(env,accountAdmins,pilotAdmins,production){
 const operators=[...new Set((env.ADMIN_OPERATOR_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean))];
 if(operators.length>10||operators.some(x=>!singleMailbox(x)))throw Error('INVALID_ADMIN_OPERATOR_EMAILS');
 if(env.ADMIN_CENTER_ENABLED&&!['true','false'].includes(env.ADMIN_CENTER_ENABLED))throw Error('INVALID_ADMIN_CENTER_ENABLED');
 const admins=[...new Set([...operators,...accountAdmins,...pilotAdmins])];
 const enabled=env.ADMIN_CENTER_ENABLED==='true'||(production&&admins.length>0&&env.ADMIN_CENTER_ENABLED!=='false');
 if(!enabled){
  if(production&&admins.length)throw Error('ADMIN_MFA_REQUIRED');
  return {enabled:false,operators:[]};
 }
 if(!admins.length||!operators.length)throw Error('ADMIN_OPERATOR_REQUIRED');
 const secrets=new Map();
 for(const entry of (env.ADMIN_TOTP_SECRETS||'').split(',').filter(Boolean)){
  const [email,secret,...extra]=entry.trim().split('=');
  if(extra.length||!admins.includes(email)||secrets.has(email)||!/^[A-Z2-7]{32}$/.test(secret||'')||new Set(secret).size<8||[...secrets.values()].includes(secret))throw Error('INVALID_ADMIN_TOTP_SECRETS');
  secrets.set(email,secret);
 }
 if(admins.some(email=>!secrets.has(email)))throw Error('ADMIN_TOTP_SECRET_REQUIRED');
 const auditKey=env.ADMIN_AUDIT_KEY||'';
 if(!/^[a-f0-9]{64}$/i.test(auditKey)||new Set(auditKey).size<8)throw Error('INVALID_ADMIN_AUDIT_KEY');
 return {enabled:true,operators,secrets,auditKey};
}
