/** Deterministic drill definitions. All answers derive from legal cube states. */
import {required,createExercise,variantsFor} from './course.js';
import {questionFor} from './quiz.js';
import {makeTechniqueTask,taskPrompt,optionLabel,pieceAt,pieceName} from './technique.js';
import {locatePiece,positionLabel} from './intuition.js';
import {applyMove,stateFromMoves,description,faces,inverse,validMove} from './cube-rules.js';

export const errorCategories=Object.freeze({
 position:{title:'Aktuelle Position',hint:'Schaue auf die Mittelfarben der zwei oder drei Seiten, an denen der Stein sitzt. Nicht auf seine eigenen Farben.'},
 target:{title:'Zielplatz',hint:'Die Farben des Steins verraten, zwischen welche Mittelfarben er gehört. Seine Drehung spielt hierbei noch keine Rolle.'},
 prediction:{title:'Bewegung vorhersagen',hint:'Blicke direkt auf die zu drehende Fläche. Ist der Stein Teil der Ebene? Folge gedanklich einer Vierteldrehung.'},
 orientation:{title:'Sticker-Ausrichtung',hint:'Verfolge nur den ausdrücklich genannten Sticker, nicht die Position des gesamten Steins.'},
 result:{title:'Position und Ausrichtung',hint:'Prüfe zuerst den Zielplatz. Prüfe danach, ob jede Farbe zur Mittelfarbe ihrer Seite passt.'},
 direction:{title:'Drehrichtung',hint:'Uhrzeigersinn bedeutet: direkt auf die zu drehende Mittelfläche schauen. Ein Apostroph bedeutet die Gegenrichtung.'}
});
export const errorGroups=Object.freeze(required.flatMap(l=>Object.keys(errorCategories).map(category=>Object.freeze({id:l.id+':'+category,lesson:l.id,lessonTitle:l.title,category,...errorCategories[category]}))));
export const errorGroup=id=>errorGroups.find(g=>g.id===id);
export function drillVariants(group){const g=errorGroup(group);return g?variantsFor(g.lesson):[];}
const cache=new Map();
const moveLabel=m=>m+' · '+description(m).title+' · '+description(m).direction;
const positions=(state,key)=>locatePiece(state,key)?.pos;
function quizDrill(g,variant){
 const i=['position','target','prediction'].indexOf(g.category),q=questionFor(g.lesson,variant,i);
 const e=createExercise(g.lesson,variant),key=pieceAt(q.state,q.indices[0]);
 return {initial:q.state,key,prompt:q.prompt,options:q.options,answer:q.answer,moves:i===2?[e.moves[0]]:[],explanation:q.explanation,instruction:i===2?moveLabel(e.moves[0]):null};
}
function predictionDrill(g,variant){
 const t=makeTechniqueTask(g.lesson,g.category,variant);
 const end=t.moves.reduce(applyMove,t.initial),piece=locatePiece(end,t.key);
 const before=locatePiece(t.initial,t.key);
 const result=pieceName(t.key)+': von '+positionLabel(before.pos.join(','))+' nach '+positionLabel(piece.pos.join(','))+'. Vorher: '+before.orientation+'. Danach: '+piece.orientation+'.';
 return {initial:t.initial,key:t.key,prompt:taskPrompt(t),options:t.options.map(id=>({id,label:optionLabel(t,id)})),answer:t.answer,moves:t.moves,explanation:result,instruction:t.moves.join(' ')};
}
function directionDrill(g,variant){
 const e=createExercise(g.lesson,variant),index=e.moves.findIndex(m=>!m.endsWith('2')),n=index<0?0:index,move=e.moves[n];
 const initial=stateFromMoves([...e.startSeq,...e.moves.slice(0,n)]),target=applyMove(initial,move);
 const other=faces.find(f=>f!==move[0]);
 const choices=[...new Set([move,move.endsWith('2')?move[0]:inverse(move),other,other+"'"])];
 // Rotate the correct option rather than using a fixed response position.
 const shift=(variant+required.findIndex(l=>l.id===g.lesson))%choices.length;
 const ids=[...choices.slice(shift),...choices.slice(0,shift)];
 return {initial,target,key:null,prompt:'Welche einzelne Drehung erzeugt genau das gezeigte Zielbild?',options:ids.map(id=>({id,label:moveLabel(id)})),answer:move,moves:[move],explanation:description(move).detail,instruction:null};
}
export function drillFor(group,variant){
 const g=errorGroup(group);if(!g||!drillVariants(group).includes(variant))return null;
 const id=group+':'+variant;if(cache.has(id))return cache.get(id);
 const q=g.category==='direction'?directionDrill(g,variant):['orientation','result'].includes(g.category)?predictionDrill(g,variant):quizDrill(g,variant);
 const drill={...q,id,group,variant,position:q.key?positions(q.initial,q.key):null};
 cache.set(id,drill);return drill;
}
/** Count only the inverse of an quarter-turn in the guided original recipe in the original guided sequence.
 * Never classify another legal alternative, free play or an exam as inherently wrong.
 */
export function oppositeGuidedTurn({lesson,variant,history,move,guided,practice,demo}){
 if(!guided||practice||demo||!required.some(l=>l.id===lesson)||!variantsFor(lesson).includes(variant)||!Array.isArray(history)||!validMove(move))return false;
 const e=createExercise(lesson,variant),expected=e.moves[history.length];
 return !!expected&&!expected.endsWith('2')&&history.every((m,i)=>m===e.moves[i])&&move===inverse(expected);
}
