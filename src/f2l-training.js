import {applyMove,validMove,validMoves,scramble,stateFromMoves} from './cube-rules.js';
import {inspectCube} from './physical-rules.js';
import {goals} from './course.js';

export const F2L_LIMIT=250;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<8640000000000000?n:0;
const count=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,1000000):0;
const validState=s=>inspectCube(s).ok;
const fields=(x,allowed)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k)||k==='revision'||k==='actionId');
export const emptyF2L=()=>({version:1,independent:[],guided:0,bestMoves:null,active:null});
export const f2lState=a=>a?a.history.reduce(applyMove,a.initial):null;
export function cleanF2L(raw){
 const p=emptyF2L();if(raw?.version!==1)return p;
 p.independent=Array.isArray(raw.independent)?[...new Set(raw.independent.slice(0,2).filter(s=>validState(s)&&!goals.middle(s)))]:[];
 p.guided=count(raw.guided);
 p.bestMoves=p.independent.length&&Number.isInteger(raw.bestMoves)&&raw.bestMoves>0&&raw.bestMoves<=F2L_LIMIT?raw.bestMoves:null;
 const a=raw.active;
 if(a&&typeof a.runId==='string'&&UUID.test(a.runId)&&['random','import'].includes(a.source)&&validState(a.initial)&&!goals.middle(a.initial)&&validMoves(a.history,F2L_LIMIT)&&Number.isInteger(a.turns)&&a.turns>=a.history.length&&a.turns<=F2L_LIMIT&&['Aktiv','Bestanden','Abgebrochen'].includes(a.state)){
  const solved=goals.middle(f2lState(a));
  if((a.state==='Bestanden')===solved)p.active={runId:a.runId,source:a.source,initial:a.initial,history:[...a.history],turns:a.turns,assisted:a.source==='import'||a.assisted===true,state:a.state,startedAt:time(a.startedAt),finishedAt:time(a.finishedAt)};
 }
 return p;
}
export function f2lStats(raw){const p=cleanF2L(raw);return {independent:p.independent.length,guided:p.guided,xp:p.independent.length===2?30:0,bestMoves:p.bestMoves};}
export function f2lAction(raw,input,now=Date.now(),makeId=()=>crypto.randomUUID(),makeScramble=()=>scramble(18)){
 const p=cleanF2L(raw),a=p.active;
 if(!input||typeof input!=='object')return null;
 if(input.kind==='start'){
  if(a?.state==='Aktiv'||!['random','import'].includes(input.source))return null;
  let initial;
  if(input.source==='import'){
   if(!fields(input,['kind','source','initial'])||!validState(input.initial))return null;
   initial=input.initial;
  }else{
   if(!fields(input,['kind','source','guided'])||typeof input.guided!=='boolean')return null;
   for(let i=0;i<5;i++){
    const seq=makeScramble();if(!validMoves(seq,25)||seq.length<12)return null;
    initial=stateFromMoves(seq);if(!goals.middle(initial))break;
   }
  }
  if(!initial||goals.middle(initial))return null;
  const runId=makeId();if(typeof runId!=='string'||!UUID.test(runId))return null;
  p.active={runId,source:input.source,initial,history:[],turns:0,assisted:input.source==='import'||input.guided===true,state:'Aktiv',startedAt:time(now),finishedAt:0};
  return p;
 }
 if(a?.state!=='Aktiv'||input.runId!==a.runId)return null;
 if(input.kind==='abandon'&&fields(input,['kind','runId'])){a.state='Abgebrochen';a.finishedAt=time(now);return p;}
 if(input.kind==='hint'&&fields(input,['kind','runId'])&&!a.assisted){a.assisted=true;return p;}
 if(a.turns>=F2L_LIMIT)return null;
 if(input.kind==='undo'&&fields(input,['kind','runId'])&&a.history.length){a.history.pop();a.turns++;return p;}
 if(input.kind!=='turn'||!fields(input,['kind','runId','move'])||!validMove(input.move))return null;
 a.history.push(input.move);a.turns++;
 if(goals.middle(f2lState(a))){
  a.state='Bestanden';a.finishedAt=time(now);
  if(a.assisted)p.guided=count(p.guided+1);
  else if(a.source==='random'){
   if(!p.independent.includes(a.initial)&&p.independent.length<2)p.independent.push(a.initial);
   p.bestMoves=p.bestMoves===null?a.turns:Math.min(p.bestMoves,a.turns);
  }
 }
 return p;
}
export const f2lBadges=[{id:'f2lNavigator',icon:'◇',title:'F2L-Navigator',desc:'Zwei unterschiedliche zufällig gemischte Würfel ohne Coach bis zur zweiten Ebene gelöst.',earned:p=>f2lStats(p.f2l).independent===2}];
