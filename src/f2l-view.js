import {ollGoal} from './oll-engine.js';
import {ref,computed,watch,onMounted,onUnmounted,nextTick} from 'vue';
import {createScene} from './create-scene.js';
import {faces,colors,names,colorNames,description,inverse,applyMove,stateFromMoves} from './cube-rules.js';
import {inspectCube} from './physical-rules.js';
import {goals,netFaces} from './course.js';
import {pairStatus,turnImpact} from './f2l-engine.js';
import {F2L_LIMIT,f2lState,f2lStats} from './f2l-training.js';

const sample=stateFromMoves(["R","D","R'","F'","D2","F","L","D'","L'","D"]);
const Net={props:{state:String,marked:Array},setup:()=>({netFaces,colors}),template:`
<div class="cube-net method-net" aria-label="Würfelnetz"><div v-for="nf in netFaces" :key="nf.f" class="net-face" :style="{gridColumn:(nf.slot%4)+1,gridRow:Math.floor(nf.slot/4)+1}"><i v-for="n in 9" :key="n" :class="{marked:marked.includes(nf.index*9+n-1)}" :style="{background:colors[state[nf.index*9+n-1]]}"></i></div></div>`};

export const F2LView={
 components:{Net},
 props:{profile:Object,account:Object,academyState:String,busy:Boolean,offline:Boolean,storageError:Boolean,action:Function},
 emits:['back','academy','oll'],
 setup(props){
  const host=ref(null),animation=ref(false),error=ref(''),analysis=ref(null),calculating=ref(false),plan=ref(null),marked=ref('FR'),markCorner=ref(true),importText=ref(''),importOpen=ref(false);
  let worker,scene,alive=true,request=0,requestedState='';
  const active=computed(()=>props.profile.f2l.active),stats=computed(()=>f2lStats(props.profile.f2l)),
   practicing=computed(()=>active.value?.state==='Aktiv'),
   shown=computed(()=>f2lState(active.value)||sample),
   pairs=computed(()=>pairStatus(shown.value)),cross=computed(()=>goals.cross(shown.value)),complete=computed(()=>goals.middle(shown.value)),
   pairCount=computed(()=>pairs.value.filter(p=>p.solved).length),locked=computed(()=>animation.value||props.busy||props.offline),
   remaining=computed(()=>F2L_LIMIT-(active.value?.turns||0)),
   nextMove=computed(()=>plan.value?.candidate.moves[plan.value.index]||null),
   upcoming=computed(()=>nextMove.value?description(nextMove.value):null),
   impact=computed(()=>nextMove.value?turnImpact(shown.value,nextMove.value,plan.value.candidate.id,plan.value.candidate.protected):null),
   focusPiece=computed(()=>{const p=pairs.value.find(p=>p.id===marked.value);return markCorner.value?p?.corner:p?.edge;}),
   boundary=computed(()=>{if(!plan.value)return 0;let total=0;for(const n of plan.value.candidate.groups){total+=n;if(total>plan.value.index)return total;}return total;});
  const purpose=computed(()=>{
   const p=plan.value;if(!p)return '';
   if(p.candidate.id==='cross')return impact.value?.crossAfter>impact.value?.crossBefore?'Dieser Zug bringt eine weitere weiße Kante passend zur Seitenmitte.':impact.value?.crossAfter<impact.value?.crossBefore?'Dieser vorbereitende Zug verschiebt eine bereits passende Kante, damit die anschließende Kreuzfolge alle vier korrekt ausrichten kann.':'Dieser Zug bereitet die Position oder Ausrichtung der Kreuzkanten für die nächsten Drehungen vor.';
   let start=0;
   for(const size of p.candidate.groups){
    if(p.index<start+size){
     if(size===1)return 'Drehe nur die gelbe Arbeitsebene, um Ecke und Kante relativ zum Zielschlitz zu positionieren. Kreuz und fertige Paare bleiben erhalten.';
     const step=p.index-start;
     return step===0?'Öffne einen seitlichen Schlitz, damit die nächste Drehung die Zielsteine neu anordnen kann.':step===1?'Bewege die untere Arbeitsebene, während der Schlitz geöffnet ist.':'Schließe den Schlitz wieder. Damit werden das weiße Kreuz und die geschützten Paare am Blockende wiederhergestellt.';
    }
    start+=size;
   }
   return '';
  });
  function draw(){
   if(!scene||!alive)return;
   scene.render(shown.value);scene.setHint(nextMove.value,focusPiece.value?.coordinates);
  }
  function selectCandidate(candidate){
   if(!candidate||!candidate.moves.length)return;
   plan.value={candidate,index:0,expected:shown.value};
   if(candidate.id!=='cross'){marked.value=candidate.id;markCorner.value=true;}
   draw();
  }
  function invalidate(){request++;analysis.value=null;plan.value=null;calculating.value=false;requestedState='';}
  function analyze(){
   invalidate();
   if(!practicing.value||!active.value.assisted||!worker){draw();return;}
   calculating.value=true;requestedState=shown.value;
   worker.postMessage({id:request,state:requestedState});
   draw();
  }
  function setupWorker(){
   worker=new Worker(new URL('./f2l.worker.js',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>{
    if(!alive||data.id!==request||shown.value!==requestedState||!active.value?.assisted||!practicing.value)return;
    calculating.value=false;
    if(data.error){error.value=data.error;return;}
    analysis.value=data.result;
    selectCandidate(data.result.candidates.find(c=>c.id===data.result.recommended));
    if(data.result.stage==='pairs'&&!data.result.candidates.length)error.value='Kein geprüfter Paarweg gefunden. Du kannst weiterhin selbst drehen.';
    draw();
   };
   worker.onerror=()=>{calculating.value=false;error.value='Der Rechenassistent ist nicht verfügbar. Du kannst weiterhin selbst drehen.';};
  }
  async function send(input){
   error.value='';
   const ok=await props.action(input);
   if(!ok&&alive)error.value='Aktion konnte nicht gespeichert werden. Prüfe deinen aktuellen Trainingsstand.';
   return ok;
  }
  async function start(source,guided=true,initial=sample){
   if(locked.value||practicing.value)return;
   animation.value=true;
   try{await send(source==='import'?{kind:'start',source,initial}:{kind:'start',source,guided});await nextTick();}
   finally{animation.value=false;analyze();}
  }
  async function importState(){
   const initial=importText.value.replace(/\s+/g,'').toUpperCase();
   const validation=inspectCube(initial);
   if(!validation.ok){error.value=validation.message;return;}
   if(goals.middle(initial)){error.value='Die ersten zwei Ebenen sind bereits gelöst.';return;}
   await start('import',true,initial);
  }
  async function act(kind,move){
   if(locked.value||!practicing.value)return;
   const a=active.value,before=shown.value,oldPlan=plan.value,
    animated=kind==='turn'?move:kind==='undo'&&a.history.length?inverse(a.history.at(-1)):null,
    following=kind==='turn'&&oldPlan?.expected===before&&nextMove.value===move;
   animation.value=true;
   try{
    if(await send({kind,runId:a.runId,...(kind==='turn'?{move}:{})})){
     await nextTick();
     if(!alive)return;
     // Only animate the verified transition. A rejected or conflicting revision never plays as success.
     if(animated&&applyMove(before,animated)===shown.value&&scene){scene.render(before);await scene.turn(animated,400);}
     if(following&&active.value?.runId===a.runId&&practicing.value&&shown.value===applyMove(before,move)&&oldPlan.index+1<oldPlan.candidate.moves.length){
      plan.value={...oldPlan,index:oldPlan.index+1,expected:shown.value};
     }else analyze();
    }else if(shown.value!==before)analyze();
   }finally{animation.value=false;draw();}
  }
  function choose(candidate){if(!locked.value&&plan.value?.index===0)selectCandidate(candidate);}
  function mark(id,corner){marked.value=id;markCorner.value=corner;draw();}
  watch([shown,()=>active.value?.runId,()=>active.value?.assisted,()=>props.account?.email],()=>{
   if(!animation.value)analyze();
  });
  onMounted(()=>{scene=createScene(host.value,()=>{});try{setupWorker();}catch{error.value='Der Rechenassistent ist nicht verfügbar.';}analyze();});
  onUnmounted(()=>{alive=false;worker?.terminate();scene?.dispose();scene=null;});
  return {ollGoal,host,animation,error,analysis,calculating,plan,marked,active,stats,practicing,shown,pairs,cross,complete,pairCount,locked,remaining,nextMove,upcoming,impact,purpose,focusPiece,boundary,faces,colors,colorNames,names,start,act,choose,mark,goals,importOpen,importText,importState,resetView:()=>scene?.resetView(),faceView:()=>scene?.focus('D'),suffixes:['',"'","2"]};
 },
 template:`
 <main class="method-page f2l-page" id="f2l-content">
  <header class="method-header"><div><div class="eyebrow">F2L · FIRST TWO LAYERS</div><h1>Vier Paare. Ein Lösungsplan.</h1><p>Erkenne passende Ecken und Kanten. Lerne sie gemeinsam in ihren Zielschlitz zu bringen – mit Weiß oben und Gelb als Arbeitsebene.</p></div><div class="method-header-actions"><button class="btn outline" :disabled="animation||busy" @click="$emit('back')">Zur Lernreise</button><button class="btn outline" :disabled="animation||busy" @click="$emit('academy')">Academy</button></div></header><WhyMode mode="f2l"/><section class="panel why-coach"><WhyTechnique id="f2l"/></section>
  <div class="method-overview panel"><div><span class="eyebrow">ZIELPAARE</span><strong>{{pairCount}} / 4</strong></div><div><span class="eyebrow">OHNE COACH</span><strong>{{stats.independent}} / 2 Varianten</strong></div><div><span class="eyebrow">KOMPETENZ-XP</span><strong>{{stats.xp}} / 30 XP</strong></div><div><span class="eyebrow">SPEICHERUNG</span><strong>{{account?'ObjyDB-Konto':'Gastmodus'}}</strong></div></div>
  <p v-if="storageError&&!account" class="sync-banner warning" role="alert">Lokale Speicherung momentan nicht verfügbar.</p><p v-if="offline||error" class="sync-banner warning" role="alert">{{error||'Online-Verbindung unterbrochen. Deine Runde bleibt erhalten.'}}</p>
  <section v-if="!practicing" class="panel method-title f2l-start"><div><h2>{{active?.state==='Bestanden'?'Erste zwei Ebenen gelöst!':'Wähle deinen Startwürfel'}}</h2><p v-if="active?.state==='Bestanden'">{{active.turns}} ausgeführte Züge · {{active.assisted?'Geführt oder importiert – ohne Kompetenz-XP':'Selbstständig gelöst'}}. Zwei unterschiedliche selbstständige Mischungen bringen einmalig 30 XP und das Abzeichen F2L-Navigator.</p><p v-else>Spiele ein vorbereitetes Paar-Beispiel, beginne mit einem neu gemischten Würfel oder übernimm den aktuellen Academy-Würfel.</p></div><div class="method-buttons"><button class="btn primary" :disabled="locked" @click="start('import')">Paar-Beispiel lernen</button><button class="btn outline" :disabled="locked" @click="start('random',true)">Mischen mit Coach</button><button class="btn outline" :disabled="locked" @click="start('random',false)">Allein üben</button><button class="btn outline" :disabled="locked||!academyState||goals.middle(academyState)" @click="start('import',true,academyState)">Academy-Würfel übernehmen</button><button class="btn subtle" :disabled="locked" @click="importOpen=!importOpen">Zustand eingeben</button></div><div v-if="importOpen" class="f2l-import"><label for="f2l-state">54 Sticker in der Reihenfolge U, R, F, D, L, B (je 9 Felder, zeilenweise)</label><textarea id="f2l-state" v-model="importText" maxlength="100" placeholder="UUUUUUUUU RRRRRRRRR FFFFFFFFF DDDDDDDDD LLLLLLLLL BBBBBBBBB"></textarea><button class="btn outline" :disabled="locked" @click="importState">Zustand prüfen und übernehmen</button></div></section>
  <section class="panel method-board">
   <div class="method-visual"><div class="method-cube-head"><span class="eyebrow">{{practicing?'DEIN TRAININGSWÜRFEL':'WÜRFELANSICHT'}}</span><button class="btn subtle" @click="resetView">Ansicht zurücksetzen</button></div><div class="method-render dock-cube" ref="host" aria-label="Interaktiver F2L-Würfel"></div><div class="method-view-bar"><button class="btn outline" :disabled="animation" @click="faceView">Arbeitsebene ansehen</button><span>{{active?.turns||0}} Züge</span></div><Net :state="shown" :marked="focusPiece?.indices||[]"/>
    <div class="method-checkpoints"><span :class="{done:cross}">{{cross?'✓':'○'}} Kreuz ausgerichtet</span><span :class="{done:complete}">{{complete?'✓':'○'}} Erste zwei Ebenen</span></div>
    <TurnDock v-if="practicing" :disabled="locked||remaining===0" :highlight="nextMove" :next="nextMove" :can-undo="!(locked||!active.history.length||remaining===0)" note="Wähle eine Drehung" @turn="m=>act('turn',m)" @next="m=>act('turn',m)" @undo="act('undo')"/><div v-if="practicing" class="method-turns dock-alt"><div v-for="face in faces" :key="face"><span><i :style="{background:colors[face]}"></i>{{colorNames[face]}}</span><button v-for="suffix in suffixes" :key="suffix" class="btn outline" :disabled="locked||remaining===0" :aria-label="names[face]+' '+(suffix==='2'?'180 Grad':suffix?'gegen Uhrzeigersinn':'im Uhrzeigersinn')" @click="act('turn',face+suffix)">{{face+suffix}}</button></div></div>
    <div v-if="practicing" class="method-buttons"><button class="btn outline" :disabled="locked||!active.history.length||remaining===0" @click="act('undo')">Rückgängig</button><button class="btn subtle" :disabled="locked" @click="act('abandon')">Übung beenden</button><span>{{remaining}} Züge verfügbar</span></div>
   </div>
   <div class="method-coach"><h2>Welche Steine gehören zusammen?</h2><p>Wähle eine Ecke oder Kante, um ihren aktuellen Ort im Würfel zu markieren.</p>
    <div class="f2l-pairs"><article v-for="p in pairs" :key="p.id" :class="{chosen:marked===p.id,inserted:p.solved}"><div class="f2l-pair-title"><strong>{{p.title}}</strong><span>{{p.solved?'✓ Eingesetzt':'Offen'}}</span></div><p>{{p.relation}}</p><div class="f2l-piece-buttons"><button class="btn outline" :disabled="animation" @click="mark(p.id,true)">Ecke · {{p.corner.exact?'✓':'○'}}</button><button class="btn outline" :disabled="animation" @click="mark(p.id,false)">Kante · {{p.edge.exact?'✓':'○'}}</button></div></article></div>
    <div v-if="focusPiece" class="method-effect"><strong>{{focusPiece.label}}</strong><p>Jetzt: {{focusPiece.position}} · Ziel: {{focusPiece.target}}</p><p>{{focusPiece.orientation}}</p></div>
    <template v-if="practicing">
     <div v-if="!active.assisted" class="method-next"><h3>Dein selbstständiger Versuch</h3><p>Ordne zuerst das weiße Kreuz aus. Suche danach ein Paar, das du einsetzen kannst, ohne die anderen zu zerstören. Mit dem Coach wird dieser Versuch nicht mehr für Kompetenz-XP gewertet.</p><button class="btn primary" :disabled="locked" @click="act('hint')">Coach einschalten</button></div>
     <p v-if="calculating" role="status">Berechne geprüfte Wege aus deinem aktuellen Würfelzustand …</p>
     <div v-if="plan" class="method-next"><span class="eyebrow">{{plan.candidate.id==='cross'?'VORBEREITUNG · KREUZ':'AKTUELLER PAARWEG'}}</span><h3>{{plan.candidate.title}}</h3><p>{{plan.candidate.reason}}</p><p v-if="analysis?.recommended===plan.candidate.id&&analysis?.stage==='pairs'">Empfehlung: {{plan.candidate.moves.length}} Züge im geprüften Paarweg. Bei gleicher Länge werden mehr fertiggestellte Paare bevorzugt.</p>
      <div class="method-sequence" aria-label="Geprüfte Zugfolge"><span v-for="(move,i) in plan.candidate.moves" :key="i" :class="{completed:i<plan.index,current:i===plan.index}">{{move}}</span></div><p>Teilblock bis Zug {{boundary}} · {{plan.index}} / {{plan.candidate.moves.length}}</p>
      <template v-if="upcoming&&!animation"><strong>{{nextMove}} · {{upcoming.title}}</strong><p>{{upcoming.direction}}. {{upcoming.detail}}</p><p><strong>Warum jetzt?</strong> {{purpose}}</p><div class="method-effect"><p v-for="piece in impact.pieces" :key="piece.label">{{piece.label}}: {{piece.changed?piece.from+' → '+piece.to:'bleibt unverändert'}}{{piece.exact?' · Zielplatz':''}}.</p><p v-if="impact.beforeRelation!==impact.afterRelation">Paar: {{impact.beforeRelation}} → {{impact.afterRelation}}.</p><p v-if="plan.candidate.id==='cross'">Passende weiße Kreuzkanten: {{impact.crossBefore}} → {{impact.crossAfter}} von 4.</p><p v-else-if="!impact.cross||impact.open.length">Dieser Zug öffnet {{!impact.cross?'das Kreuz':''}}{{!impact.cross&&impact.open.length?' und ':''}}{{impact.open.length?'geschützte Paare '+impact.open.join(', '):''}} vorübergehend. Beurteile den ganzen Teilblock.</p><p v-else-if="impact.target">Das aktuelle Zwischenziel wird erreicht.</p></div></template>
      <button class="btn primary" :disabled="locked||remaining===0||!nextMove" @click="act('turn',nextMove)">Nächsten Zug animieren</button>
     </div>
    </template>
    <div v-if="complete" class="method-success" role="status">✓ F2L abgeschlossen. Kreuz und alle vier Paare stimmen.<div v-if="active?.state==='Bestanden'" class="method-buttons"><strong v-if="goals.solved(shown)">✓ Der gesamte Würfel ist bereits gelöst!</strong><button v-else class="btn primary" :disabled="locked" @click="$emit('oll')">{{ollGoal(shown)?'Weiter zum PLL-Coach':'Weiter zum OLL-Coach'}}</button></div></div>
   </div>
  </section>
  <section v-if="practicing&&active.assisted&&analysis?.stage==='pairs'" class="panel method-compare f2l-compare"><div class="eyebrow">GLEICHER START · VERSCHIEDENE ZIELPAARE</div><h2>Welcher Paarweg lohnt sich?</h2><p>Verglichen werden geprüfte Wege aus dem aktuellen Ausgangszustand mit geschütztem Kreuz und geschützten fertigen Paaren. Die Zugzahlen sind keine Garantie für die global kürzeste F2L-Lösung.</p><div class="f2l-routes"><article v-for="c in analysis.candidates" :key="c.id" :class="{chosen:plan?.candidate.id===c.id}"><span class="eyebrow">{{analysis.recommended===c.id?'EMPFOHLEN':'ALTERNATIVES ZIEL'}}</span><h3>{{c.title}}</h3><strong>{{c.moves.length}} Züge</strong><p>{{c.completed.length}} / 4 Paare danach eingesetzt</p><button class="btn outline" :disabled="locked||plan?.index!==0" @click="choose(c)">{{plan?.candidate.id===c.id?'Ausgewählt':'Diesen Weg lernen'}}</button></article></div><p v-if="plan?.index>0">Der Vergleich gilt für den Zustand vor Beginn der aktuellen Folge. Schließe sie ab oder drehe selbst, um neu zu analysieren.</p></section>
  <section class="panel method-personal"><h2>Dein Lernziel: F2L-Navigator</h2><p>{{stats.guided}} geführte Lösungen · {{stats.bestMoves===null?'Noch kein unabhängiger Rekord':stats.bestMoves+' Züge als persönlicher Rekord'}}</p><p>Erreiche zwei verschiedene zufällig gemischte Startzustände ohne Coach. Eigene Lösungswege sind erlaubt. Importierte Würfel und geführte Versuche zählen nicht zur Auszeichnung.</p><div class="method-awards"><article :class="{earned:stats.independent===2}"><strong>◇ F2L-Navigator</strong><span>{{stats.independent===2?'Verdient':'Noch nicht verdient'}}</span><p>{{stats.independent}} / 2 unabhängige Lösungen</p></article></div></section>
 </main>`
};
