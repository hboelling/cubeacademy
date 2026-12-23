import {applyMove,grid,names,colorNames,normal} from './cube-rules.js';
const layer={U:'weiße',R:'rote',F:'grüne',D:'gelbe',L:'orange',B:'blaue'},opposite={U:'D',D:'U',R:'L',L:'R',F:'B',B:'F'};
const quarter=m=>m.endsWith('2')?2:m.endsWith("'")?3:1;
// A turn is "borrowed" when the next turn of the same layer cancels it and something else happened in between.
export function borrowedUntil(plan){
 const j=plan.findIndex((m,i)=>i>0&&m[0]===plan[0][0]);
 if(j<2||(quarter(plan[0])+quarter(plan[j]))%4)return 0;
 return plan.slice(1,j).some(m=>m[0]!==opposite[plan[0][0]])?j:0;
}
const soon=n=>n===1?'Mit dem nächsten Zug':n===2?'Im übernächsten Zug':'In '+n+' Zügen';
const groups=[...new Set(grid.map(g=>g.pos.join()))].map(key=>{
 const indices=grid.flatMap((g,i)=>g.pos.join()===key?[i]:[]);
 return {position:grid[indices[0]].pos,indices,faces:indices.map(i=>grid[i].face)};
}).filter(g=>g.indices.length>1);
const keyOf=colors=>[...colors].sort().join('');
const same=(a,b)=>a.join()===b.join();
function pieces(state){return groups.map(g=>{
 const colors=g.indices.map(i=>state[i]);
 return {...g,colors,key:keyOf(colors),type:colors.length===2?'Kante':'Ecke'};
});}
const targetPosition=p=>keyOf(p.faces)===p.key;
const oriented=p=>p.colors.every((c,i)=>c===p.faces[i]);
function criterion(p,mode){
 const white=p.colors.includes('U'),yellow=p.colors.includes('D'),edge=p.colors.length===2;
 if(mode==='cross')return white&&edge?'exact':null;
 if(mode==='first')return white?'exact':null;
 if(mode==='middle')return white||edge&&!yellow?'exact':null;
 if(mode==='yellowCross')return white||edge&&!yellow?'exact':edge&&yellow?'yellow':null;
 if(mode==='yellowEdges')return white||edge?'exact':null;
 if(mode==='yellowCorners')return white||edge?'exact':'position';
 return 'exact';
}
function correct(p,mode){switch(criterion(p,mode)){
 case 'exact':return oriented(p);
 case 'yellow':return p.faces[p.colors.indexOf('D')]==='D';
 case 'position':return targetPosition(p);
 default:return null;
}}
const pieceName=p=>p.key.split('').map(c=>colorNames[c]).join('–')+'-'+p.type;
const positionText=p=>p.faces.map(f=>names[f].toLowerCase()).join(' / ');
const stickerDetail=p=>p.faces.map((f,i)=>colorNames[p.colors[i]]+' zeigt nach '+names[f].toLowerCase()).join(', ');
function resultText(p,mode){
 const type=criterion(p,mode);
 if(type==='yellow')return 'ihre gelbe Fläche zeigt jetzt nach unten – für das gelbe Kreuz';
 if(type==='position')return 'sie sitzt jetzt zwischen ihren drei passenden Mittelfarben; ihre Ausrichtung ist noch nicht wichtig';
 return 'sie sitzt jetzt richtig und alle ihre Farben passen zu den Mittelfarben';
}
function focusPiece(p,mode){
 const white=p.colors.includes('U'),yellow=p.colors.includes('D'),edge=p.colors.length===2;
 return mode==='first'?white&&!edge:mode==='middle'?edge&&!white&&!yellow:['yellowCross','yellowEdges'].includes(mode)?edge&&yellow:['yellowCorners','solved'].includes(mode)?!edge&&yellow:true;
}
const changes=(a,b,mode)=>a.filter(p=>correct(p,mode)===false&&correct(b.find(q=>q.key===p.key),mode)===true).map(p=>p.key);
// Derived entirely from the displayed facelets, actual legal turn, and remaining plan.
// Never claims a temporary movement improves the lesson if its predicate has not improved.
export function explainMove(state,plan,mode='free'){
 if(!plan?.length)return null;
 const afterState=applyMove(state,plan[0]),before=pieces(state),after=pieces(afterState),lookup=new Map(after.map(p=>[p.key,p]));
 const moved=before.filter(p=>{const q=lookup.get(p.key);return !same(p.position,q.position)||!same(p.colors,q.colors);});
 const gained=changes(before,after,mode);
 const lost=changes(after,before,mode);
 const relevant=moved.filter(p=>correct(p,mode)!==null).sort((a,b)=>Number(focusPiece(b,mode))-Number(focusPiece(a,mode)));
 let selected=relevant.find(p=>focusPiece(p,mode)&&gained.includes(p.key)),kind='direct',later=0;
 if(!selected&&!relevant.some(p=>focusPiece(p,mode)&&correct(lookup.get(p.key),mode)===false))selected=relevant.find(p=>gained.includes(p.key));
 if(!selected){
  // Track a stone actually moved now, until the route first reaches its lesson criterion.
  let pending=relevant.filter(p=>correct(lookup.get(p.key),mode)===false);if(pending.some(p=>focusPiece(p,mode)))pending=pending.filter(p=>focusPiece(p,mode));
  // Prefer the stone this sequence is really about over one that was already right and merely travels along.
  for(const pool of [pending.filter(p=>correct(p,mode)===false),pending]){
   let s=afterState;
   for(let i=1;pool.length&&i<plan.length&&i<=80&&!selected;i++){
    s=applyMove(s,plan[i]);const future=pieces(s);
    const p=pool.find(p=>correct(future.find(q=>q.key===p.key),mode)===true);
    if(p){selected=p;later=i;kind='setup';}
   }
  }
 }
 if(!selected&&gained.length){selected=relevant.find(p=>gained.includes(p.key));kind='direct';}
 if(!selected){selected=relevant.find(p=>correct(p,mode)===false)||relevant[0]||moved[0];kind='route';}
 if(!selected)return null;
 const dest=lookup.get(selected.key),name=pieceName(selected);
 // The earliest later move affecting the same physical stone is determined by geometry.
 const nextTouch=plan.slice(1).findIndex(m=>dest.position.reduce((sum,v,i)=>sum+v*normal[m[0]][i],0)===1);
 const nextTouchText=nextTouch===0?' Sie liegt jetzt in der Ebene, die du als Nächstes drehst ('+colorNames[plan[1][0]]+').':'';

 const beforeCount=before.filter(p=>correct(p,mode)===true).length,afterCount=after.filter(p=>correct(p,mode)===true).length,max=before.filter(p=>correct(p,mode)!==null).length;
 const back=borrowedUntil(plan);
 // The open stone this whole sequence is about, even if the current turn does not touch it.
 const ending=pieces(plan.slice(1).reduce(applyMove,afterState));
 const aim=before.find(p=>focusPiece(p,mode)&&correct(p,mode)===false&&correct(ending.find(q=>q.key===p.key),mode)===true);
 let reason;
 if(kind==='direct')reason='Mit diesem Zug bringst du die '+name+' an ihr Teilziel: '+resultText(dest,mode)+'.'+(gained.length>1?' Gleichzeitig '+(gained.length===2?'erreicht ein weiterer Stein sein':'erreichen '+(gained.length-1)+' weitere Steine ihr')+' Teilziel.':'');
 else if(kind==='setup')reason=(correct(selected,mode)?'Die '+name+' saß schon richtig und wird nur kurz mitgenommen.'+(back?'':' '+soon(later)+' ist sie zurück.')+(aim?' Eigentlich geht es um die '+pieceName(aim)+'.':''):'Diese Drehung bereitet die '+name+' vor.'+nextTouchText+' '+soon(later)+' erreicht sie ihr Teilziel.');
 else reason=beforeCount===max&&afterCount===max?'Dein Teilziel stimmt schon. Dieser Zug führt die Folge nur noch vollständig zu Ende.':'Die '+name+' wechselt ihren Platz. Für sich allein löst dieser Zug noch keinen Zielstein.'+(mode==='free'?' Der Solver sucht einen kurzen Weg und löst nicht Ebene für Ebene. Deshalb ist der Sinn oft erst einige Züge später zu sehen.':' Er gehört zu einer Folge, die erst als Ganzes wirkt.');
 if(back)reason+=' '+soon(back)+' drehst du die '+layer[plan[0][0]]+' Ebene wieder zurück. Sie macht nur kurz Platz, damit '+(back===2?'der Zug dazwischen andere Steine erreicht.':'die Züge dazwischen andere Steine erreichen.');
 else if(plan[0][0]==='D'&&!lost.length&&beforeCount&&afterCount<max&&['cross','first','middle'].includes(mode))reason+=' Die gelbe Ebene ist dein Arbeitsbereich: Kein bereits richtiger Zielstein verrutscht dabei.';
 const finalPieces=lost.length?pieces(plan.slice(1).reduce(applyMove,afterState)):[];
 const restores=lost.every(k=>correct(finalPieces.find(q=>q.key===k),mode)===true);
 const caution=lost.length?'Dabei '+(lost.length===1?'verlässt ein bereits richtiger Zielstein vorübergehend sein Teilziel':'verlassen '+lost.length+' bereits richtige Zielsteine vorübergehend ihre Teilziele')+'. '+(restores?(lost.length===1?'Am Ende dieser Zugfolge ist er wieder richtig.':'Am Ende dieser Zugfolge sind sie wieder richtig.'):(lost.length===1?'Behalte ihn bei den nächsten Zügen im Blick.':'Behalte diese Steine bei den nächsten Zügen im Blick.')):null;
 return {kind,reason,caution,name,from:positionText(selected),to:positionText(dest),fromIndices:selected.indices,toIndices:dest.indices,position:selected.position,toPosition:dest.position,beforeState:state,afterState,stickerDetail:stickerDetail(dest),beforeCount,afterCount,max,gained:gained.length,lost:lost.length,later,pieceKey:selected.key};
}

// Physical target criteria, not sticker-count heuristics. Intermediate losses are not automatically errors.
export function assessGoal(state,mode){
 const relevant=pieces(state).filter(p=>criterion(p,mode)!==null);
 const pending=relevant.filter(p=>!correct(p,mode)).sort((a,b)=>Number(focusPiece(b,mode))-Number(focusPiece(a,mode)));
 return {correct:relevant.length-pending.length,total:relevant.length,pending:pending.map(p=>({key:p.key,name:pieceName(p),position:p.position,indices:p.indices,where:positionText(p),target:criterion(p,mode)==='yellow'?'Gelb nach unten (Kantenplatz noch frei)':p.key.split('').map(c=>names[c].toLowerCase()).join(' / '),reason:criterion(p,mode)==='yellow'?'Gelb muss nach unten zeigen.':criterion(p,mode)==='position'?'Die drei Farben müssen zu den Mittelfarben am Zielplatz passen.':targetPosition(p)?'Der Zielplatz stimmt, aber die Ausrichtung noch nicht.':'Dieser Stein sitzt noch nicht zwischen seinen passenden Mittelfarben.'}))};
}
export function diagnoseTurn(before,after,mode){
 const a=assessGoal(before,mode),b=assessGoal(after,mode),old=new Set(a.pending.map(p=>p.key)),now=new Set(b.pending.map(p=>p.key));
 const gained=a.pending.filter(p=>!now.has(p.key)),lost=b.pending.filter(p=>!old.has(p.key));
 return {before:a.correct,after:b.correct,total:b.total,gained,lost};
}
