import {Cube} from './model.js';
let initialized=false;
self.onmessage=({data})=>{
 try{
  if(!initialized){Cube.initSolver();initialized=true;}
  const cube=Cube.fromString(data.state);
  const solution=cube.isSolved()?'':cube.solve();
  const check=Cube.fromString(data.state);
  if(solution)check.move(solution);
  if(!check.isSolved())throw new Error('Lösungsprüfung fehlgeschlagen');
  self.postMessage({id:data.id,solution});
 }catch(error){self.postMessage({id:data.id,error:String(error.message||error)});}
};
