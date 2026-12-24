import {computed,ref,watch,onMounted,onUnmounted} from 'vue';
import {createScene} from './create-scene.js';
import {BeginnerNet,TurnControls} from './beginner-path-view.js';
import {TRANSFER_TRACKS,transferGoals,goalOrder,transferOption,transferMet,transferGoalScore,transferRoute,applySequence} from './transfer-catalog.js';
import {transferTrainingView,transferBadges,TRANSFER_LIMIT} from './transfer-training.js';
import {SOLVED,applyMove,description,colorNames} from './cube-rules.js';

const phaseNames={goal:'Erkennen',pattern:'Muster wählen',apply:'Anwenden'};
export const TransferTrainingView={
 components:{BeginnerNet,TurnControls},
 props:{profile:Object,account:Object,busy:Boolean,offline:Boolean,storageError:Boolean,now:Number,action:Function},
 emits:['back','navigator','algorithm','workshop','reconnect'],
 setup(props){
  const track=ref(props.profile.transferTraining?.lastTrack||'beginner');
  const view=computed(()=>transferTrainingView(props.profile,track.value,props.now));
  const active=computed(()=>view.value.active),v=computed(()=>view.value.replay),task=computed(()=>v.value?.task),phase=computed(()=>v.value?.phase);
  const host=ref(null),display=ref(SOLVED),acting=ref(false),playing=ref(false),cancelPreview=ref(false),previewFrame=ref(0),error=ref(''),ready=ref(false),tempo=ref('normal');
  const blocked=computed(()=>props.busy||props.offline||acting.value||playing.value),inFlight=computed(()=>!!v.value&&!v.value.finished);
  const order=computed(()=>goalOrder(task.value?.track||track.value));
  const options=computed(()=>task.value?.options.map(transferOption)||[]);
  const wrongGoal=computed(()=>phase.value==='goal'&&active.value?.goalChoices.at(-1));
  const wrongPattern=computed(()=>phase.value==='pattern'&&v.value.lastChoice&&!v.value.lastChoice.success?v.value.lastChoice:null);
  const wrongEffect=computed(()=>{
   if(!wrongPattern.value)return null;
   const before=transferGoalScore(task.value.goal,task.value.initial),after=transferGoalScore(task.value.goal,wrongPattern.value.state);
   return {before:before.correct,after:after.correct,total:after.total,
    lost:wrongPattern.value.changes.filter(g=>g.before&&!g.after).map(g=>transferGoals[g.id].title),
    pending:after.pending?.slice(0,3).map(p=>p.name)||[]};
  });
  const chosen=computed(()=>v.value?.chosen?transferOption(v.value.chosen):null);
  const hint=computed(()=>!!active.value?.hints.includes(phase.value));
  const route=computed(()=>phase.value==='apply'&&hint.value&&!v.value.finished?transferRoute(task.value,active.value.moves,v.value.state,v.value.chosen):null);
  const arrow=computed(()=>route.value?.moves.length&&route.value.moves.length<=TRANSFER_LIMIT-active.value.moves.length?route.value.moves[0]:null);
  const marks=computed(()=>wrongPattern.value?[...task.value.initial].flatMap((x,i)=>x!==wrongPattern.value.state[i]?[i]:[]):[]);
  const score=computed(()=>task.value&&phase.value!=='goal'?transferGoalScore(task.value.goal,v.value.state):null);
  const checkpoint=computed(()=>phase.value==='apply'?order.value.map(g=>({id:g,met:transferMet(g,v.value.state),was:transferMet(g,task.value.initial)})):[]);
  const turnDelta=computed(()=>{
   if(phase.value!=='apply'||!active.value.moves.length)return null;
   const before=applySequence(task.value.initial,active.value.moves.slice(0,-1)),old=transferGoalScore(task.value.goal,before);
   return {change:score.value.correct-old.correct,move:active.value.moves.at(-1),lost:order.value.filter(g=>transferMet(g,before)&&!transferMet(g,v.value.state)),gained:order.value.filter(g=>!transferMet(g,before)&&transferMet(g,v.value.state))};
  });
  let scene,disposed=false,token=0;
  function show(s){display.value=s;if(!scene||disposed)return;scene.render(s);scene.setHint(arrow.value);}
  function sync(){if(playing.value){cancelPreview.value=true;return;}token++;cancelPreview.value=false;previewFrame.value=0;show(v.value?.state||SOLVED);}
  async function send(input,move=null){
   if(blocked.value)return false;acting.value=true;error.value='';
   try{
    if(!await props.action(input)){error.value='Die Aktion konnte nicht gespeichert werden. Bitte erneut versuchen.';return false;}
    if(move&&scene){scene.setHint(null);try{await scene.turn(move,tempo.value==='slow'?680:360);}catch{}}
    if(disposed)return false;
    if(input.kind==='start')track.value=task.value.track;
    return true;
   }catch{error.value='Der gespeicherte Stand konnte nicht aktualisiert werden.';return false;}
   finally{if(!disposed){acting.value=false;sync();}}
  }
  const start=()=>send({kind:'start',track:track.value});
  const act=(kind,data={})=>send({kind,runId:active.value.runId,...data},kind==='turn'?data.move:null);
  async function animateWrong(){
   if(blocked.value||!wrongPattern.value)return;
   const moves=wrongPattern.value.option.moves,t=++token;playing.value=true;cancelPreview.value=false;previewFrame.value=0;
   let state=task.value.initial;show(state);
   try{for(const move of moves){if(disposed||t!==token||cancelPreview.value)break;scene?.setHint(move);try{await scene?.turn(move,tempo.value==='slow'?680:300);}catch{}if(disposed||t!==token||cancelPreview.value)break;state=applyMove(state,move);previewFrame.value++;show(state);}}
   finally{if(!disposed&&t===token){playing.value=false;if(cancelPreview.value)sync();}}
  }
  function stopPreview(){if(acting.value)return;sync();}
  function accountChanged(){track.value=props.profile.transferTraining?.lastTrack||'beginner';sync();}
  watch(()=>props.account?.email,accountChanged);
  watch([()=>active.value?.runId,()=>v.value?.state,()=>active.value?.patternChoices.length,()=>active.value?.goalChoices.length,()=>active.value?.hints.length],()=>{if(!acting.value&&!playing.value)sync();});
  onMounted(()=>{try{scene=createScene(host.value,()=>{});ready.value=true;}catch{ready.value=false;}sync();});
  onUnmounted(()=>{disposed=true;token++;scene?.dispose();scene=null;});
  function wrongGoalText(id){
   if(transferMet(id,task.value.initial))return 'Dieses Teilziel ist bereits erreicht. Suche das erste offene Ziel.';
   return 'Dieses Teilziel ist noch offen, aber mindestens ein früheres Ziel der gewählten Lösungsroute fehlt noch.';
  }
  function optionSummary(o){return o.summary||o.moves.join(' ');}
  return {track,view,active,v,task,phase,host,display,acting,playing,cancelPreview,previewFrame,error,ready,tempo,blocked,inFlight,order,options,wrongGoal,wrongPattern,wrongEffect,chosen,hint,route,arrow,marks,score,checkpoint,turnDelta,TRANSFER_TRACKS,TRANSFER_LIMIT,transferGoals,phaseNames,transferBadges,description,colorNames,start,act,animateWrong,stopPreview,wrongGoalText,optionSummary,focus:f=>scene?.focus(f),resetView:()=>scene?.resetView()};
 },
 template:`<main class="bp-page transfer-page">
  <header class="bp-head"><div><div class="eyebrow">INTELLIGENTES TRANSFERTRAINING</div><h1>Erkennen, entscheiden, lösen.</h1><p>Eine neue Würfelstellung. Finde selbst heraus, was als Nächstes zu tun ist, und wende dein Wissen praktisch an.</p></div><div class="tech-header-actions"><button class="btn primary" :disabled="acting" @click="$emit('navigator')">Lösungsnavigator</button><button class="btn outline" :disabled="acting" @click="$emit('algorithm')">Algorithmustraining</button><button class="btn outline" :disabled="acting" @click="$emit('workshop')">Lernwerkstatt</button><button class="btn outline" :disabled="acting" @click="$emit('back')">Lernreise</button></div></header><WhyMode mode="transfer"/>
  <div class="sp-stats panel ws-stats"><div><span class="eyebrow">ZIELE ERKANNT</span><strong>{{view.recognized}}</strong><small>Verschiedene Startbilder, erster Versuch</small></div><div><span class="eyebrow">MUSTER GEWÄHLT</span><strong>{{view.selected}}</strong><small>Erster Versuch ohne Hilfe</small></div><div><span class="eyebrow">UNABHÄNGIG GELÖST</span><strong>{{view.independent}}</strong><small>Alle drei Schritte ohne Hilfe</small></div></div>
  <div v-if="offline||storageError" class="journey-error" role="alert">{{offline?'Online-Verbindung unterbrochen. Dein bestätigter Stand bleibt gespeichert.':'Lokaler Speicher ist nicht verfügbar.'}} <button v-if="offline" class="btn outline" @click="$emit('reconnect')">Erneut verbinden</button></div>
  <section class="panel transfer-path"><div><label for="transfer-track">Lösungsroute</label><select id="transfer-track" v-model="track" :disabled="blocked||inFlight"><option v-for="(label,id) in TRANSFER_TRACKS" :key="id" :value="id">{{label}}</option></select></div><div><strong>{{view.confirmed}} / {{view.rows.length}} Fähigkeiten gefestigt</strong><small>Je zwei verschiedene Transferaufgaben ohne Hilfe</small></div></section>
  <div class="transfer-layout">
   <section class="panel transfer-coach">
    <template v-if="!task">
     <span class="eyebrow">DEINE NÄCHSTE AUFGABE</span><h2>Teste dein Würfelverständnis.</h2><p>{{view.reason}}</p>
     <ol class="transfer-steps"><li><strong>Erkennen</strong><span>Welches Teilziel fehlt als Erstes?</span></li><li><strong>Entscheiden</strong><span>Welche bekannte Zugfolge passt zum Startbild?</span></li><li><strong>Anwenden</strong><span>Löse das Ziel mit eigenen Drehungen.</span></li></ol>
     <button class="btn primary" :disabled="blocked" @click="start">Neue Transferaufgabe starten</button><p class="bp-view-tip">Wir wählen ein neues Beispiel passend zu deinem Lernstand. Das Ziel verraten wir erst nach deiner Antwort.</p>
    </template>
    <template v-else>
     <span class="eyebrow">{{TRANSFER_TRACKS[task.track]}}</span><div class="ws-stage-progress transfer-stage" aria-label="Lernschritte"><span :class="{done:v.goalCorrect,current:phase==='goal'}">Erkennen</span><span :class="{done:v.patternCorrect,current:phase==='pattern'}">Muster wählen</span><span :class="{done:v.success,current:phase==='apply'}">Anwenden</span></div>
     <template v-if="!v.finished&&phase==='goal'">
      <h2>Welches Teilziel ist als Nächstes offen?</h2><p>Schau auch auf die Unterseite und vergleiche die Seitenfarben mit den festen Mittelfarben.</p>
      <div v-if="wrongGoal" class="bp-feedback" role="status"><strong>Noch nicht dieses Ziel.</strong><p>{{wrongGoalText(wrongGoal)}}</p></div>
      <div class="transfer-choices"><button v-for="id in order" :key="id" class="btn outline" :disabled="blocked||active.goalChoices.includes(id)" :class="{rejected:active.goalChoices.includes(id)}" @click="act('goal',{choice:id})">{{transferGoals[id].title}}</button></div>
      <div v-if="hint" class="bp-hint"><strong>Denkhilfe</strong><p>{{transferGoals[task.goal].hint}}</p><small>Diese Aufgabe wird als unterstützt gewertet.</small></div>
      <button v-else class="btn subtle" :disabled="blocked" @click="act('hint')">Ich brauche eine Denkhilfe</button>
     </template>
     <template v-else-if="!v.finished&&phase==='pattern'">
      <h2>Welches Bewegungsmuster passt?</h2><div class="alg-goal"><strong>{{transferGoals[task.goal].title}}</strong><p>{{transferGoals[task.goal].goal}}</p></div>
      <p>Wähle anhand der Farben und der Orientierung. Mehr als eine Folge kann richtig sein. Die Drehungen beziehen sich auf die festen Mittelfarben im Würfelnetz.</p>
      <div v-if="wrongPattern" class="bp-feedback" role="status"><strong>Dieses Muster erreicht das Teilziel nicht.</strong><p>Die Vorschau rechts zeigt die tatsächliche Wirkung. Dein Startwürfel bleibt unverändert.</p><p v-if="wrongEffect"><strong>{{wrongEffect.before}} → {{wrongEffect.after}} / {{wrongEffect.total}} Zielmerkmale.</strong><template v-if="wrongEffect.pending.length"> Noch offen: {{wrongEffect.pending.join(', ')}}.</template></p><p v-if="wrongEffect?.lost.length">Bereits erreichte Ziele würden verloren gehen: {{wrongEffect.lost.join(', ')}}.</p><button class="btn outline" :disabled="blocked" @click="animateWrong">Auswirkung animieren</button><button v-if="playing||previewFrame" class="btn subtle" :disabled="cancelPreview" @click="stopPreview">{{cancelPreview?'Wird zurückgesetzt …':'Zum Startbild'}}</button></div>
      <div class="transfer-choices pattern-choices"><button v-for="o in options" :key="o.id" class="btn outline" :class="{rejected:active.patternChoices.includes(o.id),recommended:hint&&o.id===task.reference}" :disabled="blocked||active.patternChoices.includes(o.id)" @click="act('pattern',{choice:o.id})"><strong>{{o.family}} · {{o.title}}</strong><span>{{o.alignment}}<template v-if="o.preparation"> · Vorbereitung {{o.preparation}}</template></span><code>{{optionSummary(o)}}</code></button></div>
      <div v-if="hint" class="bp-hint"><strong>Passendes Muster markiert</strong><p>Die markierte Folge erreicht dieses Ziel am konkreten Würfel. Achte auf die Ausgangslage und gegebenenfalls die vorbereitende Drehung.</p></div><button v-else class="btn subtle" :disabled="blocked" @click="act('hint')">Passendes Muster anzeigen</button>
     </template>
     <template v-else-if="!v.finished">
      <h2>Jetzt löse das Teilziel.</h2><div class="alg-goal"><strong>{{transferGoals[task.goal].title}}</strong><p>{{transferGoals[task.goal].goal}}</p><small>Gewähltes Muster: {{chosen.title}} · {{chosen.alignment}} · {{chosen.moves.length}} Drehungen</small></div>
      <p>Führe das Muster aus dem Gedächtnis aus oder finde einen anderen legalen Weg. Es zählt der erreichte Würfelzustand.</p>
      <div class="transfer-meter"><strong>{{score.correct}} / {{score.total}} Zielmerkmale</strong><progress :value="score.correct" :max="score.total||1" aria-label="Teilzielfortschritt"/><small>{{active.moves.length}} / {{TRANSFER_LIMIT}} Drehungen</small></div>
      <div v-if="turnDelta" class="bp-feedback" role="status"><strong>{{turnDelta.change>0?'Näher am Ziel':turnDelta.change<0?'Ein Teil des Ziels ist vorübergehend verändert':'Zielmerkmale unverändert'}}</strong><p>{{colorNames[turnDelta.move[0]]}} · {{description(turnDelta.move).direction}}. {{turnDelta.change>0?'+'+turnDelta.change:turnDelta.change}} Zielmerkmale.</p><p v-if="turnDelta.lost.length">Kurz verändert: {{turnDelta.lost.map(g=>transferGoals[g].title).join(', ')}}. Das ist während einer Folge möglich. Stelle sie bis zum Ende wieder her.</p></div>
      <div v-if="hint" class="bp-hint"><strong>{{arrow?'Nächster sicherer Zug':'Unterstützung'}}</strong><template v-if="arrow"><p>{{colorNames[arrow[0]]}} · {{route.d.direction}}</p><p>{{route.d.detail}}</p><p v-if="route.returning">Wir kehren zunächst zum Ausgangspunkt zurück, weil das gewählte Muster von dort verifiziert ist.</p><button class="btn primary" :disabled="blocked" @click="act('turn',{move:arrow})">Diese Drehung ausführen</button></template><p v-else>Der sichere Rückweg passt nicht mehr ins Zuglimit. Starte eine neue Aufgabe.</p><small>Mit Hilfe gelöst zählt als Übung, nicht als unabhängiger Transfer.</small></div><button v-else class="btn subtle" :disabled="blocked" @click="act('hint')">Nächste Drehung anzeigen</button>
     </template>
     <template v-else>
      <div class="bp-feedback" :class="{good:v.success}" role="status"><strong>{{v.independent?'Transfer selbstständig geschafft!':v.success?'Teilziel erreicht – weiter üben!':'Zuglimit erreicht'}}</strong><p>{{v.independent?'Du hast das richtige Ziel und Muster beim ersten Versuch erkannt und den Würfel ohne Hilfe zum Ziel gebracht.':v.success?'Du hast den tatsächlichen Zielzustand erreicht. Wiederhole eine andere Aufgabe ohne Hilfe und ohne Fehlversuche, um einen unabhängigen Nachweis zu erhalten.':'Dein Würfel bleibt sichtbar. Beginne eine andere Aufgabe oder wiederhole das passende Muster im Algorithmustraining.'}}</p></div>
      <div class="transfer-results"><span :class="{passed:v.goalFirst}">Erkennen: {{v.goalFirst?'selbstständig':'mit Unterstützung / Fehlversuch'}}</span><span :class="{passed:v.patternFirst}">Muster: {{v.patternFirst?'selbstständig':'mit Unterstützung / Fehlversuch'}}</span><span :class="{passed:v.success&&!active.hints.includes('apply')}">Anwenden: {{v.success?(active.hints.includes('apply')?'mit Hilfe':'ohne Zughinweis'):'offen'}}</span></div>
      <button class="btn primary" :disabled="blocked" @click="start">Nächste Transferaufgabe</button>
     </template>
     <button v-if="!v.finished" class="btn subtle" :disabled="blocked" @click="act('stop')">Aufgabe verlassen</button>
    </template>
    <div v-if="error" class="journey-error" role="alert">{{error}}</div>
   </section>
   <section class="panel transfer-arena">
    <div class="bp-arena-head"><div><h2>{{wrongPattern&&previewFrame?'Muster-Simulation':'Dein Transferwürfel'}}</h2><small>{{account?'Fortschritt im Konto gespeichert':'Fortschritt lokal gespeichert'}}</small></div><button class="btn subtle" :disabled="blocked" @click="resetView">Ansicht zurücksetzen</button></div>
    <TurnDock v-if="task&&!v.finished&&phase!=='apply'" :pad="false" note="Beantworte die Frage"/><div ref="host" class="bp-stage dock-cube" role="img" aria-label="Interaktive dreidimensionale Würfelansicht"></div><p class="bp-view-tip">{{ready?'Ziehe zur Ansicht aus anderen Richtungen. Weiß bleibt der obere Bezugspunkt.':'Verwende das Würfelnetz.'}}</p>
    <div v-if="wrongPattern" class="alg-nets"><div><strong>Startbild</strong><BeginnerNet :state="task.initial" :marked="marks"/></div><div><strong>Wirkung des gewählten Musters</strong><BeginnerNet :state="wrongPattern.state" :marked="marks"/></div></div>
    <div v-else class="transfer-net"><BeginnerNet :state="display" /></div>
    <template v-if="phase==='apply'"><div class="transfer-checkpoints"><span v-for="check in checkpoint" :key="check.id" :class="{passed:check.met,lost:check.was&&!check.met}">{{check.met?'✓':check.was?'!':'·'}} {{transferGoals[check.id].title}}</span></div><div v-if="!v.finished"><h3>Ebenen drehen</h3><TurnControls :disabled="blocked" :highlight="arrow" @turn="m=>act('turn',{move:m})" @focus="focus"/><p class="bp-view-tip">Drehrichtung immer beim Blick direkt auf die gewählte Mitte.</p></div></template>
    <label class="alg-tempo">Drehtempo <select v-model="tempo" :disabled="blocked"><option value="normal">Normal</option><option value="slow">Langsam</option></select></label>
   </section>
  </div>
  <details class="panel transfer-profile"><summary>Mein Transferprofil · {{view.confirmed}} / {{view.rows.length}} gefestigt</summary><p>Zwei unterschiedliche selbstständig gelöste Startbilder bestätigen eine Fähigkeit. Frühere bestätigte Fähigkeiten bleiben erhalten.</p><div class="transfer-skill-grid"><article v-for="r in view.rows" :key="r.goal"><strong>{{transferGoals[r.goal].title}}</strong><span>{{Math.min(r.item.proofs.length,2)}} / 2 unabhängige Nachweise</span><progress :value="Math.min(r.item.proofs.length,2)" max="2"/><small>{{r.item.goalMisses}} Ziel-Fehlversuche · {{r.item.patternMisses}} Muster-Fehlversuche · {{r.item.helped}} Hilfen</small></article></div></details>
  <section class="panel il-awards"><h2>Abzeichen</h2><div><article v-for="b in transferBadges" :key="b.id" :class="{earned:b.earned(profile)}"><span>{{b.icon}}</span><strong>{{b.title}}</strong><small>{{b.earned(profile)?'Verdient':'Noch nicht verdient'}}</small><p>{{b.desc}}</p></article></div></section>
 </main>`
};
