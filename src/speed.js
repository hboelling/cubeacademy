import {movesOf,inverseSeq,stateFromMoves,applyMove,validMove,validMoves,SOLVED,scramble} from './cube-rules.js';
import {goals} from './course.js';
export const phases=[
 {id:'cross',title:'Cross',name:'Weißes Kreuz',goal:'Vier weiße Kanten mit passenden Seitenfarben.',tip:'Plane das Kreuz, bevor du drehst. Weiß bleibt in der Academy oben.'},
 {id:'f2l',title:'F2L',name:'First Two Layers',goal:'Kante und Ecke als Paar einsetzen; die ersten zwei Ebenen vollständig lösen.',tip:'Suche zuerst die zusammengehörigen Farben. Verbinde die Steine und setze sie gemeinsam ein.'},
 {id:'oll',title:'OLL',name:'Orientation of the Last Layer',goal:'Gelbe Seite vollständig ausrichten, die ersten zwei Ebenen bleiben gelöst.',tip:'Erkenne das gelbe Muster. Die Position der Steine ist noch nicht entscheidend.'},
 {id:'pll',title:'PLL',name:'Permutation of the Last Layer',goal:'Alle sechs Seiten lösen, gelbe Steine richtig positionieren.',tip:'Gelb zeigt bereits nach unten. Achte auf die Farbmuster der Seiten.'}
];
const flip={U:'D',D:'U',R:'R',L:'L',F:'B',B:'F'};
const adapt=seq=>movesOf(seq).map(m=>flip[m[0]]+m.slice(1));
const specs=[
 ['cross','Einzelne Kante','R2','Eine halbe Seitendrehung stellt die Kante wieder her.'],
 ['cross','Zwei Kanten','R2 F2','Plane, welche Kanten sich gegenseitig beeinflussen.'],
 ['cross','Gegenüberliegende Kanten','L2 R2','Gegenüberliegende Ebenen lassen sich unabhängig voneinander bewegen.'],
 ['cross','Kreuz mit Vorbereitung','F2 U2 R2','Achte besonders auf die passende Seitenfarbe.'],
 ['f2l','Rechts einsetzen','R U R\'','Öffne den rechten Schlitz, bringe das Paar hinein und schließe ihn.'],
 ['f2l','Rechts vorbereiten','U R U\' R\'','Erst ausrichten, dann den rechten Schlitz öffnen und schließen.'],
 ['f2l','Hinten einsetzen',"F' U' F",'Spiegelbildliche Einsetzung am anderen Seitenpaar.'],
 ['f2l','Hinten vorbereiten',"U' F' U F",'Richte das Paar aus, bevor du den Schlitz öffnest.'],
 ['f2l','Paar um 180° ausrichten',"R U2 R'",'Eine halbe Drehung der Arbeitsebene bereitet die Einsetzung vor.'],
 ['f2l','Spiegelvariante',"F' U2 F",'Die halbe Drehung kann auch von der anderen Seite aus eingesetzt werden.'],
 ['f2l','Paar bilden und einsetzen',"U R U2 R' U R U' R'",'Teile die Folge in Vorbereitung und Einsetzen auf.'],
 ['f2l','Paar neu verbinden',"R U' R' U R U' R'",'Vorübergehend lösen sich Steine; am Ende muss das Paar richtig sitzen.'],
 ['oll','Sune',"R U R' U R U2 R'",'Orientiert die Ecken; ein gelbes Muster wird vollständig ausgerichtet.'],
 ['oll','Anti-Sune',"R U2 R' U' R U' R'",'Umgekehrte Sune-Variante. Beobachte die Ecken.'],
 ['oll','Kantenorientierung A',"F R U R' U' F'",'Der Rahmenzug und seine Rücknahme schützen die ersten beiden Ebenen am Ende.'],
 ['oll','Kantenorientierung B',"F U R U' R' F'",'Die Reihenfolge der inneren Drehungen verändert das erkannte Muster.'],
 ['oll','Ecken und Kanten A',"R U R' U' R' F R F'",'Vergleiche das gelbe Muster vor und nach der Folge.'],
 ['oll','Eckenorientierung B',"R2 D R' U2 R D' R' U2 R'",'Auch die gegenüberliegende Ebene wird hier kurz bewegt.'],
 ['oll','Kantenorientierung C',"F R U R' U' R U R' U' F'",'Zwei wiederkehrende Bewegungsblöcke richten weitere Kanten aus.'],
 ['pll','T-Perm',"R U R' U' R' F R2 U' R' U' R U R' F'",'Tauscht zwei Ecken und zwei Kanten bei erhaltener gelber Ausrichtung am Ende.'],
 ['pll','Ua-Perm',"R U' R U R U R U' R' U' R2",'Drei Kanten wechseln ihre Position; die Ecken enden richtig.'],
 ['pll','Ub-Perm',"R2 U R U R' U' R' U' R' U R'",'Gegenläufiger Kantentausch zur Ua-Variante.'],
 ['pll','Jb-Perm',"R U R' F' R U R' U' R' F R2 U' R'",'Achte auf benachbarte vertauschte Steine und deren Seitenfarben.'],
 ['pll','Y-Perm',"F R U' R' U' R U R' F' R U R' U' R' F R F'",'Die Folge tauscht Steine der letzten Ebene; am Ende stimmen alle Seiten.'],
 ['pll','Kantenpaar-Tausch',"R2 U2 R U2 R2 U2 R2 U2 R U2 R2",'Mehrere halbe Drehungen bringen die Kanten auf ihre Zielplätze.']
];
export const speedCases=specs.map(([phase,title,seq,tip],i)=>{
 // The application fixes white on U, yellow on D. Standard last-layer sequences
 // are transformed by a 180-degree x rotation, preserving clockwise convention.
 const moves=phase==='cross'?movesOf(seq):adapt(seq);
 return {id:'cf'+i,phase,title,tip,moves,base:inverseSeq(moves)};
});
export const speedCase=id=>speedCases.find(c=>c.id===id);
export const phaseGoal=(phase,state)=>phase==='cross'?goals.cross(state):phase==='f2l'?goals.middle(state):phase==='oll'?goals.middle(state)&&state.slice(27,36)==='D'.repeat(9):state===SOLVED;
export const speedStates=c=>{const out=[stateFromMoves(c.base)];for(const m of c.moves)out.push(applyMove(out.at(-1),m));return out;};
export const speedState=a=>stateFromMoves([...a.base,...a.history]);
const n=v=>Number.isSafeInteger(v)&&v>=0?Math.min(v,10000000):0;
const timestamp=v=>Number.isSafeInteger(v)&&v>=0&&v<8640000000000000?v:0;
const validId=s=>typeof s==='string'&&/^[a-f0-9-]{36}$/.test(s);
const blank=()=>({attempts:0,independent:0,guided:0,failed:0,abandoned:0,hints:0,deviations:0,bestMs:0,bestMoves:0,lastAt:0,lastMs:0,lastMoves:0});
export const emptySpeed=()=>({version:1,items:{},active:null});
const ids=[...speedCases.map(c=>c.id),'full'];
export function cleanSpeed(raw){
 const out=emptySpeed();if(raw?.version!==1)return out;
 for(const id of ids){const x=raw.items?.[id];if(!x||typeof x!=='object')continue;out.items[id]=Object.fromEntries(Object.keys(blank()).map(k=>[k,k==='lastAt'?timestamp(x[k]):n(x[k])]));}
 const a=raw.active,c=speedCase(a?.caseId),full=a?.caseId==='full';
 if((c||full)&&validId(a.runId)&&validMoves(a.history,300)&&validMoves(a.base,30)&&(!full?c.base.join(' ')===a.base.join(' '):a.base.length===20)&&['Aktiv','Bestanden','Nicht bestanden','Abgebrochen'].includes(a.state)){
  out.active={caseId:a.caseId,runId:a.runId,base:[...a.base],history:[...a.history],state:a.state,assisted:a.assisted===true,hints:n(a.hints),deviations:n(a.deviations),startedAt:timestamp(a.startedAt),finishedAt:timestamp(a.finishedAt),elapsedMs:n(a.elapsedMs),splits:Object.fromEntries(phases.filter(p=>Number.isSafeInteger(a.splits?.[p.id])&&a.splits[p.id]>=0).map(p=>[p.id,n(a.splits[p.id])]))};
 }
 return out;
}
export function speedStats(raw){
 const p=cleanSpeed(raw),items=Object.values(p.items),independent=speedCases.filter(c=>p.items[c.id]?.independent).length;
 return {total:speedCases.length,independent,xp:independent*20+(p.items.full?.independent?50:0),attempts:items.reduce((s,x)=>s+x.attempts,0),failed:items.reduce((s,x)=>s+x.failed,0),fullBest:p.items.full?.bestMs||0,fullMoves:p.items.full?.bestMoves||0,phases:phases.map(ph=>{const cases=speedCases.filter(c=>c.phase===ph.id),s=cases.map(c=>p.items[c.id]||blank());return {...ph,total:cases.length,mastered:s.filter(x=>x.independent).length,attempts:s.reduce((a,x)=>a+x.attempts,0),failed:s.reduce((a,x)=>a+x.failed,0),hints:s.reduce((a,x)=>a+x.hints,0),deviations:s.reduce((a,x)=>a+x.deviations,0)};})};
}
export function recommendSpeed(raw,phase=''){
 const p=cleanSpeed(raw),pool=speedCases.filter(c=>!phase||c.phase===phase);
 return [...pool].sort((a,b)=>{const x=p.items[a.id]||blank(),y=p.items[b.id]||blank();return Number(!!x.independent)-Number(!!y.independent)||y.failed-x.failed||y.hints-x.hints||x.lastAt-y.lastAt;})[0]||null;
}
export function referenceMove(a){
 const c=speedCase(a?.caseId);if(!c)return null;
 const states=speedStates(c),state=speedState(a),i=states.indexOf(state);
 if(i>=0)return i<c.moves.length?{move:c.moves[i],index:i,recovery:false}:null;
 // A reversible detour can be undone one turn at a time until the known path is reached.
 const visited=[stateFromMoves(a.base)],path=[];for(const m of a.history){const next=applyMove(visited.at(-1),m),j=visited.indexOf(next);if(j>=0){visited.splice(j+1);path.splice(j);}else{visited.push(next);path.push(m);}}
 return path.length?{move:inverseSeq(path.slice(-1))[0],index:-1,recovery:true}:null;
}
function finish(p,a,now,state){
 a.state=state;a.finishedAt=now;a.elapsedMs=a.startedAt?Math.min(10000000,Math.max(1,now-a.startedAt)):0;
 const x=p.items[a.caseId]??=blank();
 x.attempts=n(x.attempts+1);x.hints=n(x.hints+a.hints);x.deviations=n(x.deviations+a.deviations);x.lastAt=now;x.lastMs=a.elapsedMs;x.lastMoves=a.history.length;
 if(state==='Bestanden'){
  if(a.assisted)x.guided=n(x.guided+1);else{x.independent=n(x.independent+1);if(a.elapsedMs>0)x.bestMs=x.bestMs?Math.min(x.bestMs,a.elapsedMs):a.elapsedMs;x.bestMoves=x.bestMoves?Math.min(x.bestMoves,a.history.length):a.history.length;}
 }else if(state==='Nicht bestanden')x.failed=n(x.failed+1);else x.abandoned=n(x.abandoned+1);
}
export function speedAction(raw,input,now=Date.now(),makeId=()=>crypto.randomUUID(),makeScramble=()=>scramble(20)){
 const p=cleanSpeed(raw),a=p.active;
 if(input.kind==='start'){
  const c=speedCase(input.caseId),full=input.caseId==='full';
  if((!c&&!full)||typeof input.guided!=='boolean'||full&&input.guided)return null;
  let base=c?.base||makeScramble();
  if(!validMoves(base,30)||full&&(base.length!==20||stateFromMoves(base)===SOLVED))return null;
  if(a?.state==='Aktiv')finish(p,a,now,'Abgebrochen');
  p.active={caseId:input.caseId,runId:makeId(),base:[...base],history:[],state:'Aktiv',assisted:input.guided,hints:0,deviations:0,startedAt:full?0:now,finishedAt:0,elapsedMs:0,splits:{}};
  return p;
 }
 if(!a||a.runId!==input.runId||a.state!=='Aktiv')return null;
 const c=speedCase(a.caseId),full=a.caseId==='full';
 if(input.kind==='hint'){if(full||a.assisted)return null;a.assisted=true;a.hints=n(a.hints+1);return p;}
 if(input.kind==='stop'){if(!a.history.length)return null;finish(p,a,now,'Nicht bestanden');return p;}
 if(input.kind!=='turn'||!validMove(input.move)||a.history.length>=300)return null;
 const reference=referenceMove(a);
 if(c&&reference&&input.move!==reference.move)a.deviations=n(a.deviations+1);
 if(!a.startedAt)a.startedAt=now;
 a.history.push(input.move);
 const state=speedState(a);
 if(full){for(const ph of phases)if(a.splits[ph.id]===undefined&&phaseGoal(ph.id,state))a.splits[ph.id]=n(Math.max(0,now-a.startedAt));}
 if(phaseGoal(c?.phase||'full',state))finish(p,a,now,'Bestanden');
 else if(a.history.length===300)finish(p,a,now,'Nicht bestanden');
 return p;
}
export const speedBadges=[
 {id:'speedFirst',icon:'◷',title:'Erster CFOP-Test',desc:'Einen CFOP-Fall ohne Hilfe lösen.',earned:p=>speedStats(p.speed).independent>=1},
 {id:'speedF2L',icon:'◆',title:'Paar-Meister',desc:'Alle angebotenen F2L-Fälle ohne Hilfe lösen.',earned:p=>speedStats(p.speed).phases.find(x=>x.id==='f2l').mastered===speedStats(p.speed).phases.find(x=>x.id==='f2l').total},
 {id:'speedFull',icon:'★',title:'CFOP-Zeitlauf',desc:'Einen vollständigen Zeitlauf ohne Hilfen abschließen.',earned:p=>!!cleanSpeed(p.speed).items.full?.independent}
];
