import {strictServiceUser} from './service-permissions.mjs';
import {ApiError} from './errors.mjs';
export class ObjyError extends Error {
 constructor(status,code='OBJYDB_REQUEST_FAILED'){super(code);this.status=status;this.code=code;}
}
const enc=encodeURIComponent;
const MAX_RESPONSE_BYTES=8*1024*1024;
async function readJson(response){
 const length=response.headers.get('content-length');
 if(length!==null&&Number(length)>MAX_RESPONSE_BYTES){
  await response.body?.cancel().catch(()=>{});
  throw new ObjyError(502,'OBJYDB_RESPONSE_TOO_LARGE');
 }
 const reader=response.body?.getReader();
 if(!reader)throw new ObjyError(502,'OBJYDB_INVALID_RESPONSE');
 const chunks=[];let size=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;
   if(size>MAX_RESPONSE_BYTES)throw new ObjyError(502,'OBJYDB_RESPONSE_TOO_LARGE');
   chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks,size).toString('utf8'));
 }catch(error){
  await reader.cancel().catch(()=>{});
  if(error instanceof ObjyError)throw error;
  throw new ObjyError(502,'OBJYDB_INVALID_RESPONSE');
 }finally{reader.releaseLock();}
}
export class ObjyClient{
 constructor({url,db='cubeacademy',username,password,authDb=db,transport=fetch,monitor,requireLeastPrivilege=false}){
  const u=new URL(url);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)throw Error('INVALID_OBJYDB_URL');
  if(!/^[a-z][a-z0-9_-]{2,39}$/.test(db))throw Error('INVALID_OBJYDB_DATABASE');
  this.url=u.href.replace(/\/$/,'');this.db=db;this.authDb=authDb;this.username=username;this.password=password;this.transport=transport;this.accessToken=null;this.loginPromise=null;this.monitor=monitor;this.requireLeastPrivilege=requireLeastPrivilege&&authDb===db;
 }
 async request(path,method='GET',body,headers={},token=null){
  try{
  let r;try{r=await this.transport(this.url+'/api/'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});}catch{throw new ObjyError(503,'OBJYDB_UNREACHABLE');}
  if(!r.ok){await r.body?.cancel().catch(()=>{});throw new ObjyError(r.status);}
  const data=r.status===204?null:await readJson(r);
  this.monitor?.dependencyResult('objydb',true);return {data,version:r.headers.get('X-ObjyDB-Version')};
  }catch(error){this.monitor?.dependencyResult('objydb',false,[404,409,412].includes(error.status));throw error;}
 }
 async login(){if(this.accessToken)return this.accessToken;if(!this.loginPromise){this.loginPromise=(async()=>{const {data}=await this.request(enc(this.authDb)+'/users/auth','POST',{username:this.username,password:this.password});if(typeof data?.accessToken!=='string'||!data.accessToken)throw new ObjyError(502,'OBJYDB_INVALID_TOKEN');if(this.requireLeastPrivilege&&!strictServiceUser(data.user,this.username))throw new ObjyError(503,'OBJYDB_SERVICE_GRANTS_INVALID');this.accessToken=data.accessToken;return this.accessToken;})().finally(()=>{this.loginPromise=null;});}return this.loginPromise;}
 async call(path,method='GET',body,headers={}){
  const token=await this.login();try{return await this.request(path,method,body,headers,token);}catch(e){if(e.status!==401)throw e;if(this.accessToken===token)this.accessToken=null;
   // Only retry a response that explicitly rejected authentication, never ambiguous transport failures.
   return this.request(path,method,body,headers,await this.login());}
 }
 path(collection,id){return [this.db,collection,'object',...(id===undefined?[]:[id])].map(enc).join('/');}
 async read(collection,id){
  try{const r=await this.call(this.path(collection,id),'GET',undefined,{'X-ObjyDB-CAS':'1'});if(!r.version||r.data?._id!==id)throw new ObjyError(503,'OBJYDB_CAS_REQUIRED');return r;}
  catch(e){if(e.status===404)return null;throw e;}
 }
 async search(collection,query){
  const r=await this.call([this.db,collection,'search'].map(enc).join('/'),'POST',{...query,$refDepth:0});
  if(!Array.isArray(r.data)||r.data.length>250||r.data.some(x=>!x||typeof x._id!=='string'))throw new ObjyError(502,'OBJYDB_INVALID_SEARCH_RESPONSE');
  return r.data;
 }
 async create(collection,object){return (await this.call(this.path(collection),'POST',object)).data;}
 async replace(collection,id,version,object){
  if(typeof version!=='string'||!version)throw new ObjyError(503,'OBJYDB_CAS_REQUIRED');
  const r=await this.call(this.path(collection,id),'PUT',object,{'X-ObjyDB-If-Version':version});if(!r.version||r.data?._id!==id)throw new ObjyError(503,'OBJYDB_CAS_REQUIRED');return r;
 }
 async delete(collection,id,version){if(!version)throw new ObjyError(503,'OBJYDB_CAS_REQUIRED');return this.call(this.path(collection,id),'DELETE',undefined,{'X-ObjyDB-If-Version':version});}
}
export const collections={
 academyConfig:'academyConfig',players:'players',sessions:'sessions',playerProgress:'playerProgress',duels:'duels',competitionEvents:'competitionEvents',competitionRecords:'competitionRecords',physicalSessions:'physicalSessions'
};
export async function readOrCreate(db,c,id,make){
 let row=await db.read(c,id);if(row)return row;
 try{await db.create(c,make());}catch(e){if(e.status!==409&&e.status!==412)throw e;}
 row=await db.read(c,id);if(!row)throw new ApiError(503,'DATABASE_NOT_READY');return row;
}
// All changes to shared objects require an opaque version. No unguarded overwrite.
export async function mutate(db,c,id,fn,retries=4){
 for(let attempt=0;attempt<retries;attempt++){
  const row=await db.read(c,id);if(!row)throw new ApiError(404,'NOT_FOUND');
  const next=await fn(structuredClone(row.data));if(next===null)return row.data;
  try{return (await db.replace(c,id,row.version,next)).data;}catch(e){if(e.status!==412)throw e;}
 }
 throw new ApiError(409,'CONCURRENT_UPDATE');
}
