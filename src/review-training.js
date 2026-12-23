/** V37: observed weaknesses, paired retrieval/transfer and spaced review.
 * Schedule is derived from bounded replayable records, never client claims. */
import {applyMove,validMove} from './cube-rules.js';
import {analysisSources,analyzeNavigatorRun,analyzeCase,cleanSource,cleanSolutionAnalysis,replayAnalysisAttempt,practiceGoal} from './solution-analysis.js';
import {TRANSFER_TRACKS,goalOrder,transferMet,tasksFor,transferTask} from './transfer-catalog.js';
import {cleanTransferTraining} from './transfer-training.js';

export const REVIEW_DAYS=Object.freeze([1,3,7,14,30]);
export const REVIEW_DAY=86400000;
export const REVIEW_LIMIT=Object.freeze({cycles:6,turns:480,events:481});
const keys=Object.keys(TRANSFER_TRACKS).flatMap(t=>goalOrder(t).map(g=>t+':'+g));
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>0&&v<8640000000000000-60*REVIEW_DAY?v:0;
const fields=(x,allowed)=>Object.keys(x).every(k=>allowed.includes(k)||k==='revision'||k==='actionId');
const keyOf=c=>c.track+':'+c.target;
const states=['Aktiv','Bestanden','Abgebrochen','Limit'];
export const emptyReviewTraining=()=>({version:1,items:{},active:null});
const exampleTask=tasksFor('beginner','cross')[0];
const exampleSource=()=>({sourceId:'00000000-0000-4000-8000-000000000000',index:0,track:'beginner',target:'cross',initial:exampleTask.initial,moves:['R',"R'"],hints:0,compares:0});
const blank=(source)=>({source,cycles:[],used:[]});
const context=(row,attempt)=>({...row.source,initial:attempt.taskId?transferTask(attempt.taskId)?.initial:row.source.initial});
const validVariant=(row,id)=>{
 const t=transferTask(id);return !!t&&t.track===row.source.track&&t.goal===row.source.target&&t.initial!==row.source.initial&&practiceGoal(context(row,{taskId:id}),t.target);
};
export function replayReviewAttempt(row,a){
 if(!a||!uuid(a.runId)||!states.includes(a.state)||!time(a.startedAt)||
  !Array.isArray(a.events)||a.events.length>REVIEW_LIMIT.events||!['source','transfer'].includes(a.phase)||
  (a.phase==='source'?a.taskId!==null||a.fresh!==false:!validVariant(row,a.taskId)||typeof a.fresh!=='boolean'))return null;
 const c=context(row,a);let state=c.initial,moves=0,help=false,done=false;
 for(const e of a.events){
  if(done||moves>=REVIEW_LIMIT.turns)return null;
  if(e==='hint'){if(help)return null;help=true;}
  else if(validMove(e)){state=applyMove(state,e);moves++;done=practiceGoal(c,state);}
  else return null;
 }
 const limited=!done&&moves===REVIEW_LIMIT.turns;
 return {state,initial:c.initial,moves,help,done,limited,independent:done&&!help,
  lost:goalOrder(c.track).filter(g=>transferMet(g,c.initial)&&!transferMet(g,state))};
}
function cleanAttempt(row,a,phase,active=false){
 if(!a||a.phase!==phase)return null;
 const v=replayReviewAttempt(row,a);
 if(!v||v.done!==(a.state==='Bestanden')||v.limited!==(a.state==='Limit')||
  (active?a.state!=='Aktiv'||a.finishedAt!==0:a.state==='Aktiv'||!time(a.finishedAt)||a.finishedAt<a.startedAt))return null;
 return {runId:a.runId,phase,taskId:a.taskId,fresh:a.fresh,events:[...a.events],state:a.state,startedAt:a.startedAt,finishedAt:a.finishedAt};
}
function cleanRow(raw,key){
 const source=key==='example'?exampleSource():cleanSource(raw?.source);
 if(!source||key!=='example'&&keyOf(source)!==key)return null;
 const row=blank(source),ids=new Set(),fresh=new Set();
 const validIds=tasksFor(source.track,source.target).filter(t=>validVariant(row,t.id)).map(t=>t.id);
 row.used=Array.isArray(raw?.used)?[...new Set(raw.used.slice(0,validIds.length*2).filter(id=>validIds.includes(id)))]:[];
 let previous=0;
 if(Array.isArray(raw?.cycles))for(const rawCycle of raw.cycles.slice(-REVIEW_LIMIT.cycles)){
  const s=cleanAttempt(row,rawCycle?.source,'source');if(!s||ids.has(s.runId)||s.startedAt<previous||s.startedAt<reviewSchedule(row,s.startedAt).dueAt)continue;
  const independent=replayReviewAttempt(row,s).independent;
  const t=rawCycle.transfer==null?null:cleanAttempt(row,rawCycle.transfer,'transfer');
  if(rawCycle.transfer!=null&&(!t||!independent||ids.has(t.runId)||t.runId===s.runId||t.startedAt<s.finishedAt||!row.used.includes(t.taskId)||t.fresh&&fresh.has(t.taskId)))continue;
  if(row.cycles.at(-1)&&pending(row,row.cycles.at(-1)))break;
  ids.add(s.runId);if(t){ids.add(t.runId);if(t.fresh)fresh.add(t.taskId);}
  row.cycles.push({source:s,transfer:t});previous=(t||s).finishedAt;
 }
 return row;
}
const pending=(row,cycle)=>!!cycle&&!cycle.transfer&&replayReviewAttempt(row,cycle.source).independent;
export function cleanReviewTraining(raw){
 const p=emptyReviewTraining();if(raw?.version!==1)return p;
 for(const key of [...keys,'example'])if(Object.hasOwn(raw.items||{},key)){
  const row=cleanRow(raw.items[key],key);if(row)p.items[key]=row;
 }
 const a=raw.active,row=([...keys,'example'].includes(a?.key))?p.items[a.key]:null,last=row?.cycles.at(-1);
 if(row){
  const phase=pending(row,last)?'transfer':'source',attempt=cleanAttempt(row,a,phase,true);
  if(attempt&&attempt.startedAt>=reviewSchedule(row,attempt.startedAt).dueAt&&attempt.startedAt>=(last?(last.transfer||last.source).finishedAt:0)&&
   !row.cycles.some(c=>[c.source.runId,c.transfer?.runId].includes(attempt.runId))&&
   (phase==='source'||row.used.includes(attempt.taskId)&&(!attempt.fresh||!row.cycles.some(c=>c.transfer?.taskId===attempt.taskId))))p.active={...attempt,key:a.key};
 }
 return p;
}
/** Only complete checked navigator blocks, plus actual unsuccessful/assisted V36
 * attempts. Source snapshots are immutable once a plan is started. */
export function reviewObservations(profile){
 const found=new Map(),known=new Set();
 const add=(c,extra=0)=>{
  const source=cleanSource(c);if(!source)return;
  known.add(source.initial);const b=analyzeCase(source),priority=b.priority+extra;
  if(!priority)return;const key=keyOf(source),old=found.get(key);
  if(!old||priority>old.priority)found.set(key,{source,priority});
 };
 for(const c of cleanSolutionAnalysis(profile.solutionAnalysis).cases){
  const weak=c.attempts.some(a=>{const v=replayAnalysisAttempt(c,a);return !v.done||v.help;});
  add(c,weak?3:0);
 }
 for(const r of analysisSources(profile.navigator))for(const b of analyzeNavigatorRun(r)?.blocks||[])add(b);
 return {found,known};
}
function availableVariants(profile,p,row,known){
 const visited=new Set(known);
 for(const r of Object.values(p.items)){visited.add(r.source.initial);for(const id of r.used)visited.add(transferTask(id).initial);}
 for(const r of Object.values(cleanTransferTraining(profile.transferTraining).items))for(const id of r.seen)visited.add(transferTask(id).initial);
 const pool=tasksFor(row.source.track,row.source.target).filter(t=>validVariant(row,t.id));
 const fresh=pool.filter(t=>!visited.has(t.initial));
 // Prefer the closest prerequisite pattern; do not silently reuse a variant as evidence.
 const distance=t=>goalOrder(t.track).filter(g=>transferMet(g,t.initial)!==transferMet(g,row.source.initial)).length;
 const sort=(a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id);
 return {fresh:fresh.sort(sort),pool:pool.sort(sort)};
}
function passed(row,cycle){return !!cycle.transfer&&cycle.transfer.fresh&&replayReviewAttempt(row,cycle.source).independent&&replayReviewAttempt(row,cycle.transfer).independent;}
export function reviewSchedule(row,now=Date.now()){
 let level=0,dueAt=0,pairs=0,lastAt=0;
 for(const c of row.cycles){
  if(c.source.startedAt>=dueAt+30*REVIEW_DAY&&dueAt)level=0;
  if(pending(row,c)){dueAt=c.source.finishedAt;lastAt=dueAt;break;}
  lastAt=(c.transfer||c.source).finishedAt;
  if(c.transfer&&c.transfer.startedAt>=c.source.finishedAt+30*REVIEW_DAY)level=0;
  if(passed(row,c)){level=Math.min(REVIEW_DAYS.length,level+1);pairs++;}else level=0;
  dueAt=lastAt+REVIEW_DAYS[Math.max(0,level-1)]*REVIEW_DAY;
 }
 const phase=pending(row,row.cycles.at(-1))?'transfer':'source';
 return {phase,level,dueAt,lastAt,pairs,due:!dueAt||dueAt<=now,returning:!!dueAt&&now>=dueAt+30*REVIEW_DAY,
  interval:level?REVIEW_DAYS[level-1]:1};
}
export function reviewTrainingView(profile,now=Date.now()){
 const p=cleanReviewTraining(profile.reviewTraining),{found,known}=reviewObservations(profile);
 const rows=[];
 for(const key of [...keys,'example']){
  const observation=found.get(key),row=p.items[key]|| (observation?blank(observation.source):null);
  if(!row)continue;const schedule=reviewSchedule(row,now),variants=availableVariants(profile,p,row,known);
  rows.push({key,row,...schedule,priority:observation?.priority||0,example:key==='example',fresh:variants.fresh.length,
   available:variants.pool.length});
 }
 rows.sort((a,b)=>Number(a.example)-Number(b.example)||Number(b.due)-Number(a.due)||Number(b.phase==='transfer')-Number(a.phase==='transfer')||a.dueAt-b.dueAt||b.priority-a.priority);
 const active=p.active,row=active&&p.items[active.key];
 return {rows,active,replay:row?replayReviewAttempt(row,active):null,context:row?context(row,active):null,
  due:rows.filter(r=>!r.example&&r.due).length,personal:rows.filter(r=>!r.example).length,confirmed:rows.filter(r=>!r.example&&r.level>0).length,
  next:rows.find(r=>!r.example&&r.due)||rows.find(r=>r.due)||null};
}
export function reviewTrainingAction(profile,input,now=Date.now(),makeId=()=>crypto.randomUUID()){
 if(!input||typeof input!=='object'||Array.isArray(input)||!time(now))return null;
 const p=cleanReviewTraining(profile.reviewTraining),a=p.active;
 if(input.kind==='start'){
  if(a||!fields(input,['kind','key'])||!([...keys,'example'].includes(input.key)))return null;
  const {found,known}=reviewObservations(profile),key=input.key;
  const row=p.items[key]||(key==='example'?blank(exampleSource()):found.has(key)?blank(found.get(key).source):null);
  if(!row)return null;
  const schedule=reviewSchedule(row,now);if(!schedule.due||now<schedule.lastAt)return null;
  const runId=makeId();if(!uuid(runId)||Object.values(p.items).some(r=>r.cycles.some(c=>[c.source.runId,c.transfer?.runId].includes(runId))))return null;
  let taskId=null,fresh=false;
  if(schedule.phase==='transfer'){
   const v=availableVariants(profile,p,row,known),t=v.fresh[0]||v.pool[0];if(!t)return null;
   taskId=t.id;fresh=v.fresh.length>0;if(!row.used.includes(taskId))row.used.push(taskId);
  }
  p.items[key]=row;p.active={key,runId,phase:schedule.phase,taskId,fresh,events:[],state:'Aktiv',startedAt:now,finishedAt:0};return p;
 }
 if(!a||input.runId!==a.runId||now<a.startedAt)return null;
 const row=p.items[a.key];
 if(input.kind==='stop'&&fields(input,['kind','runId']))a.state='Abgebrochen';
 else{
  let event;if(input.kind==='turn'&&fields(input,['kind','runId','move'])&&validMove(input.move))event=input.move;
  else if(input.kind==='hint'&&fields(input,['kind','runId']))event='hint';else return null;
  a.events.push(event);const result=replayReviewAttempt(row,a);if(!result)return null;
  if(result.done)a.state='Bestanden';else if(result.limited)a.state='Limit';
 }
 if(a.state!=='Aktiv'){
  const {key,...attempt}=a;attempt.finishedAt=now;
  if(a.phase==='source')row.cycles.push({source:attempt,transfer:null});
  else row.cycles.at(-1).transfer=attempt;
  row.cycles=row.cycles.slice(-REVIEW_LIMIT.cycles);p.active=null;
 }
 return p;
}
export const reviewBadges=[
 {id:'reviewTransfer',icon:'◇',title:'Verstanden statt gemerkt',desc:'Eine persönliche Fehlerstellung und eine neue Variante ohne Drehhilfe gelöst.',earned:p=>Object.entries(cleanReviewTraining(p.reviewTraining).items).some(([k,r])=>k!=='example'&&r.cycles.some(c=>passed(r,c)))},
 {id:'reviewRetention',icon:'★',title:'Wissen bleibt',desc:'Drei zeitlich getrennte, eigenständige Wiederholungszyklen einer persönlichen Fähigkeit bestanden.',earned:p=>Object.entries(cleanReviewTraining(p.reviewTraining).items).some(([k,r])=>k!=='example'&&reviewSchedule(r).level>=3)}
];
