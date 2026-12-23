import {randomBytes,randomUUID} from 'node:crypto';
import {loadLocalEnv,readConfig} from '../backend/config.mjs';
import {ObjyClient} from '../backend/objy.mjs';
import {stateFromMoves} from '../src/cube-rules.js';
const denied=async(fn,status)=>{try{await fn();}catch(e){if([status].flat().includes(e.status))return;throw e;}throw Error('EXPECTED_REJECTION_MISSING');};
export async function probeDatabase(db,name){
 if(!/(?:-|_)(?:staging|restore)$/.test(name))throw Error('STAGING_DATABASE_REQUIRED');
 const id=randomBytes(4).toString('hex').toUpperCase(),owner='probe-'+randomUUID(),now=Date.now();
 const data={_id:id,name:'Temporary staging probe',state:'Wartend',revision:0,createdAt:now,expiresAt:now+60000,startsAt:null,endedAt:null,endReason:null,winner:null,scramble:['R'],players:[{player:owner,name:'Synthetic probe',facelets:stateFromMoves(['R']),seq:0,lastActionId:null,finishedAt:null,forfeited:false}]};
 await db.create('duels',data);
 try{
  const a=await db.read('duels',id);if(!a?.version)throw Error('CAS_READ_FAILED');
  await denied(()=>db.create('duels',data),[409,412]);
  const b=await db.replace('duels',id,a.version,{...data,revision:1});
  if(!b.version||b.version===a.version)throw Error('CAS_VERSION_UNCHANGED');
  await denied(()=>db.replace('duels',id,a.version,data),412);
  await denied(()=>db.delete('duels',id,a.version),412);
  const hits=await db.search('duels',{players:{$elemMatch:{player:owner}},$sort:{_id:1},$limit:2});
  if(hits.length!==1||hits[0]._id!==id||hits[0].revision!==1)throw Error('NATIVE_NESTED_SEARCH_FAILED');
  await db.delete('duels',id,b.version);
  if(await db.read('duels',id))throw Error('CAS_DELETE_FAILED');
  return {state:'ok',insertOnly:true,casReplace:true,casDelete:true,nestedSearch:true};
 }finally{
  const row=await db.read('duels',id);
  if(row?.data?.players?.[0]?.player===owner)await db.delete('duels',id,row.version);
 }
}
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  loadLocalEnv();if(process.argv[2]!=='--confirm-staging')throw Error('STAGING_CONFIRMATION_REQUIRED');
  const cfg=readConfig();if(!cfg.enabled||!/(?:-|_)(?:staging|restore)$/.test(cfg.db))throw Error('STAGING_DATABASE_REQUIRED');
  const db=new ObjyClient(cfg);
  console.log(JSON.stringify(await probeDatabase(db,cfg.db),null,2));
 }catch(e){console.error('Database probe failed:',/^[A-Z0-9_]+$/.test(e.code||e.message||'')?(e.code||e.message):'CHECK_FAILED');process.exitCode=1;}
}
