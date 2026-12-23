import {applyMove,validMove,validMoves,stateFromMoves,scramble,movesOf,SOLVED} from './cube-rules.js';
import {inspectCube} from './physical-rules.js';
import {goals} from './course.js';
import {ollGoal,ollCases,ollVariant} from './oll-engine.js';
import {pllCases,pllVariant} from './pll-engine.js';

export const PHASES=Object.freeze([
 {id:'cross',title:'Weißes Kreuz',goal:'Vier weiße Kanten mit passenden Seitenmitten verbinden.',check:goals.cross,coach:'f2l'},
 {id:'f2l',title:'Vier F2L-Paare',goal:'Vier Eck-Kanten-Paare einsetzen und das Kreuz erhalten.',check:goals.middle,coach:'f2l'},
 {id:'oll',title:'Gelb orientieren',goal:'Alle neun gelben Sticker auf der Unterseite ausrichten. F2L bleibt gelöst.',check:ollGoal,coach:'oll'},
 {id:'pll',title:'Letzte Steine platzieren',goal:'Alle Ecken und Kanten an ihre tatsächlichen Zielplätze bringen.',check:goals.solved,coach:'pll'}
]);
export const MAX_EVENTS=360,MAX_MOVES=320,MAX_PLANS=12,MAX_RECORDS=12;
const UI_MODES=['guided','solo'],SCOPES=['full',...PHASES.map(p=>p.id)],UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<8640000000000000?n:0;
const fields=(x,allowed)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k)||k==='revision'||k==='actionId');
const plain=(x,allowed)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k));
const indexOf=scope=>scope==='full'?3:PHASES.findIndex(p=>p.id===scope);
const firstOpen=s=>PHASES.findIndex(p=>!p.check(s));
export const emptyIndependence=()=>({version:1,active:null,records:[],proofs:[]});
const f2lStarts=["R D R'","F' D' F","L D2 L'","B D B'","R D R' L D L'","R D R' D F' D' F","R D R' D'"].map(x=>stateFromMoves(movesOf(x)));
function initialValid(s,scope){
 if(!inspectCube(s).ok||s===SOLVED)return false;
 return scope==='full'?firstOpen(s)===0:firstOpen(s)===indexOf(scope);
}
const pick=(arr,random)=>arr[Math.min(arr.length-1,Math.max(0,Math.floor(random()*arr.length)))];
function startState(scope,recent,random,makeScramble){
 let fallback=null;
 for(let i=0;i<8;i++){
  let s;
  if(scope==='full'||scope==='cross'){
   const seq=makeScramble(scope==='full'?20:12);
   if(!validMoves(seq,25)||seq.length<(scope==='full'?20:12))return null;
   s=stateFromMoves(seq);
  }else if(scope==='f2l')s=pick(f2lStarts,random);
  else if(scope==='oll')s=ollVariant(pick(ollCases(),random).id,Math.min(3,Math.floor(random()*4)));
  else s=pllVariant(pick(pllCases(),random).id,Math.min(3,Math.floor(random()*4)));
  if(initialValid(s,scope)){if(!recent.includes(s))return s;fallback=s;}
 }
 return scope==='full'?null:fallback;
}
const row=(phase,i,start,end)=>({id:phase.id,started:i>=start&&i<=end,reached:false,turns:0,loops:0,undos:0,hints:0,plans:0,correct:0});
const planValid=e=>plain(e,['moves','predict'])&&validMoves(e.moves,4)&&e.moves.length>0&&typeof e.predict==='boolean';
// Derive all results from the initial state and bounded event log. Milestones
// track first cumulative completion, never infer an error from a transient
// broken layer inside an algorithm.
export function replayIndependence(run){
 if(!run||!SCOPES.includes(run.scope)||!UI_MODES.includes(run.mode)||!initialValid(run.initial,run.scope)||!Array.isArray(run.events)||run.events.length>MAX_EVENTS)return null;
 const start=firstOpen(run.initial),end=indexOf(run.scope),rows=PHASES.map((p,i)=>row(p,i,start,end));
 if(start>end)return null;
 const scaffold=run.scaffold;if(!Array.isArray(scaffold)||scaffold.length!==4||!scaffold.every(x=>Number.isInteger(x)&&x>=0&&x<=2)||run.mode==='solo'&&scaffold.some(Boolean))return null;
 let state=run.initial,phase=start,turns=0,plans=0,lastPlan=null,done=false,seen=new Set([state]);const stack=[];
 for(const event of run.events){
  if(done||phase>end)return null;
  const r=rows[phase];
  if(validMove(event)||event==='undo'){
   if(++turns>MAX_MOVES)return null;
   if(event==='undo'){
    if(run.mode==='solo'||!stack.length)return null;
    stack.pop();state=stack.reduce(applyMove,run.initial);r.undos++;
   }else{
    stack.push(event);state=applyMove(state,event);
    if(seen.has(state))r.loops++;
   }
   r.turns++;seen.add(state);lastPlan=null;
   // Multiple goals can be reached simultaneously: mark them as reached
   // but don't award independent phase evidence to zero-turn stages.
   while(phase<=end&&PHASES[phase].check(state)){rows[phase].reached=true;phase++;seen=new Set([state]);}
   done=PHASES[end].check(state);
  }else if(event==='hint'){
   if(run.mode!=='guided'||scaffold[phase]+r.hints>=3)return null;
   r.hints++;lastPlan=null;
  }else if(planValid(event)){
   if(run.mode!=='guided'||++plans>MAX_PLANS)return null;
   const predicted=event.moves.reduce(applyMove,state),actual=PHASES[phase].check(predicted);
   r.plans++;if(actual===event.predict)r.correct++;
   lastPlan={phase:PHASES[phase].id,moves:[...event.moves],predict:event.predict,actual,correct:actual===event.predict,after:predicted};
  }else return null;
 }
 return {state,phase:done?null:PHASES[phase].id,phaseIndex:done?-1:phase,rows,turns,plans,done,stack,lastPlan,help:done?0:scaffold[phase]+rows[phase].hints};
}
function cleanRun(raw){
 if(!raw||typeof raw.runId!=='string'||!UUID.test(raw.runId)||!['Aktiv','Bestanden','Abgebrochen','Limit'].includes(raw.state))return null;
 const r={runId:raw.runId,scope:raw.scope,mode:raw.mode,initial:raw.initial,scaffold:Array.isArray(raw.scaffold)?raw.scaffold.slice(0,5):null,events:Array.isArray(raw.events)?raw.events.slice(0,MAX_EVENTS+1).map(e=>planValid(e)?{moves:[...e.moves],predict:e.predict}:e):null,state:raw.state,startedAt:time(raw.startedAt),finishedAt:time(raw.finishedAt)};
 const view=replayIndependence(r);if(!view)return null;
 if((r.state==='Bestanden')!==view.done)return null;
 const limit=view.turns===MAX_MOVES||r.events.length===MAX_EVENTS;
 if(r.state==='Limit'&&!limit||r.state==='Aktiv'&&limit)return null;
 return r;
}
export function cleanIndependence(raw){
 const p=emptyIndependence();if(raw?.version!==1)return p;
 p.active=cleanRun(raw.active);
 const seen=new Set(),proofSeen=new Set();
 if(Array.isArray(raw.records))for(const r of raw.records.slice(0,MAX_RECORDS)){const clean=cleanRun(r);if(clean&&clean.state!=='Aktiv'&&!seen.has(clean.runId)&&clean.runId!==p.active?.runId){p.records.push(clean);seen.add(clean.runId);}}
 if(Array.isArray(raw.proofs))for(const r of raw.proofs.slice(0,2)){const clean=cleanRun(r);if(clean?.mode==='solo'&&clean.scope==='full'&&clean.state==='Bestanden'&&!proofSeen.has(clean.initial)){p.proofs.push(clean);proofSeen.add(clean.initial);}}
 return p;
}
function evidence(p,now=Date.now()){
 const records=[...(p.active&&p.active.state!=='Aktiv'?[p.active]:[]),...p.records];
 const rows=PHASES.map(phase=>({id:phase.id,title:phase.title,independent:0,guided:0,incomplete:0,turns:0,loops:0,undos:0,hints:0,plans:0,correct:0,recent:[],dueAt:0,due:false}));
 for(const r of records){
  const view=replayIndependence(r);
  for(let i=0;i<4;i++){
   const a=view.rows[i],out=rows[i];if(!a.started||(!a.turns&&!a.hints&&!a.plans&&view.phaseIndex!==i))continue;
   const independent=r.mode==='solo'&&a.reached&&a.turns>0;
   if(independent)out.independent++;else if(a.reached)out.guided++;else out.incomplete++;
   for(const k of ['turns','loops','undos','hints','plans','correct'])out[k]+=a[k];
   out.recent.push({independent,reached:a.reached,help:r.scaffold[i]+a.hints,loops:a.loops,undos:a.undos,finishedAt:r.finishedAt});
  }
 }
 for(const r of rows){
  const recent=r.recent.slice(0,3),latest=recent[0];
  r.scaffold=recent.length===0?1:latest.independent?(recent.filter(x=>x.independent).length>=2?0:1):(!latest.reached||latest.help>=2||latest.loops+latest.undos>=3?2:1);
  // Priority reflects observable difficulty, not a claim about mental state.
  r.priority=recent.length===0?2:(!latest.reached?5:latest.independent?0:3)+Math.min(3,latest.loops+latest.undos);
  if(latest?.finishedAt){const successes=recent.findIndex(x=>!x.independent);const consecutive=successes<0?recent.length:successes;const days=latest.independent?[1,1,3,7][consecutive]:1;r.dueAt=time(latest.finishedAt+days*86400000);r.due=r.dueAt>0&&r.dueAt<=now;if(r.due)r.priority+=2;}
  delete r.recent;
 }
 return rows;
}
export function independenceStats(raw,now=Date.now()){
 const p=cleanIndependence(raw),rows=evidence(p,now),recommended=[...rows].sort((a,b)=>b.priority-a.priority||PHASES.findIndex(x=>x.id===a.id)-PHASES.findIndex(x=>x.id===b.id))[0];
 const records=[...(p.active&&p.active.state!=='Aktiv'?[p.active]:[]),...p.records].map(r=>({runId:r.runId,scope:r.scope,mode:r.mode,state:r.state,finishedAt:r.finishedAt,startedAt:r.startedAt,turns:replayIndependence(r).turns}));
 const count=p.proofs.length;
 return {rows,recommended:recommended.id,records,proofs:count,xp:count*100,bestMoves:count?Math.min(...p.proofs.map(r=>replayIndependence(r).turns)):null};
}
export function independenceAction(raw,input,now=Date.now(),makeId=()=>crypto.randomUUID(),random=Math.random,makeScramble=scramble){
 const p=cleanIndependence(raw),a=p.active;
 if(input?.kind==='start'){
  if(!fields(input,['kind','scope','mode'])||a?.state==='Aktiv'||!SCOPES.includes(input.scope)||!UI_MODES.includes(input.mode))return null;
  const recent=[a,...p.records,...p.proofs].filter(Boolean).map(r=>r.initial);
  const initial=startState(input.scope,recent,random,makeScramble);const runId=makeId();if(!initial||typeof runId!=='string'||!UUID.test(runId))return null;
  const scaffold=input.mode==='solo'?[0,0,0,0]:evidence(p,now).map(r=>r.scaffold);
  if(a)p.records=[a,...p.records].slice(0,MAX_RECORDS);
  p.active={runId,scope:input.scope,mode:input.mode,initial,scaffold,events:[],state:'Aktiv',startedAt:time(now),finishedAt:0};return p;
 }
 if(a?.state!=='Aktiv'||input?.runId!==a.runId)return null;
 if(input.kind==='abandon'&&fields(input,['kind','runId'])){a.state='Abgebrochen';a.finishedAt=time(now);return p;}
 let event;
 if(input.kind==='turn'&&fields(input,['kind','runId','move'])&&validMove(input.move))event=input.move;
 else if(['undo','hint'].includes(input.kind)&&fields(input,['kind','runId']))event=input.kind;
 else if(input.kind==='plan'&&fields(input,['kind','runId','moves','predict'])&&planValid({moves:input.moves,predict:input.predict}))event={moves:[...input.moves],predict:input.predict};
 else return null;
 // Undo and planning are learning aids; the strict test never accepts them.
 if(a.mode==='solo'&&!validMove(event))return null;
 a.events.push(event);const result=replayIndependence(a);if(!result)return null;
 if(result.done){a.state='Bestanden';a.finishedAt=time(now);
  if(a.mode==='solo'&&a.scope==='full'&&p.proofs.length<2&&!p.proofs.some(r=>r.initial===a.initial))p.proofs.push(structuredClone(a));
 }else if(result.turns===MAX_MOVES||a.events.length===MAX_EVENTS){a.state='Limit';a.finishedAt=time(now);}
 return p;
}
export const independenceBadges=[
 {id:'selfSolver',icon:'◇',title:'Ohne Stützräder',desc:'Einen vollständig gemischten Würfel im unabhängigen Modus gelöst.',earned:p=>independenceStats(p.independence).proofs>=1},
 {id:'selfMaster',icon:'★',title:'Selbstständiger Würfellöser',desc:'Zwei unterschiedliche vollständige Würfel selbstständig gelöst.',earned:p=>independenceStats(p.independence).proofs===2}
];
