import {applyMove,SOLVED,inverseSeq,movesOf,colorNames} from './cube-rules.js';
import {goals,rotateMove} from './course.js';
import {inspectCube,edges,corners} from './physical-rules.js';
import {locatePiece,positionName} from './intuition.js';
import {ollGoal} from './oll-engine.js';

// D is the yellow layer. Facelets from the four side strips in cyclic order.
export const PLL_FACES=Object.freeze(['F','R','B','L']);
const stripIndices=Object.freeze(PLL_FACES.flatMap(f=>{const offset='URFDLB'.indexOf(f)*9;return [offset+6,offset+7,offset+8];}));
const slotKey=s=>stripIndices.map(i=>s[i]).join('');
const cornersHome=s=>corners.slice(4,8).every(indices=>indices.every(i=>s[i]===SOLVED[i]));
const edgesHome=s=>edges.slice(4,8).every(indices=>indices.every(i=>s[i]===SOLVED[i]));
export const pllGoal=s=>s===SOLVED;
export const pllPatternKey=slotKey;

// PLL classes are invariant under rotations of the work layer before and
// after permutation (AUF). The second rotation is implemented by cycling
// the four side color labels, which is equivalent to rotating cubie labels.
export function pllCaseId(s){
 if(typeof s!=='string'||s.length!==54||!ollGoal(s))return null;
 const keys=[];
 for(let a=0;a<4;a++){
  const key=slotKey(s);
  for(let b=0;b<4;b++)keys.push([...key].map(c=>PLL_FACES[(PLL_FACES.indexOf(c)+b)%4]).join(''));
  s=applyMove(s,'D');
 }
 return keys.sort()[0];
}
export const PLL_ALIGNMENT_ID=pllCaseId(SOLVED);
function exactCount(s,slots){return slots.filter(ix=>ix.every(i=>s[i]===SOLVED[i])).length;}
export function pllPattern(s){
 const strips=PLL_FACES.map((face,i)=>{
  const cells=stripIndices.slice(i*3,i*3+3).map(j=>s[j]);
  return {face,cells,headlight:cells[0]===cells[2],bar:cells.every(c=>c===cells[0]),aligned:cells.every(c=>c===face)};
 });
 return {id:pllCaseId(s),strips,headlights:strips.filter(s=>s.headlight).length,bars:strips.filter(s=>s.bar).length,
  alignedSides:strips.filter(s=>s.aligned).length,corners:exactCount(s,corners.slice(4,8)),edges:exactCount(s,edges.slice(4,8)),middle:goals.middle(s),oriented:ollGoal(s),complete:pllGoal(s)};
}
const specs=[
 {id:'turn',title:'Gelbe Ebene ausrichten',sequence:'D',reason:'Die Steine können zueinander schon passen und trotzdem vor der falschen Seite stehen. Eine Drehung der gelben Ebene richtet sie aus, ohne etwas zu vertauschen.'},
 {id:'half',title:'Gelbe Ebene ausrichten',sequence:'D2',reason:'Die gelben Steine stehen genau gegenüber von ihrem Platz. Eine halbe Drehung genügt. Die ersten zwei Ebenen sind davon nicht betroffen.'},
 {id:'edge',title:'Drei Kanten umplatzieren (U-Perm)',sequence:"R D' R D R D R D' R' D' R2",reason:'Nur zwei Kanten zu tauschen ist am Würfel nicht möglich. Deshalb wandern hier drei Kanten im Kreis. Die vierte Kante und alle Ecken bleiben, wo sie sind.'},
 {id:'swap',title:'Ecken und Kanten tauschen (T-Perm)',sequence:"R D R' D' R' B R2 D' R' D' R D R' B'",reason:'Ein einzelner Tausch ist nicht möglich, zwei gleichzeitig schon. Darum wechseln zwei Ecken und zwei Kanten zusammen ihren Platz. Gelb zeigt danach weiter richtig, und die ersten zwei Ebenen stimmen wieder.'}
];
const macros=(()=>{
 const unique=new Map();
 for(const spec of specs)for(let rotation=0;rotation<4;rotation++){
  const seq=movesOf(spec.sequence).map(m=>rotateMove(m,rotation));
  for(const reversed of [false,true]){
   const moves=reversed?inverseSeq(seq):seq,key=moves.join(' ');
   if(unique.has(key))continue;
   const end=moves.reduce(applyMove,SOLVED);
   if(!ollGoal(end)||!inspectCube(end).ok)throw Error('Ungültiger PLL-Teilblock');
   if(spec.id==='edge'&&!cornersHome(end))throw Error('Kantenfolge verändert Ecken');
   unique.set(key,{...spec,moves,back:inverseSeq(moves),reversed});
  }
 }
 return [...unique.values()];
})();
function reverseTable(roots,allowed){
 const table=new Map(),queue=[];
 for(const state of roots){
  if(table.has(state))continue;
  table.set(state,{state,cost:0,next:null,macro:null});queue.push({state,cost:0});
 }
 while(queue.length){
  queue.sort((a,b)=>b.cost-a.cost);
  const {state,cost}=queue.pop(),node=table.get(state);
  if(node.cost!==cost)continue;
  for(const macro of allowed){
   const previous=macro.back.reduce(applyMove,state),nextCost=cost+macro.moves.length;
   if((table.get(previous)?.cost??Infinity)<=nextCost)continue;
   table.set(previous,{state:previous,cost:nextCost,next:state,macro});queue.push({state:previous,cost:nextCost});
  }
 }
 return table;
}
let tables;
function getTables(){
 if(tables)return tables;
 const direct=reverseTable([SOLVED],macros);
 const edge=reverseTable([SOLVED],macros.filter(m=>m.id==='edge'));
 const corner=reverseTable([...edge.values()].map(n=>n.state),macros.filter(m=>m.id!=='edge'));
 if(direct.size!==288||edge.size!==12||corner.size!==288)throw Error('PLL-Permutationsraum unvollständig');
 tables={direct,edge,corner};return tables;
}
function route(state,table,stage){
 const blocks=[];let current=state;
 for(let i=0;i<30;i++){
  const node=table.get(current);
  if(!node)throw Error('Kein geprüfter PLL-Weg');
  if(node.next===null)return {state:current,blocks};
  const next=node.macro.moves.reduce(applyMove,current);
  if(next!==node.next||!ollGoal(next))throw Error('PLL-Teilblock nicht verifiziert');
  blocks.push({id:node.macro.id,title:node.macro.title,reason:node.macro.reason,moves:node.macro.moves,stage,before:pllPattern(current),after:pllPattern(next),beforeState:current,endState:next});
  current=next;
 }
 throw Error('PLL-Suchgrenze erreicht');
}
const plan=(id,title,blocks)=>({id,title,blocks,moves:blocks.flatMap(b=>b.moves),endState:blocks.at(-1)?.endState??null});
export function analyzePLL(state){
 if(!inspectCube(state).ok)throw Error('Ungültiger Würfelzustand');
 if(!ollGoal(state))return {stage:goals.middle(state)?'oll':'f2l',pattern:null,paths:[],recommended:null};
 const pattern=pllPattern(state);
 if(pattern.complete)return {stage:'done',pattern,paths:[],recommended:null};
 const t=getTables(),direct=route(state,t.direct,'Direkter Musterweg'),corner=route(state,t.corner,'Ecken platzieren'),edge=route(corner.state,t.edge,'Kanten platzieren');
 if(!pllGoal(direct.state)||!cornersHome(corner.state)||!pllGoal(edge.state))throw Error('PLL-Zielprüfung fehlgeschlagen');
 const paths=[plan('twoLook','Schritt für Schritt',[...corner.blocks,...edge.blocks]),plan('direct','Direkter Musterweg',direct.blocks)];
 return {stage:pattern.id===PLL_ALIGNMENT_ID?'alignment':'pll',pattern,paths,recommended:'twoLook'};
}
let catalog,alignment;
export function pllCases(){
 if(catalog)return catalog;
 const bank=new Map();
 for(const {state,cost} of getTables().direct.values()){
  const id=pllCaseId(state);if(id===PLL_ALIGNMENT_ID)continue;
  const entry=bank.get(id);
  if(!entry||cost<entry.cost)bank.set(id,{id,state,cost,pattern:pllPattern(state)});
 }
 catalog=[...bank.values()].sort((a,b)=>a.cost-b.cost||b.pattern.headlights-a.pattern.headlights||a.id.localeCompare(b.id));
 if(catalog.length!==21)throw Error('PLL-Fallkatalog unvollständig: '+catalog.length);
 alignment={id:PLL_ALIGNMENT_ID,state:applyMove(SOLVED,'D'),cost:1,pattern:pllPattern(applyMove(SOLVED,'D'))};
 return catalog;
}
export function pllCase(id){const bank=pllCases();return id===PLL_ALIGNMENT_ID?alignment:bank.find(c=>c.id===id)||null;}
export function pllVariant(id,v){
 const item=pllCase(id);if(!item||id===PLL_ALIGNMENT_ID||!Number.isInteger(v)||v<0||v>=4)return null;
 let state=item.state;for(let i=0;i<v;i++)state=applyMove(state,'D');
 return state;
}
export function pllQuizChoices(id,variant=0){
 const target=pllCase(id);if(!target||id===PLL_ALIGNMENT_ID)return [];
 const distance=c=>Math.abs(c.pattern.headlights-target.pattern.headlights)+Math.abs(c.pattern.bars-target.pattern.bars)*2;
 const alternatives=pllCases().filter(c=>c.id!==id).sort((a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id)).slice(0,3);
 const options=[target,...alternatives],offset=(pllCases().indexOf(target)+variant)%4;
 return [...options.slice(offset),...options.slice(0,offset)].map(c=>({id:c.id,state:c.state}));
}
export function pllTurnImpact(s,move){
 const next=applyMove(s,move),before=pllPattern(s),after=pllPattern(next);
 const pieces=[...edges.slice(4,8),...corners.slice(4,8)].flatMap(indices=>{
  const key=indices.map(i=>SOLVED[i]).sort().join(''),a=locatePiece(s,key),b=locatePiece(next,key),home=locatePiece(SOLVED,key);
  const from=a.pos.join(),to=b.pos.join();
  if(from===to)return [];
  return [{key,label:[...key].map(c=>colorNames[c]).join('–')+(indices.length===2?'-Kante':'-Ecke'),coordinates:a.pos,from:positionName(a.pos),to:positionName(b.pos),target:positionName(home.pos),correct:home.pos.join()===to}];
 });
 return {before,after,pieces,next,protected:ollGoal(next),middle:goals.middle(next)};
}
export function permutationCoverage(){const t=getTables();return {permutations:t.direct.size,corners:t.corner.size,edges:t.edge.size,cases:pllCases().length};}
// The full set is useful for exhaustive verification and diagnostics.
export function pllStates(){return [...getTables().direct.keys()];}
export const pllCornersHome=cornersHome;
export const pllEdgesHome=edgesHome;
