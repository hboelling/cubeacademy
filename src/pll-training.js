import {ollGoal} from './oll-engine.js';
import {pllCases,pllCase,pllCaseId,pllVariant,pllPattern,pllGoal,pllQuizChoices,PLL_ALIGNMENT_ID} from './pll-engine.js';
import {createLastLayerTraining} from './last-layer-training.js';

export const PLL_LIMIT=180;
function recognition(answer,initial,v=0){
 if(!answer||!Number.isInteger(answer.headlights)||answer.headlights<0||answer.headlights>4||!Number.isInteger(answer.bars)||answer.bars<0||answer.bars>4)return null;
 const pattern=pllPattern(initial);
 if(!pllQuizChoices(pattern.id,v??0).some(c=>c.id===answer.caseChoice))return null;
 return {headlights:answer.headlights,bars:answer.bars,caseChoice:answer.caseChoice,correct:answer.headlights===pattern.headlights&&answer.bars===pattern.bars&&answer.caseChoice===pattern.id};
}
const training=createLastLayerTraining({cases:pllCases,caseById:pllCase,caseId:pllCaseId,variantState:pllVariant,ready:ollGoal,goal:pllGoal,recognition,recognitionFields:['headlights','bars','caseChoice'],limit:PLL_LIMIT,xpPerCase:15,total:21,importOnlyIds:[PLL_ALIGNMENT_ID]});
export const emptyPLL=training.empty;
export const cleanPLL=training.clean;
export const pllStats=training.stats;
export const pllAction=training.action;
export const pllState=training.stateOf;
export const pllBadges=[
 {id:'pllScout',icon:'◇',title:'PLL-Musterentdecker',desc:'Sieben verschiedene PLL-Muster in jeweils zwei Varianten richtig erkannt und ohne Coach gelöst.',earned:p=>pllStats(p.pll).mastered>=7},
 {id:'pllMaster',icon:'★',title:'PLL-Meister',desc:'Alle 21 PLL-Muster in je zwei Varianten erkannt und selbstständig vollständig gelöst.',earned:p=>pllStats(p.pll).mastered===21}
];
