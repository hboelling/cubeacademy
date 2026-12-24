import {betaAction} from './beta.js';
import './beta.css';
import {autonomyTrainingAction,autonomyBadges} from './autonomy-training.js';
import {solutionDialogAction,dialogBadges} from './solution-dialog.js';
import {reviewTrainingAction,reviewBadges} from './review-training.js';
import {solutionAnalysisAction,analysisBadges} from './solution-analysis.js';
import {navigatorAction,navigatorBadges} from './navigator.js';
import {transferTrainingAction,transferBadges} from './transfer-training.js';
import {algorithmTrainingAction,algorithmBadges} from './algorithm-training.js';
import {workshopAction,workshopBadges} from './workshop.js';
import {beginnerAction,beginnerBadges} from './beginner-path.js';
import {plannerAction,settlePlanner,plannerView,taskLaunch,plannerBadges} from './daily-planner.js';
import {independenceAction,independenceBadges} from './independence.js';
import {pllAction,pllBadges} from './pll-training.js';
import {ollGoal} from './oll-engine.js';
import {pllGoal} from './pll-engine.js';
import {ollAction,ollBadges,ollState} from './oll-training.js';
import {f2lAction,f2lBadges,f2lState} from './f2l-training.js';
import {methodAction,methodBadges} from './methods.js';
import {errorTrainerAction,errorTrainerBadges,observedDirection} from './error-trainer.js';
import {techniqueAction,techniqueBadges,techniqueTask} from './technique.js';
import {pilotAction} from './pilot.js';
import {AccountPrivacyView} from './account-privacy-view.js';
import {ProductHomeView} from './product-home-view.js';
import {experienceAction,guestSummary,hasGuestLearning} from './product-experience.js';
import {journeyAction} from './journey.js';
import {strategyAction,strategyBadges} from './strategy.js';
import {labAction,labBadges} from './lab.js';
import {speedAction,speedBadges} from './speed.js';
import {intuitionAction,intuitionBadges} from './intuition.js';
import {coachDashboard,coachBadges} from './personal-coach.js';
import {createApp,defineAsyncComponent,ref,computed,watch,onMounted,onUnmounted} from 'vue';
import {Cube,faces,colors,names,colorNames,createCube,scramble,inverse,inverseSeq,movesOf,stickerCorrect,fullFaces,description} from './model.js';
import {createScene} from './create-scene.js';
import './style.css';
import './product-home.css';
import './why.css';
import './turn-dock.css';
import {TurnDock,isNarrow} from './turn-dock.js';
import {WhyMode,WhyTechnique} from './why-view.js';
import {newQuiz,sanitizeQuiz,questionFor,answerQuiz,advanceQuiz,QUIZ_COUNT,QUESTION_XP,knowledgeKeys} from './quiz.js';
import {grid} from './cube-rules.js';
import {explainMove,assessGoal,diagnoseTurn} from './coach.js';
import {api,errorText} from './api-client.js';
import {lessons,required,netFaces,createExercise,lessonById,isUnlocked,nextLesson} from './course.js';
import {examEvent,longTermBadges} from './long-term.js';
import {competence,learningEvent,selectVariant,STAGES} from './learning.js';
import {PROFILE_KEY,SESSION_KEY,readStorage,writeStorage,sanitizeProfile,recordAttempt,recordKnowledge,xpOf,levelOf,streakOf,badgeCatalog,competenceBadges,COMPETENCE_XP} from './progress.js';
const loadingView={template:'<main class="panel mode-loading" role="status">Spielmodus wird geladen …</main>'};
const errorView={setup:()=>({reload:()=>location.reload()}),template:'<main class="panel mode-loading" role="alert"><p>Dieser Spielmodus konnte nicht geladen werden. Dein gespeicherter Lernstand bleibt erhalten.</p><button class="btn primary" @click="reload">Seite neu laden</button></main>'};
const lazy=loader=>defineAsyncComponent({loader,loadingComponent:loadingView,errorComponent:errorView,delay:150,timeout:20000});
const JourneyView=lazy(()=>import('./journey-view.js').then(m=>m.JourneyView));
const AutonomyTrainingView=lazy(()=>import('./autonomy-training-view.js').then(m=>m.AutonomyTrainingView));
const SolutionDialogView=lazy(()=>import('./solution-dialog-view.js').then(m=>m.SolutionDialogView));
const ReviewTrainingView=lazy(()=>import('./review-training-view.js').then(m=>m.ReviewTrainingView));
const SolutionAnalysisView=lazy(()=>import('./solution-analysis-view.js').then(m=>m.SolutionAnalysisView));
const NavigatorView=lazy(()=>import('./navigator-view.js').then(m=>m.NavigatorView));
const TransferTrainingView=lazy(()=>import('./transfer-training-view.js').then(m=>m.TransferTrainingView));
const AlgorithmTrainingView=lazy(()=>import('./algorithm-training-view.js').then(m=>m.AlgorithmTrainingView));
const WorkshopView=lazy(()=>import('./workshop-view.js').then(m=>m.WorkshopView));
const BeginnerPathView=lazy(()=>import('./beginner-path-view.js').then(m=>m.BeginnerPathView));
const ErrorTrainerView=lazy(()=>import('./error-trainer-view.js').then(m=>m.ErrorTrainerView));
const TechniqueView=lazy(()=>import('./technique-view.js').then(m=>m.TechniqueView));
const PilotView=lazy(()=>import('./pilot-view.js').then(m=>m.PilotView));
const StrategyView=lazy(()=>import('./strategy-view.js').then(m=>m.StrategyView));
const LabView=lazy(()=>import('./lab-view.js').then(m=>m.LabView));
const SpeedView=lazy(()=>import('./speed-view.js').then(m=>m.SpeedView));
const IntuitionView=lazy(()=>import('./intuition-view.js').then(m=>m.IntuitionView));
const PhysicalView=lazy(()=>import('./physical-view.js').then(m=>m.PhysicalView));
const PersonalCoachView=lazy(()=>import('./personal-coach-view.js').then(m=>m.PersonalCoachView));
const CompetitionView=lazy(()=>import('./competition-view.js').then(m=>m.CompetitionView));
const DuelView=lazy(()=>import('./duel-view.js').then(m=>m.DuelView));
const IndependenceView=lazy(()=>import('./independence-view.js').then(m=>m.IndependenceView));
const PLLView=lazy(()=>import('./pll-view.js').then(m=>m.PLLView));
const OLLView=lazy(()=>import('./oll-view.js').then(m=>m.OLLView));
const F2LView=lazy(()=>import('./f2l-view.js').then(m=>m.F2LView));
const MethodView=lazy(()=>import('./method-view.js').then(m=>m.MethodView));
const app=createApp({
 components:{AccountPrivacyView,ProductHomeView,AutonomyTrainingView,SolutionDialogView,ReviewTrainingView,SolutionAnalysisView,NavigatorView,TransferTrainingView,AlgorithmTrainingView,WorkshopView,BeginnerPathView,IndependenceView,PLLView,OLLView,F2LView,MethodView,ErrorTrainerView,TechniqueView,PilotView,JourneyView,StrategyView,LabView,SpeedView,IntuitionView,DuelView,CompetitionView,PersonalCoachView,PhysicalView},
 setup(){
 const stage=ref(null),cube=ref(createCube()),state=ref(cube.value.asString()),plan=ref([]),total=ref(0),done=ref(0),history=ref([]),base=ref([]),busy=ref(false),calculating=ref(false),auto=ref(false),guided=ref(true),selected=ref('R'),help=ref(false),difficulty=ref('12'),mode=ref('basics'),message=ref(''),started=ref(Date.now()),clock=ref(0),solverType=ref(''),speed=ref('normal');
 const profile=ref(sanitizeProfile(readStorage(localStorage,PROFILE_KEY,null))),profileOpen=ref(false),practice=ref(false),assisted=ref(true),exercise=ref(null),recorded=ref(false),demoUsed=ref(false),storageError=ref(false);
 const intuitionOpen=ref(false),speedOpen=ref(false),labOpen=ref(false),strategyOpen=ref(false);
 const autonomyOpen=ref(false),dialogOpen=ref(false),reviewOpen=ref(false),analysisOpen=ref(false),navigatorOpen=ref(false),transferOpen=ref(false),algorithmOpen=ref(false),algorithmLesson=ref(''),workshopOpen=ref(false),beginnerOpen=ref(false),journeyOpen=ref(false),advancedOpen=ref(false),pilotOpen=ref(false),techOpen=ref(false),techLesson=ref('basics'),errorOpen=ref(false),methodOpen=ref(false),f2lOpen=ref(false),ollOpen=ref(false),pllOpen=ref(false),independenceOpen=ref(false),transferNotice=ref(''),plannerNotice=ref('');
 const homeOpen=ref(true),homeNotice=ref(''),accountSettingsOpen=ref(false),privacyNotice=ref('');
 function openAccountSettings(){if(busy.value||authBusy.value)return;stop();closeAll();journeyOpen.value=false;advancedOpen.value=false;accountSettingsOpen.value=true;privacyNotice.value='';}
 function updateAccount(data){if(account.value)account.value={...account.value,...data};}
 function privacySignOut(data){switchToGuest();privacyNotice.value=data.deletionRequested?'Kontolöschung beantragt. Dein Konto ist gesperrt. Deine Daten werden in der Regel in der folgenden Nacht endgültig gelöscht.':'Abgemeldet. Bitte melde dich erneut an.';}
 function resetGuestAfterPrivacy(){if(!account.value)switchToGuest();}
 function closeAll(){accountSettingsOpen.value=false;homeOpen.value=false;autonomyOpen.value=false;dialogOpen.value=false;reviewOpen.value=false;analysisOpen.value=false;navigatorOpen.value=false;transferOpen.value=false;algorithmOpen.value=false;workshopOpen.value=false;beginnerOpen.value=false;independenceOpen.value=false;pllOpen.value=false;transferNotice.value='';ollOpen.value=false;f2lOpen.value=false;methodOpen.value=false;strategyOpen.value=false;labOpen.value=false;speedOpen.value=false;intuitionOpen.value=false;physicalOpen.value=false;personalCoachOpen.value=false;competitionOpen.value=false;duelOpen.value=false;}
 function openWorkshop(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;workshopOpen.value=true;}
 function openAlgorithm(lesson=''){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;algorithmOpen.value=true;algorithmLesson.value=typeof lesson==='string'?lesson:'';}
 function openAutonomy(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;autonomyOpen.value=true;}
 async function applyAutonomy(input){
  if(busy.value||offlineAccount.value)return false;busy.value=true;
  try{
   if(account.value){const data=await api('game/autonomy-training',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
   else{const next=autonomyTrainingAction(profile.value,input);if(!next)return false;profile.value={...profile.value,autonomyTraining:next};save();}
   return true;
  }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}
 }
 function openDialog(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;dialogOpen.value=true;}
 async function applyDialog(input){
  if(busy.value||offlineAccount.value)return false;busy.value=true;
  try{
   if(account.value){const data=await api('game/solution-dialog',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
   else{const next=solutionDialogAction(profile.value,input);if(!next)return false;profile.value={...profile.value,solutionDialog:next};save();}
   return true;
  }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}
 }
 function openReview(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;reviewOpen.value=true;}
 async function applyReview(input){
  if(busy.value||offlineAccount.value)return false;busy.value=true;
  try{
   if(account.value){const data=await api('game/review-training',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
   else{const next=reviewTrainingAction(profile.value,input);if(!next)return false;profile.value={...profile.value,reviewTraining:next};save();}
   return true;
  }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}
 }
 function openAnalysis(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;analysisOpen.value=true;}
 async function applyAnalysis(input){
  if(busy.value||offlineAccount.value)return false;busy.value=true;
  try{
   if(account.value){const data=await api('game/solution-analysis',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
   else{const next=solutionAnalysisAction(profile.value,input);if(!next)return false;profile.value={...profile.value,solutionAnalysis:next};save();}
   return true;
  }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}
 }
 function openNavigator(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;navigatorOpen.value=true;}
 async function applyNavigator(input){
  if(busy.value||offlineAccount.value)return false;busy.value=true;
  try{
   if(account.value){const data=await api('game/navigator',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
   else{const next=navigatorAction(profile.value.navigator,input);if(!next)return false;profile.value={...profile.value,navigator:next};save();}
   return true;
  }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}
 }
 function openTransfer(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;transferOpen.value=true;}
 async function applyTransfer(input){
  if(busy.value||offlineAccount.value)return false;busy.value=true;
  try{
   if(account.value){const data=await api('game/transfer-training',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
   else{const next=transferTrainingAction(profile.value,input);if(!next)return false;profile.value={...profile.value,transferTraining:next};save();}
   return true;
  }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}
 }
 async function applyAlgorithm(input){
  if(busy.value||offlineAccount.value)return false;busy.value=true;
  try{
   if(account.value){const data=await api('game/algorithm-training',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
   else{const next=algorithmTrainingAction(profile.value,input);if(!next)return false;profile.value={...profile.value,algorithmTraining:next};save();}
   return true;
  }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}
 }
 async function applyWorkshop(input){
  if(busy.value||offlineAccount.value)return false;busy.value=true;
  try{
   if(account.value){const data=await api('game/workshop',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
   else{const next=workshopAction(profile.value,input);if(!next)return false;profile.value={...profile.value,workshop:next};save();}
   return true;
  }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}
 }
 function openBeginner(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;beginnerOpen.value=true;}
 async function applyBeginner(input){
  if(busy.value||offlineAccount.value)return false;
  busy.value=true;
  try{
   if(account.value){const data=await api('game/beginner',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
   else{const next=beginnerAction(profile.value.beginner,input);if(!next)return false;profile.value={...profile.value,beginner:next};save();}
   return true;
  }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}
 }
 async function applyPlanner(input){
  if(busy.value||offlineAccount.value)return false;
  busy.value=true;
  try{
   if(account.value){const data=await api('game/planner',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
   else{const next=plannerAction(profile.value,input);if(!next)return false;profile.value={...profile.value,planner:next};save();}
   return true;
  }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}
 }
 async function launchPlanner(key=null){
  if(busy.value||offlineAccount.value)return;
  plannerNotice.value='';
  if(!plannerView(profile.value).prepared&&!await applyPlanner({kind:'prepare'})){plannerNotice.value='Der Tagesplan konnte nicht gespeichert werden. Bitte versuche es erneut.';return;}
  const today=plannerView(profile.value),task=key?today.tasks.find(t=>t.key===key):today.next;
  if(!task||task.completed){plannerNotice.value='Dein Tagesplan wurde aktualisiert. Wähle eine offene Aufgabe.';return;}
  const launch=taskLaunch(profile.value,task);
  if(!launch){plannerNotice.value='Diese Aufgabe ist derzeit nicht verfügbar.';return;}
  if(launch.route==='academy'){
   const k=launch.item.kind;
   const matching=mode.value===launch.item.id&&!recorded.value&&!!exercise.value&&(k==='understand'?quizActive.value:k==='learn'?!practice.value&&!quizActive.value:k==='practice'?practice.value:strictExam.value&&!examTrial.value);
   if(matching){resumeAcademy();return;}
   if(strictExam.value&&!recorded.value&&mode.value==='exam'){resumeAcademy();plannerNotice.value='Deine laufende Prüfung bleibt erhalten. Beende sie zuerst.';return;}
   startAdaptive(launch.item,true);return;
  }
  const actions={diagnostic:applyJourney,error:applyErrorTrainer,technique:applyTechnique,methods:applyMethods,f2l:applyF2L,oll:applyOLL,pll:applyPLL,independence:applyIndependence};
  const opens={diagnostic:openJourney,error:openErrorTrainer,technique:()=>openTechnique(techniqueTask(profile.value.technique.active?.taskId||task.target)?.lesson),methods:openMethods,f2l:openF2L,oll:openOLL,pll:openPLL,independence:openIndependence};
  if(launch.input&&!await actions[launch.route](launch.input)){plannerNotice.value='Die Übung konnte nicht gestartet werden. Dein Tagesplan bleibt erhalten.';return;}
  opens[launch.route]();
  if(launch.conflict)plannerNotice.value='Eine andere Übung ist noch offen. Sie wurde nicht überschrieben. Beende sie und kehre dann zum Tagesplan zurück.';
 }
 function openJourney(){if(busy.value)return;stop();closeAll();pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;journeyOpen.value=true;}
 function openPilot(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;techOpen.value=false;errorOpen.value=false;pilotOpen.value=true;}
 function openTechnique(id='basics'){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;errorOpen.value=false;techOpen.value=true;techLesson.value=required.some(l=>l.id===id)?id:'basics';}
 function openIndependence(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;independenceOpen.value=true;}
 async function applyIndependence(input){if(busy.value||offlineAccount.value)return false;busy.value=true;try{if(account.value){const data=await api('game/independence',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}else{const next=independenceAction(profile.value.independence,input);if(!next)return false;profile.value={...profile.value,independence:next};save();}return true;}catch(e){await recoverAction(e);return false;}finally{busy.value=false;}}
 function openPLL(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;pllOpen.value=true;}
 async function applyPLL(input){if(busy.value||offlineAccount.value)return false;busy.value=true;try{if(account.value){const data=await api('game/pll',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}else{const next=pllAction(profile.value.pll,input);if(!next)return false;profile.value={...profile.value,pll:next};save();}if(input.kind==='start')transferNotice.value='';return true;}catch(e){await recoverAction(e);return false;}finally{busy.value=false;}}
 function openOLL(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;ollOpen.value=true;}
 async function applyOLL(input){if(busy.value||offlineAccount.value)return false;busy.value=true;try{if(account.value){const data=await api('game/oll',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}else{const next=ollAction(profile.value.oll,input);if(!next)return false;profile.value={...profile.value,oll:next};save();}if(input.kind==='start')transferNotice.value='';return true;}catch(e){await recoverAction(e);return false;}finally{busy.value=false;}}
 function openF2L(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;f2lOpen.value=true;}
 async function applyF2L(input){if(busy.value||offlineAccount.value)return false;busy.value=true;try{if(account.value){const data=await api('game/f2l',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}else{const next=f2lAction(profile.value.f2l,input);if(!next)return false;profile.value={...profile.value,f2l:next};save();}return true;}catch(e){await recoverAction(e);return false;}finally{busy.value=false;}}
 async function startCFOP(){
  if(busy.value||offlineAccount.value)return;
  if(profile.value.f2l.active?.state==='Aktiv'){openF2L();return;}
  if(await applyF2L({kind:'start',source:'random',guided:true}))openF2L();
 }
 async function continueLastLayer(source){
  if(busy.value||offlineAccount.value)return;
  const from=source==='f2l'?profile.value.f2l.active:profile.value.oll.active;
  if(from?.state!=='Bestanden')return;
  const initial=source==='f2l'?f2lState(from):ollState(from);
  if(!initial||pllGoal(initial))return;
  const pll=ollGoal(initial),existing=pll?profile.value.pll.active:profile.value.oll.active;
  const open=pll?openPLL:openOLL,act=pll?applyPLL:applyOLL;
  if(existing?.state==='Aktiv'){
   open();transferNotice.value=existing.initial===initial?'Die übernommene Übung wurde fortgesetzt.':'Eine andere Übung ist noch aktiv. Beende sie und übernimm anschließend das gespeicherte '+(source==='f2l'?'F2L':'OLL')+'-Ergebnis.';return;
  }
  const ok=await act({kind:'start',source:'import',initial});
  open();transferNotice.value=ok?'Der exakte Würfelzustand aus '+(source==='f2l'?'F2L':'OLL')+' wurde übernommen.':'Die Übernahme konnte nicht gespeichert werden. Du kannst es erneut versuchen.';
 }
 function openMethods(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;methodOpen.value=true;}
 async function applyMethods(input){if(busy.value||offlineAccount.value)return false;busy.value=true;try{if(account.value){const data=await api('game/methods',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}else{const next=methodAction(profile.value.methods,input);if(!next)return false;profile.value={...profile.value,methods:next};save();}return true;}catch(e){await recoverAction(e);return false;}finally{busy.value=false;}}
 function openErrorTrainer(){if(busy.value)return;stop();closeAll();journeyOpen.value=true;pilotOpen.value=false;techOpen.value=false;errorOpen.value=true;}
 async function applyErrorTrainer(input){if(busy.value||offlineAccount.value)return false;busy.value=true;try{if(account.value){const data=await api('game/error-trainer',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}else{const next=errorTrainerAction(profile.value,input);if(!next)return false;profile.value={...profile.value,errorTrainer:next};save();}return true;}catch(e){await recoverAction(e);return false;}finally{busy.value=false;}}
 async function applyTechnique(input){if(busy.value||offlineAccount.value)return false;busy.value=true;try{if(account.value){const data=await api('game/technique',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}else{const next=techniqueAction(profile.value.technique,input);if(!next)return false;profile.value={...profile.value,technique:next};save();}return true;}catch(e){await recoverAction(e);return false;}finally{busy.value=false;}}
 async function applyBetaFeedback(input){if(busy.value||offlineAccount.value)return false;busy.value=true;try{if(account.value){const data=await api('game/beta-feedback',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}else{const next=betaAction(profile.value.beta,input);if(!next)return false;profile.value={...profile.value,beta:next};save();if(storageError.value)return false;}return true;}catch(e){await recoverAction(e);return false;}finally{busy.value=false;}}
 async function applyPilot(input){if(busy.value||offlineAccount.value)return false;busy.value=true;try{if(account.value){const data=await api('game/pilot',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}else{const next=pilotAction(profile.value.pilot,input,{mastery:profile.value.mastered.length});if(!next)return false;profile.value={...profile.value,pilot:next};save();}return true;}catch(e){await recoverAction(e);return false;}finally{busy.value=false;}}
 function resumeAcademy(){if(busy.value)return;stop();closeAll();journeyOpen.value=false;}
 function focusLearning(){const main=[...document.querySelectorAll(".shell main")].find(el=>el.getClientRects().length);if(main){main.setAttribute("tabindex","-1");main.focus();main.scrollIntoView({block:"start"});}}
 function showAdvanced(){advancedOpen.value=true;window.scrollTo({top:0,behavior:'smooth'});}
 async function applyJourney(input){
  if(busy.value||offlineAccount.value)return false;busy.value=true;try{
   if(account.value){const data=await api('game/journey',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
   else{const next=journeyAction(profile.value.journey,input);if(!next)return false;profile.value={...profile.value,journey:next};save();}
   return true;
  }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}
 }
 const strictExam=ref(false),examTrial=ref(false);
 const quiz=ref(null),duelOpen=ref(false),competitionOpen=ref(false),personalCoachOpen=ref(false),physicalOpen=ref(false),diagnosis=ref(null),memoryDrill=ref(false),learningClock=ref(Date.now());
 function openDuel(){if(busy.value)return;closeAll();journeyOpen.value=false;advancedOpen.value=true;stop();strategyOpen.value=false;labOpen.value=false;speedOpen.value=false;intuitionOpen.value=false;physicalOpen.value=false;personalCoachOpen.value=false;competitionOpen.value=false;duelOpen.value=true;}
 function openCompetition(){if(busy.value)return;closeAll();journeyOpen.value=false;advancedOpen.value=true;stop();strategyOpen.value=false;labOpen.value=false;speedOpen.value=false;intuitionOpen.value=false;physicalOpen.value=false;personalCoachOpen.value=false;duelOpen.value=false;competitionOpen.value=true;}
 function openPersonalCoach(){if(busy.value)return;closeAll();journeyOpen.value=false;advancedOpen.value=true;stop();strategyOpen.value=false;labOpen.value=false;speedOpen.value=false;intuitionOpen.value=false;physicalOpen.value=false;duelOpen.value=false;competitionOpen.value=false;personalCoachOpen.value=true;}
 function openPhysical(){if(busy.value)return;closeAll();journeyOpen.value=false;advancedOpen.value=true;stop();strategyOpen.value=false;labOpen.value=false;speedOpen.value=false;intuitionOpen.value=false;duelOpen.value=false;competitionOpen.value=false;personalCoachOpen.value=false;physicalOpen.value=true;}
 function openIntuition(){if(busy.value)return;closeAll();journeyOpen.value=false;advancedOpen.value=true;stop();strategyOpen.value=false;labOpen.value=false;speedOpen.value=false;physicalOpen.value=false;personalCoachOpen.value=false;duelOpen.value=false;competitionOpen.value=false;intuitionOpen.value=true;}
 function openSpeed(){if(busy.value)return;closeAll();journeyOpen.value=false;advancedOpen.value=true;stop();strategyOpen.value=false;labOpen.value=false;intuitionOpen.value=false;physicalOpen.value=false;personalCoachOpen.value=false;duelOpen.value=false;competitionOpen.value=false;speedOpen.value=true;}
 function openLab(){if(busy.value)return;closeAll();journeyOpen.value=false;advancedOpen.value=true;stop();strategyOpen.value=false;speedOpen.value=false;intuitionOpen.value=false;physicalOpen.value=false;personalCoachOpen.value=false;duelOpen.value=false;competitionOpen.value=false;labOpen.value=true;}
 function openStrategy(){if(busy.value)return;closeAll();journeyOpen.value=false;advancedOpen.value=true;stop();labOpen.value=false;speedOpen.value=false;intuitionOpen.value=false;physicalOpen.value=false;personalCoachOpen.value=false;duelOpen.value=false;competitionOpen.value=false;strategyOpen.value=true;}
 function closeStrategy(){strategyOpen.value=false;}
 async function applyStrategy(input){if(busy.value||offlineAccount.value)return false;busy.value=true;try{
  if(account.value){const data=await api('game/strategy',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
  else {const next=strategyAction(profile.value.strategy,input);if(!next)return false;profile.value={...profile.value,strategy:next};save();}
  return true;
 }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}}
 function closeLab(){labOpen.value=false;}
 async function applyLab(input){if(busy.value||offlineAccount.value)return false;busy.value=true;try{
  if(account.value){const data=await api('game/lab',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
  else {const next=labAction(profile.value.lab,input);if(!next)return false;profile.value={...profile.value,lab:next};save();}
  return true;
 }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}}
 function closeSpeed(){speedOpen.value=false;}
 async function applySpeed(input){if(busy.value||offlineAccount.value)return false;busy.value=true;try{
  if(account.value){const data=await api('game/speed',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
  else {const next=speedAction(profile.value.speed,input);if(!next)return false;profile.value={...profile.value,speed:next};save();}
  return true;
 }catch(e){await recoverAction(e);return false;}finally{busy.value=false;}}
 function closeIntuition(){intuitionOpen.value=false;}
 async function applyIntuition(input){if(busy.value||offlineAccount.value)return;busy.value=true;try{
  if(account.value){const data=await api('game/intuition',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
  else {const next=intuitionAction(profile.value.intuition,input);if(next){profile.value={...profile.value,intuition:next};save();}}
 }catch(e){await recoverAction(e);}finally{busy.value=false;}}
 function closePhysical(){physicalOpen.value=false;}
 function closePersonalCoach(){personalCoachOpen.value=false;}
 function closeCompetition(){competitionOpen.value=false;}
 function closeDuel(){duelOpen.value=false;}
 let scene,worker,req=0,timer,autoToken=0;
 const academyVisible=computed(()=>![accountSettingsOpen,homeOpen,journeyOpen,strategyOpen,labOpen,speedOpen,intuitionOpen,duelOpen,competitionOpen,personalCoachOpen,physicalOpen].some(r=>r.value));
 function ensureScene(){
  if(scene||!stage.value)return;
  scene=createScene(stage.value,pick);
  render();
  if(quizActive.value)showQuizPiece();
  else if(exercise.value&&mode.value!=='exam')scene.focus(exercise.value.focus);
 }
 watch(academyVisible,visible=>{if(visible)ensureScene();},{flush:'post'});

 const betaClosed=ref(false),authInvite=ref('');
 const accountEnabled=ref(false),account=ref(null),authOpen=ref(false),authMode=ref('login'),authBusy=ref(false),authMessage=ref(''),authEmail=ref(''),authName=ref(''),authPassword=ref(''),mailToken=ref(''),syncMessage=ref(''),offlineAccount=ref(false),remoteRevision=ref(0),remoteRunId=ref(null);
 watch(authOpen,open=>{if(!open)authInvite.value='';});
 let syncing=false;
 const online=computed(()=>!!account.value);
 const authTitle=computed(()=>({login:'Anmelden',register:'Konto erstellen',resend:'Bestätigungslink erneut senden',requestReset:'Passwort vergessen',confirm:'E-Mail bestätigen',reset:'Neues Passwort festlegen'}[authMode.value]));
 function setAuthMode(m){authMode.value=m;authMessage.value='';authPassword.value='';authInvite.value='';}
 function switchToGuest(){account.value=null;remoteRevision.value=0;remoteRunId.value=null;offlineAccount.value=false;profile.value=sanitizeProfile(readStorage(localStorage,PROFILE_KEY,null));if(!restore())resumeRecommended();}
 const localGuestSummary=computed(()=>account.value?guestSummary(sanitizeProfile(readStorage(localStorage,PROFILE_KEY,null))):null);
 function openHome(){if(busy.value)return;stop();closeAll();journeyOpen.value=false;pilotOpen.value=false;techOpen.value=false;errorOpen.value=false;advancedOpen.value=false;homeOpen.value=true;homeNotice.value='';}
 async function applyExperience(input){
  if(busy.value||authBusy.value||offlineAccount.value)return false;
  busy.value=true;homeNotice.value='';
  try{
   if(account.value){const data=await api('game/experience',{...input,revision:remoteRevision.value,actionId:crypto.randomUUID()});currentRemote(data);syncMessage.value='Online gespeichert';}
   else{const next=experienceAction(profile.value.experience,input);if(!next)return false;profile.value={...profile.value,experience:next};save();}
   return true;
  }catch(e){await recoverAction(e);homeNotice.value=errorText(e);return false;}finally{busy.value=false;}
 }
 async function launchHome(route){
  if(busy.value||authBusy.value||offlineAccount.value)return;
  if(route==='beginner')openBeginner();
  else if(route==='workshop')openWorkshop();
  else if(route==='competition')openCompetition();
  else if(route==='diagnostic'){
   if(!profile.value.journey.active&&!await applyJourney({kind:'start'})){homeNotice.value='Der Einstiegstest konnte nicht gestartet werden. Bitte erneut versuchen.';return;}
   openJourney();
  }
 }
 async function chooseEntry(focus){
  if(busy.value||authBusy.value||offlineAccount.value)return;
  if(profile.value.experience.focus!==focus&&!await applyExperience({kind:'choose',focus}))return;
  if(focus==='Anfangen')await launchHome('beginner');
  else if(focus==='Wettkampf')await launchHome('competition');
  else if(focus==='Vertiefen')await launchHome(profile.value.journey.active||(!profile.value.journey.latest&&!profile.value.completed.length)?'diagnostic':'workshop');
 }
 async function importGuestHistory(){
  const summary=localGuestSummary.value;
  if(!account.value||!hasGuestLearning(summary))return;
  if(await applyExperience({kind:'importGuest',summary}))homeNotice.value='Gast-Lernhistorie übernommen. Dein offizieller Kontofortschritt bleibt unverändert.';
 }
 function openAdvancedHome(){openJourney();showAdvanced();}
 function currentRemote(data){remoteRevision.value=data.revision;remoteRunId.value=data.run?.id||null;profile.value=sanitizeProfile(data.profile);}
 function hydrateRemote(data){
  currentRemote(data);offlineAccount.value=false;stop();req++;diagnosis.value=null;memoryDrill.value=false;
  const r=data.run;strictExam.value=!!r?.strictExam;examTrial.value=!!r?.examTrial;quiz.value=sanitizeQuiz(r?.quiz);if(!r){mode.value='free';exercise.value=null;recorded.value=false;plan.value=[];base.value=[];history.value=[];cube.value=createCube();render();return;}
  mode.value=r.mode;exercise.value=r.mode==='free'?null:createExercise(r.mode,r.variant,r.mode==='exam'?r.base:null);
  practice.value=r.practice;guided.value=r.mode!=='exam'&&r.guided;assisted.value=r.assisted;demoUsed.value=r.demoUsed;recorded.value=r.state==='Abgeschlossen';
  base.value=[...r.base];history.value=[...r.history];cube.value=Cube.fromString(r.facelets);started.value=r.startedAt;clock.value=Math.max(0,Math.floor(((r.finishedAt||Date.now())-r.startedAt)/1000));
  plan.value=[];total.value=0;done.value=0;calculating.value=false;render();
  if(!recorded.value){if(exercise.value){if(guided.value)coursePlan();if(quizActive.value)showQuizPiece();else if(mode.value!=='exam')scene?.focus(exercise.value.focus);}else if(!cube.value.isSolved())solveRequest();}
  if(recorded.value)message.value=demoUsed.value?'Demonstration abgeschlossen. Wiederhole die Übung selbst.':'Spielstand erfolgreich geladen.';
 }
 async function refreshAccount({startMissing=false}={}){
  if(syncing)return;syncing=true;
  try{
   const data=await api('account');accountEnabled.value=!!data.enabled;betaClosed.value=data.betaClosed===true;
   if(data.account){account.value=data.account;hydrateRemote(data);syncMessage.value='Online gespeichert';if(startMissing&&!data.run){const l=nextLesson(profile.value);await startRemote(l.id,profile.value.completed.includes(l.id));}}
   else if(account.value){switchToGuest();syncMessage.value='Bitte melde dich erneut an.';}
   else syncMessage.value=data.enabled?'Gastmodus – Anmeldung verfügbar':'Lokaler Gastmodus';
  }catch(e){if(account.value){offlineAccount.value=true;stop();}syncMessage.value=errorText(e);}
  finally{syncing=false;}
 }
 async function startRemote(id,independent=false,reset=false,understanding=false,trial=false){
  if(busy.value||offlineAccount.value)return;busy.value=true;
  try{const data=await api('game/start',{mode:id,practice:!!independent,understanding,examTrial:trial,difficulty:Number(difficulty.value),reset,revision:remoteRevision.value,actionId:crypto.randomUUID()});message.value='';hydrateRemote(data);syncMessage.value='Online gespeichert';}
  catch(e){syncMessage.value=errorText(e);stop();await refreshAccount();syncMessage.value=errorText(e);}
  finally{busy.value=false;}
 }
 async function remoteAction(kind,content={}){
  const data=await api('game/action',{kind,...content,runId:remoteRunId.value,revision:remoteRevision.value,actionId:crypto.randomUUID()});
  currentRemote(data);syncMessage.value='Online gespeichert';return data;
 }
 async function recoverAction(e){stop();syncMessage.value=errorText(e);await refreshAccount();syncMessage.value=errorText(e);}
 async function authSubmit(){
  if(authBusy.value||busy.value)return;authBusy.value=true;authMessage.value='';stop();
  try{
   const m=authMode.value;
   if(m==='login'){const data=await api('auth/login',{email:authEmail.value,password:authPassword.value});account.value=data.account;accountEnabled.value=true;betaClosed.value=data.betaClosed===true;authOpen.value=false;authPassword.value='';hydrateRemote(data);syncMessage.value='Online gespeichert';if(!data.run){const l=nextLesson(profile.value);await startRemote(l.id,profile.value.completed.includes(l.id));}if(hasGuestLearning(localGuestSummary.value)&&!profile.value.experience.guest){openHome();homeNotice.value='Dein Gaststand bleibt erhalten. Du kannst seine Lernhistorie freiwillig ins Konto übernehmen.';}}
   else if(m==='register'){await api('auth/register',{displayName:authName.value,email:authEmail.value,password:authPassword.value,...(betaClosed.value?{inviteCode:authInvite.value.trim()}: {})});authPassword.value='';authInvite.value='';authMode.value='login';authMessage.value='Wenn die Registrierung möglich ist, erhältst du eine Bestätigungs-E-Mail. Prüfe auch den Spam-Ordner.';}
   else if(m==='resend'){await api('auth/resend',{email:authEmail.value});authMode.value='login';authMessage.value='Wenn die Adresse registriert und unbestätigt ist, wird ein Link gesendet.';}
   else if(m==='requestReset'){await api('auth/request-reset',{email:authEmail.value});authMode.value='login';authMessage.value='Wenn die Adresse registriert ist, erhältst du einen Reset-Link.';}
   else if(m==='confirm'){await api('auth/confirm',{token:mailToken.value});mailToken.value='';authMode.value='login';authMessage.value='E-Mail bestätigt! Du kannst dich jetzt anmelden.';}
   else if(m==='reset'){await api('auth/reset',{token:mailToken.value,password:authPassword.value});mailToken.value='';authPassword.value='';authMode.value='login';authMessage.value='Passwort geändert. Bitte melde dich neu an.';if(account.value)switchToGuest();}
  }catch(e){authMessage.value=errorText(e);}
  finally{authBusy.value=false;}
 }
 async function logout(){if(busy.value||authBusy.value)return;authBusy.value=true;stop();
  try{await api('auth/logout',{});switchToGuest();authOpen.value=false;syncMessage.value='Abgemeldet – lokaler Gastmodus';}
  catch(e){syncMessage.value=errorText(e);}
  finally{authBusy.value=false;}
 }
 function readMailFragment(){const h=location.hash;const m=h.match(/^#(confirm|reset)=([a-f0-9]{64}\.[a-f0-9]{64})$/);if(m){historyReplace();mailToken.value=m[2];authMode.value=m[1];authOpen.value=true;}
  const invite=h.match(/^#invite=(v1\.\d{10,11}\.[A-Za-z0-9_-]{43})$/);if(invite){historyReplace();setAuthMode('register');authInvite.value=invite[1];authMessage.value='Dein Einladungscode ist eingetragen. Verwende die E-Mail-Adresse, an die deine Einladung ging.';authOpen.value=true;}}
 function historyReplace(){window.history.replaceState(null,'',location.pathname+location.search);}

 const solved=computed(()=>cube.value.isSolved()),goalReached=computed(()=>exercise.value?exercise.value.test(state.value):solved.value),next=computed(()=>plan.value[0]),hint=computed(()=>next.value?description(next.value):null),correct=computed(()=>stickerCorrect(state.value)),completeFaces=computed(()=>fullFaces(state.value)),progress=computed(()=>goalReached.value?100:total.value?Math.round(done.value/total.value*100):0),elapsed=computed(()=>String(Math.floor(clock.value/60)).padStart(2,'0')+':'+String(clock.value%60).padStart(2,'0'));
 const skillRows=computed(()=>required.map(l=>({...competence(profile.value,l.id,learningClock.value),title:l.title,unlocked:isUnlocked(l.id,profile.value)})));
 const adaptive=computed(()=>coachDashboard(profile.value,learningClock.value).tasks[0]);
 const skill=computed(()=>skillRows.value.find(l=>l.id===mode.value));
 const goalAssessment=computed(()=>exercise.value&&mode.value!=='exam'?assessGoal(state.value,mode.value):null);
 function observe(event){if(!account.value&&mode.value!=='free'&&!examTrial.value)profile.value=learningEvent(profile.value,mode.value,event);}
 function highlightPending(p){if(!p||busy.value||mode.value==='exam')return;scene?.setHint(null,p.position);scene?.focus(grid[p.indices[0]].face);}
 function startAdaptive(item=adaptive.value,fromJourney=false,keepHome=false){if(busy.value||!item||(!unlocked(item.id)&&item.kind!=='trial'))return;if(!keepHome)homeOpen.value=false;if(fromJourney)journeyOpen.value=false;profileOpen.value=false;closeDuel();closeCompetition();closePersonalCoach();closePhysical();closeIntuition();closeSpeed();closeLab();closeStrategy();const k=item.kind||(!completed.value.includes(item.id)?'learn':item.knowledge<3?'understand':'practice');startLesson(item.id,k==='practice'||k==='exam'||k==='trial',undefined,k==='understand',k==='trial');}
 const practicedPrefix=computed(()=>{const seq=exercise.value?.moves||[];let n=0;while(n<history.value.length&&n<seq.length&&history.value[n]===seq[n])n++;return n;});
 function toggleMemory(){if(!guided.value||!exercise.value||busy.value||quizActive.value)return;stop();memoryDrill.value=!memoryDrill.value;updateHint();}
 const explanation=computed(()=>next.value?explainMove(state.value,plan.value,mode.value):null);
 const quizActive=computed(()=>!!quiz.value&&quiz.value.index<QUIZ_COUNT);
 const question=computed(()=>quizActive.value&&exercise.value?questionFor(mode.value,exercise.value.variant,quiz.value.index):null);
 const quizResult=computed(()=>quizActive.value?quiz.value.results[quiz.value.index]||null:null);
 const quizEarned=computed(()=>quiz.value?.results.reduce((a,r)=>a+r.earned,0)||0);
 const availableKnowledgeXP=computed(()=>knowledgeKeys.filter(k=>k.startsWith(mode.value+':')&&!profile.value.knowledge.includes(k)).length*QUESTION_XP);
 const quizCorrect=computed(()=>quiz.value?.results.filter(r=>r.correct).length||0);
 const updateHint=()=>scene?.setHint(quizActive.value||memoryDrill.value?null:guided.value?next.value:null,quizActive.value?question.value?.position:guided.value&&!memoryDrill.value?explanation.value?.position:null);
 function showQuizPiece(){if(question.value)scene?.focus(grid[question.value.indices[0]].face);}
 async function chooseQuiz(choice){
  if(busy.value||offlineAccount.value||!quizActive.value||quizResult.value||!question.value)return;
  busy.value=true;
  try{
   if(account.value){const data=await remoteAction('quizAnswer',{index:quiz.value.index,choice});quiz.value=sanitizeQuiz(data.run.quiz);}
   else{const q=question.value,next=answerQuiz(quiz.value,mode.value,exercise.value.variant,choice,profile.value.knowledge.includes(q.key));if(!next)return;quiz.value=next;if(next.results.at(-1).earned)profile.value=recordKnowledge(profile.value,q.key);observe({kind:'quiz',key:q.key,variant:exercise.value.variant,correct:next.results.at(-1).correct,skipped:choice===null});}
   save();
  }catch(e){await recoverAction(e);}finally{busy.value=false;}
 }
 async function nextQuiz(){
  if(busy.value||offlineAccount.value||!quizActive.value||!quizResult.value)return;busy.value=true;
  try{if(account.value){const data=await remoteAction('quizNext',{index:quiz.value.index});quiz.value=sanitizeQuiz(data.run.quiz);}
   else quiz.value=advanceQuiz(quiz.value);
   updateHint();save();if(!quizActive.value)message.value='Verständnisfragen abgeschlossen: '+quizCorrect.value+' von 3 richtig · +'+quizEarned.value+' XP. Wende dein Wissen jetzt an!';
  }catch(e){await recoverAction(e);}finally{busy.value=false;}
 }
 function startUnderstanding(){startLesson(mode.value,false,undefined,true);}
 const currentExercise=computed(()=>exercise.value),completed=computed(()=>profile.value.completed),mastered=computed(()=>profile.value.mastered),xp=computed(()=>xpOf(profile.value)),level=computed(()=>levelOf(profile.value)),streak=computed(()=>streakOf(profile.value)),badges=computed(()=>[...badgeCatalog,...competenceBadges,...coachBadges,...longTermBadges,...intuitionBadges,...speedBadges,...labBadges,...strategyBadges,...techniqueBadges,...errorTrainerBadges,...methodBadges,...f2lBadges,...ollBadges,...pllBadges,...independenceBadges,...plannerBadges,...beginnerBadges,...workshopBadges,...algorithmBadges,...transferBadges,...navigatorBadges,...analysisBadges,...reviewBadges,...dialogBadges,...autonomyBadges].map(b=>({...b,unlocked:b.earned(profile.value)}))),recommended=computed(()=>nextLesson(profile.value));
 const unlocked=id=>isUnlocked(id,profile.value);
 const lessonState=id=>id==='exam'?(profile.value.longTerm?.exam?.passed?'Bestanden':profile.value.examPassed?'V13 bestanden':unlocked(id)?'Bereit':'Gesperrt'):skillRows.value.find(r=>r.id===id)?.stage===5?'Beherrscht':mastered.value.includes(id)?'Selbst gelöst':completed.value.includes(id)?'Gelernt':unlocked(id)?'Bereit':'Gesperrt';
 function save(){if(account.value)return;const settled=settlePlanner(profile.value);if(settled!==profile.value)profile.value=settled;const ok=writeStorage(localStorage,PROFILE_KEY,profile.value);const session=writeStorage(localStorage,SESSION_KEY,{version:2,strictExam:strictExam.value,examTrial:examTrial.value,quiz:quiz.value,mode:mode.value,variant:exercise.value?.variant??0,base:[...base.value],history:[...history.value],practice:practice.value,assisted:assisted.value,guided:guided.value,recorded:recorded.value,demoUsed:demoUsed.value,elapsed:clock.value,remaining:[...plan.value]});storageError.value=!(ok&&session);}
 function render(){state.value=cube.value.asString();scene?.render(state.value);updateHint();}
 function setPlan(moves,type){plan.value=moves;total.value=moves.length;done.value=0;solverType.value=type;calculating.value=false;updateHint();}
 function compact(moves){const out=[];const amount=m=>m.endsWith('2')?2:m.endsWith("'")?3:1;for(const m of moves){const last=out.at(-1);if(last?.[0]===m[0]){out.pop();const a=(amount(last)+amount(m))%4;if(a)out.push(m[0]+['','','2',"'"][a]);}else out.push(m);}return out;}
 function coursePlan(){if(!exercise.value||mode.value==='exam'||goalReached.value){setPlan([],'');return;}setPlan(compact([...inverseSeq(history.value),...exercise.value.moves]),'Lernfolge zum Zwischenziel');}
 function fallback(){setPlan(compact(inverseSeq([...base.value,...history.value])),'Geprüfter Rückweg');message.value='Der Rückweg führt sicher zum gelösten Würfel.';}
 function solveRequest(){const id=++req;plan.value=[];scene?.setHint(null);if(exercise.value){if(guided.value)coursePlan();return;}if(cube.value.isSolved()){setPlan([],'');return;}calculating.value=true;solverType.value='';ensureSolver();if(!worker){fallback();return;}worker.postMessage({id,state:state.value});}
 function stop(){auto.value=false;autoToken++;}
 function loadState(seq,id='free',ex=null,independent=false,understanding=false,strict=false,trial=false){stop();strictExam.value=strict;examTrial.value=trial;req++;diagnosis.value=null;memoryDrill.value=false;quiz.value=understanding?newQuiz():null;mode.value=id;exercise.value=ex;practice.value=independent;assisted.value=!independent;guided.value=!independent;recorded.value=false;demoUsed.value=false;cube.value=createCube(seq);base.value=[...seq];history.value=[];started.value=Date.now();clock.value=0;message.value='';plan.value=[];render();if(ex){if(guided.value)coursePlan();else setPlan([],'');if(quizActive.value)showQuizPiece();else if(id!=='exam')scene?.focus(ex.focus);}else solveRequest();save();}
 function abandonGuestExam(){if(!account.value&&strictExam.value&&mode.value==='exam'&&!recorded.value)profile.value=examEvent(profile.value,{kind:'abandon',trial:examTrial.value});}
 function begin(seq){if(busy.value||offlineAccount.value)return;if(account.value)return startRemote('free',true,seq.length===0);abandonGuestExam();loadState(seq,'free',null,true);}
 function startLesson(id,independent=false,variant,understanding=false,trial=false){const isExam=id==='exam';if(busy.value||offlineAccount.value||(!unlocked(id)&&!(isExam&&trial)))return;if(account.value)return startRemote(id,independent||isExam,false,understanding,trial);abandonGuestExam();if(isExam){independent=true;profile.value=examEvent(profile.value,{kind:'start',trial});}const v=variant??(isExam?0:selectVariant(profile.value,id,{independent,understanding}));let ex=createExercise(id,v);if(isExam)while(createCube(ex.startSeq).isSolved())ex=createExercise(id,0);loadState(ex.startSeq,id,ex,independent,understanding,isExam,trial);if(!trial)observe({kind:'start',variant:ex.variant});save();}
 function shuffle(){begin(scramble(Number(difficulty.value)));}
 function resumeRecommended(){startAdaptive(adaptive.value,false,true);}
 function restart(){if(busy.value||offlineAccount.value)return;if(mode.value==='exam')return startLesson('exam',true,undefined,false,examTrial.value);if(account.value)return startRemote(mode.value,practice.value,mode.value==='free',!!quiz.value);if(exercise.value){const ex=exercise.value;loadState(ex.startSeq,mode.value,ex,practice.value,!!quiz.value);observe({kind:'start',variant:ex.variant});save();}else begin([]);}
 function pick(f){selected.value=f;message.value=names[f]+' ausgewählt – nutze die Drehknöpfe oder die Tastatur.';}
 async function finish(){if(recorded.value||offlineAccount.value)return;
  if(account.value){busy.value=true;const old=xp.value;try{const data=await remoteAction('complete');recorded.value=data.run.state==='Abgeschlossen';const gained=xp.value-old;message.value=examTrial.value?'Probeprüfung bestanden – ohne XP oder Abschlussabzeichen.':demoUsed.value?'Demonstration abgeschlossen. Wiederhole die Übung selbst, um XP zu verdienen.':(practice.value&&!assisted.value&&exercise.value?'Selbstständig geschafft!':'Lernziel erreicht!')+(gained?' +'+gained+' XP':'');}catch(e){await recoverAction(e);}finally{busy.value=false;}return;}
  if(!exercise.value)return;recorded.value=true;if(mode.value==='exam'&&strictExam.value&&!assisted.value&&!demoUsed.value){profile.value=examEvent(profile.value,{kind:'complete',trial:examTrial.value,moves:history.value.length});if(examTrial.value){message.value='Probeprüfung bestanden – ohne XP oder Abschlussabzeichen.';save();return;}}if(demoUsed.value){message.value='Demonstration abgeschlossen. Wiederhole die Übung selbst, um XP zu verdienen.';save();return;}const old=xp.value;profile.value=recordAttempt(profile.value,{id:mode.value,success:true,independent:practice.value&&!assisted.value});observe({kind:'complete',variant:exercise.value.variant,independent:practice.value&&!assisted.value});const gained=xp.value-old;message.value=(practice.value&&!assisted.value?'Selbstständig geschafft!':'Lernziel erreicht!')+(gained?' +'+gained+' XP':' – gut wiederholt!');save();
 }
 async function turn(move,undo=false){if(undo&&mode.value==='exam')return;if(quizActive.value||busy.value||offlineAccount.value||!move||(exercise.value&&goalReached.value)||(account.value&&recorded.value))return;ensureScene();if(!scene)return;busy.value=true;const oldPlan=[...plan.value],expected=next.value;const hadPlan=!!expected;const previousExplanation=explanation.value,previousState=state.value;selected.value=move[0];req++;calculating.value=false;
  let remote=null;
  if(account.value){try{remote=await remoteAction(undo?'undo':'turn',undo?{}:{move});}catch(e){await recoverAction(e);busy.value=false;return;}}
  if(!account.value&&!undo&&exercise.value)profile.value=observedDirection(profile.value,{lesson:mode.value,variant:exercise.value.variant,history:history.value,move,guided:guided.value,practice:practice.value,demo:demoUsed.value});
  await scene.turn(move,speed.value==='slow'?680:speed.value==='fast'?230:430);
  const updated=Cube.fromString(state.value);updated.move(move);cube.value=updated;
  if(remote){cube.value=Cube.fromString(remote.run.facelets);history.value=[...remote.run.history];}else if(undo)history.value=history.value.slice(0,-1);else history.value=[...history.value,move];
  if(exercise.value&&!demoUsed.value){observe({kind:undo?'undo':'turn'});if(mode.value!=='exam')diagnosis.value=diagnoseTurn(previousState,cube.value.asString(),mode.value);}
  if(!undo&&hadPlan&&move===expected){plan.value=plan.value.slice(1);done.value++;message.value=memoryDrill.value?'Zug ausgeführt.':previousExplanation?.kind==='direct'?'Richtig! '+previousExplanation.name+' hat ihr Teilziel erreicht.':previousExplanation?.kind==='setup'?'Richtig! Der Stein ist für den nächsten Schritt vorbereitet.':'Richtig! Beobachte die neue Position.';}
  else {message.value=undo?'Zug rückgängig gemacht.':guided.value&&hadPlan&&!memoryDrill.value?'Anderer Zug als in der Lernfolge. Das ist nicht automatisch falsch; der Coach bietet einen sicheren Rückweg an.':'';plan.value=[];}
  render();busy.value=false;
  if(goalReached.value){plan.value=[];scene.setHint(null);calculating.value=false;stop();if(exercise.value||account.value)await finish();else message.value='Geschafft! Alle sechs Seiten sind gelöst.';}
  else if(exercise.value){if(guided.value&&(undo||move!==expected||!plan.value.length)){if(!undo&&oldPlan.length&&move!==expected)setPlan(compact([inverse(move),...oldPlan]),'Korrektur zum Lernziel');else coursePlan();}}
  else if(undo||!hadPlan||move!==expected||!plan.value.length)solveRequest();
  save();
 }
 function undo(){if(mode.value==='exam')return;if(history.value.length&&!busy.value&&(!exercise.value||!goalReached.value)){stop();turn(inverse(history.value.at(-1)),true);}}
 // On a phone the open mode menu would push the chosen mode far down.
 function closeModeMenu(e){if(e.target.closest('button')&&isNarrow()){advancedOpen.value=false;window.scrollTo(0,0);}}
 function execute(){if(next.value&&guided.value&&!memoryDrill.value&&mode.value!=='exam'){stop();scene?.focus(next.value[0]);turn(next.value);}}
 async function toggleAuto(){if(quizActive.value)return;if(auto.value){stop();return;}if(!next.value||busy.value||offlineAccount.value||mode.value==='exam'||memoryDrill.value)return;if(account.value){busy.value=true;try{const data=await remoteAction('demo');demoUsed.value=data.run.demoUsed;}catch(e){await recoverAction(e);return;}finally{busy.value=false;}}if(exercise.value)demoUsed.value=true;auto.value=true;const token=++autoToken;(async()=>{while(token===autoToken&&next.value&&!busy.value){scene?.focus(next.value[0]);await turn(next.value);await new Promise(r=>setTimeout(r,230));}if(token===autoToken)auto.value=false;})();}
 async function setGuided(v){if(quizActive.value||mode.value==='exam'||busy.value||offlineAccount.value)return;if(account.value){busy.value=true;try{const data=await remoteAction('hint',{enabled:v});assisted.value=data.run.assisted;}catch(e){await recoverAction(e);return;}finally{busy.value=false;}}if(v&&!guided.value)observe({kind:'hint'});if(v&&practice.value){assisted.value=true;message.value='Hinweis aktiviert. Diese Runde zählt als geführte Übung.';}guided.value=v;if(v&&exercise.value)coursePlan();updateHint();if(!v)stop();save();}
 function key(e){if(accountSettingsOpen.value||homeOpen.value||journeyOpen.value||strategyOpen.value||labOpen.value||speedOpen.value||intuitionOpen.value||duelOpen.value||competitionOpen.value||personalCoachOpen.value||physicalOpen.value||quizActive.value||help.value||profileOpen.value||authOpen.value||offlineAccount.value||['INPUT','SELECT','TEXTAREA'].includes(e.target?.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;const f=e.key.toUpperCase();if(faces.includes(f)&&!auto.value&&!busy.value){e.preventDefault();turn(f+(e.shiftKey?"'":""));}else if(e.key===' '&&guided.value){e.preventDefault();execute();}else if(e.key==='Backspace'){e.preventDefault();undo();}}
 function showFace(){if(next.value)scene?.focus(next.value[0]);}
 function showGoalFace(){if(exercise.value)scene?.focus(exercise.value.focus);}
 function restore(){const s=readStorage(localStorage,SESSION_KEY,null);const validSeq=q=>Array.isArray(q)&&q.length<=10000&&q.every(m=>typeof m==='string'&&/^[URFDLB](?:2|')?$/.test(m));if(!s||s.version!==2||!validSeq(s.base)||!validSeq(s.history)||!(s.mode==='free'||(lessonById(s.mode)&&(unlocked(s.mode)||(s.mode==='exam'&&s.examTrial===true&&s.strictExam===true)))))return false;
  try{const ex=s.mode==='free'?null:createExercise(s.mode,Number.isInteger(s.variant)?s.variant:0,s.mode==='exam'?s.base:null);if(ex&&ex.startSeq.join()!==s.base.join())return false;
  loadState(s.base,s.mode,ex,s.mode==='exam'||!!s.practice,false,!!s.strictExam,!!s.examTrial);quiz.value=s.mode!=='free'&&s.mode!=='exam'?sanitizeQuiz(s.quiz):null;if(quiz.value?.index<QUIZ_COUNT&&s.history.length)quiz.value=null;history.value=s.history;cube.value=createCube([...s.base,...s.history]);guided.value=s.mode!=='exam'&&!!s.guided;assisted.value=!!s.assisted||guided.value;recorded.value=!!s.recorded;demoUsed.value=!!s.demoUsed;clock.value=Number.isFinite(s.elapsed)?Math.max(0,Math.min(86400,s.elapsed)):0;started.value=Date.now()-clock.value*1000;render();if(ex){if(recorded.value)setPlan([],'');else if(guided.value&&validSeq(s.remaining)&&s.remaining.length){const validation=Cube.fromString(state.value);validation.move(s.remaining.join(' '));if(ex.test(validation.asString()))setPlan(s.remaining,'Fortgesetzte Lernfolge');else coursePlan();}else if(guided.value)coursePlan();else setPlan([],'');if(goalReached.value&&recorded.value)message.value=demoUsed.value?'Demonstration abgeschlossen. Wiederhole die Übung selbst.':'Lernziel bereits erreicht.';if(goalReached.value&&!recorded.value)finish();}else solveRequest();save();return true;}catch{return false;}
 }
 function ensureSolver(){
  if(worker)return;
  try{worker=new Worker(new URL('./solver.worker.js',import.meta.url),{type:'module'});worker.onmessage=({data})=>{if(data.id!==req||exercise.value)return;if(data.error){fallback();return;}const result=movesOf(data.solution);const short=compact(inverseSeq([...base.value,...history.value]));const check=Cube.fromString(state.value);if(short.length&&short.length<result.length&&short.length<=6){check.move(short.join(' '));if(check.isSolved()){setPlan(short,'Geprüfte Kurzlösung');return;}}setPlan(result,'Zustandsbasierter Solver');};worker.onerror=()=>{worker?.terminate();worker=null;if(calculating.value)fallback();};}catch(e){worker=null;}
 }
 onMounted(()=>{
  if(academyVisible.value)ensureScene();
  if(!restore())resumeRecommended();readMailFragment();refreshAccount({startMissing:true});timer=setInterval(()=>{learningClock.value=Date.now();if(!goalReached.value)clock.value=Math.floor((Date.now()-started.value)/1000);},1000);window.addEventListener('keydown',key);
 });onUnmounted(()=>{worker?.terminate();scene?.dispose();clearInterval(timer);window.removeEventListener('keydown',key);});
 return {betaClosed,authInvite,applyBetaFeedback,accountSettingsOpen,privacyNotice,openAccountSettings,updateAccount,privacySignOut,resetGuestAfterPrivacy,homeOpen,homeNotice,openHome,chooseEntry,launchHome,importGuestHistory,localGuestSummary,openAdvancedHome,focusLearning,autonomyOpen,openAutonomy,applyAutonomy,dialogOpen,openDialog,applyDialog,reviewOpen,openReview,applyReview,analysisOpen,openAnalysis,applyAnalysis,navigatorOpen,openNavigator,applyNavigator,transferOpen,openTransfer,applyTransfer,algorithmOpen,algorithmLesson,openAlgorithm,applyAlgorithm,workshopOpen,openWorkshop,applyWorkshop,beginnerOpen,openBeginner,applyBeginner,applyPlanner,launchPlanner,plannerNotice,independenceOpen,openIndependence,applyIndependence,pllOpen,openPLL,applyPLL,startCFOP,continueLastLayer,transferNotice,ollOpen,openOLL,applyOLL,f2lOpen,openF2L,applyF2L,methodOpen,openMethods,applyMethods,errorOpen,openErrorTrainer,applyErrorTrainer,techOpen,techLesson,openTechnique,applyTechnique,pilotOpen,openPilot,applyPilot,journeyOpen,advancedOpen,closeModeMenu,openJourney,resumeAcademy,showAdvanced,applyJourney, strategyOpen,openStrategy,closeStrategy,applyStrategy,state,labOpen,openLab,closeLab,applyLab,speedOpen,openSpeed,closeSpeed,applySpeed,intuitionOpen,openIntuition,closeIntuition,applyIntuition,strictExam,examTrial,physicalOpen,openPhysical,closePhysical,personalCoachOpen,openPersonalCoach,closePersonalCoach,learningClock,competitionOpen,openCompetition,closeCompetition,memoryDrill,practicedPrefix,toggleMemory,skillRows,skill,adaptive,goalAssessment,diagnosis,highlightPending,startAdaptive,STAGES,COMPETENCE_XP,duelOpen,openDuel,closeDuel,quiz,quizActive,question,quizResult,quizEarned,quizCorrect,availableKnowledgeXP,QUESTION_XP,knowledgeKeys,startUnderstanding,chooseQuiz,nextQuiz,showQuizPiece,accountEnabled,account,online,authOpen,authMode,authTitle,authBusy,authMessage,authEmail,authName,authPassword,mailToken,syncMessage,offlineAccount,recorded,finish,setAuthMode,authSubmit,logout,refreshAccount,stage,faces,colors,names,colorNames,lessons,required,netFaces,profile,profileOpen,practice,assisted,demoUsed,completed,mastered,xp,level,streak,badges,unlocked,lessonState,recommended,mode,currentExercise,history,busy,calculating,auto,guided,selected,help,difficulty,speed,message,solverType,solved,goalReached,next,hint,explanation,correct,completeFaces,progress,elapsed,plan,total,done,storageError,begin,shuffle,turn,undo,execute,toggleAuto,setGuided,showFace,showGoalFace,resetView:()=>scene?.resetView(),solveRequest,stop,startLesson,resumeRecommended,restart};
 },
 template:`
 <div class="shell"><template v-if="!betaClosed||account"><a class="skip-link" href="#learning-content" @click.prevent="focusLearning">Zum Lernbereich</a>
  <header class="topbar"><a class="brand" href="#" @click.prevent="openHome"><span class="logo"><i></i><i></i><i></i><i></i></span><span>cube<span class="brand-accent">academy</span><small>DER WÜRFELTRAINER</small></span></a><nav class="tabs" aria-label="Spielmodus"><button :class="{active:homeOpen}" @click="openHome">Start</button><button :class="{active:journeyOpen}" @click="openJourney">Lernreise</button><button :class="{active:!accountSettingsOpen&&!homeOpen&&!journeyOpen&&!strategyOpen&&!labOpen&&!speedOpen&&!intuitionOpen&&!duelOpen&&!competitionOpen&&!personalCoachOpen&&!physicalOpen&&mode!=='free'}" @click="resumeAcademy">Academy</button><button :class="{active:!accountSettingsOpen&&!homeOpen&&!journeyOpen&&!strategyOpen&&!labOpen&&!speedOpen&&!intuitionOpen&&!duelOpen&&!competitionOpen&&!personalCoachOpen&&!physicalOpen&&mode==='free'}" @click="resumeAcademy();if(mode!=='free')shuffle()">Freies Spiel</button><button class="journey-nav-more" :aria-expanded="advancedOpen" @click="advancedOpen=!advancedOpen">{{advancedOpen?'Weniger Modi':'Weitere Modi'}}</button></nav><div class="header-right"><button v-if="accountEnabled" class="btn account-button" :class="online?'outline':'primary'" :disabled="busy||authBusy" @click="online?openAccountSettings():(authOpen=true,setAuthMode('login'))">{{online?account.displayName:'Anmelden'}}</button><button class="btn outline account-settings-button" :class="{active:accountSettingsOpen}" :disabled="busy||authBusy" @click="openAccountSettings">Konto &amp; Datenschutz</button><button class="profile-button" @click="profileOpen=true"><span>✦</span> Level {{level}} · {{xp}} XP</button><button class="help-btn" @click="help=true" :disabled="mode==='exam'&&!recorded" aria-label="Anleitung"><span>?</span></button></div></header>
  <nav v-if="advancedOpen" class="extra-navigation" aria-label="Weitere Spielmodi"><div @click="closeModeMenu" class="extra-nav-inner"><button class="btn outline" :class="{active:journeyOpen&&workshopOpen}" @click="openWorkshop">Lernwerkstatt</button><button class="btn outline" :class="{active:journeyOpen&&algorithmOpen}" @click="openAlgorithm()">Algorithmustraining</button><button class="btn outline" :class="{active:journeyOpen&&autonomyOpen}" @click="openAutonomy">Adaptive Selbstständigkeit</button><button class="btn outline" :class="{active:journeyOpen&&dialogOpen}" @click="openDialog">Lösungsdialog</button><button class="btn outline" :class="{active:journeyOpen&&reviewOpen}" @click="openReview">Wiederholungstraining</button><button class="btn outline" :class="{active:journeyOpen&&analysisOpen}" @click="openAnalysis">Lösungsanalyse</button><button class="btn outline" :class="{active:journeyOpen&&navigatorOpen}" @click="openNavigator">Lösungsnavigator</button><button class="btn outline" :class="{active:journeyOpen&&transferOpen}" @click="openTransfer">Transfertraining</button><button class="btn outline" :class="{active:journeyOpen&&independenceOpen}" @click="openIndependence">Selbstständig lösen</button><button class="btn outline" :class="{active:journeyOpen&&pllOpen}" @click="openPLL">PLL-Coach</button><button class="btn outline" :class="{active:journeyOpen&&ollOpen}" @click="openOLL">OLL-Coach</button><button class="btn outline" :class="{active:journeyOpen&&f2lOpen}" @click="openF2L">F2L-Coach</button><button class="btn outline" :class="{active:journeyOpen&&methodOpen}" @click="openMethods">Lernmethoden</button><button class="btn outline" :class="{active:journeyOpen&&errorOpen}" @click="openErrorTrainer">Fehlertrainer</button><button class="btn outline" :class="{active:journeyOpen&&techOpen}" @click="openTechnique()">Techniklabor</button><button class="btn outline" :class="{active:physicalOpen}" @click="openPhysical">Echter Würfel</button><button class="btn outline" :class="{active:intuitionOpen}" @click="openIntuition">Denkmodus</button><button class="btn outline" :class="{active:speedOpen}" @click="openSpeed">Speedcubing</button><button class="btn outline" :class="{active:strategyOpen}" @click="openStrategy">Strategie</button><button class="btn outline" :class="{active:labOpen}" @click="openLab">Labor</button><button class="btn outline" :class="{active:personalCoachOpen}" @click="openPersonalCoach">Lerncoach</button><button class="btn outline" :class="{active:duelOpen}" @click="openDuel">Duell</button><button class="btn outline" :class="{active:competitionOpen}" @click="openCompetition">Wettkampf</button></div></nav>
  <div v-if="plannerNotice" class="sync-banner planner-notice" role="status"><span>{{plannerNotice}}</span><button class="btn subtle" @click="plannerNotice=''">Schließen</button></div>
  <ProductHomeView v-if="homeOpen" :profile="profile" :account="account" :account-enabled="accountEnabled" :beta-closed="betaClosed" :now="learningClock" :busy="busy||authBusy" :offline="offlineAccount" :storage-error="storageError" :sync-message="syncMessage" :notice="homeNotice" :guest-summary="localGuestSummary" @entry="chooseEntry" @recommend="launchHome" @journey="openJourney" @resume="resumeAcademy" @physical="openPhysical" @login="authOpen=true;setAuthMode('register')" @import-guest="importGuestHistory" @reconnect="refreshAccount({startMissing:true})" @advanced="openAdvancedHome" @account-settings="openAccountSettings" @beta="openPilot" />
  <AccountPrivacyView v-if="accountSettingsOpen" :account="account" :account-enabled="accountEnabled" :offline="offlineAccount" :notice="privacyNotice" @back="openHome" @login="authOpen=true;setAuthMode('login')" @updated="updateAccount" @signed-out="privacySignOut" @guest-cleared="resetGuestAfterPrivacy"/>
  <AutonomyTrainingView v-if="journeyOpen&&autonomyOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :action="applyAutonomy" @back="openJourney" @dialog="openDialog" @review="openReview" @reconnect="refreshAccount({startMissing:true})"/>
  <SolutionDialogView @autonomy="openAutonomy" v-if="journeyOpen&&dialogOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :action="applyDialog" @back="openJourney" @review="openReview" @navigator="openNavigator" @reconnect="refreshAccount({startMissing:true})"/>
  <ReviewTrainingView @dialog="openDialog" v-if="journeyOpen&&reviewOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :now="learningClock" :action="applyReview" @back="openJourney" @navigator="openNavigator" @analysis="openAnalysis" @reconnect="refreshAccount({startMissing:true})"/>
  <SolutionAnalysisView @review="openReview" v-if="journeyOpen&&analysisOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :action="applyAnalysis" @back="openJourney" @navigator="openNavigator" @reconnect="refreshAccount({startMissing:true})"/>
  <NavigatorView v-if="journeyOpen&&navigatorOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :action="applyNavigator" @analysis="openAnalysis" @back="openJourney" @transfer="openTransfer" @reconnect="refreshAccount({startMissing:true})"/>
  <TransferTrainingView v-if="journeyOpen&&transferOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :now="learningClock" :action="applyTransfer" @back="openJourney" @navigator="openNavigator" @algorithm="openAlgorithm()" @workshop="openWorkshop" @reconnect="refreshAccount({startMissing:true})"/>
  <AlgorithmTrainingView v-if="journeyOpen&&algorithmOpen" :preferred-lesson="algorithmLesson" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :now="learningClock" :action="applyAlgorithm" @transfer="openTransfer" @back="openJourney" @workshop="openWorkshop" @reconnect="refreshAccount({startMissing:true})"/>
  <WorkshopView v-if="journeyOpen&&workshopOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :now="learningClock" :action="applyWorkshop" @transfer="openTransfer" @algorithm="openAlgorithm" @back="openJourney" @beginner="openBeginner" @reconnect="refreshAccount({startMissing:true})"/>
  <BeginnerPathView v-if="journeyOpen&&beginnerOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :action="applyBeginner" @back="openJourney" @academy="resumeAcademy" @reconnect="refreshAccount({startMissing:true})"/>
  <PilotView v-if="journeyOpen&&pilotOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :action="applyPilot" :beta-action="applyBetaFeedback" :beta-closed="betaClosed" @back="openJourney" @academy="resumeAcademy"/>
  <TechniqueView v-if="journeyOpen&&techOpen" :initial-lesson="techLesson" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :action="applyTechnique" @back="openJourney" @academy="resumeAcademy"/>
  <ErrorTrainerView v-if="journeyOpen&&errorOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :action="applyErrorTrainer" @back="openJourney" @technique="openTechnique"/>
  <IndependenceView v-if="journeyOpen&&independenceOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :action="applyIndependence" @back="openJourney"/>
  <PLLView v-if="journeyOpen&&pllOpen" :profile="profile" :account="account" :academy-state="state" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :transfer-notice="transferNotice" :action="applyPLL" @back="openJourney" @academy="resumeAcademy" @f2l="openF2L" @oll="openOLL"/>
  <OLLView v-if="journeyOpen&&ollOpen" :profile="profile" :account="account" :academy-state="state" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :transfer-notice="transferNotice" :action="applyOLL" @back="openJourney" @academy="resumeAcademy" @f2l="openF2L" @pll="continueLastLayer('oll')"/>
  <F2LView v-if="journeyOpen&&f2lOpen" :profile="profile" :account="account" :academy-state="state" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :action="applyF2L" @back="openJourney" @academy="resumeAcademy" @oll="continueLastLayer('f2l')"/>
  <MethodView v-if="journeyOpen&&methodOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :storage-error="storageError" :action="applyMethods" @back="openJourney" @academy="resumeAcademy"/>
  <JourneyView @autonomy="openAutonomy" @dialog="openDialog" @review="openReview" v-if="journeyOpen&&!autonomyOpen&&!dialogOpen&&!reviewOpen&&!analysisOpen&&!navigatorOpen&&!transferOpen&&!algorithmOpen&&!workshopOpen&&!beginnerOpen&&!pilotOpen&&!techOpen&&!errorOpen&&!methodOpen&&!f2lOpen&&!ollOpen&&!pllOpen&&!independenceOpen" @analysis="openAnalysis" @navigator="openNavigator" @transfer="openTransfer" @algorithm="openAlgorithm" @workshop="openWorkshop" @beginner="openBeginner" @independence="openIndependence" @cfop="startCFOP" @pll="openPLL" @oll="openOLL" @f2l="openF2L" @methods="openMethods" @error-trainer="openErrorTrainer" @technique="openTechnique" @pilot="openPilot" :profile="profile" :account="account" :now="learningClock" :busy="busy" :offline="offlineAccount" :action="applyJourney" :planner-action="applyPlanner" @plan-launch="launchPlanner" :has-run="!!currentExercise" :sync-message="syncMessage" :storage-error="storageError" @start="item=>startAdaptive(item,true)" @resume="resumeAcademy" @coach="openPersonalCoach" @physical="openPhysical" @advanced="showAdvanced" @reconnect="refreshAccount({startMissing:true})"/>
  <DuelView v-if="duelOpen" :account="account" :account-enabled="accountEnabled" :modal-open="authOpen||profileOpen||help" @login="authOpen=true;setAuthMode('login')" @academy="closeDuel"/>
  <CompetitionView v-if="competitionOpen" :account="account" :account-enabled="accountEnabled" :modal-open="authOpen||profileOpen||help" @login="authOpen=true;setAuthMode('login')" @academy="closeCompetition"/>
  <PersonalCoachView v-if="personalCoachOpen" :profile="profile" :account="account" :now="learningClock" :busy="busy" :offline="offlineAccount" @start="startAdaptive" @academy="closePersonalCoach" @intuition="openIntuition" @speed="openSpeed" @lab="openLab" @strategy="openStrategy"/>
  <StrategyView v-if="strategyOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :action="applyStrategy" :academy-state="state" @academy="closeStrategy"/>
  <LabView v-if="labOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :action="applyLab" @academy="closeLab"/>
  <SpeedView v-if="speedOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" :action="applySpeed" @academy="closeSpeed"/>
  <IntuitionView v-if="intuitionOpen" :profile="profile" :account="account" :busy="busy" :offline="offlineAccount" @action="applyIntuition" @academy="closeIntuition"/>
  <PhysicalView v-if="physicalOpen" :account="account" :account-enabled="accountEnabled" @academy="closePhysical" @login="authOpen=true;setAuthMode('login')"/>
  <main id="learning-content" v-show="!accountSettingsOpen&&!homeOpen&&!journeyOpen&&!strategyOpen&&!labOpen&&!speedOpen&&!intuitionOpen&&!duelOpen&&!competitionOpen&&!personalCoachOpen&&!physicalOpen">
   <div class="intro"><div><div class="kicker"><span class="live-dot"></span> DEIN PERSÖNLICHER LERNPFAD</div><h1>Lerne den Würfel.</h1><p>Schritt für Schritt. Ohne Zeitdruck.</p></div><div class="top-actions" v-if="mode==='free'"><label class="select-label">Mischung <select v-model="difficulty" aria-label="Schwierigkeit"><option value="5">Einfach</option><option value="12">Normal</option><option value="25">Schwer</option></select></label><button class="btn primary" @click="shuffle" :disabled="busy">⤨ &nbsp; Neu mischen</button></div></div><WhyMode v-if="mode!=='exam'" :mode="mode==='free'?'free':'academy'"/>
   <div v-if="syncMessage" class="sync-banner" :class="{warning:offlineAccount}"><span>{{syncMessage}}</span><button v-if="offlineAccount" class="btn outline" @click="refreshAccount({startMissing:true})">Neu verbinden</button><button v-if="online" class="btn subtle" :disabled="busy||authBusy" @click="logout">Abmelden</button></div><div class="learning-strip"><div><strong>Level {{level}}</strong><span>{{xp}} XP gesammelt</span></div><div class="level-meter"><span :style="{width:(xp%100)+'%'}"></span></div><div><strong>{{skillRows.filter(r=>r.stage===5).length}} / {{required.length}}</strong><span>Kompetenzen nachgewiesen</span></div><div><strong>{{streak}} {{streak===1?'Tag':'Tage'}}</strong><span>Lernserie</span></div><button class="btn subtle" @click="openPersonalCoach">Mein Lerncoach</button><button class="btn outline" @click="openIntuition">Denkmodus</button></div><div class="workspace">
    <aside class="left panel">
     <div class="section-top"><span class="eyebrow">DEIN TRAINING</span><span class="pill">{{completed.length}} / {{required.length}}</span></div>
     <h2>Dein Lernpfad</h2>
     <section class="adaptive-card"><span class="eyebrow">EMPFEHLUNG DEINES COACHS</span><strong>{{adaptive.title}}</strong><p>{{adaptive.reason}}</p><button class="btn primary full" :disabled="busy||offlineAccount" @click="startAdaptive()">{{adaptive.kind==='understand'?'Verständnis testen':adaptive.kind==='practice'?'Adaptive Übung starten':adaptive.kind==='exam'?'Abschlussprüfung starten':'Technik kennenlernen'}}</button></section>
     <div class="lesson-list">
      <button v-for="(ex,i) in lessons" :key="ex.id" class="lesson" :class="{chosen:mode===ex.id, locked:!unlocked(ex.id)}" :disabled="busy||!unlocked(ex.id)" @click="startLesson(ex.id)"><span class="lesson-icon" :class="{mastered:mastered.includes(ex.id)}">{{mastered.includes(ex.id)||ex.id==='exam'&&profile.examPassed?'★':completed.includes(ex.id)?'✓':!unlocked(ex.id)?'🔒':i+1}}</span><span><strong>{{ex.title}}</strong><small>{{lessonState(ex.id)}}<template v-if="ex.id!=='exam'&&skillRows[i]?.stage"> · {{skillRows[i].stage}}/5</template></small></span><span class="chev">›</span></button>
      <button class="lesson free" :class="{chosen:mode==='free'}" @click="shuffle" :disabled="busy"><span class="lesson-icon">⤨</span><span><strong>Beliebiger Würfel</strong><small>Individuell gemischt</small></span><span class="chev">›</span></button>
     </div>
     <div class="left-note" v-if="mode==='free'"><span class="eyebrow">DAS PRINZIP</span><p>Die Mittelfarben bleiben fest. Sie bestimmen, welche Farbe auf jede Seite gehört.</p><div class="color-row"><i v-for="f in faces" :key="f" :style="{background:colors[f]}"></i></div></div>
     <div class="guide-mini" v-if="mode==='free'"><strong>Bedienung</strong><p>Ziehe den Würfel, um ihn von allen Seiten zu sehen. Tippe auf eine Fläche, um sie auszuwählen.</p></div>
    </aside>
    <section class="center">
     <section v-if="currentExercise" class="lesson-goal panel"><div class="goal-main"><span class="eyebrow">{{mode==='exam'?(examTrial?'PROBEPRÜFUNG':'ABSCHLUSSPRÜFUNG'):quiz?'VERSTEHEN & ANWENDEN':practice?'SELBSTSTÄNDIG ÜBEN':'LERNEN & NACHMACHEN'}}</span><h2>{{mode==='exam'&&examTrial?'Probeprüfung':currentExercise.title}}</h2><p class="goal-lead">{{currentExercise.goal}}</p><div v-if="skill&&mode!=='exam'" class="skill-mini"><span>Kompetenz: {{skill.label}}</span><span>{{skill.stage}}/5</span><div class="skill-steps"><i v-for="n in 5" :key="n" :class="{reached:n<=skill.stage}"></i></div></div><template v-if="mode!=='exam'"><WhyTechnique :id="currentExercise.id"/><details class="lesson-details"><summary>So gehst du vor</summary><p>{{currentExercise.text}}</p></details></template><div v-if="mode!=='exam'" class="lesson-switch"><button class="btn outline" :disabled="busy||quizActive" @click="openTechnique(mode)">Techniklabor</button><button class="btn" :class="!practice&&!quiz?'primary':'outline'" :disabled="busy" @click="startLesson(mode,false)">Lernen</button><button class="btn" :class="quiz?'primary':'outline'" :disabled="busy" @click="startUnderstanding">Verstehen</button><button class="btn" :class="practice?'primary':'outline'" :disabled="busy||!completed.includes(mode)" @click="startLesson(mode,true)">Selbst üben</button></div></div><div v-if="mode!=='exam'" class="target-card"><span class="eyebrow">DEIN ZIEL</span><div class="cube-net" aria-label="Beispiel-Zielzustand des Würfels"><div v-for="nf in netFaces" :key="nf.f" class="net-face" :style="{gridColumn:(nf.slot%4)+1,gridRow:Math.floor(nf.slot/4)+1}"><i v-for="n in 9" :key="n" :class="{mutedSticker:!currentExercise.indices.includes(nf.index*9+n-1)}" :style="{background:colors[currentExercise.target[nf.index*9+n-1]]}"></i></div></div><button class="text-btn" @click="showGoalFace">Zielebene ansehen ⌖</button></div></section>
     <div class="arena panel">
      <div class="arena-top"><div><span class="eyebrow">3 × 3 WÜRFEL</span><div class="arena-title">{{currentExercise?.title || 'Dein Spielfeld'}}</div></div><button class="icon-btn" title="Kamera zurücksetzen" aria-label="Kamera zurücksetzen" @click="resetView">⌖</button></div>
      <div class="stage dock-cube" ref="stage" aria-label="Interaktiver dreidimensionaler Würfel"></div>
      <div class="orbit-tip">↔ &nbsp; Ziehen zum Drehen · Scrollen zum Zoomen</div>
      <div v-if="goalReached" class="victory"><strong>✓ Geschafft!</strong><span>{{currentExercise?'Lernziel erreicht!':'Alle sechs Seiten sind gelöst.'}}</span><button v-if="online&&!recorded&&history.length" class="btn outline" :disabled="busy||offlineAccount" @click="finish">Erfolg speichern</button></div>
      <div class="arena-bottom"><div><span class="stat-caption">ZÜGE</span><strong>{{history.length}}</strong></div><div><span class="stat-caption">ZEIT</span><strong>{{elapsed}}</strong></div><div v-if="mode!=='exam'"><span class="stat-caption">GELÖSTE SEITEN</span><strong>{{completeFaces}}<small> / 6</small></strong></div><div v-if="mode!=='exam'" class="stat-last"><span class="stat-caption">RICHTIGE FELDER</span><strong>{{correct}}<small> / 54</small></strong></div></div>
     </div>
     <section v-if="guided&&!quizActive&&!memoryDrill&&next&&hint&&explanation&&!goalReached" class="panel mobile-next-coach" aria-label="Nächster Lernschritt"><div><span class="eyebrow">NÄCHSTER SCHRITT</span><strong>{{hint.title}} · {{hint.direction}}</strong><p>{{explanation.reason}}</p></div><button class="btn primary" :disabled="busy||calculating||auto||offlineAccount" @click="execute">Drehung ausführen</button></section>
     <section class="panel controls" :class="{quizControls:quizActive}">
       <div class="control-heading"><div><h2>Ebenen drehen</h2><p>Wähle eine Richtung. Die Mittelfarbe zeigt die Ebene an.</p></div><div class="control-actions"><button class="btn subtle" @click="undo" :disabled="mode==='exam'||quizActive||busy||offlineAccount||!history.length||(online&&recorded)||(currentExercise&&goalReached)">↶ Rückgängig</button><button class="btn subtle" @click="restart" :disabled="busy">{{mode==='exam'?'Neue Mischung':'↺ Neustart'}}</button></div></div>
       <TurnDock v-if="!goalReached||!history.length" :pad="!quizActive" :disabled="busy||auto||offlineAccount||(online&&recorded)||(!!currentExercise&&goalReached)" :highlight="!quizActive&&guided&&!memoryDrill?next:null" :next="guided&&!quizActive&&!memoryDrill&&!calculating&&next&&hint?next:null" :why="explanation?.reason" :note="quizActive?'Beantworte die Frage':'Wähle eine Drehung'" :can-undo="mode==='exam'||quizActive?null:!(busy||offlineAccount||!history.length||(online&&recorded)||(currentExercise&&goalReached))" @turn="turn" @next="execute" @undo="undo"/><div class="face-grid dock-alt"><div v-for="f in faces" :key="f" class="face" :class="{selected:selected===f, recommended:!quizActive&&guided&&!memoryDrill&&next?.[0]===f}"><div class="face-label"><i :style="{background:colors[f]}"></i><strong>{{f}}</strong><span>{{names[f]}}</span></div><div class="turn-buttons"><button v-for="s in ['',&quot;'&quot;,'2']" :key="s" :class="{recommended:!quizActive&&guided&&!memoryDrill&&next===f+s}" :title="f+s+' drehen'" :aria-label="names[f]+' '+(s==='2'?'180 Grad':s===''?'im Uhrzeigersinn':'gegen den Uhrzeigersinn')" @click="turn(f+s)"  :disabled="quizActive||busy||auto||offlineAccount||(online&&recorded)||(currentExercise&&goalReached)">{{s==='2'?'2×':s===''?'↻':'↺'}}</button></div></div></div>
       <p class="keyboard">Tastatur: <kbd>U</kbd> <kbd>R</kbd> <kbd>F</kbd> <kbd>D</kbd> <kbd>L</kbd> <kbd>B</kbd> · Shift für Gegenrichtung</p>
     </section>
    </section>
    <aside class="right panel">
     <div class="section-top"><span class="eyebrow">DEIN COACH</span><span class="coach-indicator"><i></i> {{online?'Online':'Lokal'}}</span></div><h2>{{quizActive?'Verständnismodus':goalReached?'Ziel erreicht!':memoryDrill?'Algorithmus aus dem Kopf':guided?'Dein nächster Schritt':mode==='exam'?'Abschlussprüfung':'Selbstständig lösen'}}</h2>
     <template v-if="quizActive&&question">
      <section class="quiz-panel" aria-label="Verständnisfrage">
       <div class="quiz-meta"><span>FRAGE {{quiz.index+1}} / 3</span><strong>{{quizResult?quizResult.earned?'+'+quizResult.earned+' XP':'0 XP':profile.knowledge.includes(question.key)?'Bereits belohnt':'+'+QUESTION_XP+' XP möglich'}}</strong></div>
       <div class="quiz-steps"><i v-for="i in 3" :key="i" :class="{active:i===quiz.index+1,done:i<=quiz.index}"></i></div>
       <h3>{{question.prompt}}</h3>
       <p v-if="question.instruction" class="quiz-instruction">{{question.instruction}}</p>
       <div class="quiz-net-wrap"><div class="cube-net quiz-net" aria-label="Markierter Stein auf dem aktuellen Würfel"><div v-for="nf in netFaces" :key="nf.f" class="net-face" :style="{gridColumn:(nf.slot%4)+1,gridRow:Math.floor(nf.slot/4)+1}"><i v-for="n in 9" :key="n" :class="{tracked:question.indices.includes(nf.index*9+n-1)}" :style="{background:colors[question.state[nf.index*9+n-1]]}"></i></div></div><button class="text-btn" @click="showQuizPiece">Markierten Stein am Würfel ansehen</button></div>
       <div class="quiz-options"><button v-for="(opt,i) in question.options" :key="opt.id" class="quiz-option" :class="{answer:quizResult&&opt.id===question.answer,wrong:quizResult&&quizResult.choice===opt.id&&!quizResult.correct}" :disabled="busy||!!quizResult||offlineAccount" @click="chooseQuiz(opt.id)"><span>{{'ABCD'[i]}}</span><strong>{{opt.label}}</strong><b v-if="quizResult&&opt.id===question.answer">✓</b><b v-else-if="quizResult&&quizResult.choice===opt.id">×</b></button></div>
       <div v-if="quizResult" class="quiz-feedback" :class="{good:quizResult.correct}" aria-live="polite"><strong>{{quizResult.correct?(quizResult.earned?'Richtig! +'+quizResult.earned+' XP':'Richtig! Bereits belohnt.'):quizResult.choice===null?'Lösung ansehen':'Noch nicht ganz – so funktioniert es.'}}</strong><p>{{question.explanation}}</p>
        <div v-if="question.afterState" class="quiz-net-wrap"><div class="cube-net quiz-net" aria-label="Stein nach der Drehung"><div v-for="nf in netFaces" :key="nf.f" class="net-face" :style="{gridColumn:(nf.slot%4)+1,gridRow:Math.floor(nf.slot/4)+1}"><i v-for="n in 9" :key="n" :class="{tracked:question.afterIndices.includes(nf.index*9+n-1)}" :style="{background:colors[question.afterState[nf.index*9+n-1]]}"></i></div></div><span class="muted">Position nach der Drehung</span></div>
        <button class="btn primary full" :disabled="busy||offlineAccount" @click="nextQuiz">{{quiz.index===2?'Jetzt am Würfel anwenden':'Nächste Frage'}}</button></div>
       <button v-else class="btn outline full" :disabled="busy||offlineAccount" @click="chooseQuiz(null)">Ich weiß es noch nicht</button>
       <p class="quiz-note">{{profile.knowledge.length}} von {{knowledgeKeys.length}} Wissenszielen erreicht. XP gibt es einmal pro Wissensziel.</p>
      </section>
     </template>
     <template v-else-if="goalReached&&currentExercise"><div class="coach-card waiting"><div class="success-symbol">★</div><h3>{{demoUsed?'Vorgemacht!':practice&&!assisted?'Selbstständig geschafft!':'Lernziel erreicht!'}}</h3><p>{{message}}</p></div><button v-if="demoUsed" class="btn primary full" @click="startLesson(mode,false)">Jetzt nachmachen</button><button v-else-if="mode!=='exam'&&!mastered.includes(mode)" class="btn primary full" @click="startLesson(mode,true)">Jetzt selbst üben</button><button v-if="mode!=='exam'&&!demoUsed" class="btn outline full" @click="resumeRecommended">Zum empfohlenen Schritt</button><button v-if="mode!=='exam'&&!demoUsed&&completed.includes(mode)" class="btn outline full" @click="startLesson(mode,true)">Neue selbstständige Variante</button><button class="btn outline full" @click="restart">Übung wiederholen</button></template>
     <template v-else-if="memoryDrill&&guided"><div class="coach-card waiting"><h3>Aus dem Kopf drehen</h3><p>Versuche die eingeprägte Zugfolge. Die nächste Drehrichtung bleibt verborgen.</p><div class="progress-label"><span>Originalfolge korrekt begonnen</span><strong>{{practicedPrefix}} / {{currentExercise.moves.length}}</strong></div><div class="progress-bar"><div :style="{width:practicedPrefix/currentExercise.moves.length*100+'%'}"></div></div><p v-if="history.length>practicedPrefix">Du bist von der eingeprägten Folge abgewichen. Andere Lösungswege können trotzdem gültig sein.</p><button class="btn outline full" @click="toggleMemory" :disabled="busy">Zugfolge wieder anzeigen</button><p class="muted">Diese Übung zählt als geführtes Training, nicht als Kompetenzprüfung.</p></div></template><template v-else-if="guided"><div v-if="quiz&&!quizActive" class="quiz-summary"><strong>Verstehen: {{quizCorrect}} / 3 richtig · +{{quizEarned}} XP</strong><span>Setze dein Wissen jetzt in die Praxis um.</span></div><button v-else-if="currentExercise&&mode!=='exam'" class="btn outline full understand-cta" @click="startUnderstanding" :disabled="busy">Verständnis testen{{availableKnowledgeXP?' · +'+availableKnowledgeXP+' XP möglich':''}}</button>
      <div class="progress-label"><span>Lösungsfortschritt</span><strong>{{progress}} %</strong></div><div class="progress-bar"><div :style="{width:progress+'%'}"></div></div><div class="progress-counter">{{done}} von {{total}} geführten Zügen</div>
      <div v-if="calculating" class="coach-card waiting"><span class="spinner"></span><strong>Berechne Lösungsweg …</strong><p>Der Würfelzustand wird analysiert.</p></div>
      <div v-else-if="hint" class="coach-card"><div class="hint-top"><span class="move-code" :style="{borderColor:colors[next[0]]}">{{next.replace("'",'′')}}</span><span class="hint-face"><i :style="{background:colors[next[0]]}"></i>{{colorNames[next[0]]}} · Ebene</span></div><div class="direction-graphic" :style="{color:colors[next[0]]}">{{next.endsWith('2')?'⟳':next.endsWith("'")?'↺':'↻'}}</div><h3>{{hint.title}}</h3><div class="direction">{{hint.direction}}</div><section v-if="explanation" class="why-step" aria-live="polite">
       <div class="why-step-title"><span>{{explanation.kind==='direct'?'STEIN ANS ZIEL BRINGEN':explanation.kind==='setup'?'DEN NÄCHSTEN SCHRITT VORBEREITEN':'STEIN BEWEGEN'}}</span></div>
       <h4>Warum genau diese Drehung?</h4><p>{{explanation.reason}}</p><p v-if="explanation.caution" class="coach-caution">{{explanation.caution}}</p><button class="btn primary full coach-execute" @click="execute" :disabled="busy||calculating||!next||auto||offlineAccount">Nächste Drehung ausführen</button>
       <div class="piece-path"><div><span class="piece-label">JETZT</span><strong>{{explanation.from}}</strong></div><b aria-hidden="true">→</b><div><span class="piece-label">NACH DEM ZUG</span><strong>{{explanation.to}}</strong></div></div>
       <div class="compare-nets"><div v-for="(snap,i) in [explanation.beforeState,explanation.afterState]" :key="i" class="compare-snap">
        <div class="cube-net coach-net" :aria-label="i?'Position nach der Drehung':'Position vor der Drehung'"><div v-for="nf in netFaces" :key="nf.f" class="net-face" :style="{gridColumn:(nf.slot%4)+1,gridRow:Math.floor(nf.slot/4)+1}"><i v-for="n in 9" :key="n" :class="{tracked:(i?explanation.toIndices:explanation.fromIndices).includes(nf.index*9+n-1)}" :style="{background:colors[snap[nf.index*9+n-1]]}"></i></div></div>
       </div></div>
       <p class="track-caption">Markierte Felder: {{explanation.name}}</p><p class="observation"><strong>Beobachte:</strong> {{explanation.stickerDetail}}.</p>
       <div class="learning-count"><span>Richtige Zielsteine</span><strong>{{explanation.beforeCount}} → {{explanation.afterCount}} / {{explanation.max}}</strong></div>
      </section>
      <p class="move-instruction">{{hint.detail}}</p><button class="text-btn" @click="showFace">Ebene frontal ansehen <span>⌖</span></button></div>
      <div v-else class="coach-card waiting"><div class="success-symbol">✓</div><h3>{{solved?'Würfel gelöst!':'Kein Zug nötig'}}</h3><p>{{solved?'Mische den Würfel für eine neue Runde.':'Berechne einen neuen Lösungsweg.'}}</p></div>
      <button v-if="!explanation" class="btn primary full" @click="execute" :disabled="busy||calculating||!next||auto||offlineAccount">Nächste Drehung ausführen</button>
      <button class="btn outline full" @click="toggleAuto" :disabled="(!auto&&(busy||calculating||!next))">{{auto?'Ⅱ  Automatik stoppen':currentExercise?'▷  Bewegungsfolge ansehen':'▷  Automatisch lösen'}}</button>
      <section v-if="currentExercise&&mode!=='exam'&&currentExercise.moves.length" class="algorithm-trainer"><div class="section-top"><span class="eyebrow">ALGORITHMUS-TRAINER</span><strong>{{practicedPrefix}}/{{currentExercise.moves.length}}</strong></div><div class="sequence-chips"><span v-for="(m,i) in currentExercise.moves" :key="i" :class="{rehearsed:i<practicedPrefix}">{{m.replace("'","′")}}</span></div><p class="muted">Präge dir die vollständige Folge ein. Wiederhole die Übung, bis du sie aus dem Kopf drehen kannst.</p><button class="btn outline full" @click="toggleMemory" :disabled="busy||auto">Folge ausblenden und üben</button></section>
      <div class="sequence" v-if="plan.length"><div class="section-top"><span class="eyebrow">KOMMENDE ZÜGE</span><span class="muted">{{plan.length}} übrig</span></div><div class="sequence-chips"><span v-for="(m,i) in plan" :key="i" :class="{current:i===0}">{{m.replace("'",'′')}}</span></div><small>{{solverType}}</small></div>
      <button v-if="mode==='free'" class="btn outline full" @click="setGuided(false)">Ohne Coach spielen</button><div class="speed-row"><label for="speed">Animation</label><select id="speed" v-model="speed"><option value="slow">Langsam</option><option value="normal">Normal</option><option value="fast">Schnell</option></select></div>
     </template>
     <template v-else><div class="coach-card waiting"><div class="direction-graphic">◇</div><h3>Jetzt bist du dran!</h3><p>{{mode==='exam'?'Löse den Würfel ohne Hinweise, Automatik und Rückgängig. Es gibt keine Zeitvorgabe.':currentExercise?currentExercise.goal:'Versuche, den Würfel selbstständig zu lösen.'}}</p></div><button v-if="mode!=='exam'" class="btn outline full" @click="setGuided(true)">Ich brauche einen Hinweis</button><p v-if="practice&&mode!=='exam'" class="muted">Mit einem Hinweis kannst du weiterlernen; diese Runde zählt nicht als selbstständig gelöst.</p></template>
     <section v-if="goalAssessment&&!quizActive&&!goalReached" class="diagnostic-card"><div class="section-top"><span class="eyebrow">ZIELSTEIN-ANALYSE</span><strong>{{goalAssessment.correct}} / {{goalAssessment.total}}</strong></div><div class="progress-bar"><div :style="{width:goalAssessment.correct/goalAssessment.total*100+'%'}"></div></div><template v-if="diagnosis"><h3>Was hat dein Zug verändert?</h3><p v-if="diagnosis.gained.length" class="diagnostic-good">✓ {{diagnosis.gained.length>3?diagnosis.gained.length+' Zielsteine':diagnosis.gained.map(p=>p.name).join(', ')}}: Teilziel erreicht.</p><p v-if="diagnosis.lost.length" class="diagnostic-neutral">{{diagnosis.lost.length>3?diagnosis.lost.length+' Zielsteine':diagnosis.lost.map(p=>p.name).join(', ')}}: vorübergehend nicht mehr richtig. Das kann zu einer korrekten Zugfolge gehören.</p><p v-if="!diagnosis.gained.length&&!diagnosis.lost.length">Kein Teilziel verändert. Eine Drehung kann spätere Schritte vorbereiten.</p></template><template v-if="guided&&!memoryDrill&&goalAssessment.pending.length"><p><strong>Noch offen:</strong> {{goalAssessment.pending[0].name}} · {{goalAssessment.pending[0].reason}}</p><small>{{goalAssessment.pending[0].where}} → Ziel: {{goalAssessment.pending[0].target}}</small><button class="text-btn" :disabled="busy" @click="highlightPending(goalAssessment.pending[0])">Zielstein am Würfel markieren</button></template><p v-else class="muted">Nur Rückmeldung zu erreichten Teilzielen, keine Drehungsvorgabe.</p></section>
     <div class="feedback" aria-live="polite" v-if="message">{{message}}</div>
    </aside>
   </div>
  </main>
  </template>
  <main v-else class="beta-access-page"><section class="panel beta-access-card"><div class="brand"><span class="logo"><i></i><i></i><i></i><i></i></span><span>cube<span class="brand-accent">academy</span><small>DER WÜRFELTRAINER</small></span></div><p class="product-kicker">CLOSED BETA · V43</p><h1>Dein erster gelöster Würfel wartet.</h1><p>Cube Academy befindet sich im geschlossenen Testbetrieb. Melde dich mit deinem freigegebenen Konto an oder erstelle mit deinem persönlichen Einladungscode ein Konto.</p><div class="beta-access-actions"><button class="btn primary" :disabled="authBusy" @click="authOpen=true;setAuthMode('login')">Anmelden</button><button class="btn outline" :disabled="authBusy" @click="authOpen=true;setAuthMode('register')">Einladung einlösen</button></div><p class="muted">Die Teilnahme an der Lernstatistik und persönliches Beta-Feedback sind freiwillig.</p></section></main>
  <footer class="site-footer"><span>© SPOO Group GmbH · Cube Academy · V44</span><nav aria-label="Rechtliches"><a href="/impressum.html">Impressum</a><a href="/datenschutz.html">Datenschutz</a><a href="/admin.html">Administration</a></nav><span class="footer-storage">{{betaClosed&&!online?'Geschlossener Testbetrieb':online?(offlineAccount?'Online-Verbindung unterbrochen':'Spielstand und Lernprofil in objyDB gespeichert'):(storageError?'Lokale Speicherung nicht verfügbar':'Lernstand auf diesem Gerät gespeichert · Gastmodus')}}</span></footer>
  <div v-if="authOpen" class="modal-backdrop" @click.self="!authBusy&&(authOpen=false)"><section class="modal panel auth-modal" role="dialog" aria-modal="true" :aria-label="authTitle"><div class="section-top"><h2>{{authTitle}}</h2><button class="icon-btn" :disabled="authBusy" @click="authOpen=false" aria-label="Schließen">×</button></div><p v-if="authMode==='login'||authMode==='register'">Speichere deinen Lernfortschritt zentral und lerne auf jedem Gerät weiter.</p><form class="auth-form" @submit.prevent="authSubmit"><label v-if="authMode==='register'">Anzeigename<input v-model.trim="authName" maxlength="60" minlength="2" required autocomplete="nickname" placeholder="Dein Spielername"></label><label v-if="['login','register','resend','requestReset'].includes(authMode)">E-Mail-Adresse<input type="email" v-model.trim="authEmail" maxlength="254" required autocomplete="email" placeholder="name@beispiel.de"></label><label v-if="['login','register','reset'].includes(authMode)">Passwort<input type="password" v-model="authPassword" :minlength="authMode==='login'?1:14" maxlength="256" required :autocomplete="authMode==='login'?'current-password':'new-password'" placeholder="Mindestens 14 Zeichen bei Registrierung"></label><label v-if="betaClosed&&authMode==='register'">Persönlicher Beta-Einladungscode<input type="password" v-model.trim="authInvite" maxlength="60" required autocomplete="off" spellcheck="false" placeholder="Code aus deiner Einladung"></label><p v-if="betaClosed&&authMode==='register'" class="muted">Nur freigegebene E-Mail-Adressen mit persönlichem Code können ein Konto erstellen.</p><p v-if="authMode==='confirm'">Bestätige die Registrierung mit deinem E-Mail-Link.</p><p v-if="authMode==='register'" class="muted">Informationen zur Datenverarbeitung: <a class="legal-inline-link" href="/datenschutz.html" target="_blank" rel="noopener noreferrer">Datenschutz</a>.</p><button class="btn primary full" :disabled="authBusy" type="submit">{{authBusy?'Bitte warten …':authTitle}}</button></form><div class="feedback" aria-live="polite" v-if="authMessage">{{authMessage}}</div><div class="auth-links"><button v-if="authMode!=='login'" class="text-btn" @click="setAuthMode('login')">Zur Anmeldung</button><button v-if="authMode==='login'" class="text-btn" @click="setAuthMode('register')">Noch kein Konto? Registrieren</button><button v-if="authMode==='login'" class="text-btn" @click="setAuthMode('requestReset')">Passwort vergessen?</button><button v-if="authMode==='login'" class="text-btn" @click="setAuthMode('resend')">Bestätigungs-E-Mail erneut senden</button></div></section></div>
  <div v-if="profileOpen&&(!betaClosed||account)" class="modal-backdrop" @click.self="profileOpen=false"><section class="modal panel profile-modal" role="dialog" aria-modal="true" aria-label="Mein Lernprofil"><div class="section-top"><h2>Dein Lernprofil</h2><button class="icon-btn" @click="profileOpen=false" aria-label="Schließen">×</button></div><div class="profile-stats"><div><strong>{{xp}}</strong><span>Erfahrungspunkte</span></div><div><strong>{{level}}</strong><span>Level</span></div><div><strong>{{streak}}</strong><span>Lerntage in Folge</span></div></div><section class="profile-adaptive"><div class="section-top"><h3>Dein nächstes Training</h3><span class="pill">{{skillRows.filter(r=>r.stage===5).length}} / 8 nachgewiesen</span></div><strong>{{adaptive.title}}</strong><p>{{adaptive.reason}}</p><button class="btn primary full" :disabled="busy||offlineAccount" @click="startAdaptive()">Empfehlung starten</button></section><h3>Deine Kompetenzen</h3><p class="muted">Fünf Stufen. Für „Beherrschen“ brauchst du alle drei Wissensziele und zwei verschiedene selbstständige Varianten. +{{COMPETENCE_XP}} XP pro nachgewiesener Technik.</p><div class="competence-list"><div v-for="r in skillRows" :key="r.id" class="competence-row"><div class="section-top"><strong>{{r.title}}</strong><span class="skill-status" :class="{verified:r.stage===5}">{{r.label}}</span></div><div class="skill-steps"><i v-for="n in 5" :key="n" :class="{reached:n<=r.stage}"></i></div><div class="competence-meta"><span>Wissen {{r.knowledge}}/3 · Varianten {{r.independent}}/2</span><span v-if="r.due" class="review-due">Wiederholung fällig</span><span v-else-if="r.dueAt">Wiederholen am {{new Date(r.dueAt).toLocaleDateString('de-DE')}}</span></div><div class="competence-meta"><span>{{r.attempts}} Starts · {{r.turns}} Züge · {{r.hints}} Hilfen · {{r.undos}} Rückgängig · {{r.quizMisses}} falsche / ausgelassene Antworten</span><button class="text-btn" :disabled="!r.unlocked||busy||offlineAccount" @click="startAdaptive(r)">{{r.unlocked?'Trainieren':'Gesperrt'}}</button></div></div></div><h3>Verstandene Wissensziele</h3><p>{{profile.knowledge.length}} / {{knowledgeKeys.length}} · {{profile.knowledge.length*QUESTION_XP}} Wissens-XP</p><div class="progress-bar"><div :style="{width:profile.knowledge.length/knowledgeKeys.length*100+'%'}"></div></div><h3>Deine Abzeichen</h3><div class="badge-grid"><div v-for="b in badges" :key="b.id" class="achievement" :class="{earned:b.unlocked}"><span>{{b.icon}}</span><strong>{{b.title}}</strong><small>{{b.desc}}</small><small>{{b.unlocked?'Freigeschaltet':'Noch nicht erreicht'}}</small></div></div><h3>Lernfortschritt</h3><p>{{completed.length}} von {{required.length}} Lektionen abgeschlossen · {{mastered.length}} mindestens einmal selbstständig gelöst</p><div class="progress-bar"><div :style="{width:(mastered.length/required.length*100)+'%'}"></div></div><p class="muted">30 XP für eine erstmals selbst nachgemachte oder geführte Lektion, weitere 70 XP für selbstständiges Lösen. 200 XP für die Abschlussprüfung. 10 zusätzliche XP pro erstmals richtig beantwortetem Wissensziel. Verständnisfragen zählen nicht als selbstständiges Lösen. Weitere 50 XP je nachgewiesener Kompetenz. Wiederholungen vergeben keine doppelten XP. Automatische Demonstrationen bringen keine XP.</p><button class="btn primary full" @click="profileOpen=false">Weiterlernen</button></section></div>
  <div v-if="help&&(!betaClosed||account)" class="modal-backdrop" @click.self="help=false"><section class="modal panel" role="dialog" aria-modal="true" aria-label="Anleitung"><div class="section-top"><h2>So funktioniert Cube Academy</h2><button class="icon-btn" @click="help=false" aria-label="Schließen">×</button></div><p>Die sechs Mittelfarben sind fest. Du drehst immer eine ganze Ebene und versuchst, alle Felder an ihrer richtigen Mitte auszurichten.</p><ol><li>Starte mit einer Übung oder mische einen Würfel.</li><li>Ziehe im Spielfeld, um die Perspektive zu ändern.</li><li>Der Coach markiert die nächste Ebene mit einem animierten Pfeil. Drehrichtungen gelten immer beim direkten Blick auf die gewählte Seite.</li><li>Führe den Zug automatisch oder über die Drehknöpfe aus. Fehler sind kein Problem: Der Coach berechnet neu.</li></ol><p><strong>Notation:</strong> U oben, R rechts, F vorne, D unten, L links, B hinten. Ein Strich bedeutet gegen den Uhrzeigersinn, 2 eine halbe Drehung.</p><button class="btn primary full" @click="help=false">Alles klar</button></section></div>
 </div>`
});
app.component('WhyMode',WhyMode).component('WhyTechnique',WhyTechnique).component('TurnDock',TurnDock);
app.mount('#app');
