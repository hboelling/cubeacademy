import {createExercise,required} from './course.js';
import {grid,faces,names,colorNames,stateFromMoves,description} from './cube-rules.js';
import {explainMove} from './coach.js';
export const QUIZ_COUNT=3,QUESTION_XP=10;
export const concepts=['position','target','prediction'];
export const knowledgeKeys=required.flatMap(l=>concepts.map(c=>l.id+':'+c));
const slots=[...new Set(grid.map(g=>g.pos.join()))].map(key=>{
 const indices=grid.flatMap((g,i)=>g.pos.join()===key?[i]:[]);
 const fs=indices.map(i=>grid[i].face);
 return {id:[...fs].sort().join(''),indices,position:grid[indices[0]].pos,faces:fs};
}).filter(s=>s.indices.length>1);
const location=s=>s.faces.map(f=>names[f]+' ('+colorNames[f]+')').join(' / ');
function shuffleSeed(list,seed){const out=[...list];let n=2166136261;for(const c of seed)n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;for(let i=out.length-1;i>0;i--){n=(Math.imul(n,1664525)+1013904223)>>>0;const j=n%(i+1);[out[i],out[j]]=[out[j],out[i]];}return out;}
export const newQuiz=()=>({index:0,results:[]});
export function sanitizeQuiz(q){
 if(!q||!Number.isInteger(q.index)||q.index<0||q.index>QUIZ_COUNT||!Array.isArray(q.results))return null;
 const results=q.results.slice(0,QUIZ_COUNT);
 if(results.length<q.index||results.length>q.index+1||results.some(r=>!r||!(typeof r.choice==='string'||r.choice===null)||typeof r.correct!=='boolean'||![0,QUESTION_XP].includes(r.earned)))return null;
 return {index:q.index,results};
}
export function questionFor(mode,variant,index){
 if(!required.some(l=>l.id===mode)||!concepts[index])return null;
 const e=createExercise(mode,variant),state=stateFromMoves(e.startSeq),x=explainMove(state,e.moves,mode);
 if(!x)return null;
 const from=slots.find(s=>s.position.join()===x.position.join()),target=slots.find(s=>s.id===x.pieceKey),after=slots.find(s=>s.position.join()===x.toPosition.join());
 const qkind=concepts[index],key=mode+':'+qkind,answer=[from,target,after][index],move=e.moves[0],instruction=description(move);
 const prompt=[
  'Wo sitzt der weiß umrandete Stein gerade?',
  'An welchen Platz gehört dieser Stein im vollständig gelösten Würfel?',
  'Wohin gelangt der markierte Stein bei dieser Drehung?'
 ][index];
 const explanation=[
  'Er sitzt aktuell an '+location(from)+'. Die Mittelfarben dieser Ebenen verraten seine aktuelle Position.',
  'Seine Farben sind '+x.pieceKey.split('').map(c=>colorNames[c]).join(', ')+'. Deshalb gehört er zwischen '+location(target)+'. Die Mittelfarben bestimmen den Zielplatz, unabhängig davon, wie der Stein verdreht ist.',
  'Bei '+move.replace("'","′")+' bewegt sich derselbe Stein von '+location(from)+' nach '+location(after)+'. '+(x.kind==='direct'?'Damit erreicht er sein Teilziel.':x.kind==='setup'?'Damit bereitest du spätere Züge vor.':'Beobachte den Stein bei den folgenden Zügen.')
 ][index];
 const pool=shuffleSeed(slots.filter(s=>s.faces.length===from.faces.length&&s.id!==answer.id),key+variant).slice(0,3);
 return {key,kind:qkind,prompt,instruction:index===2?instruction.title+' · '+instruction.direction:null, options:shuffleSeed([answer,...pool],key+variant+'options').map(s=>({id:s.id,label:location(s)})),answer:answer.id,explanation,position:from.position,indices:from.indices,state,afterState:index===2?x.afterState:null,afterIndices:index===2?x.toIndices:null};
}
// Shared pure transition. The server independently derives the question and validates the answer.
export function answerQuiz(quiz,mode,variant,choice,profileAwarded){
 const q=sanitizeQuiz(quiz),question=q&&questionFor(mode,variant,q.index);
 if(!question||q.results.length!==q.index||!(choice===null||question.options.some(o=>o.id===choice)))return null;
 const correct=choice===question.answer,earned=correct&&!profileAwarded?QUESTION_XP:0;
 return {...q,results:[...q.results,{choice,correct,earned}]};
}
export function advanceQuiz(quiz){const q=sanitizeQuiz(quiz);if(!q||q.index>=QUIZ_COUNT||q.results.length!==q.index+1)return null;return {...q,index:q.index+1};}
