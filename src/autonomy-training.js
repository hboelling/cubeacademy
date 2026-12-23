/** V39: support fading for the seven cumulative beginner goals.
 * Progress is derived from bounded, server-selected, replayable attempts.
 * No client-provided difficulty, result, score, start state or badge. */
import {SOLVED,applyMove,validMove,validMoves,stateFromMoves,scramble} from './cube-rules.js';
import {goalOrder,transferMet,nextTransferGoal,tasksFor,transferTask} from './transfer-catalog.js';
import {practiceGoal} from './solution-analysis.js';
import {dialogStats,cleanSolutionDialog} from './solution-dialog.js';
import {reviewTrainingView,cleanReviewTraining} from './review-training.js';
import {cleanTransferTraining} from './transfer-training.js';

export const AUTONOMY_GOALS=Object.freeze([...goalOrder('beginner')]);
export const AUTONOMY_LEVELS=Object.freeze(['Ohne Coach','Reduziert','Erklärt']);
export const AUTONOMY_LIMIT=Object.freeze({practiceTurns:160,fullTurns:480,history:6,hints:2});
const FULL='full';
const scopes=[...AUTONOMY_GOALS,FULL];
const states=['Aktiv','Bestanden','Abgebrochen','Limit'];
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>0&&v<8640000000000000?v:0;
const fields=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k)||k==='revision'||k==='actionId');
const maxTurns=scope=>scope===FULL?AUTONOMY_LIMIT.fullTurns:AUTONOMY_LIMIT.practiceTurns;
export const emptyAutonomyTraining=()=>({version:1,active:null,records:{},lastRunId:null});

function initialFor(a){
 if(a.scope===FULL){
  if(a.taskId!==null||a.level!==0||!validMoves(a.mix,20)||a.mix.length!==20)return null;
  const s=stateFromMoves(a.mix);return nextTransferGoal('beginner',s)==='cross'?s:null;
 }
 const task=transferTask(a.taskId);
 return a.mix===null&&task?.track==='beginner'&&task.goal===a.scope&&nextTransferGoal('beginner',task.initial)===a.scope?task.initial:null;
}
export function replayAutonomy(a){
 if(!a||!scopes.includes(a.scope)||!states.includes(a.state)||!uuid(a.runId)||!time(a.startedAt)||
  !Number.isInteger(a.level)||a.level<0||a.level>2||!Array.isArray(a.events)||a.events.length>maxTurns(a.scope)+AUTONOMY_LIMIT.hints)return null;
 const initial=initialFor(a);if(!initial)return null;
 const context={track:'beginner',target:a.scope,initial};
 let state=initial,turns=0,hints=0,loops=0,done=false;
 const seen=new Set([initial]),moves=[];
 for(const event of a.events){
  if(done||turns>=maxTurns(a.scope))return null;
  if(event==='hint'){if(a.scope===FULL||hints>=AUTONOMY_LIMIT.hints)return null;hints++;continue;}
  if(!validMove(event))return null;
  state=applyMove(state,event);moves.push(event);turns++;
  if(seen.has(state))loops++;seen.add(state);
  done=a.scope===FULL?state===SOLVED:practiceGoal(context,state);
 }
 const limited=!done&&turns===maxTurns(a.scope);
 return {initial,state,turns,hints,loops,moves,done,limited,
  independent:done&&a.level===0&&hints===0,
  // This is a prompt to OFFER help, not a mistake classification.
  offerHelp:a.scope!==FULL&&!done&&(loops>=2||turns>=20),
  open:nextTransferGoal('beginner',state),
  lost:AUTONOMY_GOALS.filter(g=>transferMet(g,initial)&&!transferMet(g,state))};
}
function cleanAttempt(a,active){
 const v=replayAutonomy(a);
 if(!v||v.done!==(a.state==='Bestanden')||v.limited!==(a.state==='Limit')||
  (active?a.state!=='Aktiv'||a.finishedAt!==0:a.state==='Aktiv'||!time(a.finishedAt)||a.finishedAt<a.startedAt))return null;
 return {runId:a.runId,scope:a.scope,taskId:a.taskId,mix:a.mix===null?null:[...a.mix],level:a.level,events:[...a.events],state:a.state,startedAt:a.startedAt,finishedAt:a.finishedAt};
}
function nextLevel(a,v){
 return v.done&&!v.hints?Math.max(0,a.level-1):Math.min(2,a.level+1);
}
export function cleanAutonomyTraining(raw){
 const p=emptyAutonomyTraining();if(raw?.version!==1)return p;
 const ids=new Set();
 for(const scope of scopes){
  const input=raw.records?.[scope];if(!Array.isArray(input))continue;
  const records=[];
  // Stored newest first; validate chronological consistency among retained rows.
  for(const entry of input.slice(0,AUTONOMY_LIMIT.history).reverse()){
   const r=cleanAttempt(entry,false),prev=records.at(-1);
   if(!r||r.scope!==scope||ids.has(r.runId)||prev&&r.startedAt<prev.finishedAt)continue;
   if(scope!==FULL&&prev&&r.level!==nextLevel(prev,replayAutonomy(prev)))continue;
   ids.add(r.runId);records.push(r);
  }
  if(records.length)p.records[scope]=records.reverse();
 }
 const a=cleanAttempt(raw.active,true);
 if(a&&!ids.has(a.runId)){
  const prev=p.records[a.scope]?.[0];
  const newest=Math.max(0,...Object.values(p.records).flat().map(x=>x.finishedAt));
  if(a.startedAt>=newest&&(!prev||a.scope===FULL||a.level===nextLevel(prev,replayAutonomy(prev))))p.active=a;
 }
 p.lastRunId=ids.has(raw.lastRunId)?raw.lastRunId:null;
 return p;
}
function skillFor(p,goal){
 const records=p.records[goal]||[],last=records[0],v=last&&replayAutonomy(last);
 const level=last?nextLevel(last,v):2;
 const evidence=new Set();
 // A lapse or assisted task breaks the chain. Earlier coached successes are not proof.
 for(const a of records){
  const result=replayAutonomy(a);
  if(!result.independent)break;
  evidence.add(result.initial);
 }
 return {goal,level,proofs:Math.min(2,evidence.size),mastered:evidence.size>=2,
  attempts:records.length,last,lastReplay:v,needsHelp:!!last&&(!v.done||v.hints>0)};
}
function knownStarts(profile,p){
 const known=new Set(Object.values(p.records).flat().map(initialFor));
 const d=cleanSolutionDialog(profile.solutionDialog);
 for(const a of [d.active,...d.records].filter(Boolean))known.add(a.initial);
 for(const item of Object.values(cleanTransferTraining(profile.transferTraining).items))for(const id of item.seen)known.add(transferTask(id)?.initial);
 for(const item of Object.values(cleanReviewTraining(profile.reviewTraining).items)){known.add(item.source.initial);for(const id of item.used)known.add(transferTask(id)?.initial);}
 return known;
}
function pickTask(profile,p,goal){
 const pool=tasksFor('beginner',goal),recent=new Set((p.records[goal]||[]).map(initialFor)),known=knownStarts(profile,p);
 return pool.find(t=>!known.has(t.initial))||pool.find(t=>!recent.has(t.initial))||pool.find(t=>t.initial!==initialFor(p.records[goal]?.[0]||{}))||pool[0];
}
function recommendation(profile,p,skills,last){
 const weak=skills.filter(s=>s.needsHelp).sort((a,b)=>b.last.finishedAt-a.last.finishedAt)[0];
 if(last?.scope===FULL&&last.state!=='Bestanden'){
  const open=replayAutonomy(last).open;
  if(open)return {goal:open,reason:'Dieses Teilziel war am Ende des Selbsttests noch offen. Das ist ein Ansatz für die nächste Übung, keine Fehlerdiagnose.'};
 }
 if(weak)return {goal:weak.goal,reason:'Der letzte Technikversuch brauchte Hilfe oder blieb offen. Die Unterstützung wird angepasst.'};
 const observations=dialogStats(profile.solutionDialog).skills;
 const count=s=>s.goalErrors+s.pieceErrors+s.positionErrors+s.effectErrors+s.helped;
 const fromDialog=observations.filter(s=>count(s)>0&&skills.some(k=>k.goal===s.goal&&!k.mastered&&!k.attempts)).sort((a,b)=>count(b)-count(a))[0];
 if(fromDialog)return {goal:fromDialog.goal,reason:'Dein Lösungsdialog zeigt hier noch offene Fragen. Übe diese Technik mit abnehmender Hilfe.'};
 const fromReview=reviewTrainingView(profile).rows.find(r=>!r.example&&r.due&&r.row.source.track==='beginner'&&skills.some(k=>k.goal===r.row.source.target&&!k.mastered&&!k.attempts));
 if(fromReview)return {goal:fromReview.row.source.target,reason:'Diese Technik ist in deinem persönlichen Wiederholungsplan fällig.'};
 // Continue a technique until it is independently confirmed, then move on.
 const next=skills.find(s=>!s.mastered);
 return {goal:next?.goal||null,reason:next?'Löse verschiedene Stellungen mit immer weniger Unterstützung.':'Alle sieben Techniken sind im aktuellen Verlauf bestätigt. Teste jetzt einen vollständig gemischten Würfel.'};
}
function fullProofs(p){
 return new Set((p.records[FULL]||[]).filter(a=>replayAutonomy(a).independent).map(initialFor)).size;
}
export function autonomyTrainingView(profile){
 const p=cleanAutonomyTraining(profile.autonomyTraining),skills=AUTONOMY_GOALS.map(g=>skillFor(p,g));
 const last=Object.values(p.records).flat().find(r=>r.runId===p.lastRunId)||null;
 return {active:p.active,replay:p.active?replayAutonomy(p.active):null,skills,last,lastReplay:last?replayAutonomy(last):null,
  mastered:skills.filter(s=>s.mastered).length,fullProofs:fullProofs(p),recommendation:recommendation(profile,p,skills,last)};
}
export function autonomyTrainingAction(profile,input,now=Date.now(),makeId=()=>crypto.randomUUID(),makeScramble=scramble){
 if(!input||typeof input!=='object'||Array.isArray(input)||!time(now))return null;
 const p=cleanAutonomyTraining(profile.autonomyTraining),a=p.active;
 if(input.kind==='start'){
  if(a||!fields(input,['kind','scope'])||!scopes.includes(input.scope))return null;
  const records=Object.values(p.records).flat(),runId=makeId(),scope=input.scope;
  if(!uuid(runId)||records.some(r=>r.runId===runId||r.finishedAt>now))return null;
  let taskId=null,mix=null,level=0;
  if(scope===FULL){
   const recent=new Set((p.records[FULL]||[]).map(initialFor));
   for(let i=0;i<8;i++){
    const seq=makeScramble(20);if(!validMoves(seq,20)||seq.length!==20)return null;
    const s=stateFromMoves(seq);if(nextTransferGoal('beginner',s)==='cross'&&!recent.has(s)){mix=[...seq];break;}
   }
   if(!mix)return null;
  }else{
   const t=pickTask(profile,p,scope);if(!t)return null;taskId=t.id;level=skillFor(p,scope).level;
  }
  p.active={runId,scope,taskId,mix,level,events:[],state:'Aktiv',startedAt:now,finishedAt:0};return p;
 }
 if(!a||input.runId!==a.runId||now<a.startedAt)return null;
 if(input.kind==='stop'&&fields(input,['kind','runId']))a.state='Abgebrochen';
 else{
  let event;
  if(input.kind==='turn'&&fields(input,['kind','runId','move'])&&validMove(input.move))event=input.move;
  else if(input.kind==='hint'&&fields(input,['kind','runId']))event='hint';else return null;
  a.events.push(event);const result=replayAutonomy(a);if(!result)return null;
  if(result.done)a.state='Bestanden';else if(result.limited)a.state='Limit';
 }
 if(a.state!=='Aktiv'){
  a.finishedAt=now;p.records[a.scope]=[a,...p.records[a.scope]||[]].slice(0,AUTONOMY_LIMIT.history);p.lastRunId=a.runId;p.active=null;
 }
 return p;
}
export const autonomyBadges=[
 {id:'autonomyTechniques',icon:'◇',title:'Sieben Techniken, selbstständig',desc:'Alle sieben Anfängerziele auf zwei unterschiedlichen Stellungen ohne Coach bestätigt.',earned:profile=>{const p=cleanAutonomyTraining(profile.autonomyTraining);return AUTONOMY_GOALS.every(g=>skillFor(p,g).mastered);}},
 {id:'autonomyFull',icon:'★',title:'Mein Würfel, mein Können',desc:'Zwei unterschiedliche 20-Züge-Mischwürfel im Selbsttest ohne App-Hilfe vollständig gelöst.',earned:p=>fullProofs(cleanAutonomyTraining(p.autonomyTraining))>=2}
];
