import test from 'node:test';
import assert from 'node:assert/strict';
import {readBetaConfig,issueBetaInvite,validBetaInvite,betaAllowed} from '../backend/beta-access.mjs';
import {readConfig} from '../backend/config.mjs';
const a='a@example.invalid',b='b@example.invalid',key='ab'.repeat(32),now=Date.UTC(2026,0,1);
const env={BETA_MODE:'closed',BETA_INVITE_KEY:key,BETA_ALLOWED_EMAILS:a+','+b};
const config={db:'cubeacademy',beta:readBetaConfig(env)};
test('closed mode fails closed on bad configuration, missing database, oversized or malformed allowlist',()=>{
 assert.deepEqual(readBetaConfig({}),{mode:'open'});
 for(const patch of [{BETA_MODE:'unexpected'},{BETA_INVITE_KEY:''},{BETA_INVITE_KEY:'0'.repeat(64)},{BETA_ALLOWED_EMAILS:''},{BETA_ALLOWED_EMAILS:'a@example.invalid,invalid'},{BETA_ALLOWED_EMAILS:Array.from({length:101},(_,i)=>'p'+i+'@example.invalid').join(',')}])assert.throws(()=>readBetaConfig({...env,...patch}));
 assert.throws(()=>readConfig(env),/BETA_DATABASE_REQUIRED/);
 assert.equal(betaAllowed({},a),true);assert.equal(betaAllowed(config,'uninvited@example.invalid'),false);
});
test('invite is bounded in time, HMAC bound to exact address and database, reject wrong key and tampering',()=>{
 const invite=issueBetaInvite(config,a,7,now);
 assert.equal(validBetaInvite(config,a,invite,now),true);
 assert.equal(validBetaInvite(config,b,invite,now),false);
 assert.equal(validBetaInvite({...config,db:'otherdb'},a,invite,now),false);
 assert.equal(validBetaInvite({...config,beta:{...config.beta,inviteKey:'cd'.repeat(32)}},a,invite,now),false);
 for(const value of [undefined,null,123,'',invite+'.x',invite.replace(/\d{10}/,'9999999999'),invite.slice(0,-2)+'!!','a'.repeat(1000)])assert.equal(validBetaInvite(config,a,value,now),false);
 assert.equal(validBetaInvite(config,a,invite,now+7*86400000),false);
 assert.equal(validBetaInvite(config,a,invite,now-30*86400000),false);
 assert.throws(()=>issueBetaInvite(config,a,31,now));assert.throws(()=>issueBetaInvite(config,'other@example.invalid',7,now));
 assert.equal(validBetaInvite({},a,undefined),true);
});
