import {ref,computed,watch,onMounted,onUnmounted,nextTick} from 'vue';
import {createScene} from './create-scene.js';
import {api,errorText} from './api-client.js';
import {faces,colors,names,stateFromMoves,scramble,inverseSeq,applyMove,SOLVED} from './cube-rules.js';
import {duelStats,normalCode,learningDuelLessons} from './duel-rules.js';
import {netFaces,createExercise,lessonById,variantsFor} from './course.js';
const STORE='cubeAcademy.duelCode';
const readCode=()=>{try{return sessionStorage.getItem(STORE)||'';}catch{return '';}};
const saveCode=c=>{try{if(c)sessionStorage.setItem(STORE,c);else sessionStorage.removeItem(STORE);}catch{}};
const terminal=m=>m&&['Beendet','Abgebrochen'].includes(m.state);
const format=ms=>{const t=Math.max(0,Math.floor(ms/1000));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');};
export const DuelView={
 props:{account:Object,accountEnabled:Boolean,modalOpen:Boolean},emits:['login','academy'],
 setup(props){
  const preview=import.meta.env?.VITE_STATIC_PREVIEW==='true',stage=ref(null),match=ref(null),busy=ref(false),network=ref(''),notice=ref(''),difficulty=ref('12'),lesson=ref(''),code=ref(''),now=ref(Date.now()),offset=ref(0),confirmLeave=ref(false),demo=ref(false),selected=ref('R');
  let stream=null,scene=null,rendered=null,clockTimer,botTimer,botMoves=[],disposed=false,sceneEpoch=0;
  const me=computed(()=>match.value?.players[match.value.you]),opponent=computed(()=>match.value?.players[1-match.value.you]),
   serverTime=computed(()=>now.value+offset.value),countdown=computed(()=>match.value?.startsAt?Math.max(0,Math.ceil((match.value.startsAt-serverTime.value)/1000)):0),
   canTurn=computed(()=>match.value?.state==='Aktiv'&&!countdown.value&&!me.value?.finishedAt&&!me.value?.forfeited&&!busy.value&&serverTime.value<match.value.expiresAt),
   status=computed(()=>!match.value?'Lobby':match.value.state==='Wartend'?'Warten auf Mitspieler':match.value.state==='Abgebrochen'?'Lobby geschlossen':match.value.state==='Beendet'?'Duell beendet':countdown.value?'Start in '+countdown.value+' …':me.value?.finishedAt?'Dein Ziel ist erreicht':'Duell läuft'),
   result=computed(()=>match.value?.winner==null?'':match.value?.winner===match.value?.you?'Du hast gewonnen!':opponent.value?.name+' gewinnt!'),
   elapsed=computed(()=>match.value?.startsAt?format((me.value?.finishedAt||match.value.endedAt||serverTime.value)-match.value.startsAt):'00:00'),
   opponentElapsed=computed(()=>match.value?.startsAt?format((opponent.value?.finishedAt||match.value.endedAt||serverTime.value)-match.value.startsAt):'00:00');
  const stopStream=()=>{stream?.close();stream=null;};
  function destroyScene(){sceneEpoch++;scene?.dispose();scene=null;rendered=null;if(stage.value)stage.value.replaceChildren();}
  async function renderOwn(){
   if(disposed||!me.value||busy.value)return;
   await nextTick();if(disposed||!stage.value||!me.value||busy.value)return;
   if(!scene){scene=createScene(stage.value,f=>selected.value=f);}
   if(rendered!==me.value.facelets){rendered=me.value.facelets;scene.render(rendered);}
  }
  function applySnapshot(m){
   if(disposed||!m?.players||match.value&&m.code===match.value.code&&m.revision<match.value.revision)return;
   if(match.value&&m.code!==match.value.code)destroyScene();
   match.value=m;offset.value=m.serverNow-Date.now();if(!demo.value)saveCode(m.code);
   if(terminal(m)){stopStream();if(botTimer){clearInterval(botTimer);botTimer=null;}}
   renderOwn();
  }
  function openStream(room){
   stopStream();if(disposed||demo.value||terminal(match.value))return;
   network.value='Verbindung wird aufgebaut …';
   const es=new EventSource('/api/v1/duel/events?code='+encodeURIComponent(room));stream=es;
   es.onopen=()=>{if(stream===es)network.value='Live verbunden';};
   es.addEventListener('snapshot',e=>{if(stream===es){try{applySnapshot(JSON.parse(e.data));}catch{notice.value='Live-Update konnte nicht gelesen werden.';}}});
   es.addEventListener('clock',e=>{if(stream===es){try{offset.value=JSON.parse(e.data).serverNow-Date.now();}catch{}}});
   es.addEventListener('sessionEnded',()=>{if(stream===es){stopStream();network.value='Sitzung abgelaufen';notice.value='Bitte melde dich erneut an.';}});
   es.addEventListener('unavailable',()=>{if(stream===es)network.value='Live-Verbindung wird wiederhergestellt …';});
   es.onerror=()=>{if(stream===es)network.value='Live-Verbindung wird wiederhergestellt …';};
  }
  async function enter(kind){
   if(busy.value||!props.account)return;busy.value=true;notice.value='';demo.value=false;stopStream();
   try{const m=kind==='resume'?await api('duel/state?code='+encodeURIComponent(normalCode(code.value))):await api('duel/'+kind,kind==='create'?{difficulty:Number(difficulty.value),lesson:lesson.value||null}:{code:normalCode(code.value)});
    applySnapshot(m);openStream(m.code);code.value=m.code;
   }catch(e){notice.value=errorText(e);if(kind==='resume')saveCode('');}finally{busy.value=false;renderOwn();}
  }
  function freshDemo(){
   stopStream();destroyScene();demo.value=true;notice.value='';network.value='Lokale Demo · Trainingsbot';
   if(botTimer)clearInterval(botTimer);
   const length=Number(difficulty.value),id=lesson.value||null;
   let seq,solution;if(id){const vs=variantsFor(id),ex=createExercise(id,vs[Math.floor(Math.random()*vs.length)]);seq=ex.startSeq;solution=ex.moves;}else{seq=scramble(length);while(stateFromMoves(seq)===SOLVED)seq=scramble(length);solution=inverseSeq(seq);}
   const facelets=stateFromMoves(seq),t=Date.now();
   const participant=name=>({name,facelets,moves:0,finishedAt:null,forfeited:false,...duelStats(facelets,id)});
   match.value={code:'DEMO',state:'Aktiv',revision:0,you:0,startsAt:t+4000,expiresAt:t+30*60*1000,endedAt:null,endReason:null,winner:null,serverNow:t,lesson:id,scramble:id?[]:seq,players:[participant(props.account?.displayName||'Du'),participant('Trainingsbot')]};
   offset.value=0;botMoves=[...solution];renderOwn();
   botTimer=setInterval(()=>{if(!match.value||terminal(match.value)||Date.now()<match.value.startsAt||!botMoves.length)return;demoMove(1,botMoves.shift());},2300);
  }
  function demoMove(i,move){
   const m=JSON.parse(JSON.stringify(match.value)),s=m.players[i];if(s.finishedAt||terminal(m))return;
   s.facelets=applyMove(s.facelets,move);s.moves++;Object.assign(s,duelStats(s.facelets,m.lesson));m.revision++;m.serverNow=Date.now();
   if(s.solved){s.finishedAt=m.serverNow;if(m.winner===null)m.winner=i;if(m.players.every(s=>s.finishedAt||s.forfeited)){m.state='Beendet';m.endedAt=m.serverNow;m.endReason='Gelöst';}}
   applySnapshot(m);
  }
  async function turn(move){
   if(!canTurn.value||!me.value)return;
   busy.value=true;selected.value=move[0];notice.value='';const before=me.value.facelets,epoch=sceneEpoch,expected=applyMove(before,move);
   try{
    if(demo.value)demoMove(0,move);
    else{const m=await api('duel/turn',{code:match.value.code,seq:me.value.moves,actionId:crypto.randomUUID(),move});applySnapshot(m);}
    if(scene&&rendered===before&&me.value?.facelets===expected&&epoch===sceneEpoch)await scene.turn(move,180);
   }catch(e){notice.value=errorText(e);if(!demo.value&&match.value){try{applySnapshot(await api('duel/state?code='+encodeURIComponent(match.value.code)));}catch{}}}
   finally{busy.value=false;if(scene&&epoch===sceneEpoch&&me.value){rendered=me.value.facelets;scene.render(rendered);}renderOwn();}
  }
  function clear(){stopStream();if(botTimer)clearInterval(botTimer);botTimer=null;destroyScene();match.value=null;demo.value=false;confirmLeave.value=false;notice.value='';network.value='';saveCode('');}
  async function leave(){
   if(busy.value)return;confirmLeave.value=false;if(!match.value)return;
   if(terminal(match.value)){clear();return;}
   if(demo.value){clear();return;}
   busy.value=true;
   try{applySnapshot(await api('duel/leave',{code:match.value.code}));}
   catch(e){notice.value=errorText(e);}finally{busy.value=false;renderOwn();}
  }
  async function copyCode(){if(!match.value)return;try{await navigator.clipboard.writeText(match.value.code);notice.value='Einladungscode kopiert.';}catch{notice.value='Einladungscode: '+match.value.code;}}
  function keyboard(e){if(props.modalOpen||!canTurn.value||['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName)||e.ctrlKey||e.altKey||e.metaKey)return;const f=e.key.toUpperCase();if(faces.includes(f)){e.preventDefault();turn(f+(e.shiftKey?"'":""));}}
  onMounted(()=>{clockTimer=setInterval(()=>{now.value=Date.now();if(demo.value&&match.value&&!terminal(match.value)&&now.value>=match.value.expiresAt){const m={...match.value,state:'Beendet',endReason:'Zeitlimit',endedAt:now.value,revision:match.value.revision+1};applySnapshot(m);}},150);window.addEventListener('keydown',keyboard);if(props.account&&readCode()){code.value=readCode();enter('resume');}});
  watch(()=>props.account,(a,old)=>{if(!a&&old&&!demo.value){stopStream();destroyScene();match.value=null;network.value='';}else if(a&&!old&&!match.value&&readCode()){code.value=readCode();enter('resume');}});
  onUnmounted(()=>{disposed=true;clearInterval(clockTimer);if(botTimer)clearInterval(botTimer);stopStream();destroyScene();window.removeEventListener('keydown',keyboard);});
  return {lesson,learningDuelLessons,lessonById,preview,stage,match,busy,notice,network,difficulty,code,demo,me,opponent,countdown,canTurn,status,result,elapsed,opponentElapsed,confirmLeave,faces,colors,names,netFaces,selected,terminal,enter,freshDemo,turn,clear,leave,copyCode,resetView:()=>scene?.resetView()};
 },
 template:`
 <main class="duel-page">
  <div class="duel-heading"><div><div class="kicker"><span class="live-dot"></span> CUBE ARENA</div><h1>Das Würfel-Duell</h1><p>Gleicher Würfel. Gleiche Startzeit. Wer erreicht das Ziel zuerst?</p></div><button class="btn outline" @click="$emit('academy')">Zur Academy</button></div><WhyMode mode="duel" v-if="!match"/>
  <div v-if="!match" class="duel-lobby-grid">
   <section class="panel duel-lobby-card"><h2>Duell erstellen</h2><p>Wähle die Mischung und teile deinen Einladungscode mit einem Mitspieler.</p><label>Duellziel<select v-model="lesson"><option value="">Ganzer Würfel</option><option v-for="l in learningDuelLessons" :key="l.id" :value="l.id">{{l.title}}</option></select></label><p v-if="lesson" class="muted">{{lessonById(lesson).goal}} · ohne Wertung</p><label v-else>Schwierigkeit<select v-model="difficulty"><option value="5">Einfach · 5 Züge</option><option value="12">Normal · 12 Züge</option><option value="25">Schwer · 25 Züge</option></select></label><button class="btn primary full" :disabled="busy||!account" @click="enter('create')">Lobby erstellen</button></section>
   <section class="panel duel-lobby-card"><h2>Duell beitreten</h2><p>Gib den achtstelligen Einladungscode deines Mitspielers ein.</p><label>Einladungscode<input v-model.trim="code" maxlength="8" autocomplete="off" placeholder="ABCD2345" @keyup.enter="enter('join')"></label><button class="btn primary full" :disabled="busy||!account||code.length!==8" @click="enter('join')">Beitreten</button></section>
   <section v-if="!account" class="panel duel-demo-card"><div><h2>{{preview?'Spielbare Vorschau':'Noch kein Konto?'}}</h2><p>{{preview?'Online-Duelle benötigen deinen selbst gehosteten Node.js-Server mit objyDB. Hier kannst du den Ablauf gegen einen lokalen Trainingsbot testen.':'Für echte Duelle mit Freunden ist eine Anmeldung erforderlich. Alternativ kannst du gegen einen Trainingsbot üben.'}}</p></div><button v-if="accountEnabled" class="btn primary" @click="$emit('login')">Anmelden</button><button class="btn outline" @click="freshDemo">Demo gegen Trainingsbot</button></section>
   <section v-else class="panel duel-demo-card"><div><h2>Erst trainieren?</h2><p>Spiele ohne Wertung gegen einen lokalen Trainingsbot.</p></div><button class="btn outline" @click="freshDemo">Trainingsduell</button></section>
  </div>
  <template v-else>
   <div class="duel-status panel"><div><span class="eyebrow">{{demo?'DEMO · KEIN ONLINE-SPIEL':'LIVE-DUELL'}}</span><h2>{{status}}</h2><p v-if="network">{{network}}</p></div><div v-if="!demo" class="room-code"><span>Einladungscode</span><strong>{{match.code}}</strong><button class="text-btn" @click="copyCode">Kopieren</button></div><div v-if="result" class="duel-result">{{result}}</div><div v-else-if="terminal(match)&&match.endReason" class="duel-result">{{match.endReason}}</div><button v-if="terminal(match)" class="btn outline" @click="clear">Neue Lobby</button><button v-else-if="!me.finishedAt" class="btn subtle" :disabled="busy" @click="confirmLeave=true">{{match.state==='Wartend'?'Lobby schließen':'Aufgeben'}}</button></div>
   <div v-if="confirmLeave" class="duel-confirm panel"><span>{{match.state==='Wartend'?'Lobby wirklich schließen?':'Duell wirklich aufgeben?'}}</span><button class="btn outline" @click="confirmLeave=false">Abbrechen</button><button class="btn primary" @click="leave">Bestätigen</button></div>
   <div class="duel-scramble"><template v-if="match.lesson"><span>Lern-Duell · {{lessonById(match.lesson).title}}</span><div>{{lessonById(match.lesson).goal}}</div></template><template v-else><span>Gemeinsame Mischung</span><div>{{match.scramble.join(' ')}}</div></template></div>
   <div class="duel-arena-grid">
    <section class="panel duel-player own-player"><div class="duel-player-head"><div><span class="eyebrow">DEIN WÜRFEL</span><h2>{{me.name}}</h2></div><strong>{{elapsed}}</strong></div>
      <div class="duel-meter"><div><strong>{{me.correct}} / {{me.total}} Zielsteine richtig</strong><span>{{me.moves}} Züge</span></div><div class="progress-bar"><div :style="{width:Math.round(me.correct/me.total*100)+'%'}"></div></div></div>
      <div class="duel-stage-wrap dock-cube"><div class="stage duel-stage" ref="stage"></div><div v-if="countdown" class="duel-countdown">{{countdown}}</div><div v-else-if="match.state==='Wartend'" class="duel-waiting">Warte auf deinen Mitspieler …</div></div>
      <div class="control-heading"><h3>Ebenen drehen</h3><button class="btn subtle" @click="resetView">Ansicht zurücksetzen</button></div>
      <TurnDock v-if="!terminal(match)&&!me?.finishedAt&&!me?.forfeited" :disabled="!canTurn" note="Wähle eine Drehung" @turn="turn"/><div class="face-grid dock-alt"><div v-for="f in faces" :key="f" class="face" :class="{selected:selected===f}"><div class="face-label"><i :style="{background:colors[f]}"></i><strong>{{f}}</strong><span>{{names[f]}}</span></div><div class="turn-buttons"><button v-for="s in ['',&quot;'&quot;,'2']" :key="s" :disabled="!canTurn" @click="turn(f+s)" :aria-label="names[f]+(s==='2'?' 180 Grad':s===''?' im Uhrzeigersinn':' gegen den Uhrzeigersinn')">{{s==='2'?'2×':s===''?'↻':'↺'}}</button></div></div></div>
      <p class="keyboard">Tastatur U R F D L B · Shift für Gegenrichtung. Im Duell gibt es keine Lösungshinweise.</p>
     </section>
     <section class="panel duel-player opponent-player"><div class="duel-player-head"><div><span class="eyebrow">{{demo?'TRAININGSPARTNER':'LIVE-GEGNER'}}</span><h2>{{opponent?.name||'Freier Platz'}}</h2></div><strong>{{opponentElapsed}}</strong></div>
      <template v-if="opponent"><div class="duel-meter"><div><strong>{{opponent.correct}} / {{opponent.total}} Zielsteine richtig</strong><span>{{opponent.moves}} Züge</span></div><div class="progress-bar"><div :style="{width:Math.round(opponent.correct/opponent.total*100)+'%'}"></div></div></div><div class="opponent-net"><div class="cube-net duel-net" aria-label="Live-Würfel des Gegners"><div v-for="nf in netFaces" :key="nf.f" class="net-face" :style="{gridColumn:(nf.slot%4)+1,gridRow:Math.floor(nf.slot/4)+1}"><i v-for="n in 9" :key="n" :style="{background:colors[opponent.facelets[nf.index*9+n-1]]}"></i></div></div></div><div class="duel-stat-grid"><div><strong>{{opponent.faces}} / 6</strong><span>Gelöste Seiten</span></div><div><strong>{{Math.round(opponent.correct/opponent.total*100)}}%</strong><span>Richtige Steine</span></div></div><p v-if="opponent.finishedAt" class="duel-finish">✓ Ziel erreicht</p><p v-else-if="opponent.forfeited" class="duel-finish">Duell aufgegeben</p></template>
      <div v-else class="duel-empty"><div class="duel-empty-icon">◇</div><h3>Mitspieler einladen</h3><p>Teile den Code <strong>{{match.code}}</strong>. Sobald er beitritt, startet ein gemeinsamer Countdown.</p></div>
      <p class="duel-legend">Fortschritt = erreichte Teilziele der gewählten Technik bzw. richtig platzierte und ausgerichtete Steine. Er darf während einer Zugfolge vorübergehend sinken.</p>
     </section>
   </div>
  </template>
  <div v-if="notice" class="feedback" aria-live="polite">{{notice}}</div>
 </main>`
};
