import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export async function smoke(base,{requireAccount=false,requireBeta=false,transport=fetch}={}){
 const u=new URL(base);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('INVALID_SMOKE_ORIGIN');
 const get=path=>transport(new URL(path,u),{redirect:'error',signal:AbortSignal.timeout(15000),cache:'no-store'});
 const [health,ready,page,account]=await Promise.all([get('/healthz'),get('/readyz'),get('/'),get('/api/v1/account')]);
 if(!health.ok||(await health.json()).state!=='ok')throw Error('HEALTH_FAILED');
 if(!ready.ok)throw Error('READINESS_FAILED');const state=await ready.json();
 if(state.state!=='ready'||requireAccount&&state.mode!=='account')throw Error('READINESS_MODE_MISMATCH');
 if(!page.ok||!page.headers.get('content-type')?.includes('text/html'))throw Error('HTML_FAILED');
 if(page.headers.get('x-content-type-options')!=='nosniff'||!page.headers.get('content-security-policy')||page.headers.get('x-frame-options')!=='DENY'||!page.headers.get('x-request-id')||u.protocol==='https:'&&!page.headers.get('strict-transport-security'))throw Error('HEADERS_FAILED');
 const html=await page.text(),assets=[...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m=>m[1]))];
 if(!assets.some(a=>a.endsWith('.js'))||!assets.some(a=>a.endsWith('.css')))throw Error('ASSETS_MISSING');
 for(const asset of assets){const response=await get(asset);if(!response.ok||!(await response.arrayBuffer()).byteLength)throw Error('ASSET_FAILED');}
 for(const path of ['/impressum.html','/datenschutz.html']){const r=await get(path);if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))throw Error('LEGAL_PAGE_FAILED');await r.body?.cancel();}
 const adminPage=await get('/admin');if(!adminPage.ok||!adminPage.headers.get('content-type')?.includes('text/html'))throw Error('ADMIN_PAGE_FAILED');await adminPage.body?.cancel();
 const adminApi=await get('/api/v1/admin/status');if(![401,503].includes(adminApi.status))throw Error('ADMIN_API_EXPOSED');await adminApi.body?.cancel();
 const ops=await get('/metrics');if(ops.status!==404)throw Error('METRICS_EXPOSED');await ops.body?.cancel();
 if(!account.ok)throw Error('ACCOUNT_ENDPOINT_FAILED');const profile=await account.json();
 if(profile.account!==null||profile.enabled!==(state.mode==='account'))throw Error('ACCOUNT_MODE_MISMATCH');
 if(requireBeta&&(!profile.enabled||profile.betaClosed!==true))throw Error('CLOSED_BETA_REQUIRED');
 return {state:'ok',mode:state.mode,assets:assets.length,securityHeaders:'ok'};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{const arg=process.argv.slice(2).find(a=>!a.startsWith('--'))||'http://127.0.0.1:3000';console.log(JSON.stringify(await smoke(arg,{requireAccount:process.argv.includes('--require-account'),requireBeta:process.argv.includes('--require-beta')}),null,2));}
 catch(e){console.error('Smoke-Test fehlgeschlagen:',/^[A-Z0-9_]+$/.test(e.message||'')?e.message:'CHECK_FAILED');process.exitCode=1;}
}
