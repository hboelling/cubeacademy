/** Deterministic patterns and exact facelet effects from the existing course and method catalogue. */
import {required,createExercise,rotateMove,objectiveMet} from './course.js';
import {methodLessons,methodCase,methodGoal,methodGoalText} from './method-catalog.js';
import {applyMove,stateFromMoves,validMoves,inverse,SOLVED,grid} from './cube-rules.js';
import {locatePiece,positionLabel} from './intuition.js';
import {pieceKeys} from './technique.js';
import {inspectCube} from './physical-rules.js';

const MAX_SEQUENCE=48;
const methodLinks={pairAligned:'middle',pairSeparated:'middle',pairCornerHome:'middle',ollEdges:'yellowCross',ollCorners:'yellowCross',pllEdges:'yellowEdges',pllSwap:'solved'};
const families={f2l:'F2L',oll:'OLL',pll:'PLL'};
const originals=[
 ...required.map(l=>{const e=createExercise(l.id,0);return {id:'course-'+l.id,title:l.title,family:'Anfängermethode',lesson:l.id,initial:stateFromMoves(e.startSeq),moves:e.moves,goal:l.goal,why:l.why,met:s=>objectiveMet(l.id,s)};}),
 ...methodLessons.filter(l=>Object.hasOwn(methodLinks,l.id)).map(l=>{const e=methodCase(l.id,0);return {id:'method-'+l.id,title:l.title,family:families[l.stage],lesson:methodLinks[l.id],initial:e.initial,moves:e.reference,goal:methodGoalText[l.goal],why:l.why,met:s=>methodGoal(l.id,s)};})
];
export function patternKey(moves){
 if(!validMoves(moves,4)||!moves.length)return null;
 // Only yaw rotations of the fixed white-up / yellow-down cube; never mirror or reverse.
 return [0,1,2,3].map(v=>moves.map(m=>rotateMove(m,v)).join(' ')).sort()[0];
}
function structure(m){
 if(m.length===4&&m[0][0]!==m[1][0]&&inverse(m[0])===m[2]&&inverse(m[1])===m[3])return 'four';
 if(m.length===3&&m[0][0]!==m[1][0]&&inverse(m[0])===m[2])return 'frame';
 if(m.every(x=>x.endsWith('2')))return 'half';
 if(m.length===1)return 'single';
 return 'chunk';
}
const frequency=new Map();
for(const c of originals)for(let i=0;i<c.moves.length;i++)for(const n of [3,4]){
 if(i+n>c.moves.length)continue;
 const key=patternKey(c.moves.slice(i,i+n)),set=frequency.get(key)||new Set();set.add(c.id);frequency.set(key,set);
}
export function splitAlgorithm(moves){
 if(!validMoves(moves,MAX_SEQUENCE)||!moves.length)return null;
 // Dynamic partition: prefer recognizable return structures and repeated blocks,
 // otherwise short contiguous practice groups. Never reorder or remove a turn.
 const best=Array(moves.length+1);best[moves.length]={score:0,parts:[]};
 for(let i=moves.length-1;i>=0;i--){
  for(const n of [4,3,2,1]){
   if(i+n>moves.length)continue;
   const seq=moves.slice(i,i+n),kind=structure(seq),repeat=frequency.get(patternKey(seq))?.size||0;
   if(n===4&&kind!=='four'&&repeat<2&&kind!=='half')continue;
   const value=(kind==='four'?11:kind==='frame'?8:kind==='half'?n:0)+(repeat>=2?4:0)+n*0.1-(n===1?3:1);
   const candidate={score:value+best[i+n].score,parts:[seq,...best[i+n].parts]};
   if(!best[i]||candidate.score>best[i].score)best[i]=candidate;
  }
 }
 return best[0].parts;
}
function snapshot(state,key){
 const p=locatePiece(state,key);
 return {pos:p.pos.join(','),label:p.label,indices:p.indices,orientation:p.orientation,exact:p.indices.every(i=>state[i]===SOLVED[i]),
  // Map sticker identities to actual cube faces; independent of array ordering.
  stickerFaces:[...key].map(c=>grid[p.indices.find(i=>state[i]===c)].face).join('')};
}
export function groupEffect(initial,moves){
 if(!validMoves(moves,MAX_SEQUENCE)||!inspectCube(initial).ok)return null;
 const states=moves.reduce((a,m)=>[...a,applyMove(a.at(-1),m)],[initial]),end=states.at(-1);
 const pieces=pieceKeys.map(key=>{
  const before=snapshot(initial,key),after=snapshot(end,key);
  const positionChanged=before.pos!==after.pos,orientationChanged=before.stickerFaces!==after.stickerFaces,changed=positionChanged||orientationChanged;
  const temporary=!changed&&states.slice(1,-1).some(s=>{const p=snapshot(s,key);return p.pos!==before.pos||p.stickerFaces!==before.stickerFaces;});
  return {key,label:before.label,before,after,positionChanged,orientationChanged,changed,temporary,
   gained:!before.exact&&after.exact,lost:before.exact&&!after.exact,from:positionLabel(before.pos),to:positionLabel(after.pos)};
 });
 return {initial,end,states,pieces,changed:pieces.filter(p=>p.changed),temporary:pieces.filter(p=>p.temporary),gained:pieces.filter(p=>p.gained),lost:pieces.filter(p=>p.lost)};
}
const groupName={four:'Öffnen – bewegen – zurück',frame:'Öffnen – bewegen – schließen',half:'Halbdrehungen',single:'Einzelne Drehung',chunk:'Kurze Bewegungsgruppe'};
const structures={
 four:'Zwei Drehungen hin, dieselben zwei zurück. Würden die Ebenen nichts miteinander zu tun haben, wäre alles wie vorher. Sie teilen sich aber Steine: Was die erste Drehung wegnimmt, verpasst die zweite. Genau dieser kleine Rest bleibt übrig.',
 frame:'Die erste Drehung bringt Steine in Reichweite, die mittlere verschiebt sie, die letzte räumt wieder auf. Ohne das Öffnen hätte die mittlere Drehung andere Steine getroffen.',
 half:'Eine halbe Drehung bringt einen Stein direkt auf die gegenüberliegende Seite der Ebene. So kommt eine Kante in einem Zug von unten nach oben, ohne zu kippen.',
 single:'Eine einzige Ebene bewegt sich. Die sechs Mittelsteine bleiben relativ zueinander fest.',
 chunk:'Diese Gruppe ist ein kurzer zusammenhängender Abschnitt der ursprünglichen Folge. Die Zielwirkung ergibt sich aus der Reihenfolge, nicht aus dem Namen.'
};
function createCase(c){
 const parts=splitAlgorithm(c.moves);let state=c.initial,offset=0;
 const groups=parts.map((seq,index)=>{
  const effect=groupEffect(state,seq),kind=structure(seq),group={index,offset,moves:Object.freeze(seq),key:patternKey(seq),kind,title:groupName[kind],why:structures[kind],...effect};
  state=effect.end;offset+=seq.length;return Object.freeze(group);
 });
 if(!c.met(state))throw new Error('Nicht verifizierte Lernfolge: '+c.id);
 return Object.freeze({...c,moves:Object.freeze([...c.moves]),groups:Object.freeze(groups),target:state});
}
export const algorithmCases=Object.freeze(originals.map(createCase));
export const algorithmCase=id=>algorithmCases.find(c=>c.id===id)||null;
export function matchingGroups(caseId,index){
 const c=algorithmCase(caseId),g=c?.groups[index];if(!g)return [];
 return algorithmCases.flatMap(other=>other.groups.filter(x=>x.key===g.key&&(other.id!==caseId||x.index!==index)).map(x=>({
  caseId:other.id,title:other.title,family:other.family,index:x.index,moves:x.moves,exact:x.moves.join(' ')===g.moves.join(' ')
 })));
}
export function sequenceFor(caseId,groupIndex){
 const c=algorithmCase(caseId);if(!c)return null;
 if(groupIndex===null)return {moves:c.moves,initial:c.initial,target:c.target};
 const g=Number.isInteger(groupIndex)&&c.groups[groupIndex];return g?{moves:g.moves,initial:g.initial,target:g.end}:null;
}
