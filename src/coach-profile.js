// Bounded, versioned coach evidence. Both browser guests and the authoritative server use this reducer.
import {required} from './course.js';
const ids=required.map(l=>l.id), concepts=['position','target','prediction'];
const keys=ids.flatMap(id=>concepts.map(c=>id+':'+c));
const count=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,1000000):0;
const variant=v=>Number.isInteger(v)&&v>=0&&v<12?v:null;
const list=(v,allowed)=>Array.isArray(v)?[...new Set(v.filter(x=>allowed.includes(x)))]:[];
export const utcDay=now=>new Date(now).toISOString().slice(0,10);
export const emptyCoach=()=>({version:1,concepts:{},supportPending:[],supportRecovered:[],reviewed:[],daily:{},goalDays:0});
export function cleanCoach(raw){
 const c=emptyCoach();if(raw?.version!==1)return c;
 for(const k of keys){const q=raw.concepts?.[k];if(!q||typeof q!=='object')continue;c.concepts[k]={wrong:count(q.wrong),skipped:count(q.skipped),correct:count(q.correct),open:q.open===true,lastMissVariant:variant(q.lastMissVariant),recovered:q.recovered===true};}
 for(const f of ['supportPending','supportRecovered','reviewed'])c[f]=list(raw[f],ids);
 const dates=Object.keys(raw.daily||{}).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).sort().slice(-366);
 for(const d of dates){const v=raw.daily[d];if(!v||typeof v!=='object')continue;c.daily[d]={knowledge:list(v.knowledge,keys),solved:list(v.solved,[...ids,'exam']),independent:list(v.independent,[...ids,'exam']),counted:v.counted===true};}
 c.goalDays=count(raw.goalDays);return c;
}
export function coachEvent(profile,id,event,now=Date.now(),wasDue=false){
 const c=cleanCoach(profile.coach);
 if(![...ids,'exam'].includes(id)||event.demo)return c;
 if(event.kind==='hint'&&ids.includes(id)&&!c.supportPending.includes(id))c.supportPending.push(id);
 let daily=null;
 const getDay=()=>daily??=(c.daily[utcDay(now)]??={knowledge:[],solved:[],independent:[],counted:false});
 if(event.kind==='quiz'&&keys.includes(event.key)&&event.key.startsWith(id+':')){
  const q=c.concepts[event.key]??={wrong:0,skipped:0,correct:0,open:false,lastMissVariant:null,recovered:false};
  if(event.correct){q.correct=count(q.correct+1);if(q.open&&q.lastMissVariant!==null&&variant(event.variant)!==null&&variant(event.variant)!==q.lastMissVariant){q.open=false;q.recovered=true;}const d=getDay();if(!d.knowledge.includes(event.key))d.knowledge.push(event.key);}
  else if(event.skipped){q.skipped=count(q.skipped+1);}
  else{q.wrong=count(q.wrong+1);q.open=true;q.lastMissVariant=variant(event.variant);}
 }
 if(event.kind==='complete'){
  const d=getDay();if(!d.solved.includes(id))d.solved.push(id);
  if(event.independent){if(!d.independent.includes(id))d.independent.push(id);
   if(c.supportPending.includes(id)){c.supportPending=c.supportPending.filter(x=>x!==id);if(!c.supportRecovered.includes(id))c.supportRecovered.push(id);}
   if(wasDue&&ids.includes(id)&&!c.reviewed.includes(id))c.reviewed.push(id);
  }
 }
 if(daily&&!daily.counted&&daily.knowledge.length&&daily.solved.length){daily.counted=true;c.goalDays=count(c.goalDays+1);}
 for(const d of Object.keys(c.daily).sort().slice(0,-366))delete c.daily[d];
 return c;
}
export const conceptInfo={
 position:{title:'Aktuelle Position erkennen',advice:'Drehe die Ansicht, nicht die Ebene. Benenne die zwei oder drei Mittelfarben, zwischen denen der markierte Stein gerade sitzt.'},
 target:{title:'Zielplatz bestimmen',advice:'Lies die Farben des Steins. Suche genau die Mittelfarben, die zu diesen Farben gehören. Die Orientierung kommt erst danach.'},
 prediction:{title:'Drehung vorausdenken',advice:'Schau direkt auf die zu drehende Fläche. Sage voraus, wohin der Stein wandert, bevor du den Zug ausführst.'}
};
