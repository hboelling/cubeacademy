import {ref,computed,watch,onMounted,onUnmounted} from 'vue';
import {createScene} from './create-scene.js';
import {SOLVED,faces,colors,names,colorNames,grid,description} from './cube-rules.js';
import {netFaces,goals} from './course.js';
import {INTRO_TASKS,BEGINNER_PHASES,beginnerView,correctIndices,stickerLabel,undoMove,FIRST_CUBE_LIMIT} from './beginner-path.js';
import {verifiedRoute,advanceRoute,phaseMoves} from './beginner-path-coach.js';
import {explainMove,assessGoal} from './coach.js';

export const BeginnerNet={
 props:{state:String,interactive:Boolean,marked:Array,disabled:Boolean},emits:['pick'],
 setup:()=>({netFaces,colors,colorNames,names,stickerLabel}),
 template:`<div class="bp-net" aria-label="Alle sechs Würfelseiten"><div v-for="nf in netFaces" :key="nf.f" class="bp-net-face" :style="{gridColumn:nf.slot%4+1,gridRow:Math.floor(nf.slot/4)+1}"><span>{{colorNames[nf.f]}}</span><div class="bp-stickers"><template v-for="n in 9" :key="n"><button v-if="interactive" type="button" class="bp-sticker" :class="{marked:marked?.includes(nf.index*9+n-1)}" :style="{background:colors[state[nf.index*9+n-1]]}" :aria-label="stickerLabel(state,nf.index*9+n-1)" :disabled="disabled" @click="$emit('pick',nf.index*9+n-1)"></button><i v-else class="bp-sticker" :class="{marked:marked?.includes(nf.index*9+n-1)}" :style="{background:colors[state[nf.index*9+n-1]]}"></i></template></div></div></div>`
};
export const TurnControls={
 props:{disabled:Boolean,highlight:String,why:String,note:String,canUndo:{type:null,default:null},plan:Boolean},emits:['turn','focus','undo'],
 setup:()=>({faces,colors,names,colorNames,turns:[['','↻','90° im Uhrzeigersinn'],["'",'↺','90° gegen den Uhrzeigersinn'],['2','½','180°']]}),
 template:`<TurnDock focusable :disabled="disabled" :highlight="highlight" :next="plan?null:highlight" :why="why" :note="note||'Wähle eine Drehung'" :can-undo="canUndo" @turn="m=>$emit('turn',m)" @next="m=>$emit('turn',m)" @undo="$emit('undo')" @focus="f=>$emit('focus',f)"/><div class="bp-turn-grid dock-alt" aria-label="Würfelebenen drehen"><div v-for="f in faces" :key="f" class="bp-turn-face"><button class="bp-face-label" :disabled="disabled" @click="$emit('focus',f)" :aria-label="'Mitte ansehen: '+colorNames[f]"><i :style="{background:colors[f]}"></i>{{colorNames[f]}} <small>{{names[f]}}</small></button><div class="bp-turn-buttons"><button v-for="[suffix,sign,label] in turns" :key="suffix" type="button" class="btn outline" :class="{recommended:highlight===f+suffix}" :disabled="disabled" :aria-label="colorNames[f]+' · '+label" @click="$emit('turn',f+suffix)">{{sign}}<small>{{suffix==='2'?'180°':'90°'}}</small></button></div></div></div>`
};
export const BeginnerPathView={
 components:{BeginnerNet,TurnControls},props:{profile:Object,account:Object,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function},emits:['back','academy','reconnect'],
 setup(props){
  const progress=computed(()=>beginnerView(props.profile.beginner)),intro=computed(()=>progress.value.mode==='intro'),guided=computed(()=>progress.value.mode==='guided'),solo=computed(()=>progress.value.mode==='solo');
  const run=computed(()=>progress.value.run),active=computed(()=>run.value?.state==='Aktiv'),picture=computed(()=>intro.value?progress.value.intro.state:progress.value.view?.state||SOLVED);
  const host=ref(null),acting=ref(false),error=ref(''),notice=ref(''),details=ref(true),showHelp=ref(false),route=ref(null),calculation=ref(''),restartConfirm=ref(false),motion=ref('normal'),ready=ref(false);
  const locked=computed(()=>props.busy||props.offline||acting.value);
  const introPick=computed(()=>intro.value&&progress.value.task.kind==='pick');
  const introComplete=computed(()=>intro.value&&progress.value.intro.done);
  const introHelp=computed(()=>intro.value&&(showHelp.value||progress.value.intro.misses>=2||progress.value.entry.retries>0));
  const nextStep=computed(()=>guided.value&&active.value&&details.value?route.value?.[0]:null);
  const phase=computed(()=>guided.value&&active.value?BEGINNER_PHASES.find(p=>p.id===route.value?.[0]?.phase)||progress.value.view.phase:null);
  const explanation=computed(()=>nextStep.value?explainMove(nextStep.value.before,phaseMoves(route.value),nextStep.value.phase):null);
  const goalScore=computed(()=>phase.value?assessGoal(picture.value,phase.value.id):null);
  const hintMove=computed(()=>intro.value&&introHelp.value&&progress.value.task.kind==='turn'&&!introComplete.value?(progress.value.intro.stack.length?undoMove(progress.value.intro):progress.value.task.move):nextStep.value?.move||null);
  const marked=computed(()=>{
   if(introPick.value){
    const p=progress.value;
    if(introComplete.value||introHelp.value)return correctIndices(p.task);
    return Number.isInteger(p.intro.last)?[p.intro.last]:[];
   }
   return explanation.value?.fromIndices||[];
  });
  const markedPosition=computed(()=>marked.value.length?grid[marked.value[0]].pos:undefined);
  const introFeedback=computed(()=>{
   if(!intro.value)return '';
   const p=progress.value;
   if(p.intro.done)return p.task.explain;
   if(!p.entry.events.length)return '';
   if(p.task.kind==='pick')return 'Noch nicht ganz. '+p.task.help;
   if(p.intro.last==='undo')return 'Die letzte Drehung wurde rückgängig gemacht. Probiere es erneut.';
   return 'Der Würfel ist noch nicht fertig. Du kannst einen Zug rückgängig machen oder die Aufgabe noch einmal beginnen.';
  });
  const phaseStatus=computed(()=>guided.value&&active.value?BEGINNER_PHASES.map(p=>({id:p.id,title:p.title,done:goals[p.id](picture.value),current:phase.value?.id===p.id})):[]);
  const showTurns=computed(()=>intro.value?!introPick.value&&!introComplete.value&&(!progress.value.intro.limited):active.value);
  const moveDirection=computed(()=>hintMove.value?description(hintMove.value):null);
  let scene,worker,req=0,workerTimer,disposed=false,requestState='';
  function draw(){
   if(!scene||disposed)return;
   scene.render(picture.value);scene.setHint(hintMove.value,markedPosition.value);
  }
  function stopWorker(){
   req++;clearTimeout(workerTimer);worker?.terminate();worker=null;route.value=null;calculation.value='';
  }
  function calculate(){
   if(disposed||!guided.value||!active.value)return;
   const state=picture.value,id=++req;
   requestState=state;route.value=null;calculation.value='Lösungsweg wird berechnet …';clearTimeout(workerTimer);
   try{
    if(!worker){
     worker=new Worker(new URL('./beginner.worker.js',import.meta.url),{type:'module'});
     worker.onmessage=({data})=>{
      if(disposed||data.id!==req||!guided.value||!active.value||picture.value!==requestState)return;
      if(data.stage!==undefined){calculation.value='Berechne Teilziel '+(data.stage+1)+' von 7 …';return;}
      clearTimeout(workerTimer);
      const result=data.error?null:verifiedRoute(requestState,data.phases);
      if(!result?.length){calculation.value='Der Lösungsweg konnte nicht geprüft werden. Bitte erneut berechnen.';return;}
      route.value=result;calculation.value='';if(!acting.value)draw();
     };
     worker.onerror=()=>{clearTimeout(workerTimer);if(!disposed&&guided.value){calculation.value='Berechnung fehlgeschlagen. Bitte erneut versuchen.';worker?.terminate();worker=null;}};
    }
    worker.postMessage({id,state});
    workerTimer=setTimeout(()=>{if(disposed||id!==req)return;worker?.terminate();worker=null;calculation.value='Die Berechnung hat zu lange gedauert. Bitte erneut versuchen.';},25000);
   }catch{calculation.value='Der Rechen-Worker steht nicht zur Verfügung.';worker?.terminate();worker=null;}
  }
  function sync(){
   if(disposed)return;
   if(!guided.value||!active.value){if(worker||route.value||calculation.value)stopWorker();}
   else if(route.value?.[0]?.before!==picture.value&&requestState!==picture.value)calculate();
   draw();
  }
  async function send(input,animate=null){
   if(locked.value)return false;
   acting.value=true;error.value='';restartConfirm.value=false;
   const before=picture.value,oldRoute=route.value,wasGuided=guided.value,oldRun=run.value?.runId,oldIntro=progress.value.task.id,oldSupport=(progress.value.view?.loops||0)+(progress.value.view?.undos||0);
   try{
    if(!await props.action(input)){error.value='Die Aktion konnte nicht gespeichert werden. Bitte versuche es erneut.';return false;}
    if(animate&&scene&&before!==picture.value){
     try{scene.setHint(null);await scene.turn(animate,motion.value==='slow'?680:360);}catch{/* confirmed state is rendered below */}
    }
    if(disposed)return true;
    if(wasGuided&&guided.value&&active.value&&oldRun===run.value?.runId&&animate){
     const retained=advanceRoute(oldRoute,before,animate,picture.value);
     if(retained?.length){notice.value='';route.value=retained;requestState=picture.value;calculation.value='';}
     else{if(oldRoute?.length&&input.kind==='turn')notice.value='Du hast einen anderen legalen Zug gewählt. Das ist nicht automatisch falsch. Der Coach berechnet deinen Weg neu.';if(input.kind==='undo')notice.value='Der vorherige Zustand ist wiederhergestellt.';requestState='';calculate();}
     const support=(progress.value.view?.loops||0)+(progress.value.view?.undos||0);
     if(!details.value&&support>=2&&support>oldSupport){details.value=true;notice.value='Nach dem Zurückdrehen oder wiederholten Zustand bietet der Coach wieder genaue Schritte an.';}
    }else if(guided.value&&active.value&&oldRun!==run.value?.runId){notice.value='';requestState='';details.value=true;calculate();}
    if(oldIntro!==progress.value.task.id){showHelp.value=false;notice.value='';}
    if(!guided.value||!active.value){if(worker||route.value||calculation.value)stopWorker();requestState='';}
    return true;
   }catch{error.value='Die Übung konnte nicht gespeichert werden. Dein letzter bestätigter Stand bleibt erhalten.';return false;}
   finally{if(!disposed){acting.value=false;draw();}}
  }
  const taskAction=(kind,extra={})=>send({kind,taskId:progress.value.task.id,...extra},kind==='introTurn'?extra.move:kind==='introUndo'?undoMove(progress.value.intro):null);
  function pick(index){if(introPick.value&&!introComplete.value&&!progress.value.intro.limited)taskAction('pick',{index});}
  const runAction=(kind,extra={},animate=null)=>send({kind,mode:progress.value.mode,runId:run.value.runId,...extra},animate);
  function turn(move){if(!showTurns.value)return;return intro.value?taskAction('introTurn',{move}):runAction('turn',{move},move);}
  function undo(){return intro.value?taskAction('introUndo'):runAction('undo',{},undoMove(progress.value.view));}
  function start(){notice.value='';return send({kind:'start',mode:progress.value.mode});}
  function focus(face){scene?.focus(face);}
  function reveal(){showHelp.value=true;details.value=true;if(intro.value&&progress.value.task.move)focus(progress.value.task.move[0]);draw();}
  watch([picture,()=>run.value?.runId,()=>progress.value.mode],()=>{if(!acting.value){requestState='';sync();}});
  watch([hintMove,markedPosition],()=>{if(!acting.value)draw();});
  watch(()=>props.account?.email,()=>{showHelp.value=false;details.value=true;restartConfirm.value=false;notice.value='';stopWorker();requestState='';if(!acting.value)sync();});
  onMounted(()=>{try{scene=createScene(host.value,(_,i)=>pick(i));ready.value=true;}catch{ready.value=false;}sync();});
  onUnmounted(()=>{disposed=true;stopWorker();scene?.dispose();scene=null;});
  return {progress,intro,guided,solo,run,active,picture,host,ready,locked,acting,error,notice,details,showHelp,calculation,restartConfirm,motion,introPick,introComplete,introHelp,introFeedback,phase,goalScore,nextStep,hintMove,moveDirection,marked,explanation,phaseStatus,showTurns,INTRO_TASKS,BEGINNER_PHASES,FIRST_CUBE_LIMIT,colors,colorNames,faces,grid,turn,undo,pick,start,taskAction,runAction,calculate,focus,reveal,resetView:()=>scene?.resetView()};
 },
 template:`
 <main class="bp-page">
  <header class="bp-head"><div><div class="eyebrow">DEIN ERSTER WÜRFEL</div><h1>{{progress.done?'Du hast es geschafft!':intro?'Lerne die Grundlagen.':guided?'Löse deinen ersten Würfel.': 'Jetzt probierst du es selbst.'}}</h1><p>{{intro?'Wir beginnen ohne Vorwissen. Eine kleine Aufgabe nach der anderen.':guided?'Ein echter gemischter Würfel, sieben verständliche Teilziele.':progress.done?'Du hast einen neuen Würfel ohne Lösungshinweise vollständig gelöst.':'Ein neuer gemischter Würfel. Keine Zeitvorgabe, keine Lösungshinweise.'}}</p></div><button class="btn outline" :disabled="acting" @click="$emit('back')">Zur Lernreise</button></header><WhyMode mode="beginner"/>
  <ol class="bp-roadmap" aria-label="Lernweg"><li :class="{current:intro,done:progress.introDone}"><span>{{progress.introDone?'✓':'1'}}</span><div><strong>Grundlagen</strong><small>{{progress.completed}} / 5 Aufgaben</small></div></li><li :class="{current:guided,done:progress.guidedDone}"><span>{{progress.guidedDone?'✓':'2'}}</span><div><strong>Erster Würfel</strong><small>Mit Lerncoach</small></div></li><li :class="{current:solo,done:progress.done}"><span>{{progress.done?'✓':'3'}}</span><div><strong>Selbst lösen</strong><small>Ohne Lösungshinweise</small></div></li></ol>
  <div v-if="offline" class="sync-banner warning" role="alert">Online-Verbindung unterbrochen. <button class="btn outline" @click="$emit('reconnect')">Neu verbinden</button></div>
  <div v-if="storageError&&!account" class="sync-banner warning" role="alert">Lokale Speicherung ist nicht verfügbar.</div>
  <p v-if="error" class="journey-error" role="alert">{{error}}</p>
  <div class="bp-grid">
   <section class="panel bp-coach">
    <template v-if="intro"><span class="eyebrow">AUFGABE {{progress.index+1}} VON 5</span><h2>{{progress.task.title}}</h2><p class="bp-prompt">{{progress.task.prompt}}</p><p v-if="introPick">Tippe einen Stein im 3D-Würfel oder auf eines seiner Felder im Würfelnetz an.</p>
     <div v-if="introFeedback" class="bp-feedback" :class="{good:introComplete}" role="status"><strong>{{introComplete?'Richtig!': 'Schau noch einmal hin.'}}</strong><p>{{introFeedback}}</p></div>
     <div v-if="introHelp&&!introComplete" class="bp-hint"><strong>Schau genau hin</strong><p>{{progress.task.help}}</p><p v-if="moveDirection">{{moveDirection.detail}}</p></div>
     <button v-if="introComplete" class="btn primary" :disabled="locked" @click="taskAction('next')">Nächste Aufgabe</button>
     <template v-else><button v-if="!introHelp" class="btn outline" :disabled="locked" @click="reveal">Ich brauche Hilfe</button><button v-if="progress.intro.limited||progress.task.kind==='turn'&&progress.entry.events.length" class="btn subtle" :disabled="locked" @click="taskAction('introRetry')">Aufgabe neu beginnen</button></template>
     <div class="bp-basics-count"><span>Grundlagen verstanden</span><div class="journey-meter"><i :style="{width:progress.completed/5*100+'%'}"></i></div></div>
    </template>
    <template v-else-if="progress.done"><div class="bp-win"><span aria-hidden="true">✓</span><h2>Dein erster eigener Würfel!</h2><p>Alle sechs Seiten sind gelöst. Du hast keinen Lösungszug vom Coach erhalten.</p><strong>{{progress.view.turns}} ausgeführte Drehungen</strong></div><button class="btn primary" @click="$emit('back')">Zur persönlichen Lernreise</button><button class="btn outline" @click="$emit('academy')">Weitere Techniken üben</button><small>Dein Nachweis und das Abzeichen wurden gespeichert.</small></template>
    <template v-else-if="!run">
     <span class="eyebrow">{{guided?'GRUNDLAGEN GESCHAFFT':'ERSTER WÜRFEL GESCHAFFT'}}</span><h2>{{guided?'Jetzt lösen wir gemeinsam.':'Du kennst den Weg. Jetzt bist du dran.'}}</h2><p>{{guided?'Du hast gelernt, Mittelsteine, Kanten und Ecken zu erkennen und Ebenen zu drehen. Du hast auch die halbe Drehung aufgehoben. Wir mischen den Würfel mit zwölf legalen Zügen und lösen ihn gemeinsam in sieben Teilzielen.':'Du hast einen Würfel mit dem Coach gelöst. Jetzt erhältst du eine neue Mischung aus zwanzig legalen Zügen. Du kannst jede gültige Lösung benutzen.'}}</p>
     <ol v-if="guided" class="bp-phase-list"><li v-for="p in BEGINNER_PHASES" :key="p.id">{{p.title}}</li></ol><div v-else class="bp-hint"><strong>Ohne Lösungshinweise</strong><p>Der Coach und Rückgängig sind ausgeschaltet. Du kannst jederzeit pausieren und später fortsetzen, ohne Zeitdruck.</p></div>
     <button class="btn primary" :disabled="locked" @click="start">{{guided?'Ersten Würfel mischen':'Würfel ohne Hilfe starten'}}</button>
    </template>
    <template v-else-if="run.state==='Limit'"><h2>Eine neue Runde?</h2><p>Das Zuglimit ist erreicht. Dein Lernstand bleibt erhalten. Du darfst eine neue Mischung beginnen.</p><button class="btn primary" :disabled="locked" @click="runAction('restart')">Neuen Würfel mischen</button></template>
    <template v-else-if="guided&&active">
     <span class="eyebrow">DEIN AKTUELLES TEILZIEL</span><h2>{{phase?.title}}</h2><p class="bp-prompt">{{phase?.goal}}</p><WhyTechnique v-if="phase" :id="phase.id"/>
     <div v-if="goalScore" class="bp-basics-count"><span>{{goalScore.correct}} / {{goalScore.total}} passende Zielsteine</span><div class="journey-meter"><i :style="{width:goalScore.correct/Math.max(1,goalScore.total)*100+'%'}"></i></div></div>
     <div v-if="details&&nextStep" class="bp-next-turn"><span class="eyebrow">DIE NÄCHSTE DREHUNG</span><div class="bp-move-title"><i :style="{background:colors[nextStep.move[0]]}"></i><div><strong>{{colorNames[nextStep.move[0]]}} · {{moveDirection.direction}}</strong><small>{{nextStep.move}} in der Würfelnotation</small></div></div><p>{{moveDirection.detail}}</p><p v-if="explanation">{{explanation.reason}}</p><p v-if="explanation?.caution" class="bp-caution">{{explanation.caution}}</p><button class="btn primary" :disabled="locked" @click="turn(nextStep.move)">Diese Drehung ausführen</button><button class="btn subtle" @click="focus(nextStep.move[0])" :disabled="locked">Ebene direkt ansehen</button></div>
     <p v-if="details&&calculation" class="bp-calculation" role="status">{{calculation}}</p><button v-if="details&&!nextStep&&calculation&&!calculation.includes('Berechne')&&!calculation.includes('wird berechnet')" class="btn outline" :disabled="locked" @click="calculate">Erneut berechnen</button>
     <button class="btn outline" :disabled="locked" @click="details=!details">{{details?'Erst selbst versuchen':'Genaue Drehung anzeigen'}}</button>
     <p v-if="notice" class="bp-feedback" role="status">{{notice}}</p>
     <small v-if="progress.extraSupport">Tipp: Richte deinen Blick zuerst auf die Mitte der zu drehenden Farbe. Nimm dir Zeit.</small>
    </template>
    <template v-else-if="solo&&active"><span class="eyebrow">SELBSTSTÄNDIG LÖSEN</span><h2>Alle sechs Seiten lösen</h2><p>Nutze das Gelernte. Das Ergebnis zählt, nicht eine bestimmte Zugfolge.</p><div class="bp-hint"><strong>Keine Lösungshilfe in dieser Runde</strong><p>Du kannst den Würfel aus jeder Richtung betrachten und beliebige Ebenen drehen. Wenn du Unterstützung brauchst, pausiere und übe in der Academy.</p></div><p>{{progress.view.turns}} / {{FIRST_CUBE_LIMIT}} Drehaktionen</p><button class="btn outline" :disabled="locked" @click="$emit('academy')">In der Academy üben</button></template>
    <div v-if="active" class="bp-restart"><button v-if="!restartConfirm" class="btn subtle" :disabled="locked" @click="restartConfirm=true">Neue Mischung …</button><div v-else><p>Den aktuellen Würfel durch eine neue Mischung ersetzen?</p><button class="btn outline" :disabled="locked" @click="runAction('restart')">Neu mischen</button><button class="btn subtle" @click="restartConfirm=false">Abbrechen</button></div></div>
   </section>
   <section class="panel bp-arena">
    <div class="bp-arena-head"><div><h2>Dein Würfel</h2><small>{{account?'Fortschritt im Online-Profil':'Fortschritt lokal gespeichert'}}</small></div><button class="btn subtle" :disabled="acting" @click="resetView">Ansicht zurücksetzen</button></div>
    <div ref="host" class="bp-stage dock-cube" role="img" aria-label="Dreidimensionale Würfelansicht"></div>
    <p class="bp-view-tip">{{ready?'Ziehe den Würfel, um ihn von allen Seiten zu betrachten. Das verändert keine Ebene.':'Die 3D-Ansicht ist nicht verfügbar. Verwende das Würfelnetz und die Drehtasten.'}}</p>
    <div class="bp-net-section"><BeginnerNet :state="picture" :interactive="introPick" :marked="marked" :disabled="locked||introComplete||progress.intro.limited" @pick="pick"/><div><strong>Alle sechs Seiten</strong><p>{{introPick?'Du kannst auch hier auf ein Feld tippen.':'Die Flächen sind hier aufgeklappt. So siehst du auch die Rückseite.'}}</p><label v-if="showTurns">Drehtempo <select v-model="motion" :disabled="locked"><option value="normal">Normal</option><option value="slow">Langsam</option></select></label></div></div>
    <template v-if="showTurns"><div class="bp-controls-head"><h3>Ebenen drehen</h3><button v-if="intro||guided" class="btn outline" :disabled="locked||!(intro?progress.intro.stack.length:progress.view?.stack.length)" @click="undo">Rückgängig</button></div><TurnControls :disabled="locked" :highlight="hintMove" :why="explanation?.reason" :can-undo="intro||guided?!(locked||!(intro?progress.intro.stack.length:progress.view?.stack.length)):null" @undo="undo" @turn="turn" @focus="focus"/><p class="bp-view-tip">Die Drehrichtung gilt immer beim Blick direkt auf die gewählte Mittelfarbe.</p></template>
   </section>
   <section v-if="guided&&active" class="panel bp-checkpoints"><h2>Die sieben Teilziele</h2><p>Am tatsächlichen Würfelzustand geprüft. Eine Ebene kann während einer Folge kurz wieder geöffnet werden.</p><div class="bp-checkpoint-list"><div v-for="(p,i) in phaseStatus" :key="p.id" :class="{done:p.done,current:p.current}"><span>{{p.done?'✓':i+1}}</span><strong>{{p.title}}</strong><small>{{p.done?'Stimmt':p.current?'Aktuell':'Offen'}}</small></div></div></section>
  </div>
 </main>`
};
