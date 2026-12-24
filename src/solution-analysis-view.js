import {computed,ref,watch,onMounted,onUnmounted} from 'vue';
import {createScene} from './create-scene.js';
import {BeginnerNet,TurnControls} from './beginner-path-view.js';
import {analysisSources,analyzeNavigatorRun,analyzeCase,caseKey,solutionAnalysisView,analysisBadges,ANALYSIS_LIMIT,replayAnalysisAttempt} from './solution-analysis.js';
import {TRANSFER_TRACKS,transferGoals} from './transfer-catalog.js';
import {SOLVED,applyMove,description,colorNames} from './cube-rules.js';
import {advanceRoute,phaseMoves} from './beginner-path-coach.js';
import {explainMove} from './coach.js';
import {verifiedAnalysisRoute} from './analysis-route.js';

export const SolutionAnalysisView={
 components:{BeginnerNet,TurnControls},
 props:{profile:Object,account:Object,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function},
 emits:['back','navigator','review','reconnect'],
 setup(props){
  const view=computed(()=>solutionAnalysisView(props.profile)),sources=computed(()=>analysisSources(props.profile.navigator));
  const sourceId=ref(''),blockIndex=ref(null),mode=ref(view.value.active?.state==='Aktiv'?'practice':'review');
  const source=computed(()=>sources.value.find(x=>x.runId===sourceId.value)||sources.value[0]);
  const analysis=computed(()=>source.value?analyzeNavigatorRun(source.value):null);
  const blocks=computed(()=>analysis.value?.blocks||[]);
  const selected=computed(()=>blocks.value.find(b=>b.index===blockIndex.value)||[...blocks.value].sort((a,b)=>b.analysis.priority-a.analysis.priority||a.index-b.index)[0]);
  const selectedId=computed(()=>selected.value?caseKey(selected.value.sourceId,selected.value.index):null);
  const saved=computed(()=>view.value.cases.some(c=>caseKey(c.sourceId,c.index)===selectedId.value));
  const run=computed(()=>view.value.active),v=computed(()=>view.value.replay),c=computed(()=>view.value.case),active=computed(()=>run.value?.state==='Aktiv');
  const baseline=computed(()=>c.value?analyzeCase(c.value):null);
  const host=ref(null),picture=ref(SOLVED),acting=ref(false),playing=ref(false),error=ref(''),ready=ref(false),tempo=ref('normal'),confirmStop=ref(false);
  const frame=ref(0),replayMode=ref('full'),calc=ref(false),route=ref(null),routeError=ref('');
  const reference=ref(null),referencePending=ref(false),referenceError=ref('');
  const replayData=computed(()=>{
   if(!analysis.value)return {frames:[SOLVED],moves:[]};
   if(replayMode.value==='full'||!selected.value)return {frames:analysis.value.frames,moves:analysis.value.moves};
   const moves=replayMode.value==='reference'?(reference.value?.moves||[]):replayMode.value==='alternative'?selected.value.analysis.alternative:selected.value.moves;
   const frames=[selected.value.initial];for(const m of moves)frames.push(applyMove(frames.at(-1),m));return {frames,moves};
  });
  const locked=computed(()=>props.busy||props.offline||acting.value||playing.value);
  const nextStep=computed(()=>mode.value==='practice'&&active.value&&v.value.help&&route.value?.[0]?.before===v.value.state?route.value[0]:null);
  const explain=computed(()=>nextStep.value?explainMove(v.value.state,phaseMoves(route.value),nextStep.value.phase):null);
  let scene,worker,req=0,token=0,disposed=false,cancelPlayback=false;
  function show(){
   if(disposed)return;
   picture.value=mode.value==='practice'?v.value?.state||SOLVED:replayData.value.frames[Math.min(frame.value,replayData.value.frames.length-1)]||SOLVED;
   scene?.render(picture.value);scene?.setHint(nextStep.value?.move||null);
  }
  function cancelGuide(){req++;worker?.terminate();worker=null;route.value=null;calc.value=false;routeError.value='';referencePending.value=false;}
  function clearReference(){cancelGuide();reference.value=null;referenceError.value='';}
  function guide(){
   if(disposed||mode.value!=='practice'||!active.value||!v.value.help){cancelGuide();show();return;}
   if(route.value?.[0]?.before===v.value.state){show();return;}
   cancelGuide();const id=req,state=v.value.state,caseId=run.value.caseId;
   calc.value=true;
   try{
    worker=new Worker(new URL('./beginner.worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
     if(disposed||req!==id||data.id!==id||caseId!==run.value?.caseId)return;
     if(!data.phases&&!data.error)return;
     calc.value=false;worker?.terminate();worker=null;
     route.value=data.phases?verifiedAnalysisRoute(c.value,state,data.phases):null;
     if(!route.value?.length)routeError.value='Für diese Stellung ist keine geprüfte Drehhilfe verfügbar.';
     show();
    };
    worker.onerror=()=>{if(req===id&&!disposed){cancelGuide();routeError.value='Die sichere Anleitung konnte nicht berechnet werden.';}};
    worker.postMessage({id,state});
   }catch{cancelGuide();routeError.value='Der Lösungsworker ist nicht verfügbar.';}
  }
  function jump(n){if(playing.value||acting.value)return;frame.value=Math.max(0,Math.min(Number(n)||0,replayData.value.moves.length));show();}
  function reviewKind(kind){if(locked.value)return;replayMode.value=kind;frame.value=0;show();}
  function selectBlock(b){if(locked.value)return;clearReference();blockIndex.value=b.index;reviewKind('original');}
  function changeSource(){if(locked.value)return;clearReference();blockIndex.value=null;reviewKind('full');}
  function changeMode(value){if(locked.value)return;mode.value=value;confirmStop.value=false;clearReference();replayMode.value='full';frame.value=0;show();guide();}
  function computeReference(){
   if(locked.value||referencePending.value||!selected.value)return;
   clearReference();const id=req,b=selected.value;referencePending.value=true;
   try{
    worker=new Worker(new URL('./beginner.worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
     if(disposed||req!==id||data.id!==id)return;
     if(!data.phases&&!data.error)return;
     referencePending.value=false;worker?.terminate();worker=null;
     const steps=data.phases?verifiedAnalysisRoute(b,b.initial,data.phases):null;
     if(!steps?.length){referenceError.value='Für diese Stellung konnte kein Zielweg geprüft werden.';return;}
     reference.value={moves:steps.map(s=>s.move),state:steps.at(-1).after};
     if(!playing.value&&!acting.value)reviewKind('reference');
    };
    worker.onerror=()=>{if(req===id&&!disposed){cancelGuide();referenceError.value='Der Lösungsworker konnte nicht antworten.';}};
    worker.postMessage({id,state:b.initial});
   }catch{cancelGuide();referenceError.value='Der Lösungsworker ist nicht verfügbar.';}
  }
  async function play(){
   if(locked.value||mode.value!=='review'||!replayData.value.moves.length)return;
   if(frame.value>=replayData.value.moves.length)frame.value=0;
   playing.value=true;cancelPlayback=false;const t=++token;show();
   try{
    while(!disposed&&!cancelPlayback&&t===token&&frame.value<replayData.value.moves.length){
     const m=replayData.value.moves[frame.value];
     scene?.setHint(m);
     if(scene){try{await scene.turn(m,tempo.value==='slow'?680:270);}catch{}}
     else await new Promise(resolve=>setTimeout(resolve,300));
     if(disposed||t!==token)break;frame.value++;show();
    }
   }finally{if(!disposed&&t===token){playing.value=false;cancelPlayback=false;show();}}
  }
  async function send(input){
   if(locked.value)return false;acting.value=true;error.value='';
   const before=v.value?.state,oldRoute=route.value;
   try{
    if(!await props.action(input)){error.value='Aktion konnte nicht gespeichert werden. Bitte erneut versuchen.';return false;}
    if(disposed)return false;
    if(input.kind==='turn'){
     route.value=advanceRoute(oldRoute,before,input.move,v.value.state);
     scene?.setHint(null);try{await scene?.turn(input.move,tempo.value==='slow'?680:360);}catch{}
    }else if(input.kind==='start'){mode.value='practice';cancelGuide();confirmStop.value=false;}
    else if(input.kind==='capture'){mode.value='practice';clearReference();replayMode.value='full';}
    else if(input.kind==='stop'){confirmStop.value=false;cancelGuide();}
    return true;
   }catch{error.value='Der bestätigte Stand konnte nicht aktualisiert werden.';return false;}
   finally{if(!disposed){acting.value=false;show();guide();}}
  }
  const act=(kind,extra={})=>send({kind,runId:run.value.runId,...extra});
  const capture=()=>send({kind:'capture',sourceId:selected.value.sourceId,index:selected.value.index});
  const start=id=>send({kind:'start',caseId:id});
  function reset(){
   token++;playing.value=false;cancelPlayback=true;clearReference();sourceId.value='';blockIndex.value=null;replayMode.value='full';frame.value=0;
   mode.value=active.value?'practice':'review';show();guide();
  }
  watch(()=>props.account?.email,reset);
  watch([()=>run.value?.runId,()=>v.value?.state,()=>v.value?.help],()=>{if(!acting.value&&!playing.value){show();guide();}});
  onMounted(()=>{try{scene=createScene(host.value,()=>{});ready.value=true;}catch{}show();guide();});
  onUnmounted(()=>{disposed=true;token++;cancelGuide();scene?.dispose();scene=null;});
  const labelGoal=id=>transferGoals[id]?.title||'Teilziel';
  const labels=list=>list.map(labelGoal).join(', ');
  const fmtDate=ms=>ms?new Date(ms).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'}):'–';
  const statusText=b=>b.analysis.success?'Ziel erreicht':b.analysis.reached?'Ziel erreicht · frühere Ziele fehlen':'Teilziel offen';
  const histories=computed(()=>view.value.cases.map(row=>({row,id:caseKey(row.sourceId,row.index),base:analyzeCase(row),last:row.attempts[0]?replayAnalysisAttempt(row,row.attempts[0]):null})));
  return {view,sources,sourceId,source,analysis,blocks,selected,selectedId,saved,mode,run,v,c,active,baseline,host,picture,acting,playing,locked,error,ready,tempo,confirmStop,frame,replayMode,replayData,calc,routeError,nextStep,explain,reference,referencePending,referenceError,computeReference,histories,TRANSFER_TRACKS,transferGoals,ANALYSIS_LIMIT,analysisBadges,description,colorNames,labelGoal,labels,fmtDate,statusText,jump,reviewKind,selectBlock,changeSource,changeMode,play,pause:()=>{cancelPlayback=true;},act,capture,start,focus:f=>scene?.focus(f),resetView:()=>scene?.resetView()};
 },
 template:`<main class="bp-page analysis-page">
  <header class="bp-head"><div><div class="eyebrow">PERSÖNLICHE LÖSUNGSANALYSE</div><h1>Lerne aus deinen eigenen Zügen.</h1><p>Sieh dir deinen Lösungsweg noch einmal an, verstehe mögliche Umwege und trainiere genau die Stellung, an der du weiterlernen möchtest.</p></div><div class="tech-header-actions"><button class="btn primary" :disabled="locked" @click="$emit('review')">Wiederholungstraining</button><button class="btn outline" :disabled="locked" @click="$emit('navigator')">Lösungsnavigator</button><button class="btn outline" :disabled="locked" @click="$emit('back')">Lernreise</button></div></header><WhyMode mode="analysis"/>
  <div class="sp-stats panel ws-stats"><div><span class="eyebrow">EIGENE ÜBUNGEN</span><strong>{{view.cases.length}}</strong><small>Aus echten Navigator-Abschnitten</small></div><div><span class="eyebrow">ERNEUT GELÖST</span><strong>{{view.completed}}</strong><small>Aus den gespeicherten Versuchen</small></div><div><span class="eyebrow">VERBESSERUNGEN</span><strong>{{view.improved}}</strong><small>Ohne Drehhilfe im Wiederholungsversuch</small></div></div>
  <div v-if="offline||storageError" class="journey-error" role="alert">{{offline?'Online-Verbindung unterbrochen. Dein bestätigter Stand bleibt gespeichert.':'Lokaler Speicher ist nicht verfügbar.'}} <button v-if="offline" class="btn outline" @click="$emit('reconnect')">Erneut verbinden</button></div>
  <section class="panel analysis-tabs"><button class="btn" :class="mode==='review'?'primary':'outline'" :disabled="locked" @click="changeMode('review')">Lösungsweg analysieren</button><button class="btn" :class="mode==='practice'?'primary':'outline'" :disabled="locked" @click="changeMode('practice')">{{active?'Übung fortsetzen':'Meine Wiederholungsübungen'}}</button></section>
  <div class="transfer-layout">
   <section class="panel transfer-coach">
    <template v-if="mode==='review'">
     <template v-if="!analysis"><h2>Dein eigener Lösungsweg fehlt noch.</h2><p>Spiele im Lösungsnavigator eine Bewegungsfolge und bewerte den Zwischenstand. Danach findest du hier deine tatsächlichen Drehungen und kannst daraus eine Übung erstellen.</p><button class="btn primary" :disabled="locked" @click="$emit('navigator')">Zum Lösungsnavigator</button></template>
     <template v-else>
      <label class="analysis-label">Lösungsversuch<select v-model="sourceId" :disabled="locked" @change="changeSource"><option value="">Letzter verfügbarer Versuch</option><option v-for="r in sources" :key="r.runId" :value="r.runId">{{fmtDate(r.startedAt)}} · {{TRANSFER_TRACKS[r.track]}} · {{r.state}}</option></select></label>
      <h2>Deine Bewegungsabschnitte</h2><p v-if="!blocks.length">Es sind Züge gespeichert, aber noch kein Abschnitt wurde bewertet. Spiele weiter und bestätige den Zwischenstand im Navigator.</p>
      <div v-if="blocks.length" class="analysis-blocks"><button v-for="b in blocks" :key="b.index" class="btn outline" :class="{active:selected?.index===b.index}" :disabled="locked" @click="selectBlock(b)"><strong>{{labelGoal(b.target)}}</strong><span>{{b.moves.length}} Drehungen · {{statusText(b)}}</span><small v-if="b.analysis.saved">{{b.analysis.saved}} zusammenfassbare Drehungen</small><small v-else-if="b.analysis.lost.length">Frühere Ziele am Ende offen</small></button></div>
      <template v-if="selected"><div class="alg-goal"><strong>{{labelGoal(selected.target)}}</strong><p>{{selected.analysis.before}} → {{selected.analysis.after}} / {{selected.analysis.total}} Zielmerkmale.</p><p v-if="selected.analysis.lost.length">Am Ende nicht wiederhergestellt: {{labels(selected.analysis.lost)}}.</p><p v-if="selected.analysis.gained.length">Neu erreicht: {{labels(selected.analysis.gained)}}.</p><p v-if="selected.analysis.loops">{{selected.analysis.loops}} Rückkehr(en) zu einem identischen Würfelzustand. Diese Schleifen lassen sich entfernen.</p><p v-if="!selected.analysis.saved&&!selected.analysis.lost.length&&selected.analysis.success">Keine entfernbare Schleife in diesem Abschnitt gefunden. Andere Lösungen können trotzdem kürzer sein.</p><small>{{selected.hints}} Hinweise · {{selected.compares}} Vergleiche im Original</small></div>
       <div class="analysis-alternatives"><h3>Dein Weg und eine Alternative</h3><div><strong>Original · {{selected.moves.length}} Drehungen</strong><code>{{selected.moves.join(' ')}}</code><button class="btn outline" :disabled="locked" @click="reviewKind('original')">Original ansehen</button></div><div><strong>Vereinfacht · {{selected.analysis.alternative.length}} Drehungen</strong><code>{{selected.analysis.alternative.join(' ')||'Keine Drehung nötig'}}</code><button class="btn outline" :disabled="locked||!selected.analysis.saved" @click="reviewKind('alternative')">Alternative ansehen</button></div><p>Beide Folgen enden am exakt gleichen Würfelzustand. {{selected.analysis.success?'Das ursprüngliche Ziel bleibt erreicht.':'Das offene Ziel wird durch diese Vereinfachung noch nicht gelöst.'}} Kein Anspruch auf die kürzeste Folge.</p><div><strong>Geprüfter Zielweg</strong><p>Berechnet eine mögliche Lösung vom Originalstart bis zum Ziel – mit erhaltenen früheren Teilzielen. Verwendet die Anfängermethode.</p><button class="btn outline" :disabled="locked||referencePending" @click="computeReference">{{referencePending?'Wird berechnet …':'Zielweg berechnen'}}</button><p v-if="referenceError" role="alert">{{referenceError}}</p><template v-if="reference"><strong>{{reference.moves.length}} Drehungen · Ziel erreicht</strong><code>{{reference.moves.join(' ')}}</code><button class="btn outline" :disabled="locked" @click="reviewKind('reference')">Zielweg ansehen</button></template></div></div>
       <button v-if="!saved" class="btn primary" :disabled="locked||active" @click="capture">Aus diesem Abschnitt eine Übung erstellen</button><button v-else class="btn primary" :disabled="locked" @click="changeMode('practice')">Gespeicherte Übung öffnen</button><small v-if="active">Beende zuerst deine aktive Wiederholungsübung, bevor du eine neue speicherst.</small>
      </template>
     </template>
    </template>
    <template v-else>
     <template v-if="c&&v">
      <h2>{{active?'Dieselbe Stellung, neuer Versuch':run.state==='Bestanden'?'Wiederholung geschafft':run.state==='Limit'?'Übungsgrenze erreicht':'Versuch beendet'}}</h2>
      <div class="alg-goal"><strong>{{labelGoal(c.target)}}</strong><p>{{transferGoals[c.target].goal}}</p><progress aria-label="Zielmerkmale" :value="v.score.correct" :max="v.score.total||1"/><small>{{v.score.correct}} / {{v.score.total}} Zielmerkmale · {{v.moves}} {{v.moves===1?'Drehung':'Drehungen'}}</small><p v-if="v.lost.length">Vorher erreichte Ziele wiederherstellen: {{labels(v.lost)}}.</p></div>
      <div v-if="!active" class="bp-feedback" :class="{good:v.done}" role="status"><strong>{{v.improved?'Verbesserung nachgewiesen!':v.done?'Ziel erreicht!':'Ziel noch offen'}}</strong><p v-if="v.done&&baseline.success">Original {{c.moves.length}} · Wiederholung {{v.moves}} Drehungen. {{v.delta>0?v.delta+' weniger Drehungen.':v.delta===0?'Gleiche Zugzahl.':(-v.delta)+' zusätzliche Drehungen.'}}</p><p v-else-if="v.done">Im Original war das Ziel noch offen oder frühere Ziele fehlten. Du hast jetzt beides erfüllt.</p><p v-if="v.help">Mit Drehhilfe gelöst zählt als Übung, nicht als hilfefreie Verbesserung.</p><button class="btn primary" :disabled="locked" @click="start(run.caseId)">Stellung erneut üben</button></div>
      <template v-else><p>Bereits vor dem Originalabschnitt erreichte Ziele müssen am Ende erhalten bleiben. Jeder legale Weg zum Ziel ist erlaubt.</p><div class="bp-hint" v-if="v.help"><strong>Geprüfte Drehhilfe</strong><p v-if="calc" role="status">Berechne eine sichere Lösung …</p><p v-if="routeError">{{routeError}}</p><template v-if="nextStep"><p><strong>{{colorNames[nextStep.move[0]]}} · {{description(nextStep.move).direction}}</strong></p><p>{{explain?.reason||description(nextStep.move).detail}}</p><p v-if="explain?.caution">{{explain.caution}}</p><button class="btn primary" :disabled="locked" @click="act('turn',{move:nextStep.move})">Diese Drehung ausführen</button></template><small>Die sichere Route verwendet die Anfängermethode.</small></div><button v-else class="btn outline" :disabled="locked" @click="act('hint')">Drehhilfe anfordern</button>
       <div class="nav-live"><small>{{v.moves}} / {{ANALYSIS_LIMIT.turns}} Drehungen</small><small>{{v.help?'Mit Hilfe':'Ohne Drehhilfe'}}</small></div>
       <button v-if="!confirmStop" class="btn subtle" :disabled="locked" @click="confirmStop=true">Versuch beenden</button><div v-else class="bp-feedback"><p>Versuch als beendet speichern?</p><button class="btn outline" :disabled="locked" @click="act('stop')">Ja, beenden</button><button class="btn subtle" @click="confirmStop=false">Weiter üben</button></div>
      </template>
     </template>
     <h2>Meine Übungsstellungen</h2><p v-if="!histories.length">Wähle zuerst im Lösungsweg einen bewerteten Abschnitt aus.</p>
     <div class="analysis-blocks"><article v-for="h in histories" :key="h.id"><strong>{{labelGoal(h.row.target)}}</strong><span>{{TRANSFER_TRACKS[h.row.track]}} · Original {{h.row.moves.length}} Drehungen</span><small>{{h.last?h.last.improved?'Verbessert':h.last.done?'Erneut gelöst':'Noch nicht gelöst':'Noch nicht geübt'}}</small><button class="btn outline" :disabled="locked||active" @click="start(h.id)">Übung starten</button></article></div>
     <p class="bp-view-tip">Die letzten {{ANALYSIS_LIMIT.cases}} Stellungen mit je {{ANALYSIS_LIMIT.attempts}} Versuchen bleiben im Lernprofil gespeichert.</p>
    </template>
    <div v-if="error" class="journey-error" role="alert">{{error}}</div>
   </section>
   <section class="panel transfer-arena">
    <div class="bp-arena-head"><div><h2>{{mode==='review'?'Wiedergabe':'Dein Übungswürfel'}}</h2><small>{{account?'Fortschritt im Konto gespeichert':'Fortschritt lokal gespeichert'}}</small></div><button class="btn subtle" :disabled="playing" @click="resetView">Ansicht zurücksetzen</button></div>
    <div ref="host" class="bp-stage dock-cube" role="img" aria-label="Interaktive dreidimensionale Würfelansicht"></div><p class="bp-view-tip">{{ready?'Ziehe zur Ansicht aus anderen Richtungen. Weiß bleibt der Bezugspunkt.':'Verwende das Würfelnetz.'}}</p><div class="transfer-net"><BeginnerNet :state="picture"/></div>
    <template v-if="mode==='review'&&analysis"><div class="analysis-playback"><div><strong>{{replayMode==='full'?'Gesamter Versuch':replayMode==='alternative'?'Vereinfachte Folge':replayMode==='reference'?'Geprüfter Zielweg':'Originalabschnitt'}}</strong><span>{{frame}} / {{replayData.moves.length}} Drehungen</span></div><label class="analysis-label">Zeitpunkt<input type="range" min="0" :max="replayData.moves.length" :value="frame" :disabled="locked" @input="jump($event.target.value)"/></label><div class="analysis-buttons"><button class="btn outline" :disabled="locked||frame===0" @click="jump(frame-1)">Zurück</button><button class="btn primary" v-if="!playing" :disabled="locked||!replayData.moves.length" @click="play">Abspielen</button><button class="btn primary" v-else @click="pause">Pause</button><button class="btn outline" :disabled="locked||frame===replayData.moves.length" @click="jump(frame+1)">Weiter</button><button class="btn subtle" :disabled="locked" @click="reviewKind('full')">Gesamten Weg ansehen</button></div><p v-if="frame>0">Letzte Drehung: {{replayData.moves[frame-1]}} · {{description(replayData.moves[frame-1]).direction}}</p></div></template>
    <template v-if="mode==='practice'&&active"><h3>Ebenen drehen</h3><TurnControls :why="explain?.reason" :disabled="locked" :highlight="nextStep?.move" @turn="m=>act('turn',{move:m})" @focus="focus"/><p class="bp-view-tip">Drehrichtung immer beim Blick direkt auf die gewählte Mitte.</p></template>
    <label class="alg-tempo">Drehtempo <select v-model="tempo" :disabled="locked"><option value="normal">Normal</option><option value="slow">Langsam</option></select></label>
   </section>
  </div>
  <section class="panel transfer-profile"><h2>Dein persönliches Kompetenzprofil</h2><p>Beobachtete Wiederholungen pro Lösungsziel; kein allgemeiner Kompetenztest. Die Auswertung nutzt die gespeicherten Versuche, nicht erfundene Lernwerte.</p><div v-if="view.skills.length" class="transfer-skill-grid"><article v-for="s in view.skills" :key="s.track+':'+s.target"><strong>{{labelGoal(s.target)}}</strong><span>{{TRANSFER_TRACKS[s.track]}}</span><progress aria-label="Gelöste Wiederholungen" :value="s.completed" :max="s.attempts||1"/><small>{{s.completed}} / {{s.attempts}} gelöst · {{s.improved}} verbessert</small></article></div><p v-else>Nach deinen ersten Wiederholungsversuchen erscheint hier dein Lernverlauf.</p><div v-if="view.weeks.length" class="analysis-weeks"><h3>Wochenverlauf (UTC, Montag)</h3><div v-for="w in view.weeks" :key="w.week"><strong>{{w.week}}</strong><span>{{w.attempts}} {{w.attempts===1?'Versuch':'Versuche'}}</span><progress aria-label="Gelöste Versuche dieser Woche" :value="w.completed" :max="w.attempts"/><span>{{w.completed}} gelöst · {{w.improved}} verbessert</span></div></div></section>
  <section class="panel il-awards"><h2>Abzeichen</h2><div><article v-for="badge in analysisBadges" :key="badge.id" :class="{earned:badge.earned(profile)}"><span>{{badge.icon}}</span><strong>{{badge.title}}</strong><small>{{badge.earned(profile)?'Verdient':'Noch nicht verdient'}}</small><p>{{badge.desc}}</p></article></div></section>
 </main>`
};
