import {ref,computed,watch,onMounted,onUnmounted,nextTick} from 'vue';
import {createScene} from './create-scene.js';
import {faces,colors,names,colorNames,description,inverse,applyMove,SOLVED} from './cube-rules.js';
import {PHASES,MAX_MOVES,MAX_PLANS,independenceStats,replayIndependence,independenceBadges} from './independence.js';
import {patternFeedback} from './independence-guide.js';
const phaseName=id=>id==='full'?'Vollständiger Würfel':PHASES.find(p=>p.id===id)?.title||'';
const modeName=mode=>mode==='solo'?'Selbstständig':'Mit Lerncoach';
const formatDate=t=>new Date(t).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'});
const helpNames=['Keine Hilfe','Ziel in Worten','Muster erkennen','Animierter Lösungszug'];
const Net={props:{state:String,label:String},setup(props){return {faces,colors,colorNames};},template:`
 <div class="self-net" role="img" :aria-label="label"><div v-for="(face,i) in faces" :key="face" class="self-net-face"><span>{{colorNames[face]}}</span><div><i v-for="(c,j) in state.slice(i*9,i*9+9)" :key="j" :style="{background:colors[c]}"></i></div></div></div>`};

export const IndependenceView={
 components:{Net},props:{profile:Object,account:Object,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function},emits:['back'],
 setup(props){
  const host=ref(null),animation=ref(false),error=ref(''),analysis=ref(null),calculating=ref(false),planMoves=ref([]),prediction=ref(null),chosenScope=ref('full'),chosenMode=ref('guided');
  let scene,worker,alive=true,request=0,expected='';
  const active=computed(()=>props.profile.independence.active),v=computed(()=>replayIndependence(active.value)),stats=computed(()=>independenceStats(props.profile.independence)),
   practicing=computed(()=>active.value?.state==='Aktiv'),guided=computed(()=>active.value?.mode==='guided'),
   shown=computed(()=>v.value?.state||SOLVED),locked=computed(()=>props.busy||props.offline||animation.value),
   phase=computed(()=>PHASES.find(p=>p.id===v.value?.phase)),help=computed(()=>guided.value?v.value?.help??0:0),
   nextMove=computed(()=>analysis.value?.moves[0]||null),why=computed(()=>nextMove.value?description(nextMove.value):null),
   feedback=computed(()=>guided.value&&help.value>=2&&phase.value?patternFeedback(shown.value,phase.value.id):''),
   resultRows=computed(()=>v.value?.rows.filter(r=>r.started)||[]),
   recommended=computed(()=>stats.value.rows.find(r=>r.id===stats.value.recommended)),
   review=computed(()=>!!active.value&&!practicing.value);
  function draw(){if(!scene||!alive)return;scene.render(shown.value);scene.setHint(practicing.value&&guided.value&&help.value===3?nextMove.value:null);}
  function clearGuide(){request++;expected='';analysis.value=null;calculating.value=false;}
  function calculate(){
   clearGuide();if(!worker||!practicing.value||!guided.value||help.value!==3){draw();return;}
   calculating.value=true;expected=shown.value;worker.postMessage({id:request,state:expected});draw();
  }
  async function send(input){
   error.value='';const ok=await props.action(input);if(!ok&&alive)error.value='Die Aktion konnte nicht gespeichert werden. Prüfe deinen aktuellen Trainingsstand.';return ok;
  }
  async function start(scope=chosenScope.value,mode=chosenMode.value){
   if(locked.value||practicing.value)return;animation.value=true;
   try{if(await send({kind:'start',scope,mode})){planMoves.value=[];prediction.value=null;await nextTick();scene?.focus(scope==='oll'||scope==='pll'?'D':'U');}}
   finally{animation.value=false;calculate();}
  }
  async function act(kind,extra={}){
   const a=active.value;if(locked.value||!practicing.value||!a)return;
   const before=shown.value,oldGuide=analysis.value,oldPhase=phase.value?.id,wasFollowing=kind==='turn'&&nextMove.value===extra.move;
   const move=kind==='turn'?extra.move:kind==='undo'&&v.value.stack.length?inverse(v.value.stack.at(-1)):null;
   animation.value=true;
   try{
    if(await send({kind,runId:a.runId,...extra})){
     await nextTick();if(!alive)return;
     if(move&&applyMove(before,move)===shown.value&&scene){scene.render(before);await scene.turn(move,365);}
     if(kind==='plan'){planMoves.value=[];prediction.value=null;draw();return;}
     if(kind==='turn'||kind==='undo'||kind==='abandon'){planMoves.value=[];prediction.value=null;}
     if(wasFollowing&&oldGuide?.moves.length>1&&practicing.value&&guided.value&&help.value===3&&phase.value?.id===oldPhase&&shown.value===applyMove(before,move)){
      request++;analysis.value={...oldGuide,moves:oldGuide.moves.slice(1)};expected=shown.value;calculating.value=false;
     }else calculate();
    }else if(shown.value!==before)calculate();
   }finally{animation.value=false;draw();}
  }
  function addPlan(m){if(!locked.value&&planMoves.value.length<4)planMoves.value=[...planMoves.value,m];}
  function submitPlan(){if(planMoves.value.length&&prediction.value!==null)act('plan',{moves:[...planMoves.value],predict:prediction.value});}
  watch([shown,()=>active.value?.runId,()=>props.account?.email],()=>{if(!animation.value)calculate();});
  onMounted(()=>{
   scene=createScene(host.value,()=>{});if(active.value?.scope==='oll'||active.value?.scope==='pll')scene.focus('D');
   try{
    worker=new Worker(new URL('./independence.worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{if(!alive||data.id!==request||shown.value!==expected||!practicing.value||help.value!==3)return;calculating.value=false;if(data.error){error.value=data.error;return;}analysis.value=data.result;draw();};
    worker.onerror=()=>{calculating.value=false;error.value='Der Rechenassistent ist momentan nicht verfügbar.';};
   }catch{error.value='Der Rechenassistent ist momentan nicht verfügbar.';}
   calculate();
  });
  onUnmounted(()=>{alive=false;worker?.terminate();scene?.dispose();scene=null;});
  return {host,animation,error,analysis,calculating,planMoves,prediction,chosenScope,chosenMode,active,v,stats,practicing,guided,shown,locked,phase,help,nextMove,why,feedback,resultRows,recommended,review,PHASES,MAX_MOVES,MAX_PLANS,faces,colors,names,colorNames,phaseName,modeName,formatDate,helpNames,independenceBadges,start,act,addPlan,submitPlan,resetView:()=>scene?.resetView(),faceView:f=>scene?.focus(f),suffixes:['',"'","2"]};
 },
 template:`
 <main class="method-page self-page" id="independence-content">
 <header class="method-header"><div><div class="eyebrow">SELBSTSTÄNDIG LÖSEN</div><h1>Du entscheidest den nächsten Zug.</h1><p>Trainiere mit immer weniger Hilfe. Löse den ganzen Würfel oder festige ein Teilziel, das dir noch schwerfällt.</p></div><div class="method-buttons"><button class="btn outline" :disabled="locked" @click="$emit('back')">Zur Lernreise</button></div></header><WhyMode mode="independence"/>
 <section class="panel method-overview self-overview"><div><span class="eyebrow">SELBSTSTÄNDIGE KOMPLETTLÖSUNGEN</span><strong>{{stats.proofs}} / 2</strong></div><div><span class="eyebrow">KOMPETENZ-XP</span><strong>{{stats.xp}} / 200 XP</strong></div><div><span class="eyebrow">BESTER UNABHÄNGIGER NACHWEIS</span><strong>{{stats.bestMoves===null?'–':stats.bestMoves+' Züge'}}</strong></div><div><span class="eyebrow">SPEICHERUNG</span><strong>{{account?'objyDB':'Gastmodus'}}</strong></div></section>
 <p v-if="offline||error||storageError&&!account" class="sync-banner warning" role="alert">{{error|| (offline?'Online-Verbindung unterbrochen. Versuche werden nicht lokal überschrieben.':'Lokale Speicherung momentan nicht verfügbar.')}}</p>
 <section v-if="!practicing" class="panel self-start">
  <div><h2>{{active?.state==='Bestanden'?'Ziel erreicht!':active?'Versuch auswerten':'Wähle dein Training'}}</h2><p v-if="active">{{phaseName(active.scope)}} · {{modeName(active.mode)}} · {{v.turns}} ausgeführte Züge · {{active.state==='Bestanden'?'Bestanden':active.state==='Limit'?'Zuglimit erreicht':'Abgebrochen'}}.</p><p v-else>Zwei unterschiedliche selbstständig gelöste Komplettwürfel ergeben jeweils 100 XP. Übungen mit Coach helfen dir beim Lernen, zählen aber nicht zum unabhängigen Nachweis.</p></div>
  <div class="self-start-controls"><label>Trainingsziel<select v-model="chosenScope" :disabled="locked"><option value="full">Vollständiger Würfel (20 Mischzüge)</option><option v-for="p in PHASES" :key="p.id" :value="p.id">{{p.title}}</option></select></label><div class="self-mode"><button class="btn outline" :class="{selected:chosenMode==='guided'}" :aria-pressed="chosenMode==='guided'" @click="chosenMode='guided'" :disabled="locked">Adaptiv lernen</button><button class="btn outline" :class="{selected:chosenMode==='solo'}" :aria-pressed="chosenMode==='solo'" @click="chosenMode='solo'" :disabled="locked">Ohne Hilfe testen</button></div><p>{{chosenMode==='solo'?'Kein Coach, keine Analyse, keine Vorschau und kein Undo bis zum Ende. Die Auswertung erscheint erst danach.':'Der Coach passt die Einstiegshilfe an deine letzten Versuche an. Du kannst weitere Hilfe anfordern.'}}</p><button class="btn primary" :disabled="locked" @click="start()">Training starten</button></div>
 </section>
 <section v-if="review" class="panel self-result" aria-live="polite">
  <h2>Dein Versuch im Rückblick</h2><p>Die Etappen zeigen das erstmalige Erreichen eines kumulativen Ziels. Kurzzeitig geöffnete Schichten gelten nicht als Fehler.</p>
  <div class="self-phase-grid"><article v-for="r in resultRows" :key="r.id" class="self-phase"><strong>{{phaseName(r.id)}}</strong><span :class="r.reached?'self-ok':'self-neutral'">{{r.reached?'✓ Ziel erreicht':r.turns||r.plans||r.hints?'Noch offen':'Nicht bearbeitet'}}</span><div>{{r.turns}} Zugaktionen · {{r.loops}} Rückkehr(en) in einen bekannten Zustand</div><div>{{r.undos}} Undo · {{active.scaffold[PHASES.findIndex(p=>p.id===r.id)]+r.hints}} Hilfestufe · {{r.correct}} / {{r.plans}} Plan-Vorhersagen</div><button class="btn outline" :disabled="locked" @click="start(r.id,'guided')">Gezielt üben</button></article></div>
 </section>
 <section class="self-work method-grid">
  <div class="panel method-cube"><div class="method-title"><div><span class="eyebrow">{{practicing?phaseName(active.scope):'WÜRFELANSICHT'}}</span><h2>{{practicing?(guided?'Dein Trainingswürfel':'Dein unabhängiger Versuch'):'Dein Würfel'}}</h2></div><button class="btn outline" @click="resetView">Ansicht zurücksetzen</button></div>
   <div ref="host" class="method-scene dock-cube" aria-label="Interaktiver 3D-Trainingswürfel"></div>
   <div class="method-buttons self-cube-controls"><button class="btn outline" @click="faceView('U')">Weiß ansehen</button><button class="btn outline" @click="faceView('D')">Gelb ansehen</button><span v-if="active">{{v.turns}} / {{MAX_MOVES}} Zugaktionen</span></div>
   <template v-if="practicing">
    <TurnDock :disabled="locked" :highlight="guided&&help===3?nextMove:null" :next="guided&&help===3&&analysis?nextMove:null" :can-undo="guided?!(locked||!v.stack.length):null" note="Wähle eine Drehung" @turn="m=>act('turn',{move:m})" @next="m=>act('turn',{move:m})" @undo="act('undo')"/><div class="method-move-grid dock-alt"><template v-for="face in faces" :key="face"><span><i :style="{background:colors[face]}"></i>{{colorNames[face]}}</span><button v-for="suffix in suffixes" :key="suffix" class="move-btn" :disabled="locked" :aria-label="names[face]+' '+(suffix==='2'?'180 Grad':suffix===&quot;'&quot;?'gegen Uhrzeigersinn':'im Uhrzeigersinn')" @click="act('turn',{move:face+suffix})">{{face+suffix}}</button></template></div>
    <div class="method-buttons"><button v-if="guided" class="btn outline" :disabled="locked||!v.stack.length" @click="act('undo')">Rückgängig</button><button class="btn outline" :disabled="locked" @click="act('abandon')">Versuch beenden</button></div>
   </template>
  </div>
  <div class="self-coach-col">
   <section v-if="practicing&&!guided" class="panel self-coach"><h2>Selbstständig lösen</h2><p>{{active.scope==='full'?'Löse alle sechs Flächen.':PHASES.find(p=>p.id===active.scope).goal}}</p><p>Während dieses Versuchs erhältst du keine Hinweise, Zwischenwertung oder Rückgängig-Funktion. Du kannst frei drehen oder den Versuch beenden.</p><p class="self-neutral">Jede legale Zugfolge, die das vereinbarte Ziel tatsächlich erreicht, zählt.</p></section>
   <template v-else-if="practicing&&guided">
    <section class="panel self-coach"><div class="method-title"><div><span class="eyebrow">ADAPTIVER COACH</span><h2>{{phase?.title}}</h2></div><span class="self-level">{{helpNames[help]}}</span></div>
      <div class="self-steps" aria-label="Erstmals erreichte Teilziele"><div v-for="r in v.rows.filter(x=>x.started)" :key="r.id" :class="{done:r.reached,current:r.id===phase?.id}">{{r.reached?'✓ ':''}}{{phaseName(r.id)}}</div></div>
      <p v-if="help===0">Versuche zunächst, das nächste Teilziel ohne Erklärung zu erreichen.</p><p v-if="help>=1"><strong>Dein Ziel:</strong> {{phase?.goal}}</p><p v-if="feedback" class="self-feedback">{{feedback}}</p>
      <div v-if="help===3" class="self-guidance"><p v-if="calculating">Berechne einen geprüften Teilweg …</p><template v-else-if="analysis&&nextMove"><h3>{{analysis.title}}</h3><p>{{analysis.reason}}</p><div class="self-moves"><span v-for="(m,i) in analysis.moves.slice(0,12)" :key="i" :class="{next:i===0}">{{m}}</span></div><p><strong>{{nextMove}} · {{why.title}}</strong> – {{why.direction}}. {{why.detail}}</p><button class="btn primary" :disabled="locked" @click="act('turn',{move:nextMove})">Nächsten Zug animieren</button></template><p v-else>Kein Teilweg verfügbar. Drehe selbst weiter oder beende den Versuch.</p></div>
      <button v-if="help<3" class="btn outline" :disabled="locked" @click="act('hint')">{{help===0?'Zielhinweis anzeigen':help===1?'Musterhinweis anzeigen':'Konkreten Lösungszug anzeigen'}}</button>
      <p class="self-neutral">Die Einstiegshilfe sinkt nach wiederholten selbstständigen Etappenerfolgen. Weitere Hilfe ist optional.</p>
    </section>
    <section class="panel self-plan"><h2>Was bewirken deine nächsten Züge?</h2><p>Plane bis zu vier Drehungen. Sage voraus, ob sie das aktuelle Teilziel vollständig erreichen. Die Simulation ändert deinen Trainingswürfel nicht.</p><div class="self-plan-seq"><strong v-if="!planMoves.length">Noch keine Züge geplant</strong><span v-for="(m,i) in planMoves" :key="i">{{m}}</span><button class="btn outline" :disabled="locked||!planMoves.length" @click="planMoves=planMoves.slice(0,-1)">Letzten entfernen</button></div><div class="self-plan-buttons"><button v-for="f in faces.flatMap(f=>suffixes.map(s=>f+s))" :key="f" class="move-btn" :disabled="locked||planMoves.length>=4||v.plans>=MAX_PLANS" @click="addPlan(f)">{{f}}</button></div><div class="self-mode"><button class="btn outline" :class="{selected:prediction===true}" :aria-pressed="prediction===true" :disabled="locked" @click="prediction=true">Ziel wird erreicht</button><button class="btn outline" :class="{selected:prediction===false}" :aria-pressed="prediction===false" :disabled="locked" @click="prediction=false">Ziel bleibt offen</button></div><button class="btn primary" :disabled="locked||!planMoves.length||prediction===null||v.plans>=MAX_PLANS" @click="submitPlan">Vorhersage überprüfen</button><p class="self-neutral">{{v.plans}} / {{MAX_PLANS}} Simulationen</p>
    <div v-if="v.lastPlan" class="self-plan-result" role="status"><strong :class="v.lastPlan.correct?'self-ok':'self-neutral'">{{v.lastPlan.correct?'✓ Richtig vorhergesagt':'Noch nicht richtig vorhergesagt'}}</strong><p>{{v.lastPlan.moves.join(' ')}} · {{v.lastPlan.actual?'Das Teilziel wird erreicht.':'Das Teilziel bleibt offen.'}}</p><div class="self-net-compare"><div><span>Vorher – dein Würfel</span><Net :state="shown" label="Aktueller Würfel"/></div><div><span>Nachher – Simulation</span><Net :state="v.lastPlan.after" label="Simulierter Würfel nach geplanter Folge"/></div></div></div>
    </section>
   </template>
   <section v-else class="panel self-coach"><h2>Dein nächster Lernschritt</h2><strong>{{recommended.title}}</strong><p>Die Empfehlung berücksichtigt die letzten beobachteten Versuche je Etappe: erreichte Ziele, benötigte Hilfen, Rückkehr in bekannte Zustände und Abbrüche.</p><button class="btn primary" :disabled="locked" @click="start(recommended.id,'guided')">Empfohlene Übung starten</button><button class="btn outline" :disabled="locked" @click="start(recommended.id,'solo')">Diese Etappe ohne Hilfe testen</button></section>
  </div>
 </section>
 <section v-if="!practicing||guided" class="panel self-skills"><h2>Persönliches Kompetenzprofil</h2><p>Die letzten bis zu 13 beendeten Versuche. Erfolge werden nach 1, 3 und 7 Tagen erneut empfohlen. Wiederholte Zustände können bewusste Korrekturen sein.</p><div class="self-phase-grid"><article v-for="r in stats.rows" :key="r.id" class="self-phase"><strong>{{r.title}}</strong><div><span class="self-score">{{r.independent}}</span> selbstständig erreicht</div><div>{{r.guided}} geführt · {{r.incomplete}} offen</div><div>{{r.loops}} Zustandsrückkehr(en) · {{r.undos}} Undo</div><div>{{r.correct}} / {{r.plans}} Plan-Vorhersagen richtig</div><div>Nächste Einstiegshilfe: {{helpNames[r.scaffold]}}</div><div>{{r.due?'Wiederholung fällig':r.dueAt?'Wiederholung: '+formatDate(r.dueAt):'Noch keine Wiederholung geplant'}}</div><button v-if="!practicing" class="btn outline" :disabled="locked" @click="start(r.id,'guided')">Trainieren</button></article></div></section>
 <section v-if="!practicing||guided" class="panel self-history"><h2>Lernnachweise und Abzeichen</h2><div class="self-badges"><article v-for="badge in independenceBadges" :key="badge.id" class="self-phase"><strong>{{badge.icon}} {{badge.title}}</strong><span>{{badge.earned(profile)?'✓ Verdient':'Noch nicht verdient'}}</span><p>{{badge.desc}}</p></article></div><div v-if="stats.records.length" class="self-records"><h3>Letzte Versuche</h3><div v-for="r in stats.records" :key="r.runId"><span>{{formatDate(r.finishedAt)}} · {{phaseName(r.scope)}}</span><span>{{modeName(r.mode)}} · {{r.turns}} Züge</span><strong :class="r.state==='Bestanden'?'self-ok':''">{{r.state}}</strong></div></div><p v-else>Beende einen Versuch, um deinen Verlauf zu sehen.</p></section>
 </main>`
};
