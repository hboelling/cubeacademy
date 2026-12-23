/** A worker's suggested route is kept only if the actual moves reach all seven
 * cumulative learning goals. Retain the selected route between matching turns,
 * including temporary disturbances inside a multi-turn algorithm. */
import {validMoves,applyMove,SOLVED} from './cube-rules.js';
import {goals} from './course.js';
import {inspectCube} from './physical-rules.js';
import {BEGINNER_PHASES} from './beginner-path.js';
export function verifiedRoute(initial,phases){
 if(!inspectCube(initial).ok||!Array.isArray(phases)||phases.length!==BEGINNER_PHASES.length)return null;
 let state=initial;const steps=[];
 for(let i=0;i<BEGINNER_PHASES.length;i++){
  const phase=BEGINNER_PHASES[i],candidate=phases[i];
  if(candidate?.id!==phase.id||!validMoves(candidate.moves,480)||steps.length+candidate.moves.length>480||!Array.isArray(candidate.groups)||candidate.groups.length>480||!candidate.groups.every(n=>Number.isSafeInteger(n)&&n>0&&n<=480)||candidate.groups.reduce((a,b)=>a+b,0)!==candidate.moves.length)return null;
  let index=0;
  for(const length of candidate.groups)for(let n=0;n<length;n++){
   const move=candidate.moves[index++],before=state;state=applyMove(state,move);
   steps.push({phase:phase.id,move,before,after:state,groupRemaining:length-n});
  }
  if(!goals[phase.id](state))return null;
 }
 return state===SOLVED?steps:null;
}
export function advanceRoute(route,before,move,after){
 if(!Array.isArray(route)||!route.length)return null;
 const n=route[0];
 return n.before===before&&n.move===move&&n.after===after?route.slice(1):null;
}
export function phaseMoves(route){if(!route?.length)return [];const id=route[0].phase;let n=0;while(route[n]?.phase===id)n++;return route.slice(0,n).map(s=>s.move);}
