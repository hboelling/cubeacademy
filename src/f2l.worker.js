import {analyzeF2L} from './f2l-engine.js';
self.onmessage=({data})=>{
 try{self.postMessage({id:data.id,result:analyzeF2L(data.state)});}
 catch{self.postMessage({id:data.id,error:'Für diesen Zustand konnte kein geprüfter Paarweg berechnet werden.'});}
};
