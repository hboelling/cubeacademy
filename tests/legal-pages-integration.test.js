import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from '../server.mjs';

test('Imprint and privacy served with and without .html, without login, with CSP and no external page requests',async t=>{
 const server=await createServer({config:{enabled:false}});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections?.();}));
 const base='http://127.0.0.1:'+server.address().port;
 for(const [path,title] of [['/impressum','Impressum'],['/impressum.html','Impressum'],['/datenschutz','Datenschutz'],['/datenschutz.html','Datenschutz']]){
  const r=await fetch(base+path);
  assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/html/);
  assert.match(r.headers.get('content-security-policy'),/script-src 'self'/);
  assert.equal(r.headers.get('x-content-type-options'),'nosniff');
  assert.equal(r.headers.get('cache-control'),'no-cache');
  const html=await r.text();assert.match(html,new RegExp('<h1>'+title+'</h1>'));
  assert.doesNotMatch(html,/<script\b|<iframe\b/);const css=html.match(/<link[^>]+href="(\/assets\/[^"]+\.css)"/)?.[1];assert.ok(css);
  const c=await fetch(base+css);assert.equal(c.status,200);assert.match(c.headers.get('content-type'),/text\/css/);
  const head=await fetch(base+path,{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
 }
 assert.equal((await fetch(base+'/datenschutz-fremd')).status,404);
 assert.equal((await fetch(base+'/impressum',{method:'POST'})).status,405);
});
