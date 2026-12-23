import {readAdminConfig} from './admin-config.mjs';
import {readBetaConfig} from './beta-access.mjs';
import {existsSync} from 'node:fs';
import {loadEnvFile} from 'node:process';
export function loadLocalEnv(){if(existsSync('.env'))loadEnvFile('.env');}
export function readOpsConfig(env=process.env,production=false){
 const integer=(name,fallback,min,max)=>{const raw=env[name];const n=raw===undefined||raw===''?fallback:Number(raw);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('INVALID_'+name);return n;};
 const metricsToken=env.OPS_METRICS_TOKEN||'';
 if(metricsToken&&!/^[A-Fa-f0-9]{64}$/.test(metricsToken))throw Error('INVALID_OPS_METRICS_TOKEN');
 const maxInflight=integer('OPS_MAX_INFLIGHT',128,8,512),maxConnections=integer('OPS_MAX_CONNECTIONS',512,32,2048);
 if(maxConnections<maxInflight+100)throw Error('OPS_CONNECTION_BUDGET_TOO_SMALL');
 if(env.OPS_LOG_REQUESTS&&!['true','false'].includes(env.OPS_LOG_REQUESTS))throw Error('INVALID_OPS_LOG_REQUESTS');
 return {metricsToken,maxInflight,maxConnections,drainMs:integer('OPS_DRAIN_SECONDS',45,5,120)*1000,logging:env.OPS_LOG_REQUESTS===undefined?production:env.OPS_LOG_REQUESTS==='true'};
}
export function assertRuntimeConfig(config,env=process.env){
 if(!config.production)return;
 if(env.OBJYDB_BOOTSTRAP_USER||env.OBJYDB_BOOTSTRAP_PASSWORD)throw Error('BOOTSTRAP_CREDENTIALS_IN_RUNTIME');
 if(env.BACKUP_KEY)throw Error('BACKUP_KEY_IN_RUNTIME');
 if(env.NODE_TLS_REJECT_UNAUTHORIZED==='0')throw Error('INSECURE_NODE_TLS');
}
export function readConfig(env=process.env){
 const mode=env.APP_MODE||'development';
 if(!['development','production'].includes(mode))throw Error('INVALID_APP_MODE');
 const production=mode==='production',ops=readOpsConfig(env,production),beta=readBetaConfig(env);
 const enabled=Boolean(env.OBJYDB_URL||env.OBJYDB_SERVICE_USER||env.OBJYDB_SERVICE_PASSWORD);
 const db=env.OBJYDB_DATABASE||'cubeacademy';
 if(!/^[a-z][a-z0-9_-]{2,39}$/.test(db)||db==='_global')throw Error('INVALID_OBJYDB_DATABASE');
 if(!enabled){if(beta.mode==='closed')throw Error('BETA_DATABASE_REQUIRED');if(production)throw Error('PRODUCTION_DATABASE_REQUIRED');return {enabled:false,db,production:false,ops};}
 if(!env.OBJYDB_URL||!env.OBJYDB_SERVICE_USER||!env.OBJYDB_SERVICE_PASSWORD||!env.APP_PUBLIC_URL)throw Error('OBJYDB_CONFIGURATION_INCOMPLETE');
 const u=new URL(env.APP_PUBLIC_URL);
 if(u.origin!==env.APP_PUBLIC_URL||!['https:','http:'].includes(u.protocol)||(u.protocol==='http:'&&!['127.0.0.1','localhost','[::1]'].includes(u.hostname)))throw Error('INVALID_APP_PUBLIC_URL');
 if(production&&u.protocol!=='https:')throw Error('PRODUCTION_HTTPS_REQUIRED');
 const dbURL=new URL(env.OBJYDB_URL);
 if(!['http:','https:'].includes(dbURL.protocol)||dbURL.username||dbURL.password||dbURL.search||dbURL.hash)throw Error('INVALID_OBJYDB_URL');
 if(production&&dbURL.protocol==='http:'&&!['127.0.0.1','localhost','[::1]'].includes(dbURL.hostname)&&env.OBJYDB_ALLOW_INSECURE_REMOTE!=='true')throw Error('PRODUCTION_OBJYDB_TLS_REQUIRED');
 const emailList=(value,max)=>{const a=[...new Set((value||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean))];if(a.length>max||a.some(e=>e.length>254||!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(e)))throw Error('INVALID_PILOT_EMAIL_LIST');return a;};
 const accountAdmins=emailList(env.ACCOUNT_ADMIN_EMAILS,10);
 const pilotAdmins=emailList(env.PILOT_ADMIN_EMAILS,10),pilotCohort=emailList(env.PILOT_COHORT_EMAILS,100);
 const adminCenter=readAdminConfig(env,accountAdmins,pilotAdmins,production);
 return {ops,beta,adminCenter,requireLeastPrivilege:production,accountAdmins,pilotAdmins,pilotCohort,enabled:true,production,db,url:env.OBJYDB_URL,username:env.OBJYDB_SERVICE_USER,password:env.OBJYDB_SERVICE_PASSWORD,origin:u.origin,secure:u.protocol==='https:',sessionDays:7,trustLocalProxy:env.TRUST_LOCAL_PROXY==='true'};
}
