// Structured, optional feedback only. No comments, contact information or client-reported success.
export const betaClarity=Object.freeze(['Klar','Teilweise klar','Unklar']);
export const betaObstacles=Object.freeze(['Kein Hindernis','Drehrichtung','Steine erkennen','Warum dieser Zug?','Algorithmen merken','Ohne Hilfe lösen','Bedienung / Technik']);
export const betaWishes=Object.freeze(['Mehr Beispiele','Langsamere Animationen','Mehr Warum-Erklärungen','Mehr selbstständige Übungen','Bedienung vereinfachen','Keine Änderung']);
export const emptyBeta=()=>({feedback:null});
export function cleanBeta(raw){
 const f=raw?.feedback;
 if(!f||!betaClarity.includes(f.clarity)||!betaObstacles.includes(f.obstacle)||!betaWishes.includes(f.wish)||!Number.isSafeInteger(f.updatedAt)||f.updatedAt<0)return emptyBeta();
 return {feedback:{clarity:f.clarity,obstacle:f.obstacle,wish:f.wish,updatedAt:f.updatedAt}};
}
export function betaAction(raw,input,now=Date.now()){
 const allowed=['kind','revision','actionId'];
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 if(input.kind==='delete'&&Object.keys(input).every(k=>allowed.includes(k)))return emptyBeta();
 if(input.kind!=='submit'||Object.keys(input).some(k=>![...allowed,'clarity','obstacle','wish','consent'].includes(k))||input.consent!==true)return null;
 if(!betaClarity.includes(input.clarity)||!betaObstacles.includes(input.obstacle)||!betaWishes.includes(input.wish))return null;
 return {feedback:{clarity:input.clarity,obstacle:input.obstacle,wish:input.wish,updatedAt:now}};
}
// One latest voluntarily submitted response per approved participant. Suppress small cells and complements.
export function aggregateBetaFeedback(profiles){
 const rows=profiles.map(cleanBeta).map(p=>p.feedback).filter(Boolean);
 if(rows.length<5)return {state:'ZuWenigDaten',minimum:5};
 const counts=(key,values)=>values.map(label=>{
  const n=rows.filter(r=>r[key]===label).length;
  return {label,count:n>=5&&rows.length-n>=5?n:null};
 });
 return {state:'Bereit',responses:rows.length,clarity:counts('clarity',betaClarity),obstacles:counts('obstacle',betaObstacles),wishes:counts('wish',betaWishes)};
}
