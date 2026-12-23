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
 {id:'cross',stage:'beginner',title:'Weißes Kreuz',course:'cross',goal:'cross',why:'Die zweite Farbe jeder weißen Kante bestimmt ihren Platz. Stimmt sie nicht, sitzen später auch Ecken und mittlere Kanten falsch.'},
 {id:'corners',stage:'beginner',title:'Ecke einzeln einsetzen',course:'first',goal:'first',why:'Die Ecke lässt sich nur einsetzen, wenn du dafür kurz eine Seite öffnest. Dabei wandert auch eine Kreuzkante mit. Beim Schließen kommt sie zurück.'},
 {id:'edges',stage:'beginner',title:'Mittlere Kante einsetzen',course:'middle',goal:'middle',why:'Die Kante kommt nicht allein an ihren Platz, ohne die weiße Ebene zu stören. Darum holt die erste Hälfte die weiße Ecke daneben heraus, und die zweite setzt beide gemeinsam ein.'},
 {id:'pairAligned',stage:'f2l',title:'Ein angeordnetes Paar einsetzen',goal:'middle',pair:['FLU','FL'],sequence:"F' D F",
  beginner:["D L D L'","L D' L' D' F' D F"],
  why:'Ecke und Kante passen hier schon zusammen. Deshalb reichen drei Züge: Schlitz öffnen, Paar darunterschieben, schließen. Vergleiche, wie viele Züge du beim einzelnen Einsetzen brauchst.'},
 {id:'pairSeparated',stage:'f2l',title:'Getrennte Steine zusammenführen',goal:'middle',pair:['BRU','BR'],sequence:"R D2 R' D' B' D B",
  beginner:["R D' R'","R D' R' D' B' D B"],
  why:'Ecke und Kante liegen an unterschiedlichen Arbeitsplätzen. Solange sie nicht zueinander passen, würde jedes Einsetzen einen der beiden falsch platzieren. Darum bringt die erste Teilfolge sie zusammen, und erst die zweite setzt sie ein.'},
 {id:'pairCornerHome',stage:'f2l',title:'Ecke sitzt, Kante fehlt',goal:'middle',pair:['BRU','BR'],sequence:"R D R' D' B' D' B",
  beginner:["","R D' R' D' B' D B"],
  why:'Die Ecke versperrt der Kante den Weg. Deshalb muss sie noch einmal heraus, obwohl sie schon richtig sitzt. Danach gehen beide gemeinsam hinein.'},
 {id:'ollEdges',stage:'oll',title:'Gelbes Kreuz orientieren',goal:'yellowCross',sequence:"B R D R' D' B'",
  why:'Kanten zuerst, weil sich die Ecken danach drehen lassen, ohne das Kreuz zu zerstören. Eine Seite wird geöffnet, die Kanten kippen paarweise, dann schließt du die Seite. Die ersten beiden Ebenen sind danach wieder gelöst.'},
 {id:'ollCorners',stage:'oll',title:'Gelbe Ecken orientieren (Sune)',goal:'oll',sequence:"R D R' D R D2 R'",
  why:'Ein fertiges Paar fährt einmal unter der gelben Ebene durch und kommt zurück. Dabei drehen sich drei gelbe Ecken, die vierte bleibt ausgerichtet. Ob die Seitenfarben passen, ist noch egal.'},
 {id:'pllEdges',stage:'pll',title:'Gelbe Kanten umplatzieren (U-Perm)',goal:'solved',sequence:"R D' R D R D R D' R' D' R2",
  why:'Die Ecken stimmen schon, nur Kanten sind vertauscht. Zwei allein zu tauschen ist am Würfel unmöglich. Deshalb wandern drei Kanten im Kreis, und alles andere bleibt stehen.'},
 {id:'pllSwap',stage:'pll',title:'Ecken und Kanten tauschen (T-Perm)',goal:'solved',sequence:"R D R' D' R' B R2 D' R' D' R D R' B'",
  why:'Ein einzelner Tausch ist am Würfel nicht möglich, zwei gleichzeitig schon. Darum tauscht diese Folge immer zwei Ecken und zwei Kanten zusammen. Gelb zeigt danach weiterhin richtig.'}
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
