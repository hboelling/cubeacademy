import {nextTick} from 'vue';
import {faces,colors,names,colorNames} from './cube-rules.js';
/** Mobile turn bar. On narrow screens it stays at the bottom edge with the cube right above it, so nobody
 * has to scroll between cube and buttons. On wide screens it is not displayed and changes nothing.
 * In the surrounding <main>, the cube host carries "dock-cube" and the regular turn grid "dock-alt". */
export const DOCK_QUERY='(max-width:850px)';
const RESULT='.victory,.bp-win,.bp-feedback.good,.method-success,.competition-result,.duel-result,.self-result,.il-feedback,.journey-feedback,.bp-feedback';
const LAYOUT='.bp-grid,.ws-layout,.transfer-layout,.alg-layout,.method-board,.self-work,.sp-grid,.il-grid,.tech-layout,.lab-layout,.duel-arena-grid,.competition-play,.journey-test,.pilot-work';
let cubeHidden=false;
export const isNarrow=()=>!!globalThis.matchMedia?.(DOCK_QUERY).matches;
export const turnLabel=m=>colorNames[m[0]]+' '+(m.endsWith('2')?'2×':m.endsWith("'")?'↺':'↻');
export const turnName=m=>names[m[0]]+' ('+colorNames[m[0]]+') '+(m.endsWith('2')?'180 Grad':m.endsWith("'")?'gegen den Uhrzeigersinn':'im Uhrzeigersinn');
/** Derives everything from the docks that really exist, so swapping one dock for another never leaves stale classes. */
function sync(main){
 const docks=[...main.querySelectorAll('.turn-dock')],on=docks.length>0;
 main.classList.toggle('dock-on',on);
 main.classList.toggle('dock-cube-on',on&&!cubeHidden);
 return on;
}
export const TurnDock={
 props:{disabled:Boolean,highlight:{type:String,default:null},next:{type:String,default:null},why:{type:String,default:''},note:{type:String,default:''},canUndo:{type:null,default:null},pad:{type:Boolean,default:true},focusable:Boolean},
 emits:['turn','next','undo','focus'],
 data:()=>({double:false,whyOpen:false,cubeOff:cubeHidden}),
 setup:()=>({faces,colors,names,colorNames,turnLabel,turnName}),
 computed:{
  suffixes(){return this.double?[['2','2×']]:[['','↻'],["'",'↺']];},
  wantsDouble(){return !!this.highlight?.endsWith('2')&&!this.double;}
 },
 watch:{next(){this.whyOpen=false;},pad(){this.double=false;}},
 methods:{
  act(face,suffix){this.double=false;this.$emit('turn',face+suffix);},
  toggleCube(){this.cubeOff=cubeHidden=!cubeHidden;sync(this.main);},
  measure(){this.main?.style.setProperty('--dock-h',this.$el.offsetHeight+'px');}
 },
 mounted(){
  this.main=this.$el.closest('main');if(!this.main)return;
  const started=!this.main.classList.contains('dock-on');sync(this.main);this.measure();
  // An exercise has just begun: bring its task to the top instead of leaving the start button's position.
  if(started&&isNarrow())nextTick(()=>{const task=this.main?.isConnected&&this.main.querySelector(LAYOUT);if(task?.getClientRects().length)task.scrollIntoView({block:'start'});});
  if(globalThis.ResizeObserver){this.observer=new ResizeObserver(()=>this.measure());this.observer.observe(this.$el);}
 },
 updated(){if(this.main)sync(this.main);},
 unmounted(){
  this.observer?.disconnect();const main=this.main;if(!main)return;
  nextTick(()=>{
   if(!main.isConnected||sync(main)||!main.getClientRects().length||!isNarrow())return;
   // The cube returns to its place in the page: show the result instead of an arbitrary scroll position.
   const result=[...main.querySelectorAll(RESULT)].find(e=>e.getClientRects().length);
   result?.scrollIntoView({block:'center'});
  });
 },
 template:`<section class="turn-dock" :class="{'has-pad':pad}" aria-label="Drehleiste">
  <p v-if="why&&whyOpen&&next" class="dock-why">{{why}}</p>
  <div class="dock-bar"><button v-if="pad" type="button" class="dock-tool" :class="{armed:double,recommended:wantsDouble}" :aria-pressed="double" :disabled="disabled" aria-label="Nächste Drehung als halbe Drehung" @click="double=!double">2×</button><button v-if="canUndo!==null" type="button" class="dock-tool" :disabled="!canUndo" aria-label="Rückgängig" @click="$emit('undo')">↶</button>
   <button v-if="next" type="button" class="dock-next" :disabled="disabled" :aria-label="'Nächsten Zug ausführen: '+turnName(next)" @click="$emit('next',next)"><i :style="{background:colors[next[0]]}"></i>{{turnLabel(next)}} drehen</button><span v-else class="dock-note" aria-live="polite">{{double?'Halbe Drehung: Farbe wählen':note}}</span>
   <button v-if="next&&why" type="button" class="dock-tool" :aria-expanded="whyOpen" aria-label="Warum dieser Zug?" @click="whyOpen=!whyOpen">?</button><button type="button" class="dock-tool" :aria-pressed="!cubeOff" :aria-label="cubeOff?'Würfel über der Leiste zeigen':'Würfel über der Leiste ausblenden'" @click="toggleCube">{{cubeOff?'▴':'▾'}}</button></div>
  <div v-if="pad" class="dock-pad"><div v-for="f in faces" :key="f" class="dock-face"><button v-if="focusable" type="button" class="dock-label" :disabled="disabled" :aria-label="'Mitte ansehen: '+colorNames[f]" @click="$emit('focus',f)"><i :style="{background:colors[f]}"></i>{{f}}</button><span v-else class="dock-label" :title="names[f]"><i :style="{background:colors[f]}"></i>{{f}}</span><button v-for="[suffix,sign] in suffixes" :key="suffix" type="button" class="dock-turn" :class="{recommended:highlight===f+suffix||wantsDouble&&highlight[0]===f}" :disabled="disabled" :aria-label="turnName(f+suffix)" @click="act(f,suffix)">{{sign}}</button></div></div>
 </section>`
};
