import {applyMove,faces,SOLVED,inverseSeq,movesOf} from './cube-rules.js';
import {goals,rotateMove} from './course.js';
import {inspectCube,edges,corners,validatePlan} from './physical-rules.js';
export const stages=[['cross',goals.cross],['first',goals.first],['middle',goals.middle],['yellowCross',goals.yellowCross],['yellowEdges',goals.yellowEdges],['yellowCorners',goals.yellowCorners],['solved',goals.solved]];
export const phaseInfo=[
 {title:'Weißes Kreuz',why:'Die vier weißen Kanten gehören zur weißen Mitte. Ihre zweite Farbe muss zu der jeweiligen Seitenmitte passen.'},
 {title:'Weiße Ecken',why:'Setze die vier Ecken mit Weiß an ihre Plätze. Damit stimmt die gesamte erste Ebene.'},
 {title:'Mittlere Ebene',why:'Setze die vier Kanten ohne Weiß und Gelb ein. Die erste Ebene wird am Ende jeder Teilfolge wiederhergestellt.'},
 {title:'Gelbes Kreuz',why:'Richte die gelben Kanten zur gelben Mitte aus. Ihre Seitenfarben müssen noch nicht übereinstimmen.'},
 {title:'Gelbe Kanten',why:'Platziere die gelben Kanten zwischen ihren passenden Mittelfarben. Die ersten zwei Ebenen bleiben erhalten.'},
 {title:'Gelbe Ecken positionieren',why:'Bringe jede gelbe Ecke zwischen ihre drei Mittelfarben. Ihre Drehung ist noch nicht wichtig.'},
 {title:'Gelbe Ecken ausrichten',why:'Drehe die letzten Ecken in die richtige Orientierung. Schließe jede Teilfolge ab, auch wenn zwischendurch Steine verschoben werden.'}
];
const allMoves=faces.flatMap(f=>['',"'",'2'].map(s=>[f+s]));
const macros=(...ss)=>{const out=new Map();for(const s of ss){const m=movesOf(s);for(let v=0;v<4;v++){const seq=m.map(m=>rotateMove(m,v));for(const q of [seq,inverseSeq(seq)])out.set(q.join(' '),q);}}return [...out.values()];};
const first=macros('D','D2',"R D R'");
const middle=macros('D','D2',"D R D' R' D' B' D B");
const orientEdges=macros('D','D2',"B R D R' D' B'");
const permEdges=macros('D','D2',"R D R' D R D2 R' D");
const permCorners=macros("D R D' L' D R' D' L");
const twistCorners=macros("R' U' R U R' U' R U D R' U' R U R' U' R U R' U' R U R' U' R U D'");
const identity=Array.from({length:54},(_,i)=>String.fromCharCode(i)).join('');
const permutation=seq=>{const out=seq.reduce(applyMove,identity),p=[];for(let i=0;i<54;i++)p[out.charCodeAt(i)]=String.fromCharCode(i);return p;};
const transform=(k,p)=>{let s='';for(let i=0;i<k.length;i++)s+=p[k.charCodeAt(i)];return s;};
const keyOf=arr=>String.fromCharCode(...arr.flat());
const definitions=[
 {piece:'edges',indices:[0,1,2,3],moves:allMoves},
 {piece:'corners',indices:[0,1,2,3],moves:first},
 {piece:'edges',indices:[8,9,10,11],moves:middle},
 {piece:'edges',indices:[4,5,6,7],moves:orientEdges,goal:k=>[0,2,4,6].every(i=>Math.floor(k.charCodeAt(i)/9)===3)},
 {piece:'edges',indices:[4,5,6,7],moves:permEdges},
 {piece:'corners',indices:[4,5,6,7],moves:permCorners,goal:k=>[0,1,2,3].every(i=>[...k.slice(i*3,i*3+3)].map(c=>c.charCodeAt(0)).sort((a,b)=>a-b).join()===corners[i+4].slice().sort((a,b)=>a-b).join())},
 {piece:'corners',indices:[4,5,6,7],moves:twistCorners}
];
const cache=new Map();
function table(i){
 if(cache.has(i))return cache.get(i);
 const d=definitions[i],slots=d.piece==='edges'?edges:corners,target=keyOf(d.indices.map(x=>slots[x]));
 const moves=d.moves.filter(seq=>i===0||stages[i-1][1](seq.reduce(applyMove,SOLVED)));
 const perms=moves.map(seq=>permutation(inverseSeq(seq))); // reverse expansion stores the forward move to parent
 const parents=new Map([[target,-1]]),queue=[target];
 for(let head=0;head<queue.length;head++)for(let m=0;m<perms.length;m++){const k=transform(queue[head],perms[m]);if(!parents.has(k)){parents.set(k,m);queue.push(k);}}
 // Multi-source BFS for partial goals: all oriented edge or correctly positioned corner projections.
 if(d.goal){const roots=queue.filter(d.goal);parents.clear();queue.length=0;for(const k of roots){parents.set(k,-1);queue.push(k);}for(let head=0;head<queue.length;head++)for(let m=0;m<perms.length;m++){const k=transform(queue[head],perms[m]);if(!parents.has(k)){parents.set(k,m);queue.push(k);}}}
 const t={parents,moves};cache.set(i,t);return t;
}
function solveStage(initial,i){
 const [id,goal]=stages[i],d=definitions[i],moves=[],groups=[];let state=initial;
 if(!goal(state)){
  const t=table(i);let steps=0;
  while(!goal(state)){
   const parsed=inspectCube(state),k=keyOf(d.indices.map(x=>parsed[d.piece].positions[x])),m=t.parents.get(k);
   if(m===undefined||m===-1||steps++>100)throw Error('Zwischenziel '+id+' nicht erreichbar');
   const seq=t.moves[m];state=seq.reduce(applyMove,state);moves.push(...seq);groups.push(seq.length);
  }
 }
 return {id,moves,groups,state};
}
export function solveCross(initial){
 if(!inspectCube(initial).ok)throw Error('Ungültiger Würfelzustand');
 return solveStage(initial,0);
}
export function solveBeginner(initial,onStage=()=>{}){
 if(!inspectCube(initial).ok)throw Error('Ungültiger Würfelzustand');let state=initial;const phases=[];
 for(let i=0;i<stages.length;i++){
  onStage(i);const {state:next,...phase}=solveStage(state,i);state=next;phases.push(phase);
 }
 if(!validatePlan(initial,phases,stages))throw Error('Lösungsprüfung fehlgeschlagen');return phases;
}
export const tableSizes=()=>definitions.map((_,i)=>table(i).parents.size);
