import {SOLVED,applyMove,stateFromMoves,scramble,validMove,validMoves} from './cube-rules.js';
import {goals,lessonById} from './course.js';
import {inspectCube} from './physical-rules.js';
import {assessGoal,diagnoseTurn} from './coach.js';
import {compactSequence} from './intuition.js';
export const strategyGoals=['cross','first','middle','yellowCross','yellowEdges','yellowCorners','solved'].map(id=>({id,title:lessonById(id).title,goal:lessonById(id).goal,why:lessonById(id).why}));
export const strategyGoal=id=>strategyGoals.find(g=>g.id===id);
export const nextGoal=state=>strategyGoals.find(g=>!goals[g.id](state))||null;
export const strategyState=a=>a.history.reduce(applyMove,a.initial);
export const STRATEGY_LIMIT=300;
export const goalPrefix=(initial,seq,goal)=>{
 if(!strategyGoal(goal)||!validMoves(seq,1000)||!inspectCube(initial).ok)return null;
 if(goals[goal](initial))return [];
 let state=initial;
 for(let i=0;i<seq.length;i++){state=applyMove(state,seq[i]);if(goals[goal](state))return seq.slice(0,i+1);}
 return null;
};
export function analyzeRoute(initial,seq,goal){
 if(!strategyGoal(goal)||!validMoves(seq,1000)||!inspectCube(initial).ok)return null;
 const states=[initial],visited=[initial],path=[],steps=[],temporarilyLost=new Set(),gained=new Set();let loopMoves=0,loopCount=0;
 for(const move of seq){
  const before=states.at(-1),after=applyMove(before,move),d=diagnoseTurn(before,after,goal);
  states.push(after);steps.push(d);d.lost.forEach(p=>temporarilyLost.add(p.key));d.gained.forEach(p=>gained.add(p.key));
  const index=visited.indexOf(after);
  if(index>=0){loopMoves+=path.length-index+1;loopCount++;visited.splice(index+1);path.splice(index);}else{visited.push(after);path.push(move);}
 }
 const state=states.at(-1),compact=compactSequence(path),pending=new Set(assessGoal(state,goal).pending.map(p=>p.key));
 return {state,states,steps,success:goals[goal](state),moves:seq.length,loopCount,loopMoves,adjacentRemoved:path.length-compact.length,reduction:seq.length-compact.length,compact,temporaryLost:temporarilyLost.size,restored:[...temporarilyLost].filter(k=>!pending.has(k)).length,progress:assessGoal(state,goal),start:assessGoal(initial,goal)};
}
export const emptyStrategy=()=>({version:1,items:{},active:null});
const n=v=>Number.isSafeInteger(v)&&v>=0?Math.min(v,1000000):0;
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<8640000000000000?v:0;
const validId=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
const blank=()=>({attempts:0,independent:0,guided:0,failed:0,abandoned:0,assisted:0,redundantMoves:0,lastAt:0,lastHint:0});
export function cleanStrategy(raw){
 const p=emptyStrategy();if(raw?.version!==1)return p;
 for(const g of strategyGoals){const x=raw.items?.[g.id];if(x&&typeof x==='object'){p.items[g.id]=Object.fromEntries(Object.keys(blank()).map(k=>[k,k==='lastAt'?time(x[k]):k==='lastHint'?Math.min(n(x[k]),3):n(x[k])]));}}
 const a=raw.active;
 if(a&&validId(a.runId)&&strategyGoal(a.goal)&&inspectCube(a.initial).ok&&!goals[a.goal](a.initial)&&validMoves(a.history,STRATEGY_LIMIT)&&['Aktiv','Bestanden','Nicht bestanden','Abgebrochen'].includes(a.state)){
  const ok=goals[a.goal](strategyState(a));
  if((a.state==='Bestanden')===ok)p.active={runId:a.runId,goal:a.goal,initial:a.initial,history:[...a.history],state:a.state,ranked:a.ranked===true,difficulty:[6,12,20].includes(a.difficulty)?a.difficulty:null,hintLevel:Math.min(n(a.hintLevel),3),startedAt:time(a.startedAt),finishedAt:time(a.finishedAt)};
 }
 return p;
}
export function strategyStats(raw){const p=cleanStrategy(raw),items=Object.values(p.items),mastered=strategyGoals.filter(g=>p.items[g.id]?.independent).length;return {total:strategyGoals.length,mastered,xp:mastered*30,attempts:items.reduce((s,x)=>s+x.attempts,0),failed:items.reduce((s,x)=>s+x.failed,0),assisted:items.reduce((s,x)=>s+x.assisted,0),redundantMoves:items.reduce((s,x)=>s+x.redundantMoves,0),goals:strategyGoals.map(g=>({...g,...(p.items[g.id]||blank())}))};}
export function recommendedHint(raw,goal){const x=cleanStrategy(raw).items[goal];if(!x)return 1;if(x.independent)return 0;if(x.guided)return Math.max(0,x.lastHint-1);if(x.failed)return Math.min(3,Math.max(1,x.lastHint+1));return 1;}
function finish(p,a,now,state){
 a.state=state;a.finishedAt=now;
 // Imported states are free practice and cannot create ranked XP or evidence.
 if(!a.ranked)return;
 const x=p.items[a.goal]??=blank();x.attempts=n(x.attempts+1);x.lastAt=now;x.lastHint=a.hintLevel;x.assisted=n(x.assisted+Number(a.hintLevel>0));
 if(state==='Bestanden')x[a.hintLevel?'guided':'independent']=n(x[a.hintLevel?'guided':'independent']+1);
 else x[state==='Abgebrochen'?'abandoned':'failed']=n(x[state==='Abgebrochen'?'abandoned':'failed']+1);
 x.redundantMoves=n(x.redundantMoves+analyzeRoute(a.initial,a.history,a.goal).reduction);
}
export function strategyAction(raw,input,now=Date.now(),makeId=()=>crypto.randomUUID(),makeScramble=scramble){
 const p=cleanStrategy(raw),a=p.active;
 if(input.kind==='start'){
  let initial,ranked=false,difficulty=null;
  if(input.source==='random'){
   if(![6,12,20].includes(input.difficulty))return null;difficulty=input.difficulty;ranked=true;
   if(input.goal!=='auto'&&!strategyGoal(input.goal))return null;
   for(let i=0;i<12;i++){const seq=makeScramble(difficulty);if(!validMoves(seq,difficulty)||seq.length!==difficulty)return null;initial=stateFromMoves(seq);if(initial!==SOLVED&&(input.goal==='auto'||!goals[input.goal](initial)))break;}
  }else if(input.source==='import'){initial=input.initial;if(!inspectCube(initial).ok)return null;}
  else if(input.source==='continue'){if(a?.state!=='Bestanden'||input.runId!==a.runId)return null;initial=strategyState(a);ranked=a.ranked;difficulty=a.difficulty;}
  else return null;
  const goal=input.goal==='auto'?nextGoal(initial)?.id:input.goal;
  if(!strategyGoal(goal)||goals[goal](initial))return null;
  if(a?.state==='Aktiv')finish(p,a,now,'Abgebrochen');
  p.active={runId:makeId(),goal,initial,history:[],state:'Aktiv',ranked,difficulty,hintLevel:0,startedAt:now,finishedAt:0};return p;
 }
 if(!a||a.state!=='Aktiv'||input.runId!==a.runId)return null;
 if(input.kind==='hint'){if(a.hintLevel>=3)return null;a.hintLevel++;return p;}
 if(input.kind==='stop'){finish(p,a,now,'Nicht bestanden');return p;}
 if(input.kind!=='turn'||!validMove(input.move)||a.history.length>=STRATEGY_LIMIT)return null;
 a.history.push(input.move);
 if(goals[a.goal](strategyState(a)))finish(p,a,now,'Bestanden');
 else if(a.history.length===STRATEGY_LIMIT)finish(p,a,now,'Nicht bestanden');return p;
}
export const strategyBadges=[
 {id:'strategyStart',icon:'◇',title:'Eigener Weg',desc:'Ein zufällig gemischtes Teilziel ohne Hilfe erreichen.',earned:p=>strategyStats(p.strategy).mastered>=1},
 {id:'strategyLayers',icon:'◆',title:'Schicht-Stratege',desc:'Kreuz, erste und mittlere Ebene unabhängig nachweisen.',earned:p=>['cross','first','middle'].every(id=>p.strategy?.items?.[id]?.independent>0)},
 {id:'strategyMaster',icon:'★',title:'Strategie-Meister',desc:'Alle sieben Teilziele aus Trainingsmischungen ohne Hilfe erreichen.',earned:p=>strategyStats(p.strategy).mastered===7}
];
