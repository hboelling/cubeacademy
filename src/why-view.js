import {modeWhy,techniqueWhy} from './why.js';
/** One sentence stays visible; the depth opens on demand so the cube keeps its place on small screens. */
export const WhyMode={
 props:{mode:{type:String,required:true}},
 computed:{info(){return modeWhy[this.mode]||null;}},
 template:`<section v-if="info" class="why-mode" aria-label="Wozu dieser Modus?"><p class="why-lead"><strong>Wozu?</strong> {{info.lead}}</p><details :key="mode"><summary>Warum so und wann passt es?</summary><dl><dt>Warum so?</dt><dd>{{info.why}}</dd><dt>Wann nutzen?</dt><dd>{{info.when}}</dd></dl></details></section>`
};
export const WhyTechnique={
 props:{id:{type:String,required:true},lead:{type:Boolean,default:true}},
 computed:{info(){return techniqueWhy[this.id]||null;}},
 template:`<div v-if="info" class="why-technique"><p v-if="lead" class="why-lead"><strong>Warum?</strong> {{info.short}}</p><details :key="id"><summary>Genauer verstehen</summary><dl><dt>Warum jetzt?</dt><dd>{{info.now}}</dd><dt>Warum funktioniert das?</dt><dd>{{info.works}}</dd><dt>Häufiger Irrtum</dt><dd>{{info.mistake}}</dd><dt>Daran erkennst du das Ziel</dt><dd>{{info.sign}}</dd></dl></details></div>`
};
