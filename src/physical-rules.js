import {faces,grid,SOLVED,applyMove,validMoves} from './cube-rules.js';
// Ordered sticker coordinates (right-handed corner order, standard edge orientation).
export const corners=[[8,9,20],[6,18,38],[0,36,47],[2,45,11],[29,26,15],[27,44,24],[33,53,42],[35,17,51]];
export const edges=[[5,10],[7,19],[3,37],[1,46],[32,16],[28,25],[30,43],[34,52],[23,12],[21,41],[50,39],[48,14]];
const parity=a=>a.reduce((n,x,i)=>n+a.slice(i+1).filter(y=>y<x).length,0)%2;
const colorsOf=ix=>ix.map(i=>SOLVED[i]);
const parsePieces=(s,slots)=>{const canonical=slots.map(colorsOf),positions=[],orientations=[],permutation=[];for(let i=0;i<slots.length;i++){const actual=slots[i].map(j=>s[j]);let match=null;for(let p=0;p<slots.length;p++)for(let o=0;o<actual.length;o++)if(canonical[p].every((c,j)=>c===actual[(j+o)%actual.length]))match={p,o};if(!match||permutation.includes(match.p))return null;permutation.push(match.p);orientations.push(match.o);positions[match.p]=canonical[match.p].map((_,j)=>slots[i][(j+match.o)%actual.length]);}return {positions,orientations,permutation};};
export const errors={incomplete:'Alle 54 Felder müssen erfasst sein.',colors:'Jede Farbe muss genau neunmal vorkommen.',centers:'Die sechs Mittelfarben müssen eindeutig und richtig zugeordnet sein.',pieces:'Eine Kante oder Ecke kommt doppelt vor, fehlt oder hat eine unmögliche Farbkombination. Prüfe Farben und Ausrichtung der sechs Fotos.',flip:'Eine einzelne oder ungerade Anzahl Kanten ist verdreht. Prüfe die Eingabe; so ist der Würfel nicht durch normale Drehungen lösbar.',twist:'Die Eckausrichtungen sind unmöglich. Prüfe die Eingabe auf gedrehte Flächen oder eine verdrehte Ecke.',parity:'Die Steine haben eine unmögliche Vertauschung. Prüfe die Farben und Fotodrehung; ein normaler Würfelzug kann diesen Zustand nicht erzeugen.'};
export function inspectCube(s){
 if(typeof s!=='string'||s.length!==54||!/^[URFDLB]{54}$/.test(s))return {ok:false,code:'incomplete',message:errors.incomplete};
 if(faces.some((f,i)=>s[i*9+4]!==f))return {ok:false,code:'centers',message:errors.centers};
 if(faces.some(f=>[...s].filter(c=>c===f).length!==9))return {ok:false,code:'colors',message:errors.colors};
 const c=parsePieces(s,corners),e=parsePieces(s,edges);let code;
 if(!c||!e)code='pieces';else if(e.orientations.reduce((a,b)=>a+b,0)%2)code='flip';else if(c.orientations.reduce((a,b)=>a+b,0)%3)code='twist';else if(parity(c.permutation)!==parity(e.permutation))code='parity';
 return code?{ok:false,code,message:errors[code]}:{ok:true,corners:c,edges:e};
}
export function rotateFace(cells){return [6,3,0,7,4,1,8,5,2].map(i=>cells[i]);}
export const captureOrder=['F','R','B','L','U','D'];
export const captureHints={F:'Grüne Mitte direkt vor die Kamera, weiße Mitte nach oben.',R:'Drehe den gesamten Würfel so, dass die rote Mitte vorne ist. Weiß bleibt oben.',B:'Blaue Mitte nach vorne, Weiß nach oben.',L:'Orange Mitte nach vorne, Weiß nach oben.',U:'Weiße Mitte nach vorne. Halte die blaue Mitte am oberen Rand, die grüne am unteren Rand.',D:'Gelbe Mitte nach vorne. Halte die grüne Mitte am oberen Rand, die blaue am unteren Rand.'};
export const blankFaces=()=>Object.fromEntries(faces.map(f=>[f,Array.from({length:9},(_,i)=>i===4?f:'?')]));
export const splitFaces=s=>Object.fromEntries(faces.map((f,i)=>[f,[...s.slice(i*9,i*9+9)]]));
export const joinFaces=d=>faces.map(f=>(d[f]||[]).join('')).join('');
// Persist only the validated initial state, legal turns and phase end indices, not images.
export function validatePlan(initial,phases,goals){
 if(!inspectCube(initial).ok||!Array.isArray(phases)||phases.length!==goals.length)return false;
 let state=initial,total=0;
 for(let i=0;i<phases.length;i++){const p=phases[i];if(p.id!==goals[i][0]||!validMoves(p.moves,500))return false;total+=p.moves.length;if(total>1000)return false;state=p.moves.reduce(applyMove,state);if(!goals[i][1](state))return false;}
 return state===SOLVED;
}
