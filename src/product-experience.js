/** V40: preferences and explicitly unverified guest learning history.
 * No achievement, score, elapsed time or account identity is accepted here. */
import {required} from './course.js';
import {beginnerView} from './beginner-path.js';
import {workshopView} from './workshop.js';

export const ENTRY_FOCUS=['Anfangen','Vertiefen','Wettkampf'];
const ids=required.map(l=>l.id);
const ownKeys=(v,keys)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const validList=v=>Array.isArray(v)&&v.length<=ids.length&&v.every(x=>typeof x==='string'&&ids.includes(x))&&new Set(v).size===v.length;
const validCount=v=>Number.isInteger(v)&&v>=0&&v<=5;
export const emptyExperience=()=>({version:1,focus:null,guest:null});
export function cleanGuestSummary(v){
 if(!ownKeys(v,['completed','mastered','intro','guided','solo','focus'])||!validList(v.completed)||!validList(v.mastered)||v.mastered.some(x=>!v.completed.includes(x))||!validCount(v.intro)||typeof v.guided!=='boolean'||typeof v.solo!=='boolean'||(v.guided&&v.intro!==5)||(v.solo&&!v.guided)||!(v.focus===null||ENTRY_FOCUS.includes(v.focus)))return null;
 return {completed:ids.filter(x=>v.completed.includes(x)),mastered:ids.filter(x=>v.mastered.includes(x)),intro:v.intro,guided:v.guided,solo:v.solo,focus:v.focus};
}
export function hasGuestLearning(v){return !!(v&&(v.completed.length||v.intro||v.guided||v.solo));}
export function cleanExperience(v){
 const p=emptyExperience();if(v?.version!==1)return p;
 if(ENTRY_FOCUS.includes(v.focus))p.focus=v.focus;
 const summary=cleanGuestSummary(v.guest?.summary),at=v.guest?.importedAt;
 if(summary&&hasGuestLearning(summary)&&Number.isSafeInteger(at)&&at>0&&at<=8640000000000000)p.guest={summary,importedAt:at};
 return p;
}
export function guestSummary(profile){
 const b=beginnerView(profile.beginner);
 return cleanGuestSummary({completed:profile.completed,mastered:profile.mastered,intro:b.completed,guided:b.guidedDone,solo:b.done,focus:cleanExperience(profile.experience).focus});
}
export function experienceAction(raw,input,now=Date.now()){
 const p=cleanExperience(raw);
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const fields=Object.keys(input).filter(k=>k!=='revision'&&k!=='actionId');
 if(input.kind==='choose'&&fields.length===2&&fields.includes('focus')&&ENTRY_FOCUS.includes(input.focus))return {...p,focus:input.focus};
 if(input.kind==='importGuest'&&fields.length===2&&fields.includes('summary')&&Number.isSafeInteger(now)&&now>0&&now<=8640000000000000){
  const summary=cleanGuestSummary(input.summary);if(!hasGuestLearning(summary))return null;
  if(p.guest&&JSON.stringify(p.guest.summary)===JSON.stringify(summary))return p;
  return {...p,focus:p.focus||summary.focus||'Vertiefen',guest:{summary,importedAt:now}};
 }
 return null;
}
export function homeRecommendation(profile,now=Date.now()){
 const b=beginnerView(profile.beginner),experience=cleanExperience(profile.experience);
 // A started beginner path takes precedence over any self-reported history.
 if(b.started&&!b.done)return {route:'beginner',title:'Deinen ersten Würfel weiterlernen',reason:b.introDone?(b.guidedDone?'Jetzt probierst du es selbst.':'Wir lösen gemeinsam einen ganzen Würfel.'):'Grundlagen: '+b.completed+' von 5 Aufgaben geschafft.',action:'Anfängerpfad fortsetzen'};
 if(experience.focus==='Wettkampf')return {route:'competition',title:'Deine nächste Herausforderung',reason:'Vergleiche dich im Wettbewerb oder übe vorher in der Academy.',action:'Zum Wettkampf'};
 if(profile.journey?.active)return {route:'diagnostic',title:'Deinen Einstiegstest fortsetzen',reason:'Deine bisherigen Antworten bleiben erhalten.',action:'Test fortsetzen'};
 if(!b.done&&!profile.completed.length&&experience.focus!=='Vertiefen'&&!experience.guest)return {route:'beginner',title:'Dein erster gelöster Würfel',reason:'Lerne die Steine und Drehungen kennen. Danach löst du mit dem Coach deinen ersten Würfel.',action:'Anfängerpfad starten'};
 if(!b.done&&!profile.completed.length&&!profile.journey?.latest)return {route:'diagnostic',title:'Finde deinen passenden Lernstart',reason:experience.guest?'Deine Gast-Lernhistorie ist übernommen. Der Einstiegstest hilft, dein Können im Konto einzuordnen.':'Ein kurzer Einstiegstest findet heraus, was du bereits kannst.',action:'Einstiegstest starten'};
 const w=workshopView(profile,now);
 return {route:'workshop',title:w.active&&!w.replay?.finished?'Deine offene Lernübung':w.next?.title||'Deine nächste Übung',reason:w.active&&!w.replay?.finished?'Setze dort fort, wo du aufgehört hast.':w.next?.reason||'Trainiere dein Würfelverständnis an einer neuen Stellung.',action:'Lernwerkstatt öffnen'};
}
export const feedbackCategories=['Lernanleitung','Bedienung','Technisches Problem','Idee'];
export function feedbackLink(category,message){
 if(!feedbackCategories.includes(category)||typeof message!=='string'||!message.trim()||message.length>1000)return null;
 return 'mailto:info@spoo-group.com?subject='+encodeURIComponent('Cube Academy – '+category)+'&body='+encodeURIComponent(message.trim().replace(/\r\n?/g,'\n'));
}
