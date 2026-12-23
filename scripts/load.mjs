/** Intentionally local and anonymous. Never load-test an arbitrary remote host. */
import {performance} from 'node:perf_hooks';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export async function loadCheck(base,{requests=300,concurrency=12,maxP95Ms=1500,transport=fetch}={}){
 const u=new URL(base);if(!['http:','https:'].includes(u.protocol)||!['127.0.0.1','[::1]','localhost'].includes(u.hostname)||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('LOCAL_LOAD_ONLY');
 if(!Number.isInteger(requests)||requests<1||requests>10000||!Number.isInteger(concurrency)||concurrency<1||concurrency>64||!Number.isFinite(maxP95Ms)||maxP95Ms<1)throw Error('INVALID_LOAD_PARAMETERS');
 const paths=['/','/healthz','/readyz','/api/v1/account'],latencies=[],status={};let cursor=0,failed=0;
 const start=performance.now();
 async function run(){for(;;){const i=cursor++;if(i>=requests)return;const now=performance.now();try{
  const response=await transport(new URL(paths[i%paths.length],u),{redirect:'error',signal:AbortSignal.timeout(15000),cache:'no-store'});
  await response.arrayBuffer();status[response.status]=(status[response.status]||0)+1;if(!response.ok)failed++;
 }catch{status.network=(status.network||0)+1;failed++;}finally{latencies.push(performance.now()-now);}}}
 await Promise.all(Array.from({length:Math.min(concurrency,requests)},run));latencies.sort((a,b)=>a-b);
 const durationMs=Math.round(performance.now()-start),percentile=p=>Math.round(latencies[Math.max(0,Math.ceil(latencies.length*p)-1)]);
 const p95Ms=percentile(.95);return {state:failed===0&&p95Ms<=maxP95Ms?'ok':'failed',requests,concurrency,failed,status,p50Ms:percentile(.5),p95Ms,p99Ms:percentile(.99),durationMs,maxP95Ms};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{const [base='http://127.0.0.1:3000',requests='300',concurrency='12',maxP95Ms='1500']=process.argv.slice(2);const result=await loadCheck(base,{requests:Number(requests),concurrency:Number(concurrency),maxP95Ms:Number(maxP95Ms)});console.log(JSON.stringify(result,null,2));if(result.state!=='ok')process.exitCode=1;}
 catch(error){console.error('Load check failed:',/^[A-Z0-9_]+$/.test(error.message||'')?error.message:'CHECK_FAILED');process.exitCode=1;}
}
