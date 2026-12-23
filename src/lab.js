import {faces,grid,colorNames,names,applyMove,stateFromMoves,inverseSeq,validMoves,validMove,SOLVED} from './cube-rules.js';
import {compactSequence} from './intuition.js';
export const LAB_LIMIT=48;
const key=p=>p.join(',');
const groups=[...new Set(grid.map(g=>key(g.pos)))].map(k=>{
 const indices=grid.flatMap((g,i)=>key(g.pos)===k?[i]:[]);
 return {id:k,indices,pos:grid[indices[0]].pos,label:indices.map(i=>names[grid[i].face]).join(' / '),kind:indices.length===2?'Kante':'Ecke',piece:indices.map(i=>SOLVED[i]).sort().join('')};
}).filter(g=>g.indices.length>1);
const home=new Map(groups.map(g=>[g.piece,g]));
export const pieceName=id=>[...id].map(x=>colorNames[x]).join('–');
export const parseSequence=text=>{
 if(typeof text!=='string'||text.length>300)return null;
 const seq=text.trim().replaceAll('’',"'").split(/\s+/).filter(Boolean);
 return validMoves(seq,LAB_LIMIT)?seq:null;
};
export function buildAlgorithm(type,a,b){
 if(!validMoves(a,LAB_LIMIT)||!validMoves(b,LAB_LIMIT)||!a.length||!b.length)return null;
 const blocks=type==='commutator'?[a,b,inverseSeq(a),inverseSeq(b)]:type==='conjugate'?[a,b,inverseSeq(a)]:null;
 if(!blocks)return null;
 const seq=blocks.flat();return validMoves(seq,LAB_LIMIT)?{seq,blocks}:null;
}
export function analyzeState(state){
 const pieces=groups.map(g=>{
  const id=g.indices.map(i=>state[i]).sort().join(''),original=home.get(id);
  const moved=original.id!==g.id,twisted=!moved&&g.indices.some(i=>state[i]!==SOLVED[i]);
  return {id,kind:g.kind,from:original.label,to:g.label,fromId:original.id,toId:g.id,moved,twisted,changed:moved||twisted,indices:g.indices,orientation:g.indices.map(i=>colorNames[state[i]]+' → '+names[grid[i].face]).join(', ')};
 });
 const changed=pieces.filter(p=>p.changed),cycles=[],seen=new Set(),mapping=new Map(pieces.map(p=>[p.fromId,p.toId]));
 for(const p of pieces){if(seen.has(p.fromId))continue;let x=p.fromId;const cycle=[];while(!seen.has(x)){seen.add(x);cycle.push(groups.find(g=>g.id===x).piece);x=mapping.get(x);}if(cycle.length>1)cycles.push(cycle);}
 return {pieces,changed,edges:changed.filter(p=>p.kind==='Kante').length,corners:changed.filter(p=>p.kind==='Ecke').length,unchanged:20-changed.length,moved:changed.filter(p=>p.moved).length,twisted:changed.filter(p=>p.twisted).length,cycles,indices:changed.flatMap(p=>p.indices),stickerChanges:[...state].flatMap((c,i)=>c!==SOLVED[i]?[i]:[])};
}
export function analyzeAlgorithm(seq){
 if(!validMoves(seq,LAB_LIMIT))return null;
 const states=[SOLVED],touched=new Set();
 for(const move of seq){const next=applyMove(states.at(-1),move);states.push(next);for(const p of analyzeState(next).changed)touched.add(p.id);}
 const final=analyzeState(states.at(-1)),remaining=new Set(final.changed.map(p=>p.id));
 return {...final,states,state:states.at(-1),htm:seq.length,qtm:seq.reduce((n,m)=>n+(m.endsWith('2')?2:1),0),compact:compactSequence(seq),temporary:[...touched].filter(p=>!remaining.has(p)),identity:states.at(-1)===SOLVED};
}
export const compareAlgorithms=(a,b)=>{const x=analyzeAlgorithm(a),y=analyzeAlgorithm(b);return x&&y?{equivalent:x.state===y.state,htmDelta:y.htm-x.htm,qtmDelta:y.qtm-x.qtm,a:x,b:y}:null;};
const make=(id,type,title,a,b,tip)=>{const A=parseSequence(a),B=parseSequence(b),built=buildAlgorithm(type,A,B);return {id,type,title,A,B,...built,tip};};
export const labExamples=[
 make('e0','commutator','Rechts und oben','R','U','A und B überlappen sich. Die Rücknahmen heben nicht alle Veränderungen auf, weil die Reihenfolge zählt.'),
 make('e1','commutator','Unabhängige Ebenen','R','L','Die gegenüberliegenden Ebenen beeinflussen einander nicht. Deshalb heben sich beide Drehungen vollständig auf.'),
 make('e2','commutator','Einsetzen und zurückholen',"R U R'",'D','Die drei Züge von A verändern den Wirkungsbereich. Beobachte, welche Steine am Ende zurückkehren.'),
 make('e3','conjugate','Wirkung verlagern','R','U','A bringt Steine vorübergehend in den Wirkungsbereich von B; danach nimmt A⁻¹ die Vorbereitung zurück.'),
 make('e4','conjugate','Halbdrehung verlagern','F2','U2','Die Wirkung von B wird auf andere Positionen verlagert; ihre Zugreihenfolge bleibt erhalten.'),
 make('e5','commutator','Zwei Blöcke','R U',"F R'",'Vergleiche die Zwischenzustände und den Endzustand. Rücknahmen passieren in umgekehrter Zugreihenfolge.')
];
const pred=(e,i)=>{const f=analyzeAlgorithm(e.seq),answer=String(i%3===0?f.changed.length:i%3===1?f.edges:f.corners),metric=i%3===0?'Steine insgesamt':i%3===1?'Kanten':'Ecken',max=i%3===0?20:i%3===1?12:8;
 const options=[...new Set([Number(answer),0,Math.min(max,Number(answer)+2),Math.max(0,Number(answer)-2),max])].slice(0,4).sort((a,b)=>a-b).map(String);
 return {id:'p'+i,kind:'predict',title:e.title,seq:e.seq,question:'Wie viele '+metric+' sind am Ende aus ihrer gelösten Position oder Ausrichtung verändert?',answer,options,tip:e.tip};};
export const labTasks=[...labExamples.map(pred),...labExamples.map((e,i)=>({id:'b'+i,kind:'build',title:e.title,seq:e.seq,limit:Math.min(LAB_LIMIT,e.seq.length+4),question:i===1?'Erzeuge die Identität mit vier Zügen: zwei verschiedene Ebenen A und B, dann die jeweiligen Gegenzüge A⁻¹ und B⁻¹.':'Erzeuge exakt das angezeigte Zielmuster aus dem gelösten Würfel.',tip:e.tip,target:stateFromMoves(e.seq)}))];
export const labTask=id=>labTasks.find(t=>t.id===id);
export const evaluateLab=(t,input)=>{
 if(t.kind==='predict')return t.options.includes(input.choice)?{correct:input.choice===t.answer,choice:input.choice}:null;
 if(!validMoves(input.sequence,t.limit)||!input.sequence.length)return null;
 const q=input.sequence,shape=t.id!=='b1'||(q.length===4&&q[0][0]!==q[1][0]&&inverseSeq(q.slice(0,1))[0]===q[2]&&inverseSeq(q.slice(1,2))[0]===q[3]);
 return {correct:shape&&stateFromMoves(q)===t.target,sequence:[...q]};
};
const n=v=>Number.isSafeInteger(v)&&v>=0?Math.min(v,1000000):0;
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<8640000000000000?v:0;
const idOk=s=>typeof s==='string'&&/^[a-f0-9-]{36}$/.test(s);
const nameOk=s=>typeof s==='string'&&s.trim().length>0&&s.trim().length<=60;
export const emptyLab=()=>({version:1,items:{},active:null,library:[]});
export function cleanLab(raw){
 const p=emptyLab();if(raw?.version!==1)return p;
 for(const t of labTasks){const x=raw.items?.[t.id];if(x&&typeof x==='object')p.items[t.id]={attempts:n(x.attempts),correct:n(x.correct),wrong:n(x.wrong),lastAt:time(x.lastAt)};}
 const a=raw.active,t=labTask(a?.taskId);
 if(t&&idOk(a.runId)){p.active={taskId:t.id,runId:a.runId};const result=evaluateLab(t,a);if(result)Object.assign(p.active,result);}
 if(Array.isArray(raw.library)){const seen=new Set();for(const x of raw.library.slice(0,24)){if(idOk(x?.id)&&!seen.has(x.id)&&nameOk(x.name)&&validMoves(x.sequence,LAB_LIMIT)&&x.sequence.length){seen.add(x.id);p.library.push({id:x.id,name:x.name.trim(),sequence:[...x.sequence],createdAt:time(x.createdAt)});}}}
 return p;
}
export function labStats(raw){const p=cleanLab(raw),items=Object.values(p.items),mastered=labTasks.filter(t=>p.items[t.id]?.correct);return {total:labTasks.length,mastered:mastered.length,predictions:mastered.filter(t=>t.kind==='predict').length,builds:mastered.filter(t=>t.kind==='build').length,attempts:items.reduce((s,x)=>s+x.attempts,0),wrong:items.reduce((s,x)=>s+x.wrong,0),saved:p.library.length,xp:mastered.reduce((s,t)=>s+(t.kind==='predict'?10:20),0)};}
export function recommendLab(raw,kind){const p=cleanLab(raw);return labTasks.filter(t=>!kind||t.kind===kind).sort((a,b)=>Number(!!p.items[a.id]?.correct)-Number(!!p.items[b.id]?.correct)||(p.items[b.id]?.wrong||0)-(p.items[a.id]?.wrong||0)||(p.items[a.id]?.lastAt||0)-(p.items[b.id]?.lastAt||0))[0];}
export function labAction(raw,input,now=Date.now(),makeId=()=>crypto.randomUUID()){
 const p=cleanLab(raw);
 if(input.kind==='save'){if(p.library.length>=24||!nameOk(input.name)||!validMoves(input.sequence,LAB_LIMIT)||!input.sequence.length)return null;p.library.push({id:makeId(),name:input.name.trim(),sequence:[...input.sequence],createdAt:now});return p;}
 if(input.kind==='delete'){const i=p.library.findIndex(x=>x.id===input.id);if(i<0)return null;p.library.splice(i,1);return p;}
 if(input.kind==='start'){const t=labTask(input.taskId);if(!t)return null;p.active={taskId:t.id,runId:makeId()};return p;}
 const a=p.active,t=labTask(a?.taskId);
 if(input.kind!=='submit'||!t||input.runId!==a.runId||a.correct!==undefined)return null;
 const result=evaluateLab(t,input);if(!result)return null;
 Object.assign(a,result);const x=p.items[t.id]??={attempts:0,correct:0,wrong:0,lastAt:0};x.attempts=n(x.attempts+1);x[result.correct?'correct':'wrong']=n(x[result.correct?'correct':'wrong']+1);x.lastAt=now;return p;
}
export const labBadges=[
 {id:'labPredict',icon:'◇',title:'Muster-Entdecker',desc:'Drei Algorithmuswirkungen richtig vorhersagen.',earned:p=>labStats(p.lab).predictions>=3},
 {id:'labBuild',icon:'◆',title:'Algorithmus-Architekt',desc:'Drei unterschiedliche Zielzustände selbst erzeugen.',earned:p=>labStats(p.lab).builds>=3},
 {id:'labMaster',icon:'★',title:'Labor-Meister',desc:'Alle zwölf Laboraufgaben erfolgreich abschließen.',earned:p=>labStats(p.lab).mastered===labTasks.length}
];
