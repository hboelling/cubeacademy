import {applyMove,validMove,validMoves} from './cube-rules.js';
import {METHOD_VARIANTS,methodCase,methodGoal,methodLesson,methodLessons} from './method-catalog.js';

export const METHOD_MOVE_LIMIT=120;
const XP=20;
const ids=methodLessons.map(l=>l.id);
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
const count=v=>Number.isSafeInteger(v)&&v>=0?Math.min(v,1000000):0;
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<8640000000000000?v:0;
const variant=v=>Number.isInteger(v)&&v>=0&&v<METHOD_VARIANTS;
const blank=()=>({attempts:0,guided:0,independent:[],bestMoves:null,lastMoves:null,lastAt:0});
export const emptyMethods=()=>({version:1,items:{},active:null});
const boundedMoves=v=>Number.isInteger(v)&&v>=0&&v<=METHOD_MOVE_LIMIT?v:null;
export function methodState(run){
 const example=run&&methodCase(run.lesson,run.variant);
 return example?run.history.reduce(applyMove,example.initial):null;
}
export function cleanMethods(raw){
 const p=emptyMethods();if(raw?.version!==1)return p;
 for(const id of ids){
  const item=raw.items?.[id];if(!item||typeof item!=='object')continue;
  p.items[id]={attempts:count(item.attempts),guided:count(item.guided),independent:Array.isArray(item.independent)?[...new Set(item.independent.filter(variant))].slice(0,METHOD_VARIANTS):[],
   bestMoves:boundedMoves(item.bestMoves),lastMoves:boundedMoves(item.lastMoves),lastAt:time(item.lastAt)};
 }
 const a=raw.active;
 if(a&&uuid(a.runId)&&methodLesson(a.lesson)&&variant(a.variant)&&validMoves(a.history,METHOD_MOVE_LIMIT)&&boundedMoves(a.turns)!==null&&a.turns>=a.history.length&&['Aktiv','Bestanden','Abgebrochen'].includes(a.state)){
  const solved=methodGoal(a.lesson,methodState(a));
  if((a.state==='Bestanden')===solved)p.active={runId:a.runId,lesson:a.lesson,variant:a.variant,history:[...a.history],turns:a.turns,assisted:a.assisted===true,state:a.state,startedAt:time(a.startedAt),finishedAt:time(a.finishedAt)};
 }
 return p;
}
export function methodStats(raw){
 const p=cleanMethods(raw),done=ids.filter(id=>(p.items[id]?.independent.length||0)>=2);
 return {total:ids.length,mastered:done.length,xp:done.length*XP,done,items:p.items};
}
export function recommendMethod(profile){
 const p=cleanMethods(profile.methods),known=new Set(ids.filter(id=>(p.items[id]?.independent.length||0)>=2));
 const classic=profile.mastered||[];
 if(classic.includes('middle'))['cross','corners','edges'].forEach(id=>known.add(id));
 return ids.find(id=>!known.has(id))||ids.find(id=>(p.items[id]?.independent.length||0)<METHOD_VARIANTS)||ids[0];
}
function exactFields(input,keys){
 return input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).every(k=>keys.includes(k)||k==='revision'||k==='actionId');
}
export function methodAction(raw,input,now=Date.now(),makeId=()=>crypto.randomUUID()){
 const p=cleanMethods(raw),a=p.active;
 if(!input||typeof input!=='object')return null;
 if(input.kind==='start'){
  if(!exactFields(input,['kind','lesson'])||!methodLesson(input.lesson)||a?.state==='Aktiv')return null;
  const item=p.items[input.lesson]??=blank();
  const variants=[1,2,3,0],offset=item.attempts%METHOD_VARIANTS;
  const ordered=[...variants.slice(offset),...variants.slice(0,offset)],v=ordered.find(x=>!item.independent.includes(x))??ordered[0];
  const runId=makeId();if(!uuid(runId))return null;
  item.attempts=count(item.attempts+1);
  p.active={runId,lesson:input.lesson,variant:v,history:[],turns:0,assisted:false,state:'Aktiv',startedAt:time(now),finishedAt:0};
  return p;
 }
 if(a?.state!=='Aktiv'||input.runId!==a.runId)return null;
 if(input.kind==='abandon'&&exactFields(input,['kind','runId'])){a.state='Abgebrochen';a.finishedAt=time(now);return p;}
 if(input.kind==='hint'&&exactFields(input,['kind','runId'])&&!a.assisted){a.assisted=true;return p;}
 if(input.kind==='reset'&&exactFields(input,['kind','runId'])&&a.assisted){a.history=[];return p;}
 if(a.turns>=METHOD_MOVE_LIMIT)return null;
 if(input.kind==='undo'&&exactFields(input,['kind','runId'])&&a.history.length){a.history.pop();a.turns++;return p;}
 if(input.kind!=='turn'||!exactFields(input,['kind','runId','move'])||!validMove(input.move))return null;
 a.history.push(input.move);a.turns++;
 if(methodGoal(a.lesson,methodState(a))){
  a.state='Bestanden';a.finishedAt=time(now);
  const item=p.items[a.lesson]??=blank();item.lastAt=time(now);item.lastMoves=a.turns;
  if(a.assisted)item.guided=count(item.guided+1);
  else{
   if(!item.independent.includes(a.variant))item.independent.push(a.variant);
   item.bestMoves=item.bestMoves===null?a.turns:Math.min(item.bestMoves,a.turns);
  }
 }
 return p;
}
export const methodBadges=[
 {id:'methodF2L',icon:'◇',title:'Paar-Versteher',desc:'Alle drei F2L-Lektionen in jeweils zwei Varianten selbst gelöst.',earned:p=>['pairAligned','pairSeparated','pairCornerHome'].every(id=>methodStats(p.methods).done.includes(id))},
 {id:'methodCFOP',icon:'★',title:'CFOP-Grundlagen',desc:'Alle F2L-, OLL- und PLL-Beispiele in je zwei Varianten selbst gelöst.',earned:p=>ids.slice(3).every(id=>methodStats(p.methods).done.includes(id))}
];
