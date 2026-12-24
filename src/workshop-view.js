import {computed,ref,watch,onMounted,onUnmounted} from 'vue';
import {createScene} from './create-scene.js';
import {BeginnerNet,TurnControls} from './beginner-path-view.js';
import {workshopView,workshopBadges,WORKSHOP_LIMIT} from './workshop.js';
import {WORKSHOP_PHASES,workshopRoute,workshopGoalScore} from './workshop-catalog.js';
import {applyMove,SOLVED,colors,colorNames,description} from './cube-rules.js';
import {locatePiece} from './intuition.js';
import {pieceName} from './technique.js';

export const WorkshopView={
 components:{BeginnerNet,TurnControls},
 props:{profile:Object,account:Object,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function,now:Number},
 emits:['back','beginner','reconnect','algorithm','transfer'],
 setup(props){
  const host=ref(null),acting=ref(false),playing=ref(false),feedback=ref(''),display=ref(SOLVED),ready=ref(false),motion=ref('normal');
  const view=computed(()=>workshopView(props.profile,props.now||Date.now()));
  const active=computed(()=>view.value.active),replay=computed(()=>view.value.replay),task=computed(()=>replay.value?.task),finished=computed(()=>replay.value?.finished||false),row=computed(()=>view.value.rows.find(r=>r.id===active.value?.lesson));
  const blocked=computed(()=>props.busy||props.offline||acting.value||playing.value);
  const piece=computed(()=>task.value?.key?locatePiece(display.value,task.value.key):null);
  const route=computed(()=>active.value?.hint===2&&!finished.value&&task.value?.phase!=='check'?workshopRoute(task.value,active.value.moves,replay.value.state):null);
  const arrow=computed(()=>route.value?.moves[0]||null);
  const goalScore=computed(()=>workshopGoalScore(task.value,replay.value?.state));
  let scene,disposed=false,token=0;
  function show(state){display.value=state;if(!scene||disposed)return;scene.render(state);scene.setHint(arrow.value,piece.value?.pos);}
  function sync(){token++;playing.value=false;show(replay.value?.state||SOLVED);}
  function label(choice){return task.value?.options?.find(o=>o.id===choice)?.label||'';}
  async function send(input,move=null){
   if(blocked.value)return false;
   acting.value=true;feedback.value='';
   try{
    if(!await props.action(input)){feedback.value='Die Aktion konnte nicht gespeichert werden. Bitte versuche es erneut.';return false;}
    if(move&&scene){scene.setHint(null);try{await scene.turn(move,motion.value==='slow'?680:360);}catch{/* confirmed state is rendered in finally */}}
    return true;
   }catch{feedback.value='Die Aktion konnte nicht gespeichert werden.';return false;}
   finally{if(!disposed){acting.value=false;sync();}}
  }
  const action=(kind,data={})=>send({kind,runId:active.value.runId,...data},kind==='turn'?data.move:null);
  const start=lesson=>send({kind:'start',...(lesson?{lesson}:{})});
  async function simulate(){
   if(!finished.value||task.value?.phase!=='check'||!task.value.reference.length||blocked.value)return;
   const seq=task.value.reference,run=++token;playing.value=true;let s=task.value.initial;show(s);
   try{for(const m of seq){if(disposed||run!==token)break;scene?.setHint(m,piece.value?.pos);await scene?.turn(m,motion.value==='slow'?680:360);if(disposed||run!==token)break;s=applyMove(s,m);show(s);}}
   finally{if(!disposed&&run===token)playing.value=false;}
  }
  watch([()=>active.value?.runId,()=>replay.value?.state,()=>active.value?.hint,()=>props.account?.email],()=>{if(!acting.value&&!playing.value)sync();});
  onMounted(()=>{try{scene=createScene(host.value,()=>{});ready.value=true;}catch{ready.value=false;}sync();});
  onUnmounted(()=>{disposed=true;token++;scene?.dispose();scene=null;});
  return {host,acting,playing,feedback,display,ready,motion,view,active,replay,task,finished,row,blocked,piece,route,arrow,goalScore,WORKSHOP_PHASES,WORKSHOP_LIMIT,workshopBadges,colors,colorNames,description,pieceName,label,start,action,simulate,sync,resetView:()=>scene?.resetView(),focus:f=>scene?.focus(f)};
 },
 template:`<main class="bp-page workshop-page">
  <header class="bp-head"><div><div class="eyebrow">ADAPTIVE LERNWERKSTATT</div><h1>Verstehen. Üben. Selbst lösen.</h1><p>Trainiere eine Technik in kleinen Schritten. Dein nächster Schritt richtet sich nach deinen Antworten und echten Drehungen.</p></div><button class="btn outline" :disabled="acting" @click="$emit('back')">Zur Lernreise</button></header><WhyMode mode="workshop"/>
  <div class="sp-stats panel ws-stats"><div><span class="eyebrow">TECHNIKEN GEFESTIGT</span><strong>{{view.confirmed}} / 8</strong><small>Je zwei verschiedene Aufgaben ohne Hilfe</small></div><div><span class="eyebrow">WIEDERHOLUNGEN FÄLLIG</span><strong>{{view.due}}</strong><small>Dein Können langfristig erhalten</small></div><div><span class="eyebrow">MIT HILFE GELÖST</span><strong>{{view.helped}}</strong><small>Übungserfolge, kein Kompetenznachweis</small></div></div>
  <div v-if="offline||storageError" class="journey-error" role="alert">{{offline?'Online-Verbindung unterbrochen. Dein bestätigter Stand bleibt gespeichert.':'Lokaler Speicher ist nicht verfügbar.'}} <button v-if="offline" class="btn outline" @click="$emit('reconnect')">Erneut verbinden</button></div>
  <section class="panel ws-entry alg-workshop-entry"><div><h2>Passende Bewegungsgruppen üben</h2><p>Zum aktuellen Lernziel: Wirkung ansehen, einzelne Bewegungen verstehen und ohne Anleitung reproduzieren.</p></div><button class="btn outline" :disabled="blocked" @click="$emit('algorithm',row?.id||view.next.id)">Algorithmustraining</button><button class="btn outline" :disabled="blocked" @click="$emit('transfer')">Transfertraining</button></section>
  <div class="ws-layout">
   <section class="panel ws-work">
    <template v-if="!active">
     <span class="eyebrow">DEINE EMPFEHLUNG</span><h2>{{view.next.title}}</h2><p>{{view.next.reason}}</p><div class="ws-tag">{{WORKSHOP_PHASES[view.next.phase]}}</div><button class="btn primary" :disabled="blocked" @click="start()">Empfohlene Übung starten</button><button class="btn outline" @click="$emit('beginner')">Noch nie einen Würfel gelöst?</button>
     <div class="ws-info"><strong>So lernst du</strong><p>Beantworte zuerst eine Verständnisfrage. Erzeuge danach ein kleines Zielbild. Zuletzt löse zwei unterschiedliche Teilzielaufgaben ohne Hilfe. Wiederholungen festigen dein Können.</p></div>
    </template>
    <template v-else>
     <span class="eyebrow">{{row.title}} · {{WORKSHOP_PHASES[active.phase]}}</span><h2>{{task.prompt}}</h2>
     <div class="ws-stage-progress" aria-label="Lernfortschritt"><span :class="{done:row.item.checked,current:active.phase==='check'}">Verstehen</span><span :class="{done:row.item.mini,current:active.phase==='mini'}">Anwenden</span><span :class="{done:row.confirmed,current:active.phase==='transfer'||active.phase==='review'}">Selbst lösen · {{row.item.proofs.length}}/2</span></div>
     <p v-if="task.instruction" class="ws-instruction">{{task.instruction}}</p>
     <p v-if="piece"><strong>Beobachte: {{pieceName(task.key)}}</strong></p>
     <template v-if="!finished">
      <div v-if="active.hint" class="bp-hint"><strong>{{active.hint===1?'Denkhilfe':'Genaue Hilfestellung'}}</strong><p>{{task.hint}}</p><p v-if="active.hint===2&&active.phase==='check'">{{task.explanation}} Richtige Antwort: {{label(task.answer)}}.</p>
       <template v-if="route?.moves.length"><p><strong>{{colorNames[arrow[0]]}} · {{route.d.direction}}</strong></p><p>{{route.d.detail}}</p><p v-if="route.returning">Wir kehren auf einem sicheren Weg zum Ausgangspunkt zurück, nicht weil dein Zug automatisch falsch war.</p><p v-else-if="route.explanation&&active.phase!=='mini'">{{route.explanation.reason}}</p><button class="btn primary" :disabled="blocked" @click="action('turn',{move:arrow})">Diese Drehung ausführen</button></template>
       <small>Diese Aufgabe zählt als Übung mit Hilfe. Danach passt sich die Unterstützung an.</small>
      </div>
      <div v-if="active.phase==='check'" class="journey-choices"><button v-for="o in task.options" :key="o.id" class="btn outline" :disabled="blocked" @click="action('answer',{choice:o.id})">{{o.label}}</button></div>
      <template v-else><p>{{active.moves.length}} / {{WORKSHOP_LIMIT}} Drehungen · Jede gültige Lösung ist erlaubt.</p><div v-if="goalScore" class="bp-basics-count"><span>{{goalScore.correct}} / {{goalScore.total}} passende Zielsteine</span><div class="journey-meter"><i :style="{width:goalScore.correct/Math.max(1,goalScore.total)*100+'%'}"></i></div></div></template>
      <button v-if="active.hint<2" class="btn outline" :disabled="blocked" @click="action('hint')">{{active.hint?'Genaue Hilfe anzeigen':'Ich brauche eine Denkhilfe'}}</button>
      <button class="btn subtle" :disabled="blocked" @click="action('stop')">Aufgabe verlassen</button>
     </template>
     <template v-else><div class="bp-feedback" :class="{good:replay.success}" role="status"><strong>{{replay.success?(active.hint?'Richtig – mit Unterstützung!':'Sehr gut – ohne Hilfe!'):replay.limited?'Das Zuglimit ist erreicht.':'Noch nicht richtig.'}}</strong>
       <template v-if="active.phase==='check'"><p>Deine Antwort: {{label(active.choice)}}</p><p v-if="!replay.success">Richtig: {{label(task.answer)}}</p><p>{{task.explanation}}</p></template>
       <p v-else>{{replay.success?'Der tatsächliche Würfelzustand erfüllt das Ziel.':'Eine neue kurze Übung hilft dir, dich neu zu orientieren.'}}</p>
       <p>{{replay.success&&!active.hint?row.confirmed?'Die Technik ist durch verschiedene Zustände bestätigt.':'Dein nächster Schritt: '+WORKSHOP_PHASES[row.phase]+'.':active.hint&&replay.success?'Die nächste Aufgabe bietet weniger Unterstützung.':'Die nächste Aufgabe bietet gezieltere Hilfe.'}}</p>
      </div>
      <button v-if="active.phase==='check'&&task.reference.length" class="btn outline" :disabled="blocked" @click="simulate">Wirkung animieren</button>
      <button v-if="!row.confirmed||row.due" class="btn primary" :disabled="blocked" @click="start(row.id)">Nächsten Lernschritt üben</button><button :class="['btn',row.confirmed&&!row.due?'primary':'outline']" :disabled="blocked" @click="start()">Nächste Empfehlung</button>
     </template>
    </template>
    <p v-if="feedback" class="journey-error" role="alert">{{feedback}}</p>
   </section>
   <section class="panel ws-cube">
    <div class="bp-arena-head"><div><h2>Übungswürfel</h2><small>{{account?'Fortschritt im Konto gespeichert':'Fortschritt lokal gespeichert'}}</small></div><button class="btn subtle" :disabled="blocked" @click="resetView">Ansicht zurücksetzen</button></div>
    <TurnDock v-if="active&&active.phase==='check'&&!finished" :pad="false" note="Beantworte die Frage"/><div ref="host" class="bp-stage dock-cube" role="img" aria-label="Dreidimensionale Würfelansicht"></div><p class="bp-view-tip">{{ready?'Ziehe zur Ansicht aus anderen Richtungen.':'Nutze das Würfelnetz und die Drehtasten.'}}</p>
    <div class="ws-nets"><div><strong>{{playing?'Animation':'Aktueller Würfel'}}</strong><BeginnerNet :state="display" :marked="piece?.indices||[]" /></div><div v-if="task?.target&&(active.phase==='mini'||active.phase==='check')"><strong>Zielbild</strong><BeginnerNet :state="task.target" /></div></div>
    <template v-if="task&&active.phase!=='check'&&!finished"><div class="bp-controls-head"><h3>Ebenen drehen</h3><label>Drehtempo <select v-model="motion" :disabled="blocked"><option value="normal">Normal</option><option value="slow">Langsam</option></select></label></div><TurnControls :disabled="blocked" :highlight="arrow" @turn="m=>action('turn',{move:m})" @focus="focus"/><p class="bp-view-tip">Die Drehrichtung gilt beim direkten Blick auf die gewählte Mittelfarbe.</p></template>
   </section>
  </div>
  <section class="panel ws-map"><div class="journey-section-title"><div><h2>Deine Techniken</h2><p>Offene Lücken und fällige Wiederholungen bestimmen die Empfehlung.</p></div></div><div class="ws-tech-list"><article v-for="r in view.rows" :key="r.id" :class="{confirmed:r.confirmed}"><div><strong>{{r.title}}</strong><small>{{!r.available?'Nach vorherigen Übungen verfügbar':r.fresh?'Neuer Übungsbedarf':r.due?'Wiederholung fällig':r.confirmed?'Gefestigt':WORKSHOP_PHASES[r.phase]}}</small><div class="ws-tech-meter"><i :class="{done:r.item.checked&&!r.fresh}"></i><i :class="{done:r.item.mini&&!r.fresh}"></i><i :class="{done:r.item.proofs.length>0&&!r.fresh}"></i><i :class="{done:r.confirmed}"></i></div></div><button class="btn outline" :disabled="blocked||!r.available||!!active&&!finished" @click="start(r.id)">{{r.confirmed?'Wiederholen':'Üben'}}</button><small v-if="r.confirmed&&r.item.dueAt&&!r.due">Nächste Wiederholung: {{new Date(r.item.dueAt).toLocaleDateString('de-DE')}}</small></article></div></section>
  <section class="panel il-awards"><h2>Abzeichen</h2><div><article v-for="b in workshopBadges" :key="b.id" :class="{earned:b.earned(profile)}"><span>{{b.icon}}</span><strong>{{b.title}}</strong><small>{{b.earned(profile)?'Verdient':'Noch nicht verdient'}}</small><p>{{b.desc}}</p></article></div></section>
 </main>`
};
