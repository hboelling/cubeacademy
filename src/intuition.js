import {faces,grid,names,colorNames,normal,applyMove,stateFromMoves,validMoves,inverseSeq} from './cube-rules.js';
import {objectiveMet,lessonById} from './course.js';
import {assessGoal,diagnoseTurn} from './coach.js';
export const allMoves=faces.flatMap(f=>[f,f+"'",f+'2']);
const posKey=p=>p.join(',');
const equal=(a,b)=>posKey(a)===posKey(b);
const groups=[...new Set(grid.map(g=>posKey(g.pos)))].map(k=>{const indices=grid.flatMap((g,i)=>posKey(g.pos)===k?[i]:[]);return {pos:grid[indices[0]].pos,indices,faces:indices.map(i=>grid[i].face)};}).filter(g=>g.indices.length>1);
export const positionName=p=>groups.find(g=>equal(g.pos,p))?.faces.map(f=>names[f]).join(' / ')||'';
const identity=(s,g)=>g.indices.map(i=>s[i]).sort().join('');
export function locatePiece(state,key){const g=groups.find(g=>identity(state,g)===key);return g&&{...g,key,label:[...key].map(c=>colorNames[c]).join('–')+(key.length===2?'-Kante':'-Ecke'),orientation:g.indices.map(i=>colorNames[state[i]]+' → '+names[grid[i].face]).join(', ')};}
export function traceTurn(state,move,key){
 const before=locatePiece(state,key),afterState=applyMove(state,move),after=locatePiece(afterState,key);
 const moved=before.pos.reduce((sum,v,j)=>sum+v*normal[move[0]][j],0)===1;
 return {before,after,afterState,moved,changed:!equal(before.pos,after.pos),reason:moved?'Der Stein liegt in der gedrehten Ebene. Er wird gemeinsam mit den anderen Steinen auf einen neuen Platz bewegt.':'Der Stein liegt außerhalb der gedrehten Ebene. Position und Ausrichtung bleiben unverändert.'};
}
const predBank=allMoves.map((move,i)=>{
 const base=[allMoves[(i+7)%18],allMoves[(i+11)%18]],state=stateFromMoves(base);
 const on=groups.filter(g=>g.pos.reduce((s,v,j)=>s+v*normal[move[0]][j],0)===1),off=groups.filter(g=>!on.includes(g));
 const g=(i%3===0?off:on)[i%(i%3===0?off:on).length],key=identity(state,g);
 const correct=posKey(traceTurn(state,move,key).after.pos),sameType=groups.filter(x=>x.indices.length===g.indices.length);
 const choices=[correct,posKey(g.pos),...sameType.map(x=>posKey(x.pos))].filter((x,j,a)=>a.indexOf(x)===j).slice(0,4);
 const rotate=i%choices.length;return {id:'p'+i,kind:'predict',level:i%3===0?1:2,base,move,key,options:[...choices.slice(rotate),...choices.slice(0,rotate)]};
});
const planSpecs=[
 ['basics',['R']],['basics',['U2']],['basics',['F','R']],['basics',['L','R']],
 ['cross',['D','R','L']],['cross',['D2','F2','B2']],['cross',["D'",'R2','F2']],['cross',['D','L2','B']],
 ['first',['D2','R','L']],['first',['D','F2','B']],['middle',['D2','R2','L2','F']],['middle',['D','F','B','R2']]
];
const planBank=planSpecs.map(([goal,base],i)=>({id:'s'+i,kind:'plan',level:i<4?1:i<8?2:3,goal,base,limit:i<4?6:12,example:inverseSeq(goal==='basics'?base:base.slice(1))}));
export const tasks=[...predBank,...planBank];
export const taskById=id=>tasks.find(t=>t.id===id);
export const taskState=t=>stateFromMoves(t.base);
export const positionLabel=id=>positionName(id.split(',').map(Number));
export const predictionAnswer=t=>posKey(traceTurn(taskState(t),t.move,t.key).after.pos);
export const planGoal=t=>t.goal==='basics'?'Löse alle sechs Seiten.':lessonById(t.goal).goal;
export function compactSequence(seq){
 const out=[];const a=m=>m.endsWith('2')?2:m.endsWith("'")?3:1;
 for(const m of seq){const last=out.at(-1);if(last?.[0]===m[0]){out.pop();const n=(a(last)+a(m))%4;if(n)out.push(m[0]+['','','2',"'"][n]);}else out.push(m);}return out;
}
export function evaluatePlan(t,seq){
 if(t?.kind!=='plan'||!validMoves(seq,t.limit)||!seq.length)return null;
 const start=taskState(t),states=[start];for(const m of seq)states.push(applyMove(states.at(-1),m));
 const before=assessGoal(start,t.goal),after=assessGoal(states.at(-1),t.goal);
 const success=objectiveMet(t.goal,states.at(-1));
 const effectivePath=(moves)=>{const visited=[start],path=[];for(const m of moves){const next=applyMove(visited.at(-1),m),i=visited.indexOf(next);if(i>=0){visited.splice(i+1);path.splice(i);}else{visited.push(next);path.push(m);}}return compactSequence(path);};
 const reference=effectivePath(t.example),compact=effectivePath(seq);
 const changed=compact.join(' ')!==reference.join(' ');
 // Compare effective paths, not just counts: cycles returning to an earlier state and adjacent canceling moves do not qualify.
 const alternative=success&&changed;
 const intermediate=states.slice(1).map((s,i)=>diagnoseTurn(states[i],s,t.goal));
 const displaced=new Set(intermediate.flatMap(d=>d.lost.map(p=>p.key)));
 const finalPending=new Set(after.pending.map(p=>p.key));
 return {success,alternative,states,before:before.correct,after:after.correct,total:after.total,restored:[...displaced].filter(k=>!finalPending.has(k)).length,temporary:displaced.size,moves:seq.length,referenceMoves:t.example.length,intermediate};
}
const cap=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,1000000):0;
export const emptyIntuition=()=>({version:1,items:{},active:null});
export function cleanIntuition(raw){
 const out=emptyIntuition();if(raw?.version!==1)return out;
 for(const t of tasks){const z=raw.items?.[t.id];if(z&&typeof z==='object')out.items[t.id]={attempts:cap(z.attempts),correct:cap(z.correct),wrong:cap(z.wrong),alternatives:cap(z.alternatives),lastAt:capTime(z.lastAt)};}
 const a=raw.active,t=taskById(a?.taskId);
 if(t&&typeof a.runId==='string'&&/^[a-f0-9-]{36}$/.test(a.runId)){
  const result=t.kind==='predict'&&t.options.includes(a.choice)?{choice:a.choice}:t.kind==='plan'&&validMoves(a.sequence,t.limit)&&a.sequence.length?{sequence:[...a.sequence]}:{};
  out.active={taskId:t.id,runId:a.runId,...result};
 }
 return out;
}
const capTime=n=>Number.isSafeInteger(n)&&n>=0&&n<8640000000000000?n:0;
export function intuitionStats(raw){
 const p=cleanIntuition(raw),values=Object.values(p.items);
 return {attempts:values.reduce((s,x)=>s+x.attempts,0),correct:values.reduce((s,x)=>s+x.correct,0),predictions:predBank.filter(t=>p.items[t.id]?.correct).length,plans:planBank.filter(t=>p.items[t.id]?.correct).length,alternatives:planBank.filter(t=>p.items[t.id]?.alternatives).length,xp:tasks.reduce((s,t)=>s+(p.items[t.id]?.correct?(t.kind==='predict'?5:15):0),0),predictionTotal:predBank.length,planTotal:planBank.length};
}
export function selectTask(raw,kind,level,random=Math.random){
 const p=cleanIntuition(raw),pool=tasks.filter(t=>t.kind===kind&&(level===0||t.level===level));
 if(!pool.length)return null;
 const rank=t=>[(p.items[t.id]?.correct||0)>0?1:0,p.items[t.id]?.attempts||0,p.items[t.id]?.lastAt||0];
 const sorted=[...pool].sort((a,b)=>{const x=rank(a),y=rank(b);return x[0]-y[0]||x[1]-y[1]||x[2]-y[2];});
 const best=rank(sorted[0]),eligible=sorted.filter(t=>rank(t).join()===best.join()&&t.id!==p.active?.taskId);
 const candidates=eligible.length?eligible:[sorted[0]];
 return candidates[Math.floor(Math.max(0,Math.min(.999999,random()))*candidates.length)];
}
export function intuitionAction(raw,input,now=Date.now(),makeId=()=>crypto.randomUUID(),random=Math.random){
 const p=cleanIntuition(raw);
 if(input.kind==='start'){
  const t=selectTask(p,input.type,input.level,random);if(!t)return null;
  p.active={taskId:t.id,runId:makeId()};return p;
 }
 const a=p.active,t=taskById(a?.taskId);
 if(!t||a.runId!==input.runId||a.choice!==undefined||a.sequence!==undefined)return null;
 let success,alternative=false;
 if(input.kind==='answer'&&t.kind==='predict'&&t.options.includes(input.choice)){a.choice=input.choice;success=a.choice===predictionAnswer(t);}
 else if(input.kind==='plan'&&t.kind==='plan'){const e=evaluatePlan(t,input.sequence);if(!e)return null;a.sequence=[...input.sequence];success=e.success;alternative=e.alternative;}
 else return null;
 const z=p.items[t.id]??={attempts:0,correct:0,wrong:0,alternatives:0,lastAt:0};
 z.attempts=cap(z.attempts+1);z[success?'correct':'wrong']=cap(z[success?'correct':'wrong']+1);if(alternative)z.alternatives=cap(z.alternatives+1);z.lastAt=now;return p;
}
export const intuitionBadges=[
 {id:'intuitionPredict',icon:'◇',title:'Vorausschau',desc:'Sechs verschiedene Vorhersagen richtig beantworten.',earned:p=>intuitionStats(p.intuition).predictions>=6},
 {id:'intuitionPlan',icon:'◆',title:'Eigenständig gedacht',desc:'Vier verschiedene Lösungspläne erfolgreich ausführen.',earned:p=>intuitionStats(p.intuition).plans>=4},
 {id:'intuitionAlternate',icon:'↔',title:'Mehr als ein Weg',desc:'Drei verschiedene Aufgaben auf einem alternativen Weg lösen.',earned:p=>intuitionStats(p.intuition).alternatives>=3}
];
