import {emptyBeta,cleanBeta} from './beta.js';
import {emptyExperience,cleanExperience} from './product-experience.js';
import {emptyAutonomyTraining,cleanAutonomyTraining} from './autonomy-training.js';
import {emptySolutionDialog,cleanSolutionDialog} from './solution-dialog.js';
import {emptyReviewTraining,cleanReviewTraining} from './review-training.js';
import {emptySolutionAnalysis,cleanSolutionAnalysis} from './solution-analysis.js';
import {emptyNavigator,cleanNavigator} from './navigator.js';
import {emptyTransferTraining,cleanTransferTraining} from './transfer-training.js';
import {emptyAlgorithmTraining,cleanAlgorithmTraining} from './algorithm-training.js';
import {emptyWorkshop,cleanWorkshop} from './workshop.js';
import {emptyBeginner,cleanBeginner} from './beginner-path.js';
import {emptyPlanner,cleanPlanner} from './daily-planner.js';
import {emptyIndependence,cleanIndependence,independenceStats} from './independence.js';
import {emptyPLL,cleanPLL,pllStats} from './pll-training.js';
import {emptyOLL,cleanOLL,ollStats} from './oll-training.js';
import {emptyF2L,cleanF2L,f2lStats} from './f2l-training.js';
import {emptyMethods,cleanMethods,methodStats} from './methods.js';
import {emptyErrorTrainer,cleanErrorTrainer,errorTrainerXP} from './error-trainer.js';
import {emptyTechnique,cleanTechnique,techniqueStats} from './technique.js';
import {emptyPilot,cleanPilot} from './pilot.js';
import {emptyJourney,cleanJourney} from './journey.js';
import {emptyStrategy,cleanStrategy,strategyStats} from './strategy.js';
import {emptyLab,cleanLab,labStats} from './lab.js';
import {emptySpeed,cleanSpeed,speedStats} from './speed.js';
import {emptyIntuition,cleanIntuition,intuitionStats} from './intuition.js';
import {emptyLongTerm,cleanLongTerm} from './long-term.js';
import {cleanCoach,emptyCoach} from './coach-profile.js';
import {cleanTraining,competence} from './learning.js';
import {knowledgeKeys,QUESTION_XP} from './quiz.js';
import {required,lessonById,isUnlocked} from './course.js';
export const PROFILE_KEY='cubeAcademy.profile.v2';
export const SESSION_KEY='cubeAcademy.session.v2';
export const emptyProfile=()=>({version:2,beta:emptyBeta(),experience:emptyExperience(),autonomyTraining:emptyAutonomyTraining(),solutionDialog:emptySolutionDialog(),reviewTraining:emptyReviewTraining(),solutionAnalysis:emptySolutionAnalysis(),navigator:emptyNavigator(),transferTraining:emptyTransferTraining(),algorithmTraining:emptyAlgorithmTraining(),workshop:emptyWorkshop(),beginner:emptyBeginner(),planner:emptyPlanner(),independence:emptyIndependence(),pll:emptyPLL(),oll:emptyOLL(),f2l:emptyF2L(),methods:emptyMethods(),errorTrainer:emptyErrorTrainer(),technique:emptyTechnique(),pilot:emptyPilot(),journey:emptyJourney(),strategy:emptyStrategy(),lab:emptyLab(),speed:emptySpeed(),intuition:emptyIntuition(),longTerm:emptyLongTerm(),coach:emptyCoach(),training:{},completed:[],mastered:[],examPassed:false,knowledge:[],practiceDays:[],stats:{attempts:0,successful:0,independent:0}});
export const COMPETENCE_XP=50;
export const xpOf=p=>independenceStats(p.independence).xp+pllStats(p.pll).xp+ollStats(p.oll).xp+f2lStats(p.f2l).xp+methodStats(p.methods).xp+errorTrainerXP(p.errorTrainer)+techniqueStats(p.technique).xp+strategyStats(p.strategy).xp+labStats(p.lab).xp+speedStats(p.speed).xp+intuitionStats(p.intuition).xp+required.filter(l=>competence(p,l.id).stage===5).length*COMPETENCE_XP+p.completed.length*30+p.mastered.length*70+(p.examPassed?200:0)+((p.knowledge||[]).length*QUESTION_XP);
export const levelOf=p=>1+Math.floor(xpOf(p)/100);
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export function streakOf(p,now=new Date()){
 const days=new Set(p.practiceDays),d=new Date(now);if(!days.has(dateKey(d)))d.setDate(d.getDate()-1);
 let n=0;while(days.has(dateKey(d))){n++;d.setDate(d.getDate()-1);}return n;
}
export function sanitizeProfile(input){
 const p=emptyProfile();if(!input||input.version!==2)return p;
 const ids=new Set(required.map(x=>x.id)),allowed=v=>Array.isArray(v)?[...new Set(v.filter(x=>ids.has(x)))]:[];
 p.beta=cleanBeta(input.beta);p.experience=cleanExperience(input.experience);p.autonomyTraining=cleanAutonomyTraining(input.autonomyTraining);p.solutionDialog=cleanSolutionDialog(input.solutionDialog);p.reviewTraining=cleanReviewTraining(input.reviewTraining);p.solutionAnalysis=cleanSolutionAnalysis(input.solutionAnalysis);p.navigator=cleanNavigator(input.navigator);p.transferTraining=cleanTransferTraining(input.transferTraining);p.algorithmTraining=cleanAlgorithmTraining(input.algorithmTraining);p.workshop=cleanWorkshop(input.workshop);p.beginner=cleanBeginner(input.beginner);p.planner=cleanPlanner(input.planner);p.independence=cleanIndependence(input.independence);p.pll=cleanPLL(input.pll);p.oll=cleanOLL(input.oll);p.f2l=cleanF2L(input.f2l);p.methods=cleanMethods(input.methods);p.errorTrainer=cleanErrorTrainer(input.errorTrainer);p.technique=cleanTechnique(input.technique);p.pilot=cleanPilot(input.pilot);p.journey=cleanJourney(input.journey);p.strategy=cleanStrategy(input.strategy);p.lab=cleanLab(input.lab);p.speed=cleanSpeed(input.speed);p.intuition=cleanIntuition(input.intuition);p.training=cleanTraining(input.training);p.coach=cleanCoach(input.coach);p.longTerm=cleanLongTerm(input.longTerm,input);
 p.completed=allowed(input.completed);p.mastered=allowed(input.mastered).filter(x=>p.completed.includes(x));
 p.knowledge=Array.isArray(input.knowledge)?[...new Set(input.knowledge.filter(k=>knowledgeKeys.includes(k)))]:[];
 p.examPassed=!!input.examPassed&&p.mastered.length===required.length;
 p.practiceDays=Array.isArray(input.practiceDays)?[...new Set(input.practiceDays.filter(x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)))].sort().slice(-366):[];
 for(const k of Object.keys(p.stats)){const v=input.stats?.[k];p.stats[k]=Number.isSafeInteger(v)&&v>=0?Math.min(v,1000000):0;}return p;
}
export function recordAttempt(old,{id,success,independent},now=new Date()){
 const p=sanitizeProfile(old);if(!lessonById(id)||!isUnlocked(id,p))return p;
 p.stats.attempts++;
 if(!success)return p;
 p.stats.successful++;if(independent)p.stats.independent++;
 const day=dateKey(now);p.practiceDays=[...new Set([...p.practiceDays,day])].sort().slice(-366);
 if(id==='exam'){if(independent)p.examPassed=true;return p;}
 if(!p.completed.includes(id))p.completed.push(id);
 if(independent&&!p.mastered.includes(id))p.mastered.push(id);
 return p;
}
export function recordKnowledge(old,key,now=new Date()){
 const p=sanitizeProfile(old);if(!knowledgeKeys.includes(key)||p.knowledge.includes(key)||!isUnlocked(key.split(':')[0],p))return p;
 p.knowledge.push(key);p.practiceDays=[...new Set([...p.practiceDays,dateKey(now)])].sort().slice(-366);return p;
}
export const competenceBadges=[
 {id:'verifiedTechnique',icon:'✓',title:'Technik sicher beherrscht',desc:'Eine Technik mit allen drei Wissenszielen und zwei selbstständigen Varianten nachgewiesen',earned:p=>required.some(l=>competence(p,l.id).stage===5)},
 {id:'verifiedAll',icon:'★',title:'Kompetenzmeister',desc:'Alle acht Techniken nachgewiesen',earned:p=>required.every(l=>competence(p,l.id).stage===5)}
];
export const badgeCatalog=[
 {id:'aha',icon:'?',title:'Aha-Moment',desc:'Drei verschiedene Verständnisfragen richtig beantwortet',earned:p=>(p.knowledge||[]).length>=3},
 {id:'understanding',icon:'◆',title:'Würfel-Versteher',desc:'Alle 24 Verständnisfragen richtig beantwortet',earned:p=>(p.knowledge||[]).length===knowledgeKeys.length},
 {id:'firstStep',icon:'✦',title:'Erster Schritt',desc:'Erste Lektion bestanden',earned:p=>p.completed.length>=1},
 {id:'whiteCross',icon:'✚',title:'Kreuzmeister',desc:'Weißes Kreuz selbstständig',earned:p=>p.mastered.includes('cross')},
 {id:'twoLayers',icon:'▤',title:'Schicht für Schicht',desc:'Mittlere Ebene selbstständig',earned:p=>p.mastered.includes('middle')},
 {id:'threeDays',icon:'◉',title:'Drangeblieben',desc:'Drei aktive Lerntage in Folge',earned:p=>{const days=new Set(p.practiceDays);return p.practiceDays.some(k=>{const d=new Date(k+'T12:00:00');for(let i=0;i<2;i++){d.setDate(d.getDate()-1);if(!days.has(dateKey(d)))return false;}return true;});}},
 {id:'master',icon:'★',title:'Würfelprofi',desc:'Alle Lektionen selbstständig',earned:p=>p.mastered.length===required.length},
 {id:'graduate',icon:'◆',title:'Academy-Abschluss',desc:'Abschlussprüfung ohne Hilfe',earned:p=>p.examPassed}
];
export const readStorage=(storage,key,fallback)=>{try{return JSON.parse(storage.getItem(key))??fallback;}catch{return fallback;}};
export const writeStorage=(storage,key,val)=>{try{storage.setItem(key,JSON.stringify(val));return true;}catch{return false;}};
