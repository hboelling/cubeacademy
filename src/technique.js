import {faces,grid,colors,colorNames,names,applyMove,stateFromMoves,validMoves,SOLVED} from './cube-rules.js';
import {required,createExercise,variantsFor,objectiveMet} from './course.js';
import {locatePiece,positionLabel} from './intuition.js';
import {assessGoal,diagnoseTurn} from './coach.js';
export const TECH_LIMIT=80;
export const pieceKeys=[...new Set(grid.map(g=>g.pos.join()))].map(k=>grid.flatMap((g,i)=>g.pos.join()===k?[SOLVED[i]]:[]).sort().join('')).filter(k=>k.length>1).sort((a,b)=>a.length-b.length||a.localeCompare(b));
export const pieceName=key=>[...key].map(c=>colorNames[c]).join('–')+(key.length===2?' · Kante':' · Ecke');
export const techniqueIds=required.map(l=>l.id);
const pos=p=>p.pos.join(',');
export const pieceAt=(state,index)=>{const g=grid[index];if(!g)return null;const p=grid.flatMap((x,i)=>x.pos.join()===g.pos.join()?[state[i]]:[]).sort().join('');return pieceKeys.includes(p)?p:null;};
export const stickerFace=(state,key,color)=>{const piece=locatePiece(state,key),i=piece?.indices.find(i=>state[i]===color);return i===undefined?null:grid[i].face;};
const frames=(start,moves)=>{const states=[start];for(const m of moves)states.push(applyMove(states.at(-1),m));return states;};
export function techniqueExample(id,variant=0){
 if(!techniqueIds.includes(id)||!variantsFor(id).includes(variant))return null;
 const e=createExercise(id,variant);return {...e,initial:stateFromMoves(e.startSeq)};
}
export function simulateTechnique(id,variant,custom=null,from=0){
 const e=techniqueExample(id,variant);if(!e)return null;
 if(custom!==null&&(!validMoves(custom,TECH_LIMIT)||!Number.isInteger(from)||from<0||from>e.moves.length||from+custom.length>TECH_LIMIT))return null;
 const moves=custom===null?e.moves:[...e.moves.slice(0,from),...custom],states=frames(e.initial,moves);
 const scores=states.map(s=>assessGoal(s,id));
 const transitions=states.slice(1).map((s,i)=>diagnoseTurn(states[i],s,id));
 const initialPending=new Set(scores[0].pending.map(p=>p.key)),endPending=new Set(scores.at(-1).pending.map(p=>p.key));
 const lost=new Set(transitions.flatMap(x=>x.lost.map(p=>p.key)));
 const temporarilyLost=[...lost].filter(k=>!initialPending.has(k)),restored=temporarilyLost.filter(k=>!endPending.has(k));
 return {e,moves,states,scores,transitions,temporarilyLost,restored,notRestored:temporarilyLost.filter(k=>endPending.has(k)),goal:objectiveMet(id,states.at(-1)),reference:custom===null};
}
export function traceTechnique(sim,key){
 if(!sim||!pieceKeys.includes(key))return [];
 const home=locatePiece(SOLVED,key);
 return sim.states.map((s,i)=>{const p=locatePiece(s,key),prev=i?locatePiece(sim.states[i-1],key):null;
  const orientation=[...key].map(c=>({color:c,face:stickerFace(s,key,c)}));
  const moved=!!prev&&pos(prev)!==pos(p),turned=!!prev&&prev.orientation!==p.orientation;
  return {index:i,move:sim.moves[i-1]||null,position:pos(p),label:positionLabel(pos(p)),indices:p.indices,coordinates:p.pos,orientation,moved,turned,home:pos(p)===pos(home),exact:p.indices.every(j=>s[j]===SOLVED[j])};
 });
}
export function compareTechnique(id,variant,from,custom){
 const original=simulateTechnique(id,variant),alternative=simulateTechnique(id,variant,custom,from);if(!original||!alternative)return null;
 return {reference:original,alternative,same:original.states.at(-1)===alternative.states.at(-1),goal:alternative.goal,referenceRemaining:original.moves.length-from,alternativeMoves:custom.length};
}
// Three distinct rotated examples per lesson; choose physically affected stones from actual transitions.
export function makeTechniqueTask(id,type,variant){
 if(!techniqueIds.includes(id)||!['position','orientation','result'].includes(type)||!variantsFor(id).includes(variant))return null;
 const e=techniqueExample(id,variant),end=type==='position'?1:type==='orientation'?Math.min(3,e.moves.length):e.moves.length;
 const moves=e.moves.slice(0,end),states=frames(e.initial,moves),last=states.at(-1),before=assessGoal(e.initial,id),after=assessGoal(last,id);
 const candidates=pieceKeys.map(key=>({key,a:locatePiece(e.initial,key),b:locatePiece(last,key)}));
 const focusKeys=before.pending.map(p=>p.key);
 const prioritise=xs=>xs.sort((a,b)=>Number(focusKeys.includes(b.key))-Number(focusKeys.includes(a.key))||a.key.localeCompare(b.key));
 let chosen,answer,options,color=null;
 if(type==='position'){
  chosen=prioritise(candidates.filter(p=>pos(p.a)!==pos(p.b)))[0];answer=pos(chosen.b);
  const sameType=pieceKeys.filter(k=>k.length===chosen.key.length).map(k=>pos(locatePiece(SOLVED,k)));
  const wrong=[...new Set([pos(chosen.a),...sameType])].filter(p=>p!==answer).slice(0,3);options=[...wrong];options.splice(techniqueIds.indexOf(id)%4,0,answer);
 }else if(type==='orientation'){
  chosen=prioritise(candidates.filter(p=>[...p.key].some(c=>stickerFace(e.initial,p.key,c)!==stickerFace(last,p.key,c))))[0];
  color=[...chosen.key].find(c=>stickerFace(e.initial,chosen.key,c)!==stickerFace(last,chosen.key,c));answer=stickerFace(last,chosen.key,color);
  options=[...faces];
 }else{
  // End state: predict where this target piece is and whether all stickers match, not only a place.
  const result=p=>pos(p.b)!==pos(locatePiece(SOLVED,p.key))?'elsewhere':p.b.indices.every(i=>last[i]===SOLVED[i])?'exact':'twisted';
  const affected=prioritise(candidates.filter(p=>p.a.orientation!==p.b.orientation||pos(p.a)!==pos(p.b)));
  const preferred=({cross:'elsewhere',first:'elsewhere',middle:'twisted',yellowCross:'elsewhere',yellowEdges:'twisted',yellowCorners:'twisted'})[id];
  chosen=affected.find(p=>result(p)===preferred)||affected[0];answer=result(chosen);
  options=['elsewhere','twisted','exact'];
 }
 return {id:id+':'+type,lesson:id,type,variant,key:chosen.key,color,moves,initial:e.initial,answer,options,goalBefore:before.correct,goalAfter:after.correct};
}
export const techniqueTasks=required.flatMap(l=>['position','orientation','result'].map((type,i)=>makeTechniqueTask(l.id,type,variantsFor(l.id)[i])));
export const techniqueTask=id=>techniqueTasks.find(t=>t.id===id);
export const optionLabel=(t,v)=>t.type==='position'?positionLabel(v):t.type==='orientation'?names[v]:({elsewhere:'An einem anderen Platz',twisted:'Am Zielplatz, aber verdreht',exact:'Am Zielplatz und richtig ausgerichtet'}[v]);
export const taskPrompt=t=>t.type==='position'?'An welcher Position landet dieser Stein nach dem Zug?':t.type==='orientation'?'Auf welche Seite zeigt der '+colorNames[t.color]+'-Sticker nach der Folge?':'Wie befindet sich dieser Stein nach der vollständigen Folge relativ zu seinem gelösten Platz?';
export const emptyTechnique=()=>({version:1,items:{},active:null});
const goodId=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
const count=v=>Number.isSafeInteger(v)&&v>=0?Math.min(v,1000000):0;
export function cleanTechnique(raw){
 const p=emptyTechnique();if(raw?.version!==1)return p;
 for(const t of techniqueTasks){const a=raw.items?.[t.id];if(a&&typeof a==='object'){const correct=count(a.correct),wrong=count(a.wrong);p.items[t.id]={correct,wrong,lastAt:Number.isSafeInteger(a.lastAt)&&a.lastAt>=0?a.lastAt:0};}}
 const a=raw.active,t=techniqueTask(a?.taskId);
 if(t&&goodId(a.runId)){p.active={taskId:t.id,runId:a.runId};if(t.options.includes(a.choice))p.active.choice=a.choice;}
 return p;
}
export function techniqueAction(raw,input,now=Date.now(),makeId=()=>crypto.randomUUID()){
 const p=cleanTechnique(raw);
 if(input.kind==='start'){const t=techniqueTask(input.taskId);if(!t)return null;p.active={taskId:t.id,runId:makeId()};return p;}
 const a=p.active,t=techniqueTask(a?.taskId);
 if(input.kind!=='answer'||!t||a.runId!==input.runId||a.choice!==undefined||!t.options.includes(input.choice))return null;
 a.choice=input.choice;const item=p.items[t.id]??={correct:0,wrong:0,lastAt:0};
 const k=input.choice===t.answer?'correct':'wrong';item[k]=count(item[k]+1);item.lastAt=now;return p;
}
export function techniqueStats(raw){
 const p=cleanTechnique(raw),done=techniqueTasks.filter(t=>p.items[t.id]?.correct>0);
 return {done:done.length,total:techniqueTasks.length,xp:done.length*10,techniques:required.map(l=>({id:l.id,title:l.title,done:done.filter(t=>t.lesson===l.id).length,total:3})),wrong:Object.values(p.items).reduce((n,x)=>n+x.wrong,0)};
}
export function recommendTechnique(raw,lesson){const p=cleanTechnique(raw),pool=techniqueTasks.filter(t=>!lesson||t.lesson===lesson);return [...pool].sort((a,b)=>Number(!!p.items[a.id]?.correct)-Number(!!p.items[b.id]?.correct)||(p.items[a.id]?.lastAt||0)-(p.items[b.id]?.lastAt||0))[0]||null;}
export const techniqueBadges=[{id:'pieceTracker',icon:'◇',title:'Steine-Versteher',desc:'Eine Vorhersage im Techniklabor richtig beantwortet.',earned:p=>techniqueStats(p.technique).done>0},{id:'techniqueExplorer',icon:'◆',title:'Technik-Entdecker',desc:'Je eine richtige Vorhersage in allen acht Techniken.',earned:p=>techniqueStats(p.technique).techniques.every(t=>t.done>0)},{id:'techniqueMaster',icon:'★',title:'Wirkungs-Meister',desc:'Alle 24 Vorhersagen des Techniklabors richtig beantwortet.',earned:p=>techniqueStats(p.technique).done===24}];
