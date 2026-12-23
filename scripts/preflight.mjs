import {validateAdminSchema} from '../backend/admin.mjs';
import {readFile} from 'node:fs/promises';
import {collectBuildFiles} from './build-manifest.mjs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {loadLocalEnv,readConfig,assertRuntimeConfig} from '../backend/config.mjs';
import {ObjyClient} from '../backend/objy.mjs';
import {createMailer} from '../backend/mail.mjs';
export const supportedNode=version=>{const [major,minor]=version.split('.').map(Number);return major>=24||major===22&&minor>=12||major===20&&minor>=19;};
export async function inspectBuild(directory){
 const root=resolve(directory);
 // Enumerate the actual tree before reading the manifest or any referenced asset.
 // No symbolic links, special files, unlisted files or alias paths.
 const actual=await collectBuildFiles(root);
 const html=await readFile(resolve(root,'index.html'),'utf8');
 const assets=[...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m=>m[1]))];
 if(!assets.some(a=>a.endsWith('.js'))||!assets.some(a=>a.endsWith('.css')))throw Error('BUILD_ASSETS_MISSING');
 if(assets.some(a=>!Object.hasOwn(actual,a.slice(1))||actual[a.slice(1)].bytes<1))throw Error('BUILD_ASSET_INVALID');
 const manifest=JSON.parse(await readFile(resolve(root,'build-manifest.json'),'utf8'));
 if(manifest.version!==1||!manifest.files||typeof manifest.files!=='object'||Array.isArray(manifest.files)||!Object.hasOwn(manifest.files,'index.html')||assets.some(a=>!Object.hasOwn(manifest.files,a.slice(1))))throw Error('BUILD_MANIFEST_INVALID');
 if(Object.keys(manifest.files).length!==Object.keys(actual).length)throw Error('BUILD_INVENTORY_MISMATCH');
 for(const [rel,expected] of Object.entries(manifest.files)){
  if(!Object.hasOwn(actual,rel)||!expected||!Number.isSafeInteger(expected.bytes)||expected.bytes<0||typeof expected.sha256!=='string'||!/^[a-f0-9]{64}$/.test(expected.sha256))throw Error('BUILD_MANIFEST_INVALID');
  if(actual[rel].bytes!==expected.bytes||actual[rel].sha256!==expected.sha256)throw Error('BUILD_INTEGRITY_FAILED');
 }
 return assets.length;
}
export async function preflight({config,db,mailer,buildDirectory=resolve(dirname(fileURLToPath(import.meta.url)),'../dist'),version=process.versions.node}={}){
 if(!supportedNode(version))throw Error('UNSUPPORTED_NODE_VERSION');
 const assets=await inspectBuild(buildDirectory);const result={node:'ok',build:'ok',entryAssets:assets,mode:config.enabled?'account':'guest',database:'not-configured',smtp:'not-configured'};
 if(!config.enabled){if(config.production)throw Error('PRODUCTION_DATABASE_REQUIRED');return result;}
 db??=new ObjyClient(config);
 const probe=await db.read('academyConfig','academy-v1');if(!probe||probe.data.schemaVersion!==1)throw Error('DATABASE_NOT_INITIALIZED');
 if(config.adminCenter?.enabled)await validateAdminSchema(db);
 result.database='ok';mailer??=await createMailer(config);
 try{if(await mailer.verify()===false)throw Error('SMTP_VERIFY_FAILED');result.smtp='ok';}finally{mailer.close?.();}
 return result;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{loadLocalEnv();const config=readConfig();assertRuntimeConfig(config);if(config.production&&!['127.0.0.1','::1','localhost'].includes(process.env.HOST||'127.0.0.1'))throw Error('PRODUCTION_REQUIRES_LOOPBACK_HOST');if(process.argv.includes('--require-beta')&&config.beta?.mode!=='closed')throw Error('CLOSED_BETA_REQUIRED');if(process.argv.includes('--require-production')&&!config.production)throw Error('PRODUCTION_MODE_REQUIRED');if(!supportedNode(process.versions.node))throw Error('UNSUPPORTED_NODE_VERSION');const result=process.argv.includes('--build-only')?{node:'ok',build:'ok',entryAssets:await inspectBuild(resolve(dirname(fileURLToPath(import.meta.url)),'../dist')),mode:config.enabled?'account':'guest'}:await preflight({config});console.log(JSON.stringify(result,null,2));}
 catch(e){console.error('Preflight fehlgeschlagen:',/^[A-Z0-9_]+$/.test(e.code||e.message||'')?(e.code||e.message):'CHECK_FAILED');process.exitCode=1;}
}
