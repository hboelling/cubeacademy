import {loadLocalEnv,readConfig} from '../backend/config.mjs';
import {ObjyClient} from '../backend/objy.mjs';
import {pendingAccounts,purgeAccount,cleanupExpired} from '../backend/privacy-maintenance.mjs';
loadLocalEnv();
try{
 const config=readConfig();if(!config.enabled)throw Error('DATABASE_REQUIRED');
 const args=process.argv.slice(2),apply=args.includes('--apply');
 if(args.some(a=>!['--apply','--offline-confirmed','--cleanup-expired'].includes(a)))throw Error('INVALID_ARGUMENT');
 if(apply){
  if(!args.includes('--offline-confirmed'))throw Error('OFFLINE_CONFIRMATION_REQUIRED');
  // A local responding service is a hard stop, not proof that other instances are down.
  const port=Number(process.env.PORT||3000);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('INVALID_PORT');
  const response=await fetch('http://127.0.0.1:'+port+'/healthz',{signal:AbortSignal.timeout(2000)}).catch(()=>null);
  if(response){await response.body?.cancel();throw Error('APPLICATION_STILL_RUNNING');}
 }
 const db=new ObjyClient(config),ids=await pendingAccounts(db);
 const result={mode:apply?'apply':'dry-run',pendingBatch:ids.length,completed:0,failed:0};
 if(apply)for(const id of ids){
  // One inconsistent account must not postpone the deletion of all others.
  try{await purgeAccount(db,id);result.completed++;}
  catch(error){result.failed++;console.error('Account purge failed:',/^[A-Z0-9_]+$/.test(error.code||'')?error.code:'CHECK_FAILED');}
 }
 if(args.includes('--cleanup-expired'))result.cleanup=await cleanupExpired(db,{apply,unconfirmedDays:Number(process.env.PRIVACY_UNCONFIRMED_DAYS||7),sessionRetentionDays:Number(process.env.PRIVACY_EXPIRED_SESSION_DAYS||7)});
 console.log(JSON.stringify(result,null,2));
 if(result.failed)process.exitCode=1;
}catch(error){console.error('Privacy maintenance failed:',/^[A-Z0-9_]+$/.test(error.code||error.message||'')?(error.code||error.message):'CHECK_FAILED');process.exitCode=1;}
