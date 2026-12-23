/** Authoritative beginner-course state. Replays legal sticker picks and turns;
 * UI guidance never supplies completion, cube state, points, or a scramble. */
import {SOLVED,applyMove,validMove,validMoves,stateFromMoves,scramble,grid,faces,inverse,colorNames,names} from './cube-rules.js';
import {goals} from './course.js';

export const INTRO_LIMIT=32;
export const FIRST_CUBE_LIMIT=480;
export const FIRST_CUBE_EVENT_LIMIT=600;
const ids=['center','edge','corner','quarter','half'];
const scrambled=stateFromMoves(['R','U','F']);
export const INTRO_TASKS=Object.freeze([
 {id:ids[0],title:'Die Mittelfarben',kind:'pick',initial:scrambled,colors:['F'],prompt:'Tippe auf die grüne Mitte.',explain:'Die sechs Mittelsteine bewegen sich beim Drehen einer Ebene nicht relativ zueinander. Grün gehört immer zur grünen Mitte.',help:'Suche das grüne Feld genau in der Mitte einer Fläche – nicht eine grüne Kante oder Ecke.'},
 {id:ids[1],title:'Die Kanten',kind:'pick',initial:scrambled,colors:['U','F'],prompt:'Finde den Stein mit Weiß und Grün, der genau zwei Farben trägt.',explain:'Eine Kante trägt zwei Farben. Die weiß-grüne Kante gehört zwischen die weiße und grüne Mitte – unabhängig davon, wie sie gerade verdreht ist.',help:'Eine Kante sitzt zwischen zwei Ecken. Drehe die Ansicht, ohne eine Ebene zu bewegen, und verfolge beide Farben desselben Steins.'},
 {id:ids[2],title:'Die Ecken',kind:'pick',initial:scrambled,colors:['U','F','R'],prompt:'Finde die Ecke mit Weiß, Grün und Rot.',explain:'Eine Ecke trägt drei Farben. Alle drei Farben bestimmen ihren Zielplatz; die Orientierung kann trotzdem noch falsch sein.',help:'Eine Ecke berührt drei Flächen. Tippe auf irgendein Farbfeld des weiß-grün-roten Ecksteins.'},
 {id:ids[3],title:'Eine Vierteldrehung',kind:'turn',initial:stateFromMoves(['R']),move:"R'",prompt:'Nur die rote Ebene ist verdreht. Drehe sie um ein Viertel zurück.',explain:'Eine Vierteldrehung zurück hebt die ursprüngliche Vierteldrehung auf. Schau für die Drehrichtung immer direkt auf die Mitte der zu drehenden Seite.',help:'Schau direkt auf die rote Mitte. Drehe diese Ebene um 90° gegen den Uhrzeigersinn.'},
 {id:ids[4],title:'Eine halbe Drehung',kind:'turn',initial:stateFromMoves(['F2']),move:'F2',prompt:'Die grüne Ebene ist um eine halbe Runde verdreht. Löse den Würfel.',explain:'Eine halbe Drehung (180°) ist ihre eigene Umkehrung. Zwei Vierteldrehungen derselben Ebene ergeben ebenfalls eine halbe Drehung.',help:'Schau auf die grüne Mitte und drehe die ganze Ebene um 180°.'}
].map(Object.freeze));
export const BEGINNER_PHASES=Object.freeze([
 {id:'cross',title:'Weißes Kreuz',goal:'Vier weiße Kanten verbinden. Jede zweite Farbe muss zu ihrer Seitenmitte passen.',why:'Ein weißes Kreuz allein reicht nicht. Erst die passenden Seitenfarben zeigen, dass die Kanten am richtigen Platz sind.'},
 {id:'first',title:'Weiße Ecken',goal:'Die vier Ecken mit Weiß an ihre passenden Plätze bringen.',why:'Die drei Farben einer Ecke verraten ihren Zielplatz. Danach stimmt die ganze erste Ebene, nicht nur die weiße Fläche.'},
 {id:'middle',title:'Mittlere Ebene',goal:'Die vier Kanten ohne Weiß und Gelb einsetzen.',why:'Ein Stein kann kurz aus einem gelösten Bereich herauswandern. Entscheidend ist, dass die erste Ebene am Ende der Folge wieder stimmt.'},
 {id:'yellowCross',title:'Gelbes Kreuz',goal:'Vier gelbe Kanten zur gelben Mitte ausrichten.',why:'Die gelbe Fläche unten bekommt zunächst ein Kreuz. Die Seitenfarben dieser Kanten müssen noch nicht passen.'},
 {id:'yellowEdges',title:'Gelbe Kanten platzieren',goal:'Das gelbe Kreuz mit den Seitenmitten in Übereinstimmung bringen.',why:'Jetzt zählt nicht nur die gelbe Ausrichtung, sondern auch, wo die Kanten sitzen.'},
 {id:'yellowCorners',title:'Gelbe Ecken platzieren',goal:'Jede gelbe Ecke an den Platz ihrer drei Farben bringen.',why:'Der richtige Platz ist etwas anderes als die richtige Drehung. Die gelben Ecken dürfen jetzt noch verdreht sein.'},
 {id:'solved',title:'Letzte Ecken drehen',goal:'Alle sechs Seiten vollständig lösen.',why:'Die letzten Ecken werden ausgerichtet. Andere Steine können während einer Zugfolge vorübergehend verschoben sein.'}
].map(Object.freeze));
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<8640000000000000?n:0;
const cap=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,1000000):0;
const fields=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k)||k==='revision'||k==='actionId');
const sticker=i=>Number.isInteger(i)&&i>=0&&i<54;
const key=i=>grid[i].pos.join(',');
function pieceIndices(index){return grid.flatMap((_,i)=>key(i)===key(index)?[i]:[]);}
export function correctPick(task,index){
 if(task.kind!=='pick'||!sticker(index))return false;
 const a=pieceIndices(index).map(i=>task.initial[i]).sort().join('');
 return a===[...task.colors].sort().join('');
}
export const correctIndices=task=>task.kind==='pick'?grid.flatMap((_,i)=>correctPick(task,i)?[i]:[]):[];
const blankIntro=()=>({events:[],retries:0});
export const emptyBeginner=()=>({version:1,intro:[blankIntro()],guided:null,solo:null});
export const phaseFor=state=>BEGINNER_PHASES.find(p=>!goals[p.id](state))||null;
export function stickerLabel(state,index){
 const face=faces[Math.floor(index/9)],cell=index%9;
 return names[face]+', Reihe '+(Math.floor(cell/3)+1)+', Spalte '+(cell%3+1)+', '+colorNames[state[index]];
}
export function replayIntro(task,entry){
 if(!task||!entry||!Array.isArray(entry.events)||entry.events.length>INTRO_LIMIT)return null;
 let state=task.initial,done=false,misses=0,last=null;const stack=[];
 for(const event of entry.events){
  if(done)return null;
  if(task.kind==='pick'){
   if(!sticker(event))return null;
   done=correctPick(task,event);if(!done)misses++;last=event;
  }else if(validMove(event)){
   state=applyMove(state,event);stack.push(event);done=state===SOLVED;last=event;if(!done)misses++;
  }else if(event==='undo'&&stack.length){stack.pop();state=stack.reduce(applyMove,task.initial);last='undo';}
  else return null;
 }
 return {state,done,misses,stack,last,limited:!done&&entry.events.length===INTRO_LIMIT};
}
function cleanIntro(raw){
 if(!Array.isArray(raw)||raw.length<1)return [blankIntro()];
 const entries=[];
 for(let i=0;i<Math.min(INTRO_TASKS.length,raw.length);i++){
  const entry=raw[i],view=replayIntro(INTRO_TASKS[i],entry);
  if(!view){entries.push(blankIntro());break;}
  entries.push({events:[...entry.events],retries:cap(entry.retries)});
  if(!view.done)break;
 }
 return entries.length?entries:[blankIntro()];
}
const mixLength=mode=>mode==='guided'?12:20;
export function replayFirstCube(run,mode){
 if(!run||!['guided','solo'].includes(mode)||!validMoves(run.mix,mixLength(mode))||run.mix.length!==mixLength(mode)||!Array.isArray(run.events)||run.events.length>FIRST_CUBE_EVENT_LIMIT)return null;
 const initial=stateFromMoves(run.mix);if(initial===SOLVED||goals.cross(initial))return null;
 let state=initial,turns=0,undos=0,loops=0;const stack=[],seen=new Set([initial]),reached=new Set();
 for(const event of run.events){
  if(state===SOLVED||++turns>FIRST_CUBE_LIMIT)return null;
  if(validMove(event)){stack.push(event);state=applyMove(state,event);if(seen.has(state))loops++;}
  else if(mode==='guided'&&event==='undo'&&stack.length){stack.pop();state=stack.reduce(applyMove,initial);undos++;}
  else return null;
  seen.add(state);
  for(const phase of BEGINNER_PHASES){if(goals[phase.id](state))reached.add(phase.id);}
 }
 return {initial,state,turns,undos,loops,stack,reached:[...reached],phase:phaseFor(state),done:state===SOLVED,limited:state!==SOLVED&&(turns===FIRST_CUBE_LIMIT||run.events.length===FIRST_CUBE_EVENT_LIMIT)};
}
function cleanRun(raw,mode){
 if(!raw||typeof raw.runId!=='string'||!UUID.test(raw.runId)||!['Aktiv','Bestanden','Limit'].includes(raw.state))return null;
 const view=replayFirstCube(raw,mode);if(!view||view.done!==(raw.state==='Bestanden')||view.limited!==(raw.state==='Limit'))return null;
 if(!time(raw.startedAt)||raw.state!=='Aktiv'&&(!time(raw.finishedAt)||raw.finishedAt<raw.startedAt))return null;
 return {runId:raw.runId,mix:[...raw.mix],events:[...raw.events],state:raw.state,startedAt:raw.startedAt,finishedAt:raw.state==='Aktiv'?0:raw.finishedAt,attempts:Math.max(1,cap(raw.attempts))};
}
export function cleanBeginner(raw){
 const p=emptyBeginner();if(raw?.version!==1)return p;
 p.intro=cleanIntro(raw.intro);
 if(p.intro.length===INTRO_TASKS.length&&replayIntro(INTRO_TASKS.at(-1),p.intro.at(-1)).done){
  p.guided=cleanRun(raw.guided,'guided');
  if(p.guided?.state==='Bestanden'){
   p.solo=cleanRun(raw.solo,'solo');
   if(p.solo&&stateFromMoves(p.solo.mix)===stateFromMoves(p.guided.mix))p.solo=null;
  }
 }
 return p;
}
export function beginnerView(raw){
 const p=cleanBeginner(raw),index=p.intro.length-1,task=INTRO_TASKS[index],entry=p.intro[index],intro=replayIntro(task,entry),introDone=index===INTRO_TASKS.length-1&&intro.done;
 const mode=!introDone?'intro':p.guided?.state!=='Bestanden'?'guided':'solo';
 const run=mode==='intro'?null:p[mode],view=run?replayFirstCube(run,mode):null,completed=index+Number(intro.done);
 return {profile:p,task,index,intro,entry,introDone,completed,mode,run,view,started:completed>0||p.intro[0].events.length>0||!!p.guided,done:p.solo?.state==='Bestanden',guidedDone:p.guided?.state==='Bestanden',extraSupport:entry.retries>0||intro.misses>=2||p.intro.some((e,i)=>e.retries>0||replayIntro(INTRO_TASKS[i],e).misses>=2)};
}
function newRun(mode,old,other,now,makeId,makeScramble){
 const runId=makeId();if(typeof runId!=='string'||!UUID.test(runId)||!time(now))return null;
 const avoid=[old,other].filter(Boolean).map(r=>stateFromMoves(r.mix));
 for(let i=0;i<15;i++){
  const mix=makeScramble(mixLength(mode));if(!validMoves(mix,mixLength(mode))||mix.length!==mixLength(mode))return null;
  const initial=stateFromMoves(mix);if(initial===SOLVED||goals.cross(initial)||avoid.includes(initial))continue;
  return {runId,mix:[...mix],events:[],state:'Aktiv',startedAt:now,finishedAt:0,attempts:Math.max(1,cap((old?.attempts||0)+1))};
 }
 return null;
}
/** Strict, mode-bound actions. No direct completion or XP mutation endpoint. */
export function beginnerAction(raw,input,now=Date.now(),makeId=()=>crypto.randomUUID(),makeScramble=scramble){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const p=cleanBeginner(raw),current=beginnerView(p);
 if(!current.introDone||!p.guided&&['next','pick','introTurn','introUndo','introRetry'].includes(input.kind)){
  const {task,index,intro}=current,entry=p.intro[index];
  if(input.taskId!==task.id)return null;
  if(input.kind==='next'&&fields(input,['kind','taskId'])&&intro.done&&index<INTRO_TASKS.length-1){p.intro.push(blankIntro());return p;}
  if(intro.done)return null;
  if(input.kind==='introRetry'&&fields(input,['kind','taskId'])&&entry.events.length){p.intro[index]={events:[],retries:cap(entry.retries+1)};return p;}
  if(intro.limited)return null;
  if(input.kind==='pick'&&task.kind==='pick'&&fields(input,['kind','taskId','index'])&&sticker(input.index))entry.events.push(input.index);
  else if(input.kind==='introTurn'&&task.kind==='turn'&&fields(input,['kind','taskId','move'])&&validMove(input.move))entry.events.push(input.move);
  else if(input.kind==='introUndo'&&task.kind==='turn'&&fields(input,['kind','taskId'])&&intro.stack.length)entry.events.push('undo');
  else return null;
  return replayIntro(task,entry)?p:null;
 }
 if(current.mode==='intro'||current.done||input.mode!==current.mode)return null;
 const mode=current.mode,a=p[mode];
 if(input.kind==='start'&&fields(input,['kind','mode'])&&!a){
  const run=newRun(mode,null,p.guided,now,makeId,makeScramble);if(!run)return null;p[mode]=run;return p;
 }
 if(!a||input.runId!==a.runId)return null;
 if(input.kind==='restart'&&fields(input,['kind','mode','runId'])&&a.state!=='Bestanden'){
  const run=newRun(mode,a,mode==='solo'?p.guided:null,now,makeId,makeScramble);if(!run)return null;p[mode]=run;return p;
 }
 if(a.state!=='Aktiv')return null;
 if(input.kind==='turn'&&fields(input,['kind','mode','runId','move'])&&validMove(input.move))a.events.push(input.move);
 else if(input.kind==='undo'&&mode==='guided'&&fields(input,['kind','mode','runId']))a.events.push('undo');
 else return null;
 const replay=replayFirstCube(a,mode);if(!replay)return null;
 if(replay.done||replay.limited){a.state=replay.done?'Bestanden':'Limit';a.finishedAt=Math.max(now,a.startedAt);}
 return p;
}
export const beginnerBadges=[
 {id:'firstCubeGuided',icon:'◇',title:'Mein erster Würfel',desc:'Den vollständigen Anfängerpfad mit Unterstützung abgeschlossen.',earned:p=>cleanBeginner(p.beginner).guided?.state==='Bestanden'},
 {id:'firstCubeSolo',icon:'★',title:'Mein erster eigener Würfel',desc:'Nach dem Anfängerpfad einen neuen Würfel ohne Lösungshinweise gelöst.',earned:p=>cleanBeginner(p.beginner).solo?.state==='Bestanden'}
];
export const undoMove=view=>view?.stack.length?inverse(view.stack.at(-1)):null;
