import {randomUUID,timingSafeEqual} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const LOOPBACK=new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);
const GROUPS=['probes','ops','auth','privacy','game','duel','competition','physical','api','static'];
const BOUNDS=[10,50,100,250,500,1000,2500,5000,15000,30000];
const safeCode=value=>typeof value==='string'&&/^[A-Z0-9_]{1,60}$/.test(value)?value:'UNEXPECTED_ERROR';
export function requestGroup(path){
 if(['/healthz','/readyz'].includes(path))return 'probes';
 if(path==='/metrics')return 'ops';
 for(const key of ['auth','privacy','game','duel','competition','physical'])if(path.startsWith('/api/v1/'+key+'/')||path==='/api/v1/'+key)return key;
 return path.startsWith('/api/')?'api':'static';
}
export const isLoopback=address=>LOOPBACK.has(address);
export function metricsAuthorized(req,token){
 if(!token||!isLoopback(req.socket.remoteAddress)||req.headers['x-real-ip']||req.headers['x-forwarded-for']||req.headers.forwarded)return false;
 const supplied=req.headers.authorization;
 if(typeof supplied!=='string'||!supplied.startsWith('Bearer '))return false;
 const expected=Buffer.from(token),actual=Buffer.from(supplied.slice(7));
 return actual.length===expected.length&&timingSafeEqual(expected,actual);
}
/** Only fixed labels and numeric aggregates. No URL, IP, cookie, email, body, or user ID. */
export function createOpsMonitor({logging=false,logger=console.log,clock=()=>performance.now()}={}){
 const groups=Object.fromEntries(GROUPS.map(group=>[group,{inflight:0,total:[0,0,0,0,0],aborted:0,count:0,sum:0,buckets:Array(BOUNDS.length).fill(0)}]));
 const dependency={objydb:{ok:0,rejected:0,error:0},smtp:{ok:0,error:0}};
 let rejected=0,draining=false,work=0;
 function event(kind,detail={}){if(logging)logger(JSON.stringify({time:new Date().toISOString(),kind,...detail}));}
 function begin(req,res,path){
  const group=requestGroup(path),g=groups[group],id=randomUUID(),started=clock();g.inflight++;res.setHeader('X-Request-ID',id);
  let done=false;
  const finish=()=>{if(done)return;done=true;g.inflight--;const elapsed=Math.max(0,clock()-started);g.count++;g.sum+=elapsed;BOUNDS.forEach((v,i)=>{if(elapsed<=v)g.buckets[i]++;});
   if(!res.writableFinished)g.aborted++;else g.total[Math.min(4,Math.max(0,Math.floor(res.statusCode/100)-1))]++;
   // Exclude routine health and metrics from logs. All path/query data is omitted.
   if(!['probes','ops'].includes(group))event('http',{requestId:id,group,method:['GET','POST','HEAD'].includes(req.method)?req.method:'OTHER',status:res.writableFinished?res.statusCode:0,durationMs:Math.round(elapsed)});
  };
  res.once('finish',finish);res.once('close',finish);
 }
 function dependencyResult(name,ok,expected=false){if(Object.hasOwn(dependency,name)){const outcome=ok?'ok':expected&&Object.hasOwn(dependency[name],'rejected')?'rejected':'error';dependency[name][outcome]++;}}
 function render(){
  const lines=['# TYPE cube_http_requests_total counter'];
  for(const [group,g] of Object.entries(groups))for(let i=0;i<5;i++)lines.push(`cube_http_requests_total{group="${group}",class="${i+1}xx"} ${g.total[i]}`);
  lines.push('# TYPE cube_http_aborted_total counter');
  for(const [group,g] of Object.entries(groups))lines.push(`cube_http_aborted_total{group="${group}"} ${g.aborted}`);
  lines.push('# TYPE cube_http_duration_seconds histogram');
  for(const [group,g] of Object.entries(groups)){BOUNDS.forEach((b,i)=>lines.push(`cube_http_duration_seconds_bucket{group="${group}",le="${b/1000}"} ${g.buckets[i]}`));lines.push(`cube_http_duration_seconds_bucket{group="${group}",le="+Inf"} ${g.count}`,`cube_http_duration_seconds_count{group="${group}"} ${g.count}`,`cube_http_duration_seconds_sum{group="${group}"} ${g.sum/1000}`);}
  lines.push('# TYPE cube_http_inflight gauge');
  for(const [group,g] of Object.entries(groups))lines.push(`cube_http_inflight{group="${group}"} ${g.inflight}`);
  lines.push('# TYPE cube_dependency_calls_total counter');
  for(const [name,d] of Object.entries(dependency))for(const outcome of Object.keys(d))lines.push(`cube_dependency_calls_total{dependency="${name}",outcome="${outcome}"} ${d[outcome]}`);
  lines.push('# TYPE cube_overload_rejected_total counter',`cube_overload_rejected_total ${rejected}`,'# TYPE cube_active_work gauge',`cube_active_work ${work}`,'# TYPE cube_draining gauge',`cube_draining ${Number(draining)}`,'# TYPE cube_process_rss_bytes gauge',`cube_process_rss_bytes ${process.memoryUsage().rss}`,'# TYPE cube_process_uptime_seconds gauge',`cube_process_uptime_seconds ${Math.floor(process.uptime())}`);
  return lines.join('\n')+'\n';
 }
 return {begin,dependencyResult,render,event,snapshot:()=>({dependency:structuredClone(dependency),requests:Object.values(groups).reduce((n,g)=>n+g.count,0),serverErrors:Object.values(groups).reduce((n,g)=>n+g.total[4],0),activeWork:work,rejected,draining,uptimeSeconds:Math.floor(process.uptime()),memoryBytes:process.memoryUsage().rss}),fail(code){event('error',{code:safeCode(code)});},reject(){rejected++;},setDraining(){draining=true;},setWork(n){work=n;}};
}
