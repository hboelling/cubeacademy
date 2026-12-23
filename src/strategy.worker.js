import {solveBeginner} from './beginner-solver.js';
import {Cube} from './model.js';
import {goalPrefix,strategyGoal} from './strategy.js';
import {inspectCube} from './physical-rules.js';
import {movesOf} from './cube-rules.js';
let initialized=false;
self.onmessage=({data})=>{
 const {id,state,goal,compare}=data;
 try{
  if(!inspectCube(state).ok||!strategyGoal(goal))throw Error('Ungültiger Würfel oder Teilziel');
  const phases=solveBeginner(state,i=>self.postMessage({id,stage:i})),layer=goalPrefix(state,phases.flatMap(p=>p.moves),goal);
  if(!layer)throw Error('Teilziel nicht erreicht');
  self.postMessage({id,layer,partial:!!compare});
  if(compare){
   if(!initialized){Cube.initSolver();initialized=true;}
   const cube=Cube.fromString(state),solution=cube.isSolved()?[]:movesOf(cube.solve()),fast=goalPrefix(state,solution,goal);
   if(!fast)throw Error('Two-Phase-Weg erreicht das Teilziel nicht');
   self.postMessage({id,layer,fast});
  }
 }catch(e){self.postMessage({id,error:String(e.message||e)});}
};
