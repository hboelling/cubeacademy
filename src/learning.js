import {reviewEvent,reviewRows,cleanLongTerm} from './long-term.js';
import {coachEvent,cleanCoach} from './coach-profile.js';
import {required,lessonById,isUnlocked,variantsFor} from './course.js';
const DAY=86400000;
export const STAGES=['Noch offen','Entdecken','Verstehen','Anwenden','Selbstständig lösen','Beherrschen'];
const bounded=v=>Number.isSafeInteger(v)&&v>=0?Math.min(v,1000000):0;
export function cleanTraining(raw){
 const result={};
 for(const l of [...required,{id:'exam'}]){
  const t=raw?.[l.id];if(!t||typeof t!=='object')continue;
  const variants=a=>Array.isArray(a)?[...new Set(a.filter(v=>Number.isInteger(v)&&v>=0&&v<12))]:[];
  result[l.id]={seen:variants(t.seen),independent:variants(t.independent),guided:bounded(t.guided),attempts:bounded(t.attempts),turns:bounded(t.turns),undos:bounded(t.undos),hints:bounded(t.hints),quizMisses:bounded(t.quizMisses),quizCorrect:bounded(t.quizCorrect),lastAt:boundedTime(t.lastAt),dueAt:boundedTime(t.dueAt),reviews:bounded(t.reviews)};
 }
 return result;
}
const boundedTime=v=>Number.isSafeInteger(v)&&v>=0&&v<8640000000000000?v:0;
const blank=()=>({seen:[],independent:[],guided:0,attempts:0,turns:0,undos:0,hints:0,quizMisses:0,quizCorrect:0,lastAt:0,dueAt:0,reviews:0});
export function learningEvent(profile,id,event,now=Date.now()){
 if(!lessonById(id)||!isUnlocked(id,profile))return profile;
 const training=cleanTraining(profile.training),t=training[id]||blank();training[id]=t;const prior=cleanLongTerm(profile.longTerm,profile).items[id+':practice'];const longTerm=reviewEvent(profile,id,event,now);const wasDue=!!prior?.dueAt&&prior.dueAt<=now;
 if(event.kind==='start'){
  t.attempts=bounded(t.attempts+1);
  if(Number.isInteger(event.variant)&&event.variant>=0&&event.variant<12&&!t.seen.includes(event.variant))t.seen.push(event.variant);
 }
 if(event.kind==='turn')t.turns=bounded(t.turns+1);
 if(event.kind==='undo')t.undos=bounded(t.undos+1);
 if(event.kind==='hint')t.hints=bounded(t.hints+1);
 if(event.kind==='quiz')t[event.correct?'quizCorrect':'quizMisses']=bounded(t[event.correct?'quizCorrect':'quizMisses']+1);
 if(event.kind==='complete'&&!event.demo){
  if(event.independent){
   if(Number.isInteger(event.variant)&&event.variant>=0&&event.variant<12&&!t.independent.includes(event.variant))t.independent.push(event.variant);
   t.reviews=bounded(t.reviews+1);
   t.dueAt=now+DAY*[1,3,7,14,30][Math.min(4,t.reviews-1)];
  }else{t.guided=bounded(t.guided+1);t.dueAt=now+DAY;}
  t.lastAt=now;if(id!=='exam')t.dueAt=longTerm.items[id+':practice']?.dueAt||0;
 }
 return {...profile,training,longTerm,coach:coachEvent(profile,id,event,now,wasDue)};
}
export function competence(profile,id,now=Date.now()){
 const t=profile.training?.[id]||blank(),review=reviewRows(profile,now).find(r=>r.id===id),knowledge=(profile.knowledge||[]).filter(k=>k.startsWith(id+':')).length;
 const completed=profile.completed.includes(id),oldMaster=profile.mastered.includes(id),valid=id==='exam'?[0]:variantsFor(id);
 const independent=t.independent.filter(v=>valid.includes(v)).length;
 const evidence=independent>=2&&knowledge===3;
 let stage=evidence?5:oldMaster||independent?4:completed?3:knowledge===3?2:t.attempts||knowledge?1:0;
 // Stages describe the highest evidenced skill; knowledge is displayed separately.
 return {id,stage,label:STAGES[stage],percent:stage*20,knowledge,independent,variants:valid.length,due:review?review.due.length>0:!!t.dueAt&&t.dueAt<=now,dueAt:review?review.dueAt:t.dueAt,attempts:t.attempts,hints:t.hints,undos:t.undos,quizMisses:t.quizMisses,quizCorrect:t.quizCorrect,turns:t.turns};
}
export function selectVariant(profile,id,{independent=false,understanding=false,now=Date.now()}={},random=Math.random){
 const variants=variantsFor(id),t=profile.training?.[id]||blank();
 if(!independent&&!understanding)return 0;
 let pool=independent?variants.filter(v=>!t.independent.includes(v)):variants.filter(v=>v<4);
 if(!pool.length)pool=variants;
 const lt=cleanLongTerm(profile.longTerm,profile),scheduled=Object.entries(lt.items).filter(([k,a])=>k.startsWith(id+':')&&a.dueAt&&a.dueAt<=now&&(independent?k.endsWith(':practice'):!k.endsWith(':practice'))).sort((a,b)=>a[1].dueAt-b[1].dueAt);
 if(scheduled.length){const prior=scheduled[0][1].lastVariant;const different=pool.filter(v=>v!==prior);if(different.length)pool=different;else{const other=variants.filter(v=>v!==prior);if(other.length)pool=other;}}
 if(understanding){const misses=Object.entries(cleanCoach(profile.coach).concepts).filter(([k,q])=>k.startsWith(id+':')&&q.open).map(([,q])=>q.lastMissVariant);const alternatives=pool.filter(v=>!misses.includes(v));if(alternatives.length)pool=alternatives;}
 const unseen=pool.filter(v=>!t.seen.includes(v));if(unseen.length)pool=unseen;
 // Start with a simple rotation before more complex technique variants.
 const simple=pool.filter(v=>v<4);if(simple.length)pool=simple;
 return pool[Math.floor(Math.max(0,Math.min(.999999,random()))*pool.length)];
}
export function recommendation(profile,now=Date.now()){
 const rows=required.filter(l=>isUnlocked(l.id,profile)).map(l=>({...competence(profile,l.id,now),title:l.title}));
 const due=rows.filter(r=>r.due).sort((a,b)=>a.dueAt-b.dueAt)[0];
 const next=due||rows.find(r=>r.stage<5);
 if(!next)return {id:'exam',title:'Abschlussprüfung',kind:'exam',reason:'Alle acht Techniken sind anhand verschiedener Aufgaben nachgewiesen.'};
 const kind=!profile.completed.includes(next.id)?'learn':next.knowledge<3?'understand':'practice';
 return {...next,kind,reason:due?'Diese Technik ist zur Wiederholung fällig.':kind==='learn'?'Lerne die Technik Schritt für Schritt.':kind==='understand'?'Überprüfe dein Verständnis von Position, Zielplatz und Drehung.':'Löse eine weitere Variante ohne Hilfen.'};
}
