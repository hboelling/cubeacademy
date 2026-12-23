import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {readAdminConfig} from '../backend/admin-config.mjs';
import {generateTotpSecret,totp} from '../backend/admin-totp.mjs';
import {emailId} from '../backend/auth.mjs';
import {createEvent,eventSpec} from '../src/competition-rules.js';
import {collectBackup,encryptBackup,decryptBackup} from '../backend/backup.mjs';
import {purgeAccount} from '../backend/privacy-maintenance.mjs';

const origin='http://127.0.0.1:3000',password='Synthetic-admin-password-2026',operator='operator@example.invalid',helper='support@example.invalid',player='player@example.invalid';
test('Administration HTTP: DB bootstrap, server-side RBAC, MFA replay and session binding, paging, protected accounts, contest admission, registration gate, audit and backup',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const bootstrap=spawn(process.execPath,['scripts/init-db.mjs'],{env:{...process.env,OBJYDB_URL:mock.url,OBJYDB_DATABASE:'cubeacademy',OBJYDB_SERVICE_USER:'runtime',OBJYDB_SERVICE_PASSWORD:'service-test',OBJYDB_BOOTSTRAP_USER:'bootstrap',OBJYDB_BOOTSTRAP_PASSWORD:'bootstrap-test',APP_PUBLIC_URL:origin,APP_MODE:'development',BETA_MODE:'open'}});
 let stderr='';bootstrap.stderr.on('data',d=>stderr+=d);assert.equal((await once(bootstrap,'exit'))[0],0,stderr);
 const db=new ObjyClient({url:mock.url,db:'cubeacademy',username:'runtime',password:'service-test'}),mail=[];
 const secret=generateTotpSecret(),helpSecret=generateTotpSecret(),auditKey='abcdef1234567890'.repeat(4);
 const accountAdmins=[helper],pilotAdmins=[operator];
 const adminCenter=readAdminConfig({ADMIN_CENTER_ENABLED:'true',ADMIN_OPERATOR_EMAILS:operator,ADMIN_TOTP_SECRETS:operator+'='+secret+','+helper+'='+helpSecret,ADMIN_AUDIT_KEY:auditKey},accountAdmins,pilotAdmins,false);
 const config={enabled:true,origin,secure:false,sessionDays:7,db:'cubeacademy',accountAdmins,pilotAdmins,pilotCohort:[],adminCenter};
 let server,url;
 async function start(){server=await createServer({config,db,mailer:{async send(p){mail.push(p)}}});server.listen(0,'127.0.0.1');await once(server,'listening');url='http://127.0.0.1:'+server.address().port;}
 async function close(){if(server?.listening)await new Promise(ok=>{server.close(ok);server.closeAllConnections?.();});}
 t.after(close);await start();
 async function req(path,data,cookie,source=origin){const r=await fetch(url+'/api/v1/'+path,{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json',Origin:source})},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 const expect=(r,n)=>{assert.equal(r.status,n,JSON.stringify(r.data));return r;};
 async function register(email){expect(await req('auth/register',{email,displayName:email.split('@')[0],password}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email).token}),200);return expect(await req('auth/login',{email,password}),200).cookie;}
 const op=await register(operator),support=await register(helper),regular=await register(player);
 assert.equal((await fetch(url+'/admin')).status,200);
 expect(await req('admin/status'),401);expect(await req('admin/status',undefined,regular),403);expect(await req('admin/players',{},regular),403);
 assert.equal(expect(await req('admin/status',undefined,op),200).data.unlocked,false);
 expect(await req('admin/players',{},op),403);
 expect(await req('privacy/admin-lookup',{email:player},support),403);expect(await req('pilot/report',undefined,op),403);
 const code=totp(secret,Math.floor(Date.now()/30000));
 expect(await req('admin/unlock',{currentPassword:password,code},op,'https://evil.example'),403);
 expect(await req('admin/unlock',{currentPassword:'incorrect',code},op),403);
 expect(await req('admin/unlock',{currentPassword:password,code},op),200);
 const newSession=expect(await req('auth/login',{email:operator,password}),200).cookie;
 expect(await req('admin/players',{},newSession),403);
 assert.equal(expect(await req('admin/unlock',{currentPassword:password,code},newSession),403).data.error,'ADMIN_CODE_REPLAY');
 const helperCode=totp(helpSecret,Math.floor(Date.now()/30000));
 expect(await req('admin/unlock',{currentPassword:password,code:helperCode},support),200);
 expect(await req('admin/settings',{},support),403);expect(await req('admin/learning',{},support),403);
 for(let i=0;i<24;i++){const e='fixture'+i+'@example.invalid';await db.create('players',{_id:emailId(e),name:e,email:e,passwordHash:'NO_DISCLOSURE',state:'Aktiv',authVersion:1,createdAt:Date.now()});}
 const first=expect(await req('admin/players',{state:'Aktiv'},op),200).data;
 assert.equal(first.rows.length,20);assert.ok(first.next);
 const second=expect(await req('admin/players',{state:'Aktiv',cursor:first.next},op),200).data;
 assert.ok(second.rows.every(x=>!first.rows.some(y=>y.id===x.id)));
 assert.ok(!JSON.stringify(first).includes('NO_DISCLOSURE'));
 assert.equal(expect(await req('admin/players',{email:player},support),200).data.rows.length,1);
 expect(await req('admin/player-state',{email:operator,state:'Gesperrt',currentPassword:password},support),403);
 expect(await req('admin/player-state',{email:player,state:'Gesperrt',currentPassword:password},support),200);
 assert.equal(expect(await req('account',undefined,regular),200).data.account,null);
 expect(await req('admin/player-state',{email:player,state:'Aktiv',currentPassword:password},support),200);
 const settings=expect(await req('admin/settings',{},op),200).data;
 expect(await req('admin/settings-update',{registrationPaused:true,revision:settings.revision,currentPassword:password},op),200);
 expect(await req('auth/register',{email:'paused@example.invalid',displayName:'Paused',password}),503);
 expect(await req('admin/settings-update',{registrationPaused:false,revision:settings.revision,currentPassword:password},op),409);
 const event=createEvent(eventSpec('daily',Date.now()));await db.create('competitionEvents',event);
 assert.equal(expect(await req('admin/events',{},op),200).data.rows.length,1);
 expect(await req('admin/event-state',{id:event._id,registrationClosed:true,currentPassword:password},op),200);
 assert.equal((await db.read('competitionEvents',event._id)).data.registrationClosed,true);
 const beforeRevoke=expect(await req('auth/login',{email:player,password}),200).cookie;
 expect(await req('admin/revoke-sessions',{email:player,currentPassword:password},support),200);
 assert.equal(expect(await req('account',undefined,beforeRevoke),200).data.account,null);
 const freshRegular=expect(await req('auth/login',{email:player,password}),200).cookie;
 assert.equal(expect(await req('competition/start',{kind:'daily',eventId:event._id,round:0},freshRegular),409).data.error,'COMPETITION_REGISTRATION_CLOSED');
 const audit=expect(await req('admin/audit',{},op),200).data;
 assert.ok(audit.rows.some(x=>x.action==='Konto gesperrt'&&x.state==='Erfolgreich'));
 assert.ok(audit.rows.some(x=>x.state==='Prüfen'));
 assert.ok(!JSON.stringify(audit).includes(operator));assert.ok(!JSON.stringify(audit).includes(password));assert.ok(!JSON.stringify(audit).includes(secret));
 const snapshot=await collectBackup(db,'cubeacademy');assert.equal(snapshot.format,'cube-academy-logical-v2');assert.ok(snapshot.collections.adminAudit.length>0);assert.equal(snapshot.collections.adminSettings[0].registrationPaused,true);assert.equal(snapshot.collections.adminSecurity,undefined);
 assert.deepEqual(decryptBackup(encryptBackup(snapshot,auditKey),auditKey),snapshot);
 await close();await start();assert.equal(expect(await req('admin/status',undefined,op),200).data.unlocked,true);
 expect(await req('admin/lock',{},op),200);expect(await req('admin/dashboard',{},op),403);
 expect(await req('admin/status',undefined,support),200);
 // Consent-based deletion also removes a departing admin's persisted MFA row.
 const row=await db.read('players',emailId(helper));await db.replace('players',row.data._id,row.version,{...row.data,state:'LöschungBeantragt',deletionRequestedAt:Date.now()});
 await purgeAccount(db,row.data._id);
 assert.equal(await db.read('adminSecurity',row.data._id),null);
 assert.ok(mock.calls.some(c=>c.ifVersion&&c.path.includes('adminSecurity')));
});

test('Existing V43 schema upgraded additively, old service grants rejected and new operator service initialized',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const {legacyCompetitionTemplate}=await import('../backend/templates.mjs');
 const env={...process.env,OBJYDB_URL:mock.url,OBJYDB_DATABASE:'cubeacademy',OBJYDB_SERVICE_USER:'runtime43',OBJYDB_SERVICE_PASSWORD:'service-test',OBJYDB_BOOTSTRAP_USER:'bootstrap',OBJYDB_BOOTSTRAP_PASSWORD:'bootstrap-test',APP_PUBLIC_URL:'https://cube.example.invalid',APP_MODE:'production',BETA_MODE:'open'};
 async function boot(overrides={}){
  const child=spawn(process.execPath,['scripts/init-db.mjs'],{env:{...env,...overrides}});let stderr='';child.stderr.on('data',d=>stderr+=d);
  return {code:(await once(child,'exit'))[0],stderr};
 }
 assert.equal((await boot()).code,0);
 const native=mock.databases.get('cubeacademy'),old=Array.from(native.get('users').items.values()).find(r=>r.data.username==='runtime43');
 for(const name of ['adminSecurity','adminAudit','adminSettings'])native.delete(name);
 old.data.collectionPermissions.read=old.data.collectionPermissions.read.filter(c=>!c.startsWith('admin'));
 old.data.collectionPermissions.write=old.data.collectionPermissions.write.filter(c=>!c.startsWith('admin'));
 native.get('competitionEvents').meta.template=legacyCompetitionTemplate;
 const db=new ObjyClient({url:mock.url,db:'cubeacademy',username:'runtime43',password:'service-test'});
 const event=createEvent(eventSpec('daily',Date.now()));await db.create('competitionEvents',event);
 const rejected=await boot();assert.equal(rejected.code,1);assert.match(rejected.stderr,/SERVICE_USER_GRANTS_INVALID_USE_NEW_RUNTIME_USER/);
 const next=await boot({OBJYDB_SERVICE_USER:'runtime44',OBJYDB_SERVICE_PASSWORD:'new-runtime-test'});assert.equal(next.code,0,next.stderr);
 assert.equal(native.get('competitionEvents').meta.template.version,'1.1');assert.deepEqual((await db.read('competitionEvents',event._id)).data,event);
 const runtime=new ObjyClient({url:mock.url,db:'cubeacademy',username:'runtime44',password:'new-runtime-test',requireLeastPrivilege:true});
 await runtime.login();
 const {data}=await runtime.call('cubeacademy/users/auth','POST',{username:'runtime44',password:'new-runtime-test'});
 assert.ok(data.user.collectionPermissions.read.includes('adminAudit'));assert.ok(!data.user.collectionPermissions.write.includes('academyConfig'));
 const legacy=new ObjyClient({url:mock.url,db:'cubeacademy',username:'runtime43',password:'service-test',requireLeastPrivilege:true});
 await assert.rejects(legacy.login(),/OBJYDB_SERVICE_GRANTS_INVALID/);
});
