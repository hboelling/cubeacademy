/** V38: state-derived Socratic questions and legal plan simulation.
 * The player supplies choices and moves, never answers, start states or scores.
 * Both browser guest and authenticated Node API use the same event replay. */
import {SOLVED,grid,applyMove,validMoves,scramble,stateFromMoves} from './cube-rules.js';
import {inspectCube} from './physical-rules.js';
import {assessGoal,explainMove} from './coach.js';
import {locatePiece,positionLabel} from './intuition.js';
import {goalOrder,transferMet,nextTransferGoal,tasksFor,transferTask} from './transfer-catalog.js';
import {practiceGoal} from './solution-analysis.js';
import {reviewTrainingView} from './review-training.js';

export const DIALOG_LIMIT=Object.freeze({plan:12,turns:480,events:640,rounds:100,records:8});
export const DIALOG_GOALS=Object.freeze([...goalOrder('beginner')]);
export const EFFECTS=Object.freeze({more:'Mehr Zielsteine stimmen',same:'Gleich viele Zielsteine stimmen',less:'Weniger Zielsteine stimmen'});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>0&&v<8640000000000000?v:0;
const fields=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k));
const inputFields=(x,keys)=>fields(x,[...keys,'revision','actionId']);
const states=['Aktiv','Bestanden','Abgebrochen','Limit'];
const posKey=p=>p.join(',');
const positions=[...new Set(grid.map(g=>posKey(g.pos)))].filter(k=>k.split(',').filter(x=>x!=='0').length>=2);
const groups=positions.map(key=>({key,indices:grid.flatMap((g,i)=>posKey(g.pos)===key?[i]:[])}));
export const emptySolutionDialog=()=>({version:1,active:null,records:[]});
const goalAt=s=>nextTransferGoal('beginner',s);
const score=(goal,s)=>assessGoal(s,goal);
export const positionOptions=key=>positions.filter(p=>p.split(',').filter(x=>x!=='0').length===key.length).map(id=>({id,label:positionLabel(id)}));
const pieceSet=state=>groups.map(g=>[...g.indices.map(i=>state[i])].sort().join(''));

/** Show several genuinely missing goal pieces and non-pending distractors.
 * Any displayed pending piece is accepted, not a single prescribed one. */
export function dialogPieces(state,goal){
 if(!DIALOG_GOALS.includes(goal))return [];
 const pending=score(goal,state).pending;
 const good=new Set(pending.map(p=>p.key));
 const keys=[...pending.slice(0,3).map(p=>p.key),...pieceSet(state).filter(k=>!good.has(k)).sort().slice(0,2)];
 return [...new Set(keys)].sort().map(key=>{
  const p=locatePiece(state,key);return {key,label:p.label,position:positionLabel(posKey(p.pos)),indices:p.indices,pos:p.pos,correct:good.has(key)};
 });
}
/** Compare an entire legal planned group. Intermediate losses are not classified
 * as errors; the actual endpoint determines the score and restored goals. */
export function evaluateDialogPlan(state,goal,piece,plan){
 if(!DIALOG_GOALS.includes(goal)||!inspectCube(state).ok||!validMoves(plan,DIALOG_LIMIT.plan)||!plan.length||
  !score(goal,state).pending.some(p=>p.key===piece))return null;
 const before=locatePiece(state,piece),frames=[state];
 for(const move of plan)frames.push(applyMove(frames.at(-1),move));
 const afterState=frames.at(-1),after=locatePiece(afterState,piece),a=score(goal,state),b=score(goal,afterState);
 const old=new Set(a.pending.map(p=>p.key)),remaining=new Set(b.pending.map(p=>p.key));
 const gained=a.pending.filter(p=>!remaining.has(p.key)),lost=b.pending.filter(p=>!old.has(p.key));
 const prior=DIALOG_GOALS.filter(g=>transferMet(g,state)),displaced=prior.filter(g=>!transferMet(g,afterState));
 const restored=prior.filter(g=>frames.slice(1,-1).some(s=>!transferMet(g,s))&&transferMet(g,afterState));
 const effect=b.correct>a.correct?'more':b.correct<a.correct?'less':'same';
 return {before,after,afterState,frames,position:posKey(after.pos),effect,beforeCount:a.correct,afterCount:b.correct,total:a.total,
  pending:remaining.has(piece),reached:transferMet(goal,afterState),gained,lost,displaced,restored,changed:state!==afterState};
}
const newRound=()=>({piece:null,pieceChoices:[],plan:null,position:null,effect:null,hints:0});
function startValid(run){
 if(!run||!uuid(run.runId)||!time(run.startedAt)||!inspectCube(run.initial).ok||!Array.isArray(run.events)||run.events.length>DIALOG_LIMIT.events||!['practice','full'].includes(run.mode))return false;
 if(run.mode==='full')return run.taskId===null&&goalAt(run.initial)==='cross';
 const task=transferTask(run.taskId);return !!task&&task.track==='beginner'&&task.initial===run.initial&&goalAt(run.initial)===task.goal;
}
export function replaySolutionDialog(run){
 if(!startValid(run))return null;
 let state=run.initial,goal=null,goalInitial=null,phase='goal',goalChoices=[],round=newRound(),evaluation=null,lastFeedback=null,lastPlan=null,turns=0,done=false;
 const rounds=[],seen=new Set([state]),seenPlans=new Set();let loops=0,hints=0,goalMisses=0,pieceMisses=0;
 for(const e of run.events){
  if(done||turns>=DIALOG_LIMIT.turns||rounds.length>=DIALOG_LIMIT.rounds||!e)return null;
  if(fields(e,['goal'])&&Object.hasOwn(e,'goal')&&phase==='goal'&&DIALOG_GOALS.includes(e.goal)&&!goalChoices.includes(e.goal)){
   goalChoices.push(e.goal);
   const correct=e.goal===goalAt(state);lastFeedback={kind:'goal',choice:e.goal,correct};
   if(correct){goal=e.goal;goalInitial=state;phase='piece';}else goalMisses++;
   continue;
  }
  if(fields(e,['piece'])&&Object.hasOwn(e,'piece')&&phase==='piece'){
   const p=dialogPieces(state,goal).find(p=>p.key===e.piece);if(!p||round.pieceChoices.includes(e.piece))return null;
   round.pieceChoices.push(e.piece);lastFeedback={kind:'piece',piece:p.key,correct:p.correct};
   if(p.correct){round.piece=p.key;phase='plan';}else pieceMisses++;
   continue;
  }
  if(e==='hint'&&phase==='plan'&&round.hints<2){round.hints++;hints++;continue;}
  if(fields(e,['plan'])&&Object.hasOwn(e,'plan')&&phase==='plan'&&validMoves(e.plan,Math.min(DIALOG_LIMIT.plan,DIALOG_LIMIT.turns-turns))&&e.plan.length){
   evaluation=evaluateDialogPlan(state,goal,round.piece,e.plan);if(!evaluation)return null;
   round.plan=[...e.plan];phase='position';lastFeedback=null;continue;
  }
  if(fields(e,['position'])&&Object.hasOwn(e,'position')&&phase==='position'&&positionOptions(round.piece).some(p=>p.id===e.position)){
   round.position=e.position;phase='effect';lastFeedback=null;continue;
  }
  if(fields(e,['effect'])&&Object.hasOwn(e,'effect')&&phase==='effect'&&typeof e.effect==='string'&&Object.hasOwn(EFFECTS,e.effect)){
   round.effect=e.effect;phase='result';lastFeedback=null;continue;
  }
  if((e==='apply'||e==='discard')&&phase==='result'){
   const applied=e==='apply',positionCorrect=round.position===evaluation.position,effectCorrect=round.effect===evaluation.effect;
   const planKey=state+'|'+round.plan.join(' '),novel=!seenPlans.has(planKey);seenPlans.add(planKey);
   const independent=applied&&novel&&evaluation.changed&&positionCorrect&&effectCorrect&&!round.hints&&goalChoices.length===1&&round.pieceChoices.length===1;
   const context={track:'beginner',target:goal,initial:goalInitial};
   const reached=applied&&practiceGoal(context,evaluation.afterState);
   const row={goal,initial:state,piece:round.piece,plan:[...round.plan],positionCorrect,effectCorrect,hints:round.hints,
    pieceMisses:round.pieceChoices.length-1,goalMisses:goalChoices.length-1,applied,independent,novel,reached,changed:evaluation.changed,
    beforeCount:evaluation.beforeCount,afterCount:evaluation.afterCount,displaced:[...evaluation.displaced],restored:[...evaluation.restored]};
   rounds.push(row);
   lastPlan={...row,positionAnswer:round.position,effectAnswer:round.effect,evaluation};
   if(applied){turns+=round.plan.length;state=evaluation.afterState;if(seen.has(state))loops++;seen.add(state);}
   if(reached){
    if(run.mode==='practice'||state===SOLVED){done=true;phase='done';}
    else{goal=null;goalInitial=null;goalChoices=[];phase='goal';}
   }else{phase='piece';goalChoices=[goal];}
   // An incorrect/dismissed round is retained for diagnosis, not counted as a turn.
   round=newRound();evaluation=null;lastFeedback=null;continue;
  }
  return null;
 }
 const limited=!done&&(turns===DIALOG_LIMIT.turns||rounds.length===DIALOG_LIMIT.rounds||run.events.length===DIALOG_LIMIT.events);
 const correct=rounds.filter(r=>r.applied&&r.positionCorrect&&r.effectCorrect).length;
 const distinct=new Set(rounds.filter(r=>r.independent).map(r=>r.initial));
 return {state,goal,goalInitial,phase,goalChoices,round,evaluation,lastFeedback,lastPlan,turns,loops,hints,goalMisses,pieceMisses,rounds,done,limited,
  correct,independent:distinct.size,firstOpen:goalAt(state),score:goal?score(goal,state):null};
}
function cleanRun(raw){
 if(!raw||!states.includes(raw.state))return null;
 const run={runId:raw.runId,mode:raw.mode,taskId:raw.taskId,initial:raw.initial,events:raw.events,state:raw.state,startedAt:time(raw.startedAt),finishedAt:time(raw.finishedAt)};
 const v=replaySolutionDialog(run);
 if(!v||v.done!==(run.state==='Bestanden')||v.limited!==(run.state==='Limit')||
  (run.state==='Aktiv'?run.finishedAt!==0:!run.finishedAt||run.finishedAt<run.startedAt))return null;
 // Vue profiles may contain reactive proxies, so copy validated event fields explicitly.
 return {...run,events:run.events.map(e=>typeof e==='string'?e:e.plan?{plan:[...e.plan]}:{...e})};
}
export function cleanSolutionDialog(raw){
 const p=emptySolutionDialog();if(raw?.version!==1)return p;
 p.active=cleanRun(raw.active);
 const ids=new Set([p.active?.runId]);
 if(Array.isArray(raw.records))for(const r of raw.records.slice(0,DIALOG_LIMIT.records)){
  const run=cleanRun(r);if(run&&run.state!=='Aktiv'&&!ids.has(run.runId)){p.records.push(run);ids.add(run.runId);}
 }
 return p;
}
export function solutionDialogAction(profile,input,now=Date.now(),makeId=()=>crypto.randomUUID(),makeScramble=scramble){
 if(!input||typeof input!=='object'||Array.isArray(input)||!time(now))return null;
 const p=cleanSolutionDialog(profile.solutionDialog),r=p.active;
 if(input.kind==='start'){
  if(r?.state==='Aktiv'||!['practice','full'].includes(input.mode)||!inputFields(input,input.mode==='practice'?['kind','mode','goal']:['kind','mode']))return null;
  const recent=new Set([r,...p.records].filter(Boolean).map(a=>a.initial));
  let initial=null,taskId=null;
  if(input.mode==='practice'){
   if(!DIALOG_GOALS.includes(input.goal))return null;
   const pool=tasksFor('beginner',input.goal),fresh=pool.filter(t=>!recent.has(t.initial)),eligible=fresh.length?fresh:pool.filter(t=>t.initial!==r?.initial);
   const task=eligible[0]||pool[0];if(!task)return null;initial=task.initial;taskId=task.id;
  }else{
   for(let i=0;i<8;i++){const seq=makeScramble(20);if(!validMoves(seq,20)||seq.length!==20)return null;const s=stateFromMoves(seq);if(goalAt(s)==='cross'&&!recent.has(s)){initial=s;break;}}
  }
  const runId=makeId();if(!initial||!uuid(runId)||[r,...p.records].some(a=>a?.runId===runId))return null;
  if(r)p.records=[r,...p.records].slice(0,DIALOG_LIMIT.records);
  p.active={runId,mode:input.mode,taskId,initial,events:[],state:'Aktiv',startedAt:now,finishedAt:0};return p;
 }
 if(r?.state!=='Aktiv'||input.runId!==r.runId||now<r.startedAt)return null;
 if(input.kind==='stop'&&inputFields(input,['kind','runId'])){r.state='Abgebrochen';r.finishedAt=now;return p;}
 let event;
 if(input.kind==='goal'&&inputFields(input,['kind','runId','choice'])&&typeof input.choice==='string')event={goal:input.choice};
 else if(input.kind==='piece'&&inputFields(input,['kind','runId','choice'])&&typeof input.choice==='string')event={piece:input.choice};
 else if(input.kind==='plan'&&inputFields(input,['kind','runId','moves'])&&validMoves(input.moves,DIALOG_LIMIT.plan))event={plan:[...input.moves]};
 else if(input.kind==='position'&&inputFields(input,['kind','runId','choice'])&&typeof input.choice==='string')event={position:input.choice};
 else if(input.kind==='effect'&&inputFields(input,['kind','runId','choice'])&&typeof input.choice==='string')event={effect:input.choice};
 else if(['apply','discard','hint'].includes(input.kind)&&inputFields(input,['kind','runId']))event=input.kind;
 else return null;
 r.events.push(event);const result=replaySolutionDialog(r);if(!result)return null;
 if(result.done){r.state='Bestanden';r.finishedAt=now;}else if(result.limited){r.state='Limit';r.finishedAt=now;}
 return p;
}
function statsFor(p){
 const runs=[p.active,...p.records].filter(Boolean),skills=new Map(),evidence=new Set(),solved=new Set();
 let applied=0,predictions=0,discarded=0;
 for(const run of runs){
  const v=replaySolutionDialog(run);
  for(const r of v.rounds){
   const item=skills.get(r.goal)||{goal:r.goal,rounds:0,correct:0,goalErrors:0,pieceErrors:0,positionErrors:0,effectErrors:0,helped:0,discarded:0};
   item.rounds++;item.goalErrors+=r.goalMisses;item.pieceErrors+=r.pieceMisses;if(!r.positionCorrect)item.positionErrors++;if(!r.effectCorrect)item.effectErrors++;if(r.hints)item.helped++;
   if(r.applied){applied++;if(r.positionCorrect&&r.effectCorrect){predictions++;item.correct++;}if(r.independent)evidence.add(r.initial);}
   else{discarded++;item.discarded++;}
   skills.set(r.goal,item);
  }
  if(v.done&&v.independent>0&&!v.hints)solved.add(run.initial);
 }
 return {skills:[...skills.values()],applied,predictions,discarded,evidence:evidence.size,solved:solved.size};
}
export const dialogStats=raw=>statsFor(cleanSolutionDialog(raw));
export function solutionDialogView(profile){
 const p=cleanSolutionDialog(profile.solutionDialog),v=replaySolutionDialog(p.active),stats=statsFor(p);
 const need=s=>s.goalErrors+s.pieceErrors+s.positionErrors+s.effectErrors+s.helped+s.discarded;
 const weak=[...stats.skills].filter(s=>need(s)>0).sort((a,b)=>need(b)-need(a))[0];
 const review=weak?null:reviewTrainingView(profile).rows.find(r=>!r.example&&r.due&&r.row.source.track==='beginner');
 const suggested=weak?.goal||review?.row.source.target||'cross';
 const recommendation=weak?'Die bisherigen Vorhersagen oder Hilfen zeigen hier weiteren Übungsbedarf.':review?'Dieses Teilziel ist in deinem persönlichen Wiederholungsplan fällig.':'Beginne mit einem kurzen Dialog zum weißen Kreuz.';
 return {...stats,active:p.active,replay:v,suggested,recommendation,
  pieces:v?.phase==='piece'?dialogPieces(v.state,v.goal):[],positions:v?.round.piece?positionOptions(v.round.piece):[]};
}
export const dialogBadges=[
 {id:'dialogPrediction',icon:'◇',title:'Vorausschauend gedacht',desc:'An drei verschiedenen Ausgangszuständen Position und Zielwirkung korrekt vorhergesagt, den Plan ausgeführt und keine Hilfe verwendet.',earned:p=>dialogStats(p.solutionDialog).evidence>=3},
 {id:'dialogSolution',icon:'★',title:'Vom Denken zum Handeln',desc:'Eine Dialogaufgabe erfolgreich beendet, mindestens einen Plan eigenständig korrekt vorhergesagt und keine Dreh- oder Denkhilfe angefordert.',earned:p=>dialogStats(p.solutionDialog).solved>=1}
];
export function dialogPlanExplanation(evaluation,plan,goal){return explainMove(evaluation.frames[0],plan,goal);}
