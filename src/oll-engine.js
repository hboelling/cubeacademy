import {applyMove,SOLVED,inverseSeq,movesOf,grid,colorNames,names} from './cube-rules.js';
import {goals,rotateMove} from './course.js';
import {inspectCube,edges,corners} from './physical-rules.js';
import {locatePiece,positionName} from './intuition.js';

const lastIndices=grid.flatMap((g,i)=>g.pos[1]===-1?[i]:[]);
const orientedEdges=[28,30,32,34],orientedCorners=[27,29,33,35];
export const ollGoal=s=>goals.middle(s)&&s.slice(27,36)==='D'.repeat(9);
const mask=s=>lastIndices.map(i=>s[i]==='D'?'1':'0').join('');
const yellow=s=>[...s].flatMap((c,i)=>c==='D'?[i]:[]);
export const ollPatternKey=s=>mask(s);
export function ollCaseId(s){
 if(typeof s!=='string'||s.length!==54||!goals.middle(s))return null;
 const keys=[];for(let i=0;i<4;i++){keys.push(mask(s));s=applyMove(s,'D');}
 return keys.sort()[0];
}
function count(s,indices){return indices.filter(i=>s[i]==='D').length;}
export function ollPattern(s){
 const edgeCount=count(s,orientedEdges),cornerCount=count(s,orientedCorners);
 const line=edgeCount===2&&((s[28]==='D'&&s[34]==='D')||(s[30]==='D'&&s[32]==='D'));
 return {id:ollCaseId(s),edgeCount,cornerCount,faceCount:1+edgeCount+cornerCount,shape:edgeCount===4?'Kreuz':edgeCount===2?(line?'Linie':'Winkel'):edgeCount===0?'Punkt':'Zwischenzustand',yellow:yellow(s),middle:goals.middle(s),complete:ollGoal(s)};
}
const specs=[
 {id:'turn',title:'Arbeitsebene ausrichten',sequence:'D',reason:'Die nächste Folge wirkt nur aus einer bestimmten Haltung. Statt den ganzen Würfel umzugreifen, drehst du nur die gelbe Ebene. An der Ausrichtung ändert das nichts.'},
 {id:'half',title:'Arbeitsebene ausrichten',sequence:'D2',reason:'Das Muster liegt genau verkehrt herum für die nächste Folge. Eine halbe Drehung der gelben Ebene bringt es in die passende Lage.'},
 {id:'edge',title:'Kanten orientieren',sequence:"B R D R' D' B'",reason:'Kanten kommen vor den Ecken, weil die Eckenfolge das Kreuz nicht mehr zerstört. Die sechs Züge öffnen eine Seite, kippen zwei gelbe Kanten und schließen die Seite wieder. Danach stimmen die ersten zwei Ebenen.'},
 {id:'corner',title:'Ecken orientieren (Sune)',sequence:"R D R' D R D2 R'",reason:'Die sieben Züge holen ein fertiges Paar heraus und setzen es wieder ein. Unterwegs drehen sich drei gelbe Ecken, die vierte bleibt ausgerichtet. Darum wählst du vorher aus, welche Ecke stehen bleiben soll.'}
];
// Fixed orientation white U / yellow D. Every macro is generated from verified
// geometry; both directions and four side rotations are included.
const macros=(()=>{
 const unique=new Map();
 for(const spec of specs)for(let rotation=0;rotation<4;rotation++){
  const seq=movesOf(spec.sequence).map(m=>rotateMove(m,rotation));
  for(const reversed of [false,true]){
   const moves=reversed?inverseSeq(seq):seq,key=moves.join(' ');
   if(unique.has(key))continue;
   const end=moves.reduce(applyMove,SOLVED);
   if(!goals.middle(end))throw Error('Ungültiger OLL-Teilblock');
   unique.set(key,{...spec,moves,back:inverseSeq(moves),reversed,title:spec.id==='corner'&&reversed?'Ecken orientieren (inverse Sune)':spec.title});
  }
 }
 return [...unique.values()];
})();
// The 21 binary stickers of the last layer determine orientation independently
// of the permutation of the pieces. Use a legal representative for each key.
function reverseTable(roots,allowed){
 const table=new Map(),queue=[];
 for(const state of roots){
  const key=mask(state);if(table.has(key))continue;
  table.set(key,{key,state,cost:0,next:null,macro:null});queue.push({key,cost:0});
 }
 while(queue.length){
  queue.sort((a,b)=>b.cost-a.cost);
  const {key,cost}=queue.pop(),node=table.get(key);
  if(node.cost!==cost)continue;
  for(const macro of allowed){
   const state=macro.back.reduce(applyMove,node.state),previous=mask(state),nextCost=cost+macro.moves.length;
   if((table.get(previous)?.cost??Infinity)<=nextCost)continue;
   table.set(previous,{key:previous,state,cost:nextCost,next:key,macro});queue.push({key:previous,cost:nextCost});
  }
 }
 return table;
}
let tables;
function getTables(){
 if(tables)return tables;
 const direct=reverseTable([SOLVED],macros);
 const corner=reverseTable([SOLVED],macros.filter(m=>m.id!=='edge'));
 const edge=reverseTable([...direct.values()].filter(n=>goals.yellowCross(n.state)).map(n=>n.state),macros.filter(m=>m.id!=='corner'));
 if(direct.size!==216||corner.size!==27||edge.size!==216)throw Error('OLL-Orientierungsraum unvollständig');
 tables={direct,corner,edge};return tables;
}
function route(state,table,stage){
 const blocks=[];let current=state;
 for(let i=0;i<30;i++){
  const node=table.get(mask(current));
  if(!node)throw Error('Kein geprüfter OLL-Weg');
  if(node.next===null)return {state:current,blocks};
  const next=node.macro.moves.reduce(applyMove,current);
  if(mask(next)!==node.next||!goals.middle(next))throw Error('OLL-Teilblock nicht verifiziert');
  const before=ollPattern(current),after=ollPattern(next);
  blocks.push({id:node.macro.id,title:node.macro.title,reason:node.macro.reason,moves:node.macro.moves,stage,before,after,beforeState:current,endState:next});
  current=next;
 }
 throw Error('OLL-Suchgrenze erreicht');
}
const plan=(id,title,blocks)=>({id,title,blocks,moves:blocks.flatMap(b=>b.moves),endState:blocks.at(-1)?.endState??null});
export function analyzeOLL(state){
 if(!inspectCube(state).ok)throw Error('Ungültiger Würfelzustand');
 if(!goals.middle(state))return {stage:'f2l',pattern:null,paths:[],recommended:null};
 const pattern=ollPattern(state);
 if(pattern.complete)return {stage:'done',pattern,paths:[],recommended:null};
 const t=getTables(),direct=route(state,t.direct,'Direkter Musterweg'),edge=route(state,t.edge,'Gelbes Kreuz'),corner=route(edge.state,t.corner,'Gelbe Ecken');
 if(!ollGoal(direct.state)||!goals.yellowCross(edge.state)||!ollGoal(corner.state))throw Error('OLL-Zielprüfung fehlgeschlagen');
 const paths=[plan('twoLook','Schritt für Schritt', [...edge.blocks,...corner.blocks]),plan('direct','Direkter Musterweg',direct.blocks)];
 return {stage:'oll',pattern,paths,recommended:'twoLook'};
}
// Build all 57 rotational classes and one valid representative for each.
// Case identity includes side-facing yellow stickers, not merely the 3×3 face.
let catalog;
export function ollCases(){
 if(catalog)return catalog;
 const bank=new Map();
 for(const {state,cost} of getTables().direct.values()){
  if(ollGoal(state))continue;
  const id=ollCaseId(state),entry=bank.get(id);
  if(!entry||cost<entry.cost)bank.set(id,{id,state,cost,pattern:ollPattern(state)});
 }
 const priority={'Kreuz':0,'Linie':1,'Winkel':2,'Punkt':3};
 catalog=[...bank.values()].sort((a,b)=>priority[a.pattern.shape]-priority[b.pattern.shape]||a.cost-b.cost||a.id.localeCompare(b.id));
 if(catalog.length!==57)throw Error('OLL-Fallkatalog unvollständig');
 return catalog;
}
export function ollCase(id){return ollCases().find(c=>c.id===id)||null;}
// Distractors prefer the same edge shape and corner count, so side-facing
// yellow stickers matter. Candidate order is stable for a given case.
export function ollQuizChoices(id,variant=0){
 const target=ollCase(id);if(!target)return [];
 const distance=c=>(c.pattern.shape===target.pattern.shape?0:4)+Math.abs(c.pattern.cornerCount-target.pattern.cornerCount);
 const alternatives=ollCases().filter(c=>c.id!==id).sort((a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id)).slice(0,3);
 const options=[target,...alternatives];
 const offset=(ollCases().indexOf(target)+variant)%options.length;
 return [...options.slice(offset),...options.slice(0,offset)].map(c=>({id:c.id,state:c.state}));
}
export function ollVariant(id,v){
 const item=ollCase(id);if(!item||!Number.isInteger(v)||v<0||v>=4)return null;
 let state=item.state;for(let i=0;i<v;i++)state=applyMove(state,'D');
 return state;
}
export function ollTurnImpact(s,move){
 const next=applyMove(s,move),before=ollPattern(s),after=ollPattern(next);
 const pieces=[...edges.slice(4,8),...corners.slice(4,8)].flatMap(indices=>{
  const key=indices.map(i=>SOLVED[i]).sort().join(''),a=locatePiece(s,key),b=locatePiece(next,key);
  const from=a.indices.find(i=>s[i]==='D'),to=b.indices.find(i=>next[i]==='D');
  if(from===to)return [];
  return [{key,label:[...key].map(c=>colorNames[c]).join('–')+(indices.length===2?'-Kante':'-Ecke'),coordinates:a.pos,from:positionName(a.pos),to:positionName(b.pos),fromFace:names[grid[from].face],toFace:names[grid[to].face],oriented:grid[to].face==='D'}];
 });
 return {before,after,pieces,next,protected:goals.middle(next)};
}
export function orientationCoverage(){const t=getTables();return {patterns:t.direct.size,corners:t.corner.size,edges:t.edge.size,cases:ollCases().length};}
