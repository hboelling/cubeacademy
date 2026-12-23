import {applyMove,SOLVED,inverseSeq,grid,colorNames,names} from './cube-rules.js';
import {goals,rotateMove} from './course.js';
import {inspectCube,edges} from './physical-rules.js';
import {locatePiece,positionName} from './intuition.js';
import {solveCross} from './beginner-solver.js';

// The fixed orientation throughout Academy is white U, yellow D.
const specs=[['FR','FRU'],['BR','BRU'],['BL','BLU'],['FL','FLU']];
export const PAIRS=specs.map(([edge,corner],index)=>{
 const indices=[...locatePiece(SOLVED,corner).indices,...locatePiece(SOLVED,edge).indices];
 return Object.freeze({id:edge,index,edge,corner,indices:Object.freeze(indices),title:[...edge].map(c=>colorNames[c]).join('–')});
});
const exact=(s,indices)=>indices.every(i=>s[i]===SOLVED[i]);
export const pairSolved=(s,p)=>exact(s,p.indices);
export const solvedPairs=s=>PAIRS.filter(p=>pairSolved(s,p)).map(p=>p.id);
function piece(s,key){
 const actual=locatePiece(s,key),home=locatePiece(SOLVED,key);
 return {key,label:actual.label,indices:actual.indices,coordinates:actual.pos,position:positionName(actual.pos),target:positionName(home.pos),orientation:actual.orientation,exact:exact(s,home.indices)};
}
export function pairStatus(s){
 return PAIRS.map(p=>{
  const corner=piece(s,p.corner),edge=piece(s,p.edge);
  const adjacent=corner.coordinates.reduce((sum,v,i)=>sum+Math.abs(v-edge.coordinates[i]),0)===1;
  const aligned=adjacent&&[...p.edge].every(c=>grid[corner.indices.find(i=>s[i]===c)].face===grid[edge.indices.find(i=>s[i]===c)].face);
  return {id:p.id,title:p.title,solved:pairSolved(s,p),corner,edge,
   relation:corner.exact&&edge.exact?'Eingesetzt':aligned?'Verbunden und farblich ausgerichtet':adjacent?'Benachbart, aber nicht ausgerichtet':corner.exact?'Ecke sitzt bereits':edge.exact?'Kante sitzt bereits':corner.coordinates[1]===-1&&edge.coordinates[1]===-1?'Beide in der Arbeitsebene':'Mindestens ein Stein außerhalb der Arbeitsebene'};
 });
}
const identity=Array.from({length:54},(_,i)=>String.fromCharCode(i)).join('');
function permutation(seq){
 const transformed=seq.reduce(applyMove,identity),p=[];
 for(let i=0;i<54;i++)p[transformed.charCodeAt(i)]=String.fromCharCode(i);
 return p;
}
const transform=(k,p)=>[...k].map(c=>p[c.charCodeAt(0)]).join('');
function projection(s,p){
 return [p.corner,p.edge].map(key=>{
  const g=locatePiece(s,key);
  return String.fromCharCode(...[...key].map(c=>g.indices.find(i=>s[i]===c)));
 }).join('');
}
const macros=(()=>{
 const map=new Map();
 for(const d of ['D',"D'",'D2']){
  map.set(d,[d]);
  for(let rotation=0;rotation<4;rotation++)for(const r of ['R',"R'"]){
   const seq=[r,d,inverseSeq([r])[0]].map(m=>rotateMove(m,rotation));
   map.set(seq.join(' '),seq);
  }
 }
 return [...map.values()].map(moves=>({moves,end:moves.reduce(applyMove,SOLVED),back:permutation(inverseSeq(moves))})).filter(m=>goals.cross(m.end));
})();
const cache=new Map();
// Reverse Dijkstra searches only the five labelled stickers of a pair.
// The cost is half-turn metric (a 180-degree turn counts as one).
function paths(pair,protectedIds){
 const key=pair.id+':'+protectedIds.join(',');
 if(cache.has(key))return cache.get(key);
 const protectedPairs=PAIRS.filter(p=>protectedIds.includes(p.id));
 const allowed=macros.filter(m=>protectedPairs.every(p=>pairSolved(m.end,p)));
 const target=projection(SOLVED,pair),parents=new Map([[target,{cost:0,next:null,moves:[]}]]),queue=[{key:target,cost:0}];
 while(queue.length){
  queue.sort((a,b)=>b.cost-a.cost);
  const current=queue.pop();
  if(parents.get(current.key).cost!==current.cost)continue;
  for(const macro of allowed){
   const previous=transform(current.key,macro.back),cost=current.cost+macro.moves.length;
   if((parents.get(previous)?.cost??Infinity)<=cost)continue;
   parents.set(previous,{cost,next:current.key,moves:macro.moves});
   queue.push({key:previous,cost});
  }
 }
 cache.set(key,parents);return parents;
}
function candidate(s,pair,protectedIds){
 const table=paths(pair,protectedIds),source=projection(s,pair);
 if(!table.has(source))return null;
 let key=source,state=s;const moves=[],groups=[];
 while(table.get(key)?.next!==null){
  const node=table.get(key);
  if(!node||moves.length>60)return null;
  state=node.moves.reduce(applyMove,state);
  if(!goals.cross(state)||protectedIds.some(id=>!pairSolved(state,PAIRS.find(p=>p.id===id))))return null;
  moves.push(...node.moves);groups.push(node.moves.length);key=node.next;
 }
 if(!pairSolved(state,pair))return null;
 const completed=solvedPairs(state),status=pairStatus(s).find(p=>p.id===pair.id);
 return {id:pair.id,title:pair.title,moves,groups,completed,protected:protectedIds,
  reason:status.relation+'. Darum werden beide erst passend zueinander gebracht und dann gemeinsam eingesetzt. Kreuz und fertige Paare öffnen sich dabei nur kurz und stimmen nach jedem Teilblock wieder.'};
}
export function analyzeF2L(s){
 if(!inspectCube(s).ok)throw Error('Ungültiger Würfelzustand.');
 const pairs=pairStatus(s);
 if(!goals.cross(s)){
  const cross=solveCross(s);
  return {stage:'cross',pairs,protected:[],candidates:[{id:'cross',title:'Weißes Kreuz',moves:cross.moves,groups:cross.groups,completed:solvedPairs(cross.state),protected:[],reason:'Erst das fertige Kreuz zeigt, zwischen welche Seiten jedes Paar gehört. Ohne Kreuz gäbe es keinen festen Zielschlitz.'}],recommended:'cross'};
 }
 const protectedIds=solvedPairs(s);
 if(protectedIds.length===4)return {stage:'done',pairs,protected:protectedIds,candidates:[],recommended:null};
 const candidates=PAIRS.filter(p=>!protectedIds.includes(p.id)).map(p=>candidate(s,p,protectedIds)).filter(Boolean);
 candidates.sort((a,b)=>a.moves.length-b.moves.length||b.completed.length-a.completed.length||a.id.localeCompare(b.id));
 return {stage:'pairs',pairs,protected:protectedIds,candidates,recommended:candidates[0]?.id??null};
}
export function turnImpact(s,move,id,protectedIds=[]){
 const next=applyMove(s,move),pair=PAIRS.find(p=>p.id===id);
 const beforeRelation=pair?pairStatus(s).find(p=>p.id===id).relation:null,afterRelation=pair?pairStatus(next).find(p=>p.id===id).relation:null;
 const pieces=pair?[pair.corner,pair.edge].map(key=>{
  const from=piece(s,key),to=piece(next,key);
  return {label:from.label,from:from.position,to:to.position,changed:from.orientation!==to.orientation||from.position!==to.position,exact:to.exact};
 }):[];
 const crossCorrect=state=>edges.slice(0,4).filter(indices=>exact(state,indices)).length;
 return {pieces,beforeRelation,afterRelation,crossBefore:crossCorrect(s),crossAfter:crossCorrect(next),cross:goals.cross(next),open:protectedIds.filter(id=>!solvedPairs(next).includes(id)).map(id=>PAIRS.find(p=>p.id===id).title),target:pair?pairSolved(next,pair):goals.cross(next),face:names[move[0]]};
}
