import {betaAction} from '../src/beta.js';
import {experienceAction} from '../src/product-experience.js';
import {autonomyTrainingAction} from '../src/autonomy-training.js';
import {solutionDialogAction} from '../src/solution-dialog.js';
import {reviewTrainingAction} from '../src/review-training.js';
import {solutionAnalysisAction} from '../src/solution-analysis.js';
import {navigatorAction} from '../src/navigator.js';
import {transferTrainingAction} from '../src/transfer-training.js';
import {algorithmTrainingAction} from '../src/algorithm-training.js';
import {workshopAction} from '../src/workshop.js';
import {beginnerAction} from '../src/beginner-path.js';
import {plannerAction,settlePlanner} from '../src/daily-planner.js';
import {independenceAction} from '../src/independence.js';
import {pllAction} from '../src/pll-training.js';
import {ollAction} from '../src/oll-training.js';
import {f2lAction} from '../src/f2l-training.js';
import {methodAction} from '../src/methods.js';
import {errorTrainerAction,observedDirection} from '../src/error-trainer.js';
import {techniqueAction} from '../src/technique.js';
import {pilotAction} from '../src/pilot.js';
import {journeyAction} from '../src/journey.js';
import {strategyAction} from '../src/strategy.js';
import {labAction} from '../src/lab.js';
import {speedAction} from '../src/speed.js';
import {intuitionAction} from '../src/intuition.js';
import {randomUUID} from 'node:crypto';
import {ApiError,fail} from './errors.mjs';
import {readOrCreate,mutate} from './objy.mjs';
import {emptyProfile,sanitizeProfile,recordAttempt,recordKnowledge,xpOf,levelOf} from '../src/progress.js';
import {createExercise,lessonById,isUnlocked,objectiveMet} from '../src/course.js';
import {applyMove,stateFromMoves,scramble,validMove,SOLVED} from '../src/cube-rules.js';
import {newQuiz,questionFor,answerQuiz,advanceQuiz,QUIZ_COUNT} from '../src/quiz.js';
import {examEvent} from '../src/long-term.js';
import {learningEvent,selectVariant} from '../src/learning.js';
const MAX_MOVES=5000;
const validId=s=>typeof s==='string'&&/^[a-f0-9-]{36}$/.test(s);
export class GameService{
 constructor(db,now=Date.now){this.db=db;this.now=now;}
 async ensure(player){return readOrCreate(this.db,'playerProgress',player._id,()=>({_id:player._id,name:'Spielerfortschritt',player:player._id,profile:emptyProfile(),run:null,revision:0,updatedAt:this.now()}));}
 view(p){const profile=sanitizeProfile(p.profile);return {profile,xp:xpOf(profile),level:levelOf(profile),run:p.run||null,revision:p.revision};}
 async get(player){return this.view((await this.ensure(player)).data);}
 async change(player,input,fn){
  if(!Number.isSafeInteger(input?.revision)||input.revision<0||!validId(input?.actionId))fail(400,'INVALID_GAME_ACTION');
  await this.ensure(player);
  const row=await mutate(this.db,'playerProgress',player._id,p=>{
   if(p.player!==player._id)fail(403,'FORBIDDEN');
   if(p.lastActionId===input.actionId)return null;
   if(p.revision!==input.revision)fail(409,'GAME_CONFLICT');
   fn(p);
   p.profile=settlePlanner(p.profile,this.now());
   p.revision++;p.lastActionId=input.actionId;p.updatedAt=this.now();return p;
  });
  return this.view(row);
 }
 async experienceTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=experienceAction(profile.experience,input,this.now());if(!next)fail(400,'EXPERIENCE_INVALID');p.profile={...profile,experience:next};});
 }
 async autonomyTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=autonomyTrainingAction(profile,input,this.now(),randomUUID);if(!next)fail(400,'AUTONOMY_INVALID');p.profile={...profile,autonomyTraining:next};});
 }
 async solutionDialogTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=solutionDialogAction(profile,input,this.now(),randomUUID);if(!next)fail(400,'SOLUTION_DIALOG_INVALID');p.profile={...profile,solutionDialog:next};});
 }
 async reviewTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=reviewTrainingAction(profile,input,this.now(),randomUUID);if(!next)fail(400,'REVIEW_INVALID');p.profile={...profile,reviewTraining:next};});
 }
 async solutionAnalysisTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=solutionAnalysisAction(profile,input,this.now(),randomUUID);if(!next)fail(400,'SOLUTION_ANALYSIS_INVALID');p.profile={...profile,solutionAnalysis:next};});
 }
 async navigatorTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=navigatorAction(profile.navigator,input,this.now(),randomUUID);if(!next)fail(400,'NAVIGATOR_INVALID');p.profile={...profile,navigator:next};});
 }
 async transferTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=transferTrainingAction(profile,input,this.now(),randomUUID);if(!next)fail(400,'TRANSFER_INVALID');p.profile={...profile,transferTraining:next};});
 }
 async algorithmTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=algorithmTrainingAction(profile,input,this.now(),randomUUID);if(!next)fail(400,'ALGORITHM_INVALID');p.profile={...profile,algorithmTraining:next};});
 }
 async workshopTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=workshopAction(profile,input,this.now(),randomUUID);if(!next)fail(400,'WORKSHOP_INVALID');p.profile={...profile,workshop:next};});
 }
 async beginnerTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=beginnerAction(profile.beginner,input,this.now(),randomUUID);if(!next)fail(400,'BEGINNER_INVALID');p.profile={...profile,beginner:next};});
 }
 async plannerTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=plannerAction(profile,input,this.now());if(!next)fail(400,'PLANNER_INVALID');p.profile={...profile,planner:next};});
 }
 async independenceTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=independenceAction(profile.independence,input,this.now(),randomUUID);if(!next)fail(400,'INDEPENDENCE_INVALID');p.profile={...profile,independence:next};});
 }
 async pllTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=pllAction(profile.pll,input,this.now(),randomUUID);if(!next)fail(400,'PLL_INVALID');p.profile={...profile,pll:next};});
 }
 async ollTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=ollAction(profile.oll,input,this.now(),randomUUID);if(!next)fail(400,'OLL_INVALID');p.profile={...profile,oll:next};});
 }
 async f2lTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=f2lAction(profile.f2l,input,this.now(),randomUUID);if(!next)fail(400,'F2L_INVALID');p.profile={...profile,f2l:next};});
 }
 async methodTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=methodAction(profile.methods,input,this.now(),randomUUID);if(!next)fail(400,'METHOD_INVALID');p.profile={...profile,methods:next};});
 }
 async errorTrain(player,input){
  return this.change(player,input,p=>{
   const profile=sanitizeProfile(p.profile);
   const next=errorTrainerAction(profile,input,this.now(),randomUUID);
   if(!next)fail(400,'ERROR_TRAINER_INVALID');
   p.profile={...profile,errorTrainer:next};
  });
 }
 async techniqueTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=techniqueAction(profile.technique,input,this.now(),randomUUID);if(!next)fail(400,'TECHNIQUE_INVALID');p.profile={...profile,technique:next};});
 }
 async betaFeedback(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=betaAction(profile.beta,input,this.now());if(!next)fail(400,'BETA_FEEDBACK_INVALID');p.profile={...profile,beta:next};});
 }
 async pilotTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=pilotAction(profile.pilot,input,{now:this.now(),makeId:randomUUID,mastery:profile.mastered.length});if(!next)fail(400,'PILOT_INVALID');p.profile={...profile,pilot:next};});
 }
 async journeyTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=journeyAction(profile.journey,input,this.now(),randomUUID);if(!next)fail(400,'JOURNEY_INVALID');p.profile={...profile,journey:next};});
 }
 async strategyTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=strategyAction(profile.strategy,input,this.now(),randomUUID);if(!next)fail(400,'STRATEGY_INVALID');p.profile={...profile,strategy:next};});
 }
 async labTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=labAction(profile.lab,input,this.now(),randomUUID);if(!next)fail(400,'LAB_INVALID');p.profile={...profile,lab:next};});
 }
 async speedTrain(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=speedAction(profile.speed,input,this.now(),randomUUID);if(!next)fail(400,'SPEED_INVALID');p.profile={...profile,speed:next};});
 }
 async intuitive(player,input){
  return this.change(player,input,p=>{const profile=sanitizeProfile(p.profile);const next=intuitionAction(profile.intuition,input,this.now(),randomUUID);if(!next)fail(400,'INTUITION_INVALID');p.profile={...profile,intuition:next};});
 }
 async start(player,input){
  const mode=input?.mode;
  if(mode!=='free'&&!lessonById(mode))fail(400,'INVALID_LESSON');
  if(input.understanding!==undefined&&typeof input.understanding!=='boolean')fail(400,'INVALID_GAME_MODE');
  if(input.understanding&&(input.practice||mode==='exam'||mode==='free'))fail(400,'INVALID_GAME_MODE');
  if(input.examTrial!==undefined&&(typeof input.examTrial!=='boolean'||input.examTrial&&mode!=='exam'))fail(400,'INVALID_GAME_MODE');
  const examTrial=mode==='exam'&&input.examTrial===true;
  if(typeof input.practice!=='boolean')fail(400,'INVALID_GAME_MODE');
  return this.change(player,input,p=>{
   let profile=sanitizeProfile(p.profile);
   if(mode!=='free'&&!examTrial&&!isUnlocked(mode,profile))fail(403,'LESSON_LOCKED');
   if(mode!=='exam'&&mode!=='free'&&input.practice&&!profile.completed.includes(mode))fail(403,'PRACTICE_LOCKED');
   if(p.run?.strictExam&&p.run.state==='Aktiv')profile=examEvent(profile,{kind:'abandon',trial:!!p.run.examTrial},this.now());
   const practice=mode==='exam'||mode==='free'||input.practice;
   const variant=mode==='exam'||mode==='free'?0:selectVariant(profile,mode,{independent:practice,understanding:input.understanding,now:this.now()});
   let base;
   if(mode==='free'){
    const difficulty=input.difficulty;
    if(input.reset===true)base=[];
    else {if(![5,12,25].includes(difficulty))fail(400,'INVALID_DIFFICULTY');base=scramble(difficulty);}
   }else if(mode==='exam'){
    // The server provides the exam's random initial state.
    base=scramble(20);while(stateFromMoves(base)===SOLVED)base=scramble(20);
   }else base=createExercise(mode,variant).startSeq;
   const facelets=stateFromMoves(base),now=this.now();
   if(mode==='exam')profile=examEvent(profile,{kind:'start',trial:examTrial},now);
   p.profile=mode!=='free'&&!examTrial?learningEvent(profile,mode,{kind:'start',variant},now):profile;
   p.run={id:randomUUID(),quiz:input.understanding?newQuiz():null,mode,variant,strictExam:mode==='exam',examTrial,base,history:[],facelets,practice,guided:!practice,assisted:!practice,demoUsed:false,state:'Aktiv',startedAt:now,finishedAt:null};
  });
 }
 async action(player,input){
  return this.change(player,input,p=>{
   const r=p.run;if(!r||r.id!==input.runId)fail(409,'RUN_CHANGED');
   if(r.state!=='Aktiv')fail(409,'RUN_ALREADY_COMPLETED');
   const observe=(event)=>{if(r.mode!=='free'&&!r.examTrial)p.profile=learningEvent(sanitizeProfile(p.profile),r.mode,event,this.now());};
   const quizActive=r.quiz&&r.quiz.index<QUIZ_COUNT;
   if(quizActive&&!['quizAnswer','quizNext'].includes(input.kind))fail(409,'QUIZ_ACTIVE');
   switch(input.kind){
    case 'quizAnswer':{
     if(!quizActive||r.history.length||input.index!==r.quiz.index||!['string','object'].includes(typeof input.choice))fail(400,'INVALID_QUIZ_ANSWER');
     const q=questionFor(r.mode,r.variant,r.quiz.index),p0=sanitizeProfile(p.profile);
     if(!q)fail(400,'INVALID_QUIZ_ANSWER');
     const next=answerQuiz(r.quiz,r.mode,r.variant,input.choice,p0.knowledge.includes(q.key));if(!next)fail(400,'INVALID_QUIZ_ANSWER');
     r.quiz=next;if(next.results.at(-1).earned)p.profile=recordKnowledge(p0,q.key,new Date(this.now()));
     observe({kind:'quiz',key:q.key,variant:r.variant,correct:next.results.at(-1).correct,skipped:input.choice===null});
     break;
    }
    case 'quizNext':{
     if(!quizActive||input.index!==r.quiz.index)fail(400,'INVALID_QUIZ_ANSWER');
     const next=advanceQuiz(r.quiz);if(!next)fail(400,'INVALID_QUIZ_ANSWER');r.quiz=next;break;
    }
    case 'turn':
     if(!validMove(input.move)||r.history.length>=MAX_MOVES)fail(400,'INVALID_MOVE');
     p.profile=observedDirection(p.profile,{lesson:r.mode,variant:r.variant,history:r.history,move:input.move,guided:r.guided,practice:r.practice,demo:r.demoUsed});
     r.history.push(input.move);r.facelets=applyMove(r.facelets,input.move);if(!r.demoUsed)observe({kind:'turn'});break;
    case 'undo':
     if(r.mode==='exam')fail(403,'EXAM_HELP_NOT_ALLOWED');
     if(!r.history.length)fail(400,'NO_MOVE');
     r.history.pop();r.facelets=stateFromMoves([...r.base,...r.history]);observe({kind:'undo'});break;
    case 'hint':
     if(r.mode==='exam'||typeof input.enabled!=='boolean')fail(403,'HINT_NOT_ALLOWED');
     if(input.enabled&&!r.guided)observe({kind:'hint'});r.guided=input.enabled;if(input.enabled&&r.practice)r.assisted=true;break;
    case 'demo':
     if(r.mode==='exam'||!r.guided)fail(403,'DEMO_NOT_ALLOWED');
     if(r.mode!=='free')r.demoUsed=true;break;
    case 'complete':{
     if(!r.history.length)fail(400,'GOAL_NOT_REACHED');
     const valid=r.mode==='free'?r.facelets===SOLVED:objectiveMet(r.mode,r.facelets);
     if(!valid)fail(400,'GOAL_NOT_REACHED');
     r.state='Abgeschlossen';r.finishedAt=this.now();
     if(r.mode==='exam'&&r.strictExam&&!r.assisted&&!r.demoUsed)p.profile=examEvent(sanitizeProfile(p.profile),{kind:'complete',trial:!!r.examTrial,moves:r.history.length},this.now());
     if(r.mode!=='free'&&!r.demoUsed&&!r.examTrial){p.profile=recordAttempt(p.profile,{id:r.mode,success:true,independent:r.practice&&!r.assisted},new Date(this.now()));observe({kind:'complete',variant:r.variant,independent:r.practice&&!r.assisted});}
     break;
    }
    default:fail(400,'INVALID_GAME_ACTION');
   }
  });
 }
}
