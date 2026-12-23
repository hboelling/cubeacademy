import {computed,ref,watch,onUnmounted} from 'vue';
import {api,errorText} from './api-client.js';
import {guestData,clearGuestData,downloadData} from './account-privacy.js';
const demoAccount=()=>({displayName:'Alex Cube',email:'demo@example.invalid',rankingVisible:false,state:'Aktiv'});
const demoSessions=()=>[{handle:'demo-current',current:true,createdAt:Date.now(),expiresAt:Date.now()+604800000},{handle:'demo-other',current:false,createdAt:Date.now()-86400000,expiresAt:Date.now()+518400000}];
const date=v=>Number.isFinite(v)?new Date(v).toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'}):'–';
export const AccountPrivacyView={
 props:{account:Object,accountEnabled:Boolean,offline:Boolean,notice:String},
 emits:['back','login','updated','signed-out','guest-cleared'],
 setup(props,{emit}){
  const settings=ref(null),demo=ref(false),name=ref(''),ranking=ref(false),busy=ref(false),message=ref(''),error=ref(''),tab=ref('profile'),password=ref(''),deletePassword=ref(''),newPassword=ref(''),repeat=ref(''),confirm=ref(''),guestConfirm=ref(''),adminEmail=ref(''),adminTarget=ref(null);
  let generation=0,alive=true;
  const active=computed(()=>demo.value||!!props.account),admin=computed(()=>!demo.value&&settings.value?.accountAdmin===true),subject=computed(()=>settings.value?.account);
  function clearSecrets(){password.value='';deletePassword.value='';newPassword.value='';repeat.value='';confirm.value='';}
  function assign(data){settings.value=data;name.value=data.account.displayName;ranking.value=data.account.rankingVisible===true;}
  async function run(fn){
   if(busy.value||(!demo.value&&props.offline))return;const token=generation;busy.value=true;error.value='';message.value='';
   try{await fn(()=>alive&&token===generation);}catch(e){if(alive&&token===generation)error.value=errorText(e);}finally{if(alive&&token===generation)busy.value=false;}
  }
  async function refresh(){
   if(!props.account||demo.value)return;
   await run(async valid=>{const data=await api('privacy/settings');if(valid())assign(data);});
  }
  watch(()=>props.account?.email,()=>{generation++;busy.value=false;demo.value=false;settings.value=null;adminTarget.value=null;tab.value='profile';clearSecrets();refresh();},{immediate:true});
  watch(tab,()=>{clearSecrets();error.value='';message.value='';});
  onUnmounted(()=>{alive=false;generation++;clearSecrets();});
  function startDemo(){generation++;demo.value=true;assign({account:demoAccount(),sessions:demoSessions()});tab.value='profile';message.value='Die Demo ist vollständig vom Gastspielstand getrennt.';error.value='';}
  function endDemo(){generation++;demo.value=false;settings.value=null;busy.value=false;clearSecrets();tab.value='profile';message.value='Demo beendet. Dein Gastspielstand wurde nicht verändert.';}
  function saveProfile(){run(async valid=>{
   if(name.value.trim().length<2||name.value.trim().length>60){error.value='Der Name benötigt 2 bis 60 Zeichen.';return;}
   const input={displayName:name.value.trim(),rankingVisible:ranking.value};
   const data=demo.value?{account:{...subject.value,...input}}:await api('privacy/profile',input);
   if(!valid())return;assign({...settings.value,account:data.account});if(!demo.value)emit('updated',data.account);message.value='Profil gespeichert.';
  });}
  function revoke(handle){run(async valid=>{
   const data=demo.value?{signedOut:false}:await api('privacy/revoke',{handle});if(!valid())return;
   if(data.signedOut){emit('signed-out',data);return;}
   settings.value={...settings.value,sessions:settings.value.sessions.filter(s=>s.handle!==handle)};message.value='Sitzung abgemeldet.';
  });}
  function sensitive(kind){run(async valid=>{
   if(kind==='password'&&(newPassword.value.length<14||newPassword.value!==repeat.value)){error.value='Die neuen Passwörter müssen übereinstimmen und mindestens 14 Zeichen haben.';return;}
   if(kind==='delete'&&confirm.value!=='KONTO LÖSCHEN'){error.value='Gib zur Bestätigung KONTO LÖSCHEN ein.';return;}
   const current=kind==='delete'?deletePassword.value:password.value;if(!demo.value&&!current){error.value='Bitte bestätige dein aktuelles Passwort.';return;}
   const input={currentPassword:current};if(kind==='password')input.newPassword=newPassword.value;if(kind==='delete')input.confirm=confirm.value;
   try{
    if(demo.value){if(kind==='export'){downloadData({format:'Cube Academy Beispieldaten',account:subject.value,sessions:settings.value.sessions.map(({handle,...s})=>s)},'cube-academy-demo.json');message.value='Beispieldaten exportiert.';}else{endDemo();message.value=kind==='delete'?'Demokonto gelöscht. Dein echter Gaststand bleibt erhalten.':'Demo-Sitzungen beendet.';}return;}
    const data=await api('privacy/'+kind,input);if(!valid())return;
    if(kind==='export'){downloadData(data,'cube-academy-kontodaten.json');message.value='Dein Datenexport wurde erstellt.';}
    else if(data.signedOut)emit('signed-out',data);
   }finally{clearSecrets();}
  });}
  function guestExport(){error.value='';try{downloadData(guestData(localStorage,sessionStorage),'cube-academy-gastdaten.json');message.value='Lokale Gastdaten exportiert.';}catch{error.value='Lokale Daten sind nicht zugänglich.';}}
  function guestDelete(){if(guestConfirm.value!=='GASTDATEN LÖSCHEN')return;error.value='';try{clearGuestData(localStorage,sessionStorage);guestConfirm.value='';emit('guest-cleared');message.value='Lokale Gast-Lernhistorie gelöscht.';}catch{error.value='Die lokalen Daten konnten nicht vollständig gelöscht werden.';}}
  function lookup(){run(async valid=>{adminTarget.value=null;const data=await api('privacy/admin-lookup',{email:adminEmail.value});if(valid())adminTarget.value=data;});}
  function adminState(state){run(async valid=>{try{const data=await api('privacy/admin-state',{email:adminTarget.value.account.email,state,currentPassword:password.value});if(valid()){adminTarget.value={account:data.account,protected:false};message.value='Kontozustand geändert.';}}finally{clearSecrets();}});}
  return {settings,demo,active,admin,subject,name,ranking,busy,message,error,tab,password,deletePassword,newPassword,repeat,confirm,guestConfirm,adminEmail,adminTarget,date,refresh,startDemo,endDemo,saveProfile,revoke,sensitive,guestExport,guestDelete,lookup,adminState};
 },
 template:`
 <main id="account-privacy-content" class="privacy-page" aria-labelledby="privacy-title">
  <button class="btn subtle" @click="$emit('back')">← Zurück zum Start</button>
  <div class="privacy-heading"><div><p class="product-kicker">DEIN CUBE ACADEMY KONTO</p><h1 id="privacy-title">Konto &amp; Datenschutz</h1><p>Du entscheidest, wie deine Daten verwendet werden.</p></div><span class="privacy-state" :class="{demo}">{{demo?'Isolierte Demo':account?'Benutzerkonto':'Gastmodus'}}</span></div>
  <p v-if="notice" class="sync-banner" role="status">{{notice}}</p>
  <p v-if="offline" class="sync-banner warning" role="alert">Kontoverwaltung ist ohne Serververbindung nicht möglich.</p>
  <p v-if="demo" class="sync-banner" role="status">Dies ist ein Beispielkonto ohne Server oder echte personenbezogene Daten. <button class="btn subtle" @click="endDemo">Demo beenden</button></p>
  <p v-if="error" class="sync-banner warning" role="alert">{{error}}</p><p v-if="message" class="sync-banner" role="status">{{message}}</p>
  <section v-if="!active" class="privacy-guest-grid">
   <article class="panel privacy-card"><h2>Ohne Konto lernen</h2><p>Deine Lernhistorie und Spielstände bleiben in diesem Browser. Du kannst sie exportieren oder entfernen.</p><button class="btn outline" @click="guestExport">Gastdaten exportieren (JSON)</button><hr><h3>Gastdaten entfernen</h3><p>Dies setzt deinen lokalen Lernfortschritt zurück. Ein vorhandenes Online-Konto bleibt unverändert.</p><label for="guest-delete">GASTDATEN LÖSCHEN eingeben</label><input id="guest-delete" v-model="guestConfirm" autocomplete="off"><button class="btn danger" :disabled="guestConfirm!=='GASTDATEN LÖSCHEN'" @click="guestDelete">Gastdaten löschen</button></article>
   <article class="panel privacy-card"><h2>{{accountEnabled?'Dein persönliches Konto':'Kontoverwaltung erleben'}}</h2><p>{{accountEnabled?'Melde dich an, um dein Profil, deine Sitzungen und die Privatsphäre zu verwalten.':'In der spielbaren Vorschau läuft alles lokal. Teste die Kontoverwaltung mit einem fiktiven Beispielkonto.'}}</p><button v-if="accountEnabled" class="btn primary" @click="$emit('login')">Anmelden</button><button v-else class="btn primary" @click="startDemo">Kontoverwaltung als Demo testen</button></article>
  </section>
  <section v-else-if="!settings" class="panel privacy-card"><p>{{busy?'Kontodaten werden geladen …':'Kontodaten sind momentan nicht verfügbar.'}}</p><button class="btn outline" :disabled="busy||offline" @click="refresh">Neu laden</button></section>
  <div v-else class="privacy-layout">
   <aside class="panel privacy-sidebar" aria-label="Kontoeinstellungen"><div class="privacy-identity"><div class="privacy-avatar">{{subject.displayName.slice(0,1).toUpperCase()}}</div><strong>{{subject.displayName}}</strong><small>{{subject.email}}</small></div><nav><button v-for="[id,label] in [['profile','Profil & Sichtbarkeit'],['sessions','Aktive Sitzungen'],['security','Passwort & Sicherheit'],['data','Meine Daten'],...(admin?[['admin','Kontoverwaltung']]:[])]" :key="id" :class="{active:tab===id}" :aria-current="tab===id?'page':null" :disabled="busy" @click="tab=id">{{label}}</button></nav></aside>
   <div class="privacy-content">
    <article v-if="tab==='profile'" class="panel privacy-card"><h2>Profil &amp; Sichtbarkeit</h2><p>Der Anzeigename wird bei gemeinsamen Duellen verwendet. Für öffentliche Ranglisten entscheidest du ausdrücklich selbst.</p><label for="privacy-name">Anzeigename</label><input id="privacy-name" v-model="name" maxlength="60" autocomplete="nickname" :disabled="busy"><label class="privacy-check"><input type="checkbox" v-model="ranking" :disabled="busy"><span><strong>In öffentlichen Ranglisten erscheinen</strong><small>Andere Spieler können deinen Anzeigenamen und deine gewerteten Ergebnisse sehen. Deine eigene Wertung bleibt auch im privaten Modus sichtbar.</small></span></label><div class="privacy-actions"><button class="btn primary" :disabled="busy||offline" @click="saveProfile">Änderungen speichern</button><span class="muted">{{subject.rankingVisible?'Öffentlich sichtbar':'Privat · nicht in Ranglisten'}}</span></div></article>
    <article v-if="tab==='sessions'" class="panel privacy-card"><h2>Aktive Sitzungen</h2><p>Hier siehst du die gültigen Anmeldungen deines Kontos. Unbekannte Sitzungen kannst du widerrufen.</p><div v-for="s in settings.sessions" :key="s.handle" class="privacy-session"><div><strong>{{s.current?'Diese Sitzung':'Weitere Sitzung'}}</strong><small>Angemeldet: {{date(s.createdAt)}} · gültig bis {{date(s.expiresAt)}}</small></div><span v-if="s.current" class="privacy-current">Aktuell</span><button v-else class="btn outline" :disabled="busy||offline" @click="revoke(s.handle)">Abmelden</button></div><p v-if="settings.moreSessions">Weitere Sitzungen vorhanden. Nutze alle Sitzungen abmelden.</p><hr><h3>Alle Sitzungen abmelden</h3><p>Auch diese Sitzung wird beendet. Du kannst dich mit deinem Passwort erneut anmelden.</p><template v-if="!demo"><label for="revoke-password">Aktuelles Passwort</label><input id="revoke-password" v-model="password" type="password" autocomplete="current-password"></template><button class="btn outline" :disabled="busy||offline" @click="sensitive('revoke-all')">Alle Sitzungen abmelden</button></article>
    <article v-if="tab==='security'" class="panel privacy-card"><h2>Passwort ändern</h2><p>Nach einer Passwortänderung werden alle Sitzungen widerrufen. Verwende ein eigenes Passwort mit mindestens 14 Zeichen.</p><template v-if="!demo"><label for="current-password">Aktuelles Passwort</label><input id="current-password" v-model="password" type="password" autocomplete="current-password"><label for="new-password">Neues Passwort</label><input id="new-password" v-model="newPassword" type="password" autocomplete="new-password" maxlength="256"><label for="repeat-password">Neues Passwort wiederholen</label><input id="repeat-password" v-model="repeat" type="password" autocomplete="new-password" maxlength="256"><button class="btn primary" :disabled="busy||offline" @click="sensitive('password')">Passwort ändern</button></template><p v-else>In der Demo werden keine echten Passwörter abgefragt oder gespeichert.</p></article>
    <template v-if="tab==='data'"><article class="panel privacy-card"><h2>Meine Daten herunterladen</h2><p>Exportiere deine Kontodaten, Lernfortschritte, Spielstände und eigenen Wettbewerbsergebnisse als JSON-Datei. Sicherheitsgeheimnisse und fremde Kontodaten werden nicht exportiert.</p><template v-if="!demo"><label for="export-password">Aktuelles Passwort</label><input id="export-password" v-model="password" type="password" autocomplete="current-password"></template><button class="btn primary" :disabled="busy||offline" @click="sensitive('export')">Datenexport erstellen</button></article><article class="panel privacy-card privacy-danger"><h2>Konto löschen</h2><p>Die Löschanforderung sperrt dein Konto sofort, beendet alle Sitzungen und entfernt deine Sichtbarkeit in Ranglisten. Lernfortschritte und andere personenbezogene Daten werden anschließend in einem kontrollierten Wartungsvorgang bereinigt. Lokale Gastdaten bleiben bestehen.</p><template v-if="!demo"><label for="delete-password">Aktuelles Passwort</label><input id="delete-password" v-model="deletePassword" type="password" autocomplete="current-password"></template><label for="delete-confirm">KONTO LÖSCHEN eingeben</label><input id="delete-confirm" v-model="confirm" autocomplete="off"><button class="btn danger" :disabled="busy||offline||confirm!=='KONTO LÖSCHEN'||(!demo&&!deletePassword)" @click="sensitive('delete')">{{demo?'Demokonto löschen':'Kontolöschung beantragen'}}</button></article></template>
    <article v-if="tab==='admin'&&admin" class="panel privacy-card"><h2>Kontoverwaltung</h2><p>Suche ein Konto ausschließlich über seine genaue E-Mail-Adresse. Eine Sperrung widerruft alle Sitzungen.</p><label for="admin-email">E-Mail-Adresse</label><input id="admin-email" type="email" v-model="adminEmail"><button class="btn outline" :disabled="busy||offline" @click="lookup">Konto suchen</button><p v-if="adminTarget&&!adminTarget.account">Kein Konto gefunden.</p><template v-if="adminTarget?.account"><h3>{{adminTarget.account.displayName}}</h3><p>{{adminTarget.account.email}} · {{adminTarget.account.state}}</p><template v-if="!adminTarget.protected&&['Aktiv','Gesperrt'].includes(adminTarget.account.state)"><label for="admin-password">Dein aktuelles Passwort</label><input id="admin-password" v-model="password" type="password" autocomplete="current-password"><button class="btn outline" :disabled="busy||offline||!password" @click="adminState(adminTarget.account.state==='Aktiv'?'Gesperrt':'Aktiv')">{{adminTarget.account.state==='Aktiv'?'Konto sperren':'Konto freigeben'}}</button></template><p v-else>Dieses Konto darf hier nicht verändert werden.</p></template></article>
   </div>
  </div>
  <div class="privacy-legal"><a href="/datenschutz.html">Datenschutzerklärung</a><a href="/impressum.html">Impressum</a><a href="mailto:info@spoo-group.com?subject=Cube%20Academy%20-%20Datenschutz%20oder%20Missbrauchsmeldung">Datenschutz- oder Missbrauchsanfrage</a></div>
 </main>`
};
