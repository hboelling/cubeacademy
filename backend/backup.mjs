/** Encrypted, offline application-level snapshots. No new database or native
 * objyDB backup assumptions. Never overwrite records; recovery targets staging. */
import {randomBytes,createCipheriv,createDecipheriv,randomUUID} from 'node:crypto';
import {open,link,unlink} from 'node:fs/promises';
const MAGIC=Buffer.from('CUBE42BAK1\n'),IV_BYTES=12,TAG_BYTES=16;
export const MAX_BACKUP_BYTES=64*1024*1024,MAX_BACKUP_ROWS=50000;
const LEGACY_COLLECTIONS=Object.freeze(['players','playerProgress','physicalSessions','duels','competitionEvents','competitionRecords']);
export const BACKUP_COLLECTIONS=Object.freeze([...LEGACY_COLLECTIONS,'adminAudit','adminSettings']);
const snapshotCollections=s=>s?.format==='cube-academy-logical-v1'?LEGACY_COLLECTIONS:s?.format==='cube-academy-logical-v2'?BACKUP_COLLECTIONS:null;
const validDb=v=>typeof v==='string'&&/^[a-z][a-z0-9_-]{2,39}$/.test(v)&&v!=='_global';
const keyBytes=key=>{if(typeof key!=='string'||!/^[a-fA-F0-9]{64}$/.test(key))throw Error('INVALID_BACKUP_KEY');return Buffer.from(key,'hex');};
function validate(snapshot){
 if(!snapshot||!snapshotCollections(snapshot)||!validDb(snapshot.sourceDatabase)||!Number.isSafeInteger(snapshot.createdAt)||snapshot.createdAt<=0||!snapshot.collections||Object.keys(snapshot.collections).length!==snapshotCollections(snapshot).length)throw Error('INVALID_BACKUP_FORMAT');
 let count=0;
 for(const c of snapshotCollections(snapshot)){
  const rows=snapshot.collections[c];if(!Array.isArray(rows))throw Error('INVALID_BACKUP_COLLECTION');
  let cursor=null;for(const row of rows){if(!row||Array.isArray(row)||typeof row._id!=='string'||!row._id||row._id.length>256||cursor!==null&&row._id<=cursor)throw Error('INVALID_BACKUP_ROW');cursor=row._id;if(++count>MAX_BACKUP_ROWS)throw Error('BACKUP_ROW_LIMIT');}
 }
 return count;
}
export async function collectBackup(db,sourceDatabase,clock=Date.now){
 if(!validDb(sourceDatabase))throw Error('INVALID_BACKUP_DATABASE');
 const marker=await db.read('academyConfig','academy-v1');if(marker?.data?.schemaVersion!==1)throw Error('DATABASE_NOT_INITIALIZED');
 const collections={};let count=0,bytes=0;
 for(const c of BACKUP_COLLECTIONS){
  const rows=[];let cursor=null;
  for(;;){
   const page=await db.search(c,{...(cursor===null?{}:{_id:{$gt:cursor}}),$sort:{_id:1},$limit:20});
   if(!Array.isArray(page)||page.length>20)throw Error('INVALID_BACKUP_PAGE');
   for(let row of page){
    if(!row||typeof row._id!=='string'||!row._id||cursor!==null&&row._id<=cursor)throw Error('INVALID_BACKUP_PAGE');cursor=row._id;
    // Do not save redeemable confirmation/reset tokens or sessions.
    if(c==='players'){const {confirmHash,resetHash,resetExpiresAt,resetSentAt,...keep}=row;row=keep;}
    if(++count>MAX_BACKUP_ROWS)throw Error('BACKUP_ROW_LIMIT');
    bytes+=Buffer.byteLength(JSON.stringify(row))+1;if(bytes>MAX_BACKUP_BYTES-4096)throw Error('BACKUP_SIZE_LIMIT');rows.push(row);
   }
   if(page.length<20)break;
  }
  collections[c]=rows;
 }
 const snapshot={format:'cube-academy-logical-v2',sourceDatabase,createdAt:clock(),collections};validate(snapshot);return snapshot;
}
export function encryptBackup(snapshot,key){
 validate(snapshot);
 const plain=Buffer.from(JSON.stringify(snapshot));if(plain.length>MAX_BACKUP_BYTES)throw Error('BACKUP_SIZE_LIMIT');
 const iv=randomBytes(IV_BYTES),cipher=createCipheriv('aes-256-gcm',keyBytes(key),iv);
 cipher.setAAD(MAGIC);return Buffer.concat([MAGIC,iv,cipher.update(plain),cipher.final(),cipher.getAuthTag()]);
}
export function decryptBackup(bytes,key){
 const secret=keyBytes(key),minimum=MAGIC.length+IV_BYTES+TAG_BYTES;
 if(!Buffer.isBuffer(bytes)||bytes.length<=minimum||bytes.length>MAX_BACKUP_BYTES+minimum||!bytes.subarray(0,MAGIC.length).equals(MAGIC))throw Error('INVALID_BACKUP_FORMAT');
 let snapshot;
 try{const cipher=createDecipheriv('aes-256-gcm',secret,bytes.subarray(MAGIC.length,MAGIC.length+IV_BYTES));cipher.setAAD(MAGIC);cipher.setAuthTag(bytes.subarray(-TAG_BYTES));snapshot=JSON.parse(Buffer.concat([cipher.update(bytes.subarray(MAGIC.length+IV_BYTES,-TAG_BYTES)),cipher.final()]).toString('utf8'));}catch{throw Error('BACKUP_AUTHENTICATION_FAILED');}
 validate(snapshot);return snapshot;
}
export async function writeBackup(path,bytes){
 const temporary=path+'.'+randomUUID()+'.partial';let file;
 try{file=await open(temporary,'wx',0o600);await file.writeFile(bytes);await file.sync();await file.close();file=null;
  // Atomic publication without replacing a preexisting snapshot.
  await link(temporary,path);
 }finally{await file?.close().catch(()=>{});await unlink(temporary).catch(()=>{});}
}
export async function readBackup(path,key){
 const file=await open(path,'r');
 try{const stat=await file.stat();if(!stat.isFile()||stat.size>MAX_BACKUP_BYTES+MAGIC.length+IV_BYTES+TAG_BYTES)throw Error('BACKUP_SIZE_LIMIT');return decryptBackup(await file.readFile(),key);}finally{await file.close();}
}
export function backupSummary(snapshot){return {format:snapshot.format,createdAt:snapshot.createdAt,collections:Object.fromEntries(snapshotCollections(snapshot).map(c=>[c,snapshot.collections[c].length])),rows:validate(snapshot)};}
export async function restoreBackup(db,snapshot,targetDatabase){
 validate(snapshot);
 if(!validDb(targetDatabase)||!/(?:-|_)restore$/.test(targetDatabase)||targetDatabase===snapshot.sourceDatabase)throw Error('RESTORE_REQUIRES_SEPARATE_STAGING_DATABASE');
 if((await db.read('academyConfig','academy-v1'))?.data?.schemaVersion!==1)throw Error('DATABASE_NOT_INITIALIZED');
 // All target collections must be empty before a single write is attempted.
 for(const c of [...BACKUP_COLLECTIONS,'sessions','adminSecurity']){const rows=await db.search(c,{$sort:{_id:1},$limit:1});if(!Array.isArray(rows)||rows.length)throw Error('RESTORE_TARGET_NOT_EMPTY');}
 for(const c of snapshotCollections(snapshot))for(const row of snapshot.collections[c])await db.create(c,row);
 // Compare every restored row using native primary reads and reject missing/changed data.
 for(const c of snapshotCollections(snapshot))for(const row of snapshot.collections[c]){
  const stored=(await db.read(c,row._id))?.data;
  if(!stored||!sameObject(stored,row))throw Error('RESTORE_READBACK_MISMATCH');
 }
 return backupSummary(snapshot);
}
function sameObject(a,b){
 if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const ak=Object.keys(a),bk=Object.keys(b);return ak.length===bk.length&&ak.every(k=>Object.hasOwn(b,k)&&sameObject(a[k],b[k]));
}
