import {computed,ref,watch,onMounted,onUnmounted} from 'vue';
import {createScene} from './create-scene.js';
import {errorGroup,drillFor} from './error-catalog.js';
import {errorRows,errorTrainerStats,recommendError,errorTrainerBadges} from './error-trainer.js';
import {applyMove,colors,colorNames,names,SOLVED,validMove} from './cube-rules.js';
import {locatePiece} from './intuition.js';
import {pieceName} from './technique.js';
import {netFaces} from './course.js';

const DrillNet={
 props:{state:String,marked:{type:Array,default:()=>[]}},
 setup:()=>({netFaces,colors,colorNames,names}),
 template:`<div class="cube-net error-net" aria-label="Würfelnetz"><div v-for="nf in netFaces" :key="nf.f" class="net-face" :style="{gridColumn:(nf.slot%4)+1,gridRow:Math.floor(nf.slot/4)+1}"><i v-for="n in 9" :key="n" :class="{marked:marked.includes(nf.index*9+n-1)}" :title="names[nf.f]+' · '+colorNames[state[nf.index*9+n-1]]" :style="{background:colors[state[nf.index*9+n-1]]}"></i></div></div>`
};
export const ErrorTrainerView={
 components:{DrillNet},props:{profile:Object,account:Object,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function},emits:['back','technique'],
 setup(props){
  const host=ref(null),choice=ref(''),selected=ref(''),error=ref(''),animated=ref(false),playing=ref(''),frame=ref(0),display=ref(SOLVED),filter=ref('open');
  const rows=computed(()=>errorRows(props.profile)),stats=computed(()=>errorTrainerStats(props.profile)),recommend=computed(()=>recommendError(props.profile));
  const active=computed(()=>props.profile.errorTrainer.active),task=computed(()=>active.value&&drillFor(active.value.group,active.value.variant)),group=computed(()=>task.value&&errorGroup(task.value.group));
  const answered=computed(()=>typeof active.value?.choice==='string'),correct=computed(()=>answered.value&&active.value.choice===task.value?.answer);
  const locked=computed(()=>props.busy||animated.value||props.offline),canStart=computed(()=>!active.value||answered.value);
  const currentRow=computed(()=>rows.value.find(r=>r.id===active.value?.group)),shownRows=computed(()=>rows.value.filter(r=>filter.value==='all'||filter.value==='open'&&r.open||filter.value==='confirmed'&&r.confirmed));
  const piece=computed(()=>task.value?.key?locatePiece(display.value,task.value.key):null);
  const label=id=>task.value?.options.find(o=>o.id===id)?.label||'';
  let scene=null,token=0,disposed=false;
  function show(state){display.value=state;if(!scene||disposed)return;scene.render(state);scene.setHint(null,piece.value?.pos);}
  function reset(){token++;animated.value=false;playing.value='';frame.value=0;choice.value='';show(task.value?.initial||SOLVED);}
  async function send(input){
   if(locked.value)return false;error.value='';
   if(!await props.action(input)){error.value='Die Aktion konnte nicht gespeichert werden. Bitte prüfe die Verbindung und versuche es erneut.';return false;}
   return true;
  }
  async function start(id){
   if(!canStart.value)return;
   if(await send({kind:'start',...(id?{group:id}:{})})){reset();}
  }
  async function hint(){if(active.value&&!active.value.hinted&&!answered.value)await send({kind:'hint',runId:active.value.runId});}
  async function answer(){if(!choice.value||answered.value||!task.value)return;await send({kind:'answer',runId:active.value.runId,choice:choice.value});}
  async function abandon(){if(active.value&&!answered.value&&await send({kind:'abandon',runId:active.value.runId}))reset();}
  async function animate(kind){
   const q=task.value;if(!answered.value||animated.value||!q)return;
   const seq=kind==='wrong'&&group.value.category==='direction'&&validMove(active.value.choice)?[active.value.choice]:q.moves;
   if(!seq.length)return;
   const run=++token;playing.value=kind;animated.value=true;frame.value=0;let state=q.initial;show(state);
   try{
    for(const move of seq){
     if(disposed||run!==token)break;scene?.setHint(move,piece.value?.pos);await scene?.turn(move,430);
     if(disposed||run!==token)break;state=applyMove(state,move);frame.value++;show(state);
    }
   }finally{if(!disposed&&run===token)animated.value=false;}
  }
  watch(()=>active.value?.runId,reset);watch(()=>props.account?.email,reset);
  onMounted(()=>{scene=createScene(host.value,()=>{});reset();});
  onUnmounted(()=>{disposed=true;token++;scene?.dispose();scene=null;});
  return {host,choice,selected,error,animated,playing,frame,display,filter,rows,stats,recommend,active,task,group,answered,correct,locked,canStart,currentRow,shownRows,piece,label,start,hint,answer,abandon,animate,reset,pieceName,errorTrainerBadges,resetView:()=>scene?.resetView()};
 },
 template:`<main class="speed-page error-page">
 <div class="intro"><div><div class="kicker">PERSÖNLICHER FEHLERTRAINER</div><h1>Aus Fehlern wird Verständnis.</h1><p>Trainiere genau die Stellen, an denen du dich beim Würfel noch unsicher fühlst.</p></div><div class="tech-header-actions"><button class="btn outline" @click="$emit('back')">Zur Lernreise</button><button class="btn outline" @click="$emit('technique',group?.lesson||'basics')">Techniklabor</button></div></div><WhyMode mode="error"/>
 <div class="sp-stats panel"><div><span class="eyebrow">ÜBUNGSBEDARF</span><strong>{{stats.open}}</strong><small>Bereiche mit beobachteten Fehlern</small></div><div><span class="eyebrow">KORRIGIERT</span><strong>{{stats.recovered}}</strong><small>Durch zwei verschiedene Aufgaben</small></div><div><span class="eyebrow">GEFESTIGT</span><strong>{{stats.confirmed}} / {{stats.total}}</strong><small>Ohne Hinweise bestätigt</small></div><div><span class="eyebrow">TRAININGS-XP</span><strong>{{stats.xp}}</strong><small>{{account?'Im Konto gespeichert':'Lokal gespeichert'}}</small></div></div>
 <div v-if="offline||storageError" class="journey-error" role="alert">{{offline?'Online-Verbindung unterbrochen. Antworten werden erst wieder nach Verbindung gespeichert.':'Lokaler Speicher ist nicht verfügbar; dein Lernstand kann verloren gehen.'}}</div>
 <div class="error-grid">
  <aside class="panel error-plan">
   <h2>Dein nächster Schritt</h2><section class="error-recommend"><span class="eyebrow">{{recommend.open?'GEZIELTE WIEDERHOLUNG':'VERSTÄNDNIS FESTIGEN'}}</span><h3>{{recommend.lessonTitle}}</h3><strong>{{recommend.title}}</strong><p v-if="recommend.open">Beobachtete Fehler aus anderen Modi: {{recommend.source.total}} · Fehler im Trainer: {{recommend.item.wrong}}.</p><p v-else>Kein offener Fehler in diesem Bereich. Teste dein Wissen an einer neuen Variante.</p><button class="btn primary full" :disabled="locked||!canStart" @click="start()">Empfohlene Aufgabe starten</button></section>
   <h3>Eigene Auswahl</h3><label for="error-area">Lerntechnik und Fehlertyp</label><select id="error-area" v-model="selected" :disabled="locked||!canStart"><option value="">Bitte auswählen</option><option v-for="r in rows" :key="r.id" :value="r.id">{{r.lessonTitle}} · {{r.title}}{{r.open?' · Übungsbedarf':''}}</option></select><button class="btn outline full" :disabled="locked||!canStart||!selected" @click="start(selected)">Ausgewählte Aufgabe starten</button>
   <div class="error-rule"><strong>So wird ein Fehler gefestigt korrigiert</strong><p>Zwei verschiedene Varianten hintereinander richtig lösen, ohne Hinweise. Eine weitere Fehlantwort, eine Antwort mit Hinweis oder ein neuer beobachteter Fehler setzt den Nachweis zurück. XP werden je Bereich einmalig vergeben.</p></div>
  </aside>
  <section class="panel error-arena">
   <div class="tech-arena-head"><div><h2>{{task?group.lessonTitle+' · '+group.title:'Deine Übung'}}</h2><p>{{task?group.category==='direction'?'Vergleiche Ausgangs- und Zielzustand.':'Beobachte den markierten Stein.':'Starte links eine empfohlene Aufgabe.'}}</p></div><button class="btn subtle" @click="resetView">Ansicht zurücksetzen</button></div>
   <div ref="host" class="sp-stage error-stage" aria-label="Interaktiver 3D-Übungswürfel"></div>
   <div class="error-visuals" v-if="task"><div><strong>{{playing==='wrong'?'Deine Drehung':playing==='correct'?'Richtige Folge':'Ausgangszustand'}}</strong><DrillNet :state="display" :marked="piece?.indices||[]"/><small v-if="piece">{{pieceName(task.key)}}</small></div><div v-if="task.target"><strong>Zielbild</strong><DrillNet :state="task.target"/></div></div>
   <div v-if="task&&answered&&task.moves.length" class="error-controls"><button class="btn primary" :disabled="animated" @click="animate('correct')">Richtige Folge animieren</button><button v-if="!correct&&group.category==='direction'" class="btn outline" :disabled="animated" @click="animate('wrong')">Meine Drehung ansehen</button><button class="btn outline" :disabled="animated" @click="reset">Zurück zum Startbild</button><span v-if="playing">{{frame}} ausgeführte Züge</span></div>
   <p class="muted">Ziehe den Würfel, um ihn von allen Seiten anzusehen. Die Aufgabe bleibt dabei unverändert.</p>
  </section>
  <section class="panel error-task">
   <template v-if="task"><div class="error-evidence"><span>Variante {{task.variant+1}}</span><strong>{{currentRow?.variants.length||0}} / 2 bestätigt</strong></div><div class="journey-meter"><i :style="{width:(currentRow?.variants.length||0)*50+'%'}"></i></div><h2>{{task.prompt}}</h2><p v-if="task.instruction" class="error-instruction">{{task.instruction}}</p>
   <template v-if="!answered"><div class="journey-choices"><button v-for="o in task.options" :key="o.id" class="btn outline" :class="{picked:choice===o.id}" :disabled="locked" @click="choice=o.id">{{o.label}}</button></div><button class="btn primary full" :disabled="locked||!choice" @click="answer">Antwort prüfen</button><button v-if="!active.hinted" class="btn subtle full" :disabled="locked" @click="hint">Ich brauche einen Hinweis</button><p v-else class="error-hint">{{group.hint}} <small>Diese Aufgabe zählt nicht für den Nachweis ohne Hilfe.</small></p><button class="btn outline full" :disabled="locked" @click="abandon">Aufgabe verlassen</button></template>
   <template v-else><div class="journey-feedback" :class="{right:correct}" role="status"><strong>{{correct?'Richtig!':'Noch nicht richtig – schau dir an, warum.'}}</strong><p>Deine Antwort: {{label(active.choice)}}</p><p v-if="!correct">Richtig: {{label(task.answer)}}</p><p>{{task.explanation}}</p><p>{{correct?(active.hinted?'Richtig mit Hinweis. Versuche die nächste Variante ohne Hilfe.':currentRow?.confirmed?'Dieser Bereich ist durch zwei unterschiedliche Varianten bestätigt.':'Eine neue Variante bringt dich weiter.'):'Die Nachweiskette beginnt erneut. Probiere eine andere Variante.'}}</p></div><button class="btn primary full" :disabled="locked" @click="start(currentRow?.id)">Andere Variante trainieren</button><button class="btn outline full" :disabled="locked" @click="start()">Nächste Empfehlung</button></template>
   </template><template v-else><h2>Fehler sind wertvolle Hinweise.</h2><p>Der Trainer nutzt falsche Antworten aus Academy und Techniklabor sowie Gegenrichtungen zur vorgegebenen Zugfolge. Er beurteilt keine freien Lösungswege als falsch.</p></template>
   <p v-if="error" class="journey-error" role="alert">{{error}}</p>
  </section>
 </div>
 <section class="panel error-history"><div class="journey-section-title"><div><h2>Deine Fehlerlandkarte</h2><p>Aus tatsächlich gespeicherten Antworten und geführten Drehabweichungen.</p></div><label>Anzeige <select v-model="filter"><option value="open">Übungsbedarf</option><option value="confirmed">Gefestigt</option><option value="all">Alle Bereiche</option></select></label></div><div v-if="!shownRows.length" class="error-empty">In dieser Ansicht gibt es noch keine Einträge.</div><div class="error-rows"><article v-for="r in shownRows" :key="r.id"><div><strong>{{r.lessonTitle}} · {{r.title}}</strong><small>Academy: {{r.source.quiz}} · Techniklabor: {{r.source.lab}} · Gegenrichtung: {{r.source.direction}} · Trainerfehler: {{r.item.wrong}}</small></div><span :class="{good:r.confirmed,warn:r.open}">{{r.state}} · {{r.variants.length}}/2</span><button class="btn outline" :disabled="locked||!canStart" @click="start(r.id)">Üben</button></article></div></section>
 <section class="panel il-awards"><h2>Abzeichen</h2><div><article v-for="b in errorTrainerBadges" :key="b.id" :class="{earned:b.earned(profile)}"><span>{{b.icon}}</span><strong>{{b.title}}</strong><small>{{b.earned(profile)?'Verdient':'Noch nicht verdient'}}</small><p>{{b.desc}}</p></article></div></section>
 </main>`
};
