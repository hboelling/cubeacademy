import {computed,ref,watch,onMounted,onUnmounted} from 'vue';
import {createScene} from './create-scene.js';
import {BeginnerNet,TurnControls} from './beginner-path-view.js';
import {autonomyTrainingView,autonomyBadges,AUTONOMY_LEVELS,AUTONOMY_LIMIT} from './autonomy-training.js';
import {transferGoals,transferGoalScore} from './transfer-catalog.js';
import {BEGINNER_PHASES} from './beginner-path.js';
import {SOLVED,description,colorNames,applyMove} from './cube-rules.js';
import {advanceRoute,phaseMoves} from './beginner-path-coach.js';
import {verifiedAnalysisRoute} from './analysis-route.js';
import {explainMove} from './coach.js';

export const AutonomyTrainingView={
 components:{BeginnerNet,TurnControls},
 props:{profile:Object,account:Object,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function},
 emits:['back','dialog','review','reconnect'],
 setup(props){
  const view=computed(()=>autonomyTrainingView(props.profile)),run=computed(()=>view.value.active),v=computed(()=>view.value.replay);
  const full=computed(()=>run.value?.scope==='full'),host=ref(null),picture=ref(SOLVED),acting=ref(false),ready=ref(false),error=ref(''),confirmStop=ref(false);
  const route=ref(null),calculating=ref(false),routeError=ref('');
  const locked=computed(()=>props.busy||props.offline||acting.value);
  const step=computed(()=>!full.value&&v.value?.hints===2&&route.value?.[0]?.before===v.value.state?route.value[0]:null);
  const explanation=computed(()=>step.value?explainMove(v.value.state,phaseMoves(route.value),step.value.phase):null);
  const goalScore=computed(()=>run.value&&!full.value?transferGoalScore(run.value.scope,v.value.state):null);
  const phaseInfo=computed(()=>BEGINNER_PHASES.find(p=>p.id===run.value?.scope));
  const lastSkill=computed(()=>view.value.skills.find(s=>s.goal===view.value.last?.scope));
  const label=g=>g==='full'?'Vollständiger Selbsttest':transferGoals[g]?.title||g;
  const levelName=n=>AUTONOMY_LEVELS[n]||'';
  const displayState=computed(()=>v.value?.state||view.value.lastReplay?.state||SOLVED);
  let scene,worker,timer,req=0,disposed=false;
  function show(){
   if(disposed)return;picture.value=displayState.value;
   scene?.render(picture.value);scene?.setHint(step.value?.move||null);
  }
  function cancel(){
   req++;clearTimeout(timer);worker?.terminate();worker=null;route.value=null;calculating.value=false;routeError.value='';
  }
  function guide(){
   if(disposed||!run.value||full.value||v.value?.hints!==2){cancel();show();return;}
   if(step.value){show();return;}
   cancel();const id=req,state=v.value.state,runId=run.value.runId,context={track:'beginner',target:run.value.scope,initial:v.value.initial};
   calculating.value=true;
   const fail=message=>{if(!disposed&&req===id){cancel();routeError.value=message;show();}};
   try{
    worker=new Worker(new URL('./beginner.worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
     if(disposed||req!==id||data.id!==id||runId!==run.value?.runId||v.value?.state!==state)return;
     if(!data.phases&&!data.error)return;
     clearTimeout(timer);worker?.terminate();worker=null;calculating.value=false;
     route.value=data.phases?verifiedAnalysisRoute(context,state,data.phases):null;
     if(!route.value?.length)routeError.value='Für diese Stellung konnte keine geprüfte Drehhilfe berechnet werden.';
     show();
    };
    worker.onerror=()=>fail('Der Lösungsworker konnte nicht antworten.');
    timer=setTimeout(()=>fail('Die Berechnung hat zu lange gedauert. Du kannst sie erneut versuchen.'),25000);
    worker.postMessage({id,state});
   }catch{fail('Der Lösungsworker ist nicht verfügbar.');}
  }
  async function send(input){
   if(locked.value)return;acting.value=true;error.value='';
   const before=v.value?.state,oldRoute=route.value;
   try{
    if(!await props.action(input)){error.value='Die Aktion konnte nicht gespeichert werden. Prüfe deinen aktuellen Stand und versuche es erneut.';return;}
    if(disposed)return;
    if(input.kind==='start'){confirmStop.value=false;cancel();}
    if(input.kind==='turn'){
     route.value=run.value?advanceRoute(oldRoute,before,input.move,v.value.state):null;
     scene?.setHint(null);try{await scene?.turn(input.move,300);}catch{}
     if(disposed)return;picture.value=applyMove(before,input.move);
    }
    if(!run.value)confirmStop.value=false;
    show();guide();
   }catch{error.value='Die Aktion konnte nicht abgeschlossen werden.';}finally{acting.value=false;}
  }
  const act=(kind,extra={})=>run.value&&send({kind,runId:run.value.runId,...extra});
  const start=scope=>send({kind:'start',scope});
  const resultText=computed(()=>{
   const a=view.value.last,r=view.value.lastReplay;if(!a||!r)return '';
   if(a.scope==='full')return r.done?'Du hast den vollständigen Mischwürfel ohne App-Hinweise gelöst.':'Der Selbsttest wurde beendet. Die nächste Übung knüpft an den sichtbaren Endzustand an.';
   if(!r.done)return 'Der Versuch bleibt gespeichert. Beim nächsten Training erhältst du wieder mehr Unterstützung (bis zur höchsten Stufe).';
   if(r.hints)return 'Das Ziel ist erreicht. Weil du Hilfe benötigt hast, bleibt der Nachweis offen; der Coach erhöht die Unterstützung für den nächsten Versuch.';
   if(a.level>0)return 'Das Ziel ist erreicht. Beim nächsten Versuch derselben Technik zieht sich der Coach weiter zurück.';
   return lastSkill.value?.mastered?'Zwei unterschiedliche Stellungen ohne Coach gelöst. Diese Technik ist im aktuellen Verlauf bestätigt.':'Eine Stellung ohne Coach gelöst. Bestätige deine Technik noch an einer anderen Stellung.';
  });
  onMounted(()=>{try{scene=createScene(host.value,()=>{});ready.value=true;}catch{}show();guide();});
  watch(()=>props.profile,()=>{if(!acting.value){show();guide();}});
  onUnmounted(()=>{disposed=true;cancel();scene?.dispose();scene=null;});
  return {view,run,v,full,host,picture,ready,locked,error,confirmStop,calculating,routeError,step,explanation,goalScore,phaseInfo,lastSkill,label,levelName,resultText,act,start,guide,autonomyBadges,AUTONOMY_LEVELS,AUTONOMY_LIMIT,transferGoals,description,colorNames,focus:f=>scene?.focus(f),resetView:()=>scene?.resetView()};
 },
 template:`<main class="bp-page autonomy-page">
 <header class="bp-head"><div><div class="eyebrow">ADAPTIVES SELBSTSTÄNDIGKEITSTRAINING</div><h1>Dein Können. Deine Lösung.</h1><p>Trainiere jede Technik, bis du ohne Coach auskommst. Der Coach zieht sich nach Erfolgen zurück und bietet bei Bedarf wieder Unterstützung.</p></div><div class="tech-header-actions"><button class="btn outline" :disabled="locked" @click="$emit('dialog')">Lösungsdialog</button><button class="btn outline" :disabled="locked" @click="$emit('review')">Wiederholung</button><button class="btn outline" :disabled="locked" @click="$emit('back')">Lernreise</button></div></header><WhyMode mode="autonomy"/>
 <div v-if="offline||storageError" class="journey-error" role="alert">{{offline?'Online-Verbindung unterbrochen. Dein bestätigter Stand bleibt gespeichert.':'Lokaler Speicher ist nicht verfügbar.'}} <button v-if="offline" class="btn outline" @click="$emit('reconnect')">Erneut verbinden</button></div>
 <div v-if="!full" class="panel autonomy-stats"><div><span class="eyebrow">TECHNIKEN SELBSTSTÄNDIG</span><strong>{{view.mastered}} / 7</strong><progress aria-label="Bestätigte Techniken" :value="view.mastered" max="7"/></div><div><span class="eyebrow">VOLLSTÄNDIGE SELBSTTESTS</span><strong>{{view.fullProofs}} <small>unterschiedliche Würfel</small></strong><small>Ohne App-Hilfen gelöst</small></div><div><span class="eyebrow">NÄCHSTE LERNSTUFE</span><strong class="autonomy-next">{{view.recommendation.goal?label(view.recommendation.goal):'Selbsttest'}}</strong><small>{{view.recommendation.goal?levelName(view.skills.find(s=>s.goal===view.recommendation.goal).level):'Alle Techniken bestätigt'}}</small></div></div>
 <div class="transfer-layout">
 <section class="panel transfer-coach">
 <template v-if="run">
  <span class="eyebrow">{{full?'SELBSTTEST · OHNE HILFE':levelName(run.level).toUpperCase()}}</span>
  <h2>{{label(run.scope)}}</h2>
  <template v-if="full"><p>Löse alle sechs Seiten selbst. Während des Tests gibt es keine Teilzielanzeige, Drehhilfe oder Rückgängig-Funktion.</p></template>
  <template v-else>
   <div class="autonomy-levels" aria-label="Unterstützungsstufen"><span v-for="n in [2,1,0]" :key="n" :class="{active:run.level===n}" :aria-current="run.level===n?'step':null">{{levelName(n)}}</span></div>
   <p v-if="run.level>=1">{{transferGoals[run.scope].goal}}</p>
   <div v-if="run.level===2" class="alg-goal"><strong>Woran erkenne ich das Ziel?</strong><p>{{phaseInfo?.sign}}</p><progress aria-label="Zielmerkmale" :value="goalScore.correct" :max="goalScore.total||1"/><small>{{goalScore.correct}} / {{goalScore.total}} Zielsteine stimmen.</small></div>
   <p v-if="run.level===0&&!v.hints">Du kennst das Teilziel. Wähle die Drehungen selbst; es werden keine Zielmerkmale oder Zugvorschläge eingeblendet.</p>
   <div v-if="v.offerHelp&&!v.hints" class="bp-feedback"><strong>Eine Pause zum Nachdenken?</strong><p>Du hast schon einige Drehungen ausprobiert oder eine Stellung wiederholt. Das muss kein Fehler sein. Du kannst selbst weiterdrehen oder eine Denkhilfe anfordern.</p></div>
   <div v-if="v.hints>=1" class="bp-hint"><strong>Denkhilfe</strong><p>{{transferGoals[run.scope].hint}}</p><p>{{phaseInfo?.why}}</p><small>Dieser Versuch bleibt eine Übung, auch wenn du das Ziel erreichst.</small></div>
   <div v-if="v.hints===2" class="bp-hint"><strong>Geprüfte Drehhilfe</strong><p v-if="calculating" role="status">Berechne eine passende Lösung …</p><p v-if="routeError">{{routeError}} <button class="btn outline" :disabled="locked" @click="guide">Erneut berechnen</button></p><template v-if="step"><p><strong>{{colorNames[step.move[0]]}} · {{description(step.move).direction}}</strong></p><p>{{explanation?.reason||description(step.move).detail}}</p><p v-if="explanation?.caution">{{explanation.caution}}</p><button class="btn primary" :disabled="locked" @click="act('turn',{move:step.move})">Diese Drehung ausführen</button></template></div>
   <button v-if="v.hints<2" class="btn outline" :disabled="locked" @click="act('hint')">{{v.hints?'Konkrete Drehhilfe anfordern':'Denkhilfe anfordern'}}</button>
  </template>
  <div class="nav-live"><small>{{v.turns}} / {{full?AUTONOMY_LIMIT.fullTurns:AUTONOMY_LIMIT.practiceTurns}} Drehungen</small><small>{{full?'Ohne App-Hilfe':v.hints?'Mit angeforderter Hilfe':levelName(run.level)}}</small></div>
  <button v-if="!confirmStop" class="btn subtle" :disabled="locked" @click="confirmStop=true">Versuch beenden</button><div v-else class="bp-feedback"><p>Versuch beenden und bisherigen Stand speichern?</p><button class="btn outline" :disabled="locked" @click="act('stop')">Ja, beenden</button><button class="btn subtle" :disabled="locked" @click="confirmStop=false">Weiter üben</button></div>
 </template>
 <template v-else>
  <div v-if="view.last" class="bp-feedback" :class="{good:view.lastReplay.done}" role="status"><strong>{{view.lastReplay.done?'Ziel erreicht!':'Versuch gespeichert'}}</strong><p>{{label(view.last.scope)}} · {{view.lastReplay.turns}} {{view.lastReplay.turns===1?'Drehung':'Drehungen'}}</p><p>{{resultText}}</p><p v-if="lastSkill">Nächste Stufe: <strong>{{levelName(lastSkill.level)}}</strong> · {{lastSkill.proofs}} / 2 unabhängige Stellungen</p></div>
  <span class="eyebrow">DEINE EMPFEHLUNG</span><h2>{{view.recommendation.goal?label(view.recommendation.goal):'Bereit für einen ganzen Würfel?'}}</h2><p>{{view.recommendation.reason}}</p>
  <button v-if="view.recommendation.goal" class="btn primary" :disabled="locked" @click="start(view.recommendation.goal)">Empfohlene Technik starten</button>
  <div class="autonomy-exam"><h3>Vollständiger Selbsttest</h3><p>20 zufällige Mischdrehungen. Löse den Würfel allein, ohne Zeitdruck. Du kannst ihn jederzeit versuchen.</p><button class="btn outline" :disabled="locked" @click="start('full')">Selbsttest starten</button></div>
  <p class="bp-view-tip">Erklärt: Ziel und Merkmale. Reduziert: nur Zielbeschreibung. Ohne Coach: nur Teilzielname. Zwei unterschiedliche Lösungen ohne Coach bestätigen die Technik; Hilfe oder Abbruch erhöht die Unterstützung erneut.</p>
 </template>
 <p v-if="error" class="journey-error" role="alert">{{error}}</p>
 </section>
 <section class="panel transfer-arena"><div class="bp-arena-head"><div><h2>Dein Würfel</h2><small>{{account?'Fortschritt im Konto gespeichert':'Fortschritt lokal gespeichert'}}</small></div><button class="btn subtle" @click="resetView">Ansicht zurücksetzen</button></div><div ref="host" class="bp-stage dock-cube" role="img" aria-label="Interaktive dreidimensionale Würfelansicht"></div><p class="bp-view-tip">{{ready?'Ziehe zur Ansicht aus anderen Richtungen. Weiß bleibt der Bezugspunkt.':'Verwende das Würfelnetz.'}}</p><div class="transfer-net"><BeginnerNet :state="picture"/></div><template v-if="run"><h3>Ebenen drehen</h3><TurnControls :why="explanation?.reason" :disabled="locked" :highlight="step?.move" @turn="m=>act('turn',{move:m})" @focus="focus"/><p class="bp-view-tip">Drehrichtung immer beim Blick direkt auf die gewählte Mitte.</p></template></section>
 </div>
 <section v-if="!full" class="panel autonomy-techniques"><div><h2>Deine sieben Techniken</h2><p>Jede Technik wird getrennt bewertet. Eine vorübergehend geöffnete Ebene ist kein Fehlernachweis.</p></div><div class="autonomy-grid"><article v-for="s in view.skills" :key="s.goal" :class="{confirmed:s.mastered}"><div class="autonomy-card-title"><strong>{{label(s.goal)}}</strong><span :class="['autonomy-status',s.mastered?'confirmed':'']">{{s.mastered?'Bestätigt':levelName(s.level)}}</span></div><progress :aria-label="label(s.goal)+' unabhängige Stellungen'" :value="s.proofs" max="2"/><small>{{s.proofs}} / 2 ohne Coach · {{s.attempts}} {{s.attempts===1?'gespeicherter Versuch':'gespeicherte Versuche'}}</small><button class="btn outline" :disabled="locked||!!run" @click="start(s.goal)">{{s.mastered?'Erneut üben':'Technik üben'}}</button></article></div></section>
 <section v-if="!full" class="panel autonomy-techniques"><h2>Deine Abzeichen</h2><div class="autonomy-badges"><article v-for="b in autonomyBadges" :key="b.id"><span class="autonomy-badge-icon" aria-hidden="true">{{b.icon}}</span><div><strong>{{b.title}}</strong><small>{{b.earned(profile)?'Bestätigt':'Noch nicht bestätigt'}}</small><p>{{b.desc}}</p></div></article></div><p class="bp-view-tip">Der Coach bewertet nur beobachtete App-Aktionen im begrenzten aktuellen Verlauf. Externe Hilfe oder ein echter Würfel außerhalb der App sind nicht kontrollierbar.</p></section>
 </main>`
};
