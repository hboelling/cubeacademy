// Process-local limits: use the same local reverse proxy and a single Node process.
import {isIP} from 'node:net';
import {fail} from './errors.mjs';
export const peerAddress=(req,trustLocalProxy=false)=>{
 const peer=req.socket.remoteAddress||'unknown',forwarded=req.headers['x-real-ip'];
 return trustLocalProxy&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(peer)&&typeof forwarded==='string'&&isIP(forwarded)?forwarded:peer;
};
export function createRateLimiter({capacity=10000,clock=Date.now}={}){
 const keys=new Map();let sweepAt=0;
 return (key,max,windowMs=60000)=>{
  const now=clock();
  if(now>=sweepAt){
   sweepAt=Infinity;
   for(const [k,v] of keys){if(v.until<=now)keys.delete(k);else sweepAt=Math.min(sweepAt,v.until);}
  }
  let bucket=keys.get(key);
  if(!bucket){if(keys.size>=capacity)fail(429,'RATE_LIMIT');bucket={count:0,until:now+windowMs};keys.set(key,bucket);sweepAt=Math.min(sweepAt,bucket.until);}
  if(bucket.until<=now){bucket.count=0;bucket.until=now+windowMs;sweepAt=Math.min(sweepAt,bucket.until);}
  if(bucket.count>=max)fail(429,'RATE_LIMIT');bucket.count++;
 };
}
// Bound memory-intensive password derivations across accounts and concurrent requests.
// No unbounded queue; retry later when busy.
export function createGate(max){
 let used=0;return async fn=>{if(used>=max)fail(503,'AUTH_BUSY');used++;try{return await fn();}finally{used--;}};
}
export function readinessCheck(db,{clock=Date.now,ttl=5000,timeoutMs=2500}={}){
 let cached=null,until=0,pending=null;
 return async()=>{
  if(!db)return {state:'ready',mode:'guest'};
  if(cached&&clock()<until)return cached;
  if(!pending)pending=Promise.resolve().then(async()=>{
   try{const row=await db.read('academyConfig','academy-v1');cached=row?.data?.schemaVersion===1?{state:'ready',mode:'account'}:{state:'unavailable',mode:'account'};}
   catch{cached={state:'unavailable',mode:'account'};}
   until=clock()+ttl;return cached;
  }).finally(()=>{pending=null;});
  let timer;
  try{return await Promise.race([pending,new Promise(resolve=>{timer=setTimeout(()=>resolve({state:'unavailable',mode:'account'}),timeoutMs);})]);}
  finally{clearTimeout(timer);}
 };
}
