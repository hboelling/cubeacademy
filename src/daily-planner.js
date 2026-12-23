/** A small, deterministic, UTC-day planner. The existing modules remain the
 * authority for evidence; the planner doesn't accept answers or reward XP. */
import {required,lessonById,isUnlocked} from './course.js';
import {journeyPlan} from './journey.js';
import {coachDashboard} from './personal-coach.js';
import {errorRows} from './error-trainer.js';
import {errorGroup} from './error-catalog.js';
import {recommendTechnique,techniqueTask} from './technique.js';
import {recommendMethod} from './methods.js';
import {methodLesson} from './method-catalog.js';
import {ollCases} from './oll-engine.js';
import {pllCases} from './pll-engine.js';
import {ollStats} from './oll-training.js';
import {pllStats} from './pll-training.js';
import {f2lStats} from './f2l-training.js';
import {independenceStats,PHASES} from './independence.js';
import {utcDay} from './coach-profile.js';

export const PLAN_HISTORY=60;
const DAY=86400000,MODES=['guided','solo'],TARGETS=[1,2,3],academyModes=['learn','understand','practice','exam'];
const count=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,1000000):0;
const time=n=>Number.isSafeInteger(n)&&n>0&&n<8640000000000000?n:0;
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s);
const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&utcDay(Date.parse(s+'T00:00:00Z'))===s;
const shiftDay=(d,n)=>utcDay(Date.parse(d+'T00:00:00Z')+n*DAY);
const phaseTitle=s=>s==='full'?'Vollständiger Würfel':PHASES.find(p=>p.id===s)?.title;
const reasonText={
 diagnostic:'Finde heraus, welche Grundlagen du schon verstehst.',
 resume:'Setze deine begonnene Übung fort; dein Würfelzustand bleibt erhalten.',
 foundation:'Diese Technik ist der nächste freigeschaltete Schritt deines Lernpfads.',
 understanding:'Festige dein Verständnis, bevor du weitere Algorithmen lernst.',
 review:'Deine Wiederholung ist fällig. Festige die Technik in einer weiteren Variante.',
 error:'Gespeicherte Fehler zeigen hier konkreten Übungsbedarf.',
 apply:'Übertrage dein Wissen auf einen echten Würfelzustand.',
 cfop:'Vertiefe die nächste CFOP-Technik, passend zu deinen bisherigen Erfolgen.',
 independent:'Trainiere mit weniger Unterstützung und überprüfe dein selbstständiges Können.',
 retain:'Halte bereits gelernte Techniken durch neue Übungen frisch.'
};
export const emptyPlanner=()=>({version:1,target:null,current:null,history:[],completedDays:0});
function descriptor(type,target,mode){
 if(type==='diagnostic'&&target==='intro'&&mode==='test')return {title:'Einstiegstest',module:'Lernreise',criteria:'Alle sechs Aufgaben beantworten.'};
 if(type==='academy'&&academyModes.includes(mode)){
  const l=lessonById(target);
  if(!l||((mode==='exam')!==(target==='exam')))return null;
  return {title:l.title,module:'Academy',criteria:mode==='learn'?'Die Technik tatsächlich abschließen.':mode==='understand'?'Mindestens eine Verständnisfrage richtig beantworten.':mode==='practice'?'Die Technik ohne Hilfe erfolgreich lösen.':'Die Abschlussprüfung ohne Hilfe bestehen.'};
 }
 if(type==='technique'&&mode==='predict'){
  const t=techniqueTask(target);return t?{title:lessonById(t.lesson).title+' · Steinvorhersage',module:'Techniklabor',criteria:'Die ausgewählte Vorhersage richtig beantworten.'}:null;
 }
 if(type==='error'&&mode==='solo'){
  const e=errorGroup(target);return e?{title:e.lessonTitle+' · '+e.title,module:'Fehlertrainer',criteria:'Die passende Aufgabe ohne Hinweis richtig beantworten.'}:null;
 }
 if(type==='methods'&&mode==='guided'){
  const m=methodLesson(target);return m?{title:m.title,module:'Methoden-Academy',criteria:'Das konkrete Würfelziel erreichen.'}:null;
 }
 if(type==='f2l'&&target==='pairs'&&MODES.includes(mode))return {title:'Kreuz und vier F2L-Paare',module:'F2L-Coach',criteria:mode==='solo'?'Einen gemischten Würfel ohne Coach bis zur zweiten Ebene lösen.':'Die ersten zwei Ebenen eines gemischten Würfels lösen.'};
 if(['oll','pll'].includes(type)&&MODES.includes(mode)){
  const bank=type==='oll'?ollCases():pllCases(),i=bank.findIndex(c=>c.id===target);if(i<0)return null;
  return {title:(type==='oll'?'Gelb orientieren':'Letzte Steine platzieren')+' · Muster '+(i+1),module:type.toUpperCase()+'-Coach',criteria:mode==='solo'?'Muster richtig erkennen und ohne Coach lösen.':'Das ausgewählte Muster vollständig lösen.'};
 }
 if(type==='independence'&&MODES.includes(mode)&&phaseTitle(target))return {title:phaseTitle(target),module:'Selbstständiges Lösen',criteria:mode==='solo'?'Das gewählte Ziel ohne Hilfen erreichen.':'Das gewählte Ziel im adaptiven Training erreichen.'};
 return null;
}
const keyOf=t=>[t.type,t.target,t.mode].join('|');
const family=t=>[t.type,t.target].join('|');
const tokenTypes=['diagnostic','methods','f2l','oll','pll','independence'];
function baselineValid(t,b){return tokenTypes.includes(t.type)?b===''||uuid(b):Number.isSafeInteger(b)&&b>=0&&b<=2000000;}
function cleanTask(raw,createdAt,day){
 if(!raw||!descriptor(raw.type,raw.target,raw.mode)||!Object.hasOwn(reasonText,raw.reason)||!baselineValid(raw,raw.baseline))return null;
 const completedAt=time(raw.completedAt);
 if(completedAt&&(completedAt<createdAt||utcDay(completedAt)!==day))return null;
 return {type:raw.type,target:raw.target,mode:raw.mode,reason:raw.reason,baseline:raw.baseline,completedAt};
}
function cleanCurrent(raw){
 if(!raw||!validDay(raw.day)||!time(raw.createdAt)||utcDay(raw.createdAt)!==raw.day||!Array.isArray(raw.tasks)||raw.tasks.length<1||raw.tasks.length>3)return null;
 const tasks=raw.tasks.map(t=>cleanTask(t,raw.createdAt,raw.day));
 if(tasks.some(t=>!t)||new Set(tasks.map(family)).size!==tasks.length)return null;
 const completedAt=tasks.every(t=>t.completedAt)?Math.max(...tasks.map(t=>t.completedAt)):0;
 return {day:raw.day,createdAt:raw.createdAt,tasks,completedAt};
}
export function cleanPlanner(raw){
 const p=emptyPlanner();if(raw?.version!==1)return p;
 p.target=TARGETS.includes(raw.target)?raw.target:null;p.current=cleanCurrent(raw.current);p.completedDays=count(raw.completedDays);
 const seen=new Set(p.current?[p.current.day]:[]);
 if(Array.isArray(raw.history))for(const h of raw.history.slice(0,PLAN_HISTORY)){
  if(!validDay(h?.day)||seen.has(h.day)||!TARGETS.includes(h.target)||!Number.isInteger(h.done)||h.done<0||h.done>h.target)continue;
  if(p.current&&h.day>=p.current.day)continue;
  seen.add(h.day);p.history.push({day:h.day,target:h.target,done:h.done});
 }
 p.history.sort((a,b)=>b.day.localeCompare(a.day));return p;
}
// All evidence comes from previously validated module transitions. A completed
// run ID must have the intended scope, case, and assistance level; imports,
// unrelated exercises, open attempts and a client's scores cannot satisfy it.
export function taskEvidence(profile,t){
 const a=profile[t.type]?.active;
 switch(t.type){
  case 'diagnostic':return uuid(profile.journey?.latest?.id)?profile.journey.latest.id:'';
  case 'academy':{const train=profile.training?.[t.target]||{};
   if(t.mode==='exam')return count(profile.longTerm?.exam?.passed);
   if(t.mode==='understand')return count(train.quizCorrect);
   if(t.mode==='practice')return count(train.reviews);
   return count(train.guided)+count(train.reviews);
  }
  case 'technique':return count(profile.technique?.items?.[t.target]?.correct);
  case 'error':return count(profile.errorTrainer?.items?.[t.target]?.correct);
  case 'methods':return a?.state==='Bestanden'&&a.lesson===t.target&&uuid(a.runId)?a.runId:'';
  case 'f2l':return a?.state==='Bestanden'&&a.source==='random'&&(t.mode==='guided'||!a.assisted)&&uuid(a.runId)?a.runId:'';
  case 'oll':case 'pll':return a?.state==='Bestanden'&&a.source!=='import'&&a.caseId===t.target&&(t.mode==='guided'||!a.assisted&&a.recognition?.correct===true)&&uuid(a.runId)?a.runId:'';
  case 'independence':return a?.state==='Bestanden'&&a.scope===t.target&&(t.mode==='guided'||a.mode==='solo')&&uuid(a.runId)?a.runId:'';
  default:return null;
 }
}
const changed=(baseline,actual)=>typeof baseline==='number'?typeof actual==='number'&&actual>baseline:uuid(actual)&&actual!==baseline;
function moduleActive(profile,type){
 const a=profile[type]?.active;
 if(type==='error'){const active=profile.errorTrainer?.active;return active&&active.choice===undefined?active:null;}
 if(type==='technique')return a&&a.choice===undefined?a:null;
 return a?.state==='Aktiv'?a:null;
}
// One launch definition shared by the planner/parent UI and tests. Existing
// incompatible exercises are never implicitly overwritten.
export function taskLaunch(profile,t){
 if(!t||!descriptor(t.type,t.target,t.mode))return null;
 const active=moduleActive(profile,t.type);
 let input,match=true,route=t.type;
 switch(t.type){
  case 'diagnostic':return {route:'diagnostic',input:profile.journey?.active?null:{kind:'start'},resume:!!profile.journey?.active,conflict:false};
  case 'academy':
   if(!isUnlocked(t.target,profile)||t.mode==='practice'&&!profile.completed.includes(t.target))return null;
   return {route:'academy',item:{id:t.target,kind:t.mode},conflict:false};
  case 'error':input={kind:'start',group:t.target};match=active?.group===t.target&&!active?.hinted;break;
  case 'technique':input={kind:'start',taskId:t.target};match=active?.taskId===t.target;break;
  case 'methods':input={kind:'start',lesson:t.target};match=active?.lesson===t.target;break;
  case 'f2l':input={kind:'start',source:'random',guided:t.mode==='guided'};match=active?.source==='random'&&(t.mode==='guided'||!active?.assisted);break;
  case 'oll':case 'pll':input={kind:'start',source:'case',caseId:t.target,guided:t.mode==='guided'};match=active?.source!=='import'&&active?.caseId===t.target&&(t.mode==='guided'||!active?.assisted&&active?.recognition?.correct!==false);break;
  case 'independence':input={kind:'start',scope:t.target,mode:t.mode};match=active?.scope===t.target&&(t.mode==='guided'||active?.mode==='solo');break;
 }
 return {route,input:active?null:input,resume:!!active&&match,conflict:!!active&&!match};
}
export function recommendDaily(profile,now=Date.now(),target=2){
 const list=[],add=(type,id,mode,reason,priority)=>{
  const t={type,target:id,mode,reason},launch=taskLaunch(profile,t);if(!launch||launch.conflict)return;
  list.push({...t,priority});
 };
 const journey=journeyPlan(profile,now),coach=coachDashboard(profile,now),completed=profile.completed,mastered=profile.mastered;
 if(!journey.diagnostic||profile.journey?.active)add('diagnostic','intro','test',profile.journey?.active?'resume':'diagnostic',200);
 const next=coach.rows.find(r=>r.unlocked&&!completed.includes(r.id));
 const early=completed.length<3;
 function acad(t,priority,reason){
  if(!t||!academyModes.includes(t.kind)||t.kind==='exam'&&journey.examPassed)return;
  add('academy',t.id,t.kind,reason,priority);
 }
 acad(journey.task,early?100:75,journey.task?.kind==='understand'?'understanding':journey.task?.kind==='practice'?'independent':'foundation');
 for(const t of coach.tasks)acad(t,t.priority==='Wiederholung'?110:t.priority==='Fehler gezielt klären'?105:t.kind==='exam'?102:65,t.priority==='Wiederholung'?'review':t.priority==='Fehler gezielt klären'?'error':t.kind==='understand'?'understanding':t.kind==='learn'?'foundation':'independent');
 if(next)acad({id:next.id,kind:'learn'},early?95:70,'foundation');
 const errors=errorRows(profile).filter(r=>r.open&&isUnlocked(r.lesson,profile)).sort((a,b)=>b.severity-a.severity||a.id.localeCompare(b.id));
 for(const e of errors.slice(0,3))add('error',e.id,'solo','error',115+Math.min(10,e.severity));
 const errorActive=moduleActive(profile,'error');if(errorActive&&!errorActive.hinted)add('error',errorActive.group,'solo','resume',125);
 const techActive=moduleActive(profile,'technique');
 if(techActive)add('technique',techActive.taskId,'predict','resume',92);
 for(const l of required.filter(l=>isUnlocked(l.id,profile))){
  const t=recommendTechnique(profile.technique,l.id);if(t)add('technique',t.id,'predict','understanding',l.id===(journey.task?.id||next?.id)?80:35);
 }
 const methodActive=moduleActive(profile,'methods');if(methodActive)add('methods',methodActive.lesson,'guided','resume',100);
 else if(completed.includes('middle'))add('methods',recommendMethod(profile),'guided','cfop',55);
 const f=moduleActive(profile,'f2l'),fStats=f2lStats(profile.f2l);
 if(f?.source==='random')add('f2l','pairs',f.assisted?'guided':'solo','resume',125);
 else if(completed.includes('middle')||fStats.guided||fStats.independent)add('f2l','pairs',fStats.guided||fStats.independent?'solo':'guided','cfop',fStats.independent<2?86:44);
 for(const [type,bank,stats,ready] of [
  ['oll',ollCases(),ollStats(profile.oll,now),completed.includes('middle')||fStats.independent>0],
  ['pll',pllCases(),pllStats(profile.pll,now),completed.includes('solved')||ollStats(profile.oll,now).guided>0||ollStats(profile.oll,now).solo>0]
 ]){
  const a=moduleActive(profile,type);
  if(a&&a.source!=='import'&&bank.some(c=>c.id===a.caseId))add(type,a.caseId,a.assisted||a.recognition?.correct===false?'guided':'solo','resume',124);
  if(ready||Object.values(stats.items).some(x=>x.attempts>0)){
   const due=bank.filter(c=>stats.items[c.id]?.dueAt>0&&stats.items[c.id].dueAt<=now).sort((a,b)=>stats.items[a.id].dueAt-stats.items[b.id].dueAt||a.cost-b.cost);
   for(const c of due.slice(0,2))add(type,c.id,'solo','review',114);
   const novice=bank.find(c=>!stats.items[c.id]?.attempts)||bank.find(c=>(stats.items[c.id]?.independent.length||0)<2)||bank[0];
   if(novice)add(type,novice.id,stats.items[novice.id]?.guided||stats.items[novice.id]?.solo?'solo':'guided','cfop',type==='oll'?83:81);
  }
 }
 const independent=independenceStats(profile.independence,now),active=moduleActive(profile,'independence');
 if(active)add('independence',active.scope,active.mode,'resume',126);
 else if(independent.records.length||completed.includes('middle')){
  const row=independent.rows.find(r=>r.id===independent.recommended);
  const scope=journey.examPassed||independent.proofs>0?'full':row.id;
  const mode=scope==='full'||row.independent>0||row.guided>0&&row.scaffold<=1?'solo':'guided';
  if(row.due)add('independence',row.id,row.scaffold===2?'guided':'solo','review',113);
  add('independence',scope,mode,'independent',scope==='full'?96:82);
 }
 // Fallbacks always respect unlocking. Separate Academy techniques and
 // prediction tasks are available even if all due work is finished.
 for(const l of required.filter(l=>isUnlocked(l.id,profile)))acad({id:l.id,kind:!completed.includes(l.id)?'learn':mastered.includes(l.id)?'practice':'understand'},30,'retain');
 const max=TARGETS.includes(target)?target:2;
 list.sort((a,b)=>b.priority-a.priority||keyOf(a).localeCompare(keyOf(b)));
 const seen=new Set(),chosen=[];
 for(const t of list){
  // At most one target per module, except Academy may provide distinct lessons.
  // This avoids crowding a beginner's day with several similar pattern cases.
  const k=t.type==='academy'?family(t):t.type;
  if(seen.has(k))continue;seen.add(k);
  chosen.push({type:t.type,target:t.target,mode:t.mode,reason:t.reason,baseline:taskEvidence(profile,t),completedAt:0});
  if(chosen.length===max)break;
 }
 // A very new profile can always use additional distinct technique questions
 // if its chosen target is 3 and only two module types are available.
 if(chosen.length<max)for(const t of list.filter(x=>x.type==='technique')){
  if(chosen.some(x=>family(x)===family(t)))continue;
  chosen.push({type:t.type,target:t.target,mode:t.mode,reason:t.reason,baseline:taskEvidence(profile,t),completedAt:0});if(chosen.length===max)break;
 }
 return chosen;
}
function targetFor(profile,p){return p.target??(TARGETS.includes(profile.journey?.dailyTarget)?profile.journey.dailyTarget:2);}
function summary(c){return {day:c.day,target:c.tasks.length,done:c.tasks.filter(t=>t.completedAt).length};}
export function plannerAction(profile,input,now=Date.now()){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const p=cleanPlanner(profile.planner),day=utcDay(now);
 const only=keys=>Object.keys(input).every(k=>keys.includes(k)||k==='revision'||k==='actionId');
 if(input.kind==='target'&&only(['kind','target'])&&TARGETS.includes(input.target)){p.target=input.target;return p;}
 if(input.kind!=='prepare'||!only(['kind']))return null;
 if(p.current?.day===day)return p;
 if(p.current&&p.current.day>day)return null; // prevent a date rollback reopening a rewarded day
 if(p.current){p.history=[summary(p.current),...p.history].slice(0,PLAN_HISTORY);}
 const tasks=recommendDaily(profile,now,targetFor(profile,p));
 if(!tasks.length)return null;
 p.current={day,createdAt:now,tasks,completedAt:0};return p;
}
// Called within the same CAS write as the authoritative module event, or
// immediately before the guest profile is saved. No "complete task" endpoint.
export function settlePlanner(profile,now=Date.now()){
 const p=cleanPlanner(profile.planner),c=p.current;
 if(!c||c.day!==utcDay(now)||c.completedAt)return profile;
 let dirty=false;
 for(const t of c.tasks)if(!t.completedAt&&changed(t.baseline,taskEvidence(profile,t))){
  t.completedAt=Math.max(now,c.createdAt);dirty=true;
 }
 if(!dirty)return profile;
 if(c.tasks.every(t=>t.completedAt)){c.completedAt=Math.max(...c.tasks.map(t=>t.completedAt));p.completedDays=count(p.completedDays+1);}
 return {...profile,planner:p};
}
function decorate(profile,t){
 const launch=taskLaunch(profile,t);
 return {...t,...descriptor(t.type,t.target,t.mode),key:keyOf(t),reasonText:reasonText[t.reason],completed:!!t.completedAt,resume:launch?.resume===true,conflict:launch?.conflict===true,available:!!launch};
}
export function plannerView(profile,now=Date.now()){
 const p=cleanPlanner(profile.planner),day=utcDay(now),current=p.current?.day===day?p.current:null,target=targetFor(profile,p);
 const tasks=(current?.tasks||recommendDaily(profile,now,target)).map(t=>decorate(profile,t));
 const completed=tasks.filter(t=>t.completed).length;
 const history=[...(p.current?[summary(p.current)]:[]),...p.history].slice(0,PLAN_HISTORY);
 const completeDays=new Set(history.filter(h=>h.done===h.target).map(h=>h.day));
 let cursor=completeDays.has(day)?day:shiftDay(day,-1),streak=0;
 while(completeDays.has(cursor)){streak++;cursor=shiftDay(cursor,-1);}
 return {day,target,prepared:!!current,tasks,completed,days:p.completedDays,streak,history,next:tasks.find(t=>!t.completed&&t.available&&!t.conflict)||tasks.find(t=>!t.completed&&t.available)||null,done:tasks.length>0&&completed===tasks.length};
}
export const plannerBadges=[
 {id:'planRoutine',icon:'◇',title:'Lernroutine aufgebaut',desc:'Drei Tagespläne vollständig erfüllt.',earned:p=>cleanPlanner(p.planner).completedDays>=3},
 {id:'planWeek',icon:'★',title:'Drangeblieben',desc:'Sieben Tagespläne vollständig erfüllt.',earned:p=>cleanPlanner(p.planner).completedDays>=7}
];
