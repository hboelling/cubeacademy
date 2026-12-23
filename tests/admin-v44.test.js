import test from 'node:test';
import assert from 'node:assert/strict';
import {generateTotpSecret,encodeBase32,decodeBase32,totp,matchingStep} from '../backend/admin-totp.mjs';
import {readAdminConfig,rolesFor} from '../backend/admin-config.mjs';
import {createEvent,beginRound,eventSpec} from '../src/competition-rules.js';
const email='admin@example.invalid',support='support@example.invalid';
const fixed='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // RFC 6238 SHA1 test key, not a deployment secret.
test('TOTP follows RFC6238 SHA1 vectors, one time step tolerance and generated secret format',()=>{
 assert.equal(totp(fixed,Math.floor(59/30)),'287082');
 assert.equal(totp(fixed,Math.floor(1111111109/30)),'081804');
 assert.equal(totp(fixed,Math.floor(20000000000/30)),'353130');
 assert.equal(matchingStep(fixed,'287082',59000),1);
 assert.equal(matchingStep(fixed,'287082',61000),1);
 assert.equal(matchingStep(fixed,'287082',91000),null);
 assert.equal(matchingStep(fixed,'xxxxxx',59000),null);
 const seed=generateTotpSecret();assert.equal(seed.length,32);assert.equal(encodeBase32(decodeBase32(seed)),seed);
});
test('Production admin configuration requires operator, independent 2FA secrets and audit key, rejects legacy downgrade',()=>{
 const env={ADMIN_CENTER_ENABLED:'true',ADMIN_OPERATOR_EMAILS:email,ADMIN_TOTP_SECRETS:email+'='+fixed+','+support+'='+generateTotpSecret(),ADMIN_AUDIT_KEY:'1234567890abcdef'.repeat(4)};
 const adminCenter=readAdminConfig(env,[support],[],true);
 assert.deepEqual(rolesFor({adminCenter,accountAdmins:[support]},{email:email,state:'Aktiv'}),['betrieb','konten','lernen']);
 assert.deepEqual(rolesFor({adminCenter,accountAdmins:[support]},{email:support,state:'Aktiv'}),['konten']);
 assert.deepEqual(rolesFor({adminCenter},{email,state:'Gesperrt'}),[]);
 assert.throws(()=>readAdminConfig({...env,ADMIN_CENTER_ENABLED:'false'},[support],[],true),/ADMIN_MFA_REQUIRED/);
 assert.throws(()=>readAdminConfig({...env,ADMIN_TOTP_SECRETS:env.ADMIN_TOTP_SECRETS.split(',')[0]},[support],[],true),/ADMIN_TOTP_SECRET_REQUIRED/);
 assert.throws(()=>readAdminConfig({...env,ADMIN_TOTP_SECRETS:email+'='+fixed+','+support+'='+fixed},[support],[],true),/INVALID_ADMIN_TOTP_SECRETS/);
 assert.throws(()=>readAdminConfig({...env,ADMIN_AUDIT_KEY:''},[support],[],true),/INVALID_ADMIN_AUDIT_KEY/);
});
test('Closing event admission prevents new entrants but does not erase existing rounds',()=>{
 const now=Date.now(),event=createEvent(eventSpec('tournament',now)),p={_id:'a',name:'A'},other={_id:'b',name:'B'};
 beginRound(event,p,0,now);event.registrationClosed=true;
 assert.throws(()=>beginRound(event,other,0,now),/COMPETITION_REGISTRATION_CLOSED/);
 assert.equal(beginRound(event,p,0,now),false);
 event.registrationClosed=false;beginRound(event,other,0,now);assert.equal(event.players.length,2);
});
test('Production admin artifact contains no illustrative demo identities, and has both JS/CSS assets',async()=>{
 const {readFile,readdir}=await import('node:fs/promises');
 const html=await readFile(new URL('../dist/admin.html',import.meta.url),'utf8');
 assert.match(html,/\/assets\/admin-[^"]+\.js/);
 assert.match(html,/\/assets\/admin-[^"]+\.css/);
 const files=await readdir(new URL('../dist/assets/',import.meta.url));
 assert.ok(!files.some(s=>s.startsWith('admin-demo-')));
 for(const name of files.filter(s=>s.endsWith('.js')&&s.startsWith('admin-'))){
  const js=await readFile(new URL('../dist/assets/'+name,import.meta.url),'utf8');
  assert.ok(!js.includes('Demo-Administration'));
  assert.ok(!js.includes('@example.invalid'));
 }
});
