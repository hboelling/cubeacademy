import {AdminService,adminSettings,validateAdminSchema} from './admin.mjs';
import {closedBeta} from './beta-access.mjs';
import {BetaInvites} from './beta-invites.mjs';
import {PrivacyService,isAccountAdmin} from './privacy.mjs';
import {pilotReport,isPilotAdmin} from './pilot-report.mjs';
import {PhysicalService} from './physical.mjs';
import {createRateLimiter,peerAddress,readinessCheck} from './operational.mjs';
import {ApiError,fail} from './errors.mjs';
import {AuthService,cookieRaw,sessionCookie,digest} from './auth.mjs';
import {DuelService} from './duel.mjs';
import {streamDuel} from './duel-stream.mjs';
import {CompetitionService} from './competition.mjs';
import {GameService} from './game.mjs';
import {ObjyClient,ObjyError} from './objy.mjs';
import {createMailer} from './mail.mjs';
const PREFIX='/api/v1/';
async function body(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))fail(415,'JSON_REQUIRED');
 const declared=Number(req.headers['content-length']||0);if(declared>16384)fail(413,'BODY_TOO_LARGE');
 const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>16384)fail(413,'BODY_TOO_LARGE');chunks.push(chunk);}
 try{const x=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!x||typeof x!=='object'||Array.isArray(x))fail(400,'INVALID_JSON');return x;}catch{fail(400,'INVALID_JSON');}
}
export async function buildApi(config,{db,mailer,monitor,drain}={}){
 if(!config.enabled){const handler=async(req,res,path)=>{
  if(!path.startsWith(PREFIX))return false;
  res.writeHead(path==='/api/v1/account'&&req.method==='GET'?200:503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(path==='/api/v1/account'?{enabled:false,account:null}:{error:'OBJYDB_NOT_CONFIGURED'}));return true;
 };handler.ready=readinessCheck(null);handler.close=()=>{};return handler;}
 // Admissions change at runtime; never write them into the caller's configuration.
 if(config.beta)config={...config,beta:{...config.beta}};
 db??=new ObjyClient({...config,monitor});mailer??=await createMailer(config,process.env,monitor);
 const probe=await db.read('academyConfig','academy-v1');
 if(!probe||probe.data.schemaVersion!==1)throw Error('DATABASE_NOT_INITIALIZED: npm run db:init');
 const invites=new BetaInvites(db,config);
 const auth=new AuthService(db,mailer,config),game=new GameService(db),duel=new DuelService(db),competition=new CompetitionService(db),physical=new PhysicalService(db),privacy=new PrivacyService(db,config);
 const admin=config.adminCenter?.enabled?new AdminService(db,config,monitor,{mailer,invites}):null;
 if(admin)await validateAdminSchema(db);
 await invites.load();
 const limit=createRateLimiter();const handler=async(req,res,path)=>{
  if(!path.startsWith(PREFIX))return false;
  const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));return true;};
  try{
   if(!['GET','POST'].includes(req.method))fail(405,'METHOD_NOT_ALLOWED');
   const ip=peerAddress(req,config.trustLocalProxy);limit('api:'+ip,1200);
   if(path==='/api/v1/account')limit('account:'+ip,180);
   const raw=cookieRaw(req);
   if(req.method==='GET'){
    const session=await auth.session(raw);
    if(path==='/api/v1/admin/status'){if(!session)fail(401,'LOGIN_REQUIRED');if(!admin)fail(403,'FORBIDDEN');limit('adminStatus:'+session.player._id,60);return json(200,await admin.status(session));}
    if(path==='/api/v1/privacy/settings'){if(!session)fail(401,'LOGIN_REQUIRED');limit('privacyRead:'+session.player._id,30);return json(200,await privacy.settings(session));}
    if(path==='/api/v1/duel/state'||path==='/api/v1/duel/events'){
     if(!session)fail(401,'LOGIN_REQUIRED');
     const code=new URL(req.url,'http://local').searchParams.get('code');
     limit('duelRead:'+session.player._id,120);
     if(path.endsWith('/events'))return await streamDuel({req,res,auth,duel,raw,session,code,drain,monitor});
     return json(200,await duel.get(session.player,code));
    }
    if(path==='/api/v1/competition/overview'||path==='/api/v1/competition/event'){
     if(!session)fail(401,'LOGIN_REQUIRED');
     limit('competitionRead:'+session.player._id,120);
     const params=new URL(req.url,'http://local').searchParams;
     return json(200,path.endsWith('/overview')?await competition.overview(session.player,params.get('previous')==='1'):await competition.event(session.player,params.get('kind'),params.get('eventId')));
    }
    if(path==='/api/v1/pilot/report'){if(admin)fail(403,'ADMIN_MFA_REQUIRED');if(!session)fail(401,'LOGIN_REQUIRED');if(!isPilotAdmin(config,session.player))fail(403,'FORBIDDEN');limit('pilotReport:'+session.player._id,4);return json(200,await pilotReport(db,config));}
    if(path==='/api/v1/physical'){if(!session)fail(401,'LOGIN_REQUIRED');limit('physicalRead:'+session.player._id,120);return json(200,await physical.get(session.player));}
    if(path!=='/api/v1/account')fail(404,'NOT_FOUND');
    if(!session)return json(200,{enabled:true,betaClosed:closedBeta(config),account:null});
    return json(200,{enabled:true,betaClosed:closedBeta(config),account:{...auth.publicPlayer(session.player),pilotAdmin:!admin&&isPilotAdmin(config,session.player),accountAdmin:!admin&&isAccountAdmin(config,session.player)},...await game.get(session.player)});
   }
   if(req.headers.origin!==config.origin)fail(403,'ORIGIN_REJECTED');
   if(path.startsWith('/api/v1/auth/'))limit('ip:'+ip,60);
   const input=await body(req);
   if(path.startsWith('/api/v1/auth/')){
    if(typeof input.email==='string'&&input.email.length<=254)limit('email:'+digest(input.email.trim().toLowerCase()),12);
    if(path==='/api/v1/auth/register'){limit('reg:'+ip,10);if(admin&&(await adminSettings(db)).registrationPaused===true)fail(503,'REGISTRATION_PAUSED');return json(202,await auth.register(input));}
    if(path==='/api/v1/auth/resend')return json(202,await auth.resend(input));
    if(path==='/api/v1/auth/confirm')return json(200,await auth.confirm(input));
    if(path==='/api/v1/auth/request-reset')return json(202,await auth.requestReset(input));
    if(path==='/api/v1/auth/reset')return json(200,await auth.reset(input));
    if(path==='/api/v1/auth/login'){const result=await auth.login(input);const data=await game.get(result.player);if(raw)await auth.logout(raw);
     res.setHeader('Set-Cookie',sessionCookie(result.raw,config.secure,config.sessionDays*86400));return json(200,{enabled:true,betaClosed:closedBeta(config),account:{...auth.publicPlayer(result.player),pilotAdmin:!admin&&isPilotAdmin(config,result.player),accountAdmin:!admin&&isAccountAdmin(config,result.player)},...data});}
    if(path==='/api/v1/auth/logout'){await auth.logout(raw);res.setHeader('Set-Cookie',sessionCookie('',config.secure,0));return json(200,{ok:true});}
    fail(404,'NOT_FOUND');
   }
   const session=await auth.session(raw);if(!session)fail(401,'LOGIN_REQUIRED');
   limit('game:'+session.player._id,600);
   if(path.startsWith('/api/v1/admin/')){
    if(!admin)fail(403,'FORBIDDEN');
    const action=path.slice('/api/v1/admin/'.length);
    const routes={unlock:'unlock',lock:'lock',dashboard:'dashboard',players:'players','player-state':'playerState','revoke-sessions':'revokeSessions',events:'events','event-state':'eventState',settings:'settings','settings-update':'updateSettings',audit:'auditPage',learning:'learning',invites:'inviteList',invite:'invite','invite-revoke':'revokeInvite'};
    if(!Object.hasOwn(routes,action))fail(404,'NOT_FOUND');
    limit('admin:'+session.player._id,60);
    if(['unlock','player-state','revoke-sessions','event-state','settings-update','invite','invite-revoke'].includes(action))limit('adminPassword:'+session.player._id,6);
    if(action==='learning')limit('adminLearning:'+session.player._id,4);
    return json(200,await admin[routes[action]](session,input));
   }
   if(path.startsWith('/api/v1/privacy/')){
    const action=path.slice('/api/v1/privacy/'.length);
    const routes={profile:'profile',password:'password',revoke:'revoke','revoke-all':'revokeAll',delete:'requestDeletion',export:'export','admin-lookup':'adminLookup','admin-state':'adminState'};
    if(!Object.hasOwn(routes,action))fail(404,'NOT_FOUND');
    if(admin&&['admin-lookup','admin-state'].includes(action))fail(403,'ADMIN_MFA_REQUIRED');
    // Password-bearing actions share a single rate bucket across endpoints.
    limit('privacy:'+session.player._id,30);
    if(['password','revoke-all','delete','export','admin-state'].includes(action))limit('privacyPassword:'+session.player._id,6);
    if(action==='export')limit('privacyExport:'+session.player._id,2);
    const result=await privacy[routes[action]](session,input);
    if(result.signedOut)res.setHeader('Set-Cookie',sessionCookie('',config.secure,0));
    return json(action==='delete'?202:200,result);
   }
   if(path==='/api/v1/duel/create'){limit('duelCreate:'+session.player._id,8);return json(201,await duel.create(session.player,input));}
   if(path==='/api/v1/duel/join'){limit('duelJoin:'+session.player._id,30);return json(200,await duel.join(session.player,input));}
   if(path==='/api/v1/duel/turn')return json(200,await duel.turn(session.player,input));
   if(path==='/api/v1/duel/leave')return json(200,await duel.leave(session.player,input));
   if(path==='/api/v1/competition/start'){limit('competitionStart:'+session.player._id,30);return json(200,await competition.start(session.player,input));}
   if(path==='/api/v1/competition/turn')return json(200,await competition.turn(session.player,input));
   if(path==='/api/v1/competition/leave')return json(200,await competition.leave(session.player,input));
   if(path==='/api/v1/physical/start'){limit('physicalStart:'+session.player._id,30);return json(200,await physical.start(session.player,input));}
   if(path==='/api/v1/physical/check'){limit('physicalCheck:'+session.player._id,120);return json(200,await physical.check(session.player,input));}
   if(path==='/api/v1/physical/voice'){limit('physicalVoice:'+session.player._id,30);return json(200,await physical.voice(session.player,input));}
   if(path==='/api/v1/physical/step')return json(200,await physical.step(session.player,input));
   if(path==='/api/v1/game/experience'){limit('experience:'+session.player._id,20);return json(200,await game.experienceTrain(session.player,input));}
   if(path==='/api/v1/game/independence'){limit('independence:'+session.player._id,180);return json(200,await game.independenceTrain(session.player,input));}
   if(path==='/api/v1/game/autonomy-training'){limit('autonomy-training:'+session.player._id,600);return json(200,await game.autonomyTrain(session.player,input));}
   if(path==='/api/v1/game/solution-dialog'){limit('solution-dialog:'+session.player._id,600);return json(200,await game.solutionDialogTrain(session.player,input));}
   if(path==='/api/v1/game/review-training'){limit('review-training:'+session.player._id,600);return json(200,await game.reviewTrain(session.player,input));}
   if(path==='/api/v1/game/solution-analysis'){limit('solution-analysis:'+session.player._id,600);return json(200,await game.solutionAnalysisTrain(session.player,input));}
   if(path==='/api/v1/game/navigator'){limit('navigator:'+session.player._id,600);return json(200,await game.navigatorTrain(session.player,input));}
   if(path==='/api/v1/game/transfer-training'){limit('transfer-training:'+session.player._id,180);return json(200,await game.transferTrain(session.player,input));}
   if(path==='/api/v1/game/algorithm-training'){limit('algorithm-training:'+session.player._id,180);return json(200,await game.algorithmTrain(session.player,input));}
   if(path==='/api/v1/game/workshop'){limit('workshop:'+session.player._id,180);return json(200,await game.workshopTrain(session.player,input));}
   if(path==='/api/v1/game/beginner'){limit('beginner:'+session.player._id,180);return json(200,await game.beginnerTrain(session.player,input));}
   if(path==='/api/v1/game/planner'){limit('planner:'+session.player._id,60);return json(200,await game.plannerTrain(session.player,input));}
   if(path==='/api/v1/game/pll'){limit('pll:'+session.player._id,180);return json(200,await game.pllTrain(session.player,input));}
   if(path==='/api/v1/game/oll'){limit('oll:'+session.player._id,180);return json(200,await game.ollTrain(session.player,input));}
   if(path==='/api/v1/game/f2l'){limit('f2l:'+session.player._id,180);return json(200,await game.f2lTrain(session.player,input));}
   if(path==='/api/v1/game/methods'){limit('methods:'+session.player._id,180);return json(200,await game.methodTrain(session.player,input));}
   if(path==='/api/v1/game/error-trainer'){limit('errorTrainer:'+session.player._id,120);return json(200,await game.errorTrain(session.player,input));}
   if(path==='/api/v1/game/technique')return json(200,await game.techniqueTrain(session.player,input));
   if(path==='/api/v1/game/beta-feedback'){limit('betaFeedback:'+session.player._id,12);return json(200,await game.betaFeedback(session.player,input));}
   if(path==='/api/v1/game/pilot')return json(200,await game.pilotTrain(session.player,input));
   if(path==='/api/v1/game/journey')return json(200,await game.journeyTrain(session.player,input));
   if(path==='/api/v1/game/strategy')return json(200,await game.strategyTrain(session.player,input));
   if(path==='/api/v1/game/lab')return json(200,await game.labTrain(session.player,input));
   if(path==='/api/v1/game/speed')return json(200,await game.speedTrain(session.player,input));
   if(path==='/api/v1/game/intuition')return json(200,await game.intuitive(session.player,input));
   if(path==='/api/v1/game/start')return json(200,await game.start(session.player,input));
   if(path==='/api/v1/game/action')return json(200,await game.action(session.player,input));
   fail(404,'NOT_FOUND');
  }catch(error){
   if(error instanceof ApiError){if(error.status===429)res.setHeader('Retry-After','60');if(error.code==='AUTH_BUSY')res.setHeader('Retry-After','5');return json(error.status,{error:error.code});}
   if(error instanceof ObjyError){monitor?.fail(error.code);return json(503,{error:'DATABASE_UNAVAILABLE'});}
   monitor?.fail('INTERNAL_ERROR');return json(500,{error:'INTERNAL_ERROR'});
  }
 };handler.ready=readinessCheck(db);handler.close=()=>mailer.close?.();return handler;
}
