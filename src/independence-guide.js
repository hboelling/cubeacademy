import {goals} from './course.js';
import {analyzeF2L,solvedPairs} from './f2l-engine.js';
import {analyzeOLL,ollGoal,ollPattern} from './oll-engine.js';
import {analyzePLL,pllPattern} from './pll-engine.js';
import {PHASES} from './independence.js';
import {SOLVED} from './cube-rules.js';
export function guideFor(s){
 if(s===SOLVED)return null;
 if(!goals.middle(s)){
  const a=analyzeF2L(s),c=a.candidates.find(x=>x.id===a.recommended);
  return c?{title:c.title,moves:c.moves,reason:c.reason}:null;
 }
 if(!ollGoal(s)){
  const a=analyzeOLL(s),b=a.paths.find(p=>p.id===a.recommended)?.blocks[0];
  return b?{title:b.title,moves:b.moves,reason:b.reason}:null;
 }
 const a=analyzePLL(s),b=a.paths.find(p=>p.id===a.recommended)?.blocks[0];
 return b?{title:b.title,moves:b.moves,reason:b.reason}:null;
}
export function patternFeedback(s,phase){
 const current=PHASES.find(p=>!p.check(s));
 if(!current)return 'Alle sechs Flächen stimmen.';
 if(current.id!==phase)return 'Ein früheres Teilziel ist momentan geöffnet. Das kann zu einer gültigen Zugfolge gehören. Stelle es bis zum Ende der Folge wieder her.';
 if(phase==='cross'){
  const positions=[[1,46],[3,37],[5,10],[7,19]]; // white edge and matching side sticker
  const correct=positions.filter(indices=>indices.every(i=>s[i]===SOLVED[i])).length;
  return correct+' von 4 weißen Kreuzkanten stehen bereits richtig. Vergleiche beide Farben jeder Kante mit den Mitten.';
 }
 if(phase==='f2l')return solvedPairs(s).length+' von 4 Paaren sitzen am richtigen Platz. Suche eine Ecke mit Weiß und ihre Kante ohne Weiß oder Gelb.';
 if(phase==='oll'){const p=ollPattern(s);return p.cornerCount+' von 4 gelben Ecken zeigen nach unten. Die Kantenform ist „'+p.shape+'“. Prüfe auch die Seitensticker.';}
 const p=pllPattern(s);return p.headlights+' gleichfarbige Eckpaare und '+p.bars+' gleichfarbige Dreier-Reihen. Vergleiche sie mit den festen Seitenmitten.';
}
