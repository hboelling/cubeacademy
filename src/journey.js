import {SOLVED,applyMove,stateFromMoves,validMove} from './cube-rules.js';
import {required,isUnlocked} from './course.js';
import {coachDashboard} from './personal-coach.js';
import {utcDay} from './coach-profile.js';
export const journeyQuestions=[
 {id:'centers',skill:'Orientierung',question:'Welche Steine zeigen dir, welche Farbe auf die jeweilige Seite gehört?',choices:[['corners','Die Ecken'],['centers','Die Mittelsteine'],['edges','Die Kanten']],correct:'centers',initial:stateFromMoves(['R','U','F2']),why:'Die sechs Mittelsteine bleiben relativ zueinander fest. Sie bestimmen die Zielfarbe jeder Seite.'},
 {id:'edges',skill:'Orientierung',question:'Welcher Stein gehört zwischen die weiße und rote Mitte?',choices:[['whiteRedGreen','Eine weiß-rot-grüne Ecke'],['white','Ein weißer Mittelstein'],['whiteRed','Die weiß-rote Kante']],correct:'whiteRed',initial:stateFromMoves(['F','U2']),why:'Eine Kante trägt genau zwei Farben. Eine Ecke hat drei, auch wenn du nicht alle auf einmal sehen kannst.'},
 {id:'turn1',skill:'Drehungen',question:'Der Würfel wurde nur um eine Vierteldrehung verdreht. Finde den einen Zug, der ihn wieder löst.',initial:stateFromMoves(['R']),why:'Die rechte Ebene war im Uhrzeigersinn verdreht. Eine Vierteldrehung derselben Ebene gegen den Uhrzeigersinn macht das rückgängig.'},
 {id:'turn2',skill:'Drehungen',question:'Diesmal ist genau eine Ebene um 180° verdreht. Löse den Würfel mit einer halben Drehung.',initial:stateFromMoves(['F2']),why:'Eine halbe Drehung der grünen Vorderseite stellt den Anfangszustand wieder her. Eine halbe Drehung ist ihre eigene Umkehrung.'},
 {id:'cross',skill:'Lösungslogik',question:'Wann ist das weiße Kreuz wirklich fertig?',choices:[['white','Sobald oben ein weißes Kreuz sichtbar ist'],['matched','Wenn auch alle vier Seitenfarben zu ihren Mittelfarben passen'],['face','Erst wenn alle weißen Ecken gelöst sind']],correct:'matched',initial:stateFromMoves(['U']),why:'Die vier weißen Kanten müssen auch seitlich passend ausgerichtet sein. Die Ecken sind erst der nächste Schritt.'},
 {id:'restore',skill:'Lösungslogik',question:'Eine Zugfolge verschiebt kurz bereits gelöste Steine. Was bedeutet das?',choices:[['wrong','Jeder solche Zug ist falsch'],['check','Der Endzustand der vollständigen Folge entscheidet'],['reset','Man muss immer sofort rückgängig machen']],correct:'check',initial:stateFromMoves(['R','D',"R'"]),why:'Viele sinnvolle Folgen nutzen vorübergehend gelöste Bereiche und stellen sie anschließend wieder her. Entscheidend ist das erreichte Teilziel.'}
];
export const emptyJourney=()=>({version:1,dailyTarget:2,active:null,latest:null});
const goodTime=v=>Number.isSafeInteger(v)&&v>=0&&v<8640000000000000;
const validId=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
function validAnswer(q,value){return q.choices?q.choices.some(([key])=>key===value):validMove(value);}
function cleanRun(a,complete=false){
 if(!a||!validId(a.id)||!goodTime(a.startedAt)||!Array.isArray(a.answers)||a.answers.length>journeyQuestions.length||!a.answers.every((v,i)=>validAnswer(journeyQuestions[i],v))||!Number.isInteger(a.index))return null;
 if(complete){if(a.index!==journeyQuestions.length||a.answers.length!==a.index||!goodTime(a.finishedAt)||a.finishedAt<a.startedAt)return null;}
 else if(a.index<0||a.index>=journeyQuestions.length||![a.index,a.index+1].includes(a.answers.length))return null;
 return {id:a.id,startedAt:a.startedAt,index:a.index,answers:[...a.answers],...(complete?{finishedAt:a.finishedAt}:{})};
}
export function cleanJourney(raw){const p=emptyJourney();if(raw?.version!==1)return p;p.dailyTarget=[1,2,3].includes(raw.dailyTarget)?raw.dailyTarget:2;p.active=cleanRun(raw.active);p.latest=cleanRun(raw.latest,true);return p;}
export function answerResult(q,answer){if(!validAnswer(q,answer))return null;const state=q.choices?q.initial:applyMove(q.initial,answer);return {correct:q.choices?answer===q.correct:state===SOLVED,state};}
export function journeyAction(raw,input,now=Date.now(),makeId=()=>crypto.randomUUID()){
 const p=cleanJourney(raw);
 if(input.kind==='target'){if(![1,2,3].includes(input.target))return null;p.dailyTarget=input.target;return p;}
 if(input.kind==='start'){if(p.active)return null;p.active={id:makeId(),startedAt:now,index:0,answers:[]};return p;}
 const a=p.active;if(!a||a.id!==input.runId||a.index!==input.index)return null;
 if(input.kind==='answer'){if(a.answers.length!==a.index||!validAnswer(journeyQuestions[a.index],input.answer))return null;a.answers.push(input.answer);return p;}
 if(input.kind==='next'){if(a.answers.length!==a.index+1)return null;a.index++;if(a.index===journeyQuestions.length){p.latest={...a,finishedAt:Math.max(now,a.startedAt)};p.active=null;}return p;}
 return null;
}
export function diagnosticSummary(raw){const a=cleanJourney(raw).latest;if(!a)return null;const rows=journeyQuestions.map((q,i)=>({id:q.id,skill:q.skill,correct:answerResult(q,a.answers[i]).correct})),skills=[...new Set(rows.map(r=>r.skill))].map(skill=>({skill,total:2,correct:rows.filter(r=>r.skill===skill&&r.correct).length}));return {correct:rows.filter(r=>r.correct).length,total:rows.length,skills,finishedAt:a.finishedAt};}
export function journeyPlan(profile,now=Date.now()){
 const p=cleanJourney(profile.journey),coach=coachDashboard(profile,now),diagnostic=diagnosticSummary(p),rows=coach.rows.map(r=>({...r,completed:profile.completed.includes(r.id),mastered:profile.mastered.includes(r.id)}));
 const next=rows.find(r=>!r.completed&&r.unlocked);
 let task=coach.tasks[0];
 const needsBasics=diagnostic&&diagnostic.skills.slice(0,2).some(s=>s.correct<2)&&!profile.mastered.includes('basics');
 if(needsBasics){task={id:'basics',title:required[0].title,kind:!profile.completed.includes('basics')?'learn':rows[0].knowledge<3?'understand':'practice',reason:'Dein Einstiegstest zeigt Potenzial bei Orientierung oder Drehungen. Wir beginnen mit den Grundlagen.'};}
 else if(diagnostic?.skills[2].correct<2&&isUnlocked('cross',profile)&&!profile.mastered.includes('cross')){
  const row=rows.find(r=>r.id==='cross');task={id:'cross',title:row.title,kind:!row.completed?'learn':row.knowledge<3?'understand':'practice',reason:'Im Einstiegstest war die Lösungslogik noch unsicher. Übe das Kreuz und die passenden Seitenfarben.'};
 }
 else if(next&&profile.completed.length<2){task={id:next.id,title:next.title,kind:'learn',reason:'Lerne jetzt das nächste freigeschaltete Teilziel.'};}
 if(task&&!isUnlocked(task.id,profile))task=null;
 const daily=[...new Set([...coach.today.knowledge.map(k=>'wissen:'+k.split(':')[0]),...coach.today.solved.map(k=>'übung:'+k),...(diagnostic&&utcDay(diagnostic.finishedAt)===utcDay(now)?['einstieg']:[])])];
 const exam=coach.longTerm.exam;
 const milestones=[{id:'orient',title:'Erster Schritt',earned:profile.completed.includes('basics')},{id:'layer',title:'Erste Ebene',earned:profile.completed.includes('first')},{id:'two',title:'Zwei Ebenen',earned:profile.completed.includes('middle')},{id:'all',title:'Würfel gelöst',earned:profile.completed.includes('solved')},{id:'exam',title:'Cube-Meister',earned:exam.passed>0}];
 return {diagnostic,rows,task,daily:{target:p.dailyTarget,count:daily.length,knowledge:coach.today.knowledge.length,solved:coach.today.solved.length},milestones,learned:rows.filter(r=>r.completed).length,independent:rows.filter(r=>r.mastered).length,verified:rows.filter(r=>r.stage===5).length,examPassed:exam.passed>0,examReady:isUnlocked('exam',profile),reviewCount:coach.reviewCount};
}
