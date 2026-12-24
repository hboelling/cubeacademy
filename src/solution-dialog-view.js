import {computed,ref,watch,onMounted,onUnmounted} from 'vue';
import {createScene} from './create-scene.js';
import {BeginnerNet,TurnControls} from './beginner-path-view.js';
import {solutionDialogView,dialogBadges,DIALOG_GOALS,DIALOG_LIMIT,EFFECTS,dialogPlanExplanation} from './solution-dialog.js';
import {transferGoals,transferMet} from './transfer-catalog.js';
import {SOLVED,applyMove,description,colorNames} from './cube-rules.js';
import {locatePiece,positionLabel} from './intuition.js';
import {verifiedAnalysisRoute} from './analysis-route.js';

const stages=[['goal','Teilziel'],['piece','Zielstein'],['plan','Zugplan'],['position','Vorhersage'],['result','Auswertung']];
export const SolutionDialogView={
 components:{BeginnerNet,TurnControls},
 props:{profile:Object,account:Object,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function},
 emits:['autonomy','back','review','navigator','reconnect'],
 setup(props){
  const view=computed(()=>solutionDialogView(props.profile)),run=computed(()=>view.value.active),v=computed(()=>view.value.replay),active=computed(()=>run.value?.state==='Aktiv');
  const draft=ref([]),chosenGoal=ref(view.value.suggested),host=ref(null),picture=ref(SOLVED),acting=ref(false),ready=ref(false),error=ref(''),confirmStop=ref(false);
  const route=ref(null),calculation=ref(false),routeError=ref('');
  const locked=computed(()=>props.busy||props.offline||acting.value);
  const maxPlan=computed(()=>Math.min(DIALOG_LIMIT.plan,DIALOG_LIMIT.turns-(v.value?.turns||0)));
  const selectedPiece=computed(()=>v.value?.round.piece?locatePiece(v.value.state,v.value.round.piece):null);
  const marked=computed(()=>v.value?.round.piece?locatePiece(picture.value,v.value.round.piece)?.indices||[]:[]);
  const pendingPiece=computed(()=>v.value?.score?.pending.find(p=>p.key===selectedPiece.value?.key));
  const suggestedPlan=computed(()=>{
   if(!route.value?.length||route.value[0].before!==v.value?.state)return [];
   return route.value.slice(0,Math.min(maxPlan.value,route.value[0].groupRemaining)).map(s=>s.move);
  });
  const result=computed(()=>v.value?.phase==='result'?{goal:v.value.goal,plan:v.value.round.plan,positionAnswer:v.value.round.position,effectAnswer:v.value.round.effect,
   positionCorrect:v.value.round.position===v.value.evaluation.position,effectCorrect:v.value.round.effect===v.value.evaluation.effect,evaluation:v.value.evaluation,piece:v.value.round.piece}:null);
  const explanation=computed(()=>result.value?dialogPlanExplanation(result.value.evaluation,result.value.plan,result.value.goal):null);
  const stageIndex=computed(()=>Math.max(0,stages.findIndex(([id])=>id===(v.value?.phase==='effect'?'position':v.value?.phase))));
  const adaptive=computed(()=>{
   const prior=v.value?.lastPlan;
   if(prior?.pieceMisses)return 'Prüfe die Farben und den Zielplatz eines Steins, bevor du seine Drehbewegung planst.';
   if(prior&&!prior.positionCorrect)return 'Verfolge zunächst nur einen Stein. Prüfe bei jeder Drehung, ob er auf der gewählten Ebene liegt.';
   if(prior&&!prior.effectCorrect)return 'Zähle vor und nach der geplanten Folge die Zielsteine. Mehr passende Sticker allein genügen nicht.';
   if(prior&&prior.evaluation.displaced.length)return 'Achte am nächsten Zwischenstand darauf, die bereits gelösten Bereiche wiederherzustellen.';
   if(v.value?.loops>1)return 'Du bist schon mehrfach zu einem früheren Zustand zurückgekehrt. Plane lieber eine kurze neue Folge.';
   return 'Überlege zuerst selbst. Eine richtige Vorhersage ist genauso wichtig wie ein schneller Zug.';
  });
  const trace=computed(()=>{
   const r=result.value;if(!r)return [];
   return r.plan.map((move,i)=>{
    const a=locatePiece(r.evaluation.frames[i],r.piece),b=locatePiece(r.evaluation.frames[i+1],r.piece);
    return {move,from:positionLabel(a.pos.join(',')),to:positionLabel(b.pos.join(',')),changed:a.pos.join(',')!==b.pos.join(',')||a.orientation!==b.orientation};
   });
  });
  let scene,worker,timer,req=0,disposed=false;
  function show(){
   if(disposed)return;picture.value=v.value?.state||SOLVED;
   scene?.render(picture.value);
   scene?.setHint(active.value&&v.value.phase==='plan'?suggestedPlan.value[0]||null:null,selectedPiece.value?.pos);
  }
  function cancel(){req++;clearTimeout(timer);worker?.terminate();worker=null;route.value=null;calculation.value=false;routeError.value='';}
  function guide(){
   if(disposed||!active.value||v.value?.phase!=='plan'||v.value.round.hints!==2){cancel();show();return;}
   if(suggestedPlan.value.length){show();return;}
   cancel();const id=req,state=v.value.state,runId=run.value.runId,context={track:'beginner',target:v.value.goal,initial:v.value.goalInitial};
   calculation.value=true;
   try{
    worker=new Worker(new URL('./beginner.worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
     if(disposed||req!==id||data.id!==id||runId!==run.value?.runId||v.value?.phase!=='plan'||v.value.state!==state)return;
     if(!data.phases&&!data.error)return;
     clearTimeout(timer);worker?.terminate();worker=null;calculation.value=false;
     route.value=data.phases?verifiedAnalysisRoute(context,state,data.phases):null;
     if(!suggestedPlan.value.length)routeError.value='Für diese Stellung konnte kein geprüfter Teilplan berechnet werden.';
     show();
    };
    worker.onerror=()=>{if(!disposed&&req===id){cancel();routeError.value='Der Lösungsworker konnte nicht antworten.';}};
    timer=setTimeout(()=>{if(!disposed&&req===id){cancel();routeError.value='Die Berechnung hat zu lange gedauert. Du kannst sie erneut versuchen.';}},25000);
    worker.postMessage({id,state});
   }catch{cancel();routeError.value='Der Lösungsworker ist nicht verfügbar.';}
  }
  async function send(input){
   if(locked.value)return;acting.value=true;error.value='';
   const before=v.value?.state,plan=input.kind==='apply'?[...v.value.round.plan]:[];
   try{
    if(!await props.action(input)){error.value='Die Aktion konnte nicht gespeichert werden. Prüfe den aktuellen Dialog und versuche es erneut.';return;}
    if(disposed)return;
    if(input.kind==='start'||input.kind==='discard'||input.kind==='apply'||input.kind==='piece'&&v.value.phase==='plan'){draft.value=[];confirmStop.value=false;}
    if(plan.length){
     cancel();let state=before;scene?.setHint(null);
     for(const move of plan){
      if(disposed)break;
      try{await scene?.turn(move,280);}catch{}
      if(disposed)break;
      state=applyMove(state,move);picture.value=state;scene?.render(state);
     }
    }
    show();guide();
   }catch{error.value='Die Aktion konnte nicht abgeschlossen werden.';}finally{acting.value=false;}
  }
  const act=(kind,extra={})=>active.value&&send({kind,runId:run.value.runId,...extra});
  const selectGoal=choice=>act('goal',{choice});
  const selectPiece=choice=>act('piece',{choice});
  const append=move=>{if(!locked.value&&v.value?.phase==='plan'&&draft.value.length<maxPlan.value)draft.value=[...draft.value,move];};
  const remove=()=>{if(!locked.value)draft.value=draft.value.slice(0,-1);};
  const useSuggestion=()=>{if(!locked.value&&suggestedPlan.value.length)draft.value=[...suggestedPlan.value];};
  const label=g=>transferGoals[g]?.title||g;
  const labels=gs=>gs.map(label).join(', ');
  const goalFeedback=computed(()=>{
   const f=v.value?.lastFeedback;
   if(f?.kind==='goal'&&!f.correct)return transferMet(f.choice,v.value.state)?'Dieses Ziel ist bereits erfüllt. Suche das erste noch offene Teilziel.':'Prüfe zuerst die vorhergehenden Ebenen. Ein früheres Teilziel fehlt noch.';
   if(f?.kind==='piece'&&!f.correct)return 'Dieser Stein ist für das aktuelle Teilziel nicht relevant oder erfüllt sein Kriterium schon. Suche einen noch fehlenden Zielstein.';
   return '';
  });
  onMounted(()=>{try{scene=createScene(host.value,()=>{});ready.value=true;}catch{}show();guide();});
  watch(()=>props.profile,()=>{if(!acting.value){draft.value=[];show();guide();}});
  onUnmounted(()=>{disposed=true;cancel();scene?.dispose();scene=null;});
  return {view,run,v,active,draft,chosenGoal,host,picture,ready,error,confirmStop,locked,calculation,routeError,maxPlan,selectedPiece,marked,pendingPiece,suggestedPlan,result,explanation,stageIndex,adaptive,trace,stages,
   DIALOG_GOALS,DIALOG_LIMIT,EFFECTS,transferGoals,dialogBadges,description,colorNames,positionLabel,transferMet,label,labels,goalFeedback,send,act,selectGoal,selectPiece,append,remove,useSuggestion,guide,
   focus:f=>scene?.focus(f),resetView:()=>scene?.resetView()};
 },
 template:`<main class="bp-page dialog-page">
  <header class="bp-head"><div><div class="eyebrow">INTELLIGENTER LÖSUNGSDIALOG</div><h1>Denke selbst, bevor du drehst.</h1><p>Dein Lerncoach fragt nach dem nächsten Ziel, dem richtigen Stein und der Wirkung deiner Idee. Du entscheidest, wie du den Würfel löst.</p></div><div class="tech-header-actions"><button class="btn primary" :disabled="locked" @click="$emit('autonomy')">Selbstständigkeit trainieren</button><button class="btn outline" :disabled="locked" @click="$emit('review')">Wiederholungstraining</button><button class="btn outline" :disabled="locked" @click="$emit('back')">Lernreise</button></div></header><WhyMode mode="dialog"/>
  <div class="sp-stats panel ws-stats"><div><span class="eyebrow">AUSGEFÜHRTE PLÄNE</span><strong>{{view.applied}}</strong><small>Aus den gespeicherten Dialogen</small></div><div><span class="eyebrow">KORREKTE VORHERSAGEN</span><strong>{{view.predictions}}</strong><small>Position und Zielwirkung richtig</small></div><div><span class="eyebrow">EIGENSTÄNDIGE NACHWEISE</span><strong>{{view.evidence}}</strong><small>Unterschiedliche Startstellungen</small></div></div>
  <div v-if="offline||storageError" class="journey-error" role="alert">{{offline?'Online-Verbindung unterbrochen. Der bestätigte Dialog bleibt gespeichert.':'Lokaler Speicher ist nicht verfügbar.'}} <button v-if="offline" class="btn outline" @click="$emit('reconnect')">Erneut verbinden</button></div>
  <div class="transfer-layout">
   <section class="panel transfer-coach">
    <template v-if="!active">
     <div v-if="run" class="bp-feedback" :class="{good:v.done}"><h2>{{v.done?'Dialogaufgabe gelöst!':run.state==='Limit'?'Übungsgrenze erreicht':'Dialog beendet'}}</h2><p>{{v.turns}} ausgeführte Drehungen · {{v.correct}} richtige Vorhersagen bei ausgeführten Plänen · {{v.independent}} eigenständige Startstellungen.</p><p v-if="v.done&&v.hints">Du hast das Ziel erreicht. Wiederhole eine Variante ohne Hilfen, um dein Wissen selbstständig zu überprüfen.</p></div>
     <h2>Was möchtest du verstehen?</h2><p>{{view.recommendation}}</p>
     <label class="dialog-label">Teilziel für eine kurze Übung<select v-model="chosenGoal" :disabled="locked"><option v-for="g in DIALOG_GOALS" :key="g" :value="g">{{label(g)}}</option></select></label>
     <button class="btn primary" :disabled="locked" @click="send({kind:'start',mode:'practice',goal:chosenGoal})">Dialog zur Technik starten</button>
     <button class="btn outline" :disabled="locked" @click="send({kind:'start',mode:'full'})">Ganzen Mischwürfel im Dialog lösen</button>
     <p class="bp-view-tip">Der Coach erklärt die Anfängermethode. Eine Technikübung endet am Teilziel, ein vollständiger Dialog am gelösten Würfel.</p>
    </template>
    <template v-else>
     <div class="dialog-steps" aria-label="Dialogfortschritt"><span v-for="([id,name],i) in stages" :key="id" :class="{current:stageIndex===i,passed:stageIndex>i}" :aria-current="stageIndex===i?'step':null">{{name}}</span></div>
     <div class="dialog-coach-label"><span class="dialog-avatar" aria-hidden="true">C</span><div><strong>Dein Lerncoach</strong><small>{{run.mode==='full'?'Vollständiger Würfel':'Technikdialog'}}</small></div></div>
     <div v-if="v.lastPlan" class="dialog-last" role="status"><strong>{{v.lastPlan.applied?'Letzter Plan ausgeführt':'Letzter Plan verworfen'}}</strong><span>{{v.lastPlan.positionCorrect&&v.lastPlan.effectCorrect?'Beide Vorhersagen stimmten.':'Eine oder beide Vorhersagen waren noch nicht richtig.'}} {{v.lastPlan.reached?'Teilziel erreicht.':''}} {{!v.lastPlan.novel?'Diese Folge wurde aus dieser Stellung bereits geprüft.':''}} {{v.lastPlan.applied?v.lastPlan.evaluation.beforeCount+' → '+v.lastPlan.evaluation.afterCount+' Zielsteine.':'Würfel unverändert.'}}</span></div>
     <div v-if="v.phase==='goal'" class="dialog-question"><h2>Welches Teilziel kommt als Nächstes?</h2><p>Schau auf die Mittelfarben und die bereits fertigen Ebenen. Wähle den nächsten sinnvollen Schritt der Anfängermethode.</p><div class="dialog-choices"><button v-for="g in DIALOG_GOALS" :key="g" class="btn outline" :disabled="locked||v.goalChoices.includes(g)" @click="selectGoal(g)">{{label(g)}}</button></div></div>
     <template v-else>
      <div class="alg-goal"><strong>{{label(v.goal)}}</strong><p>{{transferGoals[v.goal].goal}}</p><progress aria-label="Zielsteine" :value="v.score.correct" :max="v.score.total||1"/><small>{{v.score.correct}} / {{v.score.total}} Zielsteine stimmen</small></div>
      <div v-if="v.phase==='piece'" class="dialog-question"><h2>Welchen Stein solltest du beachten?</h2><p>Wähle einen Stein, der sein Kriterium für dieses Teilziel noch nicht erfüllt. Es kann mehrere richtige Antworten geben.</p><div class="dialog-choices"><button v-for="p in view.pieces" :key="p.key" class="btn outline dialog-piece" :disabled="locked||v.round.pieceChoices.includes(p.key)" @click="selectPiece(p.key)"><span>{{p.label}}</span><small>{{p.position}}</small></button></div></div>
      <template v-else-if="v.phase==='plan'">
       <div class="dialog-question"><h2>Was würdest du jetzt drehen?</h2><p>Verfolge die markierte {{selectedPiece.label}} an ihrer Position {{positionLabel(selectedPiece.pos.join(','))}}. Plane eine kurze Folge, die sie oder andere Zielsteine sinnvoll bewegt.</p><p class="dialog-adaptive">{{adaptive}}</p></div>
       <div class="dialog-plan"><h3>Dein Zugplan</h3><div class="dialog-moves" aria-label="Geplante Drehungen"><span v-for="(m,i) in draft" :key="i">{{m}}</span><small v-if="!draft.length">Wähle die Drehungen am Würfel.</small></div><div class="dialog-actions"><button class="btn subtle" :disabled="locked||!draft.length" @click="remove">Letzten Zug entfernen</button><button class="btn subtle" :disabled="locked||!draft.length" @click="draft=[]">Plan leeren</button></div><button class="btn primary" :disabled="locked||!draft.length" @click="act('plan',{moves:draft})">Plan festlegen</button><small>{{draft.length}} / {{maxPlan}} Drehungen · Der Würfel bleibt bis zur Ausführung unverändert.</small></div>
       <div v-if="v.round.hints>=1" class="bp-hint"><strong>Denkhilfe</strong><p>{{transferGoals[v.goal].hint}}</p><p>Beim ausgewählten Stein: {{pendingPiece?.reason}} Zielkriterium: {{pendingPiece?.target}}.</p></div>
       <div v-if="v.round.hints===2" class="bp-hint"><strong>Geprüfter Teilplan</strong><p v-if="calculation" role="status">Berechne eine sichere Folge …</p><p v-if="routeError">{{routeError}}</p><button v-if="routeError" class="btn outline" :disabled="locked" @click="guide">Erneut berechnen</button><template v-if="suggestedPlan.length"><div class="dialog-moves"><span v-for="(m,i) in suggestedPlan" :key="i">{{m}}</span></div><p>{{colorNames[suggestedPlan[0][0]]}} · {{description(suggestedPlan[0]).direction}}. {{description(suggestedPlan[0]).detail}}</p><button class="btn primary" :disabled="locked" @click="useSuggestion">Teilplan übernehmen</button></template><small>Die Hilfe bleibt gespeichert; diese Runde zählt nicht als eigenständig.</small></div>
       <button v-if="v.round.hints<2" class="btn outline" :disabled="locked" @click="act('hint')">{{v.round.hints===0?'Erst eine Denkhilfe':'Konkreten Teilplan zeigen'}}</button>
      </template>
      <template v-else>
       <div class="dialog-plan"><small>Dein festgelegter Plan</small><div class="dialog-moves"><span v-for="(m,i) in v.round.plan" :key="i">{{m}}</span></div></div>
       <div v-if="v.phase==='position'" class="dialog-question"><h2>Wo landet dieser Stein?</h2><p>Stell dir den gesamten Zugplan vor. An welchem Platz befindet sich die {{selectedPiece.label}} danach? Auch wenn sie sich nicht bewegt, ist das eine mögliche Antwort.</p><div class="dialog-choices dialog-position-choices"><button v-for="p in view.positions" :key="p.id" class="btn outline" :disabled="locked" @click="act('position',{choice:p.id})">{{p.label}}</button></div></div>
       <div v-else-if="v.phase==='effect'" class="dialog-question"><h2>Was bewirkt dein Plan für das Teilziel?</h2><p>Aktuell stimmen {{v.score.correct}} von {{v.score.total}} Zielsteinen. Wie verändert sich diese Anzahl nach der gesamten Folge?</p><div class="dialog-choices"><button v-for="(name,id) in EFFECTS" :key="id" class="btn outline" :disabled="locked" @click="act('effect',{choice:id})">{{name}}</button></div></div>
       <template v-else-if="result">
        <h2>Vergleiche deine Idee mit der tatsächlichen Wirkung.</h2><div class="dialog-answer" :class="{right:result.positionCorrect}"><strong>{{result.positionCorrect?'Position richtig':'Position noch nicht richtig'}}</strong><span>Deine Antwort: {{positionLabel(result.positionAnswer)}}. Tatsächlich: {{positionLabel(result.evaluation.position)}}.</span><small>{{result.evaluation.after.orientation}}</small></div>
        <div class="dialog-answer" :class="{right:result.effectCorrect}"><strong>{{result.effectCorrect?'Zielwirkung richtig':'Zielwirkung noch nicht richtig'}}</strong><span>Deine Antwort: {{EFFECTS[result.effectAnswer]}}. Tatsächlich: {{result.evaluation.beforeCount}} → {{result.evaluation.afterCount}} von {{result.evaluation.total}} Zielsteinen.</span><small>{{result.evaluation.reached?'Das Teilziel ist nach diesem Plan erreicht.':'Das Teilziel ist nach diesem Plan noch offen.'}}</small></div>
        <div class="dialog-cause"><h3>Warum entsteht diese Wirkung?</h3><p v-if="explanation">{{explanation.reason.replace('Teil der berechneten Folge','Teil deiner Zugfolge')}}</p><p v-if="result.evaluation.displaced.length">Am Ende fehlen vorher erreichte Teilziele: {{labels(result.evaluation.displaced)}}. Stelle sie in den nächsten Zügen wieder her.</p><p v-if="result.evaluation.restored.length">Während der Folge kurz verschoben, am Ende wiederhergestellt: {{labels(result.evaluation.restored)}}.</p><p v-if="!result.evaluation.changed">Diese Folge führt exakt zum Ausgangszustand zurück. Überlege, ob ein anderer Plan sinnvoller ist.</p><details><summary>Steinweg Drehung für Drehung</summary><ol><li v-for="(step,i) in trace" :key="i"><strong>{{step.move}}</strong> · {{step.changed?step.from+' → '+step.to:'Der markierte Stein bleibt unverändert.'}}</li></ol></details></div>
        <div class="dialog-actions"><button class="btn primary" :disabled="locked" @click="act('apply')">Plan animiert ausführen</button><button class="btn outline" :disabled="locked" @click="act('discard')">Anderen Plan überlegen</button></div><small>Auch eine vorübergehende Verschlechterung kann sinnvoll sein. Entscheidend ist, dass das Ziel am Ende erreicht wird.</small>
       </template>
      </template>
     </template>
     <div v-if="goalFeedback" class="bp-feedback" role="status">{{goalFeedback}}</div>
     <div class="nav-live"><small>{{v.turns}} / {{DIALOG_LIMIT.turns}} ausgeführte Drehungen · {{v.rounds.length}} Dialogrunden</small><small>{{v.hints}} Hilfen</small></div>
     <button v-if="!confirmStop" class="btn subtle" :disabled="locked" @click="confirmStop=true">Dialog beenden</button><div v-else class="bp-feedback"><p>Den Versuch beenden? Der bisherige Dialog bleibt erhalten.</p><button class="btn outline" :disabled="locked" @click="act('stop')">Ja, beenden</button><button class="btn subtle" @click="confirmStop=false">Weiterdenken</button></div>
    </template>
    <div v-if="error" class="journey-error" role="alert">{{error}}</div>
   </section>
   <section class="panel transfer-arena"><div class="bp-arena-head"><div><h2>Dein Würfel</h2><small>{{account?'Fortschritt im Konto gespeichert':'Fortschritt lokal gespeichert'}}</small></div><button class="btn subtle" @click="resetView">Ansicht zurücksetzen</button></div><TurnDock v-if="active&&v.phase!=='plan'" :pad="false" note="Beantworte die Frage"/><div ref="host" class="bp-stage dock-cube" role="img" aria-label="Interaktive dreidimensionale Würfelansicht"></div><p class="bp-view-tip">{{ready?'Ziehe zur Ansicht aus anderen Richtungen. Weiß bleibt der Bezugspunkt.':'Verwende das Würfelnetz.'}}</p><div class="transfer-net"><BeginnerNet :state="picture" :marked="marked"/></div>
    <template v-if="active&&v.phase==='plan'"><h3>Drehungen für deinen Plan wählen</h3><TurnControls plan note="Drehungen planen" :can-undo="!locked&&draft.length>0" @undo="remove" :disabled="locked||draft.length>=maxPlan" :highlight="suggestedPlan[0]" @turn="append" @focus="focus"/><p class="bp-view-tip">Drehrichtung immer beim Blick direkt auf die gewählte Mitte. Diese Tasten planen nur, sie drehen noch nicht.</p></template>
    <div v-if="result" class="dialog-compare"><div><h3>Vorher</h3><BeginnerNet :state="result.evaluation.frames[0]" :marked="result.evaluation.before.indices"/></div><div><h3>Berechnetes Danach</h3><BeginnerNet :state="result.evaluation.afterState" :marked="result.evaluation.after.indices"/></div><p>Die Vorschau verändert deinen Würfel erst, wenn du den Plan ausführst.</p></div>
   </section>
  </div>
  <section class="panel transfer-profile"><h2>Dein Denk- und Lernprofil</h2><p>Der Coach berücksichtigt Fehler in Positions- und Wirkungsfragen sowie angeforderte Hilfen. Ein verworfener Plan zählt nicht als ausgeführt.</p><div v-if="view.skills.length" class="transfer-skill-grid"><article v-for="s in view.skills" :key="s.goal"><strong>{{label(s.goal)}}</strong><progress aria-label="Korrekte ausgeführte Dialogrunden" :value="s.correct" :max="s.rounds||1"/><small>{{s.correct}} / {{s.rounds}} Runden korrekt vorhergesagt und ausgeführt</small><small>{{s.goalErrors}} Zielfehler · {{s.pieceErrors}} Steinfehler · {{s.positionErrors}} Positionsfehler · {{s.effectErrors}} Wirkungsfehler · {{s.helped}} Runden mit Hilfe · {{s.discarded}} verworfen</small></article></div><p v-else>Deine ersten Antworten erscheinen hier nach dem Abschließen einer Dialogrunde.</p><p class="bp-view-tip">Der Coach arbeitet regelbasiert aus dem Würfelzustand und den letzten gespeicherten Dialogen. Er ist kein freies KI-Chatmodell und kann externe Hilfen nicht kontrollieren.</p></section>
  <section class="panel il-awards"><h2>Abzeichen</h2><div><article v-for="badge in dialogBadges" :key="badge.id" :class="{earned:badge.earned(profile)}"><span>{{badge.icon}}</span><strong>{{badge.title}}</strong><small>{{badge.earned(profile)?'Im aktuellen Verlauf bestätigt':'Noch nicht bestätigt'}}</small><p>{{badge.desc}}</p></article></div></section>
 </main>`
};
