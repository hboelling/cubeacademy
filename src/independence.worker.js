import {guideFor} from './independence-guide.js';
self.onmessage=({data})=>{try{self.postMessage({id:data.id,result:guideFor(data.state)});}catch{self.postMessage({id:data.id,error:'Kein sicherer Weg für diesen Zwischenzustand verfügbar.'});}};
