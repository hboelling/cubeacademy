/** V36: deterministic replay and targeted practice from the player's actual
 * navigator blocks. Never accepts a client-supplied cube, baseline or score. */
import {SOLVED,applyMove,validMove,validMoves} from './cube-rules.js';
import {inspectCube} from './physical-rules.js';
import {cleanNavigator,replayNavigator,evaluateBlock,NAV_LIMIT} from './navigator.js';
import {goalOrder,transferMet,transferGoalScore,TRANSFER_TRACKS,applySequence} from './transfer-catalog.js';

export const ANALYSIS_LIMIT=Object.freeze({cases:12,attempts:6,turns:480,events:481,proofs:2});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>0&&v<8640000000000000?v:0;
const fields=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k)||k==='revision'||k==='actionId');
const count=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
const knownTrack=t=>typeof t==='string'&&Object.hasOwn(TRANSFER_TRACKS,t);
export const caseKey=(sourceId,index)=>sourceId+':'+index;
export const emptySolutionAnalysis=()=>({version:1,cases:[],active:null,proofs:[]});

/** Remove closed loops with identical full facelet state, then combine adjacent
 * moves of the same layer. The result is checked against the original endpoint. */
export function simplifyPath(initial,moves){
 if(!inspectCube(initial).ok||!validMoves(moves,NAV_LIMIT.turns))return null;
 const states=[initial],kept=[],seen=new Map([[initial,0]]);let state=initial,loops=0;
 for(const move of moves){
  state=applyMove(state,move);
  if(seen.has(state)){
   const index=seen.get(state);
   for(const removed of states.slice(index+1))seen.delete(removed);
   states.length=index+1;kept.length=index;loops++;
  }else{kept.push(move);states.push(state);seen.set(state,states.length-1);}
 }
 const stack=[],amount=m=>m.endsWith('2')?2:m.endsWith("'")?3:1;
 for(const move of kept){
  const prev=stack.at(-1);
  if(prev?.[0]!==move[0]){stack.push(move);continue;}
  stack.pop();const n=(amount(prev)+amount(move))%4;if(n)stack.push(move[0]+['','','2',"'"][n]);
 }
 if(applySequence(initial,stack)!==state)return null;
 return {moves:stack,saved:moves.length-stack.length,loops,state};
}
export function analysisSources(raw){
 const p=cleanNavigator(raw),ids=new Set(),out=[];
 for(const r of [p.active,...p.records,p.completion,...p.proofs]){
  if(!r||ids.has(r.runId)||!r.events.some(validMove))continue;
  ids.add(r.runId);out.push(r);
 }
 return out;
}
/** Real moves only. Hints before choosing the goal are carried into its block.
 * Unfinished active blocks remain visible in the replay but become practiceable
 * only when explicitly checked, solved or ended. */
export function analyzeNavigatorRun(r){
 if(!replayNavigator(r))return null;
 let state=r.initial,block=null,pendingHints=0,moves=[],blocks=[];
 const frames=[r.initial],targets=[null];
 const close=()=>{
  if(!block)return;
  if(block.moves.length)blocks.push({...block,end:moves.length});
  block=null;pendingHints=0;
 };
 for(const e of r.events){
  if(e==='hint'){if(block)block.hints++;else pendingHints++;continue;}
  if(e==='check'){close();continue;}
  if(validMove(e)){
   block.moves.push(e);moves.push(e);state=applyMove(state,e);frames.push(state);targets.push(block.target);
   if(state===SOLVED)close();continue;
  }
  if(e.goal){block={sourceId:r.runId,index:blocks.length,track:r.track,target:e.goal,initial:state,moves:[],hints:pendingHints,compares:0,start:moves.length};pendingHints=0;continue;}
  if(block)block.compares++;
 }
 if(r.state!=='Aktiv')close();
 return {runId:r.runId,track:r.track,state:r.state,moves,frames,targets,blocks:blocks.map(b=>({...b,analysis:analyzeCase(b)}))};
}
export function analyzeCase(c){
 const alt=simplifyPath(c.initial,c.moves);if(!alt)return null;
 const result=evaluateBlock(c.track,c.target,c.initial,alt.state,c.moves.length);
 // Only a completed target that preserves every previously achieved goal
 // is a successful comparable baseline.
 const success=result.reached&&!result.lost.length;
 const priority=(result.lost.length?5:0)+(!result.reached?4:0)+Math.min(4,alt.saved)+(c.hints||c.compares?2:0);
 return {...result,alternative:alt.moves,saved:alt.saved,loops:alt.loops,success,priority};
}
export function practiceGoal(c,state){
 return transferMet(c.target,state)&&goalOrder(c.track).every(g=>!transferMet(g,c.initial)||transferMet(g,state));
}
export function replayAnalysisAttempt(c,a){
 if(!a||!uuid(a.runId)||!Array.isArray(a.events)||a.events.length>ANALYSIS_LIMIT.events)return null;
 let state=c.initial,moves=0,help=false,done=false;
 for(const e of a.events){
  if(done||moves>=ANALYSIS_LIMIT.turns)return null;
  if(e==='hint'){if(help)return null;help=true;}
  else if(validMove(e)){moves++;state=applyMove(state,e);done=practiceGoal(c,state);}
  else return null;
 }
 const limited=!done&&moves===ANALYSIS_LIMIT.turns,base=analyzeCase(c);
 if(!base)return null;
 const improved=done&&!help&&(!base.success||moves<c.moves.length||c.hints+c.compares>0&&moves<=c.moves.length);
 return {state,moves,help,done,limited,improved,delta:base.success&&done?c.moves.length-moves:null,
  score:transferGoalScore(c.target,state),lost:goalOrder(c.track).filter(g=>transferMet(g,c.initial)&&!transferMet(g,state))};
}
export function cleanSource(raw){
 if(!raw||!uuid(raw.sourceId)||!count(raw.index,NAV_LIMIT.plans-1)||!knownTrack(raw.track)||!goalOrder(raw.track).includes(raw.target)||
  !inspectCube(raw.initial).ok||transferMet(raw.target,raw.initial)||!validMoves(raw.moves,NAV_LIMIT.turns)||!raw.moves.length||
  !count(raw.hints,2)||!count(raw.compares,NAV_LIMIT.compares))return null;
 return {sourceId:raw.sourceId,index:raw.index,track:raw.track,target:raw.target,initial:raw.initial,moves:[...raw.moves],hints:raw.hints,compares:raw.compares};
}
function cleanAttempt(c,raw){
 if(!raw||!['Aktiv','Bestanden','Abgebrochen','Limit'].includes(raw.state)||!Array.isArray(raw.events)||raw.events.length>ANALYSIS_LIMIT.events)return null;
 const a={runId:raw.runId,caseId:caseKey(c.sourceId,c.index),events:[...raw.events],state:raw.state,startedAt:time(raw.startedAt),finishedAt:time(raw.finishedAt)};
 if(raw.caseId!==a.caseId)return null;
 const v=replayAnalysisAttempt(c,a);
 if(!v||v.done!==(a.state==='Bestanden')||v.limited!==(a.state==='Limit')||a.state==='Aktiv'&&a.finishedAt)return null;
 return a;
}
function cleanCase(raw){
 const c=cleanSource(raw);if(!c)return null;
 c.createdAt=time(raw.createdAt);c.attempts=[];
 const ids=new Set();
 if(Array.isArray(raw.attempts))for(const r of raw.attempts.slice(0,ANALYSIS_LIMIT.attempts)){
  const a=cleanAttempt(c,r);if(a&&a.state!=='Aktiv'&&!ids.has(a.runId)){c.attempts.push(a);ids.add(a.runId);}
 }
 return c;
}
export function cleanSolutionAnalysis(raw){
 const p=emptySolutionAnalysis();if(raw?.version!==1)return p;
 const ids=new Set();
 if(Array.isArray(raw.cases))for(const row of raw.cases.slice(0,ANALYSIS_LIMIT.cases)){
  const c=cleanCase(row);if(!c)continue;const id=caseKey(c.sourceId,c.index);
  if(ids.has(id))continue;ids.add(id);p.cases.push(c);
 }
 const c=p.cases.find(x=>caseKey(x.sourceId,x.index)===raw.active?.caseId);
 if(c)p.active=cleanAttempt(c,raw.active);
 const keys=new Set();
 if(Array.isArray(raw.proofs))for(const row of raw.proofs.slice(0,ANALYSIS_LIMIT.proofs)){
  const c=cleanSource(row?.source);if(!c)continue;const a=cleanAttempt(c,row.attempt);
  const k=c.initial;
  if(a?.state==='Bestanden'&&replayAnalysisAttempt(c,a).improved&&!keys.has(k)){p.proofs.push({source:c,attempt:a});keys.add(k);}
 }
 return p;
}
export function solutionAnalysisAction(profile,input,now=Date.now(),makeId=()=>crypto.randomUUID()){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const p=cleanSolutionAnalysis(profile.solutionAnalysis),a=p.active;
 if(input.kind==='capture'){
  if(!fields(input,['kind','sourceId','index'])||a?.state==='Aktiv'||!uuid(input.sourceId)||!count(input.index,NAV_LIMIT.plans-1))return null;
  const r=analysisSources(profile.navigator).find(r=>r.runId===input.sourceId);
  const block=r&&analyzeNavigatorRun(r)?.blocks.find(b=>b.index===input.index);
  if(!block)return null;
  const id=caseKey(block.sourceId,block.index);
  if(p.cases.some(c=>caseKey(c.sourceId,c.index)===id))return null;
  const c=cleanSource(block);if(!c)return null;
  p.cases=[{...c,createdAt:time(now),attempts:[]},...p.cases].slice(0,ANALYSIS_LIMIT.cases);
  if(a&&!p.cases.some(c=>caseKey(c.sourceId,c.index)===a.caseId))p.active=null;
  return p;
 }
 if(input.kind==='start'){
  if(!fields(input,['kind','caseId'])||a?.state==='Aktiv')return null;
  const c=p.cases.find(c=>caseKey(c.sourceId,c.index)===input.caseId);if(!c)return null;
  const runId=makeId();if(!uuid(runId)||p.cases.some(c=>c.attempts.some(r=>r.runId===runId))||a?.runId===runId)return null;
  p.active={runId,caseId:input.caseId,events:[],state:'Aktiv',startedAt:time(now),finishedAt:0};return p;
 }
 if(a?.state!=='Aktiv'||input.runId!==a.runId)return null;
 const c=p.cases.find(c=>caseKey(c.sourceId,c.index)===a.caseId);if(!c)return null;
 if(input.kind==='stop'&&fields(input,['kind','runId']))a.state='Abgebrochen';
 else{
  let event;
  if(input.kind==='turn'&&fields(input,['kind','runId','move'])&&validMove(input.move))event=input.move;
  else if(input.kind==='hint'&&fields(input,['kind','runId']))event='hint';else return null;
  a.events.push(event);const result=replayAnalysisAttempt(c,a);if(!result)return null;
  if(result.done)a.state='Bestanden';else if(result.limited)a.state='Limit';
 }
 if(a.state!=='Aktiv'){
  a.finishedAt=time(now);c.attempts=[structuredClone(a),...c.attempts].slice(0,ANALYSIS_LIMIT.attempts);
  if(replayAnalysisAttempt(c,a).improved&&p.proofs.length<ANALYSIS_LIMIT.proofs&&!p.proofs.some(x=>x.source.initial===c.initial)){
   p.proofs.push({source:cleanSource(c),attempt:structuredClone(a)});
  }
 }
 return p;
}
const weekKey=ms=>{if(!ms)return null;const d=new Date(ms);d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);};
export function solutionAnalysisView(profile){
 const p=cleanSolutionAnalysis(profile.solutionAnalysis),c=p.cases.find(c=>caseKey(c.sourceId,c.index)===p.active?.caseId);
 const skills=new Map(),weeks=new Map();
 let completed=0,improved=0;
 for(const row of p.cases){
  const key=row.track+':'+row.target,s=skills.get(key)||{track:row.track,target:row.target,attempts:0,completed:0,improved:0,best:null};
  for(const a of row.attempts){
   const v=replayAnalysisAttempt(row,a);s.attempts++;
   const week=weekKey(a.finishedAt),w=weeks.get(week)||{week,attempts:0,completed:0,improved:0};w.attempts++;
   if(v.done){s.completed++;completed++;w.completed++;if(!v.help)s.best=s.best===null?v.moves:Math.min(s.best,v.moves);}
   if(v.improved){s.improved++;improved++;w.improved++;}
   if(week)weeks.set(week,w);
  }
  skills.set(key,s);
 }
 return {cases:p.cases,active:p.active,case:c,replay:c?replayAnalysisAttempt(c,p.active):null,proofs:p.proofs.length,completed,improved,
  skills:[...skills.values()],weeks:[...weeks.values()].sort((a,b)=>b.week.localeCompare(a.week)).slice(0,8)};
}
export const analysisBadges=[
 {id:'analysisImproved',icon:'◇',title:'Aus Erfahrung gelernt',desc:'Eine eigene Problemstellung ohne Drehhilfe nachweislich verbessert.',earned:p=>cleanSolutionAnalysis(p.solutionAnalysis).proofs.length>=1},
 {id:'analysisGrowth',icon:'★',title:'Lernstratege',desc:'Zwei verschiedene Übungsstellungen ohne Drehhilfe nachweislich verbessert.',earned:p=>cleanSolutionAnalysis(p.solutionAnalysis).proofs.length===2}
];
