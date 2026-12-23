/** Deterministic, bounded set of previously unpractised start states.
 * Candidate correctness is evaluated on actual facelets, not algorithm names. */
import {required,createExercise,variantsFor,rotateMove,goals} from './course.js';
import {algorithmCases} from './algorithm-training-catalog.js';
import {methodCase,methodLessons,yellowOriented} from './method-catalog.js';
import {applyMove,stateFromMoves,inverseSeq,SOLVED,description} from './cube-rules.js';
import {inspectCube} from './physical-rules.js';
import {assessGoal} from './coach.js';
export const TRANSFER_TRACKS=Object.freeze({beginner:'Anfängermethode',cfop:'F2L / OLL / PLL'});
const texts={
 cross:['Weißes Kreuz','Vier weiße Kanten mit passenden Seitenmitten.','Kontrolliere die weißen Kanten und ihre zweiten Farben.'],
 first:['Weiße Ecken','Die weiße Ebene mit allen Seitenreihen vervollständigen.','Das Kreuz stimmt bereits. Prüfe die drei Farben jeder weißen Ecke.'],
 middle:['Mittlere Ebene / F2L','Die ersten beiden Ebenen vollständig lösen.','Prüfe die Kanten der mittleren Ebene ohne Weiß oder Gelb.'],
 yellowCross:['Gelbes Kreuz','Gelbe Kanten zur gelben Mitte ausrichten; die ersten zwei Ebenen bleiben gelöst.','Betrachte die gelbe Unterseite. Sind die vier Kanten gelb?'],
 yellowEdges:['Gelbe Kanten positionieren','Die Seitenfarben aller gelben Kanten passen zu den Mittelfarben.','Das gelbe Kreuz stimmt. Vergleiche seine Seitenfarben mit den Mitten.'],
 yellowCorners:['Gelbe Ecken positionieren','Alle gelben Ecken sitzen am richtigen Platz, auch wenn sie noch verdreht sind.','Prüfe die Farbkombinationen der gelben Ecken, noch nicht ihre Orientierung.'],
 oll:['Gelbe Fläche orientieren (OLL)','Alle gelben Sticker zeigen zur gelben Mitte, die ersten zwei Ebenen sind gelöst.','Prüfe die gelben Ecken. Seitliche Farben dürfen noch vertauscht sein.'],
 solved:['Vollständig lösen','Alle sechs Flächen sind einfarbig und die bereits gelösten Bereiche wiederhergestellt.','Prüfe, welche Steine im letzten Schritt noch ausgerichtet oder umplatziert werden müssen.']
};
export const transferGoals=Object.freeze(Object.fromEntries(Object.entries(texts).map(([id,[title,goal,hint]])=>[id,Object.freeze({id,title,goal,hint})])));
const orders=Object.freeze({beginner:Object.freeze(['cross','first','middle','yellowCross','yellowEdges','yellowCorners','solved']),cfop:Object.freeze(['cross','middle','yellowCross','oll','solved'])});
export const goalOrder=track=>Object.hasOwn(orders,track)?orders[track]:[];
export const transferMet=(id,state)=>id==='oll'?yellowOriented(state):Object.hasOwn(goals,id)&&goals[id](state);
export const nextTransferGoal=(track,state)=>goalOrder(track).find(id=>!transferMet(id,state))||null;
export const transferGoalScore=(id,state)=>id==='oll'?{correct:[...state.slice(27,36)].filter(c=>c==='D').length,total:9}:assessGoal(state,id);
export const applySequence=(initial,moves)=>moves.reduce(applyMove,initial);
const rotations=[0,1,2,3],turns=[[],['D'],["D'"],['D2']];
const rotated=(moves,yaw)=>moves.map(m=>rotateMove(m,yaw));
const orient=['Originalausrichtung','Muster seitlich: Grün → Rot','Muster seitlich: Grün → Blau','Muster seitlich: Grün → Orange'];
const known=new Set(algorithmCases.map(c=>c.initial));
// Exclude all existing Academy/method variants and their known initial facelets.
for(const l of required)for(const v of variantsFor(l.id))known.add(stateFromMoves(createExercise(l.id,v).startSeq));
for(const l of methodLessons)for(const v of rotations){const e=methodCase(l.id,v);if(e)known.add(e.initial);}
const cases=algorithmCases.filter(c=>c.lesson!=='basics');
const refOptions=[];
for(const c of cases)for(const yaw of rotations)for(let setup=0;setup<turns.length;setup++){
 const core=rotated(c.moves,yaw),moves=[...turns[setup],...core];
 refOptions.push(Object.freeze({id:c.id+':'+yaw+':'+setup,caseId:c.id,title:c.title,family:c.family,lesson:c.lesson,yaw,setup,core:Object.freeze(core),moves:Object.freeze(moves),
  alignment:orient[yaw],preparation:turns[setup][0]||null}));
}
// The final beginner technique is a repeated learned four-turn group, not one
// fixed memorised 26-turn recipe. Enumerate legal combinations of corner twists.
const turnPattern=["R'","U'","R","U"];
const twistSpecs=[];
for(const distance of ['D','D2',"D'"])for(const amounts of [[2,4],[4,2]])twistSpecs.push({amounts,shifts:[distance,inverseSeq([distance])[0]]});
for(const amounts of [[2,2,2],[4,4,4]])twistSpecs.push({amounts,shifts:['D','D','D2']});
for(const amounts of [[2,2,4,4],[2,4,2,4],[4,4,2,2]])twistSpecs.push({amounts,shifts:['D','D','D','D']});
for(const [i,spec] of twistSpecs.entries())for(const yaw of rotations){
 const group=rotated(turnPattern,yaw),moves=spec.amounts.flatMap((n,j)=>[...Array.from({length:n},()=>group).flat(),spec.shifts[j]]);
 const initial=applySequence(SOLVED,inverseSeq(moves));
 if(!goals.yellowCorners(initial)||goals.solved(initial))continue;
 refOptions.push(Object.freeze({id:'twist:'+i+':'+yaw,caseId:'course-solved',title:'Letzte Ecken drehen',family:'Anfängermethode',lesson:'solved',yaw,setup:0,core:Object.freeze(moves),moves:Object.freeze(moves),
  alignment:orient[yaw],preparation:null,summary:spec.amounts.map((n,j)=>'('+group.join(' ')+') × '+n+' · '+spec.shifts[j]).join(' | ')}));
}
const optionMap=new Map(refOptions.map(o=>[o.id,o]));
export const transferOption=id=>optionMap.get(id)||null;
const targetStates=new Set([SOLVED]);
for(const l of required)for(const yaw of rotations){
 const e=createExercise(l.id,yaw);
 const s=applySequence(stateFromMoves(e.startSeq),e.moves);
 for(const d of turns)targetStates.add(applySequence(s,d));
}
// Ensure varied target contexts for earlier layers and final-layer orientations.
const taskLists=new Map();
const seenByTrack={beginner:new Set(),cfop:new Set()};
function selectOptions(initial,goal,reference,seed){
 const actual=new Map(),seqs=new Set();
 const unique=(o)=>{const key=o.moves.join(' ');if(seqs.has(key))return false;seqs.add(key);return true;};
 const ref=transferOption(reference);unique(ref);
 const result=[ref];
 // Prefer similarly applicable-looking patterns over arbitrary unrelated ones.
 const pool=refOptions.filter(o=>o.id!==reference).sort((a,b)=>
  Number(b.lesson===ref.lesson)-Number(a.lesson===ref.lesson)||
  Number(b.yaw===ref.yaw)-Number(a.yaw===ref.yaw)||
  Number(b.setup===ref.setup)-Number(a.setup===ref.setup)||
  Math.abs(a.moves.length-ref.moves.length)-Math.abs(b.moves.length-ref.moves.length));
 const failed=[];
 for(const o of pool){
  if(!unique(o))continue;
  const s=applySequence(initial,o.moves),ok=transferMet(goal,s);
  if(ok){if(!actual.has(s)){actual.set(s,o);}}
  else if(failed.length<16)failed.push(o);
  if(failed.length>=16&&actual.size>=2)break;
 }
 if(failed.length<2)return null;
 // Include another successful route if available; every displayed success is accepted.
 const alt=[...actual.values()].find(o=>o.caseId!==ref.caseId)||[...actual.values()][0];
 if(alt)result.push(alt);
 for(let i=0;result.length<4;i++){const o=failed[(seed+i*3)%failed.length];if(!result.includes(o))result.push(o);else if(i>20)break;}
 if(result.length<3)return null;
 const n=seed%result.length;
 return [...result.slice(n),...result.slice(0,n)].map(o=>o.id);
}
const LIMIT_PER_GOAL=16;
for(const track of Object.keys(TRANSFER_TRACKS)){
 const allowed=r=>track==='beginner'?r.family==='Anfängermethode':r.family!=='Anfängermethode'||r.lesson==='cross';
 // Traverse all source patterns and diverse suffix contexts, round-robin per source.
 const perGoal=new Map(goalOrder(track).map(g=>[g,[]]));
 const pools=new Map();
 for(const r of refOptions.filter(allowed)){
  for(const target of targetStates){
   const initial=applySequence(target,inverseSeq(r.moves)),goal=nextTransferGoal(track,initial);
   if(!goal||known.has(initial)||!transferMet(goal,target)||!inspectCube(initial).ok)continue;
   // For transfer, exclude accidentally solved earlier positions in which a long arbitrary
   // pattern only happens to succeed. Its pedagogical family must match the next task.
   const appropriate=track==='beginner'?goal===r.lesson:
    goal==='cross'?r.lesson==='cross':goal==='middle'?r.family==='F2L':
    goal==='yellowCross'?r.caseId==='method-ollEdges':goal==='oll'?r.caseId==='method-ollCorners':goal==='solved'?r.family==='PLL':false;
   if(!appropriate)continue;
   const bySource=pools.get(goal)||new Map(),arr=bySource.get(r.id)||[];
   arr.push({initial,reference:r.id,target});bySource.set(r.id,arr);pools.set(goal,bySource);
  }
 }
 for(const goal of goalOrder(track)){
  const rows=perGoal.get(goal),sources=[...(pools.get(goal)?.entries()||[])];
  const queues=sources.sort((a,b)=>{const x=transferOption(a[0]),y=transferOption(b[0]);return x.yaw-y.yaw||x.setup-y.setup||(x.caseId<y.caseId?-1:x.caseId>y.caseId?1:0);}).map(([_,q])=>q);
  let i=0;
  while(rows.length<LIMIT_PER_GOAL&&queues.some(q=>q.length)){
   for(const q of queues){
    if(rows.length>=LIMIT_PER_GOAL||!q.length)continue;
    const candidate=q.shift();if(seenByTrack[track].has(candidate.initial))continue;
    const options=selectOptions(candidate.initial,goal,candidate.reference,i++);
    if(!options)continue;
    seenByTrack[track].add(candidate.initial);
    const id=track+'-'+goal+'-'+rows.length;
    rows.push(Object.freeze({id,track,goal,initial:candidate.initial,target:candidate.target,reference:candidate.reference,options:Object.freeze(options)}));
   }
  }
  taskLists.set(track+':'+goal,Object.freeze(rows));
 }
}
export const transferTasks=Object.freeze([...taskLists.values()].flat());
const taskMap=new Map(transferTasks.map(t=>[t.id,t]));
export const transferTask=id=>taskMap.get(id)||null;
export const tasksFor=(track,goal)=>taskLists.get(track+':'+goal)||[];
export function evaluateTransferOption(task,id){
 if(!task?.options.includes(id))return null;
 const option=transferOption(id),state=applySequence(task.initial,option.moves);
 return {option,state,success:transferMet(task.goal,state),
  changes:goalOrder(task.track).map(g=>({id:g,before:transferMet(g,task.initial),after:transferMet(g,state)}))};
}
export function transferRoute(task,history,state,optionId){
 const option=transferOption(optionId);if(!task||!option||!task.options.includes(optionId)||!evaluateTransferOption(task,optionId).success)return null;
 const matches=history.every((m,i)=>option.moves[i]===m);
 const moves=matches?option.moves.slice(history.length):[...inverseSeq(history),...option.moves];
 if(!moves.length||!transferMet(task.goal,applySequence(state,moves)))return null;
 return {moves,d:description(moves[0]),returning:!matches};
}
