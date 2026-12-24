import {computed,ref,watch,onMounted,onUnmounted} from 'vue';
import {createScene} from './create-scene.js';
import {BeginnerNet,TurnControls} from './beginner-path-view.js';
import {algorithmCases,algorithmCase,matchingGroups} from './algorithm-training-catalog.js';
import {algorithmTrainingView,algorithmBadges,ALGORITHM_MODES} from './algorithm-training.js';
import {description,colors,colorNames,applyMove,SOLVED} from './cube-rules.js';
import {locatePiece,positionName,traceTurn} from './intuition.js';

export const AlgorithmTrainingView={
 components:{BeginnerNet,TurnControls},
 props:{profile:Object,account:Object,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function,preferredLesson:String,now:Number},
 emits:['back','workshop','reconnect','transfer'],
 setup(props){
  const summary=computed(()=>algorithmTrainingView(props.profile,props.preferredLesson,props.now));
  const active=computed(()=>summary.value.active),replay=computed(()=>summary.value.replay),inFlight=computed(()=>!!active.value&&!replay.value?.finished);
  const caseId=ref(active.value?.caseId||summary.value.next.id),groupIndex=ref(active.value?.groupIndex??summary.value.next.nextIndex??0),training=ref(!!active.value);
  const c=computed(()=>algorithmCase(caseId.value)),group=computed(()=>c.value?.groups[groupIndex.value]||c.value.groups[0]),row=computed(()=>summary.value.rows.find(r=>r.id===caseId.value));
  const host=ref(null),display=ref(SOLVED),frame=ref(0),selectedPiece=ref(''),acting=ref(false),playing=ref(false),error=ref(''),ready=ref(false),tempo=ref('normal');
  const blocked=computed(()=>props.busy||props.offline||acting.value||playing.value);
  const running=computed(()=>training.value&&!!active.value),finished=computed(()=>running.value&&replay.value?.finished);
  const patternMatches=computed(()=>matchingGroups(c.value.id,group.value.index));
  const selected=computed(()=>group.value.pieces.find(p=>p.key===selectedPiece.value));
  const displayPiece=computed(()=>!running.value&&selected.value?locatePiece(display.value,selected.value.key):null);
  const visibleMoves=computed(()=>running.value?(active.value.mode==='guided'||active.value.hinted?replay.value.seq.moves:active.value.mode==='recall'?[replay.value.seq.moves[0]]:[]):group.value.moves);
  const arrow=computed(()=>running.value&&!finished.value&&(active.value.mode==='guided'||active.value.hinted||active.value.mode==='recall'&&!active.value.history.length)?replay.value.next:null);
  const trace=computed(()=>!running.value&&selected.value&&frame.value>0?traceTurn(group.value.states[frame.value-1],group.value.moves[frame.value-1],selected.value.key):null);
  const wrongMarks=computed(()=>replay.value?.wrong?[...replay.value.state].flatMap((x,i)=>x!==replay.value.expectedState[i]?[i]:[]):[]);
  const progressIndex=computed(()=>active.value?.history.length||0);
  const currentLessonRow=computed(()=>summary.value.rows.find(r=>r.id===active.value?.caseId));
  let scene,disposed=false,token=0;
  function show(s){display.value=s;if(!scene||disposed)return;scene.render(s);scene.setHint(arrow.value,displayPiece.value?.pos);}
  function sync(){
   token++;playing.value=false;
   if(running.value){show(replay.value?.state||SOLVED);return;}
   frame.value=0;selectedPiece.value=(group.value.gained[0]||group.value.changed[0]||group.value.temporary[0])?.key||'';show(group.value.initial);
  }
  function selectCase(id,index=0){
   if(blocked.value||inFlight.value||!algorithmCase(id))return;
   training.value=false;caseId.value=id;groupIndex.value=index;sync();
  }
  function selectGroup(i){if(blocked.value||inFlight.value||!c.value.groups[i])return;training.value=false;groupIndex.value=i;sync();}
  function selectPiece(key){selectedPiece.value=key;show(display.value);}
  function step(n){if(blocked.value||running.value)return;frame.value=Math.max(0,Math.min(group.value.moves.length,n));show(group.value.states[frame.value]);}
  async function animate(){
   if(blocked.value||running.value)return;
   const g=group.value,t=++token;playing.value=true;frame.value=0;let state=g.initial;show(state);
   try{for(const move of g.moves){if(disposed||t!==token)break;scene?.setHint(move,displayPiece.value?.pos);try{await scene?.turn(move,tempo.value==='slow'?680:360);}catch{}if(disposed||t!==token)break;state=applyMove(state,move);frame.value++;show(state);}}
   finally{if(!disposed&&t===token)playing.value=false;}
  }
  async function send(input,move=null){
   if(blocked.value)return false;acting.value=true;error.value='';
   try{
    if(!await props.action(input)){error.value='Die Aktion konnte nicht gespeichert werden. Bitte erneut versuchen.';return false;}
    if(move&&scene){scene.setHint(null);try{await scene.turn(move,tempo.value==='slow'?680:360);}catch{}}
    if(disposed)return false;
    if(input.kind==='start'){training.value=true;caseId.value=active.value.caseId;if(active.value.groupIndex!==null)groupIndex.value=active.value.groupIndex;}
    if(input.kind==='stop')training.value=false;
    return true;
   }catch{error.value='Der gespeicherte Stand konnte nicht aktualisiert werden.';return false;}
   finally{if(!disposed){acting.value=false;sync();}}
  }
  const start=(index=groupIndex.value,id=caseId.value)=>send({kind:'start',caseId:id,groupIndex:index});
  const act=(kind,data={})=>send({kind,runId:active.value.runId,...data},kind==='turn'?data.move:null);
  function next(){
   const r=currentLessonRow.value;
   if(!r)return;
   if(r.passed){const n=summary.value.next;selectCase(n.id,n.nextIndex??0);return;}
   if(active.value.groupIndex!==null&&r.item.groups[active.value.groupIndex].level<3)return start(active.value.groupIndex,active.value.caseId);
   if(r.ready)return start(null,r.id);
   return start(r.nextIndex,r.id);
  }
  function explore(){if(!inFlight.value&&!blocked.value){training.value=false;sync();}}
  function turnCaption(m){return colorNames[m[0]]+' · '+description(m).direction;}
  function changeAccount(){token++;const a=active.value;caseId.value=a?.caseId||summary.value.next.id;groupIndex.value=a?.groupIndex??summary.value.next.nextIndex??0;training.value=!!a;sync();}
  watch(()=>props.account?.email,changeAccount);
  watch([()=>active.value?.runId,()=>replay.value?.state,()=>active.value?.hinted],()=>{if(!acting.value&&!playing.value&&training.value)sync();});
  onMounted(()=>{try{scene=createScene(host.value,()=>{});ready.value=true;}catch{ready.value=false;}sync();});
  onUnmounted(()=>{disposed=true;token++;scene?.dispose();scene=null;});
  return {summary,active,replay,inFlight,caseId,groupIndex,training,c,group,row,host,display,frame,selected,acting,playing,error,ready,tempo,blocked,running,finished,patternMatches,displayPiece,trace,positionName,visibleMoves,arrow,wrongMarks,progressIndex,currentLessonRow,algorithmCases,algorithmBadges,ALGORITHM_MODES,colors,colorNames,description,selectCase,selectGroup,selectPiece,step,animate,start,act,next,explore,turnCaption,focus:f=>scene?.focus(f),resetView:()=>scene?.resetView()};
 },
 template:`<main class="bp-page alg-page">
 <header class="bp-head"><div><div class="eyebrow">INTUITIVES ALGORITHMUSTRAINING</div><h1>Bewegungen statt Buchstaben lernen.</h1><p>Entdecke, welche Steine sich durch eine Bewegungsgruppe verändern. Übe sie mit immer weniger Anleitung und verbinde sie zu einer vollständigen Folge.</p></div><div class="tech-header-actions"><button class="btn outline" :disabled="acting" @click="$emit('transfer')">Neues Startbild trainieren</button><button class="btn outline" :disabled="acting" @click="$emit('workshop')">Zur Lernwerkstatt</button><button class="btn outline" :disabled="acting" @click="$emit('back')">Zur Lernreise</button></div></header><WhyMode mode="algorithm"/>
 <div class="sp-stats panel ws-stats"><div><span class="eyebrow">GRUPPEN IM GEDÄCHTNIS</span><strong>{{summary.groups}} / {{summary.totalGroups}}</strong><small>Ohne Anleitung reproduziert</small></div><div><span class="eyebrow">GANZE FOLGEN</span><strong>{{summary.chains}} / {{summary.rows.length}}</strong><small>Ohne Hinweise bestätigt</small></div><div><span class="eyebrow">NÄCHSTE EMPFEHLUNG</span><strong class="alg-recommend-title">{{summary.next.title}}</strong><small>{{summary.next.family}} · passend zu deinem Lernstand</small></div></div>
 <div v-if="offline||storageError" class="journey-error" role="alert">{{offline?'Online-Verbindung unterbrochen. Dein bestätigter Stand bleibt gespeichert.':'Lokaler Speicher ist nicht verfügbar.'}} <button v-if="offline" class="btn outline" @click="$emit('reconnect')">Erneut verbinden</button></div>
 <section class="panel alg-select"><label for="alg-case">Algorithmus auswählen</label><select id="alg-case" :value="caseId" :disabled="blocked||inFlight" @change="selectCase($event.target.value)"><option v-for="r in summary.rows" :key="r.id" :value="r.id">{{r.family}} · {{r.title}} ({{r.mastered}}/{{r.total}})</option></select><button class="btn outline" :disabled="blocked||inFlight" @click="selectCase(summary.next.id,summary.next.nextIndex??0)">Empfehlung ansehen</button></section>
 <div class="alg-layout">
  <section class="panel alg-coach">
   <template v-if="!running">
    <span class="eyebrow">{{c.family}} · {{c.title}}</span><h2>{{group.title}}</h2><p>{{group.why}}</p><div class="alg-goal"><strong>Ziel der gesamten Folge</strong><p>{{c.goal}}</p><p>{{c.why}}</p></div>
    <div class="alg-group-list" aria-label="Bewegungsgruppen"><button v-for="(g,i) in c.groups" :key="i" :class="{selected:i===group.index,mastered:row.item.groups[i].level===3}" :disabled="blocked" @click="selectGroup(i)"><strong>{{i+1}} · {{g.moves.join(' ')}}</strong><small>{{['Entdecken','Erinnern','Ohne Anleitung','Gefestigt'][row.item.groups[i].level]}}</small></button></div>
    <div class="alg-moves"><span v-for="(m,i) in group.moves" :key="i" :class="{complete:i<frame,current:i===frame}"><i :style="{background:colors[m[0]]}"></i>{{m}}<small>{{colorNames[m[0]]}}<br/>{{description(m).direction}}</small></span></div>
    <div class="alg-play"><button class="btn outline" :disabled="blocked||frame===0" @click="step(frame-1)">Vorheriger Zug</button><button class="btn primary" :disabled="blocked" @click="animate">Gruppe animieren</button><button class="btn outline" :disabled="blocked||frame===group.moves.length" @click="step(frame+1)">Nächster Zug</button></div>
    <div class="bp-hint"><strong>Was diese Gruppe bewirkt</strong><p>{{group.changed.length}} Steine sind am Ende verändert (Position oder Ausrichtung). {{group.temporary.length}} bewegte Steine kehren während dieser Gruppe in ihre ursprüngliche Konfiguration zurück.</p><p>{{group.gained.length}} Steine erreichen ihre vollständige gelöste Position; {{group.lost.length}} zuvor vollständig gelöste Steine sind am Gruppenende noch verändert. Erst die gesamte Folge muss das Lernziel erfüllen.</p></div>
    <button class="btn primary" :disabled="blocked" @click="start(group.index)">{{['Mit voller Anleitung üben','Gruppe aus dem Gedächtnis ergänzen','Gruppe ohne Anleitung üben','Gruppe wiederholen'][row.item.groups[group.index].level]}}</button>
    <button class="btn outline" :disabled="blocked||!row.ready" @click="start(null)">Ganze Folge ohne Anleitung</button>
    <small v-if="!row.ready">Freigabe, sobald alle Bewegungsgruppen ohne Anleitung bestätigt sind.</small>
   </template>
   <template v-else>
    <span class="eyebrow">{{c.title}} · {{ALGORITHM_MODES[active.mode]}}</span><h2>{{active.groupIndex===null?'Reproduziere die vollständige Folge.':'Bewegungsgruppe '+(active.groupIndex+1)+' trainieren'}}</h2>
    <p v-if="!finished">{{active.mode==='guided'?'Führe die angezeigten Drehungen in der richtigen Reihenfolge aus.':active.hinted?'Hinweis aktiviert. Dieser Versuch zählt als unterstützt.':active.mode==='recall'?'Nur der erste Zug ist sichtbar. Erinnere dich an die restliche Folge.':'Die Anweisungen sind ausgeblendet. Erinnere dich an das Bewegungsmuster.'}}</p>
    <div class="alg-memory-progress"><span v-for="n in replay.seq.moves.length" :key="n" :class="{done:n<=progressIndex&&!(replay.wrong&&n===progressIndex),wrong:replay.wrong&&n===progressIndex,current:!finished&&n===progressIndex+1}">{{replay.wrong&&n===progressIndex?'×':n<=progressIndex?'✓':visibleMoves[n-1]||'·'}}</span></div><small>{{progressIndex}} / {{replay.seq.moves.length}} Drehungen</small>
    <template v-if="!finished">
     <div v-if="arrow" class="bp-next-turn"><span class="eyebrow">NÄCHSTE DREHUNG</span><strong>{{turnCaption(arrow)}}</strong><p>{{description(arrow).detail}}</p><button class="btn primary" :disabled="blocked" @click="act('turn',{move:arrow})">Diese Drehung ausführen</button></div>
     <button v-if="['recall','memory'].includes(active.mode)&&!active.hinted" class="btn outline" :disabled="blocked" @click="act('hint')">Ich brauche eine Erinnerung</button>
     <p class="bp-view-tip">Hier trainierst du die gewählte Zugfolge exakt. Andere legale Lösungswege sind im freien Spiel erlaubt.</p><button class="btn subtle" :disabled="blocked" @click="act('stop')">Übung verlassen</button>
    </template>
    <template v-else>
     <div class="bp-feedback" :class="{good:replay.done}" role="status"><strong>{{replay.done?(active.mode==='chain'?'Ganze Folge geschafft!':active.hinted?'Richtig – mit Unterstützung!':'Gruppe richtig ausgeführt!'):'Andere Drehung als in der Lernfolge'}}</strong><p v-if="replay.wrong">Du hast {{turnCaption(replay.actual)}} ausgeführt. In dieser Folge war {{turnCaption(replay.expected)}} vorgesehen. Der Würfel zeigt die echte Wirkung deiner Drehung. Die nächste Übung bietet mehr Anleitung.</p><p v-else>{{active.mode==='chain'?'Der tatsächliche Endzustand stimmt und alle Drehungen wurden ohne Hilfe reproduziert.':active.hinted?'Du hast das Ziel erreicht. Wiederhole die Gruppe mit mehr Anleitung.':active.mode==='guided'?'Beim nächsten Mal bleibt nur der erste Zug sichtbar.':active.mode==='recall'?'Jetzt kannst du die Gruppe ohne Anleitung versuchen.':'Diese Gruppe ist im Gedächtnis bestätigt.'}}</p></div>
     <button class="btn primary" :disabled="blocked" @click="next">{{currentLessonRow.passed?'Nächsten Algorithmus ansehen':currentLessonRow.ready?'Ganze Folge trainieren':'Nächsten Lernschritt üben'}}</button><button class="btn outline" :disabled="blocked" @click="explore">Wirkung erneut ansehen</button>
    </template>
   </template>
   <p v-if="error" class="journey-error" role="alert">{{error}}</p>
  </section>
  <section class="panel alg-arena">
   <div class="bp-arena-head"><div><h2>{{running?'Dein Übungswürfel':'Wirkung am Würfel'}}</h2><small>{{account?'Fortschritt im Konto gespeichert':'Fortschritt lokal gespeichert'}}</small></div><button class="btn subtle" :disabled="blocked" @click="resetView">Ansicht zurücksetzen</button></div>
   <div ref="host" class="bp-stage dock-cube" role="img" aria-label="Interaktive dreidimensionale Würfelansicht"></div><p class="bp-view-tip">{{ready?'Ziehe zur Ansicht aus anderen Richtungen.':'Verwende das Würfelnetz.'}}</p>
   <div v-if="!running" class="alg-nets"><div><strong>Vor der Gruppe</strong><BeginnerNet :state="group.initial" :marked="selected?.before.indices||[]" /></div><div><strong>Nach der Gruppe</strong><BeginnerNet :state="group.end" :marked="selected?.after.indices||[]" /></div></div>
   <div v-else class="alg-nets"><div><strong>{{replay.wrong?'Deine Drehung':'Aktueller Würfel'}}</strong><BeginnerNet :state="display" :marked="replay.wrong?wrongMarks:[]" /></div><div v-if="replay.wrong"><strong>Vorgesehene Drehung</strong><BeginnerNet :state="replay.expectedState" :marked="wrongMarks"/></div></div>
   <template v-if="!running"><div v-if="selected" class="alg-piece"><strong>{{selected.label}}</strong><p>{{selected.from}} → {{selected.to}}</p><p>Vorher: {{selected.before.orientation}}</p><p>Nachher: {{selected.after.orientation}}</p><p v-if="displayPiece"><strong>Aktuell ({{frame}}/{{group.moves.length}}):</strong> {{positionName(displayPiece.pos)}} · {{displayPiece.orientation}}</p><p v-if="trace">{{trace.reason}}</p></div><div class="alg-piece-list"><button v-for="p in [...group.changed,...group.temporary]" :key="p.key" :class="['btn','outline',{selected:selected?.key===p.key}]" :disabled="blocked" @click="selectPiece(p.key)">{{p.label}}{{p.temporary?' (zurück)':''}}</button></div></template>
   <template v-if="running&&!finished"><div class="bp-controls-head"><h3>Ebenen drehen</h3></div><TurnControls :disabled="blocked" :highlight="arrow" @turn="m=>act('turn',{move:m})" @focus="focus"/><p class="bp-view-tip">Drehrichtung immer beim Blick direkt auf die gewählte Mitte.</p></template>
   <label class="alg-tempo">Drehtempo <select v-model="tempo" :disabled="blocked"><option value="normal">Normal</option><option value="slow">Langsam</option></select></label>
  </section>
 </div>
 <section v-if="!running" class="panel alg-patterns"><h2>Wiederkehrende Bewegungsmuster</h2><p>Gleiche Zugreihenfolge und Drehrichtung, gegebenenfalls seitlich um den Würfel gedreht. Weiß und Gelb bleiben oben bzw. unten.</p><div v-if="!patternMatches.length" class="muted">Diese Gruppe hat im ausgewählten Katalog keine übereinstimmende Gruppe.</div><div v-else class="alg-pattern-list"><button v-for="m in patternMatches" :key="m.caseId+':'+m.index" class="btn outline" :disabled="blocked" @click="selectCase(m.caseId,m.index)"><strong>{{m.family}} · {{m.title}} · Gruppe {{m.index+1}}</strong><span>{{m.moves.join(' ')}} · {{m.exact?'Gleiche Zugfolge':'Seitlich gedreht'}}</span></button></div></section>
 <section class="panel il-awards"><h2>Abzeichen</h2><div><article v-for="b in algorithmBadges" :key="b.id" :class="{earned:b.earned(profile)}"><span>{{b.icon}}</span><strong>{{b.title}}</strong><small>{{b.earned(profile)?'Verdient':'Noch nicht verdient'}}</small><p>{{b.desc}}</p></article></div></section>
 </main>`
};
