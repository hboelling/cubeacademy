import {colorNames,description,validMove} from './cube-rules.js';
export const voiceDefaults=()=>({version:1,rate:1,autoExplain:true});
export function validVoice(v){return v===undefined||!!v&&v.version===1&&[.8,1,1.2].includes(v.rate)&&typeof v.autoExplain==='boolean';}
export const commandLabels={check:'Weiter / Prüfen',repeat:'Wiederholen',why:'Warum diese Drehung?',help:'Mehr Hilfe',pause:'Pause',stop:'Stopp'};
const phrases={check:['weiter','prüfen','jetzt prüfen','fertig','drehung prüfen','ich bin fertig'],repeat:['wiederholen','noch einmal','noch mal','nochmal','sag es nochmal','bitte wiederholen'],why:['warum','warum diese drehung','warum dieser zug','erklären','erkläre den zug'],help:['hilfe','mehr hilfe','hilf mir'],pause:['pause','pausieren','prüfung abbrechen'],stop:['stopp','stop','sprache aus','sprachcoach aus']};
export function parseVoiceCommand(text){if(typeof text!=='string'||text.length>120)return null;const normalized=text.normalize('NFKC').toLowerCase().trim().replace(/[.!?,:;]+$/g,'').replace(/\s+/g,' ');return Object.keys(phrases).find(k=>phrases[k].includes(normalized))||null;}
export function facePrompt(face){return colorNames[face]?'Zeige jetzt die Seite mit der Mitte '+colorNames[face]+'. Halte sie ruhig im Raster. Drehe dabei keine weitere Ebene.':'';}
export function movePrompt({move,correction=false,level=3,reason='',autoExplain=false,demo=false}){if(!validMove(move))return '';const detail=level===1&&!correction?'Nächster Zug: '+move[0]+(move.endsWith('2')?' zwei':move.endsWith("'")?' Strich':'')+'. Versuche ihn selbstständig.':description(move).detail;return (correction?'Korrektur. ':'')+detail+(autoExplain&&level===3&&!correction&&reason?' '+reason:'')+(demo?' Sage weiter, um einen richtigen Zug zu simulieren.':' Sage weiter, sobald du die Drehung ausgeführt hast.');}
/** Voice commands never directly change cube state. The caller routes check to the existing observation pipeline. */
export function commandDecision(command,{finished=false,context=true,busy=false,armed=false,demo=false,camera='off'}={}){
 if(command==='stop')return 'stop';if(command==='pause')return busy?'busy':'pause';
 if(command==='repeat'||command==='why')return command;
 if(command==='help')return !context||finished?'unavailable':busy||armed?'busy':'help';
 if(command==='check'){if(finished||!context)return 'unavailable';if(busy||armed)return 'busy';if(demo)return 'simulate';return camera==='on'?'check':'camera';}
 return 'unknown';
}
