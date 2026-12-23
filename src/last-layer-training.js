import {applyMove,validMoves,validMove} from './cube-rules.js';
import {inspectCube} from './physical-rules.js';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY=86400000;
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<8640000000000000?n:0;
const cap=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,1000000):0;
const variant=v=>Number.isInteger(v)&&v>=0&&v<4;
const fields=(x,allowed)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k)||k==='revision'||k==='actionId');
const blank=()=>({attempts:0,guided:0,solo:0,independent:[],recognized:0,streak:0,dueAt:0,bestMoves:null});
const empty=()=>({version:1,items:{},active:null});
const stateOf=a=>a?a.history.reduce(applyMove,a.initial):null;

// Shared bounded, server-replayable learning lifecycle for OLL and PLL.
// Mode-specific geometry, case catalog and recognition schemas are injected.
export function createLastLayerTraining(config){
 const {cases,caseById,caseId,variantState,ready,goal,recognition,recognitionFields,limit,xpPerCase,total,importOnlyIds=[]}=config;
 const trainable=id=>!importOnlyIds.includes(id)&&Boolean(caseById(id));
 const legalStart=s=>inspectCube(s).ok&&ready(s)&&!goal(s);
 function clean(raw){
  const p=empty();if(raw?.version!==1)return p;
  for(const id of [...cases().map(c=>c.id),...importOnlyIds]){
   const x=raw.items?.[id];if(!x||typeof x!=='object')continue;
   const independent=trainable(id)&&Array.isArray(x.independent)?[...new Set(x.independent.slice(0,4).filter(variant))]:[];
   p.items[id]={attempts:cap(x.attempts),guided:cap(x.guided),solo:trainable(id)?cap(x.solo):0,independent,recognized:trainable(id)?cap(x.recognized):0,streak:trainable(id)?Math.min(4,cap(x.streak)):0,dueAt:trainable(id)?time(x.dueAt):0,bestMoves:trainable(id)&&Number.isInteger(x.bestMoves)&&x.bestMoves>0&&x.bestMoves<=limit?x.bestMoves:null};
  }
  const a=raw.active;
  if(a&&typeof a.runId==='string'&&UUID.test(a.runId)&&['adaptive','case','import'].includes(a.source)&&legalStart(a.initial)&&caseId(a.initial)===a.caseId&&caseById(a.caseId)&&validMoves(a.history,limit)&&Number.isInteger(a.turns)&&a.turns>=a.history.length&&a.turns<=limit&&['Aktiv','Bestanden','Abgebrochen'].includes(a.state)){
   const validVariant=a.source==='import'?a.variant===null:trainable(a.caseId)&&variant(a.variant)&&variantState(a.caseId,a.variant)===a.initial;
   if(validVariant&&((a.state==='Bestanden')===goal(stateOf(a))))p.active={runId:a.runId,source:a.source,caseId:a.caseId,variant:a.variant,initial:a.initial,history:[...a.history],turns:a.turns,assisted:a.source==='import'||a.assisted===true,recognition:recognition(a.recognition,a.initial,a.variant),state:a.state,startedAt:time(a.startedAt),finishedAt:time(a.finishedAt)};
  }
  return p;
 }
 function stats(raw,now=Date.now()){
  const p=clean(raw),items=Object.values(p.items),mastered=Object.keys(p.items).filter(id=>trainable(id)&&p.items[id].independent.length>=2);
  return {mastered:mastered.length,total,done:mastered,xp:mastered.length*xpPerCase,guided:items.reduce((s,x)=>s+x.guided,0),solo:items.reduce((s,x)=>s+x.solo,0),recognized:items.reduce((s,x)=>s+x.recognized,0),due:items.filter(x=>x.dueAt>0&&x.dueAt<=now).length,items:p.items};
 }
 function chooseCase(p,now){
  const bank=cases(),due=bank.filter(c=>p.items[c.id]?.dueAt>0&&p.items[c.id].dueAt<=now);
  if(due.length)return due.sort((a,b)=>p.items[a.id].dueAt-p.items[b.id].dueAt||a.cost-b.cost)[0];
  return bank.find(c=>!p.items[c.id]||p.items[c.id].attempts===0)||[...bank].sort((a,b)=>(p.items[a.id].dueAt-p.items[b.id].dueAt)||a.cost-b.cost)[0];
 }
 function nextVariant(item){
  const start=item.attempts%4;for(let i=0;i<4;i++){const v=(start+i)%4;if(!item.independent.includes(v))return v;}return start;
 }
 function action(raw,input,now=Date.now(),makeId=()=>crypto.randomUUID()){
  const p=clean(raw),a=p.active;if(!input||typeof input!=='object')return null;
  if(input.kind==='start'){
   if(a?.state==='Aktiv')return null;
   let c,v=null,initial,assisted;
   if(input.source==='import'){
    if(!fields(input,['kind','source','initial'])||!legalStart(input.initial))return null;
    c=caseById(caseId(input.initial));initial=input.initial;assisted=true;
   }else if(input.source==='adaptive'||input.source==='case'){
    if(!fields(input,input.source==='case'?['kind','source','guided','caseId']:['kind','source','guided'])||typeof input.guided!=='boolean')return null;
    c=input.source==='case'?caseById(input.caseId):chooseCase(p,now);if(!c||!trainable(c.id))return null;
    v=nextVariant(p.items[c.id]||blank());initial=variantState(c.id,v);assisted=input.guided;
   }else return null;
   const runId=makeId();if(!c||!initial||typeof runId!=='string'||!UUID.test(runId))return null;
   const item=p.items[c.id]??=blank();
   if(input.source!=='import'){item.attempts=cap(item.attempts+1);item.dueAt=time(now+DAY);}
   p.active={runId,source:input.source,caseId:c.id,variant:v,initial,history:[],turns:0,assisted,recognition:null,state:'Aktiv',startedAt:time(now),finishedAt:0};return p;
  }
  if(a?.state!=='Aktiv'||input.runId!==a.runId)return null;
  if(input.kind==='abandon'&&fields(input,['kind','runId'])){a.state='Abgebrochen';a.finishedAt=time(now);return p;}
  if(input.kind==='hint'&&fields(input,['kind','runId'])&&!a.assisted){a.assisted=true;return p;}
  if(input.kind==='recognize'&&fields(input,['kind','runId',...recognitionFields])&&!a.recognition&&!a.turns&&trainable(a.caseId)){
   a.recognition=recognition(input,a.initial,a.variant);if(!a.recognition)return null;
   if(a.recognition.correct&&!a.assisted&&a.source!=='import'){const item=p.items[a.caseId]??=blank();item.recognized=cap(item.recognized+1);}return p;
  }
  if(a.turns>=limit)return null;
  if(input.kind==='undo'&&fields(input,['kind','runId'])&&a.history.length){a.history.pop();a.turns++;return p;}
  if(input.kind!=='turn'||!fields(input,['kind','runId','move'])||!validMove(input.move))return null;
  a.history.push(input.move);a.turns++;
  if(goal(stateOf(a))){
   a.state='Bestanden';a.finishedAt=time(now);const item=p.items[a.caseId]??=blank();
   if(a.assisted){item.guided=cap(item.guided+1);if(a.source!=='import'){item.streak=0;item.dueAt=time(now+DAY);}}
   else if(a.source!=='import'&&trainable(a.caseId)){
    item.solo=cap(item.solo+1);item.bestMoves=item.bestMoves===null?a.turns:Math.min(item.bestMoves,a.turns);
    if(a.recognition?.correct){if(!item.independent.includes(a.variant))item.independent.push(a.variant);item.streak=Math.min(4,item.streak+1);item.dueAt=time(now+[1,3,7,14][item.streak-1]*DAY);}
    else{item.streak=0;item.dueAt=time(now+DAY);}
   }
  }
  return p;
 }
 return {empty,clean,stats,action,stateOf};
}
