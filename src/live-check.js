// Camera-independent single-turn recognition. Face images are compared modulo in-plane rotation;
// the camera never supplies a move ID. Unknown, contradictory or ambiguous observations do not advance.
import {faces,applyMove,validMove,inverse,colorNames,description} from './cube-rules.js';
import {initialAr,validAr,updateAr} from './ar-coach.js';
import {rotateFace} from './physical-rules.js';
export const legalTurns=faces.flatMap(f=>['',"'",'2'].map(s=>f+s));
export const faceOf=(state,face)=>state.slice(faces.indexOf(face)*9,faces.indexOf(face)*9+9);
export function faceSignature(stickers){let s=stickers,best=s;for(let i=0;i<3;i++){s=rotateFace([...s]).join('');if(s<best)best=s;}return best;}
export function legalObservations(input){return Array.isArray(input)&&input.length<=6&&new Set(input.map(x=>x?.face)).size===input.length&&input.every(x=>x&&faces.includes(x.face)&&typeof x.stickers==='string'&&/^[URFDLB]{9}$/.test(x.stickers)&&x.stickers[4]===x.face);}
export function candidatesFor(base){return [null,...legalTurns].map(move=>{const state=move?applyMove(base,move):base;return {move,state,faces:Object.fromEntries(faces.map(f=>[f,faceSignature(faceOf(state,f))]))};});}
function nextWitness(candidates,observed,base,expected){const taken=new Set(observed.map(o=>o.face)),expectedState=applyMove(base,expected);return faces.filter(f=>!taken.has(f)).map(face=>{const counts=new Map();for(const c of candidates)counts.set(c.faces[face],(counts.get(c.faces[face])||0)+1);const separated=candidates.length**2-[...counts.values()].reduce((s,n)=>s+n*n,0);const changed=faceSignature(faceOf(base,face))!==faceSignature(faceOf(expectedState,face));return {face,score:separated*10+(changed?1:0)};}).sort((a,b)=>b.score-a.score)[0]?.face??null;}
export function recognizeTurn(base,expected,observations=[]){
 if(!validMove(expected)||!legalObservations(observations))return {kind:'invalid',candidates:0,requestFace:null};
 const all=candidatesFor(base),matching=all.filter(c=>observations.every(o=>c.faces[o.face]===faceSignature(o.stickers)));
 if(!matching.length)return {kind:'unknown',candidates:0,requestFace:null,observedFaces:observations.length};
 const count=matching.length,unique=count===1?matching[0]:null;
 const requestFace=nextWitness(matching,observations,base,unique?.move||expected);
 const changedEvidence=unique?observations.filter(o=>unique.faces[o.face]!==faceSignature(faceOf(base,o.face))).length:0;
 // A unique candidate must be corroborated by at least two distinct center-labelled faces.
 // Multiple possible turn IDs (even if visually identical) stay ambiguous.
 if(count===1&&observations.length>=2&&(unique.move===null||changedEvidence>=2)){const actual=matching[0].move;return {kind:actual===expected?'correct':actual===null?'unchanged':'wrong',actual,expected,candidates:1,observedFaces:observations.length,requestFace:null};}
 return {kind:requestFace?'collect':'ambiguous',candidates:count,requestFace,observedFaces:observations.length};
}
export function errorType(actual,expected){if(!actual||!validMove(actual)||!validMove(expected))return null;if(actual[0]!==expected[0])return 'wrongFace';if(actual.endsWith('2')!==expected.endsWith('2'))return 'wrongAmount';return 'wrongDirection';}
export const initialLive=()=>({version:1,verified:0,mistakes:0,recovered:0,pending:null,last:null,ar:initialAr()});
export function validLive(l,cursor){if(l===undefined)return true;if(!l||l.version!==1||!validAr(l.ar)||!['verified','mistakes','recovered'].every(k=>Number.isSafeInteger(l[k])&&l[k]>=0&&l[k]<=1000000))return false;if(l.pending!==null&&(!l.pending||!validMove(l.pending.move)||!validMove(l.pending.expected)||l.pending.cursor!==cursor||typeof l.pending.needsRescan!=='boolean'))return false;if(l.last!==null&&(!l.last||!['correct','wrong','recovered','rescan'].includes(l.last.kind)||!validMove(l.last.expected)||!validMove(l.last.actual)||!Number.isInteger(l.last.observedFaces)||l.last.observedFaces<2||l.last.observedFaces>6||!Number.isSafeInteger(l.last.at)))return false;return true;}
export function liveContext(session,base,expected){const p=session.live?.pending;if(p?.needsRescan)return null;if(p){if(p.cursor!==session.cursor||p.expected!==expected)return null;return {base:applyMove(base,p.move),expected:inverse(p.move),correction:true};}return validMove(expected)?{base,expected,correction:false}:null;}
export function applyLiveCheck(session,base,expected,observations,now=Date.now()){
 const ctx=liveContext(session,base,expected);if(!ctx)return {kind:'blocked'};
 const result=recognizeTurn(ctx.base,ctx.expected,observations);if(!['correct','wrong'].includes(result.kind))return result;
 const live=JSON.parse(JSON.stringify(session.live||initialLive()));const bump=k=>live[k]=Math.min(1000000,live[k]+1);let cursor=session.cursor,kind=result.kind;
 if(result.kind==='correct'){if(ctx.correction){bump('recovered');live.pending=null;kind='recovered';}else{bump('verified');cursor++;}}
 else{bump('mistakes');if(ctx.correction){live.pending={...live.pending,needsRescan:true};kind='rescan';}else live.pending={move:result.actual,expected:ctx.expected,cursor,needsRescan:false};}
 live.ar=updateAr(live.ar,kind);live.last={kind,actual:result.actual,expected:ctx.expected,observedFaces:result.observedFaces,at:now};return {...result,kind,session:{...session,cursor,live}};
}
export function feedback(live){const last=live?.last;if(!last)return null;const p=live.pending;
 if(p?.needsRescan)return {tone:'warn',title:'Weitere Abweichung erkannt',text:'Bei der Korrektur passt ein anderer Zug zu den Beobachtungen. Der tatsächliche Zustand ist jetzt unsicher. Bitte erfasse den Würfel neu; der Lernschritt bleibt unverändert.'};
 if(p){const type=errorType(p.move,p.expected),title={wrongFace:'Falsche Ebene erkannt',wrongAmount:'Falscher Drehwinkel erkannt',wrongDirection:'Falsche Drehrichtung erkannt'}[type];const text=type==='wrongFace'?`Die ${colorNames[p.move[0]]}-Ebene wurde statt der ${colorNames[p.expected[0]]}-Ebene gedreht.`:type==='wrongAmount'?`Erkannt wurde ${description(p.move).direction}, benötigt wird ${description(p.expected).direction}.`:`Die ${colorNames[p.move[0]]}-Ebene wurde in die entgegengesetzte Richtung gedreht.`;return {tone:'warn',title,text:text+' Führe zunächst den Gegenzug '+inverse(p.move)+' aus, damit der ursprüngliche Zustand wiederhergestellt wird.'};}
 if(last.kind==='recovered')return {tone:'good',title:'Abweichung korrigiert',text:'Der ursprüngliche Würfelzustand passt wieder zu den Beobachtungen. Jetzt kannst du den eigentlichen Lernzug erneut versuchen.'};
 if(last.kind==='correct')return {tone:'good',title:'Drehung erkannt',text:'Die beobachteten Flächen passen eindeutig zum erwarteten Einzelzug. Der Lernstand wurde weitergeschaltet.'};return null;
}
// Filter for a centered, fully recognized face: four repeated, confident readings over >= 450 ms.
export function stableObservation(previous,readings,requested,now){const valid=Array.isArray(readings)&&readings.length===9&&readings.every(r=>faces.includes(r.color)&&Number.isFinite(r.confidence)&&r.confidence>=.70)&&readings[4].color===requested;if(!valid)return {tracker:null,observation:null};const stickers=readings.map(r=>r.color).join(''),key=faceSignature(stickers);const continuing=previous?.key===key&&previous.face===requested&&now>=previous.last&&now-previous.last<=700;const tracker=continuing?{...previous,count:previous.count+1,last:now}:{key,face:requested,count:1,first:now,last:now};return {tracker,observation:tracker.count>=4&&now-tracker.first>=450?{face:requested,stickers}:null};}
