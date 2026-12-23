/** Legal, deterministic exercises built from the existing verified course variants. */
import {required,createExercise,variantsFor,objectiveMet} from './course.js';
import {applyMove,stateFromMoves,inverseSeq,description} from './cube-rules.js';
import {drillFor,errorGroup} from './error-catalog.js';
import {assessGoal,explainMove} from './coach.js';
export const WORKSHOP_PHASES=Object.freeze({
 check:'Verstehen',mini:'Anwenden',transfer:'Selbstständig lösen',review:'Wiederholen'
});
export const DEFAULT_CATEGORY='prediction';
const cache=new Map();
export function workshopTask(lesson,phase,variant,category=DEFAULT_CATEGORY){
 if(!required.some(l=>l.id===lesson)||!Object.hasOwn(WORKSHOP_PHASES,phase)||!variantsFor(lesson).includes(variant))return null;
 const id=[lesson,phase,variant,category].join(':');
 if(cache.has(id))return cache.get(id);
 let task;
 if(phase==='check'){
  const group=errorGroup(lesson+':'+category),q=group&&drillFor(group.id,variant);
  if(!q)return null;
  task={...q,lesson,phase,category,hint:group.hint,reference:q.moves};
 }else{
  const e=createExercise(lesson,variant),prefix=phase==='mini'?Math.max(0,e.moves.length-3):0;
  const initial=stateFromMoves([...e.startSeq,...e.moves.slice(0,prefix)]),reference=e.moves.slice(prefix),target=reference.reduce(applyMove,initial);
  const met=state=>phase==='mini'?state===target:objectiveMet(lesson,state);
  // A suffix ending in the goal is useful only if it is not already solved for this exercise.
  if(met(initial)||!met(target)||!reference.length)return null;
  task={lesson,phase,category,variant,initial,reference,target,met,
   prompt:phase==='mini'?'Erzeuge genau das Zielbild. Vom Startbild aus genügen bis zu drei Drehungen.':e.goal,
   hint:e.why,goal:e.goal};
 }
 cache.set(id,task);return task;
}
export function workshopVariants(lesson,phase,category){
 const seen=new Set();
 return variantsFor(lesson).filter(v=>{
  const t=workshopTask(lesson,phase,v,category);if(!t)return false;
  // No repeated initial cube states in the same kind of exercise, even in rotated suffixes.
  if(seen.has(t.initial))return false;
  seen.add(t.initial);return true;
 });
}
export function workshopRoute(task,history,state){
 if(!task||task.phase==='check')return null;
 if(task.met(state))return {moves:[],explanation:null};
 // Return to the exercise start if the player chose an alternative, then replay the verified recipe.
 const matches=history.every((m,i)=>m===task.reference[i]);
 const moves=matches?task.reference.slice(history.length):[...inverseSeq(history),...task.reference];
 const move=moves[0];if(!move||!task.met(moves.reduce(applyMove,state)))return null;
 const d=description(move),e=explainMove(state,moves,task.lesson);
 return {moves,d,explanation:e,returning:!matches&&history.length>0};
}
export function workshopGoalScore(task,state){return task&&task.phase!=='check'&&task.phase!=='mini'?assessGoal(state,task.lesson):null;}
