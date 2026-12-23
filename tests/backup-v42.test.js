import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm,readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {makeMockObjy} from './mock-objy.js';
import {ObjyClient} from '../backend/objy.mjs';
import {collectBackup,encryptBackup,decryptBackup,writeBackup,readBackup,restoreBackup,backupSummary} from '../backend/backup.mjs';
import {probeDatabase} from '../scripts/db-probe.mjs';
const key='a'.repeat(64),wrong='b'.repeat(64);
async function bootstrap(mock,name,production=false){
 const child=spawn(process.execPath,['scripts/init-db.mjs'],{env:{...process.env,APP_MODE:production?'production':'development',OBJYDB_URL:mock.url,OBJYDB_DATABASE:name,OBJYDB_SERVICE_USER:'runtime',OBJYDB_SERVICE_PASSWORD:'test-service-password',OBJYDB_BOOTSTRAP_USER:'admin',OBJYDB_BOOTSTRAP_PASSWORD:'admin-test',APP_PUBLIC_URL:production?'https://cube.example.invalid':'http://127.0.0.1:3000'}});
 let stderr='';child.stderr.on('data',d=>stderr+=d);assert.equal((await once(child,'exit'))[0],0,stderr);
 return new ObjyClient({url:mock.url,db:name,username:'runtime',password:'test-service-password',requireLeastPrivilege:production});
}
test('production bootstrap creates separate non-admin user; staging verifies real REST CAS and nested search using mock DB',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());
 const db=await bootstrap(mock,'cube-staging',true);
 const user=(await db.call('cube-staging/users/auth','POST',{username:'runtime',password:'test-service-password'})).data.user;
 assert.equal(user.admin,undefined);assert.ok(user.collectionPermissions.read.includes('academyConfig'));assert.ok(!user.collectionPermissions.write.includes('academyConfig'));
 const result=await probeDatabase(db,'cube-staging');assert.deepEqual(result,{state:'ok',insertOnly:true,casReplace:true,casDelete:true,nestedSearch:true});assert.equal((await db.search('duels',{$limit:1})).length,0);
 await assert.rejects(probeDatabase(db,'cubeacademy'),/STAGING_DATABASE_REQUIRED/);
});
test('encrypted offline snapshot paging, tamper rejection, exclusive file, empty-target restoration and session exclusion',async t=>{
 const mock=await makeMockObjy();t.after(()=>mock.close());const source=await bootstrap(mock,'cubeacademy'),target=await bootstrap(mock,'cube-restore');
 for(let i=0;i<23;i++){const id='player-'+String(i).padStart(3,'0');await source.create('players',{_id:id,name:'Personal '+i,email:'private'+i+'@example.invalid',passwordHash:'hashed',confirmHash:'confirm-secret',resetHash:'reset-secret',state:'Aktiv'});}
 await source.create('sessions',{_id:'session-1',player:'player-000',state:'Aktiv'});
 await source.create('playerProgress',{_id:'player-000',player:'player-000',name:'Progress',profile:{xp:250}});
 const snapshot=await collectBackup(source,'cubeacademy');assert.equal(snapshot.collections.players.length,23);assert.equal(snapshot.collections.players[0].confirmHash,undefined);assert.equal(snapshot.collections.players[0].resetHash,undefined);
 const bytes=encryptBackup(snapshot,key);assert.ok(!bytes.includes(Buffer.from('private0@example.invalid')));assert.deepEqual(decryptBackup(bytes,key),snapshot);
 assert.throws(()=>decryptBackup(bytes,wrong),/BACKUP_AUTHENTICATION_FAILED/);
 const tampered=Buffer.from(bytes);tampered[tampered.length-1]^=1;assert.throws(()=>decryptBackup(tampered,key),/BACKUP_AUTHENTICATION_FAILED/);
 const dir=await mkdtemp(join(tmpdir(),'cube-snapshot-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'backup.cba');
 await writeBackup(file,bytes);assert.deepEqual(await readBackup(file,key),snapshot);assert.equal((await stat(file)).mode&0o077,0);
 await assert.rejects(writeBackup(file,tampered),{code:'EEXIST'});assert.deepEqual(await readFile(file),bytes);
 await assert.rejects(restoreBackup(target,snapshot,'cubeacademy'),/RESTORE_REQUIRES_SEPARATE_STAGING_DATABASE/);
 assert.equal((await restoreBackup(target,snapshot,'cube-restore')).rows,24);
 assert.deepEqual((await target.read('playerProgress','player-000')).data.profile,{xp:250});assert.equal((await target.search('sessions',{$limit:1})).length,0);
 await assert.rejects(restoreBackup(target,snapshot,'cube-restore'),/RESTORE_TARGET_NOT_EMPTY/);assert.equal(backupSummary(snapshot).rows,24);
});
