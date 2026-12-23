import {solveBeginner} from './beginner-solver.js';
self.onmessage=({data})=>{try{const phases=solveBeginner(data.state,stage=>self.postMessage({id:data.id,stage}));self.postMessage({id:data.id,phases});}catch(e){self.postMessage({id:data.id,error:String(e.message||e)});}};
