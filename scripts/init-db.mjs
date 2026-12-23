import {loadLocalEnv,readConfig} from '../backend/config.mjs';
import {ObjyClient,readOrCreate} from '../backend/objy.mjs';
import {definitions,legacyPlayerTemplate,legacyCompetitionTemplate,legacySettingsTemplate} from '../backend/templates.mjs';
import {strictServiceUser,serviceUserObject} from '../backend/service-permissions.mjs';
import {isDeepStrictEqual} from 'node:util';
loadLocalEnv();
try{
 const config=readConfig();if(!config.enabled)throw Error('OBJYDB_CONFIGURATION_INCOMPLETE');
 const globalUser=process.env.OBJYDB_BOOTSTRAP_USER,globalPassword=process.env.OBJYDB_BOOTSTRAP_PASSWORD;
 if(!globalUser||!globalPassword)throw Error('BOOTSTRAP_ADMIN_REQUIRED');
 const admin=new ObjyClient({...config,authDb:'_global',username:globalUser,password:globalPassword});
 const listed=(await admin.call('databases')).data;
 if(!Array.isArray(listed?.databases))throw Error('UNEXPECTED_DATABASE_LIST');
 if(!listed.databases.includes(config.db)){
  await admin.call('databases','POST',{name:config.db,meta:{application:'Cube Academy'},...(config.production?{}:{adminUser:{collection:'users',username:config.username,password:config.password}})});
  console.log('Zentrale Datenbank angelegt:',config.db);
 }else console.log('Zentrale Datenbank vorhanden:',config.db);
 const dbPath=encodeURIComponent(config.db);
 const collectionList=(await admin.call(dbPath+'/collections')).data;
 if(!Array.isArray(collectionList?.collections))throw Error('UNEXPECTED_COLLECTION_LIST');
 for(const d of definitions){
  const path=dbPath+'/'+encodeURIComponent(d.name)+'/meta';
  if(!collectionList.collections.includes(d.name)){await admin.call(dbPath+'/collections','POST',{name:d.name,meta:{indexes:d.indexes,template:d.template}});console.log('Collection angelegt:',d.name);}
  else{
   const meta=(await admin.call(path)).data;
   if(!meta?.template){await admin.call(path,'PUT',{...meta,template:d.template,indexes:[...new Set([...(meta.indexes||[]),...d.indexes])]});}
   else if(!isDeepStrictEqual(meta.template,d.template)){
    if(d.name==='players'&&isDeepStrictEqual(meta.template,legacyPlayerTemplate)){await admin.call(path,'PUT',{...meta,template:d.template,indexes:[...new Set([...(meta.indexes||[]),...d.indexes])]});console.log('Spieler-Template additiv auf 1.1 aktualisiert.');}
    else if(d.name==='competitionEvents'&&isDeepStrictEqual(meta.template,legacyCompetitionTemplate)){await admin.call(path,'PUT',{...meta,template:d.template,indexes:[...new Set([...(meta.indexes||[]),...d.indexes])]});console.log('Wettbewerb-Template additiv auf 1.1 aktualisiert.');}
    else if(d.name==='adminSettings'&&isDeepStrictEqual(meta.template,legacySettingsTemplate)){await admin.call(path,'PUT',{...meta,template:d.template,indexes:[...new Set([...(meta.indexes||[]),...d.indexes])]});console.log('Einstellungs-Template additiv auf 1.1 aktualisiert.');}
    else throw Error('TEMPLATE_VERSION_CONFLICT:'+d.name);
   }
  }
  const readback=(await admin.call(path)).data;
  if(!isDeepStrictEqual(readback?.template,d.template))throw Error('TEMPLATE_READBACK_MISMATCH:'+d.name);
 }
 if(config.production){
  // Production strictly separates the bootstrap administrator from the app user.
  if(!collectionList.collections.includes('users'))await admin.call(dbPath+'/collections','POST',{name:'users',meta:{indexes:['username']}});
  const users=(await admin.call(dbPath+'/users/search','POST',{username:config.username,$refDepth:0,$limit:2})).data;
  if(!Array.isArray(users)||users.length>1||users.some(u=>u.username!==config.username))throw Error('SERVICE_USER_LOOKUP_INVALID');
  if(!users.length)await admin.call(dbPath+'/users/object','POST',serviceUserObject(config.username,config.password));
  else if(!strictServiceUser(users[0],config.username))throw Error('SERVICE_USER_GRANTS_INVALID_USE_NEW_RUNTIME_USER');
  await readOrCreate(admin,'academyConfig','academy-v1',()=>({_id:'academy-v1',name:'Cube Academy',schemaVersion:1,state:'Aktiv'}));
 }
 const service=new ObjyClient(config);
 let probe=config.production?await service.read('academyConfig','academy-v1'):await readOrCreate(service,'academyConfig','academy-v1',()=>({_id:'academy-v1',name:'Cube Academy',schemaVersion:1,state:'Aktiv'}));
 if(probe?.data?.schemaVersion!==1)throw Error('SCHEMA_VERSION_MISMATCH');
 if(!config.production){
 // Deterministic identifiers must be insert-only, not silent upserts.
 let collisionRejected=false;
 try{await service.create('academyConfig',probe.data);}catch(e){if([409,412].includes(e.status))collisionRejected=true;else throw e;}
 if(!collisionRejected)throw Error('DUPLICATE_ID_INSERT_NOT_REJECTED');
 probe=await service.read('academyConfig','academy-v1');
 // Verify conditional write with actual runtime identity. No blind write fallback.
 const changed=await service.replace('academyConfig','academy-v1',probe.version,probe.data);
 // Verify that a stale actual token is rejected when a same-value write advances the version.
 // If the DB retains its version on no-op writes, use an intentionally wrong opaque token.
 const stale=changed.version!==probe.version?probe.version:'invalid-cas-'+changed.version;
 let staleRejected=false;
 try{await service.replace('academyConfig','academy-v1',stale,probe.data);}catch(e){if(e.status===412)staleRejected=true;else throw e;}
 if(!staleRejected)throw Error('STALE_CAS_NOT_REJECTED');
 }
 const found=await service.search('academyConfig',{_id:'academy-v1',$limit:2});
 if(found.length!==1||found[0]._id!=='academy-v1')throw Error('SEARCH_PROBE_FAILED');
 console.log(config.production?'Bootstrap abgeschlossen: Templates und begrenzter Service-Login erfolgreich. Schreib-/Lösch-CAS separat auf Staging prüfen.':'Bootstrap abgeschlossen: Service-Login, native Templates und CAS erfolgreich.');
}catch(e){console.error('Bootstrap fehlgeschlagen:',e.code||e.message);process.exitCode=1;}
