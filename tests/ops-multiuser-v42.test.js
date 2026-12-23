import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {readOpsConfig} from '../backend/config.mjs';
const origin='http://127.0.0.1:3000',password='Synthetic-test-password-2026';
test('concurrent authenticated account reads retain ownership and graceful shutdown closes live duel SSE',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const bootstrap=spawn(process.execPath,['scripts/init-db.mjs'],{env:{...process.env,OBJYDB_URL:mock.url,OBJYDB_DATABASE:'cubeacademy',OBJYDB_SERVICE_USER:'service',OBJYDB_SERVICE_PASSWORD:'service-test',OBJYDB_BOOTSTRAP_USER:'admin',OBJYDB_BOOTSTRAP_PASSWORD:'admin-test',APP_PUBLIC_URL:origin,APP_MODE:'development'}});
 let stderr='';bootstrap.stderr.on('data',d=>stderr+=d);assert.equal((await once(bootstrap,'exit'))[0],0,stderr);
 const db=new ObjyClient({url:mock.url,db:'cubeacademy',username:'service',password:'test'}),mail=[];
 const config={enabled:true,origin,secure:false,sessionDays:7,db:'cubeacademy',ops:{...readOpsConfig({}),drainMs:3000}};
 const server=await createServer({config,db,mailer:{async send(p){mail.push(p)}}});server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port;t.after(()=>new Promise(r=>{server.close(r);server.closeAllConnections();}));
 async function req(path,data,cookie){
  const r=await fetch(url+'/api/v1/'+path,{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{Origin:origin,'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data)});
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
 }
 async function register(i){const email='load-player-'+i+'@example.invalid';assert.equal((await req('auth/register',{email,displayName:'Synthetic '+i,password})).status,202);assert.equal((await req('auth/confirm',{token:mail.find(p=>p.to===email).token})).status,200);const login=await req('auth/login',{email,password});assert.equal(login.status,200);return {email,cookie:login.cookie};}
 const users=[];for(let i=0;i<4;i++)users.push(await register(i));
 let next=0;
 await Promise.all(Array.from({length:12},async()=>{for(;;){const i=next++;if(i>=120)return;const u=users[i%users.length];const r=await req('account',undefined,u.cookie);assert.equal(r.status,200);assert.equal(r.data.account.email,u.email);}}));
 const a=await req('duel/create',{difficulty:5},users[0].cookie);assert.equal(a.status,201);
 const b=await req('duel/join',{code:a.data.code},users[1].cookie);assert.equal(b.status,200);
 const sse=await fetch(url+'/api/v1/duel/events?code='+a.data.code,{headers:{Cookie:users[0].cookie}});
 assert.equal(sse.status,200);assert.match(sse.headers.get('content-type'),/text\/event-stream/);
 const reader=sse.body.getReader(),first=await reader.read();assert.match(new TextDecoder().decode(first.value),/event: snapshot/);
 const ending=server.shutdown();
 let last;do{last=await reader.read();}while(!last.done);
 assert.equal(await ending,true);
});
