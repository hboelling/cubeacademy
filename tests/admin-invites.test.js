import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';
import {readAdminConfig} from '../backend/admin-config.mjs';
import {generateTotpSecret,totp} from '../backend/admin-totp.mjs';
import {BetaInvites} from '../backend/beta-invites.mjs';
import {betaAllowed,issueBetaInvite,readBetaConfig} from '../backend/beta-access.mjs';
import {emailId} from '../backend/auth.mjs';
import {invitation} from '../backend/mail.mjs';
import {collectBackup} from '../backend/backup.mjs';
import {purgeAccount} from '../backend/privacy-maintenance.mjs';
import {legacySettingsTemplate,settingsTemplate} from '../backend/templates.mjs';

const origin='http://127.0.0.1:3000',password='Synthetic-admin-password-2026';
const operator='operator@example.invalid',helper='support@example.invalid',teacher='teacher@example.invalid',fixed='fixed@example.invalid',guest='guest@example.invalid',other='other@example.invalid';
const initEnv=mock=>({...process.env,OBJYDB_URL:mock.url,OBJYDB_DATABASE:'cubeacademy',OBJYDB_SERVICE_USER:'runtime',OBJYDB_SERVICE_PASSWORD:'service-test',OBJYDB_BOOTSTRAP_USER:'bootstrap',OBJYDB_BOOTSTRAP_PASSWORD:'bootstrap-test',APP_PUBLIC_URL:origin,APP_MODE:'development',BETA_MODE:'open'});
async function init(mock){
 const child=spawn(process.execPath,['scripts/init-db.mjs'],{env:initEnv(mock)});let stderr='';child.stderr.on('data',d=>stderr+=d);
 assert.equal((await once(child,'exit'))[0],0,stderr);
 return new ObjyClient({url:mock.url,db:'cubeacademy',username:'runtime',password:'service-test'});
}
const closed=(...emails)=>readBetaConfig({BETA_MODE:'closed',BETA_INVITE_KEY:'af'.repeat(32),BETA_ALLOWED_EMAILS:emails.join(',')});

test('Admin invitations: roles, mail, immediate admission, persistence, revocation, privacy and audit',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const db=await init(mock),mail=[],secrets={[operator]:generateTotpSecret(),[helper]:generateTotpSecret(),[teacher]:generateTotpSecret()};
 const adminCenter=readAdminConfig({ADMIN_CENTER_ENABLED:'true',ADMIN_OPERATOR_EMAILS:operator,ADMIN_TOTP_SECRETS:Object.entries(secrets).map(e=>e.join('=')).join(','),ADMIN_AUDIT_KEY:'abcdef1234567890'.repeat(4)},[helper],[teacher],false);
 const config={enabled:true,origin,secure:false,sessionDays:7,db:'cubeacademy',accountAdmins:[helper],pilotAdmins:[teacher],pilotCohort:[],adminCenter,beta:closed(operator,helper,teacher,fixed)};
 let server,url,mailWorks=true;
 async function start(cfg=config){server=await createServer({config:cfg,db,mailer:{async send(p){if(!mailWorks)throw Error('SMTP_DOWN');mail.push(p);}}});server.listen(0,'127.0.0.1');await once(server,'listening');url='http://127.0.0.1:'+server.address().port;}
 async function close(){if(server?.listening)await new Promise(ok=>{server.close(ok);server.closeAllConnections?.();});}
 t.after(close);await start();
 async function req(path,data,cookie,source=origin){const r=await fetch(url+'/api/v1/'+path,{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json',Origin:source})},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 const expect=(r,n,code)=>{assert.equal(r.status,n,JSON.stringify(r.data));if(code)assert.equal(r.data.error,code);return r;};
 async function register(email,inviteCode){expect(await req('auth/register',{email,displayName:email.split('@')[0],password,inviteCode}),202);expect(await req('auth/confirm',{token:mail.find(p=>p.to===email&&p.kind==='confirm').token}),200);return expect(await req('auth/login',{email,password}),200).cookie;}
 const cookies={};for(const email of [operator,helper,teacher])cookies[email]=await register(email,issueBetaInvite(config,email));
 const invite=(email,cookie=cookies[operator],more={})=>req('admin/invite',{email,days:7,currentPassword:password,...more},cookie);
 const list=async cookie=>expect(await req('admin/invites',{},cookie),200).data;
 const quiet=t.mock.method(console,'error',()=>{});

 // Role, second factor, origin and fresh password are all required.
 expect(await req('admin/invites',{}),401);expect(await invite(guest),403,'ADMIN_MFA_REQUIRED');
 for(const email of [operator,helper,teacher])expect(await req('admin/unlock',{currentPassword:password,code:totp(secrets[email],Math.floor(Date.now()/30000))},cookies[email]),200);
 expect(await invite(guest,cookies[teacher]),403,'FORBIDDEN');expect(await req('admin/invites',{},cookies[teacher]),403,'FORBIDDEN');
 expect(await req('admin/invite',{email:guest,days:7,currentPassword:password},cookies[operator],'https://evil.example'),403,'ORIGIN_REJECTED');
 const before=mail.length;
 expect(await invite(guest,cookies[helper],{currentPassword:'incorrect'}),403,'ACCOUNT_PASSWORD_REQUIRED');
 for(const bad of [{days:0},{days:31},{days:'7'}])expect(await invite(guest,cookies[helper],bad),400,'ADMIN_INVALID');
 assert.equal(mail.length,before);
 const initial=await list(cookies[helper]);
 assert.deepEqual([initial.closed,initial.total,initial.limit,initial.rows.filter(r=>r.protected).length],[true,4,100,3]);
 assert.equal(initial.rows.find(r=>r.email===fixed).state,'Zugelassen');

 // An invitation is mailed and admits exactly this address without a restart.
 const sent=expect(await invite('  Guest@Example.invalid '),200).data;
 assert.equal(sent.email,guest);assert.equal(sent.mailed,true);assert.ok(sent.text.includes(sent.link));assert.ok(!sent.link.includes('guest'));
 const message=mail.at(-1);assert.deepEqual([message.to,message.kind,message.expiresAt],[guest,'invite',sent.expiresAt]);
 assert.equal(sent.link,origin+'/#invite='+message.token);
 assert.equal((await list(cookies[operator])).rows.find(r=>r.email===guest).state,'Eingeladen');
 expect(await req('auth/register',{email:other,displayName:'Other',password,inviteCode:message.token}),403,'BETA_INVITE_REQUIRED');
 const guestCookie=await register(guest,message.token);
 assert.equal((await list(cookies[operator])).rows.find(r=>r.email===guest).state,'Aktiv');
 assert.ok(!Object.hasOwn(config.beta,'invited'));

 // Existing accounts receive no superfluous code; admission survives a restart.
 const count=mail.length,again=expect(await invite(guest),200).data;
 assert.deepEqual([again.account,again.mailed,again.text,mail.length],['Aktiv',false,undefined,count]);
 await close();await start();
 assert.equal(expect(await req('account',undefined,guestCookie),200).data.account.email,guest);

 // Withdrawal ends access at once. A later invitation does not revive the old session.
 const revoke=(email,cookie=cookies[operator])=>req('admin/invite-revoke',{email,currentPassword:password},cookie);
 expect(await revoke(operator,cookies[helper]),403,'FORBIDDEN');expect(await revoke(fixed),409,'BETA_FIXED');
 expect(await revoke(other),404,'BETA_INVITE_NOT_FOUND');
 expect(await revoke(guest),200);
 assert.equal(expect(await req('account',undefined,guestCookie),200).data.account,null);
 expect(await req('auth/login',{email:guest,password}),401);
 expect(await req('auth/register',{email:guest,displayName:'Guest',password,inviteCode:message.token}),403,'BETA_INVITE_REQUIRED');
 expect(await invite(guest),200);
 assert.equal(expect(await req('account',undefined,guestCookie),200).data.account,null);
 expect(await req('auth/login',{email:guest,password}),200);

 // A mail failure keeps the admission and hands the text to the administrator.
 mailWorks=false;const failed=expect(await invite(other,cookies[helper]),200).data;mailWorks=true;
 assert.equal(failed.mailed,false);assert.match(failed.text,/#invite=v1\./);
 assert.equal(quiet.mock.calls.filter(c=>String(c.arguments[0]).includes('(invite)')).length,1);
 assert.ok(!JSON.stringify(quiet.mock.calls.map(c=>c.arguments)).includes(other));

 const audit=JSON.stringify(expect(await req('admin/audit',{},cookies[operator]),200).data);
 for(const action of ['Einladung erstellt','Einladung zurückgezogen','Einladungen eingesehen'])assert.ok(audit.includes(action));
 for(const secret of [guest,other,message.token,password])assert.ok(!audit.includes(secret));
 assert.equal((await collectBackup(db,'cubeacademy')).collections.adminSettings.find(r=>r._id==='betaInvites').invites.length,2);

 // Accounts awaiting deletion are not readmitted; their purge also removes the invitation.
 const row=await db.read('players',emailId(guest));
 await db.replace('players',row.data._id,row.version,{...row.data,state:'LöschungBeantragt',deletionRequestedAt:Date.now()});
 expect(await invite(guest,cookies[helper]),409,'BETA_ACCOUNT_DELETING');
 await purgeAccount(db,row.data._id);
 assert.deepEqual((await db.read('adminSettings','betaInvites')).data.invites.map(i=>i.email),[other]);

 // Without a closed beta there is nothing to invite to.
 await close();await start({...config,beta:{mode:'open'}});
 assert.deepEqual((await list(cookies[operator])).rows,[]);expect(await invite(guest),409,'BETA_OPEN');
});

test('Invitation list: limit, parallel changes, stale results and damaged entries',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const db=await init(mock),config={beta:closed(fixed)},invites=new BetaInvites(db,config),address=i=>'person'+i+'@example.invalid';
 await invites.load();assert.equal(betaAllowed(config,guest),false);
 await Promise.all([invites.grant(address(1),1,2),invites.grant(address(2),1,2)]);
 assert.ok(betaAllowed(config,address(1))&&betaAllowed(config,address(2)));
 invites.apply({revision:0,invites:[]});assert.ok(betaAllowed(config,address(1)));
 for(let i=3;i<100;i++)await invites.grant(address(i),i,i);
 assert.equal(invites.list().length,100);
 await assert.rejects(invites.grant(guest,1,2),/BETA_LIMIT/);assert.equal(betaAllowed(config,guest),false);
 await invites.grant(address(1),500,600);assert.equal(invites.list()[1].email,address(1));
 await invites.revoke(address(2));await invites.grant(guest,1,2);assert.ok(betaAllowed(config,guest));
 const row=await db.read('adminSettings','betaInvites');
 await db.replace('adminSettings','betaInvites',row.version,{...row.data,invites:[null,{email:'a,b@example.invalid',invitedAt:1,expiresAt:2},{email:other,invitedAt:1,expiresAt:2}],revision:row.data.revision+1});
 await invites.load();assert.deepEqual(invites.list().map(i=>i.email),[fixed,other]);
});

test('Settings template 1.0 is upgraded additively, stored settings stay unchanged',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const db=await init(mock),stored=mock.databases.get('cubeacademy').get('adminSettings'),settings={_id:'runtime',name:'Betriebseinstellungen',registrationPaused:true,revision:3};
 stored.meta.template=legacySettingsTemplate;await db.create('adminSettings',settings);
 await init(mock);
 assert.deepEqual(stored.meta.template,settingsTemplate);assert.equal(settingsTemplate.version,'1.1');
 assert.deepEqual((await db.read('adminSettings','runtime')).data,settings);
});

test('Invitation text names address and Berlin expiry; the client accepts exactly this link format',async()=>{
 const code=issueBetaInvite({db:'cubeacademy',beta:closed(guest)},guest,7,Date.UTC(2026,11,23,12)),mail=invitation({origin:'https://cube.example.invalid',to:guest,code,expiresAt:Date.UTC(2026,11,30,12)});
 assert.ok(mail.text.includes(guest)&&mail.text.includes(mail.link));assert.match(mail.text,/30\. Dezember 2026/);assert.match(mail.text,/13:00/);assert.ok(mail.text.endsWith('https://cube.example.invalid/datenschutz.html'));
 const {readFile}=await import('node:fs/promises');
 const pattern=(await readFile(new URL('../src/main.js',import.meta.url),'utf8')).match(/h\.match\(\/(\^#invite=.+?\$)\/\)/)[1];
 assert.equal(new URL(mail.link).hash.match(new RegExp(pattern))[1],code);
 assert.equal('#invite=<script>'.match(new RegExp(pattern)),null);
});
