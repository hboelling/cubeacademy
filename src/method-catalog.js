import {SOLVED,applyMove,inverseSeq,movesOf,stateFromMoves} from './cube-rules.js';
import {createExercise,goals,rotateMove} from './course.js';
import {locatePiece,positionLabel} from './intuition.js';

export const methodStages=[
 {id:'beginner',title:'Layer by Layer',short:'Anfängermethode',text:'Erst das weiße Kreuz, dann Ecken und mittlere Kanten einzeln einsetzen.'},
 {id:'f2l',title:'F2L',short:'First Two Layers',text:'Verbinde Ecke und Kante zu einem Paar und setze beide in ihren gemeinsamen Schlitz.'},
 {id:'oll',title:'OLL',short:'Orientation of the Last Layer',text:'Richte alle gelben Sticker zur gelben Mitte aus. Die seitlichen Farben dürfen noch vertauscht sein.'},
 {id:'pll',title:'PLL',short:'Permutation of the Last Layer',text:'Verschiebe die orientierten Steine an ihre richtigen Plätze, ohne ihre Orientierung zu verlieren.'}
];
export const yellowOriented=state=>goals.middle(state)&&state.slice(27,36)==='D'.repeat(9);
const definitions=[
 {id:'cross',stage:'beginner',title:'Weißes Kreuz',course:'cross',goal:'cross',why:'Die zweite Farbe jeder weißen Kante bestimmt ihren Platz. Erst wenn die vier Seitenfarben passen, ist das Kreuz korrekt.'},
 {id:'corners',stage:'beginner',title:'Ecke einzeln einsetzen',course:'first',goal:'first',why:'Positioniere eine weiße Ecke zwischen ihren drei Mittelfarben. Stelle das Kreuz am Ende der Folge wieder her.'},
 {id:'edges',stage:'beginner',title:'Mittlere Kante einsetzen',course:'middle',goal:'middle',why:'Die mittlere Kante hat weder Weiß noch Gelb. Die erste Ebene bleibt am Ende der Zugfolge erhalten.'},
 {id:'pairAligned',stage:'f2l',title:'Ein angeordnetes Paar einsetzen',goal:'middle',pair:['FLU','FL'],sequence:"F' D F",
  beginner:["D L D L'","L D' L' D' F' D F"],
  why:'Ecke und Kante liegen benachbart in der Arbeitsebene. Die kurze Folge bewegt beide in denselben freien Schlitz. Vergleiche mit dem separaten Einsetzen.'},
 {id:'pairSeparated',stage:'f2l',title:'Getrennte Steine zusammenführen',goal:'middle',pair:['BRU','BR'],sequence:"R D2 R' D' B' D B",
  beginner:["R D' R'","R D' R' D' B' D B"],
  why:'Ecke und Kante liegen an unterschiedlichen Arbeitsplätzen. Die erste Teilfolge richtet sie für die gemeinsame Einsetzung aus, danach verschließt die zweite den Schlitz.'},
 {id:'pairCornerHome',stage:'f2l',title:'Ecke sitzt, Kante fehlt',goal:'middle',pair:['BRU','BR'],sequence:"R D R' D' B' D' B",
  beginner:["","R D' R' D' B' D B"],
  why:'Eine schon eingesetzte Ecke darf kurz aus ihrem Platz weichen. Beobachte, wie die Kante und Ecke nach der vollständigen Folge gemeinsam korrekt sitzen.'},
 {id:'ollEdges',stage:'oll',title:'Gelbes Kreuz orientieren',goal:'yellowCross',sequence:"B R D R' D' B'",
  why:'Richte zuerst die gelben Kanten aus. Die ersten beiden Ebenen müssen am Ende unverändert gelöst bleiben.'},
 {id:'ollCorners',stage:'oll',title:'Gelbe Ecken orientieren (Sune)',goal:'oll',sequence:"R D R' D R D2 R'",
  why:'Das gelbe Kreuz ist schon orientiert. Die Folge richtet in diesem Beispiel die übrigen gelben Sticker aus, unabhängig davon, ob die Seitenfarben schon passen.'},
 {id:'pllEdges',stage:'pll',title:'Gelbe Kanten umplatzieren (U-Perm)',goal:'solved',sequence:"R D' R D R D R D' R' D' R2",
  why:'Alle gelben Sticker zeigen bereits zur gelben Mitte. Drei Kanten werden zyklisch verschoben; die Ecken und die Orientierung bleiben korrekt.'},
 {id:'pllSwap',stage:'pll',title:'Ecken und Kanten tauschen (T-Perm)',goal:'solved',sequence:"R D R' D' R' B R2 D' R' D' R D R' B'",
  why:'Zwei Ecken und zwei Kanten tauschen ihre Plätze. Die gelbe Fläche bleibt nach der gesamten Folge orientiert.'}
];
export const methodLessons=Object.freeze(definitions.map(({sequence,beginner,course,pair,...item})=>Object.freeze(item)));
export const methodLesson=id=>methodLessons.find(item=>item.id===id);
export const methodGoalText={cross:'Das weiße Kreuz und alle vier Seitenfarben stimmen.',first:'Die weiße Ebene und ihre vier Seitenreihen stimmen.',middle:'Die ersten beiden Ebenen sind vollständig gelöst.',yellowCross:'Das gelbe Kreuz ist orientiert; die ersten zwei Ebenen bleiben gelöst.',oll:'Alle gelben Sticker sind orientiert; die ersten zwei Ebenen sind gelöst.',solved:'Alle sechs Seiten sind vollständig gelöst.'};
export const METHOD_VARIANTS=4;
const rotate=(moves,v)=>moves.map(move=>rotateMove(move,v));
const rotateKey=(key,v)=>[...key].map(face=>rotateMove(face,v)).sort().join('');
export const methodGoal=(lesson,state)=>{
 const item=methodLesson(lesson);return !!item&&(item.goal==='oll'?yellowOriented(state):goals[item.goal](state));
};
export function methodCase(id,variant=0){
 const d=definitions.find(item=>item.id===id);
 if(!d||!Number.isInteger(variant)||variant<0||variant>=METHOD_VARIANTS)return null;
 const course=d.course?createExercise(d.course,variant):null;
 const reference=course?course.moves:rotate(movesOf(d.sequence),variant);
 const initial=course?stateFromMoves(course.startSeq):stateFromMoves(inverseSeq(reference));
 const beginner=d.beginner?.map((part,i)=>({name:i===0?'Weiße Ecke einsetzen':'Mittlere Kante einsetzen',moves:rotate(movesOf(part),variant)}))||null;
 return {id,variant,initial,reference,beginner,pair:d.pair?.map(key=>rotateKey(key,variant))||[],focus:course?.focus||reference[0][0]};
}
export function methodFrames(example,moves){
 return moves.reduce((states,move)=>[...states,applyMove(states.at(-1),move)],[example.initial]);
}
export function methodComparison(example){
 if(!example?.beginner)return null;
 const separate=example.beginner.flatMap(p=>p.moves),combined=example.reference;
 const a=methodFrames(example,separate).at(-1),b=methodFrames(example,combined).at(-1);
 return {separate,combined,separateCount:separate.length,combinedCount:combined.length,saved:separate.length-combined.length,
  same:a===b,goalA:methodGoal(example.id,a),goalB:methodGoal(example.id,b),firstState:methodFrames(example,example.beginner[0].moves).at(-1),endA:a,endB:b};
}
export function methodPieces(example,state){
 return example.pair.map(key=>{
  const piece=locatePiece(state,key),home=locatePiece(SOLVED,key);
  return {key,label:piece.label,position:positionLabel(piece.pos.join()),coordinates:piece.pos,indices:piece.indices,
   target:positionLabel(home.pos.join()),orientation:piece.orientation,exact:piece.indices.every(i=>state[i]===SOLVED[i])};
 });
}
export function methodCheckpoint(state){
 return {cross:goals.cross(state),first:goals.first(state),middle:goals.middle(state),yellowCross:goals.yellowCross(state),oll:yellowOriented(state),solved:state===SOLVED};
}

// Compute the consequence of a displayed move instead of describing an assumed effect.
export function methodMoveEffect(example,state,move){
 const after=applyMove(state,move),beforePoints=methodPieces(example,state),afterPoints=methodPieces(example,after);
 const pieces=beforePoints.map((p,i)=>{
  const next=afterPoints[i];
  return {label:p.label,from:p.position,to:next.position,orientationChanged:p.orientation!==next.orientation,
   changed:p.position!==next.position||p.orientation!==next.orientation,gained:!p.exact&&next.exact,lost:p.exact&&!next.exact};
 });
 const before=methodCheckpoint(state),checkpoint=methodCheckpoint(after);
 return {pieces,gained:Object.keys(before).filter(k=>!before[k]&&checkpoint[k]),lost:Object.keys(before).filter(k=>before[k]&&!checkpoint[k]),goal:methodGoal(example.id,after)};
}
