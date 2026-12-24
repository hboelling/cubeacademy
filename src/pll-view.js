import {ref,computed,watch,onMounted,onUnmounted,nextTick} from 'vue';
import {createScene} from './create-scene.js';
import {faces,colors,names,colorNames,description,inverse,applyMove} from './cube-rules.js';
import {inspectCube} from './physical-rules.js';
import {goals} from './course.js';
import {pllCases,pllPattern,pllGoal,pllTurnImpact,pllVariant,pllQuizChoices,PLL_ALIGNMENT_ID,PLL_FACES,pllPatternKey} from './pll-engine.js';
import {PLL_LIMIT,pllState,pllStats,pllBadges} from './pll-training.js';
import {ollGoal} from './oll-engine.js';
import {ollState} from './oll-training.js';
import {f2lState} from './f2l-training.js';

// The strip colors are actual stickers, not a decorative diagram. All four
// side strips are read left-to-right looking directly at their fixed centers.
function describeStrips(s){return 'Letzte Seitenreihen: '+PLL_FACES.map((f,i)=>colorNames[f]+': '+[...pllPatternKey(s).slice(i*3,i*3+3)].map(c=>colorNames[c]).join(', ')).join('; ');}
const StripPattern={
 props:{state:String,small:Boolean},setup(props){
  const strips=computed(()=>PLL_FACES.map((face,i)=>({face,cells:[...pllPatternKey(props.state).slice(i*3,i*3+3)]})));
  return {strips,colors,colorNames,describeStrips};
 },template:`
 <div class="pll-strips" :class="{small}" role="img" :aria-label="describeStrips(state)">
  <div v-for="s in strips" :key="s.face" class="pll-strip"><div v-if="!small" class="pll-center"><i :style="{background:colors[s.face]}"></i>{{colorNames[s.face]}}</div><div class="pll-strip-cells"><i v-for="(c,i) in s.cells" :key="i" :style="{background:colors[c]}" :class="{match:c===s.face}"></i></div></div>
 </div>`};
const cases=pllCases();
const nameFor=id=>{if(id===PLL_ALIGNMENT_ID)return 'Nur Ebene ausrichten';const i=cases.findIndex(c=>c.id===id);return i<0?'':('Muster '+(i+1));};
const labelFor=c=>c.pattern.headlights+' Eckpaare · '+c.pattern.bars+' Dreier-Reihen';
const date=n=>n?new Date(n).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'}):'Noch nicht geplant';

export const PLLView={
 components:{StripPattern},
 props:{profile:Object,account:Object,academyState:String,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function,transferNotice:String},
 emits:['back','academy','f2l','oll'],
 setup(props){
  const host=ref(null),animation=ref(false),error=ref(''),analysis=ref(null),calculating=ref(false),plan=ref(null),
   filter=ref('Alle'),selected=ref(cases[0].id),quizHeadlights=ref(null),quizBars=ref(null),quizCase=ref(''),
   importOpen=ref(false),importText=ref(''),highlight=ref(null),now=ref(Date.now()),previewSelected=ref(false);
  let worker,scene,alive=true,request=0,requestedState='';
  const active=computed(()=>props.profile.pll.active),stats=computed(()=>pllStats(props.profile.pll,now.value)),
   practicing=computed(()=>active.value?.state==='Aktiv'),
   shown=computed(()=>practicing.value||!previewSelected.value?pllState(active.value)||pllVariant(selected.value,0):pllVariant(selected.value,0)),
   pattern=computed(()=>pllPattern(shown.value)),locked=computed(()=>animation.value||props.busy||props.offline),
   remaining=computed(()=>PLL_LIMIT-(active.value?.turns||0)),
   startingQuiz=computed(()=>practicing.value&&!active.value.assisted&&!active.value.recognition&&!active.value.turns),
   quizChoices=computed(()=>active.value?pllQuizChoices(active.value.caseId,active.value.variant??0):[]),
   nextMove=computed(()=>plan.value?.candidate.moves[plan.value.index]||null),
   upcoming=computed(()=>nextMove.value?description(nextMove.value):null),
   impact=computed(()=>nextMove.value&&!animation.value?pllTurnImpact(shown.value,nextMove.value):null),
   currentBlock=computed(()=>{if(!plan.value)return null;let start=0;for(const b of plan.value.candidate.blocks){const end=start+b.moves.length;if(plan.value.index<end)return {...b,start,end};start=end;}return null;}),
   catalog=computed(()=>cases.filter(c=>filter.value==='Alle'||String(c.pattern.headlights)===filter.value)),
   selectedCase=computed(()=>cases.find(c=>c.id===selected.value)),
   ollResult=computed(()=>ollState(props.profile.oll.active)),f2lResult=computed(()=>f2lState(props.profile.f2l.active)),
   canImport=s=>typeof s==='string'&&ollGoal(s)&&!pllGoal(s),
   caseLabel=computed(()=>nameFor(pattern.value.id)),resultItem=computed(()=>stats.value.items[active.value?.caseId]),
   dueText=computed(()=>date(resultItem.value?.dueAt)),
   purpose=computed(()=>{
    const b=currentBlock.value,i=impact.value;if(!b||!i)return '';
    if(b.id==='turn'||b.id==='half')return 'Richte die gelbe Ebene relativ zu den festen Seitenmitten aus. Dadurch ändern sich die Positionen, nicht die Ausrichtung der gelben Fläche.';
    if(!i.protected)return 'Dieser Zwischenzug öffnet vorübergehend einen gelösten Bereich oder dreht gelbe Sticker aus der Fläche. Die restliche Teilfolge stellt F2L und OLL wieder her.';
    if(b.end===plan.value.index+1)return 'Schließe den Teilblock ab. Die gelbe Fläche und die ersten zwei Ebenen bleiben korrekt; prüfe nun die neuen Steinpositionen.';
    return 'Bewege die beteiligten Steine in ihre vorbereitenden Positionen. Entscheidend ist, welche Ecken und Kanten nach dem gesamten Block an ihren Zielplätzen stehen.';
   });
  function draw(){
   if(!scene||!alive)return;
   scene.render(shown.value);scene.setHint(nextMove.value,highlight.value?.coordinates||impact.value?.pieces[0]?.coordinates);
  }
  function selectPath(candidate){
   if(!candidate?.moves.length)return;
   plan.value={candidate,index:0,expected:shown.value};highlight.value=null;draw();
  }
  function invalidate(){request++;analysis.value=null;plan.value=null;calculating.value=false;requestedState='';highlight.value=null;}
  function analyze(){
   invalidate();
   if(!practicing.value||!active.value.assisted||!worker||!ollGoal(shown.value)){draw();return;}
   calculating.value=true;requestedState=shown.value;worker.postMessage({id:request,state:requestedState});draw();
  }
  function setupWorker(){
   worker=new Worker(new URL('./pll.worker.js',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>{
    if(!alive||data.id!==request||shown.value!==requestedState||!active.value?.assisted||!practicing.value)return;
    calculating.value=false;if(data.error){error.value=data.error;return;}
    analysis.value=data.result;selectPath(data.result.paths.find(p=>p.id===data.result.recommended));draw();
   };
   worker.onerror=()=>{calculating.value=false;error.value='Der Rechenassistent ist nicht verfügbar. Du kannst weiterhin selbst drehen.';};
  }
  async function send(input){
   error.value='';const ok=await props.action(input);if(!ok&&alive)error.value='Aktion konnte nicht gespeichert werden. Prüfe deinen aktuellen Trainingsstand.';
   now.value=Date.now();return ok;
  }
  async function start(source,guided=true,id=selected.value,initial=null){
   if(locked.value||practicing.value)return;animation.value=true;
   try{
    const input=source==='import'?{kind:'start',source,initial}:source==='case'?{kind:'start',source,guided,caseId:id}:{kind:'start',source,guided};
    if(await send(input)){previewSelected.value=false;quizHeadlights.value=null;quizBars.value=null;quizCase.value='';await nextTick();scene?.focus('D');}
   }finally{animation.value=false;analyze();}
  }
  async function importState(){
   const initial=importText.value.replace(/\s+/g,'').toUpperCase(),v=inspectCube(initial);
   if(!v.ok){error.value=v.message;return;}
   if(!ollGoal(initial)){error.value='Löse zuerst F2L und richte die gelbe Fläche vollständig aus (OLL).';return;}
   if(pllGoal(initial)){error.value='Der Würfel ist bereits vollständig gelöst.';return;}
   await start('import',true,null,initial);
  }
  async function act(kind,move){
   if(locked.value||!practicing.value)return;const a=active.value,before=shown.value,oldPlan=plan.value,
    animated=kind==='turn'?move:kind==='undo'&&a.history.length?inverse(a.history.at(-1)):null,
    following=kind==='turn'&&oldPlan?.expected===before&&nextMove.value===move;
   animation.value=true;
   try{
    if(await send({kind,runId:a.runId,...(kind==='turn'?{move}:kind==='recognize'?{headlights:quizHeadlights.value,bars:quizBars.value,caseChoice:quizCase.value}:{})})){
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
  return {goals,ollGoal,host,animation,error,analysis,calculating,plan,filter,selected,quizHeadlights,quizBars,quizCase,quizChoices,importOpen,importText,active,stats,practicing,shown,pattern,locked,remaining,startingQuiz,nextMove,upcoming,impact,currentBlock,catalog,selectedCase,ollResult,f2lResult,canImport,caseLabel,resultItem,dueText,purpose,faces,colors,colorNames,names,start,act,choose,chooseCase,mark,importState,nameFor,labelFor,pllPattern,date,pllBadges,resetView:()=>scene?.resetView(),faceView:()=>scene?.focus('D'),suffixes:['',"'","2"],filters:['Alle','0','1','2','3','4']};
 },
 template:`
 <main class="method-page pll-page" id="pll-content">
  <header class="method-header"><div><div class="eyebrow">PLL · PERMUTATION OF THE LAST LAYER</div><h1>Die letzten Steine an ihren Platz.</h1><p>Die gelbe Fläche ist bereits orientiert. Ordne jetzt die vier Ecken und vier Kanten den passenden Seitenmitten zu und löse den Würfel vollständig.</p></div><div class="method-header-actions"><button class="btn outline" :disabled="animation||busy" @click="$emit('back')">Zur Lernreise</button><button class="btn outline" :disabled="animation||busy" @click="$emit('oll')">OLL-Coach</button><button class="btn outline" :disabled="animation||busy" @click="$emit('academy')">Academy</button></div></header><WhyMode mode="pll"/><section class="panel why-coach"><WhyTechnique id="pll"/></section>
  <div class="cfop-progress" aria-label="CFOP-Lernpfad"><span>{{goals.cross(shown)?'✓':'↻'}} Kreuz</span><span>{{goals.middle(shown)?'✓':'↻'}} F2L</span><span>{{ollGoal(shown)?'✓':'↻'}} OLL</span><strong>PLL · Letzter Schritt</strong></div>
  <div class="method-overview panel"><div><span class="eyebrow">MUSTER BEHERRSCHT</span><strong>{{stats.mastered}} / 21</strong></div><div><span class="eyebrow">FÄLLIGE WIEDERHOLUNGEN</span><strong>{{stats.due}}</strong></div><div><span class="eyebrow">KOMPETENZ-XP</span><strong>{{stats.xp}} / 315 XP</strong></div><div><span class="eyebrow">SPEICHERUNG</span><strong>{{account?'ObjyDB-Konto':'Gastmodus'}}</strong></div></div>
  <p v-if="transferNotice&&!error" class="sync-banner" role="status">{{transferNotice}}</p><p v-if="storageError&&!account" class="sync-banner warning" role="alert">Lokale Speicherung momentan nicht verfügbar.</p><p v-if="offline||error" class="sync-banner warning" role="alert">{{error||'Online-Verbindung unterbrochen. Deine Runde bleibt erhalten.'}}</p>
  <section v-if="!practicing" class="panel method-title f2l-start"><div><h2>{{active?.state==='Bestanden'?'Würfel vollständig gelöst!':'Starte dein PLL-Training'}}</h2><p v-if="active?.state==='Bestanden'">{{active.turns}} ausgeführte Züge · {{active.assisted?'Mit Coach – ohne Kompetenz-XP':active.recognition?.correct?'Richtig erkannt und selbstständig gelöst':'Selbstständig gelöst, Mustererkennung noch festigen'}}. Nächste Wiederholung: {{dueText}}.<span v-if="resultItem?.bestMoves"> Persönlicher Rekord: {{resultItem.bestMoves}} Züge.</span></p><p v-else>Beginne mit einer adaptiven Übung oder übernimm einen Würfel, dessen erste zwei Ebenen und gelbe Orientierung korrekt sind.</p></div><div class="method-buttons"><button class="btn primary" :disabled="locked" @click="start('adaptive',true)">Mit Coach lernen</button><button class="btn outline" :disabled="locked" @click="start('adaptive',false)">Muster selbst erkennen</button><button class="btn outline" :disabled="locked||!canImport(ollResult)" @click="start('import',true,null,ollResult)">OLL-Ergebnis übernehmen</button><button class="btn outline" :disabled="locked||!canImport(f2lResult)" @click="start('import',true,null,f2lResult)">F2L-Ergebnis übernehmen</button><button class="btn outline" :disabled="locked||!canImport(academyState)" @click="start('import',true,null,academyState)">Academy-Würfel übernehmen</button><button class="btn subtle" :disabled="locked" @click="importOpen=!importOpen">Zustand eingeben</button></div><div v-if="importOpen" class="f2l-import"><label for="pll-state">54 Sticker in URFDLB-Reihenfolge (je 9 Felder, zeilenweise)</label><textarea id="pll-state" v-model="importText" maxlength="100" placeholder="UUUUUUUUU RRRRRRRRR FFFFFFFFF DDDDDDDDD LLLLLLLLL BBBBBBBBB"></textarea><button class="btn outline" :disabled="locked" @click="importState">Zustand prüfen und übernehmen</button></div></section>
  <section class="panel method-board oll-board">
   <div class="method-visual"><div class="method-cube-head"><span class="eyebrow">{{practicing?'DEIN TRAININGSWÜRFEL':'WÜRFELANSICHT'}}</span><button class="btn subtle" @click="resetView">Ansicht zurücksetzen</button></div><div class="method-render dock-cube" ref="host" aria-label="Interaktiver 3D-PLL-Würfel"></div><div class="method-view-bar"><button class="btn outline" :disabled="animation" @click="faceView">Gelbe Ebene ansehen</button><span>{{active?.turns||0}} Züge</span></div>
    <div class="method-checkpoints"><span :class="{done:pattern.middle}">{{pattern.middle?'✓':'○'}} Erste zwei Ebenen</span><span :class="{done:pattern.oriented}">{{pattern.oriented?'✓':'○'}} Gelb orientiert</span><span :class="{done:pattern.complete}">{{pattern.complete?'✓':'○'}} Würfel gelöst</span></div>
    <TurnDock v-if="practicing" :pad="!startingQuiz" :disabled="locked||remaining===0||startingQuiz" :highlight="startingQuiz?null:nextMove" :next="startingQuiz?null:nextMove" :can-undo="startingQuiz?null:!(locked||!active.history.length||remaining===0)" :note="startingQuiz?'Erkenne zuerst das Muster':'Wähle eine Drehung'" @turn="m=>act('turn',m)" @next="m=>act('turn',m)" @undo="act('undo')"/><div v-if="practicing" class="method-turns dock-alt"><div v-for="face in faces" :key="face"><span><i :style="{background:colors[face]}"></i>{{colorNames[face]}}</span><button v-for="suffix in suffixes" :key="suffix" class="btn outline" :disabled="locked||remaining===0||startingQuiz" :aria-label="names[face]+' '+(suffix==='2'?'180 Grad':suffix?'gegen Uhrzeigersinn':'im Uhrzeigersinn')" @click="act('turn',face+suffix)">{{face+suffix}}</button></div></div>
    <div v-if="practicing" class="method-buttons"><button class="btn outline" :disabled="locked||!active.history.length||remaining===0" @click="act('undo')">Rückgängig</button><button class="btn subtle" :disabled="locked" @click="act('abandon')">Übung beenden</button><span>{{remaining}} Züge verfügbar</span></div>
   </div>
   <div class="method-coach"><h2>{{startingQuiz?'Welche Seitenreihen erkennst du?':'Die vier Seitenreihen'}}</h2><p>Vergleiche die drei Sticker der gelben Schicht auf jeder Seite mit der festen Mittelfarbe.</p><div class="pll-pattern-board"><StripPattern :state="shown"/><p v-if="!startingQuiz"><strong>{{pattern.oriented?caseLabel:'Teilfolge geöffnet'}}</strong> · {{pattern.headlights}} gleichfarbige Eckpaare · {{pattern.bars}} gleichfarbige Dreier-Reihen</p><p v-if="!startingQuiz">{{pattern.corners}} / 4 Ecken · {{pattern.edges}} / 4 Kanten am Zielplatz</p></div>
    <template v-if="practicing">
     <div v-if="startingQuiz" class="method-next"><h3>Erkenne das Permutationsmuster</h3><p>Auf wie vielen Seiten haben die beiden äußeren Sticker die gleiche Farbe (Eckpaare)? Wie viele Seiten zeigen drei gleichfarbige Sticker in der Reihe?</p><label>Gleichfarbige Eckpaare</label><div class="oll-quiz-options"><button v-for="n in [0,1,2,3,4]" :key="n" class="btn outline" :class="{active:quizHeadlights===n}" :aria-pressed="quizHeadlights===n" @click="quizHeadlights=n">{{n}}</button></div><label>Gleichfarbige Dreier-Reihen</label><div class="oll-quiz-options"><button v-for="n in [0,1,2,3,4]" :key="n" class="btn outline" :class="{active:quizBars===n}" :aria-pressed="quizBars===n" @click="quizBars=n">{{n}}</button></div><p>Welches vollständige Seitenmuster passt? Eine zyklische Drehung der Ebene und entsprechend gedrehte Zielfarben zählen zum selben Muster.</p><div class="pll-quiz-patterns"><button v-for="(c,i) in quizChoices" :key="c.id" class="btn outline" :class="{active:quizCase===c.id}" :aria-pressed="quizCase===c.id" :aria-label="'Musteroption '+(i+1)" @click="quizCase=c.id"><StripPattern :state="c.state" small/><span>{{['A','B','C','D'][i]}}</span></button></div><button class="btn primary" :disabled="locked||quizHeadlights===null||quizBars===null||!quizCase" @click="act('recognize')">Muster überprüfen</button></div>
     <div v-if="active.recognition" class="method-effect"><strong>{{active.recognition.correct?'✓ Muster richtig erkannt':'Muster noch nicht ganz richtig'}}</strong><p>Startmuster: {{labelFor({pattern:pllPattern(active.initial)})}}.</p><StripPattern v-if="!active.recognition.correct" :state="active.initial" small/></div>
     <div v-if="!active.assisted" class="method-effect"><h3>Ohne Coach</h3><p>Löse den Würfel mit eigenen Drehungen. Hilfe ist jederzeit verfügbar; danach zählt dieser Versuch nicht mehr für Kompetenz-XP.</p><button class="btn outline" :disabled="locked" @click="act('hint')">Coach einschalten</button></div>
     <p v-if="calculating" role="status">Berechne geprüfte PLL-Wege aus deinem aktuellen Muster …</p>
     <div v-if="!pattern.oriented&&!plan&&active.assisted" class="method-next"><h3>PLL-Voraussetzung noch geöffnet</h3><p>Nutze Rückgängig oder stelle F2L und OLL selbst wieder her. Sobald beide Voraussetzungen stimmen, berechnet der Coach einen neuen PLL-Weg.</p></div>
     <div v-if="plan&&currentBlock" class="method-next"><span class="eyebrow">{{currentBlock.stage}}</span><h3>{{currentBlock.title}}</h3><p>{{currentBlock.reason}}</p><div class="oll-comparison pll-comparison"><div><StripPattern :state="currentBlock.beforeState" small/><small>Vor dem Block</small></div><span>→</span><div><StripPattern :state="currentBlock.endState" small/><small>Nach dem Block</small></div></div><p>{{currentBlock.before.corners}} → {{currentBlock.after.corners}} Ecken · {{currentBlock.before.edges}} → {{currentBlock.after.edges}} Kanten am Zielplatz</p><div class="method-sequence" aria-label="Aktueller Teilblock"><span v-for="(move,i) in currentBlock.moves" :key="i" :class="{completed:i+currentBlock.start<plan.index,current:i+currentBlock.start===plan.index}">{{move}}</span></div><p>Gesamtweg: {{plan.index}} / {{plan.candidate.moves.length}} Züge · Blockende bei {{currentBlock.end}}</p>
      <template v-if="upcoming&&impact&&!animation"><strong>{{nextMove}} · {{upcoming.title}}</strong><p>{{upcoming.direction}}. {{upcoming.detail}}</p><p><strong>Warum jetzt?</strong> {{purpose}}</p><div class="method-effect"><p>{{impact.protected?'✓ F2L und Gelborientierung nach diesem Zug erhalten.':'Gelöstes Muster wird vorübergehend geöffnet.'}}</p><button v-for="p in impact.pieces.slice(0,3)" :key="p.key" class="btn outline oll-piece" @click="mark(p)">{{p.label}}: {{p.from}} → {{p.to}}. Ziel: {{p.target}}</button></div></template>
      <button class="btn primary" :disabled="locked||remaining===0||!nextMove" @click="act('turn',nextMove)">Nächsten Zug animieren</button>
     </div>
    </template>
    <div v-if="pattern.complete" class="method-success pll-victory" role="status"><strong>✓ Würfel vollständig gelöst!</strong><p>Alle sechs Flächen stimmen. Weißes Kreuz, F2L, OLL und PLL sind abgeschlossen.</p><button class="btn outline" :disabled="locked" @click="$emit('back')">Zur Lernreise</button></div>
   </div>
  </section>
  <section v-if="practicing&&active.assisted&&analysis?.paths.length" class="panel method-compare f2l-compare"><div class="eyebrow">GLEICHER START · VOLLSTÄNDIG GELÖSTER WÜRFEL</div><h2>Zwei Lernwege vergleichen</h2><p>Der Schritt-für-Schritt-Weg platziert zunächst Ecken, danach Kanten. Der direkte Weg ist zugoptimiert innerhalb der unterstützten Teilfolgen – nicht garantiert global optimal.</p><div class="oll-route-grid"><article v-for="p in analysis.paths" :key="p.id" :class="{chosen:plan?.candidate.id===p.id}"><span class="eyebrow">{{p.id==='twoLook'?'LERNEMPFEHLUNG':'ALTERNATIVE'}}</span><h3>{{p.title}}</h3><strong>{{p.moves.length}} Züge</strong><p>{{p.blocks.length}} Teilblöcke</p><button class="btn outline" :disabled="locked||plan?.index!==0" @click="choose(p)">{{plan?.candidate.id===p.id?'Ausgewählt':'Diesen Weg lernen'}}</button></article></div><p v-if="plan?.index>0">Der Vergleich gilt für den Start dieser Folge. Schließe sie ab oder nutze eine eigene Drehung, um neu zu analysieren.</p></section>
  <section v-if="!practicing" class="panel oll-catalog"><div class="oll-catalog-head"><div><h2>21 Permutationsmuster</h2><p>Die Seitensticker unterscheiden die Fälle. Drehungen vor und nach PLL gehören zum gleichen Muster. Die Nummern entsprechen dem Academy-Katalog, nicht den klassischen PLL-Namen.</p></div><label>Eckpaare filtern<select v-model="filter"><option v-for="f in filters" :key="f">{{f}}</option></select></label></div><div class="oll-cases pll-cases"><button v-for="c in catalog" :key="c.id" :class="{chosen:selected===c.id,mastered:stats.done.includes(c.id)}" :disabled="locked" @click="chooseCase(c.id)"><StripPattern :state="c.state" small/><strong>{{nameFor(c.id)}}</strong><span>{{stats.done.includes(c.id)?'✓ Gefestigt':(stats.items[c.id]?.independent.length||0)+' / 2 Varianten'}}</span><small v-if="stats.items[c.id]?.dueAt">Wiederholung: {{date(stats.items[c.id].dueAt)}}</small></button></div><div class="oll-catalog-actions"><strong>{{nameFor(selected)}} · {{labelFor(selectedCase)}}</strong><button class="btn primary" :disabled="locked" @click="start('case',true,selected)">Dieses Muster lernen</button><button class="btn outline" :disabled="locked" @click="start('case',false,selected)">Dieses Muster selbst üben</button></div></section>
  <section class="panel method-personal"><h2>Dein Kompetenzprofil</h2><p>{{stats.recognized}} richtig erkannte Startmuster · {{stats.solo}} selbstständige Lösungen · {{stats.guided}} geführte Lösungen. Pro Muster bekommst du 15 XP, wenn du zwei unterschiedliche Varianten richtig erkennst und ohne Coach vollständig löst. Wiederholungen werden nach 1, 3, 7 und 14 Tagen eingeplant.</p><div class="method-awards"><article v-for="b in pllBadges" :key="b.id" :class="{earned:b.earned(profile)}"><strong>{{b.icon}} {{b.title}}</strong><span>{{b.earned(profile)?'Verdient':'Noch nicht verdient'}}</span><p>{{b.desc}}</p></article></div></section>
 </main>`
};
