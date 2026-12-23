import {analyzeOLL} from './oll-engine.js';
self.onmessage=({data})=>{
 try{self.postMessage({id:data.id,result:analyzeOLL(data.state)});}
 catch{self.postMessage({id:data.id,error:'Für diesen Zustand konnte kein geprüfter OLL-Weg berechnet werden.'});}
};
