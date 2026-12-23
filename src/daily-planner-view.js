import {computed,ref} from 'vue';
import {plannerView} from './daily-planner.js';

export const DailyPlannerView={
 props:{profile:Object,now:Number,busy:Boolean,offline:Boolean,action:Function},
 emits:['launch'],
 setup(props){
  const view=computed(()=>plannerView(props.profile,props.now));
  const locked=computed(()=>props.busy||props.offline);
  const error=ref('');
  const setTarget=async target=>{
   if(locked.value)return;
   error.value='';
   if(!await props.action({kind:'target',target}))error.value='Das Tagesziel konnte nicht gespeichert werden.';
  };
  const buttonText=t=>t?.conflict?'Offene Übung ansehen':t?.resume?'Übung fortsetzen':'Übung starten';
  return {view,locked,error,setTarget,buttonText};
 },
 template:`
 <section class="daily-planner" aria-label="Persönlicher Tagesplan">
  <div class="daily-planner-top">
   <div class="panel planner-next">
    <span class="eyebrow">DEIN NÄCHSTER LERNSCHRITT</span>
    <template v-if="view.done"><h2>Tagesplan geschafft!</h2><p>Du hast alle heutigen Lernziele nachweislich erreicht. Morgen wartet ein neuer, auf dich abgestimmter Plan.</p><div class="planner-success" role="status">✓ {{view.completed}} von {{view.tasks.length}} Aufgaben abgeschlossen</div></template>
    <template v-else-if="view.next">
     <div class="planner-module">{{view.next.module}}</div><h2>{{view.next.title}}</h2><p>{{view.next.reasonText}}</p>
     <div class="planner-criterion"><strong>Dein Ziel</strong><span>{{view.next.criteria}}</span></div>
     <button class="btn primary" :disabled="locked" @click="$emit('launch',null)">{{view.prepared?buttonText(view.next):'Tagesplan beginnen'}}</button>
    </template>
    <template v-else><h2>Dein Lernplan</h2><p>Aktuell ist keine offene Aufgabe verfügbar. Deine bisherigen Ergebnisse bleiben gespeichert.</p></template>
    <small v-if="!view.prepared" class="planner-note">Erfolge zählen ab dem Start deines Plans. Du kannst die Reihenfolge selbst wählen.</small>
   </div>
   <div class="panel planner-today">
    <span class="eyebrow">DEIN TAGESZIEL</span>
    <div class="journey-count">{{view.completed}} <small>/ {{view.tasks.length}}</small></div>
    <div class="journey-meter" role="progressbar" :aria-valuenow="view.completed" :aria-valuemax="view.tasks.length" aria-valuemin="0" aria-label="Abgeschlossene Tagesaufgaben"><i :style="{width:(view.tasks.length?view.completed/view.tasks.length*100:0)+'%'}"></i></div>
    <div class="planner-stats"><div><strong>{{view.streak}}</strong><small> Tage in Folge</small></div><div><strong>{{view.days}}</strong><small> Pläne geschafft</small></div></div>
    <label class="planner-select">Aufgaben pro Tag<select :value="view.target" :disabled="locked" @change="setTarget(Number($event.target.value))"><option v-for="n in [1,2,3]" :key="n" :value="n">{{n}} Aufgabe{{n===1?'':'n'}}</option></select></label>
    <small>{{view.prepared?'Änderungen gelten ab dem nächsten Plan.':'Wähle die Länge deiner täglichen Lernrunde.'}} Neuer Tag um 00:00 UTC.</small>
    <p v-if="error" class="journey-error" role="alert">{{error}}</p>
   </div>
  </div>
  <div class="panel planner-agenda">
   <div class="journey-section-title"><div><h2>Dein Plan für heute</h2><p>{{view.prepared?'Dein Plan bleibt heute bestehen.':'Vorschlag aus deinem Lernstand'}}</p></div><span class="planner-counter">{{view.completed}} / {{view.tasks.length}} erledigt</span></div>
   <ol class="planner-list">
    <li v-for="(task,i) in view.tasks" :key="task.key" :class="{completed:task.completed}">
     <span class="planner-step" aria-hidden="true">{{task.completed?'✓':i+1}}</span>
     <div class="planner-task-info"><small>{{task.module}}</small><strong>{{task.title}}</strong><p>{{task.criteria}}</p><small v-if="task.conflict&&!task.completed">Eine andere Übung ist noch offen.</small></div>
     <span v-if="task.completed" class="planner-done">Erreicht</span>
     <button v-else class="btn outline" :disabled="locked||!task.available" @click="$emit('launch',task.key)">{{buttonText(task)}}</button>
    </li>
   </ol>
   <small class="planner-note">Deine bestehenden Übungs-XP zählen wie gewohnt. Der Tagesplan vergibt keine doppelten XP.</small>
  </div>
  <details v-if="view.history.length" class="panel planner-history"><summary>Deine Lernroutine</summary>
   <div class="planner-history-days"><div v-for="day in view.history.slice(0,7)" :key="day.day" :class="{complete:day.done===day.target}"><span>{{day.day.slice(8,10)}}.{{day.day.slice(5,7)}}.</span><strong>{{day.done}} / {{day.target}}</strong><small>{{day.done===day.target?'Geschafft':'Offen'}}</small></div></div>
   <p>{{view.days>=7?'Du hast das Abzeichen „Drangeblieben“ verdient.':view.days>=3?'Du hast das Abzeichen „Lernroutine aufgebaut“ verdient. Nächstes Ziel: sieben vollständige Pläne.':'Dein erstes Routine-Abzeichen erreichst du nach drei vollständigen Tagesplänen.'}}</p>
  </details>
 </section>`
};
