import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readConfig,readOpsConfig,assertRuntimeConfig} from '../backend/config.mjs';
import {createServer} from '../server.mjs';
import {createDrain} from '../backend/drain.mjs';
import {requestGroup,metricsAuthorized} from '../backend/ops-monitor.mjs';
import {ObjyClient} from '../backend/objy.mjs';
import {strictServiceUser,serviceUserObject,SERVICE_READ,SERVICE_WRITE} from '../backend/service-permissions.mjs';
import {readinessCheck} from '../backend/operational.mjs';
import {loadCheck} from '../scripts/load.mjs';
const token='9'.repeat(64),origin='https://cube.example.invalid';
const prod={APP_MODE:'production',APP_PUBLIC_URL:origin,OBJYDB_URL:'https://db.example.invalid',OBJYDB_SERVICE_USER:'runtime',OBJYDB_SERVICE_PASSWORD:'example'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function start(t,options={}){
 const s=await createServer(options);s.listen(0,'127.0.0.1');await once(s,'listening');
 t.after(()=>new Promise(r=>{s.close(r);s.closeAllConnections();}));
 return {s,url:'http://127.0.0.1:'+s.address().port};
}
test('operations configuration rejects malformed secrets, unsafe limits and elevated runtime environment',()=>{
 const config=readConfig(prod);assert.equal(config.requireLeastPrivilege,true);
 assert.throws(()=>assertRuntimeConfig(config,{OBJYDB_BOOTSTRAP_USER:'admin'}),/BOOTSTRAP_CREDENTIALS/);
 assert.throws(()=>assertRuntimeConfig(config,{BACKUP_KEY:token}),/BACKUP_KEY_IN_RUNTIME/);
 assert.throws(()=>assertRuntimeConfig(config,{NODE_TLS_REJECT_UNAUTHORIZED:'0'}),/INSECURE_NODE_TLS/);
 assert.throws(()=>readOpsConfig({OPS_METRICS_TOKEN:'short'}),/INVALID_OPS_METRICS_TOKEN/);
 assert.throws(()=>readOpsConfig({OPS_MAX_INFLIGHT:'9999'}),/INVALID_OPS_MAX_INFLIGHT/);
 assert.throws(()=>readOpsConfig({OPS_MAX_CONNECTIONS:'32'}),/OPS_CONNECTION_BUDGET/);
 assert.equal(readOpsConfig({OPS_METRICS_TOKEN:token}).metricsToken,token);
});
test('runtime least privilege identity strictly rejects admin, broad grants and absent proof',async()=>{
 const user=serviceUserObject('runtime','secret');
 assert.equal(strictServiceUser(user,'runtime'),true);
 assert.ok(!SERVICE_WRITE.includes('academyConfig'));assert.ok(!SERVICE_READ.includes('users'));
 assert.equal(strictServiceUser({...user,admin:true},'runtime'),false);
 assert.equal(strictServiceUser({...user,collectionPermissions:{read:['*'],write:['*']}},'runtime'),false);
 assert.equal(strictServiceUser({...user,permissions:[{perm:'crud'}]},'runtime'),false);
 const make=u=>new ObjyClient({url:'https://db.example.invalid',username:'runtime',password:'test',requireLeastPrivilege:true,transport:async()=>Response.json({user:u,accessToken:'test-token'})});
 await assert.rejects(make(null).login(),/OBJYDB_SERVICE_GRANTS_INVALID/);
 await assert.rejects(make({...user,role:'admin'}).login(),/OBJYDB_SERVICE_GRANTS_INVALID/);
 assert.equal(await make(user).login(),'test-token');
});
test('protected metrics only local bearer, no proxy access; logs fixed labels, not request data',async t=>{
 const logs=[];const {url}=await start(t,{config:{enabled:false,ops:{...readOpsConfig({OPS_METRICS_TOKEN:token}),logging:true}},logger:s=>logs.push(s)});
 assert.equal((await fetch(url+'/metrics')).status,404);
 assert.equal((await fetch(url+'/metrics',{headers:{Authorization:'Bearer wrong'}})).status,404);
 assert.equal((await fetch(url+'/metrics',{headers:{Authorization:'Bearer '+token,'X-Real-IP':'127.0.0.1'}})).status,404);
 const res=await fetch(url+'/private-name?email=secret@example.invalid',{headers:{Cookie:'secret-cookie'}});
 assert.equal(res.status,404);assert.match(res.headers.get('x-request-id'),/^[a-f0-9-]{36}$/);await res.text();
 const metrics=await fetch(url+'/metrics',{headers:{Authorization:'Bearer '+token}});
 assert.equal(metrics.status,200);assert.equal(metrics.headers.get('cache-control'),'no-store');const raw=await metrics.text();
 assert.match(raw,/cube_http_requests_total\{group="static",class="4xx"\} 1/);assert.match(raw,/cube_process_rss_bytes/);
 for(const secret of ['secret@example.invalid','private-name','secret-cookie',token])assert.ok(!raw.includes(secret)&&!logs.join('').includes(secret));
 assert.ok(logs.some(l=>JSON.parse(l).group==='static'));
 assert.equal(requestGroup('/api/v1/game/action'), 'game');assert.equal(requestGroup('/unknown/private'), 'static');
 assert.equal(metricsAuthorized({headers:{authorization:'Bearer '+token},socket:{remoteAddress:'192.0.2.1'}},token),false);
});
test('production rejects incorrect public Host and keeps minimal local health accessible',async t=>{
 const {url}=await start(t,{config:{...readConfig(prod),requireLeastPrivilege:false},db:{async read(){return {data:{schemaVersion:1}}}},mailer:{}});
 assert.equal((await fetch(url)).status,421);assert.equal((await fetch(url+'/healthz')).status,200);
});
test('bounded drain slots remain occupied until handler ends and close stops new work',async()=>{
 const d=createDrain({limit:1});const release=d.acquire();assert.equal(d.acquire(),null);let finished=false;const waiting=d.wait().then(()=>{finished=true;});
 d.begin();assert.equal(d.signal.aborted,true);assert.equal(d.acquire(),null);assert.equal(finished,false);release();release();await waiting;assert.equal(d.active,0);
});
test('overload rejects additional requests even after abandoned connection, probes stay available, shutdown waits',async t=>{
 let release,entered;const pending=new Promise(r=>release=r),enteredPromise=new Promise(r=>entered=r);
 const db={async read(c){if(c==='academyConfig')return {data:{schemaVersion:1}};if(c==='sessions'){entered();await pending;return null;}return null;}};
 const {s,url}=await start(t,{config:{enabled:true,origin:'http://127.0.0.1:3000',ops:{...readOpsConfig({}),maxInflight:1,drainMs:3000}},db,mailer:{}});
 const ctl=new AbortController();const slow=fetch(url+'/api/v1/account',{headers:{Cookie:'cubeSession='+token},signal:ctl.signal}).catch(()=>null);
 await enteredPromise;ctl.abort();await slow;
 const blocked=await fetch(url+'/');assert.equal(blocked.status,503);assert.equal((await blocked.json()).error,'SERVER_BUSY');
 assert.equal((await fetch(url+'/healthz')).status,200);assert.equal((await fetch(url+'/readyz')).status,200);
 let done=false;const closing=s.shutdown().then(ok=>{done=true;return ok;});await sleep(30);assert.equal(done,false);release();assert.equal(await closing,true);
});
test('readiness timeout is bounded and coalesces pending dependency reads',async()=>{
 let calls=0,release;const p=new Promise(r=>release=r);
 const check=readinessCheck({async read(){calls++;return p;}},{timeoutMs:15});
 const results=await Promise.all([check(),check()]);assert.equal(results[0].state,'unavailable');assert.equal(calls,1);
 assert.equal((await check()).state,'unavailable');assert.equal(calls,1);release({data:{schemaVersion:1}});await sleep(5);assert.equal((await check()).state,'ready');
});
test('local anonymous load check uses real HTTP and rejects non-local URLs',async t=>{
 const {url}=await start(t);const result=await loadCheck(url,{requests:80,concurrency:8,maxP95Ms:5000});assert.equal(result.state,'ok');assert.equal(result.failed,0);assert.equal(result.status[200],80);
 await assert.rejects(loadCheck('https://example.invalid'),/LOCAL_LOAD_ONLY/);
});
