/** Bounded personal evidence, pure transitions, no client-provided scores or correctness. */
import {errorGroups,errorGroup,drillVariants,drillFor,oppositeGuidedTurn} from './error-catalog.js';
const MAX=1000000, XP=10;
const count=v=>Number.isSafeInteger(v)&&v>=0?Math.min(v,MAX):0;
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000?v:0;
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const blank=()=>({wrong:0,correct:0,assisted:0,variants:[],earned:false,everRecovered:false,lastVariant:null,lastAt:0,sourceAt:0,resolvedSource:0});
export const emptyErrorTrainer=()=>({version:1,direction:{},items:{},active:null});
export function cleanErrorTrainer(raw){
 const p=emptyErrorTrainer();if(raw?.version!==1)return p;
 for(const g of errorGroups){
  if(g.category==='direction'){const n=count(raw.direction?.[g.lesson]);if(n)p.direction[g.lesson]=n;}
  const item=raw.items?.[g.id];if(!item||typeof item!=='object')continue;
  const variants=drillVariants(g.id);
  p.items[g.id]={wrong:count(item.wrong),correct:count(item.correct),assisted:count(item.assisted),
   variants:Array.isArray(item.variants)?[...new Set(item.variants.filter(v=>variants.includes(v)))].slice(0,Math.min(2,count(item.correct))):[],
   lastVariant:variants.includes(item.lastVariant)?item.lastVariant:null,earned:item.earned===true&&count(item.correct)>=2,everRecovered:item.everRecovered===true&&item.earned===true&&count(item.correct)>=2,
   lastAt:time(item.lastAt),sourceAt:count(item.sourceAt),resolvedSource:Math.min(count(item.resolvedSource),count(item.sourceAt))};
 }
 const a=raw.active,task=a&&drillFor(a.group,a.variant);
 if(task&&uuid(a.runId)){
  p.active={group:task.group,variant:task.variant,runId:a.runId,hinted:a.hinted===true};
  if(task.options.some(o=>o.id===a.choice))p.active.choice=a.choice;
 }
 return p;
}
export function observedDirection(profile,context){
 if(!oppositeGuidedTurn(context))return profile;
 const trainer=cleanErrorTrainer(profile.errorTrainer);
 trainer.direction[context.lesson]=count((trainer.direction[context.lesson]||0)+1);
 return {...profile,errorTrainer:trainer};
}
function sourceEvidence(profile,g,trainer){
 const quizKey=g.lesson+':'+g.category,techKey=g.lesson+':'+(g.category==='prediction'?'position':g.category);
 const quiz=['position','target','prediction'].includes(g.category)?count(profile.coach?.concepts?.[quizKey]?.wrong):0;
 const lab=['prediction','orientation','result'].includes(g.category)?count(profile.technique?.items?.[techKey]?.wrong):0;
 const direction=g.category==='direction'?count(trainer.direction[g.lesson]):0;
 return {quiz,lab,direction,total:count(quiz+lab+direction)};
}
function rowFor(profile,g,trainer){
 const item=trainer.items[g.id]||blank(),source=sourceEvidence(profile,g,trainer),newMisses=Math.max(0,source.total-item.resolvedSource);
 const variants=source.total>item.sourceAt?[]:item.variants;
 const open=newMisses>0||item.wrong>0&&variants.length<2;
 const confirmed=variants.length>=2&&!open;
 const severity=newMisses+Math.min(item.wrong,20);
 return {...g,source,item,open,confirmed,variants,severity,state:open?'Übungsbedarf':confirmed?'Gefestigt':variants.length?'In Arbeit':'Noch offen'};
}
export function errorRows(profile){
 const p=cleanErrorTrainer(profile.errorTrainer);return errorGroups.map(g=>rowFor(profile,g,p));
}
export function recommendError(profile){
 const rows=errorRows(profile);
 return [...rows].sort((a,b)=>Number(b.open)-Number(a.open)||Number(a.confirmed)-Number(b.confirmed)||b.severity-a.severity||a.item.lastAt-b.item.lastAt)[0];
}
function chooseVariant(row){
 const all=drillVariants(row.id),preferred=[...all.filter(v=>v>=3),...all.filter(v=>v<3)];
 const offset=(preferred.indexOf(row.item.lastVariant)+1)%preferred.length;
 const cycle=[...preferred.slice(offset),...preferred.slice(0,offset)];
 return cycle.find(v=>v!==row.item.lastVariant&&!row.variants.includes(v))
  ??cycle.find(v=>v!==row.item.lastVariant)??cycle[0];
}
function exactFields(input,keys){return Object.keys(input).every(k=>keys.includes(k)||k==='revision'||k==='actionId');}
export function errorTrainerAction(profile,input,now=Date.now(),makeId=()=>crypto.randomUUID()){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const p=cleanErrorTrainer(profile.errorTrainer);
 if(input.kind==='start'){
  if(!exactFields(input,['kind','group'])||p.active&&p.active.choice===undefined)return null;
  const g=input.group===undefined?recommendError(profile):errorGroup(input.group);
  if(!g)return null;const row=rowFor(profile,g,p),item=p.items[g.id]??=blank();
  if(row.source.total>item.sourceAt){item.variants=[];item.sourceAt=row.source.total;}
  const variant=chooseVariant(row),runId=makeId();if(!uuid(runId)||!drillFor(g.id,variant))return null;
  p.active={group:g.id,variant,runId,hinted:false};return p;
 }
 const a=p.active;if(!a||input.runId!==a.runId)return null;
 const task=drillFor(a.group,a.variant),item=p.items[a.group];
 if(!task||!item||a.choice!==undefined)return null;
 if(input.kind==='hint'&&exactFields(input,['kind','runId'])){if(a.hinted)return null;a.hinted=true;return p;}
 if(input.kind==='abandon'&&exactFields(input,['kind','runId'])){p.active=null;return p;}
 if(input.kind!=='answer'||!exactFields(input,['kind','runId','choice'])||!task.options.some(o=>o.id===input.choice))return null;
 a.choice=input.choice;item.lastVariant=a.variant;item.lastAt=time(now);
 const total=sourceEvidence(profile,errorGroup(a.group),p).total;
 if(total>item.sourceAt){item.variants=[];item.sourceAt=total;}
 if(a.choice!==task.answer){item.wrong=count(item.wrong+1);item.variants=[];}
 else if(a.hinted){item.assisted=count(item.assisted+1);item.variants=[];}
 else{
  item.correct=count(item.correct+1);
  if(!item.variants.includes(a.variant))item.variants=[...item.variants,a.variant].slice(0,2);
  if(item.variants.length===2){item.earned=true;item.resolvedSource=item.sourceAt;if(item.sourceAt>0||item.wrong>0)item.everRecovered=true;}
 }
 return p;
}
export function errorTrainerXP(raw){return Object.values(cleanErrorTrainer(raw).items).filter(i=>i.earned).length*XP;}
export function errorTrainerStats(profile){
 const rows=errorRows(profile);
 return {open:rows.filter(r=>r.open).length,recovered:rows.filter(r=>r.confirmed&&(r.source.total>0||r.item.wrong>0)).length,confirmed:rows.filter(r=>r.confirmed).length,xp:errorTrainerXP(profile.errorTrainer),total:rows.length};
}
const pastRecoveries=p=>Object.values(cleanErrorTrainer(p.errorTrainer).items).filter(i=>i.everRecovered).length;
export const errorTrainerBadges=[
 {id:'errorRecovery',icon:'✓',title:'Fehler verstanden',desc:'Ein beobachteter Fehler wurde mit zwei unterschiedlichen Aufgaben ohne Hinweise korrigiert.',earned:p=>pastRecoveries(p)>=1},
 {id:'errorExplorer',icon:'◇',title:'Fehlerdetektiv',desc:'Drei Fehlerbereiche wurden mit unterschiedlichen Aufgaben gefestigt.',earned:p=>pastRecoveries(p)>=3}
];
