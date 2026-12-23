import {SOLVED,applyMove,stateFromMoves,scramble,validMove,validMoves,inverse,names,colorNames} from './cube-rules.js';
import {journeyQuestions,answerResult} from './journey.js';
const choices=(id,skill,question,options,correct,why,moves)=>({id,skill,question,choices:options,correct,why,initial:stateFromMoves(moves)});
const spin=(id,move)=>({id,skill:'Drehungen',question:'Genau eine Ebene wurde verdreht. Stelle mit einem einzigen Zug den gelösten Würfel wieder her.',initial:stateFromMoves([move]),solution:inverse(move),why:'Schau direkt auf die Mittelfläche mit der Farbe '+colorNames[move[0]]+'. '+names[move[0]]+' muss um '+(move.endsWith('2')?'180° gedreht werden.':move.endsWith("'")?'90° im Uhrzeigersinn zurückgedreht werden.':'90° gegen den Uhrzeigersinn zurückgedreht werden.')});
export const concepts=['Mittelsteine','Steintypen','Drehrichtung','Halbdrehung','Passende Kanten','Zwischenzustand'];
export const preQuestions=journeyQuestions;
export const postQuestions=[
 choices('p-center','Orientierung','Auf welcher Seite muss der blaue Sticker eines gelösten Steins liegen?',[['opposite','Gegenüber dem blauen Mittelstein'],['same','Auf der Seite des blauen Mittelsteins'],['any','Auf jeder Seite mit blauen Stickern']],'same','Die feste Mitte gibt die Zielfarbe vor.',['B','R']),
 choices('p-edge','Orientierung','Wo gehört ein rot-blauer Kantenstein hin?',[['rb','Zwischen die rote und blaue Mitte'],['rbo','In eine Ecke mit Rot, Blau und Orange'],['red','Auf einen beliebigen roten Platz']],'rb','Die zwei Farben bestimmen den eindeutigen Kantenplatz.',['L','B2']),
 spin('p-turn','L'),spin('p-half','D2'),
 choices('p-cross','Lösungslogik','Vier weiße Kanten zeigen nach oben, aber mindestens eine Seitenfarbe passt nicht. Ist das weiße Kreuz gelöst?',[['yes','Ja, die weißen Flächen reichen'],['no','Nein, alle vier Seiten müssen ebenfalls passen'],['corner','Nur wenn die weißen Ecken gelöst sind']],'no','Weiß oben allein ist nicht das Ziel: Die Kanten müssen seitlich korrekt sitzen.',['U2']),
 choices('p-restore','Lösungslogik','Ein Algorithmus öffnet die erste Ebene kurz und baut sie am Ende wieder auf. Darf man ihn verwenden?',[['never','Nein, gelöste Steine dürfen nie bewegt werden'],['yes','Ja, wenn der Endzustand das Ziel und die vorherigen Schichten erhält'],['always','Ja, auch wenn am Ende Steine falsch bleiben']],'yes','Zwischenbewegungen sind erlaubt; die vollständige Folge muss die Ziele erhalten.',['F','D',"F'"])
];
export const drillQuestions=[
 choices('d-center','Orientierung','Welche Farbe bestimmt das Ziel der rechten Seite, auch nach mehreren Drehungen?',[['corner','Die häufigste Eckfarbe'],['center','Die Farbe des rechten Mittelsteins'],['edge','Die Farbe einer beliebigen Kante']],'center','Die Mittelsteine tauschen ihre relativen Plätze nicht.',['R','D','F']),
 choices('d-edge','Orientierung','Ein Stein trägt Weiß, Grün und Orange. Was ist er?',[['edge','Kantenstein'],['center','Mittelstein'],['corner','Eckstein']],'corner','Nur Ecken haben drei Farbsticker; ihr Ziel liegt zwischen drei Mittelfarben.',['U','L']),
 spin('d-turn',"B'"),spin('d-half','L2'),
 choices('d-cross','Lösungslogik','Was prüfst du nach dem Aufbau eines weißen Kreuzes?',[['sides','Die seitlichen Sticker der vier weißen Kanten gegen die Mittelfarben'],['corners','Nur die weißen Ecken'],['bottom','Nur die gelbe Seite']],'sides','Die Kreuzkante gehört zwischen ihre beiden Mittelfarben.',['U']),
 choices('d-restore','Lösungslogik','Wann bewertest du eine mehrteilige Zugfolge?',[['first','Nach dem ersten Zug'],['last','Nach der gesamten Folge und den Zielbedingungen'],['none','Gar nicht']],'last','Vorübergehendes Verschieben kann notwendig sein. Prüfe, ob die gelösten Bereiche wiederhergestellt wurden.',['R','D','R\''])
];
export const emptyPilot=()=>({version:1,share:false,run:null});
const goodTime=v=>Number.isSafeInteger(v)&&v>=0;
const validId=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
const valid=(q,v)=>!!answerResult(q,v);
const check=(arr,qs)=>Array.isArray(arr)&&arr.length<=qs.length&&arr.every((v,i)=>valid(qs[i],v));
const mastered=v=>Number.isInteger(v)&&v>=0&&v<=8;
export function missed(r){return r.pre.map((a,i)=>answerResult(preQuestions[i],a).correct?-1:i).filter(i=>i>=0);}
export function cleanPilot(raw){
 const p=emptyPilot();if(raw?.version!==1)return p;
 p.share=raw.share===true;const r=raw.run;if(!r||!validId(r.id)||!goodTime(r.startedAt)||typeof r.beginner!=='boolean'||!mastered(r.before)||!check(r.pre,preQuestions)||!check(r.post,postQuestions))return p;
 const targets=missed(r);
 if(!Array.isArray(r.drills)||r.drills.length!==6||r.drills.some((a,i)=>!Array.isArray(a)||a.length>20||a.some(v=>!valid(drillQuestions[i],v))||(!targets.includes(i)&&a.length)))return p;
 const drillDone=targets.every(i=>r.drills[i].some(v=>answerResult(drillQuestions[i],v).correct)||r.drills[i].length===20);
 if(r.pre.length!==6&&(r.drills.some(a=>a.length)||r.post.length||r.after!==null||r.challenge))return p;
 if(r.post.length&&r.postStarted!==true||r.postStarted===true&&(!drillDone||r.pre.length!==6)||r.post.length&&!drillDone||r.post.length===6&&!mastered(r.after)||r.post.length<6&&r.after!==null)return p;
 let challenge=null;
 if(r.challenge){const c=r.challenge;if(r.post.length!==6||!validMoves(c.base,20)||c.base.length!==20||stateFromMoves(c.base)===SOLVED||!validMoves(c.history,2000)||!goodTime(c.startedAt)||!['Aktiv','Gelöst','Beendet'].includes(c.state))return p;
  const solved=stateFromMoves([...c.base,...c.history])===SOLVED;
  if((c.state==='Gelöst')!==solved||c.state==='Aktiv'&&c.history.length===2000||c.state==='Aktiv'&&c.finishedAt!==null||c.state!=='Aktiv'&&(!goodTime(c.finishedAt)||c.finishedAt<c.startedAt))return p;
  challenge={base:[...c.base],history:[...c.history],startedAt:c.startedAt,state:c.state,finishedAt:c.finishedAt};
 }
 p.run={id:r.id,startedAt:r.startedAt,beginner:r.beginner,before:r.before,pre:[...r.pre],drills:r.drills.map(a=>[...a]),post:[...r.post],after:r.after,postStarted:r.postStarted===true,challenge};return p;
}
export function pilotStage(r){
 if(!r)return {phase:'intro'};
 if(r.pre.length<6)return {phase:'pre',index:r.pre.length,question:preQuestions[r.pre.length]};
 const idx=missed(r).find(i=>r.drills[i].length<20&&!r.drills[i].some(a=>answerResult(drillQuestions[i],a).correct));
 if(idx!==undefined)return {phase:'drill',index:idx,question:drillQuestions[idx]};
 if(!r.postStarted)return {phase:'study'};
 if(r.post.length<6)return {phase:'post',index:r.post.length,question:postQuestions[r.post.length]};
 return {phase:r.challenge?r.challenge.state==='Aktiv'?'challenge':'result':'ready'};
}
export function pilotAction(raw,input,{now=Date.now(),makeId=()=>crypto.randomUUID(),mastery=0,mix=()=>scramble(20)}={}){
 const p=cleanPilot(raw),r=p.run;
 if(input.kind==='share'&&typeof input.enabled==='boolean'){p.share=input.enabled;return p;}
 if(input.kind==='reset'&&r&&input.runId===r.id)return emptyPilot();
 if(input.kind==='start'&&!r&&typeof input.beginner==='boolean'){p.run={id:makeId(),startedAt:now,beginner:input.beginner,before:mastery,pre:[],drills:Array.from({length:6},()=>[]),post:[],after:null,postStarted:false,challenge:null};return p;}
 if(!r||r.id!==input.runId)return null;
 const s=pilotStage(r);
 if(s.phase==='study'&&input.kind==='postStart'){r.postStarted=true;return p;}
 if(input.kind==='answer'&&['pre','post','drill'].includes(s.phase)&&input.phase===s.phase&&input.index===s.index&&valid(s.question,input.answer)){
  if(s.phase==='drill'){if(input.attempt!==r.drills[s.index].length)return null;r.drills[s.index].push(input.answer);}
  else {r[s.phase].push(input.answer);if(s.phase==='post'&&r.post.length===6)r.after=mastery;}
  return p;
 }
 if(s.phase==='ready'&&input.kind==='challenge'){const base=mix();if(!validMoves(base,20)||base.length!==20||stateFromMoves(base)===SOLVED)return null;r.challenge={base,history:[],state:'Aktiv',startedAt:now,finishedAt:null};return p;}
 const c=r.challenge;if(s.phase==='challenge'&&input.index===c.history.length){
  if(input.kind==='stop'){c.state='Beendet';c.finishedAt=Math.max(now,c.startedAt);return p;}
  if(input.kind==='turn'&&validMove(input.move)){c.history.push(input.move);if(stateFromMoves([...c.base,...c.history])===SOLVED)c.state='Gelöst';else if(c.history.length===2000)c.state='Beendet';if(c.state!=='Aktiv')c.finishedAt=Math.max(now,c.startedAt);return p;}
 }
 return null;
}
export function explainPilotAnswer(q,a){
 const outcome=answerResult(q,a);if(!outcome)return null;
 if(q.choices){const selected=q.choices.find(([id])=>id===a)?.[1];return {correct:outcome.correct,message:outcome.correct?q.why:'Du hast „'+selected+'“ gewählt. '+q.why,before:q.initial,after:q.initial,turn:false};}
 const intended=facesForPilot.find(m=>applyMove(q.initial,m)===SOLVED);
 const reason=outcome.correct?'Die Drehung bringt alle Sticker zurück.':a[0]!==intended[0]?'Du hast die Ebene mit der Mittelfarbe '+colorNames[a[0]]+' gewählt; verdreht war die Ebene mit der Mittelfarbe '+colorNames[intended[0]]+'.':a.endsWith('2')!==intended.endsWith('2')?'Die Ebene stimmt, aber der Drehwinkel ist falsch.':'Die Ebene stimmt, aber die Drehrichtung ist falsch.';
 return {correct:outcome.correct,message:reason+' '+q.why,before:q.initial,after:outcome.state,turn:true};
}
const facesForPilot=['U','R','F','D','L','B'].flatMap(f=>['',"'",'2'].map(s=>f+s));
export function pilotSummary(raw){
 const p=cleanPilot(raw),r=p.run;if(!r)return null;
 const score=(as,qs)=>as.reduce((n,a,i)=>n+Number(answerResult(qs[i],a).correct),0);
 return {beginner:r.beginner,pre:r.pre.length===6?score(r.pre,preQuestions):null,post:r.post.length===6?score(r.post,postQuestions):null,before:r.before,after:r.after,errors:r.pre.length===6?missed(r):[],postErrors:r.post.length===6?r.post.map((a,i)=>answerResult(postQuestions[i],a).correct?-1:i).filter(i=>i>=0):[],drillErrors:r.drills.map((as,i)=>as.filter(a=>!answerResult(drillQuestions[i],a).correct).length),challenge:r.challenge?.state||null,moves:r.challenge?.history.length??null};
}
// A fixed cohort; suppress all results for small cells, and avoid returning IDs or individual rows.
export function aggregatePilot(profiles){
 const rows=profiles.map(cleanPilot).filter(p=>p.share&&p.run?.beginner).map(p=>pilotSummary(p));
 if(rows.length<5)return {state:'ZuWenigDaten',minimum:5};
 const paired=rows.filter(r=>r.pre!==null&&r.post!==null),base=rows.filter(r=>r.pre!==null),finished=rows.filter(r=>['Gelöst','Beendet'].includes(r.challenge));
 const avg=(rs,key)=>Math.round(rs.reduce((a,r)=>a+r[key],0)/rs.length*10)/10;
 const count=(n,total)=>n>=5&&total-n>=5?n:null;
 return {state:'Bereit',participants:rows.length,paired:paired.length>=5?{count:paired.length,pre:avg(paired,'pre'),post:avg(paired,'post')}:null,concepts:base.length>=5?concepts.map((title,i)=>({title,errors:count(base.filter(r=>r.errors.includes(i)).length,base.length),base:base.length,repeat:paired.length>=5?count(paired.filter(r=>r.errors.includes(i)&&r.postErrors.includes(i)).length,paired.length):null,drillRepeat:count(base.filter(r=>r.drillErrors[i]>=2).length,base.length)})):[],challenge:finished.length>=5?{count:finished.length,solved:count(finished.filter(r=>r.challenge==='Gelöst').length,finished.length)}:null};
}
