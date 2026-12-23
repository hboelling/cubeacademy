import {assessGoal} from './coach.js';
import {objectiveMet,required} from './course.js';
import {grid,faces,SOLVED,applyMove} from './cube-rules.js';
const groups=[...new Set(grid.map(g=>g.pos.join()))].map(key=>grid.flatMap((g,i)=>g.pos.join()===key?[i]:[])).filter(ix=>ix.length>1);
export const correctPieces=state=>groups.filter(ix=>ix.every(i=>state[i]===SOLVED[i])).length;
export const learningDuelLessons=required.filter(l=>l.id!=='basics');
export const validDuelLesson=id=>learningDuelLessons.some(l=>l.id===id);
export const duelStats=(state,lesson=null)=>{
 const a=lesson?assessGoal(state,lesson):{correct:correctPieces(state),total:20};
 return {correct:a.correct,total:a.total,solved:lesson?objectiveMet(lesson,state):state===SOLVED,faces:faces.filter((f,i)=>state.slice(i*9,i*9+9)===f.repeat(9)).length};
};
export const duelLesson=m=>Array.isArray(m.scramble)?null:m.scramble.lesson;
export const duelSequence=m=>Array.isArray(m.scramble)?m.scramble:m.scramble.moves;
export const CODE_PATTERN=/^[A-HJ-NP-Z2-9]{8}$/;
export function normalCode(value){return typeof value==='string'?value.trim().toUpperCase():'';}
