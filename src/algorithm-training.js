/** Server-authoritative memory training. A different legal route is not a cube error,
 * but reproducing the selected algorithm requires exactly the rehearsed sequence. */
import {validMove,applyMove} from './cube-rules.js';
import {algorithmCases,algorithmCase,sequenceFor} from './algorithm-training-catalog.js';
import {workshopView} from './workshop.js';

export const ALGORITHM_MODES=Object.freeze({guided:'Mit Anleitung',recall:'Erinnern',memory:'Ohne Anleitung',chain:'Ganze Folge'});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const count=x=>Number.isSafeInteger(x)&&x>=0?Math.min(x,1000000):0;
const time=x=>Number.isSafeInteger(x)&&x>0&&x<8640000000000000?x:0;
const level=x=>[0,1,2,3].includes(x)?x:0;
const groupBlank=()=>({level:0,passes:0,wrong:0,assisted:0,lastAt:0});
const itemBlank=c=>({groups:c.groups.map(groupBlank),chainPassed:false,chainWrong:0,chainAt:0});
const allReady=item=>item.groups.every(g=>g.level===3);
const modeFor=g=>g.level===0?'guided':g.level===1?'recall':'memory';
export const emptyAlgorithmTraining=()=>({version:1,items:{},active:null});

function cleanItem(raw,c){
 const item=itemBlank(c);
 if(!raw||typeof raw!=='object')return item;
 item.groups=c.groups.map((_,i)=>{
  const x=raw.groups?.[i];return {level:Math.min(level(x?.level),count(x?.passes)),passes:count(x?.passes),wrong:count(x?.wrong),assisted:count(x?.assisted),lastAt:time(x?.lastAt)};
 });
 item.chainPassed=allReady(item)&&raw.chainPassed===true&&!!time(raw.chainAt);
 item.chainWrong=count(raw.chainWrong);item.chainAt=item.chainPassed?time(raw.chainAt):0;
 return item;
}

export function replayAlgorithm(a){
 const seq=sequenceFor(a?.caseId,a?.groupIndex);
 if(!seq||!Object.hasOwn(ALGORITHM_MODES,a.mode)||((a.mode==='chain')!==(a.groupIndex===null))||!Array.isArray(a.history)||a.history.length>seq.moves.length||typeof a.hinted!=='boolean'||(a.hinted&&['guided','chain'].includes(a.mode)))return null;
 let state=seq.initial,wrong=false,expectedState=null;
 for(let i=0;i<a.history.length;i++){
  const move=a.history[i];if(!validMove(move)||wrong)return null;
  if(move!==seq.moves[i]){wrong=true;expectedState=applyMove(state,seq.moves[i]);}
  state=applyMove(state,move);
 }
 const done=!wrong&&a.history.length===seq.moves.length&&state===seq.target;
 if(!done&&!wrong&&a.history.length===seq.moves.length)return null;
 return {seq,state,wrong,done,finished:wrong||done,expectedState,next:!wrong&&!done?seq.moves[a.history.length]:null,
  expected:wrong?seq.moves[a.history.length-1]:null,actual:wrong?a.history.at(-1):null};
}
export function cleanAlgorithmTraining(raw){
 const p=emptyAlgorithmTraining();if(raw?.version!==1)return p;
 for(const c of algorithmCases)if(raw.items?.[c.id])p.items[c.id]=cleanItem(raw.items[c.id],c);
 const a=raw.active,c=algorithmCase(a?.caseId);
 if(c&&p.items[c.id]&&uuid(a.runId)&&Array.isArray(a.history)&&a.history.length<=48){
  const copy={caseId:c.id,groupIndex:a.groupIndex,mode:a.mode,runId:a.runId,history:[...a.history],hinted:a.hinted};
  const replay=replayAlgorithm(copy),item=p.items[c.id];
  if(replay&&(replay.finished||copy.mode==='chain'&&allReady(item)||copy.groupIndex!==null&&modeFor(item.groups[copy.groupIndex])===copy.mode))p.active=copy;
 }
 return p;
}
export function algorithmTrainingView(profile,preferredLesson,now=Date.now()){
 const p=cleanAlgorithmTraining(profile.algorithmTraining);
 const rows=algorithmCases.map(c=>{
  const item=p.items[c.id]||itemBlank(c),ready=allReady(item);
  return {id:c.id,title:c.title,family:c.family,lesson:c.lesson,item,total:c.groups.length,mastered:item.groups.filter(g=>g.level===3).length,ready,passed:item.chainPassed,
   nextIndex:ready?null:item.groups.findIndex(g=>g.level<3),mistakes:item.groups.reduce((n,g)=>n+g.wrong,0)};
 });
 const workshop=preferredLesson||workshopView(profile,now).next?.id;
 const eligible=rows.filter(r=>!r.passed),related=eligible.filter(r=>r.lesson===workshop);
 const next=(related.length?related:eligible.length?eligible:rows.filter(r=>r.lesson===workshop))[0]||rows[0];
 return {rows,next,active:p.active,replay:replayAlgorithm(p.active),groups:rows.reduce((n,r)=>n+r.mastered,0),
  totalGroups:rows.reduce((n,r)=>n+r.total,0),chains:rows.filter(r=>r.passed).length,
  wrong:rows.reduce((n,r)=>n+r.mistakes,0)};
}
const fields=(x,keys)=>Object.keys(x).every(k=>keys.includes(k)||k==='revision'||k==='actionId');
function weaken(item,index){
 const g=item.groups[index];g.level=Math.max(0,g.level-1);item.chainPassed=false;item.chainAt=0;
}
function settle(item,c,a,v,now){
 if(a.mode==='chain'){
  if(v.done){item.chainPassed=true;item.chainAt=time(now);}
  else{
   item.chainWrong=count(item.chainWrong+1);
   const index=c.groups.findIndex(g=>a.history.length-1>=g.offset&&a.history.length-1<g.offset+g.moves.length);
   if(index>=0){item.groups[index].wrong=count(item.groups[index].wrong+1);item.groups[index].lastAt=time(now);weaken(item,index);}
  }
  return;
 }
 const g=item.groups[a.groupIndex];g.lastAt=time(now);
 if(v.wrong){g.wrong=count(g.wrong+1);weaken(item,a.groupIndex);}
 else if(a.hinted){g.assisted=count(g.assisted+1);weaken(item,a.groupIndex);}
 else{g.passes=count(g.passes+1);g.level=Math.min(3,g.level+1);}
}

export function algorithmTrainingAction(profile,input,now=Date.now(),makeId=()=>crypto.randomUUID()){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const p=cleanAlgorithmTraining(profile.algorithmTraining),a=p.active,v=replayAlgorithm(a);
 if(input.kind==='start'){
  if(!fields(input,['kind','caseId','groupIndex'])||a&&!v?.finished)return null;
  const c=algorithmCase(input.caseId);if(!c||!sequenceFor(c.id,input.groupIndex))return null;
  const item=p.items[c.id]??=itemBlank(c);
  if(input.groupIndex===null&&!allReady(item))return null;
  const runId=makeId();if(!uuid(runId))return null;
  p.active={caseId:c.id,groupIndex:input.groupIndex,mode:input.groupIndex===null?'chain':modeFor(item.groups[input.groupIndex]),runId,history:[],hinted:false};return p;
 }
 if(!a||!v||v.finished||input.runId!==a.runId)return null;
 const item=p.items[a.caseId],c=algorithmCase(a.caseId);
 if(input.kind==='stop'&&fields(input,['kind','runId'])){
  if(a.hinted){item.groups[a.groupIndex].assisted=count(item.groups[a.groupIndex].assisted+1);weaken(item,a.groupIndex);}
  p.active=null;return p;
 }
 if(input.kind==='hint'&&fields(input,['kind','runId'])&&!a.hinted&&['memory','recall'].includes(a.mode)){a.hinted=true;return p;}
 if(input.kind!=='turn'||!fields(input,['kind','runId','move'])||!validMove(input.move))return null;
 a.history.push(input.move);
 const result=replayAlgorithm(a);if(!result)return null;
 if(result.finished)settle(item,c,a,result,now);
 return p;
}
export const algorithmBadges=[
 {id:'algorithmGroup',icon:'◇',title:'Bewegungsmuster verstanden',desc:'Eine Gruppe ohne Anleitung richtig reproduziert.',earned:p=>Object.values(cleanAlgorithmTraining(p.algorithmTraining).items).some(x=>x.groups.some(g=>g.level===3))},
 {id:'algorithmChain',icon:'◆',title:'Algorithmus im Kopf',desc:'Eine vollständige Beispielzugfolge ohne Hinweise reproduziert.',earned:p=>Object.values(cleanAlgorithmTraining(p.algorithmTraining).items).some(x=>x.chainPassed)},
 {id:'algorithmAcross',icon:'★',title:'Methoden verbinden',desc:'Vollständige Folgen in mindestens zwei verschiedenen Lösungsfamilien reproduziert.',earned:p=>new Set(algorithmCases.filter(c=>cleanAlgorithmTraining(p.algorithmTraining).items[c.id]?.chainPassed).map(c=>c.family)).size>=2}
];
