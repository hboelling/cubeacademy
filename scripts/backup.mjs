import {loadLocalEnv,readConfig} from '../backend/config.mjs';
import {ObjyClient} from '../backend/objy.mjs';
import {collectBackup,encryptBackup,writeBackup,readBackup,backupSummary,restoreBackup} from '../backend/backup.mjs';
loadLocalEnv();
try{
 const [action,file,...flags]=process.argv.slice(2);
 if(!['create','verify','restore'].includes(action)||!file||file.startsWith('-')||!file.endsWith('.cba')||flags.some(a=>!['--offline-confirmed','--confirm-empty-staging'].includes(a)))throw Error('INVALID_BACKUP_ARGUMENTS');
 if(action==='verify'){console.log(JSON.stringify({state:'verified',...backupSummary(await readBackup(file,process.env.BACKUP_KEY))},null,2));}
 else{
  if(!flags.includes('--offline-confirmed'))throw Error('OFFLINE_CONFIRMATION_REQUIRED');
  const port=Number(process.env.PORT||3000);if(!Number.isInteger(port)||port<1||port>65535)throw Error('INVALID_PORT');
  const service=await fetch('http://127.0.0.1:'+port+'/healthz',{signal:AbortSignal.timeout(2000)}).catch(()=>null);
  if(service){await service.body?.cancel();throw Error('APPLICATION_STILL_RUNNING');}
  const cfg=readConfig();if(!cfg.enabled)throw Error('DATABASE_REQUIRED');
  if(action==='restore'&&(cfg.production||!flags.includes('--confirm-empty-staging')))throw Error('RESTORE_REQUIRES_STAGING_CONFIRMATION');
  const db=new ObjyClient({...cfg,requireLeastPrivilege:action==='restore'||cfg.requireLeastPrivilege});
  if(action==='create'){
   const snapshot=await collectBackup(db,cfg.db);
   await writeBackup(file,encryptBackup(snapshot,process.env.BACKUP_KEY));
   const checked=await readBackup(file,process.env.BACKUP_KEY);
   console.log(JSON.stringify({state:'created-and-verified',...backupSummary(checked)},null,2));
  }else{
   console.log(JSON.stringify({state:'staging-restored',...await restoreBackup(db,await readBackup(file,process.env.BACKUP_KEY),cfg.db)},null,2));
  }
 }
}catch(error){console.error('Backup operation failed:',/^[A-Z0-9_]+$/.test(error.code||error.message||'')?(error.code||error.message):'CHECK_FAILED');process.exitCode=1;}
