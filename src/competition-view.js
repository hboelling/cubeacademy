import {ref,computed,watch,onMounted,onUnmounted,nextTick} from 'vue';
import {createScene} from './create-scene.js';
import {faces,colors,names,applyMove} from './cube-rules.js';
import {formatTime,leagueFor,leagueLevels} from './competition-rules.js';
import {CompetitionDemo} from './competition-demo.js';
import {api,errorText} from './api-client.js';
export const CompetitionView={
 props:{account:Object,accountEnabled:Boolean,modalOpen:Boolean},emits:['login','academy'],
 setup(props){
  const dashboard=ref(null),activeKind=ref(null),event=ref(null),stage=ref(null),busy=ref(false),loading=ref(false),notice=ref(''),now=ref(Date.now()),offset=ref(0),table=ref('season'),leagueFilter=ref(''),previous=ref(false),confirmLeave=ref(false),confirmReset=ref(false),selected=ref('R');
  const local=new CompetitionDemo(localStorage);
  let scene,rendered,timer,poll,disposed=false,epoch=0;
  const demo=computed(()=>!props.account),serverTime=computed(()=>now.value+offset.value);
  const own=computed(()=>dashboard.value?.season.own),league=computed(()=>leagueFor(own.value?.points||0));
  const run=computed(()=>event.value?.run);
  const activeState=computed(()=>run.value?.state==='Aktiv'&&serverTime.value>=run.value?.roundExpiresAt?'Abgelaufen':run.value?.state||'Nicht gestartet');
  const countdown=computed(()=>activeState.value==='Aktiv'?Math.max(0,Math.ceil((run.value.startsAt-serverTime.value)/1000)):0);
  const canTurn=computed(()=>activeState.value==='Aktiv'&&!countdown.value&&!busy.value);
  const roundTime=computed(()=>{if(!run.value)return null;if(run.value.state==='Aktiv')return Math.max(0,Math.min(serverTime.value,run.value.roundExpiresAt)-run.value.startsAt);return run.value.rounds.at(-1)?.durationMs??null;});
  const ranked=computed(()=>table.value==='daily'?dashboard.value?.daily.standings:table.value==='tournament'?(previous.value?dashboard.value?.seasonTournament:dashboard.value?.tournament.standings):leagueFilter.value?dashboard.value?.season.leagues[leagueFilter.value]:dashboard.value?.season);
  const shownRows=computed(()=>{const r=ranked.value;if(!r)return [];let rows=[...r.rows];if(r.own&&!rows.some(x=>x.isYou))rows.push(r.own);return table.value==='season'&&leagueFilter.value?rows.filter(x=>x.league===leagueFilter.value):rows;});
  const displayDate=ms=>new Date(ms).toLocaleString('de-DE',{timeZone:'Europe/Berlin',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+' Uhr';
  const displayDay=ms=>new Date(ms).toLocaleDateString('de-DE',{timeZone:'Europe/Berlin',day:'2-digit',month:'2-digit'});
  const noticeError=e=>notice.value=errorText(e);
  function setOffset(t){offset.value=t-Date.now();}
  function destroyScene(){scene?.dispose();scene=null;rendered=null;if(stage.value)stage.value.replaceChildren();}
  async function renderOwn(){
   if(disposed||busy.value||!run.value?.facelets)return;
   await nextTick();if(disposed||!stage.value||!run.value?.facelets||busy.value)return;
   if(!scene){scene=createScene(stage.value,f=>selected.value=f);}
   if(rendered!==run.value.facelets){rendered=run.value.facelets;scene.render(rendered);}
  }
  function applyEvent(e){
   if(event.value&&e.id===event.value.id&&e.revision<event.value.revision)return;
   event.value=e;setOffset(e.serverNow);if(dashboard.value)dashboard.value={...dashboard.value,[e.kind]:e};renderOwn();
  }
  async function refresh(){
   if(loading.value||busy.value||disposed)return;loading.value=true;const e=epoch;
   try{const data=demo.value?local.overview(previous.value):await api('competition/overview'+(previous.value?'?previous=1':''));
    if(e!==epoch||disposed)return;if(activeKind.value&&event.value&&data[activeKind.value].id===event.value.id&&data[activeKind.value].revision<event.value.revision)data[activeKind.value]=event.value;dashboard.value=data;setOffset(data.serverNow);
    if(activeKind.value){
     const current=data[activeKind.value];if(event.value&&current.id!==event.value.id){notice.value='Ein neuer Wettbewerbszeitraum hat begonnen.';back();return;}
     applyEvent(current);
    }
   }catch(err){if(!disposed&&e===epoch)noticeError(err);}finally{loading.value=false;}
  }
  async function selectEvent(kind){if(!dashboard.value||busy.value)return;notice.value='';activeKind.value=kind;event.value=dashboard.value[kind];await renderOwn();refresh();}
  function back(){destroyScene();activeKind.value=null;event.value=null;confirmLeave.value=false;refresh();}
  async function action(kind,payload={}){
   if(!event.value||busy.value)return null;busy.value=true;notice.value='';const e=epoch;
   const input={kind:event.value.kind,eventId:event.value.id,...payload};
   try{
    const next=demo.value?local.action(kind,input):await api('competition/'+kind,input);
    if(disposed||e!==epoch)return null;applyEvent(next);return next;
   }catch(err){if(!disposed&&e===epoch)noticeError(err);return null;}
   finally{busy.value=false;renderOwn();}
  }
  async function startRound(){
   if(!event.value||!['Bereit','Nicht gestartet'].includes(activeState.value)||event.value.registrationClosed&&activeState.value==='Nicht gestartet')return;
   if(confirmLeave.value)confirmLeave.value=false;
   const n=await action('start',{round:run.value?.rounds.length||0});if(!n)refresh();else renderOwn();
  }
  async function turn(move){
   if(!canTurn.value||!run.value)return;
   const before=run.value.facelets,sceneAt=scene,e=epoch;busy.value=true;notice.value='';selected.value=move[0];
   try{
    const input={kind:event.value.kind,eventId:event.value.id,round:run.value.round,seq:run.value.moves,move,actionId:crypto.randomUUID()};
    const next=demo.value?local.action('turn',input):await api('competition/turn',input);
    if(disposed||e!==epoch)return;applyEvent(next);
    if(sceneAt&&sceneAt===scene&&rendered===before&&next.run.facelets===applyMove(before,move))await scene.turn(move,170);
    if(next.run.state==='Beendet')notice.value='Wertung gespeichert! Dein Ergebnis zählt für die Rangliste.';
    else if(next.run.state==='Bereit')notice.value='Runde geschafft! Starte die nächste, wenn du bereit bist.';
   }catch(err){if(!disposed&&e===epoch)noticeError(err);}
   finally{busy.value=false;renderOwn();if(run.value?.state==='Beendet'||notice.value)refresh();}
  }
  async function leave(){confirmLeave.value=false;await action('leave');refresh();}
  async function changeWeek(){if(loading.value||busy.value)return;previous.value=!previous.value;await refresh();}
  function resetDemo(){if(!demo.value)return;local.reset();confirmReset.value=false;back();notice.value='Lokale Demo zurückgesetzt.';}
  function key(e){if(props.modalOpen||!canTurn.value||['INPUT','SELECT','TEXTAREA'].includes(e.target?.tagName)||e.ctrlKey||e.altKey||e.metaKey)return;const f=e.key.toUpperCase();if(faces.includes(f)){e.preventDefault();turn(f+(e.shiftKey?"'":""));}}
  watch(()=>props.account,()=>{epoch++;loading.value=false;busy.value=false;dashboard.value=null;back();});
  onMounted(()=>{refresh();timer=setInterval(()=>now.value=Date.now(),80);poll=setInterval(()=>{if(!busy.value&&!disposed)refresh();},15000);window.addEventListener('keydown',key);});
  onUnmounted(()=>{disposed=true;epoch++;clearInterval(timer);clearInterval(poll);destroyScene();window.removeEventListener('keydown',key);});
  return {dashboard,activeKind,event,run,activeState,countdown,canTurn,roundTime,busy,loading,notice,stage,table,leagueFilter,shownRows,ranked,league,own,demo,previous,confirmLeave,confirmReset,faces,colors,names,selected,leagueLevels,formatTime,displayDate,displayDay,refresh,selectEvent,back,startRound,turn,leave,changeWeek,resetDemo,resetView:()=>scene?.resetView()};
 },
 template:`
 <main class="competition-page">
  <header class="competition-heading"><div><div class="kicker"><span class="live-dot"></span> CUBE ARENA · WETTKAMPF</div><h1>{{activeKind?event?.name:'Wettkampf & Ligen'}}</h1><p v-if="!activeKind">Trainiere dein Können. Miss dich mit anderen. Steige in deiner Liga auf.</p><p v-else>Ein Startzustand pro Runde für alle. Keine Lösungshinweise, keine Wiederholung der Wertungsrunde.</p></div><button class="btn outline" @click="activeKind?back():$emit('academy')" :disabled="busy">{{activeKind?'Zur Wettkampf-Übersicht':'Zur Academy'}}</button></header><WhyMode mode="competition" v-if="!activeKind"/>
  <div v-if="demo" class="competition-demo panel"><div><strong>Spielbare Demo · keine Online-Wertung</strong><p>Lokale Spielstände, vereinfachte Mischungen und drei ausdrücklich fiktive Vergleichsergebnisse. Echte Ranglisten und Rekorde benötigen Anmeldung und objyDB.</p></div><button v-if="accountEnabled" class="btn primary" @click="$emit('login')">Anmelden</button><button v-else-if="!activeKind" class="btn outline" @click="confirmReset=!confirmReset">Demo zurücksetzen</button></div>
  <div v-if="confirmReset&&!activeKind" class="duel-confirm panel"><span>Nur deine lokalen Wettkampf-Demodaten löschen?</span><button class="btn outline" @click="confirmReset=false">Abbrechen</button><button class="btn primary" @click="resetDemo">Demo zurücksetzen</button></div>
  <p v-if="notice" class="competition-notice" role="status">{{notice}}</p>
  <div v-if="!dashboard" class="panel competition-loading"><h2>{{loading?'Wettbewerbe werden geladen …':'Wettkämpfe derzeit nicht verfügbar'}}</h2><button class="btn outline" :disabled="loading" @click="refresh">Neu laden</button></div>
  <template v-else-if="!activeKind">
   <div class="competition-overview">
    <section class="panel league-card"><div class="league-emblem" :class="'league-'+league.name.toLowerCase()"><span>♜</span></div><div><span class="eyebrow">{{previous?'VORHERIGE LIGAWOCHE':'DEINE LIGA'}}</span><h2>{{league.name}}</h2><p>{{own?.points||0}} Ligapunkte · {{own?'Liga-Platz '+own.leagueRank+' · Gesamt '+own.rank:'Noch ohne Platzierung'}}</p></div><div class="league-progress"><div class="progress-label"><span>{{league.next?'Nächste Liga':'Höchste Liga'}}</span><strong>{{league.next?league.next+' LP':'Meister'}}</strong></div><div class="progress-bar"><div :style="{width:(league.next?Math.min(100,(own?.points||0)/league.next*100):100)+'%'}"></div></div><small v-if="league.next">Noch {{Math.max(0,league.next-(own?.points||0))}} LP bis zum Aufstieg</small><div class="league-steps"><span v-for="l in leagueLevels" :key="l.name" :class="{reached:(own?.points||0)>=l.min}">{{l.name}}</span></div></div></section>
    <section class="panel season-card"><div class="section-top"><span class="eyebrow">LIGAWOCHE</span><button class="text-btn" :disabled="loading" @click="changeWeek">{{previous?'Aktuelle Woche':'Vorwoche ansehen'}}</button></div><h2>{{displayDate(dashboard.weekStart)}} – {{displayDate(dashboard.weekEnd)}}</h2><p>Tag und Saison wechseln nach UTC. Zeiten werden für Berlin angezeigt.</p><p><strong>{{dashboard.season.count}}</strong> {{demo?'Demo-Platzierungen':'platzierte Spieler'}}</p></section>
   </div>
   <div class="competition-events">
    <section v-for="kind in ['daily','tournament']" :key="kind" class="panel challenge-card" :class="kind">
     <div class="challenge-head"><div class="challenge-icon">{{kind==='daily'?'◉':'♛'}}</div><div><span class="eyebrow">{{kind==='daily'?'JEDEN TAG NEU':'WOCHEN-TURNIER'}}</span><h2>{{dashboard[kind].name}}</h2></div><span class="competition-tag">{{dashboard[kind].run?.state||'Offen'}}</span></div>
     <p>{{kind==='daily'?'Löse heute denselben Würfel wie alle anderen Teilnehmer.':'Drei aufeinanderfolgende Runden. Die Gesamtzeit entscheidet über deine Platzierung.'}}</p>
     <div class="challenge-details"><div><small>Runden</small><strong>{{kind==='daily'?'1':'3'}}</strong></div><div><small>Mischzüge{{demo?' · Demo':''}}</small><strong>{{kind==='daily'?(demo?'3':'5'):(demo?'3 / 4 / 5':'5 / 12 / 25')}}</strong></div><div><small>Wertung</small><strong>{{kind==='daily'?'100–150':'300–450'}} LP</strong></div></div>
     <p class="muted">Endet {{displayDate(dashboard[kind].endsAt)}} · {{dashboard[kind].participants}} {{demo?'Demo-Einträge':'Teilnehmer'}}</p>
     <button class="btn primary full" @click="selectEvent(kind)">{{dashboard[kind].run?'Runde ansehen / fortsetzen':'Wettbewerb ansehen'}}</button>
    </section>
   </div>
   <div class="competition-bottom">
    <section class="panel leaderboard"><div class="section-top"><h2>Ranglisten</h2><button class="text-btn" :disabled="loading" @click="refresh">Aktualisieren</button></div>
      <div class="ranking-tabs"><button v-for="t in [{id:'season',label:'Liga'},{id:'daily',label:'Heute'},{id:'tournament',label:'Wochen-Cup'}]" :key="t.id" :class="{active:table===t.id}" @click="table=t.id;leagueFilter=''">{{t.label}}</button></div>
      <label v-if="table==='season'" class="league-filter">Liga filtern <select v-model="leagueFilter"><option value="">Alle Ligen</option><option v-for="l in leagueLevels" :key="l.name">{{l.name}}</option></select></label>
      <p class="muted">{{table==='season'?(previous?'Abgeschlossene Ligawoche':'Vorläufige Ligawertung'):table==='tournament'&&previous?'Abgeschlossener Cup der Vorwoche':'Schnellste vollständig gelöste Runden'}}{{demo?' · Beispielspieler sind fiktiv':''}}</p>
      <div v-if="shownRows.length" class="rank-table-wrap"><table class="rank-table"><thead><tr><th>{{table==='season'&&leagueFilter?'Liga-Platz':'Platz'}}</th><th>Spieler</th><th>{{table==='season'?'Liga':'Zeit'}}</th><th>{{table==='season'?'Punkte':'Züge'}}</th></tr></thead><tbody><tr v-for="(r,i) in shownRows" :key="i" :class="{own:r.isYou}"><td><span :class="(table==='season'&&leagueFilter?r.leagueRank:r.rank)<=3?'podium':''">{{table==='season'&&leagueFilter?r.leagueRank:r.rank}}</span></td><td>{{r.name}}<small v-if="r.isYou"> · Du</small></td><td>{{table==='season'?r.league:formatTime(r.durationMs)}}</td><td><strong>{{table==='season'?r.points+' LP':r.moves}}</strong></td></tr></tbody></table></div><div v-else class="competition-empty">Noch keine Ergebnisse in dieser Auswahl. Beende eine Wertungsrunde, um auf der Rangliste zu erscheinen.</div>
      <p v-if="!demo" class="muted">Andere Spieler erscheinen nur mit ausdrücklicher Freigabe. Deine eigene Wertung bleibt sichtbar.</p><p class="muted">Pro Rangliste bis zu 50 Plätze plus dein eigener Platz. Tageswertung: Zeit, dann Züge. Liga: Punkte, Cups, dann Gesamtzeit. Gleiche Werte teilen sich den Rang.</p>
    </section>
    <section class="panel records-card"><h2>Persönliche Rekorde</h2><p class="muted">{{demo?'Nur auf diesem Gerät · Demorekorde':'Deine Allzeit-Bestwerte aus absolvierten Wertungsrunden.'}}</p><div v-for="kind in ['daily','tournament']" :key="kind" class="record-row"><span class="eyebrow">{{kind==='daily'?'TAGESHERAUSFORDERUNG':'WOCHEN-CUP'}}</span><div class="record-values"><div><small>Bestzeit</small><strong>{{formatTime(dashboard.records[kind]?.time?.durationMs)}}</strong><span v-if="dashboard.records[kind]?.time">{{displayDay(dashboard.records[kind].time.finishedAt)}}</span></div><div><small>Wenigste Züge</small><strong>{{dashboard.records[kind]?.moves?.moves??'—'}}</strong><span v-if="dashboard.records[kind]?.moves">{{displayDay(dashboard.records[kind].moves.finishedAt)}}</span></div></div></div>
     <div class="points-info"><strong>So entstehen Ligapunkte</strong><p>100 LP pro Tagesabschluss, 300 LP pro abgeschlossenem Cup. Rang 1/2/3 bringt +50/30/10 LP (im Cup dreifach). Die Punkte werden aus der aktuellen Rangliste berechnet und können sich bis zum Ende ändern.</p><p>Bronze ab 0 · Silber ab 200 · Gold ab 400 · Meister ab 700 LP. Jede Woche beginnt die Liga-Wertung neu. Lern-XP bleiben getrennt.</p></div>
    </section>
   </div>
  </template>
  <template v-else-if="event">
   <div class="panel competition-event-status"><div><span class="eyebrow">{{event.kind==='daily'?'TAGESHERAUSFORDERUNG':'WOCHEN-CUP'}} · {{activeState}}</span><h2>{{activeState==='Aktiv'?(countdown?'Start in '+countdown+' …':'Löse den Würfel!'):activeState==='Bereit'?'Nächste Runde bereit':activeState==='Beendet'?'Wertung abgeschlossen!':activeState==='Nicht gestartet'?'Bereit für deine Wertungsrunde':activeState}}</h2><p>Runde {{Math.min((run?.rounds.length||0)+1,event.roundCount)}} / {{event.roundCount}} · Ende {{displayDate(event.endsAt)}}</p></div><div class="event-rounds"><span v-for="n in event.roundCount" :key="n" :class="{done:n<=(run?.rounds.length||0),current:n===(run?.rounds.length||0)+1}">{{n<=(run?.rounds.length||0)?'✓':n}}</span></div><button v-if="['Aktiv','Bereit'].includes(activeState)" class="btn subtle" :disabled="busy" @click="confirmLeave=true">Aufgeben</button></div>
   <div v-if="confirmLeave" class="duel-confirm panel"><span>Wertungsrunde aufgeben? Dieser Versuch kann nicht erneut gestartet werden.</span><button class="btn outline" @click="confirmLeave=false">Abbrechen</button><button class="btn primary" :disabled="busy" @click="leave">Aufgeben</button></div>
   <div class="competition-play">
    <section class="panel competition-board">
     <div v-if="run?.facelets" class="player-status"><div><span class="eyebrow">DEIN WÜRFEL</span><h2>{{run.correct}} / 20 Steine richtig</h2></div><strong>{{formatTime(roundTime)}}</strong></div>
     <div v-if="run?.facelets" class="duel-stage-wrap dock-cube"><div class="stage competition-stage" ref="stage" aria-label="Interaktiver Wettkampf-Würfel"></div><div v-if="countdown" class="duel-countdown">{{countdown}}</div></div>
     <div v-else class="competition-ready"><div class="challenge-icon large">{{event.kind==='daily'?'◉':'♛'}}</div><h2>Dein Startwürfel wartet</h2><p>Die Mischung wird erst zum Countdown sichtbar. Mit dem Start beginnt dein einmaliger Wertungsversuch.</p></div>
     <div v-if="['Nicht gestartet','Bereit'].includes(activeState)" class="competition-start"><p v-if="event.registrationClosed && activeState==='Nicht gestartet'">Die Anmeldung ist geschlossen.</p><button class="btn primary full" :disabled="busy || (event.registrationClosed && activeState==='Nicht gestartet')" @click="startRound">{{activeState==='Bereit'?'Nächste Runde starten':'Wertungsrunde starten'}}</button><p class="muted">3 Sekunden Countdown. Maximal 20 Minuten je Runde, begrenzt durch das Wettbewerbsende. Pausen zwischen Cup-Runden werden nicht gewertet.</p></div>
     <div v-if="activeState==='Aktiv'" class="competition-controls"><div class="control-heading"><h3>Ebenen drehen · {{run.moves}} Züge</h3><button class="btn subtle" @click="resetView">Ansicht zurücksetzen</button></div><TurnDock :disabled="!canTurn" :note="run.moves+' Züge'" @turn="turn"/><div class="face-grid dock-alt"><div v-for="f in faces" :key="f" class="face" :class="{selected:selected===f}"><div class="face-label"><i :style="{background:colors[f]}"></i><strong>{{f}}</strong><span>{{names[f]}}</span></div><div class="turn-buttons"><button v-for="s in ['',&quot;'&quot;,'2']" :key="s" :disabled="!canTurn" @click="turn(f+s)" :aria-label="names[f]+(s==='2'?' 180 Grad':s===''?' im Uhrzeigersinn':' gegen den Uhrzeigersinn')">{{s==='2'?'2×':s===''?'↻':'↺'}}</button></div></div></div><p class="keyboard">U R F D L B · Shift für Gegenrichtung. Keine Rückgängig-Funktion.</p></div>
     <div v-if="activeState==='Beendet'" class="competition-result"><h2>✓ Geschafft!</h2><p>Gesamtzeit <strong>{{formatTime(run.result.durationMs)}}</strong> · {{run.result.moves}} Züge</p><p v-if="event.standings.own">Aktuelle Platzierung: <strong>Platz {{event.standings.own.rank}}</strong></p><button class="btn primary full" @click="back">Ranglisten &amp; Rekorde ansehen</button></div>
     <div v-if="['Aufgegeben','Abgelaufen'].includes(activeState)" class="competition-result"><h2>Versuch beendet</h2><p>Ein neuer Wertungsversuch ist erst im nächsten Wettbewerbszeitraum möglich.</p><button class="btn outline full" @click="back">Zur Übersicht</button></div>
    </section>
    <aside class="panel competition-round-panel"><h2>{{event.kind==='tournament'?'Deine Cup-Runden':'Dein Ergebnis'}}</h2><div class="round-list"><div v-for="n in event.roundCount" :key="n" :class="{done:n<=(run?.rounds.length||0)}"><span>Runde {{n}}</span><strong>{{formatTime(run?.rounds[n-1]?.durationMs)}}</strong><small>{{run?.rounds[n-1]?run.rounds[n-1].moves+' Züge':'Noch offen'}}</small></div></div><h3>Aktuelle Spitze</h3><div v-if="event.standings.rows.length" class="mini-ranks"><div v-for="r in event.standings.rows.slice(0,5)" :key="r.rank+r.name"><strong>{{r.rank}}. {{r.name}}</strong><span>{{formatTime(r.durationMs)}}</span></div></div><p v-else class="muted">Noch kein Spieler hat den Wettbewerb beendet.</p><p class="muted">Die Wertung basiert ausschließlich auf vollständig gelösten Würfeln. Die Rangliste wird alle 15 Sekunden aktualisiert.</p><p class="muted">Beim Verlassen der Seite läuft die Zeit einer begonnenen Runde weiter. Du kannst dieselbe Runde jederzeit wieder öffnen.</p></aside>
   </div>
  </template>
 </main>`
};
