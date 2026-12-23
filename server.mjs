import http from 'node:http';
import fs from 'node:fs';
import { stat, realpath } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {loadLocalEnv,readConfig,assertRuntimeConfig,readOpsConfig} from './backend/config.mjs';
import {buildApi} from './backend/api.mjs';
import {HTTP_POLICY} from './security-policy.mjs';
import {inspectBuild} from './scripts/preflight.mjs';
import {createOpsMonitor,metricsAuthorized} from './backend/ops-monitor.mjs';
import {createDrain} from './backend/drain.mjs';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2'
};
const root = fileURLToPath(new URL('./dist/', import.meta.url));

export async function createServer({ directory = root, config = {enabled:false}, db, mailer, logger } = {}) {
  const dist = await realpath(directory);
  if (!(await stat(resolve(dist, 'index.html'))).isFile()) {
    throw new Error('Produktions-Build fehlt. Bitte npm ci und npm run build ausführen.');
  }

  if(config.production) await inspectBuild(dist);
  const ops=config.ops??readOpsConfig({},!!config.production);
  const monitor=createOpsMonitor({logging:ops.logging,logger});const drain=createDrain({limit:ops.maxInflight,monitor});
  const api=await buildApi(config,{db,mailer,monitor,drain});
  const server=http.createServer({requestTimeout:15000,headersTimeout:10000,keepAliveTimeout:5000,maxHeaderSize:16384},async (req, res) => {
    const rawPath=(req.url||'/').split('?')[0];
    monitor.begin(req,res,rawPath);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
    res.setHeader('Content-Security-Policy', HTTP_POLICY);
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    if(config.beta?.mode==='closed'||/^\/admin(?:[/.]|$)/.test(rawPath))res.setHeader('X-Robots-Tag','noindex, nofollow');
    if(config.secure)res.setHeader('Strict-Transport-Security','max-age=31536000');
    const reply = (code, msg, type = 'text/plain; charset=utf-8') => {
      res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : msg);
    };

    let release;
    try {
      // Do not normalize incoming traversal attempts into allowed URLs.
      if (!rawPath.startsWith('/') || rawPath.startsWith('//')) return reply(400, 'Bad Request');
      const path = decodeURIComponent(rawPath);
      if (path.includes('\\') || path.includes('\0') || path.split('/').some(s => s === '..' || s === '.')) {
        return reply(400, 'Bad Request');
      }
      if (path === '/metrics') {
        if(!metricsAuthorized(req,ops.metricsToken))return reply(404,'Not Found');
        if(!['GET','HEAD'].includes(req.method))return reply(405,'Method Not Allowed');
        return reply(200,monitor.render(),'text/plain; version=0.0.4; charset=utf-8');
      }
      if (['/healthz','/readyz'].includes(path)) {
        if(!['GET','HEAD'].includes(req.method))return reply(405,'Method Not Allowed');
        if(path==='/healthz')return reply(200,'{"state":"ok"}','application/json; charset=utf-8');
        if(drain.draining)return reply(503,JSON.stringify({state:'unavailable',mode:config.enabled?'account':'guest'}),'application/json; charset=utf-8');
        const state=await api.ready();return reply(state.state==='ready'?200:503,JSON.stringify(state),'application/json; charset=utf-8');
      }
      // Enforce canonical public Host at the application in production, including proxy requests.
      if(config.production&&req.headers.host!==new URL(config.origin).host)return reply(421,'Misdirected Request');
      release=drain.acquire();
      if(!release){monitor.reject();res.setHeader('Retry-After','5');return reply(503,JSON.stringify({error:drain.draining?'SERVER_DRAINING':'SERVER_BUSY'}),'application/json; charset=utf-8');}
      if (await api(req,res,path)) return;
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD');
        return reply(405, 'Method Not Allowed');
      }
      const relative = path === '/' ? 'index.html' : ['/admin','/admin/'].includes(path)?'admin.html': path === '/impressum' ? 'impressum.html' : path === '/datenschutz' ? 'datenschutz.html' : path.slice(1);
      const target = resolve(dist, relative);
      if (!target.startsWith(dist + sep)) return reply(403, 'Forbidden');
      if (!Object.hasOwn(mimeTypes, extname(target))) return reply(404, 'Not Found');

      let filename, info;
      try {
        filename = await realpath(target);
        if (!filename.startsWith(dist + sep)) return reply(403, 'Forbidden');
        info = await stat(filename);
        if (!info.isFile()) return reply(404, 'Not Found');
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return reply(404, 'Not Found');
        throw error;
      }

      const cache = /^assets\/[\w.-]+-[\w-]{8,}\.[\w]+$/.test(relative)
        ? 'public, max-age=31536000, immutable' : 'no-cache';
      res.writeHead(200, {
        'Content-Type': mimeTypes[extname(target)],
        'Content-Length': info.size,
        'Cache-Control': cache
      });
      if (req.method === 'HEAD') return res.end();
      await pipeline(fs.createReadStream(filename), res);
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      if (error instanceof URIError) return reply(400, 'Bad Request');
      monitor.fail('HTTP_REQUEST_FAILED');
      return reply(500, 'Internal Server Error');
    }finally{release?.();}
  });
  server.maxHeadersCount=100;
  server.maxConnections=ops.maxConnections;
  server.maxRequestsPerSocket=1000;
  let shutdownPromise;
  server.shutdown=()=>{
   if(shutdownPromise)return shutdownPromise;
   drain.begin();
   monitor.event('shutdown_started');
   const closed=new Promise(resolve=>server.close(error=>resolve(!error||error.code==='ERR_SERVER_NOT_RUNNING')));
   server.closeIdleConnections?.();
   shutdownPromise=(async()=>{
    let timer;const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(false),ops.drainMs);});
    const clean=await Promise.race([Promise.all([closed,drain.wait()]).then(([ok])=>ok),timeout]);
    clearTimeout(timer);
    if(!clean)server.closeAllConnections?.();
    api.close?.();monitor.event(clean?'shutdown_complete':'shutdown_timeout');
    return clean;
   })();
   return shutdownPromise;
  };
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  loadLocalEnv();
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('PORT muss eine ganze Zahl zwischen 1 und 65535 sein.');
    process.exitCode = 1;
  } else {
    try {
      const config=readConfig();assertRuntimeConfig(config);if(process.argv.includes('--require-beta')&&config.beta?.mode!=='closed')throw Error('CLOSED_BETA_REQUIRED');if(process.argv.includes('--require-production')&&!config.production)throw Error('PRODUCTION_MODE_REQUIRED');
      if(config.production&&!['127.0.0.1','::1','localhost'].includes(host))throw Error('PRODUCTION_REQUIRES_LOOPBACK_HOST');
      const server = await createServer({config});
      server.requestTimeout = 15000;
      server.headersTimeout = 10000;
      server.keepAliveTimeout = 5000;
      server.on('error', error => {
        console.error('Serverfehler:', /^[A-Z0-9_]+$/.test(error.code||'')?error.code:'SERVER_ERROR');
        process.exitCode = 1;
      });
      server.listen(port, host, () => console.log('Cube Academy: http://' + host + ':' + port));
      let stopping=false;
      const shutdown=async()=>{if(stopping)return;stopping=true;try{const clean=await server.shutdown();if(!clean){console.error('SHUTDOWN_TIMEOUT');process.exit(1);}}catch{process.exit(1);}};
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    } catch (error) {
      console.error(/^[A-Z0-9_]+$/.test(error.message||'')?error.message:'STARTUP_FAILED');
      process.exitCode = 1;
    }
  }
}
