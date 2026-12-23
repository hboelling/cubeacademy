import {analyzePLL} from './pll-engine.js';
self.onmessage=({data})=>{
 try{self.postMessage({id:data.id,result:analyzePLL(data.state)});}
 catch{self.postMessage({id:data.id,error:'Für diesen Zustand konnte kein geprüfter PLL-Weg berechnet werden.'});}
};
