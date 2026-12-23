/** Full-cube planning. All outcomes are derived from legal turns and explicit
 * checkpoints; transient layer changes during algorithms are not errors. */
import {SOLVED,applyMove,validMove,validMoves,scramble,stateFromMoves} from './cube-rules.js';
import {TRANSFER_TRACKS,goalOrder,transferMet,nextTransferGoal,transferGoalScore,applySequence} from './transfer-catalog.js';
import {inspectCube} from './physical-rules.js';
import {cleanTransferTraining} from './transfer-training.js';

export const NAV_LIMIT=Object.freeze({turns:480,events:600,plans:40,compares:12,sequence:32,records:8});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>0&&v<8640000000000000?v:0;
const plain=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
const fields=(o,keys)=>plain(o,[...keys,'revision','actionId']);
const routes=Object.keys(TRANSFER_TRACKS);
const legalStart=(s,track)=>typeof s==='string'&&inspectCube(s).ok&&nextTransferGoal(track,s)==='cross';
export const emptyNavigator=()=>({version:1,active:null,records:[],proofs:[],completion:null});
const met=(track,s)=>goalOrder(track).filter(g=>transferMet(g,s));
export function evaluateBlock(track,target,before,after,turns){
 const a=met(track,before),b=met(track,after),old=transferGoalScore(target,before),next=transferGoalScore(target,after);
 return {target,turns,before:old.correct,after:next.correct,total:next.total,reached:transferMet(target,after),
  gained:b.filter(g=>!a.includes(g)),lost:a.filter(g=>!b.includes(g)),state:after};
}
export function compareNavigator(track,target,initial,a,b){
 if(!goalOrder(track).includes(target)||!validMoves(a,NAV_LIMIT.sequence)||!a.length||!validMoves(b,NAV_LIMIT.sequence)||!b.length||a.join(' ')===b.join(' '))return null;
 const results=[a,b].map(m=>evaluateBlock(track,target,initial,applySequence(initial,m),m.length));
 return {initial,options:results,moves:[a,b]};
}
function closeBlock(track,block,state,checkpoints){
 const result={...evaluateBlock(track,block.target,block.initial,state,block.turns),firstOpen:block.firstOpen,aligned:block.target===block.firstOpen};
 checkpoints.push(result);
 return result;
}
export function replayNavigator(run){
 if(!run||!routes.includes(run.track)||!uuid(run.runId)||!legalStart(run.initial,run.track)||!Array.isArray(run.events)||run.events.length>NAV_LIMIT.events)return null;
 let state=run.initial,block=null,turns=0,plans=0,hints=0,compares=0,loops=0,sameFace=0,help=0,comparison=null,done=false;
 let lastMove=null,lastResult=null;
 const checkpoints=[],seen=new Set([state]);
 for(const event of run.events){
  if(done||turns>=NAV_LIMIT.turns||!event)return null;
  if(validMove(event)){
   if(!block)return null;
   turns++;block.turns++;state=applyMove(state,event);
   if(seen.has(state))loops++;seen.add(state);
   if(lastMove?.[0]===event[0])sameFace++;
   lastMove=event;comparison=null;
   if(state===SOLVED){lastResult=closeBlock(run.track,block,state,checkpoints);block=null;done=true;}
   continue;
  }
  if(event==='check'){
   if(!block)return null;
   lastResult=closeBlock(run.track,block,state,checkpoints);block=null;help=0;comparison=null;continue;
  }
  if(event==='hint'){
   if(help>=2)return null;help++;hints++;continue;
  }
  if(plain(event,['goal'])&&goalOrder(run.track).includes(event.goal)){
   if(block||transferMet(event.goal,state)||++plans>NAV_LIMIT.plans)return null;
   block={target:event.goal,initial:state,firstOpen:nextTransferGoal(run.track,state),turns:0};
   comparison=null;continue;
  }
  if(plain(event,['a','b'])&&block){
   if(++compares>NAV_LIMIT.compares)return null;
   comparison=compareNavigator(run.track,block.target,state,event.a,event.b);if(!comparison)return null;
   continue;
  }
  return null;
 }
 const limited=!done&&(turns===NAV_LIMIT.turns||run.events.length===NAV_LIMIT.events||(!block&&plans===NAV_LIMIT.plans));
 const independent=done&&!hints&&!compares;
 return {state,block,turns,plans,hints,compares,loops,sameFace,help,comparison,checkpoints,lastResult,done,limited,
  independent,firstOpen:nextTransferGoal(run.track,state),met:met(run.track,state)};
}
const states=['Aktiv','Bestanden','Abgebrochen','Limit'];
function cleanRun(raw){
 if(!raw||!states.includes(raw.state))return null;
 const r={runId:raw.runId,track:raw.track,initial:raw.initial,events:raw.events,state:raw.state,startedAt:time(raw.startedAt),finishedAt:time(raw.finishedAt)};
 const v=replayNavigator(r);
 if(!v||v.done!==(r.state==='Bestanden')||r.state==='Aktiv'&&v.limited||r.state==='Limit'&&!v.limited)return null;
 return {...r,events:r.events.map(e=>typeof e==='string'?e:e.goal?{goal:e.goal}:{a:[...e.a],b:[...e.b]})};
}
export function cleanNavigator(raw){
 const p=emptyNavigator();if(raw?.version!==1)return p;
 p.active=cleanRun(raw.active);
 const ids=new Set([p.active?.runId]);
 if(Array.isArray(raw.records))for(const r of raw.records.slice(0,NAV_LIMIT.records)){
  const a=cleanRun(r);if(a&&a.state!=='Aktiv'&&!ids.has(a.runId)){p.records.push(a);ids.add(a.runId);}
 }
 const completed=cleanRun(raw.completion);if(completed?.state==='Bestanden')p.completion=completed;
 const starts=new Set();
 if(Array.isArray(raw.proofs))for(const r of raw.proofs.slice(0,2)){
  const a=cleanRun(r);if(a?.state==='Bestanden'&&replayNavigator(a).independent&&!starts.has(a.initial)){p.proofs.push(a);starts.add(a.initial);}
 }
 return p;
}
export function navigatorAction(raw,input,now=Date.now(),makeId=()=>crypto.randomUUID(),makeScramble=scramble){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const p=cleanNavigator(raw),r=p.active;
 if(input.kind==='start'){
  if(!fields(input,['kind','track'])||!routes.includes(input.track)||r?.state==='Aktiv')return null;
  const recent=new Set([r,...p.records,...p.proofs].filter(Boolean).map(a=>a.initial));
  let initial=null;
  for(let i=0;i<8;i++){const seq=makeScramble(20);if(!validMoves(seq,20)||seq.length!==20)return null;const s=stateFromMoves(seq);if(legalStart(s,input.track)&&!recent.has(s)){initial=s;break;}}
  const runId=makeId();if(!initial||!uuid(runId)||[r,...p.records,...p.proofs].some(a=>a?.runId===runId))return null;
  if(r)p.records=[r,...p.records].slice(0,NAV_LIMIT.records);
  p.active={runId,track:input.track,initial,events:[],state:'Aktiv',startedAt:time(now),finishedAt:0};return p;
 }
 if(r?.state!=='Aktiv'||input.runId!==r.runId)return null;
 if(input.kind==='stop'&&fields(input,['kind','runId'])){r.state='Abgebrochen';r.finishedAt=time(now);return p;}
 let event;
 if(input.kind==='goal'&&fields(input,['kind','runId','choice'])&&goalOrder(r.track).includes(input.choice))event={goal:input.choice};
 else if(input.kind==='turn'&&fields(input,['kind','runId','move'])&&validMove(input.move))event=input.move;
 else if(['check','hint'].includes(input.kind)&&fields(input,['kind','runId']))event=input.kind;
 else if(input.kind==='compare'&&fields(input,['kind','runId','a','b'])&&validMoves(input.a,NAV_LIMIT.sequence)&&validMoves(input.b,NAV_LIMIT.sequence))event={a:[...input.a],b:[...input.b]};
 else return null;
 r.events.push(event);const result=replayNavigator(r);if(!result)return null;
 if(result.done){r.state='Bestanden';r.finishedAt=time(now);if(!p.completion)p.completion=structuredClone(r);
  if(result.independent&&p.proofs.length<2&&!p.proofs.some(x=>x.initial===r.initial))p.proofs.push(structuredClone(r));
 }else if(result.limited){r.state='Limit';r.finishedAt=time(now);}
 return p;
}
export function navigatorView(profile){
 const p=cleanNavigator(profile.navigator),v=replayNavigator(p.active);
 const transfer=cleanTransferTraining(profile.transferTraining);
 const track=p.active?.track||'beginner',goal=v?.firstOpen;
 const evidence=transfer.items[track+':'+goal]?.proofs.length||0;
 const prior=[...p.records].map(replayNavigator).filter(Boolean);
 const recent=prior[0];
 const suggestion=evidence>=2||recent?.independent?'Versuche die nächste Folge ohne Hilfe.':v?.lastResult?.lost.length?'Prüfe zuerst, welche zuvor gelösten Teile am Ende der Folge fehlen.':v?.loops>=3?'Du hast mehrfach einen früheren Zustand erreicht. Prüfe deinen Plan, bevor du weitere Drehungen machst.':'Beginne mit einem Teilziel. Nutze bei Bedarf erst eine Denkhilfe, dann eine Drehhilfe.';
 const results=[p.active,...p.records].filter(r=>r?.state==='Bestanden').map(r=>({runId:r.runId,...replayNavigator(r)}));
 return {active:p.active,replay:v,proofs:p.proofs.length,solved:results.length,best:p.proofs.length?Math.min(...p.proofs.map(r=>replayNavigator(r).turns)):null,suggestion,
  recent:results.map(r=>({runId:r.runId,turns:r.turns,independent:r.independent,plans:r.plans}))};
}
export const navigatorBadges=[
 {id:'navigatorFinish',icon:'◇',title:'Vom Anfang bis zum Ziel',desc:'Einen vollständigen Mischwürfel im Navigator gelöst.',earned:p=>!!cleanNavigator(p.navigator).completion},
 {id:'navigatorIndependent',icon:'◆',title:'Eigener Lösungsweg',desc:'Einen vollständigen Würfel ohne Hinweise oder Simulationen gelöst.',earned:p=>cleanNavigator(p.navigator).proofs.length>=1},
 {id:'navigatorMaster',icon:'★',title:'Navigator-Meister',desc:'Zwei unterschiedliche Mischwürfel ohne Hinweise oder Simulationen gelöst.',earned:p=>cleanNavigator(p.navigator).proofs.length===2}
];
