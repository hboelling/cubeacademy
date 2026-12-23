import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile,mkdtemp,cp,rm,writeFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {precompileTemplates} from '../build/precompile-templates.mjs';
import {HTTP_POLICY,META_POLICY} from '../security-policy.mjs';
import {inspectBuild} from '../scripts/preflight.mjs';
import {ObjyClient} from '../backend/objy.mjs';
import {createServer} from '../server.mjs';

test('all static component templates compile to runtime-only Vue render modules',async()=>{
 let count=0;
 for(const name of await readdir('src')){
  if(!name.endsWith('.js'))continue;
  const source=await readFile(join('src',name),'utf8');
  assert.ok(!source.includes('vue/dist/vue.esm-bundler.js'),name);
  if(!source.includes('template'))continue;
  for(const entry of precompileTemplates(source,name)){
   assert.match(entry.code,/export function render/);
   assert.doesNotMatch(entry.code,/new Function\(/);
   count++;
  }
 }
 assert.ok(count>=20);
 assert.throws(()=>precompileTemplates('const component={template:variable};','dynamic.js'),/Static Vue template required/);
 assert.throws(()=>precompileTemplates('const component={template:`<div>${name}</div>`};','dynamic.js'),/Static Vue template required/);
});
test('build meta and HTTP header enforce the same strict script and style policy',async()=>{
 assert.equal(HTTP_POLICY,META_POLICY+"; frame-ancestors 'none'");
 assert.doesNotMatch(HTTP_POLICY,/unsafe-eval|unsafe-inline/);
 const html=(await readFile('dist/index.html','utf8')).replaceAll('&#39;',"'");
 assert.ok(html.includes('http-equiv="Content-Security-Policy" content="'+META_POLICY+'"'));
 for(const name of await readdir('dist/assets')){
  if(name.endsWith('.js'))assert.doesNotMatch(await readFile(join('dist/assets',name),'utf8'),/\bnew Function\(|\beval\(/,name);
 }
});
test('manifest rejects extra files, symlinks, and aliases and production refuses a modified build',async t=>{
 const root=await mkdtemp(join(tmpdir(),'cube-v24-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 await cp('dist',root,{recursive:true});
 await writeFile(join(root,'unexpected.js'),'/* unexpected */');
 await assert.rejects(inspectBuild(root),/BUILD_INVENTORY_MISMATCH/);
 await assert.rejects(createServer({directory:root,config:{production:true}}),/BUILD_INVENTORY_MISMATCH/);
 await rm(join(root,'unexpected.js'));
 await symlink('index.html',join(root,'extra.html'));
 await assert.rejects(inspectBuild(root),/BUILD_ENTRY_INVALID/);
 await rm(join(root,'extra.html'));
 const manifest=JSON.parse(await readFile(join(root,'build-manifest.json'),'utf8'));
 manifest.files['./index.html']=manifest.files['index.html'];delete manifest.files['index.html'];
 await writeFile(join(root,'build-manifest.json'),JSON.stringify(manifest));
 await assert.rejects(inspectBuild(root),/BUILD_MANIFEST_INVALID/);
});
const json=value=>Response.json(value);
const client=transport=>new ObjyClient({url:'https://db.example.invalid',username:'service',password:'test',transport});
test('late stale 401 does not clear refreshed service token',async()=>{
 let logins=0,releaseLate;
 const late=new Promise(resolve=>{releaseLate=resolve;});
 const db=client(async(url,options)=>{
  if(url.endsWith('/users/auth'))return json({accessToken:'token'+(++logins)});
  if(options.headers.Authorization==='Bearer token1'){
   if(url.endsWith('/late'))await late;
   return new Response(null,{status:401});
  }
  return json({ok:true});
 });
 const delayed=db.call('late');await new Promise(r=>setImmediate(r));
 assert.deepEqual((await db.call('early')).data,{ok:true});releaseLate();
 assert.deepEqual((await delayed).data,{ok:true});assert.equal(logins,2);
});
test('objyDB rejects declared and streamed oversize JSON and invalid JSON',async()=>{
 const huge=8*1024*1024+1;
 let cancelled=false;
 const declared=client(async()=>new Response(new ReadableStream({cancel(){cancelled=true;}}),{headers:{'content-length':String(huge)}}));
 await assert.rejects(declared.request('test'),/OBJYDB_RESPONSE_TOO_LARGE/);assert.equal(cancelled,true);
 const streamed=client(async()=>new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array(huge));controller.close();}})));
 await assert.rejects(streamed.request('test'),/OBJYDB_RESPONSE_TOO_LARGE/);
 await assert.rejects(client(async()=>new Response('not json')).request('test'),/OBJYDB_INVALID_RESPONSE/);
});
