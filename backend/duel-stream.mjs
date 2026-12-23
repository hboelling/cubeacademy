import {fail} from './errors.mjs';
const streams=new Map(),MAX_STREAMS=100;
let total=0;
export async function streamDuel({req,res,auth,duel,raw,session,code,drain,monitor}){
 const initial=await duel.get(session.player,code),sid=session.session._id;
 if(res.destroyed||res.writableEnded)return true;
 if(drain?.draining)fail(503,'SERVER_DRAINING');
 if(total>=MAX_STREAMS||(streams.get(sid)||0)>=2)fail(429,'DUEL_STREAM_LIMIT');
 total++;streams.set(sid,(streams.get(sid)||0)+1);
 let closed=false,timer,revision=initial.revision,playerSignature=JSON.stringify(initial.players),authAt=Date.now(),started=authAt;
 const stop=()=>{res.end();cleanup();};
 const cleanup=()=>{if(closed)return;drain?.signal.removeEventListener('abort',stop);closed=true;clearTimeout(timer);total--;const n=(streams.get(sid)||1)-1;if(n)streams.set(sid,n);else streams.delete(sid);};
 res.on('close',cleanup);res.on('error',cleanup);drain?.signal.addEventListener('abort',stop,{once:true});
 res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no','Connection':'keep-alive'});
 res.flushHeaders();
 const send=(kind,data)=>{if(!closed&&!res.destroyed){if(res.writableLength>65536){res.end();cleanup();return;}res.write('event: '+kind+'\ndata: '+JSON.stringify(data)+'\n\n');}};
 send('snapshot',initial);
 const poll=async()=>{
  if(closed)return;
  const release=drain?.acquire();
  if(drain&&!release){if(drain.draining){stop();return;}timer=setTimeout(poll,1200);return;}
  try{
   if(Date.now()-started>10*60*1000){res.end();cleanup();return;}
   if(Date.now()-authAt>=15000){const current=await auth.session(raw);if(!current||current.player._id!==session.player._id){send('sessionEnded',{});res.end();cleanup();return;}session=current;authAt=Date.now();}
   const m=await duel.get(session.player,code);
   const signature=JSON.stringify(m.players);if(m.revision!==revision||signature!==playerSignature){revision=m.revision;playerSignature=signature;send('snapshot',m);}else send('clock',{serverNow:m.serverNow});
   if(['Beendet','Abgebrochen'].includes(m.state)){res.end();cleanup();return;}
  }catch{send('unavailable',{});res.end();cleanup();return;}finally{release?.();}
  if(!closed)timer=setTimeout(poll,700);
 };
 if(['Beendet','Abgebrochen'].includes(initial.state)){res.end();cleanup();return true;}
 timer=setTimeout(poll,700);return true;
}
