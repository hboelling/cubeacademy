import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {smoke} from '../scripts/smoke.mjs';
import {issueBetaInvite,readBetaConfig} from '../backend/beta-access.mjs';
import {emailId} from '../backend/auth.mjs';
import {emptyProfile} from '../src/progress.js';
import {betaAction} from '../src/beta.js';
const origin='http://127.0.0.1:3000',password='Synthetic-test-password-2026',admin='beta-admin@example.invalid',learner='beta-learner@example.invalid',outsider='beta-outsider@example.invalid';
const fixtures=Array.from({length:4},(_,i)=>'beta-fixture-'+i+'@example.invalid');
const feedback={kind:'submit',clarity:'Teilweise klar',obstacle:'Drehrichtung',wish:'Langsamere Animationen',consent:true};

test('closed beta HTTP + objyDB mock: invitation, revocation, CAS feedback, privacy and protected reports',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const bootstrap=spawn(process.execPath,['scripts/init-db.mjs'],{env:{...process.env,OBJYDB_URL:mock.url,OBJYDB_DATABASE:'cubeacademy',OBJYDB_SERVICE_USER:'service',OBJYDB_SERVICE_PASSWORD:'service-test',OBJYDB_BOOTSTRAP_USER:'admin',OBJYDB_BOOTSTRAP_PASSWORD:'admin-test',APP_PUBLIC_URL:origin,APP_MODE:'development',BETA_MODE:'open'}});
 let stderr='';bootstrap.stderr.on('data',d=>stderr+=d);assert.equal((await once(bootstrap,'exit'))[0],0,stderr);
 const db=new ObjyClient({url:mock.url,db:'cubeacademy',username:'service',password:'test'}),mail=[];
 const common={enabled:true,origin,secure:false,sessionDays:7,db:'cubeacademy',pilotAdmins:[admin],pilotCohort:[learner,...fixtures,outsider]};
 const config={...common,beta:readBetaConfig({BETA_MODE:'closed',BETA_INVITE_KEY:'af'.repeat(32),BETA_ALLOWED_EMAILS:[admin,learner,...fixtures].join(',')})};
 let server,url;async function start(cfg){server=await createServer({config:cfg,db,mailer:{async send(p){mail.push(p)}}});server.listen(0,'127.0.0.1');await once(server,'listening');url='http://127.0.0.1:'+server.address().port;}
 async function close(){if(server?.listening)await new Promise(ok=>{server.close(ok);server.closeAllConnections?.();});}
 t.after(close);
 async function req(path,data,cookie){const r=await fetch(url+'/api/v1/'+path,{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json',Origin:origin})},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 const expect=(r,n)=>{assert.equal(r.status,n,JSON.stringify(r.data));return r;};
 const registration=(email,inviteCode)=>({email,displayName:'Beta Test',password,inviteCode});
 async function register(email,code){expect(await req('auth/register',registration(email,code)),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200);}
 // Existing open installation account later excluded from closed cohort.
 await start(common);await assert.rejects(smoke(url,{requireBeta:true}),/CLOSED_BETA_REQUIRED/);const old=await register(outsider);await close();
 await start(config);assert.equal((await fetch(url+'/')).headers.get('x-robots-tag'),'noindex, nofollow');assert.equal((await smoke(url,{requireBeta:true})).state,'ok');
 const publicAccount=expect(await req('account'),200).data;assert.equal(publicAccount.betaClosed,true);assert.ok(!JSON.stringify(publicAccount).includes(learner));assert.ok(!JSON.stringify(publicAccount).includes(config.beta.inviteKey));
 const learnerInvite=issueBetaInvite(config,learner);
 expect(await req('auth/register',registration(learner)),403);
 expect(await req('auth/register',registration(outsider,learnerInvite)),403);
 expect(await req('auth/register',registration(admin,learnerInvite)),403);
 assert.equal(mail.length,1);
 assert.equal(expect(await req('auth/login',{email:outsider,password}),401).data.error,'INVALID_LOGIN');
 assert.equal(expect(await req('account',undefined,old.cookie),200).data.account,null);
 expect(await req('game/beta-feedback',{...feedback,revision:0,actionId:randomUUID()},old.cookie),401);
 expect(await req('auth/request-reset',{email:outsider}),202);assert.equal(mail.length,1);
 const a=await register(admin,issueBetaInvite(config,admin)),l=await register(learner,learnerInvite);assert.equal(l.data.betaClosed,true);
 expect(await req('auth/register',registration(learner,learnerInvite)),202);assert.equal(mail.length,3);
 expect(await req('pilot/report',undefined,l.cookie),403);
 let g=l.data;
 const submit=(data,revision=g.revision,actionId=randomUUID())=>req('game/beta-feedback',{...data,revision,actionId},l.cookie);
 expect(await submit({...feedback,consent:false}),400);expect(await submit({...feedback,player:emailId(admin)}),400);
 const actionId=randomUUID(),revision=g.revision;
 g=expect(await submit(feedback,revision,actionId),200).data;assert.equal(g.xp,0);assert.equal(g.profile.beta.feedback.clarity,feedback.clarity);
 const replay=expect(await submit(feedback,revision,actionId),200).data;assert.equal(replay.revision,g.revision);
 expect(await submit(feedback,revision),409);
 assert.equal(expect(await req('account',undefined,a.cookie),200).data.profile.beta.feedback,null);
 // Verify with real HTTP adapter, synthetic active fixture accounts, and fixed cohort.
 for(const email of fixtures){const id=emailId(email);await db.create('players',{_id:id,name:'Test Fixture',email,state:'Aktiv'});await db.create('playerProgress',{_id:id,name:'Test Progress',player:id,profile:{...emptyProfile(),beta:betaAction(null,feedback,1)},revision:0,run:null,updatedAt:1});}
 const report=expect(await req('pilot/report',undefined,a.cookie),200).data;assert.equal(report.betaFeedback.responses,5);assert.ok(report.betaFeedback.clarity.every(r=>r.count===null));assert.ok(!JSON.stringify(report).includes(learner));
 await close();await start(config);g=expect(await req('account',undefined,l.cookie),200).data;assert.equal(g.profile.beta.feedback.obstacle,'Drehrichtung');
 const exported=expect(await req('privacy/export',{currentPassword:password},l.cookie),200).data;assert.ok(JSON.stringify(exported).includes('Drehrichtung'));
 g=expect(await submit({kind:'delete'}),200).data;assert.equal(g.profile.beta.feedback,null);
 assert.equal(expect(await req('pilot/report',undefined,a.cookie),200).data.betaFeedback.state,'ZuWenigDaten');
 await close();await start({...config,beta:{...config.beta,allowedEmails:[admin,...fixtures]}});
 assert.equal(expect(await req('account',undefined,l.cookie),200).data.account,null);
 expect(await req('auth/login',{email:learner,password}),401);
});
