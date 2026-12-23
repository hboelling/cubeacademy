/** Authoritative workshop transitions, common to guest and authenticated modes. */
import {required,isUnlocked} from './course.js';
import {validMove,applyMove} from './cube-rules.js';
import {errorRows} from './error-trainer.js';
import {WORKSHOP_PHASES,DEFAULT_CATEGORY,workshopTask,workshopVariants} from './workshop-catalog.js';

export const WORKSHOP_LIMIT=100;
const DAY=86400000,INTERVALS=[1,3,7,14,30];
const categories=['position','target','prediction','orientation','result','direction'];
const phaseList=Object.keys(WORKSHOP_PHASES);
const byLesson=id=>required.some(l=>l.id===id);
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>0&&v<8640000000000000?v:0;
const count=v=>Number.isSafeInteger(v)&&v>=0?Math.min(1000000,v):0;
const tier=v=>[0,1,2].includes(v)?v:0;
const blank=()=>({category:DEFAULT_CATEGORY,sourceAt:0,checked:false,mini:false,proofs:[],reviews:0,dueAt:0,wrong:0,helped:0,correct:0,support:0,lastAt:0,lastVariants:{}});
export const emptyWorkshop=()=>({version:1,items:{},active:null});
const mastered=item=>item.checked&&item.mini&&item.proofs.length===2;
function cleanItem(raw,lesson){
 const a=blank();if(!raw||typeof raw!=='object')return a;
 a.category=categories.includes(raw.category)?raw.category:DEFAULT_CATEGORY;
 a.sourceAt=count(raw.sourceAt);a.checked=raw.checked===true;a.mini=a.checked&&raw.mini===true;
 const variants=workshopVariants(lesson,'transfer',a.category);
 a.proofs=a.mini&&Array.isArray(raw.proofs)?[...new Set(raw.proofs.filter(v=>variants.includes(v)))].slice(0,2):[];
 a.reviews=mastered(a)?count(raw.reviews):0;a.dueAt=mastered(a)?time(raw.dueAt):0;
 for(const k of ['wrong','helped','correct'])a[k]=count(raw[k]);
 a.support=tier(raw.support);a.lastAt=time(raw.lastAt);
 for(const phase of phaseList){const v=raw.lastVariants?.[phase];if(Number.isInteger(v)&&workshopVariants(lesson,phase,a.category).includes(v))a.lastVariants[phase]=v;}
 return a;
}
export function replayWorkshop(a){
 if(!a||!byLesson(a.lesson)||!phaseList.includes(a.phase)||!categories.includes(a.category)||!workshopVariants(a.lesson,a.phase,a.category).includes(a.variant))return null;
 const task=workshopTask(a.lesson,a.phase,a.variant,a.category);
 if(a.phase==='check'){
  if(a.moves?.length||a.choice!==null&&!task.options.some(o=>o.id===a.choice))return null;
  return {task,state:task.initial,finished:a.choice!==null,success:a.choice===task.answer,limited:false};
 }
 if(a.choice!==null||!Array.isArray(a.moves)||a.moves.length>WORKSHOP_LIMIT)return null;
 let state=task.initial;
 for(const move of a.moves){if(!validMove(move)||task.met(state))return null;state=applyMove(state,move);}
 const success=task.met(state),limited=!success&&a.moves.length===WORKSHOP_LIMIT;
 return {task,state,success,limited,finished:success||limited};
}
export function cleanWorkshop(raw){
 const p=emptyWorkshop();if(raw?.version!==1)return p;
 for(const l of required)if(raw.items?.[l.id])p.items[l.id]=cleanItem(raw.items[l.id],l.id);
 const a=raw.active;
 if(a&&p.items[a.lesson]&&uuid(a.runId)&&Array.isArray(a.moves)&&a.moves.length<=WORKSHOP_LIMIT&&[0,1,2].includes(a.hint)){
  const copy={lesson:a.lesson,phase:a.phase,category:a.category,variant:a.variant,runId:a.runId,moves:[...a.moves],choice:a.choice,hint:a.hint};
  const replay=replayWorkshop(copy);
  if(replay&&copy.category===p.items[a.lesson].category)p.active=copy;
 }
 return p;
}
function sources(profile){
 const result={};
 for(const r of errorRows(profile)){
  const total=r.source.total+r.item.wrong;
  const s=result[r.lesson]??={total:0,groups:[]};s.total=count(s.total+total);
  if(total||r.open)s.groups.push({category:r.category,title:r.title,weight:r.open?1000000+total:total});
 }
 return result;
}
function rowFor(profile,l,index,p,source,now){
 const item=p.items[l.id]||blank(),s=source[l.id]||{total:0,groups:[]};
 const fresh=s.total>item.sourceAt,confirmed=mastered(item)&&!fresh,due=confirmed&&(!item.dueAt||item.dueAt<=now);
 const available=isUnlocked(l.id,profile)||index===0||required.slice(0,index).every(prior=>mastered(p.items[prior.id]||blank()));
 const phase=fresh||!item.checked?'check':!item.mini?'mini':!confirmed?'transfer':'review';
 const group=[...s.groups].sort((a,b)=>b.weight-a.weight)[0];
 const reason=fresh&&group?'Beobachtete Schwierigkeit: '+group.title+'.':due?'Deine Wiederholung ist fällig.':phase==='check'?'Zuerst klären wir, wie Steine und Zielplätze zusammenhängen.':phase==='mini'?'Setze das Verständnis in wenigen echten Drehungen um.':phase==='transfer'?'Zeige dein Können an einem neuen Würfelzustand.':'Schon gefestigt. Du kannst freiwillig wiederholen.';
 return {id:l.id,title:l.title,phase,available,confirmed,due,fresh,reason,category:fresh?group?.category||DEFAULT_CATEGORY:item.category,item,source:s.total};
}
export function workshopView(profile,now=Date.now()){
 const p=cleanWorkshop(profile.workshop),source=sources(profile),rows=required.map((l,i)=>rowFor(profile,l,i,p,source,now));
 const eligible=rows.filter(r=>r.available);
 const next=[...eligible].sort((a,b)=>Number(b.fresh)-Number(a.fresh)||Number(b.due)-Number(a.due)||Number(a.confirmed)-Number(b.confirmed)||Number(b.item.wrong>0&&!b.confirmed)-Number(a.item.wrong>0&&!a.confirmed)||required.findIndex(l=>l.id===a.id)-required.findIndex(l=>l.id===b.id))[0];
 return {rows,next,active:p.active,replay:replayWorkshop(p.active),confirmed:rows.filter(r=>r.confirmed).length,due:rows.filter(r=>r.due).length,helped:rows.reduce((n,r)=>n+r.item.helped,0)};
}
const fields=(input,keys)=>Object.keys(input).every(k=>keys.includes(k)||k==='revision'||k==='actionId');
function chooseVariant(row,item,phase){
 const variants=workshopVariants(row.id,phase,item.category),prior=item.lastVariants[phase]??(phase==='review'?item.lastVariants.transfer:phase==='transfer'?item.lastVariants.mini:phase==='mini'?item.lastVariants.check:undefined);
 const ordered=[...variants.filter(v=>v>prior),...variants.filter(v=>v<=prior)];
 const pool=ordered.length?ordered:variants;
 return pool.find(v=>v!==prior&&(phase!=='transfer'||!item.proofs.includes(v)))??pool.find(v=>v!==prior)??pool[0];
}
function settle(item,a,view,now){
 if(!view.finished)return;
 item.lastAt=time(now);item.lastVariants[a.phase]=a.variant;
 if(!view.success){item.wrong=count(item.wrong+1);item.support=Math.min(2,a.hint+1);}
 else if(a.hint){item.helped=count(item.helped+1);item.support=a.hint-1;}
 else{item.correct=count(item.correct+1);item.support=0;}
 // A supported success is practice, not evidence. A failed transfer returns to short practice.
 if(!view.success||a.hint){
  if(a.phase==='transfer'||a.phase==='review'){
   item.mini=false;item.proofs=[];item.dueAt=0;item.reviews=0;
  }
  return;
 }
 if(a.phase==='check')item.checked=true;
 if(a.phase==='mini')item.mini=true;
 if(a.phase==='transfer'){
  if(!item.proofs.includes(a.variant))item.proofs.push(a.variant);
  if(mastered(item)){item.reviews=0;item.dueAt=time(now)+DAY;}
 }
 if(a.phase==='review'){
  item.reviews=count(item.reviews+1);
  item.dueAt=time(now)+DAY*INTERVALS[Math.min(item.reviews,INTERVALS.length-1)];
 }
}
export function workshopAction(profile,input,now=Date.now(),makeId=()=>crypto.randomUUID()){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const p=cleanWorkshop(profile.workshop),a=p.active,replay=replayWorkshop(a);
 if(input.kind==='start'){
  if(!fields(input,['kind','lesson'])||a&&!replay?.finished)return null;
  const v=workshopView(profile,now),row=input.lesson===undefined?v.next:v.rows.find(r=>r.id===input.lesson);
  if(!row?.available)return null;
  const item=p.items[row.id]??=blank();
  if(row.fresh){
   item.category=row.category;item.sourceAt=row.source;item.checked=false;item.mini=false;item.proofs=[];item.dueAt=0;item.reviews=0;item.support=0;item.lastVariants={};
  }
  // Voluntary reviews are allowed but only due reviews extend the schedule.
  const variant=chooseVariant(row,item,row.phase),runId=makeId();
  if(!uuid(runId)||!workshopTask(row.id,row.phase,variant,item.category))return null;
  p.active={lesson:row.id,phase:row.phase,category:item.category,variant,runId,moves:[],choice:null,hint:item.support};
  return p;
 }
 if(!a||!replay||replay.finished||input.runId!==a.runId)return null;
 const item=p.items[a.lesson];
 if(input.kind==='stop'&&fields(input,['kind','runId'])){
  // Do not count stopping as a mistake, but a revealed hint cannot be erased by restarting.
  item.lastVariants[a.phase]=a.variant;item.support=Math.max(item.support,a.hint);p.active=null;return p;
 }
 if(input.kind==='hint'&&fields(input,['kind','runId'])&&a.hint<2){a.hint++;return p;}
 if(a.phase==='check'){
  if(input.kind!=='answer'||!fields(input,['kind','runId','choice'])||!replay.task.options.some(o=>o.id===input.choice))return null;
  a.choice=input.choice;
 }else{
  if(input.kind!=='turn'||!fields(input,['kind','runId','move'])||!validMove(input.move))return null;
  a.moves.push(input.move);
 }
 const v=replayWorkshop(a);if(!v)return null;
 if(v.finished){
  if(a.phase==='review'&&v.success&&!a.hint&&item.dueAt>now){item.correct=count(item.correct+1);item.lastAt=time(now);item.lastVariants.review=a.variant;item.support=0;}
  else settle(item,a,v,now);
 }
 return p;
}
export const workshopBadges=[
 {id:'workshopTechnique',icon:'◇',title:'Technik gefestigt',desc:'Eine Werkstatt-Technik mit zwei unterschiedlichen Aufgaben ohne Hinweise bestätigt.',earned:p=>Object.values(cleanWorkshop(p.workshop).items).some(mastered)},
 {id:'workshopAll',icon:'★',title:'Werkstatt-Profi',desc:'Alle acht Werkstatt-Techniken durch praktische Aufgaben bestätigt.',earned:p=>required.every(l=>mastered(cleanWorkshop(p.workshop).items[l.id]||blank()))}
];
