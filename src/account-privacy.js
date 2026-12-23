export const GUEST_KEYS=Object.freeze(['cubeAcademy.profile.v2','cubeAcademy.session.v2','cubeAcademy.physical.v1','cubeAcademy.physical.draft.v1','cubeAcademy.competitionDemo.v1']);
export const GUEST_SESSION_KEYS=Object.freeze(['cubeAcademy.duelCode']);
export function guestData(local,session){
 const read=(storage,keys)=>Object.fromEntries(keys.flatMap(k=>{const value=storage.getItem(k);if(value===null)return [];try{return [[k,JSON.parse(value)]];}catch{return [[k,value]];}}));
 return {format:'Cube Academy Gastdaten',version:1,local:read(local,GUEST_KEYS),session:read(session,GUEST_SESSION_KEYS)};
}
export function clearGuestData(local,session){for(const k of GUEST_KEYS)local.removeItem(k);for(const k of GUEST_SESSION_KEYS)session.removeItem(k);}
export function downloadData(data,filename){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
