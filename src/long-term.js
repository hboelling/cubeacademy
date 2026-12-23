import {required,isUnlocked} from './course.js';
export const DAY=86400000;
export const intervals=[1,3,7,14,30,60];
export const concepts=['position','target','prediction','practice'];
const ids=required.map(l=>l.id),keys=ids.flatMap(id=>concepts.map(c=>id+':'+c));
const count=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,1000000):0;
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<8640000000000000?n:0;
const variant=n=>Number.isInteger(n)&&n>=0&&n<12?n:null;
const blank=()=>({stage:0,dueAt:0,lastAt:0,lastVariant:null,correct:0,wrong:0,assisted:0,skipped:0,reviews:0,outcome:'neu'});
export const emptyLongTerm=()=>({version:1,items:{},days:{},exam:{started:0,passed:0,abandoned:0,trialStarted:0,trialPassed:0,trialAbandoned:0,bestMoves:0,lastPassedAt:0}});
export function cleanLongTerm(raw,legacy=null){
 const out=emptyLongTerm();
 if(raw?.version!==1){
  if(legacy){for(const id of ids){const t=legacy.training?.[id];if(t?.lastAt){out.items[id+':practice']={...blank(),dueAt:Math.max(1,time(t.lastAt)+DAY),outcome:'übernommen'};}
   for(const c of concepts.slice(0,3))if(Array.isArray(legacy.knowledge)&&legacy.knowledge.includes(id+':'+c))out.items[id+':'+c]={...blank(),dueAt:1,outcome:'übernommen'};}}
  return out;
 }
 for(const k of keys){const a=raw.items?.[k];if(!a||typeof a!=='object')continue;out.items[k]={stage:Math.min(intervals.length,count(a.stage)),dueAt:time(a.dueAt),lastAt:time(a.lastAt),lastVariant:variant(a.lastVariant),correct:count(a.correct),wrong:count(a.wrong),assisted:count(a.assisted),skipped:count(a.skipped),reviews:count(a.reviews),outcome:['neu','richtig','fällig','früh','falsch','geführt','übersprungen','übernommen','gleiche Variante'].includes(a.outcome)?a.outcome:'neu'};}
 for(const d of Object.keys(raw.days||{}).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).sort().slice(-366)){const a=raw.days[d];if(a&&typeof a==='object')out.days[d]={correct:count(a.correct),reviewed:count(a.reviewed),wrong:count(a.wrong),independent:count(a.independent)};}
 for(const k of Object.keys(out.exam))out.exam[k]=k==='lastPassedAt'?time(raw.exam?.[k]):count(raw.exam?.[k]);
 return out;
}
const plus=n=>Math.min(1000000,n+1);
export function reviewEvent(profile,id,event,now=Date.now()){
 const longTerm=cleanLongTerm(profile.longTerm,profile);
 if(!ids.includes(id)||event.demo||!['quiz','complete'].includes(event.kind))return longTerm;
 const key=event.kind==='quiz'?event.key:id+':practice';
 if(!keys.includes(key)||!key.startsWith(id+':')||event.kind==='quiz'&&key.endsWith(':practice'))return longTerm;
 const item=longTerm.items[key]??=blank(),v=variant(event.variant),wasDue=item.dueAt>0&&item.dueAt<=now;
 const d=longTerm.days[new Date(now).toISOString().slice(0,10)]??={correct:0,reviewed:0,wrong:0,independent:0};
 const good=event.kind==='quiz'?event.correct===true:event.independent===true;
 if(good){item.correct=plus(item.correct);d.correct=plus(d.correct);if(event.kind==='complete')d.independent=plus(d.independent);
  if(!item.stage&&(!item.dueAt||!wasDue&&item.correct===1&&item.outcome==='geführt')){item.stage=1;item.dueAt=now+DAY;item.outcome='richtig';}
  else if(wasDue&&v!==null&&(item.lastVariant===null||item.lastVariant!==v)){
   item.stage=Math.min(intervals.length,item.stage+1);item.reviews=plus(item.reviews);d.reviewed=plus(d.reviewed);item.dueAt=now+DAY*intervals[item.stage-1];item.outcome='fällig';
  }else if(wasDue){item.outcome='gleiche Variante';}
  else item.outcome='früh';
 }else{item.stage=0;item.dueAt=Math.max(1,now);if(event.skipped){item.skipped=plus(item.skipped);item.outcome='übersprungen';}else if(event.kind==='complete'){item.assisted=plus(item.assisted);item.outcome='geführt';item.dueAt=now+DAY;}else{item.wrong=plus(item.wrong);d.wrong=plus(d.wrong);item.outcome='falsch';}}
 // An early refresh does not replace the variant used for the last scheduled retrieval.
 if(!good||item.outcome!=='früh') {item.lastVariant=v;item.lastAt=now;}
 for(const date of Object.keys(longTerm.days).sort().slice(0,-366))delete longTerm.days[date];
 return longTerm;
}
export function examEvent(profile,{kind,trial=false,moves=0},now=Date.now()){
 const longTerm=cleanLongTerm(profile.longTerm,profile),e=longTerm.exam;
 const key=trial?({start:'trialStarted',complete:'trialPassed',abandon:'trialAbandoned'}[kind]):({start:'started',complete:'passed',abandon:'abandoned'}[kind]);
 if(!key)return profile;
 e[key]=plus(e[key]);if(kind==='complete'&&!trial&&moves>0){e.bestMoves=e.bestMoves?Math.min(e.bestMoves,count(moves)):count(moves);e.lastPassedAt=now;}
 return {...profile,longTerm};
}
export function reviewRows(profile,now=Date.now()){
 const lt=cleanLongTerm(profile.longTerm,profile);
 return required.map(l=>{const entries=concepts.map(c=>({concept:c,key:l.id+':'+c,...(lt.items[l.id+':'+c]||blank())}));const scheduled=entries.filter(a=>a.dueAt>0),due=scheduled.filter(a=>a.dueAt<=now);return {id:l.id,title:l.title,unlocked:isUnlocked(l.id,profile),entries,due,dueAt:scheduled.length?Math.min(...scheduled.map(a=>a.dueAt)):0,reviews:entries.reduce((s,a)=>s+a.reviews,0),retained:entries.filter(a=>a.stage>=3&&a.dueAt>now).length};});
}
export function longTermDashboard(profile,now=Date.now()){
 const lt=cleanLongTerm(profile.longTerm,profile),rows=reviewRows(profile,now),due=rows.filter(r=>r.unlocked).flatMap(r=>r.due.map(a=>({...a,id:r.id,title:r.title,kind:a.concept==='practice'?'practice':'understand'}))).filter(a=>a.kind!=='practice'||profile.completed.includes(a.id)).sort((a,b)=>(a.concept==='practice')-(b.concept==='practice')||a.dueAt-b.dueAt||a.key.localeCompare(b.key));
 const days=Array.from({length:14},(_,i)=>{const date=new Date(now-(13-i)*DAY).toISOString().slice(0,10);return {date,...(lt.days[date]||{correct:0,reviewed:0,wrong:0,independent:0})};});
 return {rows,due,days,reviewTotal:rows.reduce((s,r)=>s+r.reviews,0),retained:rows.reduce((s,r)=>s+r.retained,0),exam:lt.exam,nextDue:rows.filter(r=>r.unlocked&&r.dueAt>now).sort((a,b)=>a.dueAt-b.dueAt)[0]||null};
}
export const longTermBadges=[
 {id:'retention3',icon:'◷',title:'Wissen verankert',desc:'Drei fällige Wiederholungen mit einer anderen Variante bestanden.',earned:p=>longTermDashboard(p).reviewTotal>=3},
 {id:'retention10',icon:'◆',title:'Langzeit-Mentor',desc:'Zehn fällige Wiederholungen erfolgreich abgeschlossen.',earned:p=>longTermDashboard(p).reviewTotal>=10},
 {id:'strictExam',icon:'★',title:'V14 Würfelmeister',desc:'Die reguläre Abschlussprüfung ohne Hinweise, Automatik und Rückgängig bestanden.',earned:p=>cleanLongTerm(p.longTerm,p).exam.passed>0}
];
