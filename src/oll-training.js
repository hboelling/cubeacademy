import {goals} from './course.js';
import {ollCases,ollCase,ollCaseId,ollVariant,ollPattern,ollGoal,ollQuizChoices} from './oll-engine.js';
import {createLastLayerTraining} from './last-layer-training.js';

export const OLL_LIMIT=180;
export const OLL_SHAPES=['Punkt','Winkel','Linie','Kreuz'];
function recognition(answer,initial,v=0){
 if(!answer||!OLL_SHAPES.includes(answer.shape)||!Number.isInteger(answer.corners)||answer.corners<0||answer.corners>4)return null;
 const pattern=ollPattern(initial);
 if(!ollQuizChoices(pattern.id,v??0).some(c=>c.id===answer.caseChoice))return null;
 return {shape:answer.shape,corners:answer.corners,caseChoice:answer.caseChoice,correct:answer.shape===pattern.shape&&answer.corners===pattern.cornerCount&&answer.caseChoice===pattern.id};
}
const training=createLastLayerTraining({cases:ollCases,caseById:ollCase,caseId:ollCaseId,variantState:ollVariant,ready:goals.middle,goal:ollGoal,recognition,recognitionFields:['shape','corners','caseChoice'],limit:OLL_LIMIT,xpPerCase:10,total:57});
export const emptyOLL=training.empty;
export const cleanOLL=training.clean;
export const ollStats=training.stats;
export const ollAction=training.action;
export const ollState=training.stateOf;
export const ollBadges=[
 {id:'ollScout',icon:'◇',title:'OLL-Musterentdecker',desc:'Sieben verschiedene OLL-Muster in jeweils zwei Varianten richtig erkannt und ohne Coach gelöst.',earned:p=>ollStats(p.oll).mastered>=7},
 {id:'ollMaster',icon:'★',title:'OLL-Meister',desc:'Alle 57 OLL-Muster in je zwei Varianten richtig erkannt und selbstständig gelöst.',earned:p=>ollStats(p.oll).mastered===57}
];
