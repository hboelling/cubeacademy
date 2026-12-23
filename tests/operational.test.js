import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,appendFile,rm,cp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {readConfig} from '../backend/config.mjs';
import {createRateLimiter,createGate,readinessCheck,peerAddress} from '../backend/operational.mjs';
import {preflight,inspectBuild,supportedNode} from '../scripts/preflight.mjs';
import {smoke} from '../scripts/smoke.mjs';
import {createServer} from '../server.mjs';
const credentials={OBJYDB_URL:'https://db.example.invalid',OBJYDB_SERVICE_USER:'service',OBJYDB_SERVICE_PASSWORD:'example',APP_PUBLIC_URL:'https://cube.example.invalid',APP_MODE:'production'};
test('production is fail-closed, HTTPS and remote database TLS explicitly enforced',()=>{
 assert.throws(()=>readConfig({APP_MODE:'production'}),/PRODUCTION_DATABASE_REQUIRED/);
 assert.throws(()=>readConfig({...credentials,APP_PUBLIC_URL:'http://127.0.0.1:3000'}),/PRODUCTION_HTTPS_REQUIRED/);
 assert.throws(()=>readConfig({...credentials,OBJYDB_URL:'http://db.example.invalid'}),/PRODUCTION_OBJYDB_TLS_REQUIRED/);
 assert.equal(readConfig(credentials).production,true);
 assert.equal(readConfig({...credentials,OBJYDB_URL:'http://127.0.0.1:8080'}).enabled,true);
 assert.equal(readConfig({...credentials,OBJYDB_URL:'http://db.example.invalid',OBJYDB_ALLOW_INSECURE_REMOTE:'true'}).enabled,true);
 assert.equal(readConfig({}).enabled,false);
 assert.throws(()=>readConfig({...credentials,OBJYDB_URL:'https://user:pass@db.example.invalid'}),/INVALID_OBJYDB_URL/);
});
test('bounded IP rate limiter isolates windows and fails closed at capacity',()=>{
 let time=0;const limit=createRateLimiter({capacity:2,clock:()=>time});limit('a',2,100);limit('a',2,100);assert.throws(()=>limit('a',2,100),/RATE_LIMIT/);limit('b',1,100);assert.throws(()=>limit('c',1,100),/RATE_LIMIT/);time=101;limit('c',1,100);limit('a',1,100);
});
test('trusted proxy reads only valid IP from local peer, no forwarded chain spoofing',()=>{
 const req={socket:{remoteAddress:'192.0.2.1'},headers:{'x-real-ip':'203.0.113.1'}};
 assert.equal(peerAddress(req,true),'192.0.2.1');req.socket.remoteAddress='127.0.0.1';assert.equal(peerAddress(req,false),'127.0.0.1');assert.equal(peerAddress(req,true),'203.0.113.1');req.headers['x-real-ip']='203.0.113.1, 198.51.100.1';assert.equal(peerAddress(req,true),'127.0.0.1');
});
test('KDF gate caps concurrency, releases after failure, rejects queue overload',async()=>{
 const gate=createGate(2);let releaseA,releaseB;const a=gate(()=>new Promise(r=>releaseA=r)),b=gate(()=>new Promise(r=>releaseB=r));await assert.rejects(gate(async()=>0),/AUTH_BUSY/);releaseA(1);assert.equal(await a,1);await assert.rejects(gate(async()=>{throw Error('test')}),/test/);assert.equal(await gate(async()=>3),3);releaseB(2);await b;
});
test('readiness coalesces probes, expires cache, distinguishes failure from liveness',async()=>{
 let time=0,calls=0,broken=false;const db={async read(){calls++;if(broken)throw Error('offline');return {data:{schemaVersion:1}};}};
 const check=readinessCheck(db,{clock:()=>time,ttl:100});assert.deepEqual(await Promise.all([check(),check(),check()]),Array(3).fill({state:'ready',mode:'account'}));assert.equal(calls,1);broken=true;assert.equal((await check()).state,'ready');time=101;assert.equal((await check()).state,'unavailable');assert.equal(calls,2);broken=false;time=202;assert.equal((await check()).state,'ready');assert.deepEqual(await readinessCheck(null)(),{state:'ready',mode:'guest'});
});
test('preflight verifies every built asset, detects tampering, checks SMTP without sending',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'cube-build-'));t.after(()=>rm(directory,{recursive:true,force:true}));await cp('dist',directory,{recursive:true});assert.ok(await inspectBuild(directory)>=2);
 let checked=0,closed=0;const result=await preflight({config:readConfig(credentials),buildDirectory:directory,db:{async read(){return {data:{schemaVersion:1}};}},mailer:{async verify(){checked++;return true;},close(){closed++;}}});assert.equal(result.database,'ok');assert.equal(result.smtp,'ok');assert.equal(checked,1);assert.equal(closed,1);
 await appendFile(join(directory,'index.html'),'<!-- tamper -->');await assert.rejects(inspectBuild(directory),/BUILD_INTEGRITY_FAILED/);
 assert.equal(supportedNode('22.11.0'),false);assert.equal(supportedNode('22.12.0'),true);assert.equal(supportedNode('24.0.0'),true);
});
test('HTTP smoke validates real build, headers, guest mode and rejects missing account',async t=>{
 const server=await createServer();server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>{server.close(r);server.closeAllConnections();}));
 const url='http://127.0.0.1:'+server.address().port;assert.equal((await smoke(url)).state,'ok');await assert.rejects(smoke(url,{requireAccount:true}),/READINESS_MODE_MISMATCH/);
 const head=await fetch(url+'/readyz',{method:'HEAD'});assert.equal(head.status,200);assert.equal((await head.text()),'');
 const response=await fetch(url);assert.match(response.headers.get('content-security-policy'),/object-src 'none'/);assert.match(response.headers.get('content-security-policy'),/worker-src 'self' blob:/);
});
test('configured server reports ready then unavailable when database probe fails, liveness stays up',async t=>{
 let fail=false;const db={async read(collection,id){assert.equal(collection,'academyConfig');assert.equal(id,'academy-v1');if(fail)throw Error('offline');return {data:{schemaVersion:1}};}};
 const server=await createServer({config:{enabled:true,origin:'https://cube.example.invalid',secure:true,sessionDays:7},db,mailer:{}});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>{server.close(r);server.closeAllConnections();}));
 const url='http://127.0.0.1:'+server.address().port;fail=true;const ready=await fetch(url+'/readyz');assert.equal(ready.status,503);assert.deepEqual(await ready.json(),{state:'unavailable',mode:'account'});assert.equal((await fetch(url+'/healthz')).status,200);assert.match(ready.headers.get('strict-transport-security'),/max-age/);
});
test('auth IP throttle rejects malformed requests before body parse after limit',async t=>{
 let count=0;const db={async read(){count++;return {data:{schemaVersion:1}};}};
 const server=await createServer({config:{enabled:true,origin:'http://127.0.0.1:3000',secure:false,sessionDays:7},db,mailer:{}});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>{server.close(r);server.closeAllConnections();}));
 const url='http://127.0.0.1:'+server.address().port+'/api/v1/auth/login';
 for(let i=0;i<60;i++){const response=await fetch(url,{method:'POST',headers:{Origin:'http://127.0.0.1:3000','Content-Type':'text/plain'},body:'bad'});assert.equal(response.status,415);await response.text();}
 const result=await fetch(url,{method:'POST',headers:{Origin:'http://127.0.0.1:3000','Content-Type':'text/plain'},body:'bad'});assert.equal(result.status,429);assert.equal(result.headers.get('retry-after'),'60');assert.equal(count,1);
});
