import {createApp,computed,onMounted,onUnmounted,ref} from 'vue';
import {api,errorText} from './api-client.js';
import './admin.css';

const staticDemo=import.meta.env.VITE_STATIC_PREVIEW==='true';
const navItems=[['dashboard','Übersicht','betrieb','▦'],['players','Spieler','konten','♙'],['invites','Einladungen','konten','✉'],['learning','Lernanalyse','lernen','◉'],['events','Wettbewerbe','betrieb','◇'],['audit','Audit-Protokoll','betrieb','≡'],['settings','Einstellungen','betrieb','⚙']];
const date=v=>v?new Date(v).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'}):'–';
const num=v=>typeof v==='number'?v.toLocaleString('de-DE'):'–';
const statusLabel={Aktiv:'Aktiv',Ausstehend:'Ausstehend',Gesperrt:'Gesperrt',LöschungBeantragt:'Löschung beantragt'};
const inviteLabel={...statusLabel,Ausstehend:'Bestätigung offen',Zugelassen:'Noch kein Konto',Eingeladen:'Eingeladen',Abgelaufen:'Abgelaufen'};
const inviteAccountText={Aktiv:'hat schon ein Konto und kann sich mit dem vorhandenen Passwort anmelden. Es wurde keine E-Mail verschickt.',Ausstehend:'hat sich schon registriert, aber die E-Mail-Adresse noch nicht bestätigt. Die Person kann sich auf der Anmeldeseite einen neuen Bestätigungslink schicken lassen.',Gesperrt:'ist zugelassen, das Konto ist aber gesperrt. Gib es unter „Spieler“ frei.'};
const AdminApp={
 setup(){
  const session=ref(null),loading=ref(true),busy=ref(false),error=ref(''),notice=ref(''),tab=ref('dashboard'),data=ref(null),password=ref(''),code=ref(''),now=ref(Date.now()),email=ref(''),filter=ref(''),history=ref(['']),pending=ref(null),inviteEmail=ref(''),inviteDays=ref(7),inviteResult=ref(null),copied=ref('');
  let demoApi,timer,generation=0;
  const nav=computed(()=>navItems.filter(n=>session.value?.roles?.includes(n[2])));
  const title=computed(()=>nav.value.find(n=>n[0]===tab.value)?.[1]||'Administration');
  const remaining=computed(()=>Math.max(0,Math.ceil(((session.value?.expiresAt||0)-now.value)/1000)));
  const unlocked=computed(()=>session.value?.unlocked===true&&remaining.value>0);
  const expiry=computed(()=>Math.floor(remaining.value/60)+':'+String(remaining.value%60).padStart(2,'0'));
  const paged=computed(()=>['players','invites','events','audit'].includes(tab.value));
  const rows=computed(()=>data.value?.rows||[]);
  const mbytes=computed(()=>data.value?.system?Math.round(data.value.system.memoryBytes/1048576):null);
  const canMutate=computed(()=>staticDemo||password.value.length>0);
  function resetSecrets(){password.value='';code.value='';pending.value=null;}
  function invalidate(){generation++;session.value=session.value?{...session.value,unlocked:false}:null;data.value=null;busy.value=false;clearInvite();resetSecrets();}
  function clearInvite(){inviteEmail.value='';inviteResult.value=null;copied.value='';}
  async function request(action,input){
   if(staticDemo){demoApi??=(await import('./admin-demo.js')).createAdminDemo();return demoApi(action,input);}
   return api('admin/'+action,action==='status'?undefined:input||{});
  }
  async function execute(fn){
   if(busy.value)return;const token=generation;busy.value=true;error.value='';notice.value='';
   try{await fn(()=>generation===token);}
   catch(e){if(token!==generation)return;if(e.code==='ADMIN_MFA_REQUIRED'||e.code==='LOGIN_REQUIRED'){invalidate();if(e.code==='LOGIN_REQUIRED')session.value=null;}error.value=errorText(e);}
   finally{if(token===generation)busy.value=false;}
  }
  async function refreshStatus(){
   loading.value=true;error.value='';
   try{session.value=await request('status');now.value=Date.now();tab.value=nav.value[0]?.[0]||'dashboard';if(unlocked.value)await load();}
   catch(e){session.value=null;if(e.status===401)error.value='Bitte melde dich zuerst über die Cube Academy an.';else if(e.status===403)error.value='Dieser Zugang ist nicht für das Administration Center berechtigt oder noch nicht konfiguriert.';else error.value=errorText(e);}
   finally{loading.value=false;}
  }
  async function unlock(){
   await execute(async valid=>{try{const result=await request('unlock',{currentPassword:password.value,code:code.value});if(valid()){session.value=result;now.value=Date.now();}}finally{resetSecrets();}});
   if(unlocked.value)await load();
  }
  async function lock(){
   if(busy.value)return;
   await execute(async valid=>{await request('lock',{});if(valid())invalidate();});
  }
  async function load(){
   if(!unlocked.value)return;
   await execute(async valid=>{
    const action=tab.value;
    const input=action==='players'?{email:email.value.trim().toLowerCase(),state:filter.value,cursor:history.value.at(-1)}:action==='invites'?{cursor:history.value.at(-1)}:action==='events'?{kind:filter.value,cursor:history.value.at(-1)}:action==='audit'?{state:filter.value,cursor:history.value.at(-1)}:{};
    const result=await request(action,input);
    if(valid()&&tab.value===action)data.value=result;
   });
  }
  function select(id){
   if(busy.value||!nav.value.some(n=>n[0]===id))return;
   resetSecrets();clearInvite();notice.value='';tab.value=id;data.value=null;filter.value='';email.value='';history.value=[''];load();
  }
  function search(){if(busy.value)return;history.value=[''];load();}
  function next(){if(!data.value?.next||busy.value)return;history.value=[...history.value,data.value.next];load();}
  function prev(){if(history.value.length<2||busy.value)return;history.value=history.value.slice(0,-1);load();}
  function ask(kind,row){resetSecrets();pending.value={kind,row};}
  function askInvite(address){if(busy.value)return;notice.value='';ask('invite',{email:address.trim().toLowerCase(),days:inviteDays.value});}
  async function copyInvite(){
   const field=document.getElementById('invite-text');
   try{await navigator.clipboard.writeText(inviteResult.value.text);copied.value='Text kopiert.';}
   catch{field?.focus();field?.select();copied.value='Der Text ist markiert. Kopiere ihn mit Strg+C.';}
  }
  const pendingText=computed(()=>{
   const p=pending.value;if(!p)return '';
   if(p.kind==='player')return p.row.name+': '+(p.row.state==='Aktiv'?'Konto sperren und Sitzungen widerrufen?':'Konto freigeben?');
   if(p.kind==='revoke')return p.row.name+': Alle Sitzungen widerrufen? Das Konto bleibt aktiv.';
   if(p.kind==='invite')return p.row.email+' einladen? Der Link gilt '+(p.row.days===1?'einen Tag':p.row.days+' Tage')+'.';
   if(p.kind==='uninvite')return p.row.email+': Zugang entziehen? Die Person wird sofort abgemeldet. Konto und Lernstand bleiben gespeichert.';
   if(p.kind==='event')return p.row.name+': '+(p.row.registrationClosed?'Neue Teilnehmer zulassen?':'Neue Teilnehmer vorübergehend ausschließen? Laufende Runden bleiben bestehen.');
   return p.row.registrationPaused?'Neue Registrierungen wieder freigeben?':'Neue Registrierungen pausieren? Bestehende Konten können sich weiterhin anmelden.';
  });
  async function confirmAction(){
   if(!pending.value||!canMutate.value)return;
   let success=false;const invited=pending.value.kind==='invite';
   await execute(async valid=>{
    const {kind,row}=pending.value;
    try{
     if(kind==='player')await request('player-state',{email:row.email,state:row.state==='Aktiv'?'Gesperrt':'Aktiv',currentPassword:password.value});
     else if(kind==='revoke')await request('revoke-sessions',{email:row.email,currentPassword:password.value});
     else if(kind==='invite'){inviteResult.value=null;copied.value='';const result=await request('invite',{email:row.email,days:row.days,currentPassword:password.value});if(valid()){inviteResult.value=result;inviteEmail.value='';}}
     else if(kind==='uninvite'){await request('invite-revoke',{email:row.email,currentPassword:password.value});if(valid()&&inviteResult.value?.email===row.email)inviteResult.value=null;}
     else if(kind==='event')await request('event-state',{id:row.id,registrationClosed:!row.registrationClosed,currentPassword:password.value});
     else await request('settings-update',{registrationPaused:!row.registrationPaused,revision:row.revision,currentPassword:password.value});
     success=valid();
    }finally{resetSecrets();}
   });
   if(success){if(invited)history.value=[''];await load();if(!error.value&&!invited)notice.value=staticDemo?'Demo-Änderung gespeichert.':'Änderung gespeichert und protokolliert.';}
  }
  onMounted(()=>{refreshStatus();timer=setInterval(()=>{now.value=Date.now();if(session.value?.unlocked&&remaining.value===0)invalidate();},1000);});
  onUnmounted(()=>{clearInterval(timer);generation++;resetSecrets();});
  return {staticDemo,session,loading,busy,error,notice,tab,data,password,code,nav,title,remaining,unlocked,expiry,paged,rows,mbytes,email,filter,history,pending,pendingText,canMutate,statusLabel,inviteLabel,inviteAccountText,inviteEmail,inviteDays,inviteResult,copied,askInvite,copyInvite,date,num,refreshStatus,unlock,lock,load,select,search,next,prev,ask,resetSecrets,confirmAction};
 },
 template:`
 <div class="admin-shell">
  <header class="admin-header"><a class="admin-brand" href="/"><span class="cube-logo"><i></i><i></i><i></i><i></i></span><span>cube<span>academy</span><small>ADMINISTRATION</small></span></a><div class="header-actions"><span class="version">V44.1</span><span v-if="staticDemo" class="demo-tag">Vorschau · Beispieldaten</span><a class="secondary" href="/">Zum Würfeltrainer</a><button v-if="unlocked && !staticDemo" class="secondary" :disabled="busy" @click="lock">Admin sperren · {{expiry}}</button></div></header>
  <div v-if="loading" class="gate"><h1>Administration wird geladen …</h1></div>
  <section v-else-if="!session" class="gate"><div class="gate-icon">🔒</div><h1>Geschützter Zugang</h1><p role="alert">{{error}}</p><a class="primary" href="/">Zur Anmeldung</a><button class="secondary" @click="refreshStatus">Erneut prüfen</button></section>
  <section v-else-if="!unlocked" class="gate"><div class="gate-icon">🔐</div><h1>Administration freischalten</h1><p>Hallo {{session.name}}. Bestätige deine Identität mit deinem Passwort und einem aktuellen Authenticator-Code. Die Freigabe endet nach zehn Minuten.</p><form @submit.prevent="unlock"><label for="admin-password">Aktuelles Passwort</label><input id="admin-password" v-model="password" type="password" autocomplete="current-password" maxlength="256" required><label for="admin-otp">Authenticator-Code (6 Stellen)</label><input id="admin-otp" v-model="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required><p v-if="error" class="error" role="alert">{{error}}</p><button class="primary" :disabled="busy">Freischalten</button></form></section>
  <div v-else class="admin-layout">
   <aside class="admin-side"><div class="operator"><span class="avatar">{{session.name.slice(0,1)}}</span><div><strong>{{session.name}}</strong><small>{{session.roles.join(' · ')}}</small></div></div><nav aria-label="Administration"><button v-for="n in nav" :key="n[0]" :class="{active:tab===n[0]}" :aria-current="tab===n[0]?'page':null" :disabled="busy" @click="select(n[0])"><span>{{n[3]}}</span>{{n[1]}}</button></nav><div class="side-footer"><span>Cube Academy</span><small>Geschützter Betreiberbereich</small></div></aside>
   <main class="admin-main">
    <div class="page-head"><div><p class="eyebrow">BETREIBERBEREICH</p><h1>{{title}}</h1></div><button class="secondary" :disabled="busy" @click="load">{{busy?'Lädt …':'Aktualisieren'}}</button></div>
    <div v-if="staticDemo" class="demo-banner">Interaktive Vorschau: Konten, Statistik und Änderungen sind ausschließlich fiktiv und bleiben im Arbeitsspeicher dieser Seite.</div>
    <div v-if="error" class="error" role="alert">{{error}}</div><div v-if="notice" class="success" role="status">{{notice}}</div>
    <div v-if="!data" class="panel empty">{{busy?'Daten werden geladen …':'Keine Daten geladen.'}}</div>
    <template v-else-if="tab==='dashboard'">
     <div class="stats"><article class="panel stat" v-for="s in data.accounts" :key="s.state"><small>{{statusLabel[s.state]}}</small><strong>{{num(s.count)}}{{s.more?'+':''}}</strong><span>Konten {{s.more?'· mindestens':''}}</span></article></div>
     <div class="split"><article class="panel"><div class="panel-head"><h2>Plattformbetrieb</h2><span class="pill" :class="data.settings.registrationPaused?'warn':'good'">{{data.settings.registrationPaused?'Registrierung pausiert':'Registrierung verfügbar'}}</span></div><dl><div><dt>Betriebsmodus</dt><dd>{{data.settings.betaMode==='closed'?'Closed Beta':'Öffentlich'}}</dd></div><div><dt>Kontenübersicht</dt><dd>Begrenzte Zählprobe</dd></div><div><dt>Letzter Abruf</dt><dd>{{date(data.serverNow)}}</dd></div></dl><button class="secondary" @click="select('settings')">Einstellungen öffnen</button></article>
     <article class="panel"><h2>Systemmonitor</h2><p class="muted">Laufzeitwerte des aktuellen Node.js-Prozesses, kein historisches Monitoring.</p><dl v-if="data.system"><div><dt>HTTP-Anfragen</dt><dd>{{num(data.system.requests)}}</dd></div><div><dt>HTTP 5xx</dt><dd>{{num(data.system.serverErrors)}}</dd></div><div><dt>Arbeitsspeicher</dt><dd>{{mbytes}} MiB</dd></div><div><dt>Uptime</dt><dd>{{Math.floor(data.system.uptimeSeconds/60)}} min</dd></div><div><dt>Aktive Arbeit</dt><dd>{{data.system.activeWork}}</dd></div></dl><p v-else>Keine Prozessmetriken verfügbar.</p></article></div>
     <article class="panel" v-if="data.system"><h2>Abhängigkeiten</h2><div class="dependency" v-for="(v,k) in data.system.dependency" :key="k"><div><strong>{{k==='objydb'?'objyDB':'SMTP'}}</strong><small>Gezählte Aufrufe seit Prozessstart; keine aktive Verbindungsprobe</small></div><div><b>{{num(v.ok)}}</b> erfolgreich · {{num(v.error)}} Fehler</div></div></article>
    </template>
    <template v-else-if="tab==='players'">
     <div class="panel filters"><form @submit.prevent="search"><label>Exakte E-Mail-Adresse<input type="email" placeholder="spieler@example.com" v-model="email"></label><label>Kontozustand<select v-model="filter"><option value="">Alle Zustände</option><option v-for="(label,v) in statusLabel" :value="v">{{label}}</option></select></label><button class="primary" :disabled="busy">Suchen</button></form></div>
     <article class="panel table-panel"><div class="panel-head"><h2>Spielerkonten</h2><small>Keine Passwörter oder Sitzungsschlüssel</small></div><div class="table-scroll"><table><thead><tr><th>Spieler</th><th>Kontozustand</th><th>Registriert</th><th>Rangliste</th><th>Verwaltung</th></tr></thead><tbody><tr v-for="p in rows" :key="p.id"><td><strong>{{p.name}}</strong><small>{{p.email}}</small></td><td><span class="pill" :class="p.state==='Aktiv'?'good':'warn'">{{statusLabel[p.state]}}</span></td><td>{{date(p.createdAt)}}</td><td>{{p.rankingVisible?'Öffentlich':'Privat'}}</td><td><button v-if="!p.protected&&['Aktiv','Gesperrt'].includes(p.state)" class="secondary small" :disabled="busy" @click="ask('player',p)">{{p.state==='Aktiv'?'Sperren':'Freigeben'}}</button><span v-else>{{p.protected?'Admin geschützt':'Keine Aktion'}}</span><button v-if="!p.protected&&p.state==='Aktiv'" class="secondary small revoke-button" :disabled="busy" @click="ask('revoke',p)">Sitzungen widerrufen</button></td></tr></tbody></table><p v-if="!rows.length" class="empty">Keine Konten gefunden.</p></div></article>
    </template>
    <template v-else-if="tab==='invites'">
     <article v-if="!data.closed" class="panel"><h2>Keine Einladung nötig</h2><p>Cube Academy ist öffentlich. Jede Person kann sich selbst registrieren.</p></article>
     <template v-else>
      <article class="panel"><h2>Testperson einladen</h2><p class="muted">Die Person bekommt eine E-Mail mit einem persönlichen Link und kann sich damit registrieren.</p><p v-if="data.registrationPaused" class="demo-banner">Neue Registrierungen sind pausiert. Gib sie unter „Einstellungen“ frei, sonst können sich eingeladene Personen nicht registrieren.</p><div class="filters"><form @submit.prevent="askInvite(inviteEmail)"><label>E-Mail-Adresse<input type="email" v-model="inviteEmail" maxlength="254" required autocomplete="off" placeholder="name@beispiel.de"></label><label>Link gültig<select v-model="inviteDays"><option :value="1">1 Tag</option><option :value="7">7 Tage</option><option :value="14">14 Tage</option><option :value="30">30 Tage</option></select></label><button class="primary" :disabled="busy">Einladen</button></form></div></article>
      <article v-if="inviteResult" class="panel"><template v-if="inviteResult.account"><h2>Zugang freigegeben</h2><p role="status">{{inviteResult.email}} {{inviteAccountText[inviteResult.account]}}</p></template><template v-else><h2>{{inviteResult.mailed?'Einladung verschickt':'E-Mail konnte nicht verschickt werden'}}</h2><p role="status">{{inviteResult.mailed?'Die Einladung ist unterwegs an '+inviteResult.email+'. Kommt sie nicht an, kannst du diesen Text selbst schicken.':inviteResult.email+' ist zugelassen. Schick der Person diesen Text selbst.'}} Er ist nur für diese Person bestimmt.</p><label for="invite-text">Einladungstext<textarea id="invite-text" readonly rows="14" :value="inviteResult.text"></textarea></label><div class="confirm-actions"><span class="muted" role="status">{{copied}}</span><button class="secondary" @click="copyInvite">Text kopieren</button></div></template></article>
      <article class="panel table-panel"><div class="panel-head"><h2>Zugelassene Personen</h2><small>{{data.total}} von {{data.limit}} Plätzen</small></div><div class="table-scroll"><table><thead><tr><th>Person</th><th>Stand</th><th>Eingeladen</th><th>Link gültig bis</th><th>Verwaltung</th></tr></thead><tbody><tr v-for="i in rows" :key="i.id"><td><strong>{{i.name||i.email}}</strong><small v-if="i.name">{{i.email}}</small></td><td><span class="pill" :class="i.state==='Aktiv'?'good':['Gesperrt','Abgelaufen','LöschungBeantragt'].includes(i.state)?'warn':''">{{inviteLabel[i.state]}}</span></td><td>{{date(i.invitedAt)}}</td><td>{{['Eingeladen','Abgelaufen'].includes(i.state)?date(i.expiresAt):'–'}}</td><td><div class="row-actions"><button v-if="['Zugelassen','Eingeladen','Abgelaufen'].includes(i.state)" class="secondary small" :disabled="busy" @click="askInvite(i.email)">Neu einladen</button><button v-if="!i.fixed&&!i.protected" class="secondary small" :disabled="busy" @click="ask('uninvite',i)">Zugang entziehen</button><span v-else>{{i.protected?'Admin geschützt':'Fest in der Serverkonfiguration'}}</span></div></td></tr></tbody></table></div></article>
     </template>
    </template>
    <template v-else-if="tab==='events'">
     <div class="panel filters"><form @submit.prevent="search"><label>Wettbewerbstyp<select v-model="filter"><option value="">Alle Wettbewerbe</option><option value="daily">Tagesherausforderung</option><option value="tournament">Wochen-Cup</option></select></label><button class="primary" :disabled="busy">Filtern</button></form></div>
     <article class="panel table-panel"><h2>Wettbewerbsübersicht</h2><p class="muted">Die Academy erstellt Tages- und Wochenveranstaltungen automatisch. Die Anmeldung lässt sich schließen, ohne Ergebnisse oder laufende Runden zu verändern.</p><div class="table-scroll"><table><thead><tr><th>Veranstaltung</th><th>Ende</th><th>Teilnehmer</th><th>Beendet</th><th>Anmeldung</th><th>Aktion</th></tr></thead><tbody><tr v-for="e in rows" :key="e.id"><td><strong>{{e.name}}</strong><small>{{e.id}}</small></td><td>{{date(e.endsAt)}}</td><td>{{e.participants}}</td><td>{{e.finished}}</td><td><span class="pill" :class="e.ended||e.registrationClosed?'warn':'good'">{{e.ended?'Beendet':e.registrationClosed?'Geschlossen':'Offen'}}</span></td><td><button v-if="!e.ended" class="secondary small" :disabled="busy" @click="ask('event',e)">{{e.registrationClosed?'Öffnen':'Schließen'}}</button></td></tr></tbody></table><p v-if="!rows.length" class="empty">Noch keine Veranstaltungen vorhanden.</p></div></article>
    </template>
    <template v-else-if="tab==='learning'">
     <article v-if="data.state!=='Bereit'" class="panel"><h2>Noch nicht genügend freigegebene Daten</h2><p>Die Auswertung berücksichtigt nur freiwillig freigegebene Daten der fest konfigurierten Testgruppe. Kleine Gruppen werden nicht ausgewertet.</p></article>
     <template v-else><div class="stats learning-stats"><article class="panel stat"><small>Freigegebene Teilnehmer</small><strong>{{data.participants}}</strong></article><article class="panel stat"><small>Vorwissenstest</small><strong>{{data.paired?.pre??'–'}}</strong><span>Ø richtige Antworten</span></article><article class="panel stat"><small>Nachtest</small><strong>{{data.paired?.post??'–'}}</strong><span>Ø richtige Antworten</span></article><article class="panel stat"><small>Selbstständig gelöst</small><strong>{{data.challenge?.solved??'–'}}</strong><span>Digitale Löseversuche</span></article></div><article class="panel"><h2>Lernhindernisse</h2><div class="dependency" v-for="c in data.concepts" :key="c.title"><div><strong>{{c.title}}</strong><small>{{c.base}} freigegebene Beobachtungen</small></div><div>{{c.errors??'–'}} Fehler · {{c.repeat??'–'}} wiederholt</div></div></article></template>
     <article class="panel"><h2>Datenschutz & Lernqualität</h2><p>Keine einzelnen Lernerprofile werden in dieser Auswertung offengelegt. Kleine Zellen werden unterdrückt. Die Auswertung weist keine tatsächliche Lösung eines physischen Würfels nach.</p></article>
    </template>
    <template v-else-if="tab==='audit'">
     <div class="panel filters"><form @submit.prevent="search"><label>Ergebnis<select v-model="filter"><option value="">Alle</option><option>Begonnen</option><option>Erfolgreich</option><option>Prüfen</option></select></label><button class="primary" :disabled="busy">Filtern</button></form></div>
     <article class="panel table-panel"><h2>Audit-Protokoll</h2><p class="muted">Persistente, pseudonymisierte Admin-Aktionen · chronologische Seiten. „Prüfen“ oder „Begonnen“: Ergebnis möglicherweise unvollständig; Zustand kontrollieren, nicht blind wiederholen.</p><div class="table-scroll"><table><thead><tr><th>Zeit</th><th>Aktion</th><th>Ausführender (Kennung)</th><th>Ergebnis</th></tr></thead><tbody><tr v-for="a in rows" :key="a.id"><td>{{date(a.createdAt)}}</td><td>{{a.action}}</td><td><code>{{a.actorKey.slice(0,12)}}</code></td><td><span class="pill" :class="a.state==='Erfolgreich'?'good':'warn'">{{a.state}}</span></td></tr></tbody></table><p v-if="!rows.length" class="empty">Keine Protokolleinträge.</p></div></article>
    </template>
    <template v-else-if="tab==='settings'">
     <article class="panel"><div class="panel-head"><h2>Registrierung</h2><span class="pill" :class="data.registrationPaused?'warn':'good'">{{data.registrationPaused?'Pausiert':'Aktiv'}}</span></div><p>Bei einer Pause können keine neuen Konten über die Registrierung angelegt werden. Bereits registrierte Spieler können sich weiterhin anmelden und lernen.</p><button class="primary" :disabled="busy" @click="ask('settings',data)">{{data.registrationPaused?'Registrierung freigeben':'Registrierung pausieren'}}</button></article>
     <article class="panel"><h2>Sicherheitskonfiguration</h2><dl><div><dt>Betriebsmodus</dt><dd>{{data.betaMode==='closed'?'Closed Beta':'Öffentlich'}}</dd></div><div><dt>Admin-Anmeldung</dt><dd>{{staticDemo?'Demo':'Passwort + TOTP'}}</dd></div><div><dt>Rollen und Admin-Konten</dt><dd>Serverkonfiguration</dd></div></dl><p class="muted">Betriebsmodus, Rollen, TOTP-Schlüssel, SMTP und Datenbankzugang werden absichtlich nicht im Browser geändert. Nutze das Betreiberhandbuch. Testpersonen lädst du unter „Einladungen“ ein.</p></article>
     <article class="panel"><h2>Datenschutzwartung</h2><p>Offene Löschanfragen findest du im Spielerbereich über den Zustand „Löschung beantragt“. Die endgültige Löschung und Backup-Retention erfolgen im kontrollierten Wartungsprozess auf dem Server.</p><button class="secondary" @click="select('players')">Spieler öffnen</button></article>
    </template>
    <div v-if="paged&&data" class="pagination"><span>Seite {{history.length}} · {{rows.length}} Einträge</span><div><button class="secondary" :disabled="history.length<2||busy" @click="prev">Zurück</button><button class="secondary" :disabled="!data.next||busy" @click="next">Weiter</button></div></div>
    <section v-if="pending" class="confirm panel" role="dialog" aria-modal="false" aria-labelledby="confirm-title"><h2 id="confirm-title">Aktion bestätigen</h2><p>{{pendingText}}</p><form @submit.prevent="confirmAction"><label v-if="!staticDemo" for="confirm-password">Aktuelles Admin-Passwort<input id="confirm-password" v-model="password" type="password" autocomplete="current-password" maxlength="256" required></label><div class="confirm-actions"><button type="button" class="secondary" :disabled="busy" @click="resetSecrets">Abbrechen</button><button class="primary" :disabled="busy||!canMutate">Bestätigen</button></div></form></section>
   </main>
  </div>
  <footer><span>© SPOO Group GmbH · Cube Academy</span><a href="/impressum.html">Impressum</a><a href="/datenschutz.html">Datenschutz</a></footer>
 </div>`
};
createApp(AdminApp).mount('#admin-app');
