import {computed,ref,watch,onMounted,onUnmounted} from 'vue';
import {createScene} from './create-scene.js';
import {BeginnerNet,TurnControls} from './beginner-path-view.js';
import {reviewTrainingView,reviewBadges,REVIEW_DAYS,REVIEW_LIMIT,replayReviewAttempt} from './review-training.js';
import {transferGoals,TRANSFER_TRACKS,transferGoalScore,goalOrder,transferMet} from './transfer-catalog.js';
import {analyzeCase} from './solution-analysis.js';
import {SOLVED,description,colorNames} from './cube-rules.js';
import {advanceRoute,phaseMoves} from './beginner-path-coach.js';
import {verifiedAnalysisRoute} from './analysis-route.js';
import {explainMove} from './coach.js';
export const ReviewTrainingView={
 components:{BeginnerNet,TurnControls},
 props:{profile:Object,account:Object,busy:Boolean,offline:Boolean,storageError:Boolean,now:Number,action:Function},
 emits:['back','navigator','analysis','dialog','reconnect'],
 setup(props){
  const view=computed(()=>reviewTrainingView(props.profile,props.now||Date.now()));
  const run=computed(()=>view.value.active),v=computed(()=>view.value.replay),c=computed(()=>view.value.context);
  const selected=ref(''),row=computed(()=>view.value.rows.find(r=>r.key===(run.value?.key||selected.value))||view.value.next||view.value.rows[0]);
  const host=ref(null),picture=ref(SOLVED),finishedPicture=ref(null),acting=ref(false),ready=ref(false),error=ref(''),result=ref(''),confirmStop=ref(false);
  const route=ref(null),calculating=ref(false),routeError=ref('');
  const locked=computed(()=>props.busy||props.offline||acting.value);
  const nextStep=computed(()=>run.value&&v.value.help&&route.value?.[0]?.before===v.value.state?route.value[0]:null);
  const explanation=computed(()=>nextStep.value?explainMove(v.value.state,phaseMoves(route.value),nextStep.value.phase):null);
  const goalScore=computed(()=>c.value?transferGoalScore(c.value.target,v.value.state):null);
  const baseline=computed(()=>row.value&&!row.value.example?analyzeCase(row.value.row.source):null);
  const preserved=computed(()=>c.value?goalOrder(c.value.track).filter(g=>transferMet(g,c.value.initial)):[]);
  let scene,worker,req=0,disposed=false;
  function show(){
   if(disposed)return;picture.value=v.value?.state||finishedPicture.value||row.value?.row.source.initial||SOLVED;
   scene?.render(picture.value);scene?.setHint(nextStep.value?.move||null);
  }
  function cancel(){req++;worker?.terminate();worker=null;route.value=null;calculating.value=false;routeError.value='';}
  function guide(){
   if(disposed||!run.value||!v.value.help){cancel();show();return;}
   if(nextStep.value){show();return;}
   cancel();const id=req,state=v.value.state,runId=run.value.runId,goal=c.value;calculating.value=true;
   try{
    worker=new Worker(new URL('./beginner.worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
     if(disposed||req!==id||data.id!==id||runId!==run.value?.runId)return;
     if(!data.phases&&!data.error)return;
     calculating.value=false;worker?.terminate();worker=null;
     route.value=data.phases?verifiedAnalysisRoute(goal,state,data.phases):null;
     if(!route.value?.length)routeError.value='Für diese Stellung konnte keine sichere Drehhilfe berechnet werden.';
     show();
    };
    worker.onerror=()=>{if(req===id&&!disposed){cancel();routeError.value='Der Lösungsworker konnte nicht antworten.';}};
    worker.postMessage({id,state});
   }catch{cancel();routeError.value='Der Lösungsworker ist nicht verfügbar.';}
  }
  async function send(input){
   if(locked.value)return;acting.value=true;error.value='';const old=run.value,before=v.value?.state,oldRoute=route.value;
   try{
    if(!await props.action(input)){error.value='Aktion konnte nicht gespeichert werden. Prüfe, ob die Aufgabe schon fällig ist.';return;}
    if(disposed)return;
    if(input.kind==='start'){selected.value=input.key;finishedPicture.value=null;result.value='';confirmStop.value=false;cancel();}
    if(input.kind==='turn'){
     route.value=run.value?advanceRoute(oldRoute,before,input.move,v.value.state):null;
     scene?.setHint(null);try{await scene?.turn(input.move,330);}catch{}
    }
    if(old&&!run.value){
     const r=view.value.rows.find(r=>r.key===old.key),cycle=r?.row.cycles.at(-1),attempt=old.phase==='source'?cycle?.source:cycle?.transfer;
     const outcome=attempt&&replayReviewAttempt(r.row,attempt);finishedPicture.value=outcome?.state||null;
     if(outcome?.independent&&old.phase==='source')result.value='Originalstellung ohne Drehhilfe gelöst. Jetzt folgt die Variante.';
     else if(outcome?.independent&&old.fresh)result.value='Beide Stellungen eigenständig gelöst. Dein nächstes Intervall wurde berechnet.';
     else result.value=outcome?.done?'Ziel erreicht, aber kein neuer unabhängiger Transfernachweis. Wiederholung morgen.':'Versuch gespeichert. Wiederholung morgen.';
     confirmStop.value=false;
    }
    show();guide();
   }catch{error.value='Die Aktion konnte nicht abgeschlossen werden.';}finally{acting.value=false;}
  }
  const act=(kind,extra={})=>run.value&&send({kind,runId:run.value.runId,...extra});
  function select(key){if(!run.value&&!locked.value){selected.value=key;finishedPicture.value=null;result.value='';show();}}
  function start(key){return send({kind:'start',key});}
  const date=ms=>ms?new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short'}).format(ms):'Jetzt';
  const label=g=>transferGoals[g]?.title||g;
  const labels=gs=>gs.map(label).join(', ');
  const status=r=>r.phase==='transfer'?'Variante bereit':r.returning?'Wiedereinstieg':r.due?'Fällig':'Eingeplant';
  const lastResult=r=>{const cycle=r.row.cycles.at(-1);if(!cycle)return 'Noch nicht trainiert';if(r.phase==='transfer')return 'Original eigenständig gelöst';const a=cycle.transfer||cycle.source,v=replayReviewAttempt(r.row,a);return v.independent&&a.fresh?'Variante eigenständig gelöst':v.done?'Ziel erreicht, weitere Übung nötig':'Erneut üben';};
  onMounted(()=>{try{scene=createScene(host.value,()=>{});ready.value=true;}catch{}show();guide();});
  watch(()=>props.profile,()=>{if(!acting.value){show();guide();}});
  onUnmounted(()=>{disposed=true;cancel();scene?.dispose();scene=null;});
  return {view,run,v,c,row,selected,host,picture,ready,locked,error,result,confirmStop,calculating,routeError,nextStep,explanation,goalScore,baseline,preserved,REVIEW_DAYS,REVIEW_LIMIT,reviewBadges,transferGoals,TRANSFER_TRACKS,description,colorNames,select,start,act,date,label,labels,status,lastResult,focus:f=>scene?.focus(f),resetView:()=>scene?.resetView()};
 },
 template:`<main class="bp-page review-page">
  <header class="bp-head"><div><div class="eyebrow">INTELLIGENTES WIEDERHOLUNGSTRAINING</div><h1>Verstehen. Wiederholen. Behalten.</h1><p>Trainiere beobachtete Fehler, wende die Technik auf eine andere Stellung an und überprüfe dein Wissen mit wachsenden Zeitabständen.</p></div><div class="tech-header-actions"><button class="btn primary" :disabled="locked" @click="$emit('dialog')">Lösungsdialog</button><button class="btn outline" :disabled="locked" @click="$emit('analysis')">Lösungsanalyse</button><button class="btn outline" :disabled="locked" @click="$emit('back')">Lernreise</button></div></header><WhyMode mode="review"/>
  <div class="sp-stats panel ws-stats"><div><span class="eyebrow">HEUTE FÄLLIG</span><strong>{{view.due}}</strong><small>Persönliche Fähigkeiten</small></div><div><span class="eyebrow">LERNPLAN</span><strong>{{view.personal}}</strong><small>Aus beobachteten Fehlerstellen</small></div><div><span class="eyebrow">TRANSFER BESTÄTIGT</span><strong>{{view.confirmed}}</strong><small>Aktuell im Wiederholungsintervall</small></div></div>
  <div v-if="offline||storageError" class="journey-error" role="alert">{{offline?'Online-Verbindung unterbrochen. Dein bestätigter Stand bleibt gespeichert.':'Lokaler Speicher ist nicht verfügbar.'}} <button v-if="offline" class="btn outline" @click="$emit('reconnect')">Erneut verbinden</button></div>
  <section class="panel review-intervals"><div><h2>Dein Wiederholungsrhythmus</h2><p>Nach einer eigenständigen Originalstellung und einer frischen Variante wächst der Abstand. Hilfe oder Abbruch führt zu einer neuen Übung nach einem Tag.</p></div><ol><li v-for="(d,i) in REVIEW_DAYS" :key="d" :class="{reached:row&&row.level>i}"><strong>{{d}}</strong><small>{{d===1?'Tag':'Tage'}}</small></li></ol></section>
  <div class="transfer-layout">
   <section class="panel transfer-coach">
    <template v-if="run&&c&&v">
     <span class="eyebrow">{{run.key==='example'?'BEISPIELTRAINING':TRANSFER_TRACKS[c.track]}}</span><h2>{{run.phase==='source'?'1 · Originalstellung':'2 · Variante anwenden'}}</h2>
     <p>{{run.phase==='source'?'Löse das gleiche Teilziel neu. Versuche, den Steinweg selbst zu erkennen.':run.fresh?'Eine andere, im verfügbaren Trainingsverlauf nicht bekannte Stellung. Wende dieselbe Technik an, statt die alte Zugfolge zu kopieren.':'Alle geeigneten neuen Katalogstellungen sind im verfügbaren Verlauf bereits bekannt. Diese Variante zählt nur als Übung.'}}</p>
     <div class="alg-goal"><strong>{{label(c.target)}}</strong><p>{{transferGoals[c.target].goal}}</p><progress aria-label="Zielmerkmale" :value="goalScore.correct" :max="goalScore.total||1"/><small>{{goalScore.correct}} / {{goalScore.total}} Zielmerkmale · {{v.moves}} Drehungen</small><p v-if="preserved.length">Erhalte: {{labels(preserved)}}.</p><p v-if="v.lost.length">Am Ende wiederherstellen: {{labels(v.lost)}}.</p></div>
     <p><strong>Woran erkenne ich das Ziel?</strong> {{transferGoals[c.target].hint}}</p>
     <div v-if="v.help" class="bp-hint"><strong>Geprüfte Drehhilfe</strong><p v-if="calculating" role="status">Berechne eine sichere Lösung …</p><p v-if="routeError">{{routeError}}</p><template v-if="nextStep"><p><strong>{{colorNames[nextStep.move[0]]}} · {{description(nextStep.move).direction}}</strong></p><p>{{explanation?.reason||description(nextStep.move).detail}}</p><p v-if="explanation?.caution">{{explanation.caution}}</p><button class="btn primary" :disabled="locked" @click="act('turn',{move:nextStep.move})">Diese Drehung ausführen</button></template><small>Mit Hilfe zählt der Versuch als Übung, nicht als unabhängiger Nachweis.</small></div>
     <button v-else class="btn outline" :disabled="locked" @click="act('hint')">Drehhilfe anfordern</button>
     <div class="nav-live"><small>{{v.moves}} / {{REVIEW_LIMIT.turns}} Drehungen</small><small>{{v.help?'Mit Hilfe':'Ohne Drehhilfe'}}</small></div>
     <button v-if="!confirmStop" class="btn subtle" :disabled="locked" @click="confirmStop=true">Versuch beenden</button><div v-else class="bp-feedback"><p>Versuch als beendet speichern und morgen neu starten?</p><button class="btn outline" :disabled="locked" @click="act('stop')">Ja, beenden</button><button class="btn subtle" @click="confirmStop=false">Weiter üben</button></div>
    </template>
    <template v-else>
     <div v-if="result" class="bp-feedback good" role="status">{{result}}</div>
     <h2>{{row?label(row.row.source.target):'Dein persönlicher Lernplan ist noch leer.'}}</h2>
     <template v-if="row">
      <span class="eyebrow">{{row.example?'BEISPIEL · KEIN PERSÖNLICHER NACHWEIS':TRANSFER_TRACKS[row.row.source.track]}}</span>
      <p v-if="row.returning">Willkommen zurück. Nach mindestens 30 Tagen Überfälligkeit beginnt dein Intervall wieder kurz.</p>
      <div v-if="baseline" class="alg-goal"><strong>Warum diese Aufgabe?</strong><p v-if="!baseline.reached">Das gewählte Teilziel war im Original noch offen.</p><p v-if="baseline.lost.length">Beim Zwischenstand fehlten vorher erreichte Ziele: {{labels(baseline.lost)}}.</p><p v-if="baseline.saved">Im Original sind {{baseline.saved}} vermeidbare Züge durch geprüfte Vereinfachung erkennbar.</p><p v-if="row.row.source.hints||row.row.source.compares">Im Original wurde Unterstützung oder ein Vergleich genutzt.</p><p v-if="!baseline.priority">Ein Wiederholungsversuch war noch offen oder benötigte Hilfe.</p></div>
      <p v-else>Ein fester Weißes-Kreuz-Fall zum Ausprobieren der Lernlogik. Das Beispiel zählt nicht zu deinen persönlichen Nachweisen.</p>
      <div class="review-next"><strong>{{status(row)}}</strong><span>Nächste Aufgabe: {{date(row.dueAt)}}</span><small>{{row.fresh}} neue passende Katalogvarianten im verfügbaren Verlauf</small></div>
      <button class="btn primary" :disabled="locked||!row.due||(row.phase==='transfer'&&!row.available)" @click="start(row.key)">{{row.phase==='transfer'?'Neue Variante starten':row.due?'Wiederholung starten':'Noch nicht fällig'}}</button>
      <p v-if="row.phase==='transfer'&&!row.available">Für dieses Ziel gibt es keine geeignete Variante im Katalog.</p>
      <p v-if="row.phase==='transfer'&&row.available&&!row.fresh">Die nächste Variante ist eine bekannte Übung, kein neuer Transfernachweis.</p>
     </template>
     <p v-else>Beende einen bewerteten Lösungsabschnitt im Navigator. Aus tatsächlich beobachteten Fehlern, Umwegen oder Hilfen entstehen automatisch persönliche Aufgaben.</p>
     <div class="analysis-buttons review-actions"><button class="btn outline" :disabled="locked" @click="$emit('navigator')">Zum Lösungsnavigator</button><button v-if="!view.rows.some(r=>r.example)" class="btn subtle" :disabled="locked" @click="start('example')">Beispieltraining ausprobieren</button></div>
    </template>
    <div v-if="error" class="journey-error" role="alert">{{error}}</div>
   </section>
   <section class="panel transfer-arena"><div class="bp-arena-head"><div><h2>Dein Trainingswürfel</h2><small>{{account?'Fortschritt im Konto gespeichert':'Fortschritt lokal gespeichert'}}</small></div><button class="btn subtle" @click="resetView">Ansicht zurücksetzen</button></div><div ref="host" class="bp-stage dock-cube" role="img" aria-label="Interaktive dreidimensionale Würfelansicht"></div><p class="bp-view-tip">{{ready?'Ziehe zur Ansicht aus anderen Richtungen. Weiß bleibt der Bezugspunkt.':'Verwende das Würfelnetz.'}}</p><div class="transfer-net"><BeginnerNet :state="picture"/></div><template v-if="run"><h3>Ebenen drehen</h3><TurnControls :why="explanation?.reason" :disabled="locked" :highlight="nextStep?.move" @turn="m=>act('turn',{move:m})" @focus="focus"/><p class="bp-view-tip">Drehrichtung immer beim Blick direkt auf die gewählte Mitte.</p></template></section>
  </div>
  <section class="panel transfer-profile"><h2>Mein Lernplan</h2><p>Die Originalstellung bleibt als persönliche Referenz erhalten. Die Variante wird aus legalen, zum selben Ziel passenden Katalogstellungen gewählt. Fälligkeit basiert auf tatsächlichen Versuchen, nicht auf Spielzeit oder XP.</p><div v-if="view.rows.length" class="transfer-skill-grid review-rows"><article v-for="r in view.rows" :key="r.key" :class="{current:row?.key===r.key}"><strong>{{label(r.row.source.target)}}</strong><span>{{r.example?'Beispieltraining':TRANSFER_TRACKS[r.row.source.track]}}</span><progress aria-label="Wiederholungsstufe" :value="r.level" :max="REVIEW_DAYS.length"/><small>{{status(r)}} · {{date(r.dueAt)}}</small><small>{{lastResult(r)}} · {{r.pairs}} bestätigte Zyklen im Verlauf</small><button class="btn outline" :disabled="locked||!!run" @click="select(r.key)">Aufgabe ansehen</button></article></div><p v-else>Persönliche Aufgaben erscheinen nach den ersten beobachteten Fehlerstellen.</p><p class="bp-view-tip">Es werden je Fähigkeit die letzten {{REVIEW_LIMIT.cycles}} Zyklen dokumentiert. Die Nachweise beziehen sich auf die gespeicherten Stellungen und Hilfen innerhalb der App; externe Hilfe ist nicht kontrollierbar.</p></section>
  <section class="panel il-awards"><h2>Abzeichen</h2><div><article v-for="badge in reviewBadges" :key="badge.id" :class="{earned:badge.earned(profile)}"><span>{{badge.icon}}</span><strong>{{badge.title}}</strong><small>{{badge.earned(profile)?'Im aktuellen Verlauf bestätigt':'Noch nicht bestätigt'}}</small><p>{{badge.desc}}</p></article></div></section>
 </main>`
};
