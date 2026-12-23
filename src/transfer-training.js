/** Three separate skills: diagnose next goal, select a pattern, achieve the actual goal.
 * Only clean first-attempt recognition + selection + legal unassisted execution
 * produce independent transfer evidence. */
import {validMove,applyMove} from './cube-rules.js';
import {TRANSFER_TRACKS,transferGoals,goalOrder,transferMet,transferTask,tasksFor,evaluateTransferOption} from './transfer-catalog.js';
import {algorithmCases} from './algorithm-training-catalog.js';
import {cleanAlgorithmTraining} from './algorithm-training.js';
import {workshopView} from './workshop.js';

export const TRANSFER_LIMIT=150;
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>0&&v<8640000000000000?v:0;
const count=v=>Number.isSafeInteger(v)&&v>=0?Math.min(v,1000000):0;
const phases=['goal','pattern','apply'];
const rowKey=(track,goal)=>track+':'+goal;
const blank=()=>({seen:[],recognized:[],selected:[],solved:[],proofs:[],goalMisses:0,patternMisses:0,helped:0,limited:0,abandoned:0,lastAt:0});
export const emptyTransferTraining=()=>({version:1,items:{},active:null,lastTrack:'beginner'});
function cleanItem(raw,track,goal){
 const item=blank(),ids=new Set(tasksFor(track,goal).map(t=>t.id));
 const arr=x=>Array.isArray(x)?[...new Set(x.slice(0,ids.size*4).filter(id=>ids.has(id)))]:[];
 item.seen=arr(raw?.seen);
 for(const key of ['recognized','selected','solved'])item[key]=arr(raw?.[key]).filter(id=>item.seen.includes(id));
 item.proofs=arr(raw?.proofs).filter(id=>item.recognized.includes(id)&&item.selected.includes(id)&&item.solved.includes(id));
 for(const k of ['goalMisses','patternMisses','helped','limited','abandoned'])item[k]=count(raw?.[k]);
 item.lastAt=time(raw?.lastAt);return item;
}
const unique=a=>new Set(a).size===a.length;
export function replayTransfer(a){
 const task=transferTask(a?.taskId);
 if(!task||!uuid(a.runId)||!Array.isArray(a.goalChoices)||!Array.isArray(a.patternChoices)||!Array.isArray(a.moves)||!Array.isArray(a.hints)||
  a.goalChoices.length>goalOrder(task.track).length||a.patternChoices.length>task.options.length||a.moves.length>TRANSFER_LIMIT||a.hints.length>3||
  !unique(a.goalChoices)||!unique(a.patternChoices)||!unique(a.hints)||a.hints.some(h=>!phases.includes(h)))return null;
 const goalCorrect=a.goalChoices.at(-1)===task.goal;
 if(a.goalChoices.some((g,i)=>!goalOrder(task.track).includes(g)||g===task.goal&&i!==a.goalChoices.length-1))return null;
 if(!goalCorrect&&(a.patternChoices.length||a.moves.length||a.hints.some(h=>h!=='goal')))return null;
 const evaluations=a.patternChoices.map(id=>evaluateTransferOption(task,id));
 if(evaluations.some((e,i)=>!e||e.success&&i!==evaluations.length-1))return null;
 const patternCorrect=!!evaluations.at(-1)?.success;
 if(!patternCorrect&&(a.moves.length||a.hints.includes('apply')))return null;
 let state=task.initial;
 for(const move of a.moves){if(!validMove(move)||transferMet(task.goal,state))return null;state=applyMove(state,move);}
 const success=patternCorrect&&transferMet(task.goal,state),limited=!success&&a.moves.length===TRANSFER_LIMIT;
 const phase=!goalCorrect?'goal':!patternCorrect?'pattern':'apply';
 return {task,phase,state,success,limited,finished:success||limited,goalCorrect,patternCorrect,
  goalFirst:goalCorrect&&a.goalChoices.length===1&&!a.hints.includes('goal'),
  patternFirst:patternCorrect&&a.patternChoices.length===1&&!a.hints.includes('pattern'),
  independent:success&&a.goalChoices.length===1&&a.patternChoices.length===1&&!a.hints.length,
  lastChoice:evaluations.at(-1)||null,chosen:patternCorrect?a.patternChoices.at(-1):null};
}
export function cleanTransferTraining(raw){
 const p=emptyTransferTraining();if(raw?.version!==1)return p;
 for(const track of Object.keys(TRANSFER_TRACKS))for(const goal of goalOrder(track)){
  const key=rowKey(track,goal);if(raw.items?.[key])p.items[key]=cleanItem(raw.items[key],track,goal);
 }
 if(Object.hasOwn(TRANSFER_TRACKS,raw.lastTrack))p.lastTrack=raw.lastTrack;
 const a=raw.active,t=transferTask(a?.taskId);
 if(t&&p.items[rowKey(t.track,t.goal)]?.seen.includes(t.id)&&uuid(a.runId)&&Array.isArray(a.goalChoices)&&a.goalChoices.length<=8&&Array.isArray(a.patternChoices)&&a.patternChoices.length<=4&&Array.isArray(a.moves)&&a.moves.length<=TRANSFER_LIMIT&&Array.isArray(a.hints)&&a.hints.length<=3){
  const copy={taskId:t.id,runId:a.runId,goalChoices:[...a.goalChoices],patternChoices:[...a.patternChoices],moves:[...a.moves],hints:[...a.hints]};
  if(replayTransfer(copy)){p.active=copy;p.lastTrack=t.track;}
 }
 return p;
}
function preparedGoals(profile,track){
 const items=cleanAlgorithmTraining(profile.algorithmTraining).items;
 const g=new Set();
 for(const c of algorithmCases)if(items[c.id]?.chainPassed){
  const belongs=track==='beginner'?c.family==='Anfängermethode':c.family!=='Anfängermethode'||c.lesson==='cross';
  if(!belongs)continue;
  const goal=track==='cfop'?(c.id==='method-ollCorners'?'oll':c.family==='PLL'?'solved':c.lesson):c.lesson;
  if(goalOrder(track).includes(goal))g.add(goal);
 }
 return g;
}
function recommendation(profile,p,track,now){
 const rows=goalOrder(track).map(goal=>({goal,item:p.items[rowKey(track,goal)]||blank(),total:tasksFor(track,goal).length}));
 const prepared=preparedGoals(profile,track),workshop=workshopView(profile,now).next?.id;
 const weak=rows.filter(r=>r.total&&r.item.proofs.length<2),pool=weak.length?weak:rows.filter(r=>r.total);
 const recent=pool.filter(r=>r.item.lastAt&&r.item.seen.length>r.item.proofs.length&&r.item.proofs.length<2).sort((a,b)=>b.item.lastAt-a.item.lastAt)[0];
 // Recent weakness first, then a completed V33 pattern, then a related workshop goal.
 const next=recent||pool.find(r=>prepared.has(r.goal))||pool.find(r=>r.goal===workshop)||pool[0];
 return {rows,next,reason:recent?'Wiederhole eine noch nicht gefestigte Fähigkeit an einem anderen Startbild.':next&&prepared.has(next.goal)?'Wende ein in V33 bestätigtes Bewegungsmuster in einem neuen Zusammenhang an.':'Trainiere die nächste noch nicht gefestigte Fähigkeit.'};
}
export function transferTrainingView(profile,track,now=Date.now()){
 const p=cleanTransferTraining(profile.transferTraining);
 track=Object.hasOwn(TRANSFER_TRACKS,track)?track:p.lastTrack;
 const r=recommendation(profile,p,track,now),all=Object.values(p.items);
 return {...r,track,active:p.active,replay:replayTransfer(p.active),
  confirmed:r.rows.filter(r=>r.item.proofs.length>=2).length,
  independent:all.reduce((n,x)=>n+x.proofs.length,0),recognized:all.reduce((n,x)=>n+x.recognized.length,0),
  selected:all.reduce((n,x)=>n+x.selected.length,0),solved:all.reduce((n,x)=>n+x.solved.length,0)};
}
const fields=(x,keys)=>Object.keys(x).every(k=>keys.includes(k)||k==='revision'||k==='actionId');
const add=(a,id)=>{if(!a.includes(id))a.push(id);};
function chooseTask(p,track,goal,runId){
 const bank=tasksFor(track,goal),item=p.items[rowKey(track,goal)]||blank();
 const fresh=bank.filter(t=>!item.seen.includes(t.id));
 const unseenProof=bank.filter(t=>!item.proofs.includes(t.id)&&t.id!==p.active?.taskId);
 const other=bank.filter(t=>t.id!==p.active?.taskId);
 const pool=fresh.length?fresh:unseenProof.length?unseenProof:other.length?other:bank;
 return pool[parseInt(runId.replaceAll('-','').slice(0,8),16)%pool.length];
}
export function transferTrainingAction(profile,input,now=Date.now(),makeId=()=>crypto.randomUUID()){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const p=cleanTransferTraining(profile.transferTraining),a=p.active,v=replayTransfer(a);
 if(input.kind==='start'){
  if(!fields(input,['kind','track'])||!Object.hasOwn(TRANSFER_TRACKS,input.track)||a&&!v?.finished)return null;
  const runId=makeId();if(!uuid(runId))return null;
  const r=recommendation(profile,p,input.track,now),goal=r.next?.goal;
  if(!goal)return null;
  const task=chooseTask(p,input.track,goal,runId),item=p.items[rowKey(task.track,task.goal)]??=blank();
  add(item.seen,task.id);item.lastAt=time(now);p.lastTrack=task.track;
  p.active={taskId:task.id,runId,goalChoices:[],patternChoices:[],moves:[],hints:[]};return p;
 }
 if(!a||!v||v.finished||input.runId!==a.runId)return null;
 const task=v.task,item=p.items[rowKey(task.track,task.goal)];
 if(input.kind==='stop'&&fields(input,['kind','runId'])){item.abandoned=count(item.abandoned+1);item.lastAt=time(now);p.active=null;return p;}
 if(input.kind==='hint'&&fields(input,['kind','runId'])&&!a.hints.includes(v.phase)){a.hints.push(v.phase);item.helped=count(item.helped+1);item.lastAt=time(now);return p;}
 if(input.kind==='goal'&&v.phase==='goal'&&fields(input,['kind','runId','choice'])&&goalOrder(task.track).includes(input.choice)&&!a.goalChoices.includes(input.choice)){
  a.goalChoices.push(input.choice);
  if(input.choice===task.goal){if(a.goalChoices.length===1&&!a.hints.includes('goal'))add(item.recognized,task.id);}
  else item.goalMisses=count(item.goalMisses+1);
 }else if(input.kind==='pattern'&&v.phase==='pattern'&&fields(input,['kind','runId','choice'])&&task.options.includes(input.choice)&&!a.patternChoices.includes(input.choice)){
  a.patternChoices.push(input.choice);
  if(evaluateTransferOption(task,input.choice).success){if(a.patternChoices.length===1&&!a.hints.includes('pattern'))add(item.selected,task.id);}
  else item.patternMisses=count(item.patternMisses+1);
 }else if(input.kind==='turn'&&v.phase==='apply'&&fields(input,['kind','runId','move'])&&validMove(input.move)){
  a.moves.push(input.move);
  const result=replayTransfer(a);if(!result)return null;
  if(result.success){add(item.solved,task.id);if(result.independent)add(item.proofs,task.id);}
  else if(result.limited)item.limited=count(item.limited+1);
 }else return null;
 item.lastAt=time(now);return p;
}
export const transferBadges=[
 {id:'transferFirst',icon:'◇',title:'Vom Muster zum Ziel',desc:'Eine neue Aufgabe richtig erkannt, ausgewählt und ohne Hilfe gelöst.',earned:p=>Object.values(cleanTransferTraining(p.transferTraining).items).some(x=>x.proofs.length)},
 {id:'transferStable',icon:'◆',title:'Transfer-Sicherheit',desc:'Zwei verschiedene Startbilder derselben Fähigkeit unabhängig gelöst.',earned:p=>Object.values(cleanTransferTraining(p.transferTraining).items).some(x=>x.proofs.length>=2)},
 {id:'transferPath',icon:'★',title:'Selbstständiger Stratege',desc:'Alle Fähigkeiten einer Lösungsroute an je zwei verschiedenen Startbildern bestätigt.',earned:p=>{const t=cleanTransferTraining(p.transferTraining);return Object.keys(TRANSFER_TRACKS).some(track=>goalOrder(track).every(goal=>t.items[rowKey(track,goal)]?.proofs.length>=2));}}
];
