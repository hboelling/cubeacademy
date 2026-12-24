import {ref,computed,watch,onMounted,onUnmounted,nextTick} from 'vue';
import {whyForMethod} from './why.js';
import {createScene} from './create-scene.js';
import {faces,colors,names,colorNames,description,inverse} from './cube-rules.js';
import {netFaces} from './course.js';
import {methodStages,methodLessons,methodCase,methodFrames,methodComparison,methodPieces,methodCheckpoint,methodGoal,methodMoveEffect,methodGoalText} from './method-catalog.js';
import {methodState,methodStats,recommendMethod,methodBadges,METHOD_MOVE_LIMIT} from './methods.js';

const MethodNet={props:{state:String,marked:{type:Array,default:()=>[]}},setup:()=>({netFaces,colors}),template:`
 <div class="cube-net method-net" aria-label="Würfelnetz"><div v-for="nf in netFaces" :key="nf.f" class="net-face" :style="{gridColumn:(nf.slot%4)+1,gridRow:Math.floor(nf.slot/4)+1}"><i v-for="n in 9" :key="n" :class="{marked:marked.includes(nf.index*9+n-1)}" :style="{background:colors[state[nf.index*9+n-1]]}"></i></div></div>`};

export const MethodView={
 components:{MethodNet},
 props:{profile:Object,account:Object,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function},
 emits:['back','academy'],
 setup(props){
  const stats=computed(()=>methodStats(props.profile.methods)),active=computed(()=>props.profile.methods.active),
   practicing=computed(()=>active.value?.state==='Aktiv'),
   selected=ref(active.value?.lesson||recommendMethod(props.profile)),variant=ref(active.value?.state==='Bestanden'?active.value.variant:0),route=ref('combined'),
   cursor=ref(0),showResult=ref(active.value?.state==='Bestanden'),host=ref(null),animation=ref(false),playing=ref(false),error=ref(''),marked=ref(0);
  let scene,alive=true,playToken=0;
  const lesson=computed(()=>methodLessons.find(l=>l.id===selected.value)),
   example=computed(()=>methodCase(selected.value,practicing.value?active.value.variant:variant.value)),
   comparison=computed(()=>methodComparison(example.value)),
   moves=computed(()=>route.value==='separate'&&comparison.value?comparison.value.separate:example.value.reference),
   frames=computed(()=>methodFrames(example.value,moves.value)),
   shown=computed(()=>practicing.value||showResult.value&&active.value?.lesson===selected.value&&active.value.state==='Bestanden'?methodState(active.value):frames.value[cursor.value]||example.value.initial),
   pieces=computed(()=>methodPieces(example.value,shown.value)),
   checkpoint=computed(()=>methodCheckpoint(shown.value)),
   locked=computed(()=>props.busy||animation.value||playing.value),
   inputLocked=computed(()=>locked.value||props.offline),
   remaining=computed(()=>METHOD_MOVE_LIMIT-(active.value?.turns||0)),
   nextMove=computed(()=>{
    if(!practicing.value)return showResult.value?null:moves.value[cursor.value]||null;
    const a=active.value;
    if(!a.assisted||!a.history.every((move,i)=>move===example.value.reference[i]))return null;
    return example.value.reference[a.history.length]||null;
   }),
   upcoming=computed(()=>nextMove.value?description(nextMove.value):null),
   effect=computed(()=>nextMove.value?methodMoveEffect(example.value,shown.value,nextMove.value):null),
   currentResult=computed(()=>active.value?.lesson===selected.value&&active.value?.state==='Bestanden'?active.value:null),
   selectedStats=computed(()=>stats.value.items[selected.value]),
   recommended=computed(()=>recommendMethod(props.profile)),
   goalMet=computed(()=>methodGoal(selected.value,shown.value));
  function draw(){
   if(!scene||!alive)return;
   scene.render(shown.value);
   scene.setHint(nextMove.value,pieces.value[marked.value]?.coordinates);
  }
  function stop(){playing.value=false;playToken++;}
  function resetDemo(){stop();showResult.value=false;cursor.value=0;route.value='combined';marked.value=0;draw();}
  function choose(id){
   if(locked.value||practicing.value)return;
   selected.value=id;variant.value=0;resetDemo();scene?.focus(example.value.focus);
  }
  function chooseVariant(v){if(locked.value||practicing.value)return;variant.value=Number(v);resetDemo();}
  function selectRoute(value){if(locked.value||practicing.value)return;showResult.value=false;route.value=value;cursor.value=0;draw();}
  function mark(i){marked.value=i;draw();}
  function goStart(){if(!locked.value){showResult.value=false;cursor.value=0;draw();}}
  async function demoStep(){
   if(practicing.value||animation.value||!scene)return;
   if(showResult.value){showResult.value=false;cursor.value=0;draw();}
   if(cursor.value>=moves.value.length)return;
   animation.value=true;
   try{await scene.turn(moves.value[cursor.value],420);if(alive)cursor.value++;}
   finally{animation.value=false;draw();}
  }
  async function play(){
   if(playing.value){stop();return;}
   if(locked.value||practicing.value)return;
   if(showResult.value||cursor.value>=moves.value.length){showResult.value=false;cursor.value=0;}draw();playing.value=true;const token=++playToken;
   while(alive&&token===playToken&&cursor.value<moves.value.length){await demoStep();if(token===playToken)await new Promise(r=>setTimeout(r,160));}
   if(token===playToken)playing.value=false;
  }
  async function send(input){
   error.value='';
   const ok=await props.action(input);
   if(!ok&&alive)error.value='Aktion konnte nicht gespeichert werden. Prüfe deinen aktuellen Trainingsstand.';
   return ok;
  }
  async function start(){
   if(inputLocked.value||practicing.value)return;
   if(await send({kind:'start',lesson:selected.value})){await nextTick();cursor.value=0;marked.value=0;draw();scene?.focus(example.value.focus);}
  }
  async function runAction(kind,move){
   if(inputLocked.value||!practicing.value)return;
   const a=active.value,oldState=shown.value,animationMove=kind==='turn'?move:kind==='undo'&&a.history.length?inverse(a.history.at(-1)):null;
   animation.value=true;
   try{
    if(await send({kind,runId:a.runId,...(kind==='turn'?{move}:{})})){
     await nextTick();
     // Animate the acknowledged transition, never a rejected server action.
     if(alive&&animationMove&&scene){scene.render(oldState);await scene.turn(animationMove,420);}
     if(alive&&active.value?.state!=='Aktiv'){showResult.value=active.value?.state==='Bestanden';cursor.value=0;variant.value=a.variant;route.value='combined';}
    }
   }finally{animation.value=false;draw();}
  }
  watch(()=>active.value?.runId,()=>{if(practicing.value){showResult.value=false;selected.value=active.value.lesson;cursor.value=0;route.value='combined';marked.value=0;}});
  watch(()=>props.account?.email||null,()=>{stop();if(active.value?.state==='Aktiv')selected.value=active.value.lesson;else selected.value=recommendMethod(props.profile);variant.value=0;resetDemo();});
  watch(shown,()=>{if(!animation.value)draw();});
  onMounted(()=>{scene=createScene(host.value,()=>{});draw();scene.focus(example.value.focus);});
  onUnmounted(()=>{alive=false;stop();scene?.dispose();scene=null;});
  return {whyForMethod,methodStages,methodLessons,methodGoalText,stats,active,practicing,selected,variant,route,cursor,showResult,host,animation,playing,error,marked,lesson,example,comparison,moves,frames,shown,pieces,checkpoint,locked,inputLocked,remaining,nextMove,upcoming,effect,currentResult,selectedStats,recommended,goalMet,methodBadges,faces,colors,names,colorNames,choose,chooseVariant,selectRoute,mark,goStart,demoStep,play,start,runAction,resetView:()=>scene?.resetView(),faceView:()=>scene?.focus('D'),allMoves:['',"'",'2']};
 },
 template:`
 <main class="method-page" id="method-content">
  <header class="method-header"><div><div class="eyebrow">METHODEN-ACADEMY</div><h1>Von einzelnen Steinen zum Lösungsplan.</h1><p>Verstehe Layer by Layer und lerne den Übergang zu CFOP. Nicht auswendig drehen, sondern erkennen, was eine Folge bewirkt.</p></div><div class="method-header-actions"><button class="btn outline" :disabled="locked" @click="$emit('back')">Zur Lernreise</button><button class="btn outline" :disabled="locked" @click="$emit('academy')">Academy</button></div></header><WhyMode mode="methods"/>
  <div class="method-overview panel"><div><span class="eyebrow">METHODEN-FORTSCHRITT</span><strong>{{stats.mastered}} / {{stats.total}} beherrscht</strong></div><div><span class="eyebrow">METHODEN-XP</span><strong>{{stats.xp}} XP</strong></div><div><span class="eyebrow">SPEICHERUNG</span><strong>{{account?'ObjyDB-Konto':'Gastmodus'}}</strong></div><div><span class="eyebrow">DEIN NÄCHSTER SCHRITT</span><strong>{{methodLessons.find(l=>l.id===recommended).title}}</strong></div></div>
  <p v-if="storageError&&!account" class="sync-banner warning" role="alert">Lokale Speicherung momentan nicht verfügbar.</p><p v-if="offline||error" class="sync-banner warning" role="alert">{{error||'Online-Verbindung unterbrochen. Deine Runde bleibt erhalten.'}}</p>
  <div class="panel method-mobile-select"><label for="method-mobile">Lektion auswählen</label><select id="method-mobile" :value="selected" :disabled="locked||practicing" @change="choose($event.target.value)"><optgroup v-for="stage in methodStages" :key="stage.id" :label="stage.title"><option v-for="item in methodLessons.filter(l=>l.stage===stage.id)" :key="item.id" :value="item.id">{{item.title}}</option></optgroup></select></div>
  <div class="method-shell">
   <aside class="panel method-sidebar"><h2>Dein Methodenpfad</h2><p>Weiß bleibt oben, Gelb unten. Alle Drehungen beziehen sich auf die festen Mittelfarben.</p>
    <section v-for="stage in methodStages" :key="stage.id" class="method-stage-group"><h3>{{stage.title}} <small>{{stage.short}}</small></h3><p>{{stage.text}}</p><button v-for="item in methodLessons.filter(l=>l.stage===stage.id)" :key="item.id" class="method-lesson" :class="{active:selected===item.id}" :disabled="locked||practicing" @click="choose(item.id)"><span>{{item.title}}</span><small>{{stats.done.includes(item.id)?'✓ Gefestigt':(stats.items[item.id]?.independent.length||0)+' / 2 Varianten'}}</small></button></section>
   </aside>
   <div class="method-workspace">
    <section class="panel method-title"><div><div class="eyebrow">{{lesson.stage==='beginner'?'ANFÄNGERMETHODE':lesson.stage.toUpperCase()}}</div><h2>{{lesson.title}}</h2><p>{{lesson.why}}</p><WhyTechnique :id="whyForMethod[lesson.id]" :lead="false"/><p class="method-goal-text"><strong>Ziel:</strong> {{methodGoalText[lesson.goal]}}</p></div><button v-if="!practicing" class="btn primary" :disabled="inputLocked" @click="start">Neue Variante selbst üben</button><span v-else class="method-mode">{{active.assisted?'Geführte Übung':'Selbstständige Übung'}} · Variante {{active.variant+1}}</span></section>
    <section class="panel method-board"><div class="method-visual"><div class="method-cube-head"><span class="eyebrow">{{practicing?'DEIN WÜRFEL':showResult?'DEIN ERGEBNIS':'ANIMIERTES LERNBEISPIEL'}}</span><button class="btn subtle" @click="resetView">Ansicht zurücksetzen</button></div><div class="method-render dock-cube" ref="host" aria-label="Interaktiver 3D-Methodenwürfel"></div><div class="method-view-bar"><button class="btn outline" :disabled="animation" @click="faceView">Gelbe Seite ansehen</button><span>{{practicing||showResult?active.turns+' ausgeführte Züge':cursor+' / '+moves.length+' Züge'}}</span></div><MethodNet :state="shown" :marked="pieces.flatMap(p=>p.indices)"/></div>
     <div class="method-coach"><h3>Was passiert mit den Steinen?</h3>
      <template v-if="pieces.length"><button v-for="(piece,i) in pieces" :key="piece.key" class="method-piece" :class="{active:marked===i}" :disabled="animation" @click="mark(i)"><strong>{{piece.label}}</strong><span>Jetzt: {{piece.position}}</span><span>Ziel: {{piece.target}}</span><small>{{piece.exact?'✓ Richtig eingesetzt':'Noch nicht am Ziel'}}</small></button></template>
      <div class="method-checkpoints"><span v-for="item in [['cross','Weißes Kreuz'],['first','Erste Ebene'],['middle','Erste zwei Ebenen'],['yellowCross','Gelbes Kreuz'],['oll','Gelb orientiert'],['solved','Vollständig gelöst']]" :key="item[0]" :class="{done:checkpoint[item[0]]}">{{checkpoint[item[0]]?'✓':'○'}} {{item[1]}}</span></div>
      <div v-if="upcoming" class="method-next"><span class="eyebrow">NÄCHSTER ZUG</span><strong>{{nextMove}} · {{upcoming.title}}</strong><p>{{upcoming.direction}}. {{upcoming.detail}}</p><div v-if="effect" class="method-effect"><p v-for="piece in effect.pieces" :key="piece.label"><strong>{{piece.label}}</strong>: {{piece.gained?'erreicht seinen Zielplatz.':piece.lost?'verlässt kurz seinen Zielplatz.':piece.changed?piece.from+' → '+piece.to+(piece.orientationChanged?' · Ausrichtung ändert sich.':'.'):'bleibt unverändert.'}}</p><p v-if="effect.goal">Dieser Zug erreicht das Zwischenziel.</p><p v-else-if="effect.lost.length">Ein bereits erreichter Meilenstein wird vorübergehend geöffnet. Beurteile die vollständige Folge.</p><p v-else-if="!effect.pieces.length">Beobachte den neuen Würfelzustand und kontrolliere die Meilensteine nach dem Zug.</p></div></div>
      <div v-if="goalMet" class="method-success" role="status">✓ Zwischenziel erreicht.</div>
      <template v-if="!practicing"><label for="method-variant">Beispielvariante</label><select id="method-variant" :value="variant" :disabled="locked" @change="chooseVariant($event.target.value)"><option v-for="n in 4" :key="n" :value="n-1">Variante {{n}}</option></select>
       <div v-if="comparison" class="method-route-toggle"><button class="btn outline" :class="{active:route==='combined'}" :disabled="locked" @click="selectRoute('combined')">F2L-Paarweg</button><button class="btn outline" :class="{active:route==='separate'}" :disabled="locked" @click="selectRoute('separate')">Ecke + Kante einzeln</button></div>
       <p v-if="comparison&&route==='separate'">{{cursor<example.beginner[0].moves.length?'Phase 1: Ecke einzeln einsetzen':'Phase 2: mittlere Kante einzeln einsetzen'}}</p><div class="method-sequence" aria-label="Zugfolge"><span v-for="(move,i) in moves" :key="i" :class="{completed:i<cursor,current:i===cursor}">{{move}}</span></div>
       <div class="method-buttons"><button class="btn primary" :disabled="locked||!showResult&&cursor>=moves.length" @click="demoStep">Nächsten Zug zeigen</button><button class="btn outline" :disabled="animation&&!playing" @click="play">{{playing?'Pause':'Folge animieren'}}</button><button class="btn subtle" :disabled="locked" @click="goStart">Vom Anfang</button></div>
      </template>
      <template v-else><p>{{remaining}} Züge bis zum Übungslimit. Finde selbst eine Folge zum angegebenen Ziel; auch ein anderer Weg ist richtig, wenn der Würfelzustand stimmt.</p><TurnDock :disabled="inputLocked||remaining===0" :highlight="active.assisted?nextMove:null" :next="active.assisted?nextMove:null" :can-undo="!(inputLocked||!active.history.length||remaining===0)" note="Wähle eine Drehung" @turn="m=>runAction('turn',m)" @next="m=>runAction('turn',m)" @undo="runAction('undo')"/><div class="method-turns dock-alt"><div v-for="face in faces" :key="face"><span><i :style="{background:colors[face]}"></i>{{colorNames[face]}}</span><button v-for="suffix in allMoves" :key="suffix" class="btn outline" :disabled="inputLocked||remaining===0" :aria-label="names[face]+' '+(suffix==='2'?'180 Grad':suffix?'gegen den Uhrzeigersinn':'im Uhrzeigersinn')" @click="runAction('turn',face+suffix)">{{face+suffix}}</button></div></div>
       <div class="method-buttons"><button class="btn outline" :disabled="inputLocked||!active.history.length||remaining===0" @click="runAction('undo')">Rückgängig</button><button v-if="!active.assisted" class="btn outline" :disabled="inputLocked" @click="runAction('hint')">Hinweis anzeigen</button><button v-if="active.assisted&&nextMove" class="btn primary" :disabled="inputLocked||remaining===0" @click="runAction('turn',nextMove)">Referenzzug ausführen</button><button v-if="active.assisted&&!nextMove" class="btn outline" :disabled="inputLocked" @click="runAction('reset')">Zum Start der Referenz</button><button class="btn subtle" :disabled="inputLocked" @click="runAction('abandon')">Übung beenden</button></div>
      </template>
     </div>
    </section>
    <section v-if="currentResult&&!practicing" class="panel method-result" role="status"><h2>✓ Übung bestanden</h2><p>{{currentResult.turns}} ausgeführte Züge · {{currentResult.assisted?'Mit Hilfe – keine Kompetenz-XP':'Ohne Hilfe – Variante nachgewiesen'}}</p><p>{{selectedStats?.independent.length||0}} verschiedene selbstständige Varianten. {{stats.done.includes(selected)?'Lektion gefestigt! 20 XP einmalig verdient.':'Löse zwei unterschiedliche Varianten ohne Hinweis für 20 XP.'}}</p><button class="btn primary" :disabled="inputLocked" @click="start">Andere Variante üben</button></section>
    <section v-if="comparison&&!practicing" class="panel method-compare"><div class="eyebrow">GLEICHER START · GLEICHES ZWISCHENZIEL</div><h2>Zwei Lösungswege vergleichen</h2><p>Halbe Drehungen zählen als ein Zug. Es sind geprüfte Referenzwege, keine Garantie für die kürzeste Lösung.</p><div class="method-compare-grid"><article><h3>Layer by Layer</h3><strong>{{comparison.separateCount}} Züge</strong><p>Ecke und Kante getrennt</p><MethodNet :state="comparison.endA"/><button class="btn outline" :disabled="locked" @click="selectRoute('separate')">Weg ansehen</button></article><article><h3>F2L</h3><strong>{{comparison.combinedCount}} Züge</strong><p>Beide im gemeinsamen Schlitz</p><MethodNet :state="comparison.endB"/><button class="btn outline" :disabled="locked" @click="selectRoute('combined')">Weg ansehen</button></article></div><div class="method-comparison-note">{{comparison.saved>0?'In diesem Fall spart der Paarweg '+comparison.saved+' Züge.':comparison.saved===0?'Beide Wege benötigen hier gleich viele Züge.':'Hier ist die schichtweise Referenz kürzer.'}} {{comparison.goalA&&comparison.goalB?'Beide erreichen das Ziel: die ersten zwei Ebenen sind gelöst.':''}} {{comparison.same?'Der gesamte Endzustand ist identisch.':'Die letzte Ebene kann sich unterscheiden.'}}</div></section>
    <section class="panel method-personal"><h2>Deine Lernempfehlung</h2><p v-if="selectedStats?.bestMoves!==null&&selectedStats?.bestMoves!==undefined">Dein bisher kürzester selbstständiger Versuch: {{selectedStats.bestMoves}} ausgeführte Züge. {{selectedStats.bestMoves>example.reference.length?'Beobachte in der Referenz, welche vorbereitenden Drehungen du vereinfachen könntest.':'Versuche dieselbe Idee bei einer anderen Variante.'}}</p><p v-else>Spiele das Beispiel ab, verfolge die Zielsteine und übe anschließend eine gedrehte Variante ohne Hinweise.</p><p>Die zehn Lektionen zeigen ausgewählte Fälle; dies ist keine vollständige CFOP-Algorithmensammlung.</p><div class="method-awards"><article v-for="badge in methodBadges" :key="badge.id" :class="{earned:badge.earned(profile)}"><strong>{{badge.icon}} {{badge.title}}</strong><span>{{badge.earned(profile)?'Verdient':'Noch nicht verdient'}}</span><p>{{badge.desc}}</p></article></div></section>
   </div>
  </div>
 </main>`
};
