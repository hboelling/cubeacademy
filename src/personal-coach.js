import {strategyStats,strategyBadges} from './strategy.js';
import {labStats,labBadges} from './lab.js';
import {speedBadges,speedStats} from './speed.js';
import {intuitionBadges,intuitionStats} from './intuition.js';
import {longTermDashboard,longTermBadges} from './long-term.js';
import {required,isUnlocked,exam} from './course.js';
import {competence} from './learning.js';
import {cleanCoach,conceptInfo,utcDay} from './coach-profile.js';
export const actionLabels={learn:'Technik kennenlernen',understand:'Verständnis trainieren',practice:'Selbstständig üben',exam:'Abschlussprüfung starten'};
export const coachBadges=[
 {id:'ahaRecovery',icon:'↻',title:'Aus Fehlern gelernt',desc:'Eine falsch beantwortete Frage in einer anderen Würfelvariante richtig lösen.',earned:p=>Object.values(cleanCoach(p.coach).concepts).some(q=>q.recovered)},
 {id:'withoutSupport',icon:'✓',title:'Ich kann das selbst',desc:'Nach einer angeforderten Hilfe dieselbe Technik einmal ohne Hilfe lösen.',earned:p=>cleanCoach(p.coach).supportRecovered.length>0},
 {id:'reviewChampion',icon:'◷',title:'Wissen bleibt',desc:'Eine fällige Wiederholung selbstständig abschließen.',earned:p=>cleanCoach(p.coach).reviewed.length>0},
 {id:'dailyRoutine',icon:'◉',title:'Lernroutine',desc:'An drei unterschiedlichen Tagen je ein Würfelziel und eine Verständnisfrage schaffen.',earned:p=>cleanCoach(p.coach).goalDays>=3},
 {id:'coachGraduate',icon:'★',title:'Selbstständiger Würfellöser',desc:'Alle acht Kompetenzen nachweisen und die Abschlussprüfung ohne Hilfe bestehen.',earned:p=>p.examPassed&&required.every(l=>competence(p,l.id).stage===5)}
];
export function coachDashboard(profile,now=Date.now()){
 const longTerm=longTermDashboard(profile,now),evidence=cleanCoach(profile.coach),rows=required.map(l=>({...competence(profile,l.id,now),title:l.title,unlocked:isUnlocked(l.id,profile)}));
 const issues=rows.flatMap(r=>Object.entries(conceptInfo).map(([concept,info])=>({id:r.id,key:r.id+':'+concept,lesson:r.title,concept,...info,...(evidence.concepts[r.id+':'+concept]||{})}))).filter(r=>r.wrong||r.skipped||r.correct);
 const open=issues.filter(r=>r.open&&isUnlocked(r.id,profile)).sort((a,b)=>b.wrong-a.wrong||a.key.localeCompare(b.key));
 const tasks=[];const add=(r,kind,reason,priority)=>{if(!tasks.some(t=>t.id===r.id&&t.kind===kind))tasks.push({id:r.id,title:r.title,kind,reason,priority});};
 for(const q of open){const r=rows.find(x=>x.id===q.id);add(r,'understand',q.title+': '+q.advice,'Fehler gezielt klären');}
 for(const a of longTerm.due){const r=rows.find(x=>x.id===a.id);add(r,a.kind==='practice'&&r.knowledge<3?'understand':a.kind,'Die Wiederholung ist fällig. Festige '+(a.concept==='practice'?'die Technik':conceptInfo[a.concept].title)+' in einer anderen Variante.','Wiederholung');}
 for(const r of rows.filter(r=>r.unlocked&&evidence.supportPending.includes(r.id)&&profile.completed.includes(r.id)))add(r,'practice','Du hast hier Hilfe angefordert. Versuche die Technik selbstständig, ohne Zeitdruck.','Hilfe abbauen');
 for(const r of rows.filter(r=>r.unlocked&&r.stage<5)){const kind=!profile.completed.includes(r.id)?'learn':r.knowledge<3?'understand':'practice';add(r,kind,kind==='learn'?'Lerne die Technik anhand des Würfels und ihrer Zielsteine.':kind==='understand'?'Übe Position, Zielplatz und Drehung anhand von Verständnisfragen.':'Löse verschiedene Varianten ohne Hinweise.','Lernpfad');}
 if(isUnlocked('exam',profile)&&!longTerm.exam.passed)add(exam,'exam','Wende die erlernte Methode an einem gemischten Würfel an. Es gibt keine Zeitvorgabe.','Abschluss');
 if(!tasks.length)add(rows[0],'practice','Deine Kompetenzen sind nachgewiesen. Halte dein Wissen durch regelmäßige Wiederholung frisch.','Festigen');
 const today=evidence.daily[utcDay(now)]||{knowledge:[],solved:[],independent:[]};
 return {strategy:strategyStats(profile.strategy),lab:labStats(profile.lab),speed:speedStats(profile.speed),intuition:intuitionStats(profile.intuition),longTerm,rows,issues,open,tasks:tasks.slice(0,4),today,goalDays:evidence.goalDays,reviewCount:longTerm.due.length,badges:[...coachBadges,...longTermBadges,...intuitionBadges,...speedBadges,...labBadges,...strategyBadges].map(b=>({...b,unlocked:b.earned(profile)})),support:rows.filter(r=>r.hints||r.undos).map(r=>({id:r.id,title:r.title,hints:r.hints,undos:r.undos,pending:evidence.supportPending.includes(r.id)}))};
}
