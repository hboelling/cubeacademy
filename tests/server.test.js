import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createServer } from '../server.mjs';

test('Production server: HTML, actual assets, HEAD, health, methods and traversal', async t => {
  const server = await createServer();
  await new Promise((ok,fail) => { server.once('error',fail);server.listen(0,'127.0.0.1',ok); });
  t.after(() => new Promise(ok => {server.close(ok);server.closeAllConnections?.();}));
  const base = 'http://127.0.0.1:' + server.address().port;
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  const html = await page.text();
  assert.match(html, /Cube Academy/);
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m=>m[1]);
  assert.ok(assets.length >= 2);
  for (const asset of assets) {
    const response = await fetch(base+asset);
    assert.equal(response.status, 200);
    assert.ok(response.headers.get('cache-control').includes('immutable'));
    assert.ok((await response.arrayBuffer()).byteLength > 0);
    const head = await fetch(base+asset,{method:'HEAD'});
    assert.equal(head.status,200);
    assert.equal((await head.arrayBuffer()).byteLength,0);
  }
  assert.deepEqual(await (await fetch(base+'/healthz')).json(),{state:'ok'});
  assert.equal((await fetch(base+'/package.json')).status,404);
  assert.equal((await fetch(base+'/missing.js')).status,404);
  assert.equal((await fetch(base,{method:'POST'})).status,405);
  const raw = path => new Promise((ok,fail) => {
    http.get({hostname:'127.0.0.1',port:server.address().port,path},res=>{res.resume();ok(res.statusCode);}).on('error',fail);
  });
  assert.equal(await raw('/%2e%2e/package.json'),400);
  assert.equal(await raw('/%5cpackage.json'),400);
  assert.equal(await raw('/%bogus'),400);
});
