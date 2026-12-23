import {SOLVED,stateFromMoves,grid,faces,inverseSeq,movesOf,scramble} from './cube-rules.js';
const side=[1,2,4,5];
const crossIndices=[1,4,7,3,5,...side.map(f=>9*f+1)];
const firstIndices=[...Array.from({length:9},(_,i)=>i),...side.flatMap(f=>[0,1,2].map(i=>9*f+i))];
const middleIndices=[...firstIndices,...side.flatMap(f=>[3,4,5].map(i=>9*f+i))];
const yellowCrossIndices=[...middleIndices,28,30,31,32,34];
const edgeIndices=[...yellowCrossIndices,...side.map(f=>9*f+7)];
const allIndices=Array.from({length:54},(_,i)=>i);
const match=(s,indices)=>indices.every(i=>s[i]===SOLVED[i]);
const cornerGroups=[...new Set(grid.filter(g=>g.pos[1]===-1&&g.pos.every(x=>x!==0)).map(g=>g.pos.join()))]
 .map(p=>grid.map((g,i)=>g.pos.join()===p?i:-1).filter(i=>i>=0));
export const goals={
 cross:s=>match(s,crossIndices),
 first:s=>match(s,firstIndices),
 middle:s=>match(s,middleIndices),
 yellowCross:s=>match(s,yellowCrossIndices),
 yellowEdges:s=>match(s,edgeIndices),
 yellowCorners:s=>match(s,edgeIndices)&&cornerGroups.every(ix=>ix.map(i=>s[i]).sort().join()===ix.map(i=>SOLVED[i]).sort().join()),
 solved:s=>s===SOLVED
};
const layers=[
 {id:'cross',title:'Das weiße Kreuz',subtitle:'Vier Kanten und passende Mittelfarben',algorithm:'F2 R2',indices:crossIndices,focus:'U',goal:'Weißes Kreuz und vier passende Seitenkanten.',text:'Ein Kantenstein hat zwei Farben. Bringe seine weiße Seite nach oben und die zweite Farbe zur passenden Seitenmitte. In dieser Übung fehlen zwei Kanten. Halbe Drehungen bringen sie an ihr Ziel.',why:'Ein Kreuz mit falsch ausgerichteten Seitenfarben reicht nicht. Die Mittelfarben geben den Platz vor.'},
 {id:'first',title:'Die weißen Ecken',subtitle:'Erste Ebene vollständig lösen',algorithm:"R D R' D'",indices:firstIndices,focus:'U',goal:'Die weiße Fläche und die erste Reihe jeder Seitenfläche stimmen.',text:'Eine Ecke hat drei Farben. Bringe die passende Ecke unter ihren Zielplatz. Die Viererfolge bewegt sie in die obere Ebene und stellt das weiße Kreuz wieder her.',why:'Die untere Ebene dient als Arbeitsbereich. Bereits gelöste Kanten dürfen während der Folge kurz bewegt werden, müssen danach aber wieder stimmen.'},
 {id:'middle',title:'Mittlere Ebene',subtitle:'Kanten ohne Gelb oder Weiß einsetzen',algorithm:"D R D' R' D' B' D B",indices:middleIndices,focus:'R',goal:'Die ersten beiden Ebenen sind vollständig gelöst.',text:'Kanten der mittleren Ebene enthalten weder Gelb noch Weiß. Die Folge verschiebt eine ausgewählte Kante seitlich in den richtigen Schlitz und stellt die weiße Ebene wieder her.',why:'Eine komplette Zugfolge ist entscheidend: Einzelne Drehungen können den gelösten Bereich vorübergehend verändern.'},
 {id:'yellowCross',title:'Das gelbe Kreuz',subtitle:'Gelbe Kanten orientieren',algorithm:"B R D R' D' B'",indices:yellowCrossIndices,focus:'D',goal:'Die gelben Kanten bilden ein Kreuz; die ersten zwei Ebenen bleiben gelöst.',text:'Gelb liegt auf der Unterseite unseres festen Würfels. Betrachte sie frontal. Die Folge richtet Kanten aus, ohne die bereits gelösten Ebenen dauerhaft zu verändern.',why:'Die Seitenfarben der gelben Kanten müssen noch nicht passen. Zunächst zählt nur ihre gelbe Ausrichtung.'},
 {id:'yellowEdges',title:'Gelbe Kanten ausrichten',subtitle:'Seitenfarben des Kreuzes anpassen',algorithm:"R D R' D R D2 R' D",indices:edgeIndices,focus:'D',goal:'Das gelbe Kreuz passt an allen vier Seiten zu den Mittelfarben.',text:'Die gelben Kanten sind schon orientiert. Jetzt wird ihre Position verändert. Führe die Zugfolge vollständig aus und kontrolliere anschließend die seitlichen Farben.',why:'Ein gelbes Kreuz ist erst richtig platziert, wenn auch die zweite Farbe jeder Kante stimmt.'},
 {id:'yellowCorners',title:'Letzte Ecken positionieren',subtitle:'Drei passende Farben pro Ecke',algorithm:"D R D' L' D R' D' L",indices:edgeIndices,focus:'D',goal:'Alle vier gelben Ecken sitzen am richtigen Platz, auch wenn sie noch verdreht sind.',text:'Die drei Farben bestimmen, zu welchem Platz die Ecke gehört. Die Folge vertauscht Ecken, während die Kanten erhalten bleiben.',why:'Position und Orientierung sind verschieden. Eine richtig platzierte Ecke kann noch verdreht sein.'},
 {id:'solved',title:'Letzte Ecken drehen',subtitle:'Den Würfel vollständig lösen',algorithm:"R' U' R U R' U' R U D R' U' R U R' U' R U R' U' R U R' U' R U D'",indices:allIndices,focus:'D',goal:'Alle sechs Seiten sind vollständig gelöst.',text:'Drehe die ausgewählten Ecken mit der wiederholten Viererfolge. Bewege nur die gelbe Ebene, wenn der nächste Eckplatz an der Reihe ist. Während der Folge können andere Steine vorübergehend falsch aussehen.',why:'Halte die Würfelausrichtung fest und schließe die gesamte Folge ab. Am Ende stimmen alle Ebenen wieder.'}
];
const sideCycle=['F','R','B','L'];
export const rotateMove=(m,amount=0)=>sideCycle.includes(m[0])?sideCycle[(sideCycle.indexOf(m[0])+amount+4)%4]+m.slice(1):m;
const rotateSeq=(seq,v)=>seq.map(m=>rotateMove(m,v));
let tail=[];
for(let i=layers.length-1;i>=0;i--){
 const l=layers[i];l.moves=movesOf(l.algorithm);l.targetSeq=[...tail];tail=[...tail,...inverseSeq(l.moves)];l.startSeq=[...tail];
}
const basics={id:'basics',title:'Den Würfel verstehen',subtitle:'Mittelfarben und Vierteldrehungen',startSeq:['R'],targetSeq:[],moves:["R'"],indices:allIndices,focus:'R',goal:'Finde die verdrehte Ebene und drehe sie zurück.',text:'Der Würfel hat sechs feste Mittelfarben, zwölf Kanten mit zwei und acht Ecken mit drei Farben. Eine Vierteldrehung bewegt eine ganze Ebene. Das Zeichen ’ bedeutet gegen den Uhrzeigersinn, immer direkt auf die Seite geschaut.',why:'Die Mittelpunkte bleiben an ihrem Platz. Sie verraten, welche Farbe auf die jeweilige Seite gehört.'};
export const exam={id:'exam',title:'Abschlussprüfung',subtitle:'Ein gemischter Würfel, ohne Hilfen',goal:'Löse alle sechs Seiten selbstständig.',text:'Wende die erlernte Methode an. Beginne beim weißen Kreuz und arbeite dich Schicht für Schicht weiter. Es gibt keine Zeitvorgabe.',why:'Du sollst den Würfel verstehen, nicht möglichst schnell fertig werden.',indices:allIndices,focus:'U'};
export const lessons=[basics,...layers,exam];
export const required=lessons.filter(l=>l.id!=='exam');
export const lessonById=id=>lessons.find(l=>l.id===id);
export function createExercise(id,variant=0,examSequence=null){
 const lesson=lessonById(id);if(!lesson)throw Error('Unbekannte Lektion');
 if(id==='exam')return {...lesson,variant:0,startSeq:examSequence??scramble(20),target:SOLVED,moves:[],test:goals.solved};
 const v=((variant%4)+4)%4,targetSeq=rotateSeq(lesson.targetSeq,v);
 let startSeq=rotateSeq(lesson.startSeq,v),moves=rotateSeq(lesson.moves,v);
 // Extra variants are generated from the same technique, never from an arbitrary invalid facelet state.
 if(variant>=4&&variant<12){
  const candidate=variant<8?[...moves,...moves]:inverseSeq(moves);
  const base=[...targetSeq,...inverseSeq(candidate)],state=stateFromMoves(base);
  const idx=required.findIndex(l=>l.id===id),previous=idx>1?goals[required[idx-1].id]:()=>true;
  if(previous(state)&&!(id==='basics'?goals.solved:goals[id])(state)&&state!==stateFromMoves(startSeq)){
   startSeq=base;moves=candidate;
  }else variant=v;
 }else variant=v;
 const target=stateFromMoves(targetSeq);
 const test=id==='basics'?goals.solved:goals[id];
 return {...lesson,variant,startSeq,moves,target,test,focus:rotateMove(lesson.focus,v)[0]};
}
export function objectiveMet(id,state){
 const l=lessonById(id);return !!l&&(id==='basics'||id==='exam'?goals.solved(state):goals[id](state));
}
export function isUnlocked(id,p){
 if(id==='exam')return required.every(l=>p.mastered.includes(l.id));
 const i=required.findIndex(l=>l.id===id);
 return i===0||(i>0&&p.completed.includes(required[i-1].id));
}
export const nextLesson=p=>required.find(l=>!p.completed.includes(l.id))||required.find(l=>!p.mastered.includes(l.id))||exam;
export const netFaces=[{f:'U',slot:1},{f:'L',slot:4},{f:'F',slot:5},{f:'R',slot:6},{f:'B',slot:7},{f:'D',slot:9}].map(x=>({...x,index:faces.indexOf(x.f)}));

// Deduplicate actual initial states; only valid distinct exercises are available for adaptive practice.
const variantCache=new Map();
export function variantsFor(id){
 if(variantCache.has(id))return [...variantCache.get(id)];
 const seen=new Set(),out=[];
 for(let v=0;v<12;v++){
  const e=createExercise(id,v),s=stateFromMoves(e.startSeq);
  if(e.variant!==v||seen.has(s))continue;
  seen.add(s);out.push(v);
 }
 variantCache.set(id,out);return [...out];
}
