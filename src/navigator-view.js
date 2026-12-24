import {computed,ref,watch,onMounted,onUnmounted} from 'vue';
import {createScene} from './create-scene.js';
import {BeginnerNet,TurnControls} from './beginner-path-view.js';
import {navigatorView,navigatorBadges,NAV_LIMIT} from './navigator.js';
import {TRANSFER_TRACKS,transferGoals,goalOrder,transferGoalScore,transferMet} from './transfer-catalog.js';
import {SOLVED,validMoves,movesOf,description,colorNames} from './cube-rules.js';
import {verifiedRoute,advanceRoute,phaseMoves} from './beginner-path-coach.js';
import {explainMove} from './coach.js';

export const NavigatorView={
 components:{BeginnerNet,TurnControls},
 props:{profile:Object,account:Object,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function},
 emits:['back','analysis','transfer','reconnect'],
 setup(props){
  const view=computed(()=>navigatorView(props.profile)),run=computed(()=>view.value.active),v=computed(()=>view.value.replay);
  const track=ref(run.value?.track||'beginner'),host=ref(null),picture=ref(SOLVED),acting=ref(false),ready=ref(false),error=ref(''),tempo=ref('normal'),confirmStop=ref(false);
  const a=ref(''),b=ref(''),compareOpen=ref(false),calc=ref(false),route=ref(null),routeError=ref('');
  const active=computed(()=>run.value?.state==='Aktiv'),locked=computed(()=>props.busy||props.offline||acting.value);
  const order=computed(()=>goalOrder(run.value?.track||track.value));
  const score=computed(()=>v.value?.block?transferGoalScore(v.value.block.target,v.value.state):null);
  const nextStep=computed(()=>active.value&&v.value?.help===2&&route.value?.[0]?.before===v.value.state?route.value[0]:null);
  const explain=computed(()=>nextStep.value?explainMove(v.value.state,phaseMoves(route.value),nextStep.value.phase):null);
  const hintGoal=computed(()=>v.value?.help?nextStep.value?.phase||v.value.firstOpen:null);
  const canCompare=computed(()=>{const x=movesOf(a.value),y=movesOf(b.value);return validMoves(x,NAV_LIMIT.sequence)&&x.length&&validMoves(y,NAV_LIMIT.sequence)&&y.length&&x.join(' ')!==y.join(' ');});
  let scene,worker,request=0,disposed=false;
  function show(){if(disposed)return;picture.value=v.value?.state||SOLVED;scene?.render(picture.value);scene?.setHint(nextStep.value?.move||null);}
  function cancelGuide(){request++;worker?.terminate();worker=null;route.value=null;calc.value=false;routeError.value='';}
  function guide(){
   if(disposed||!active.value||v.value.help!==2){cancelGuide();show();return;}
   if(route.value?.[0]?.before===v.value.state){show();return;}
   cancelGuide();const id=request,state=v.value.state;
   calc.value=true;
   try{
    worker=new Worker(new URL('./beginner.worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
     if(disposed||request!==id||data.id!==id)return;
     if(!data.phases&&!data.error)return;
     calc.value=false;worker?.terminate();worker=null;
     route.value=data.phases?verifiedRoute(state,data.phases):null;
     if(!route.value?.length)routeError.value='Für diesen Zustand ist momentan keine geprüfte Anleitung verfügbar.';
     show();
    };
    worker.onerror=()=>{if(request!==id||disposed)return;cancelGuide();routeError.value='Die sichere Anleitung konnte nicht berechnet werden.';};
    worker.postMessage({id,state});
   }catch{cancelGuide();routeError.value='Der Lösungsworker ist nicht verfügbar.';}
  }
  async function send(input){
   if(locked.value)return false;acting.value=true;error.value='';
   const before=v.value?.state,oldRoute=route.value;
   try{
    if(!await props.action(input)){error.value='Aktion nicht gespeichert. Bitte erneut versuchen.';return false;}
    if(disposed)return false;
    if(input.kind==='turn'){
     route.value=advanceRoute(oldRoute,before,input.move,v.value.state);
     scene?.setHint(null);try{await scene?.turn(input.move,tempo.value==='slow'?680:360);}catch{}
    }else if(['start','check','stop'].includes(input.kind)){cancelGuide();confirmStop.value=false;compareOpen.value=false;a.value='';b.value='';}
    if(disposed)return false;
    if(input.kind==='start')track.value=run.value.track;
    return true;
   }catch{error.value='Der gespeicherte Stand konnte nicht aktualisiert werden.';return false;}
   finally{if(!disposed){acting.value=false;show();guide();}}
  }
  const act=(kind,extra={})=>send({kind,runId:run.value.runId,...extra});
  const start=()=>send({kind:'start',track:track.value});
  const compare=()=>{if(canCompare.value)return act('compare',{a:movesOf(a.value),b:movesOf(b.value)});};
  function reset(){cancelGuide();a.value='';b.value='';compareOpen.value=false;confirmStop.value=false;track.value=run.value?.track||'beginner';show();guide();}
  watch([()=>run.value?.runId,()=>v.value?.state,()=>v.value?.help],()=>{if(!acting.value){show();guide();}});
  watch(()=>props.account?.email,reset);
  onMounted(()=>{try{scene=createScene(host.value,()=>{});ready.value=true;}catch{}show();guide();});
  onUnmounted(()=>{disposed=true;cancelGuide();scene?.dispose();scene=null;});
  function labels(list){return list.map(g=>transferGoals[g].title).join(', ');}
  return {view,run,v,track,host,picture,ready,acting,locked,active,error,tempo,confirmStop,a,b,compareOpen,canCompare,calc,routeError,nextStep,explain,hintGoal,order,score,TRANSFER_TRACKS,transferGoals,transferMet,NAV_LIMIT,navigatorBadges,description,colorNames,act,start,compare,labels,focus:f=>scene?.focus(f),resetView:()=>scene?.resetView()};
 },
 template:`<main class="bp-page navigator-page">
  <header class="bp-head"><div><div class="eyebrow">GANZHEITLICHER LÖSUNGSNAVIGATOR</div><h1>Dein eigener Lösungsweg.</h1><p>Ein komplett gemischter Würfel, deine Strategie. Plane, drehe und bewerte die Wirkung deiner Zugfolgen bis alle sechs Seiten stimmen.</p></div><div class="tech-header-actions"><button class="btn primary" :disabled="acting" @click="$emit('analysis')">Lösungsweg analysieren</button><button class="btn outline" :disabled="acting" @click="$emit('transfer')">Transfertraining</button><button class="btn outline" :disabled="acting" @click="$emit('back')">Lernreise</button></div></header><WhyMode mode="navigator"/>
  <div class="sp-stats panel ws-stats"><div><span class="eyebrow">GELÖSTE WÜRFEL</span><strong>{{view.solved}}</strong><small>In den letzten gespeicherten Läufen</small></div><div><span class="eyebrow">EIGENSTÄNDIG</span><strong>{{view.proofs}} / 2</strong><small>Verschiedene Würfel ohne Hilfen</small></div><div><span class="eyebrow">BESTER EIGENER WEG</span><strong>{{view.best??'–'}}</strong><small>Drehungen · unabhängiger Nachweis</small></div></div>
  <div v-if="offline||storageError" class="journey-error" role="alert">{{offline?'Online-Verbindung unterbrochen. Dein bestätigter Stand bleibt gespeichert.':'Lokaler Speicher ist nicht verfügbar.'}} <button v-if="offline" class="btn outline" @click="$emit('reconnect')">Erneut verbinden</button></div>
  <section class="panel transfer-path"><div><label for="nav-track">Dein Lösungsweg</label><select id="nav-track" v-model="track" :disabled="locked||active"><option v-for="(label,id) in TRANSFER_TRACKS" :key="id" :value="id">{{label}}</option></select></div><div><strong>{{v?v.met.length:0}} / {{order.length}} Teilziele aktuell erreicht</strong><small>Ein Ziel kann während einer Bewegungsfolge vorübergehend geöffnet sein.</small></div></section>
  <div class="transfer-layout">
   <section class="panel transfer-coach">
    <template v-if="!run||!active">
     <h2>{{!run?'Bereit für den ganzen Würfel?':run.state==='Bestanden'?'Würfel gelöst!':run.state==='Limit'?'Übungsgrenze erreicht':'Versuch beendet'}}</h2>
     <div v-if="run?.state==='Bestanden'" class="bp-feedback good" role="status"><strong>{{v.independent?'Ganz ohne Hilfe gelöst!':'Mit Unterstützung gelöst.'}}</strong><p>{{v.turns}} Drehungen · {{v.plans}} geplante Teilziele · {{v.hints}} Hinweise · {{v.compares}} Vergleiche.</p></div>
     <p v-else>Erhalte eine neue legale 20-Zug-Mischung. Entscheide selbst, welche Steine du zuerst ordnen möchtest. Es gibt keinen Zeitdruck.</p>
     <ol class="transfer-steps"><li><strong>Planen</strong><span>Ein eigenes Teilziel auswählen.</span></li><li><strong>Ausführen</strong><span>Drehen, bis deine Bewegungsfolge abgeschlossen ist.</span></li><li><strong>Bewerten</strong><span>Das Ergebnis prüfen und den nächsten Schritt planen.</span></li></ol>
     <button class="btn primary" :disabled="locked" @click="start">Neuen Mischwürfel starten</button>
    </template>
    <template v-else>
     <div class="ws-stage-progress transfer-stage"><span :class="{current:!v.block}">Planen</span><span :class="{current:!!v.block}">Ausführen</span><span :class="{done:!!v.lastResult}">Bewerten</span></div>
     <template v-if="!v.block"><h2>Was ist dein nächstes Teilziel?</h2><p>Betrachte den Würfel und wähle ein Ziel. Du musst nicht exakt unserer Standardreihenfolge folgen.</p>
      <div class="transfer-choices"><button v-for="g in order" :key="g" class="btn outline" :disabled="locked||transferMet(g,v.state)" :class="{recommended:v.help&&g===v.firstOpen}" @click="act('goal',{choice:g})">{{transferGoals[g].title}}<small v-if="transferMet(g,v.state)"> · Erreicht</small></button></div>
     </template>
     <template v-else><h2>Deinen Plan ausführen</h2><div class="alg-goal"><strong>{{transferGoals[v.block.target].title}}</strong><p>{{transferGoals[v.block.target].goal}}</p><progress :value="score.correct" :max="score.total||1"/><small>{{score.correct}} / {{score.total}} Zielmerkmale · {{v.block.turns}} Drehungen seit Wahl</small><p v-if="transferMet(v.block.target,v.state)">Ziel erreicht. Kontrolliere den Zwischenstand, bevor du weiterplanst.</p></div>
      <p>Schließe deine Zugfolge ab. Einzelne Drehungen dürfen zuvor gelöste Bereiche vorübergehend verändern.</p>
      <button class="btn primary" :disabled="locked" @click="act('check')">{{v.block.turns?'Zwischenstand bewerten':'Teilziel neu wählen'}}</button>
      <button class="btn subtle" :disabled="locked" @click="compareOpen=!compareOpen">{{compareOpen?'Vergleich schließen':'Alternative Zugfolgen vergleichen'}}</button>
      <div v-if="compareOpen" class="nav-compare"><p>Gib zwei eigene Folgen ab dem aktuellen Würfelzustand ein. Der Vergleich ändert den Würfel nicht, zählt aber als Unterstützung.</p><label>Folge A<input v-model="a" maxlength="128" placeholder="R D R' D'" :disabled="locked"/></label><label>Folge B<input v-model="b" maxlength="128" placeholder="F2 D F2" :disabled="locked"/></label><button class="btn outline" :disabled="locked||!canCompare||v.compares>=NAV_LIMIT.compares" @click="compare">Wirkung berechnen</button><small>Notation U/R/F/D/L/B, optional ' oder 2; durch Leerzeichen getrennt.</small></div>
     </template>
     <div v-if="v.lastResult&&!v.block" class="bp-feedback" :class="{good:v.lastResult.reached&&!v.lastResult.lost.length}" role="status"><strong>{{v.lastResult.reached?'Teilziel erreicht':v.lastResult.after>v.lastResult.before?'Teilziel näher gekommen':'Teilziel noch offen'}}</strong><p>{{v.lastResult.before}} → {{v.lastResult.after}} / {{v.lastResult.total}} Zielmerkmale · {{v.lastResult.turns}} Drehungen.</p><p v-if="v.lastResult.gained.length">Neu erreicht: {{labels(v.lastResult.gained)}}.</p><p v-if="v.lastResult.lost.length">Am Ende nicht wiederhergestellt: {{labels(v.lastResult.lost)}}.</p><p v-if="!v.lastResult.aligned&&v.lastResult.firstOpen">Du hast ein späteres Ziel gewählt. In der Standardroute wäre zuerst {{transferGoals[v.lastResult.firstOpen].title}} dran gewesen. Andere Wege sind erlaubt.</p></div>
     <div class="bp-hint nav-hint"><strong>Persönlicher Coach</strong><p>{{view.suggestion}}</p>
      <template v-if="v.help"><p v-if="hintGoal&&transferGoals[hintGoal]"><strong>{{transferGoals[hintGoal].title}}</strong> · {{transferGoals[hintGoal].hint}}</p><small>Hinweise werden für die unabhängige Wertung gespeichert.</small></template>
      <template v-if="v.help===2"><p v-if="calc" role="status">Berechne eine geprüfte Schicht-für-Schicht-Lösung …</p><p v-if="routeError" role="alert">{{routeError}}</p><template v-if="nextStep"><p><strong>{{colorNames[nextStep.move[0]]}} · {{description(nextStep.move).direction}}</strong></p><p>{{explain?.reason||description(nextStep.move).detail}}</p><p v-if="explain?.caution">{{explain.caution}}</p><p>Noch {{nextStep.groupRemaining}} Drehungen in dieser Bewegungsgruppe. <template v-if="track==='cfop'">Die Drehhilfe nutzt die Anfängermethode als sicheren Weg, nicht einen reinen CFOP-Algorithmus.</template></p><button class="btn primary" :disabled="locked||!v.block" @click="act('turn',{move:nextStep.move})">Diese Drehung ausführen</button></template></template>
      <button v-if="v.help<2" class="btn outline" :disabled="locked" @click="act('hint')">{{v.help?'Konkrete Drehhilfe anzeigen':'Denkhilfe anfordern'}}</button>
     </div>
     <div class="nav-live"><small>{{v.turns}} / {{NAV_LIMIT.turns}} Drehungen · {{v.plans}} / {{NAV_LIMIT.plans}} Pläne</small><small>{{v.hints}} Hinweise · {{v.compares}} Vergleiche</small></div>
     <button v-if="!confirmStop" class="btn subtle" :disabled="locked" @click="confirmStop=true">Versuch beenden</button><div v-else class="bp-feedback"><p>Deinen bisherigen Stand als beendet speichern?</p><button class="btn outline" :disabled="locked" @click="act('stop')">Ja, beenden</button><button class="btn subtle" @click="confirmStop=false">Weiter üben</button></div>
    </template>
    <div v-if="error" class="journey-error" role="alert">{{error}}</div>
   </section>
   <section class="panel transfer-arena">
    <div class="bp-arena-head"><div><h2>Dein Würfel</h2><small>{{account?'Fortschritt im Konto gespeichert':'Fortschritt lokal gespeichert'}}</small></div><button class="btn subtle" @click="resetView">Ansicht zurücksetzen</button></div>
    <TurnDock v-if="active&&!v.block" :pad="false" note="Wähle dein Teilziel"/><div ref="host" class="bp-stage dock-cube" role="img" aria-label="Interaktive dreidimensionale Würfelansicht"></div><p class="bp-view-tip">{{ready?'Ziehe zur Ansicht aus anderen Richtungen. Weiß bleibt der obere Bezugspunkt.':'Verwende das Würfelnetz.'}}</p>
    <div class="transfer-net"><BeginnerNet :state="picture"/></div>
    <template v-if="active&&v.block"><h3>Ebenen drehen</h3><TurnControls :why="explain?.reason" :disabled="locked" :highlight="nextStep?.move" @turn="m=>act('turn',{move:m})" @focus="focus"/><p class="bp-view-tip">Drehrichtung immer beim Blick direkt auf die gewählte Mitte.</p></template>
    <label class="alg-tempo">Drehtempo <select v-model="tempo" :disabled="locked"><option value="normal">Normal</option><option value="slow">Langsam</option></select></label>
    <div v-if="v?.comparison" class="nav-compare-results"><h3>Wirkung ab demselben Startbild</h3><div class="alg-nets"><article v-for="(o,i) in v.comparison.options" :key="i"><strong>Folge {{i?'B':'A'}} · {{o.turns}} Drehungen</strong><BeginnerNet :state="o.state"/><p>{{o.before}} → {{o.after}} / {{o.total}} Zielmerkmale</p><small>{{o.reached?'Ziel erreicht':'Ziel noch offen'}}</small><p v-if="o.lost.length">Verloren: {{labels(o.lost)}}</p></article></div><p class="bp-view-tip">Kürzer ist nicht automatisch besser. Prüfe Zielerreichung und erhaltene Teilziele.</p></div>
   </section>
  </div>
  <section v-if="v" class="panel transfer-profile"><h2>Strategie-Auswertung</h2><div class="nav-metrics"><article><strong>{{v.loops}}</strong><span>Rückkehr zu früheren Zuständen</span><small>Mögliche vermeidbare Umwege, keine automatische Fehlerwertung.</small></article><article><strong>{{v.sameFace}}</strong><span>Direkt aufeinanderfolgende Drehungen derselben Ebene</span><small>Lassen sich zusammenfassen oder aufheben.</small></article><article><strong>{{v.checkpoints.filter(x=>x.reached).length}} / {{v.checkpoints.length}}</strong><span>Bewertete Pläne mit erreichtem Ziel</span><small>Andere legale Lösungsreihenfolgen bleiben möglich.</small></article></div><details v-if="v.checkpoints.length"><summary>Protokoll der Teilziele</summary><ol><li v-for="(c,i) in v.checkpoints" :key="i">{{transferGoals[c.target].title}} · {{c.turns}} Drehungen · {{c.reached?'Erreicht':'Offen'}}<template v-if="c.lost.length"> · Wiederherstellen: {{labels(c.lost)}}</template></li></ol></details></section>
  <section class="panel il-awards"><h2>Abzeichen</h2><div><article v-for="badge in navigatorBadges" :key="badge.id" :class="{earned:badge.earned(profile)}"><span>{{badge.icon}}</span><strong>{{badge.title}}</strong><small>{{badge.earned(profile)?'Verdient':'Noch nicht verdient'}}</small><p>{{badge.desc}}</p></article></div></section>
 </main>`
};
