import {ref,computed,watch,onMounted,onUnmounted,nextTick} from 'vue';
import {createScene} from './create-scene.js';
import {faces,colors,names,colorNames,description,inverse,applyMove,grid} from './cube-rules.js';
import {inspectCube} from './physical-rules.js';
import {goals} from './course.js';
import {ollCases,ollPattern,ollGoal,ollTurnImpact,ollVariant,ollQuizChoices} from './oll-engine.js';
import {OLL_LIMIT,OLL_SHAPES,ollState,ollStats,ollBadges} from './oll-training.js';
import {f2lState} from './f2l-training.js';

// Unfold the four side strips around the D face. Green/front is at the top
// and red/right at the right, matching the fixed D face sticker coordinates.
const stickerAt=(face,x,z)=>grid.findIndex(g=>g.face===face&&g.pos[0]===x&&g.pos[1]===-1&&g.pos[2]===z);
const patternCells=[];
for(let row=0;row<5;row++)for(let col=0;col<5;col++){
 let index=-1;
 if(row>=1&&row<=3&&col>=1&&col<=3)index=27+(row-1)*3+col-1;
 else if(row===0&&col>=1&&col<=3)index=stickerAt('F',col-2,1);
 else if(row===4&&col>=1&&col<=3)index=stickerAt('B',col-2,-1);
 else if(col===0&&row>=1&&row<=3)index=stickerAt('L',-1,2-row);
 else if(col===4&&row>=1&&row<=3)index=stickerAt('R',1,2-row);
 patternCells.push({row,col,index});
}
function describePattern(state){
 const rowNames=['vorn','Mitte','hinten'],columns=['links','Mitte','rechts'];
 const label=c=>c.row===0?'Rand vorn '+columns[c.col-1]:c.row===4?'Rand hinten '+columns[c.col-1]:c.col===0?'Rand links '+rowNames[c.row-1]:c.col===4?'Rand rechts '+rowNames[c.row-1]:'Fläche '+rowNames[c.row-1]+' '+columns[c.col-1];
 return 'Gelbes Orientierungsmuster. Gelb an: '+patternCells.filter(c=>c.index>=0&&state[c.index]==='D').map(label).join(', ');
}
const Pattern={props:{state:String,small:Boolean},setup:()=>({patternCells,describePattern}),template:`
<div class="oll-pattern" :class="{small}" role="img"  :aria-label="describePattern(state)"><span v-for="c in patternCells" :key="c.row+':'+c.col" :class="{empty:c.index<0,yellow:c.index>=0&&state[c.index]==='D',side:c.row===0||c.row===4||c.col===0||c.col===4}"></span></div>`};
const cases=ollCases();
const labelFor=c=>c.pattern.shape+' · '+c.pattern.cornerCount+(c.pattern.cornerCount===1?' Ecke':' Ecken')+' gelb';
const nameFor=id=>{const i=cases.findIndex(c=>c.id===id);return i<0?'':('Muster '+(i+1));};
const date=n=>n?new Date(n).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'}):'Noch nicht geplant';

export const OLLView={
 components:{Pattern},
 props:{profile:Object,account:Object,academyState:String,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function,transferNotice:String},
 emits:['back','academy','f2l','pll'],
 setup(props){
  const host=ref(null),animation=ref(false),error=ref(''),analysis=ref(null),calculating=ref(false),plan=ref(null),
   filter=ref('Alle'),selected=ref(cases[0].id),quizShape=ref(''),quizCorners=ref(null),quizCase=ref(''),importOpen=ref(false),importText=ref(''),highlight=ref(null),now=ref(Date.now()),previewSelected=ref(false);
  let worker,scene,alive=true,request=0,requestedState='';
  const active=computed(()=>props.profile.oll.active),stats=computed(()=>ollStats(props.profile.oll,now.value)),
   practicing=computed(()=>active.value?.state==='Aktiv'),shown=computed(()=>practicing.value||!previewSelected.value?ollState(active.value)||ollVariant(selected.value,0):ollVariant(selected.value,0)),
   pattern=computed(()=>ollPattern(shown.value)),locked=computed(()=>animation.value||props.busy||props.offline),
   remaining=computed(()=>OLL_LIMIT-(active.value?.turns||0)),
   startingQuiz=computed(()=>practicing.value&&!active.value.assisted&&!active.value.recognition&&!active.value.turns),
   quizChoices=computed(()=>active.value?ollQuizChoices(active.value.caseId,active.value.variant??0):[]),
   nextMove=computed(()=>plan.value?.candidate.moves[plan.value.index]||null),
   upcoming=computed(()=>nextMove.value?description(nextMove.value):null),
   impact=computed(()=>nextMove.value&&!animation.value?ollTurnImpact(shown.value,nextMove.value):null),
   currentBlock=computed(()=>{if(!plan.value)return null;let start=0;for(const b of plan.value.candidate.blocks){const end=start+b.moves.length;if(plan.value.index<end)return {...b,start,end};start=end;}return null;}),
   catalog=computed(()=>cases.filter(c=>filter.value==='Alle'||filter.value===c.pattern.shape)),
   selectedCase=computed(()=>cases.find(c=>c.id===selected.value)),
   f2lResult=computed(()=>f2lState(props.profile.f2l.active)),
   canImport=s=>typeof s==='string'&&goals.middle(s)&&!ollGoal(s),
   caseLabel=computed(()=>nameFor(pattern.value.id)),
   resultItem=computed(()=>stats.value.items[active.value?.caseId]),
   dueText=computed(()=>date(resultItem.value?.dueAt)),
   purpose=computed(()=>{
    const b=currentBlock.value,i=impact.value;if(!b||!i)return '';
    if(b.id==='turn'||b.id==='half')return 'Richte das Muster relativ zu den festen Seitenmitten aus. Diese Drehung allein ändert keine Anzahl passend orientierter Steine.';
    if(!i.protected)return 'Dieser Zwischenzug bewegt gelöste Steine kurz aus den ersten zwei Ebenen. Die restliche Teilfolge stellt sie wieder her.';
    if(b.end===plan.value.index+1)return 'Schließe den Teilblock ab. Die ersten zwei Ebenen stimmen wieder; jetzt kannst du das neue gelbe Muster prüfen.';
    return i.before.faceCount===i.after.faceCount?'Dieser Zug bereitet die Position und Drehung der gelben Zielsteine für den restlichen Teilblock vor.':'Beobachte, welche gelben Sticker ihre Ausrichtung ändern. Entscheidend ist das verifizierte Ergebnis des gesamten Blocks.';
   });
  function draw(){
   if(!scene||!alive)return;
   scene.render(shown.value);
   const coords=highlight.value?.coordinates||impact.value?.pieces[0]?.coordinates;
   scene.setHint(nextMove.value,coords);
  }
  function selectPath(candidate){
   if(!candidate?.moves.length)return;
   plan.value={candidate,index:0,expected:shown.value};highlight.value=null;draw();
  }
  function invalidate(){request++;analysis.value=null;plan.value=null;calculating.value=false;requestedState='';highlight.value=null;}
  function analyze(){
   invalidate();
   if(!practicing.value||!active.value.assisted||!worker){draw();return;}
   if(!goals.middle(shown.value)){draw();return;}
   calculating.value=true;requestedState=shown.value;worker.postMessage({id:request,state:requestedState});draw();
  }
  function setupWorker(){
   worker=new Worker(new URL('./oll.worker.js',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>{
    if(!alive||data.id!==request||shown.value!==requestedState||!active.value?.assisted||!practicing.value)return;
    calculating.value=false;if(data.error){error.value=data.error;return;}
    analysis.value=data.result;selectPath(data.result.paths.find(p=>p.id===data.result.recommended));
    draw();
   };
   worker.onerror=()=>{calculating.value=false;error.value='Der Rechenassistent ist nicht verfügbar. Du kannst weiterhin selbst drehen.';};
  }
  async function send(input){
   error.value='';const ok=await props.action(input);
   if(!ok&&alive)error.value='Aktion konnte nicht gespeichert werden. Prüfe deinen aktuellen Trainingsstand.';
   now.value=Date.now();return ok;
  }
  async function start(source,guided=true,id=selected.value,initial=null){
   if(locked.value||practicing.value)return;
   animation.value=true;
   try{
    const input=source==='import'?{kind:'start',source,initial}:source==='case'?{kind:'start',source,guided,caseId:id}:{kind:'start',source,guided};
    if(await send(input)){previewSelected.value=false;quizShape.value='';quizCorners.value=null;quizCase.value='';await nextTick();scene?.focus('D');}
   }finally{animation.value=false;analyze();}
  }
  async function importState(){
   const initial=importText.value.replace(/\s+/g,'').toUpperCase(),v=inspectCube(initial);
   if(!v.ok){error.value=v.message;return;}
   if(!goals.middle(initial)){error.value='Löse zuerst die ersten zwei Ebenen (F2L).';return;}
   if(ollGoal(initial)){error.value='Die gelbe Fläche ist schon vollständig orientiert.';return;}
   await start('import',true,null,initial);
  }
  async function act(kind,move){
   if(locked.value||!practicing.value)return;
   const a=active.value,before=shown.value,oldPlan=plan.value,
    animated=kind==='turn'?move:kind==='undo'&&a.history.length?inverse(a.history.at(-1)):null,
    following=kind==='turn'&&oldPlan?.expected===before&&nextMove.value===move;
   animation.value=true;
   try{
    if(await send({kind,runId:a.runId,...(kind==='turn'?{move}:kind==='recognize'?{shape:quizShape.value,corners:quizCorners.value,caseChoice:quizCase.value}:{})})){
     await nextTick();if(!alive)return;
     if(animated&&applyMove(before,animated)===shown.value&&scene){scene.render(before);await scene.turn(animated,400);}
     if(following&&active.value?.runId===a.runId&&practicing.value&&shown.value===applyMove(before,move)&&oldPlan.index+1<oldPlan.candidate.moves.length){
      plan.value={...oldPlan,index:oldPlan.index+1,expected:shown.value};highlight.value=null;
     }else analyze();
    }else if(shown.value!==before)analyze();
   }finally{animation.value=false;draw();}
  }
  function choose(candidate){if(!locked.value&&plan.value?.index===0)selectPath(candidate);}
  function chooseCase(id){if(!locked.value&&!practicing.value){selected.value=id;previewSelected.value=true;draw();}}
  function mark(piece){if(!locked.value){highlight.value=piece;draw();}}
  watch([shown,()=>active.value?.runId,()=>active.value?.assisted,()=>props.account?.email],()=>{if(!animation.value)analyze();});
  onMounted(()=>{scene=createScene(host.value,()=>{});scene.focus('D');try{setupWorker();}catch{error.value='Der Rechenassistent ist nicht verfügbar.';}analyze();});
  onUnmounted(()=>{alive=false;worker?.terminate();scene?.dispose();scene=null;});
  return {goals,host,animation,error,analysis,calculating,plan,filter,selected,quizShape,quizCorners,quizCase,quizChoices,importOpen,importText,active,stats,practicing,shown,pattern,locked,remaining,startingQuiz,nextMove,upcoming,impact,currentBlock,catalog,selectedCase,f2lResult,canImport,caseLabel,resultItem,dueText,purpose,faces,colors,colorNames,names,start,act,choose,chooseCase,mark,importState,nameFor,labelFor,ollPattern,date,ollBadges,OLL_SHAPES,resetView:()=>scene?.resetView(),faceView:()=>scene?.focus('D'),suffixes:['',"'","2"],shapeFilters:['Alle','Kreuz','Linie','Winkel','Punkt']};
 },
 template:`
 <main class="method-page oll-page" id="oll-content">
  <header class="method-header"><div><div class="eyebrow">OLL · ORIENTATION OF THE LAST LAYER</div><h1>Erkenne das gelbe Muster.</h1><p>Die ersten zwei Ebenen bleiben am Ende jeder Teilfolge gelöst. Richte erst die gelbe Fläche aus – die seitlichen Farben sind erst bei PLL an der Reihe.</p></div><div class="method-header-actions"><button class="btn outline" :disabled="animation||busy" @click="$emit('back')">Zur Lernreise</button><button class="btn outline" :disabled="animation||busy" @click="$emit('f2l')">F2L-Coach</button><button class="btn outline" :disabled="animation||busy" @click="$emit('academy')">Academy</button></div></header><WhyMode mode="oll"/><section class="panel why-coach"><WhyTechnique id="oll"/></section>
  <div class="method-overview panel"><div><span class="eyebrow">MUSTER BEHERRSCHT</span><strong>{{stats.mastered}} / 57</strong></div><div><span class="eyebrow">FÄLLIGE WIEDERHOLUNGEN</span><strong>{{stats.due}}</strong></div><div><span class="eyebrow">KOMPETENZ-XP</span><strong>{{stats.xp}} / 570 XP</strong></div><div><span class="eyebrow">SPEICHERUNG</span><strong>{{account?'ObjyDB-Konto':'Gastmodus'}}</strong></div></div>
  <p v-if="transferNotice&&!error" class="sync-banner" role="status">{{transferNotice}}</p><p v-if="storageError&&!account" class="sync-banner warning" role="alert">Lokale Speicherung momentan nicht verfügbar.</p><p v-if="offline||error" class="sync-banner warning" role="alert">{{error||'Online-Verbindung unterbrochen. Deine Runde bleibt erhalten.'}}</p>
  <section v-if="!practicing" class="panel method-title f2l-start"><div><h2>{{active?.state==='Bestanden'?'Gelbe Fläche orientiert!':'Starte dein Mustertraining'}}</h2><p v-if="active?.state==='Bestanden'">{{active.turns}} ausgeführte Züge · {{active.assisted?'Mit Coach – ohne Kompetenz-XP':active.recognition?.correct?'Richtig erkannt und selbstständig orientiert':'Selbstständig orientiert, Mustererkennung noch festigen'}}. Nächste Wiederholung: {{dueText}}.<span v-if="resultItem?.bestMoves"> Persönlicher Rekord: {{resultItem.bestMoves}} Züge.</span></p><p v-else>Die adaptive Übung wählt fällige Wiederholungen zuerst, anschließend neue Muster vom gelben Kreuz bis zum Punkt. Oder nimm deinen eigenen Würfel, wenn F2L bereits stimmt.</p></div><div class="method-buttons"><button class="btn primary" :disabled="locked" @click="start('adaptive',true)">Mit Coach lernen</button><button class="btn outline" :disabled="locked" @click="start('adaptive',false)">Muster selbst erkennen</button><button class="btn outline" :disabled="locked||!canImport(f2lResult)" @click="start('import',true,null,f2lResult)">F2L-Ergebnis übernehmen</button><button class="btn outline" :disabled="locked||!canImport(academyState)" @click="start('import',true,null,academyState)">Academy-Würfel übernehmen</button><button class="btn subtle" :disabled="locked" @click="importOpen=!importOpen">Zustand eingeben</button></div><div v-if="importOpen" class="f2l-import"><label for="oll-state">54 Sticker in URFDLB-Reihenfolge (je 9 Felder, zeilenweise)</label><textarea id="oll-state" v-model="importText" maxlength="100" placeholder="UUUUUUUUU RRRRRRRRR FFFFFFFFF DDDDDDDDD LLLLLLLLL BBBBBBBBB"></textarea><button class="btn outline" :disabled="locked" @click="importState">Zustand prüfen und übernehmen</button></div></section>
  <section class="panel method-board oll-board">
   <div class="method-visual"><div class="method-cube-head"><span class="eyebrow">{{practicing?'DEIN TRAININGSWÜRFEL':'WÜRFELANSICHT'}}</span><button class="btn subtle" @click="resetView">Ansicht zurücksetzen</button></div><div class="method-render dock-cube" ref="host" aria-label="Interaktiver 3D-OLL-Würfel"></div><div class="method-view-bar"><button class="btn outline" :disabled="animation" @click="faceView">Gelbe Fläche ansehen</button><span>{{active?.turns||0}} Züge</span></div>
    <div class="method-checkpoints"><span :class="{done:pattern.middle}">{{pattern.middle?'✓':'○'}} Erste zwei Ebenen</span><span :class="{done:pattern.middle&&pattern.edgeCount===4}">{{pattern.middle&&pattern.edgeCount===4?'✓':'○'}} Gelbes Kreuz</span><span :class="{done:pattern.complete}">{{pattern.complete?'✓':'○'}} Gelb orientiert</span></div>
    <TurnDock v-if="practicing" :pad="!startingQuiz" :disabled="locked||remaining===0||startingQuiz" :highlight="startingQuiz?null:nextMove" :next="startingQuiz?null:nextMove" :can-undo="startingQuiz?null:!(locked||!active.history.length||remaining===0)" :note="startingQuiz?'Erkenne zuerst das Muster':'Wähle eine Drehung'" @turn="m=>act('turn',m)" @next="m=>act('turn',m)" @undo="act('undo')"/><div v-if="practicing" class="method-turns dock-alt"><div v-for="face in faces" :key="face"><span><i :style="{background:colors[face]}"></i>{{colorNames[face]}}</span><button v-for="suffix in suffixes" :key="suffix" class="btn outline" :disabled="locked||remaining===0||startingQuiz" :aria-label="names[face]+' '+(suffix==='2'?'180 Grad':suffix?'gegen Uhrzeigersinn':'im Uhrzeigersinn')" @click="act('turn',face+suffix)">{{face+suffix}}</button></div></div>
    <div v-if="practicing" class="method-buttons"><button class="btn outline" :disabled="locked||!active.history.length||remaining===0" @click="act('undo')">Rückgängig</button><button class="btn subtle" :disabled="locked" @click="act('abandon')">Übung beenden</button><span>{{remaining}} Züge verfügbar</span></div>
   </div>
   <div class="method-coach"><h2>{{startingQuiz?'Welche Form erkennst du?':'Das gelbe Orientierungsmuster'}}</h2><div class="oll-current-pattern"><div><Pattern :state="shown"/><p class="oll-pattern-key">Gelb = Gelbsticker · Rand = Seitenflächen · vorne oben</p></div><div v-if="!startingQuiz"><strong>{{pattern.middle?pattern.shape:'Teilfolge geöffnet'}}</strong><p>{{pattern.edgeCount}} / 4 Kanten · {{pattern.cornerCount}} / 4 Ecken ausgerichtet</p><p>{{pattern.faceCount}} / 9 gelbe Sticker auf der Fläche</p><p v-if="pattern.middle&&caseLabel">{{caseLabel}} (Academy-Katalog)</p></div></div>
    <template v-if="practicing">
     <div v-if="startingQuiz" class="method-next"><h3>Erkenne den Startzustand</h3><p>Welche Form bilden die vier Kanten auf der gelben Fläche? Wie viele der vier Ecken zeigen bereits Gelb nach unten? Zähle nicht die Mitte.</p><div class="oll-quiz-options"><button v-for="shape in OLL_SHAPES" :key="shape" class="btn outline" :class="{active:quizShape===shape}" :aria-pressed="quizShape===shape" @click="quizShape=shape">{{shape}}</button></div><div class="oll-quiz-options"><button v-for="n in [0,1,2,3,4]" :key="n" class="btn outline" :class="{active:quizCorners===n}" :aria-pressed="quizCorners===n" @click="quizCorners=n">{{n}} {{n===1?'Ecke':'Ecken'}}</button></div><p>Welches vollständige Muster passt? Vergleiche auch die gelben Seitensticker. Das Muster darf um 90°, 180° oder 270° gedreht sein.</p><div class="oll-quiz-patterns"><button v-for="(choice,i) in quizChoices" :key="choice.id" class="btn outline" :class="{active:quizCase===choice.id}" :aria-pressed="quizCase===choice.id" :aria-label="'Musteroption '+(i+1)" @click="quizCase=choice.id"><Pattern :state="choice.state" small/><span>{{['A','B','C','D'][i]}}</span></button></div><button class="btn primary" :disabled="locked||!quizShape||quizCorners===null||!quizCase" @click="act('recognize')">Muster überprüfen</button></div>
     <div v-if="active.recognition" class="method-effect"><strong>{{active.recognition.correct?'✓ Muster richtig erkannt':'Muster noch nicht ganz richtig'}}</strong><p>Startmuster: {{active.recognition.correct?active.recognition.shape+' · '+active.recognition.corners+' Ecken': 'Vergleiche das ursprüngliche Muster mit der korrekten Form, Eckzahl und den gelben Randstickern.'}}</p><div v-if="!active.recognition.correct" class="oll-answer"><Pattern :state="active.initial" small/><span>{{labelFor({pattern:ollPattern(active.initial)})}}</span></div></div>
     <div v-if="!active.assisted" class="method-effect"><h3>Ohne Coach</h3><p>Erkenne das Muster und löse es mit eigenen Drehungen. Hilfe ist jederzeit verfügbar; danach zählt dieser Versuch nicht mehr für Kompetenz-XP.</p><button class="btn outline" :disabled="locked" @click="act('hint')">Coach einschalten</button></div>
     <p v-if="calculating" role="status">Berechne geprüfte OLL-Wege aus deinem aktuellen Muster …</p>
     <div v-if="!pattern.middle&&!plan&&active.assisted" class="method-next"><h3>Erste zwei Ebenen noch geöffnet</h3><p>Der aktuelle Zustand liegt außerhalb eines geprüften OLL-Teilblocks. Nutze Rückgängig, bis die ersten zwei Ebenen wiederhergestellt sind, oder löse sie selbst. Danach wird der Coach neu berechnen.</p></div>
     <div v-if="plan&&currentBlock" class="method-next"><span class="eyebrow">{{currentBlock.stage}}</span><h3>{{currentBlock.title}}</h3><p>{{currentBlock.reason}}</p><div class="oll-comparison"><div><Pattern :state="currentBlock.beforeState" small/><small>Vor dem Block</small></div><span>→</span><div><Pattern :state="currentBlock.endState" small/><small>Nach dem Block</small></div></div><p>{{currentBlock.before.edgeCount}} → {{currentBlock.after.edgeCount}} Kanten · {{currentBlock.before.cornerCount}} → {{currentBlock.after.cornerCount}} Ecken orientiert</p><div class="method-sequence" aria-label="Aktueller Teilblock"><span v-for="(move,i) in currentBlock.moves" :key="i" :class="{completed:i+currentBlock.start<plan.index,current:i+currentBlock.start===plan.index}">{{move}}</span></div><p>Gesamtweg: {{plan.index}} / {{plan.candidate.moves.length}} Züge · Blockende bei {{currentBlock.end}}</p>
      <template v-if="upcoming&&impact&&!animation"><strong>{{nextMove}} · {{upcoming.title}}</strong><p>{{upcoming.direction}}. {{upcoming.detail}}</p><p><strong>Warum jetzt?</strong> {{purpose}}</p><div class="method-effect"><p>Gelbe Sticker auf D: {{impact.before.faceCount}} → {{impact.after.faceCount}}.</p><p>{{impact.protected?'✓ Erste zwei Ebenen am Ende dieses Zugs gelöst.':'Die ersten zwei Ebenen sind nach diesem Zug vorübergehend geöffnet.'}}</p><button v-for="p in impact.pieces.slice(0,3)" :key="p.key" class="btn outline oll-piece" @click="mark(p)">{{p.label}}: {{p.fromFace}} → {{p.toFace}}</button></div></template>
      <button class="btn primary" :disabled="locked||remaining===0||!nextMove" @click="act('turn',nextMove)">Nächsten Zug animieren</button>
     </div>
    </template>
    <div v-if="pattern.complete" class="method-success" role="status">✓ OLL abgeschlossen. Gelbe Fläche vollständig orientiert; erste zwei Ebenen stimmen. <template v-if="goals.solved(shown)"> Der gesamte Würfel ist bereits gelöst!</template><template v-else> Jetzt folgt PLL.<div v-if="active?.state==='Bestanden'" class="method-buttons"><button class="btn primary" :disabled="locked" @click="$emit('pll')">Weiter zum PLL-Coach</button></div></template></div>
   </div>
  </section>
  <section v-if="practicing&&active.assisted&&analysis?.paths.length" class="panel method-compare f2l-compare"><div class="eyebrow">GLEICHER START · GLEICHES ORIENTIERUNGSZIEL</div><h2>Zwei Lernwege vergleichen</h2><p>Der Schritt-für-Schritt-Weg richtet zuerst Kanten, dann Ecken aus. Der direkte Weg optimiert die Zugzahl innerhalb der verfügbaren Teilblöcke und kann gleich lang sein. Er ist nicht garantiert global optimal.</p><div class="oll-route-grid"><article v-for="p in analysis.paths" :key="p.id" :class="{chosen:plan?.candidate.id===p.id}"><span class="eyebrow">{{p.id==='twoLook'?'LERNEMPFEHLUNG':'ALTERNATIVE'}}</span><h3>{{p.title}}</h3><strong>{{p.moves.length}} Züge</strong><p>{{p.blocks.length}} Teilblöcke</p><button class="btn outline" :disabled="locked||plan?.index!==0" @click="choose(p)">{{plan?.candidate.id===p.id?'Ausgewählt':'Diesen Weg lernen'}}</button></article></div><p v-if="plan?.index>0">Der Vergleich bezieht sich auf den Start des aktuellen Weges. Schließe ihn ab oder nutze eine eigene Drehung, um neu zu analysieren.</p></section>
  <section v-if="!practicing" class="panel oll-catalog"><div class="oll-catalog-head"><div><h2>57 Orientierungsmuster</h2><p>Die gelben Sticker auf Fläche und Rand unterscheiden die Fälle; Drehungen der gelben Ebene zählen zum gleichen Muster. Die Nummern sind die Academy-Katalogreihenfolge, keine offiziellen OLL-Nummern.</p></div><label>Form anzeigen<select v-model="filter"><option v-for="f in shapeFilters" :key="f">{{f}}</option></select></label></div><div class="oll-cases"><button v-for="c in catalog" :key="c.id" :class="{chosen:selected===c.id,mastered:stats.done.includes(c.id)}" :disabled="locked" @click="chooseCase(c.id)"><Pattern :state="c.state" small/><strong>{{nameFor(c.id)}}</strong><span>{{stats.done.includes(c.id)?'✓ Gefestigt':(stats.items[c.id]?.independent.length||0)+' / 2 Varianten'}}</span><small v-if="stats.items[c.id]?.dueAt">Wiederholung: {{date(stats.items[c.id].dueAt)}}</small></button></div><div class="oll-catalog-actions"><strong>{{nameFor(selected)}} · {{labelFor(selectedCase)}}</strong><button class="btn primary" :disabled="locked" @click="start('case',true,selected)">Dieses Muster lernen</button><button class="btn outline" :disabled="locked" @click="start('case',false,selected)">Dieses Muster selbst üben</button></div></section>
  <section class="panel method-personal"><h2>Dein Kompetenzprofil</h2><p>{{stats.recognized}} richtig erkannte Startmuster · {{stats.solo}} selbstständige Lösungen · {{stats.guided}} geführte Lösungen. Pro Muster bekommst du 10 XP, wenn du zwei unterschiedliche Varianten richtig erkennst und ohne Coach orientierst. Erfolgreiche Wiederholungen werden nach 1, 3, 7 und 14 Tagen eingeplant.</p><div class="method-awards"><article v-for="b in ollBadges" :key="b.id" :class="{earned:b.earned(profile)}"><strong>{{b.icon}} {{b.title}}</strong><span>{{b.earned(profile)?'Verdient':'Noch nicht verdient'}}</span><p>{{b.desc}}</p></article></div></section>
 </main>`
};
