import {ref,watch} from 'vue';
import {betaClarity,betaObstacles,betaWishes} from './beta.js';

export const BetaFeedbackView={
 props:{feedback:Object,account:Object,busy:Boolean,offline:Boolean,action:Function},
 setup(props){
  const expanded=ref(false),clarity=ref(''),obstacle=ref(''),wish=ref(''),consent=ref(false),notice=ref(''),error=ref(false);
  watch([()=>props.feedback,()=>props.account?.email],([f])=>{
   clarity.value=f?.clarity||'';obstacle.value=f?.obstacle||'';wish.value=f?.wish||'';consent.value=false;notice.value='';
  },{immediate:true});
  async function submit(){
   notice.value='';error.value=false;
   const ok=await props.action({kind:'submit',clarity:clarity.value,obstacle:obstacle.value,wish:wish.value,consent:consent.value});
   error.value=!ok;notice.value=ok?(props.account?'Feedback im Konto gespeichert.':'Feedback lokal gespeichert – nicht übermittelt.'):'Feedback konnte nicht gespeichert werden.';
   if(ok)consent.value=false;
  }
  async function remove(){
   notice.value='';const ok=await props.action({kind:'delete'});error.value=!ok;
   notice.value=ok?'Feedback entfernt.':'Feedback konnte nicht entfernt werden.';
  }
  return {expanded,clarity,obstacle,wish,consent,notice,error,submit,remove,betaClarity,betaObstacles,betaWishes};
 },
 template:`
 <section class="panel beta-feedback" aria-labelledby="beta-feedback-title">
  <div class="beta-panel-head"><div><h2 id="beta-feedback-title">Hilf uns, den Lerncoach zu verbessern</h2><p>{{feedback?'Dein letztes Feedback ist '+(account?'im Konto':'lokal')+' gespeichert.':'Was hat dir geholfen, wo bist du hängengeblieben?'}}</p></div><button class="btn outline" :aria-expanded="expanded" @click="expanded=!expanded">{{expanded?'Schließen':feedback?'Feedback ändern':'Feedback geben'}}</button></div>
  <div v-if="expanded">
   <p>{{account?'Freiwillig: Deine letzte Auswahl wird in deinem Konto gespeichert und kann in die geschützte Gruppenauswertung einfließen.':'Spielbare Vorschau / Gast: Deine Auswahl bleibt auf diesem Gerät. Sie wird nicht an eine Datenbank gesendet.'}} Keine XP, keine Freitexte, jederzeit entfernbar.</p>
   <form class="beta-form" @submit.prevent="submit">
    <label>Wie verständlich waren die Erklärungen?<select v-model="clarity" required><option disabled value="">Bitte auswählen</option><option v-for="v in betaClarity" :key="v">{{v}}</option></select></label>
    <label>Was war das größte Hindernis?<select v-model="obstacle" required><option disabled value="">Bitte auswählen</option><option v-for="v in betaObstacles" :key="v">{{v}}</option></select></label>
    <label>Was würde dir beim Lernen helfen?<select v-model="wish" required><option disabled value="">Bitte auswählen</option><option v-for="v in betaWishes" :key="v">{{v}}</option></select></label>
    <label class="beta-consent"><input type="checkbox" v-model="consent" required>{{account?'Ich möchte diese Auswahl freiwillig für die Beta-Auswertung speichern.':'Ich möchte meine Auswahl lokal für diese Vorschau speichern.'}}</label>
    <div class="beta-actions"><button class="btn primary" type="submit" :disabled="busy||offline||!consent||!clarity||!obstacle||!wish">Feedback speichern</button><button v-if="feedback" class="btn outline" type="button" :disabled="busy||offline" @click="remove">Feedback entfernen</button></div>
   </form>
  </div>
  <p v-if="notice" :class="{warning:error}" role="status">{{notice}}</p>
 </section>`
};

export const BetaFeedbackReport={
 props:{report:Object},
 template:`<section v-if="report" class="beta-report" aria-label="Aggregierte Beta-Rückmeldungen"><h3>Beta-Rückmeldungen</h3><p v-if="report.state==='ZuWenigDaten'">Mindestens fünf freiwillige Rückmeldungen erforderlich.</p><template v-else><p>{{report.responses}} freiwillige Rückmeldungen · kleine Gruppen und Komplementgruppen werden unterdrückt.</p><div class="beta-report-columns"><div v-for="[title,rows] in [['Verständlichkeit',report.clarity],['Hindernisse',report.obstacles],['Verbesserungswünsche',report.wishes]]" :key="title"><h4>{{title}}</h4><dl><template v-for="row in rows" :key="row.label"><dt>{{row.label}}</dt><dd>{{row.count===null?'Unterdrückt':row.count}}</dd></template></dl></div></div></template></section>`
};
