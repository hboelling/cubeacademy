import {validVoice} from './voice-coach.js';
import {validLive} from './live-check.js';
import {stages} from './beginner-solver.js';
import {validatePlan} from './physical-rules.js';
import {applyMove} from './cube-rules.js';
export function validSession(s){const valid=!!s&&validVoice(s.voice)&&(s.source===undefined||['manual','camera','example'].includes(s.source))&&validatePlan(s.initial,s.phases,stages)&&s.phases.every(p=>Array.isArray(p.groups)&&p.groups.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=100)&&p.groups.reduce((a,b)=>a+b,0)===p.moves.length)&&Number.isSafeInteger(s.cursor)&&s.cursor>=0&&s.cursor<=flatMoves(s).length&&Number.isSafeInteger(s.revision)&&s.revision>=0&&validLive(s.live,s.cursor);if(!valid||s.live?.pending&&s.live.pending.expected!==flatMoves(s)[s.cursor])return false;let state=s.initial;for(let i=0;i<s.phases.length;i++){let offset=0;for(const length of s.phases[i].groups){state=s.phases[i].moves.slice(offset,offset+length).reduce(applyMove,state);offset+=length;if(i>0&&!stages[i-1][1](state))return false;}}return true;}
export const flatMoves=s=>s.phases.flatMap(p=>p.moves);
export const sessionState=s=>flatMoves(s).slice(0,s.cursor).reduce(applyMove,s.initial);
export function locationOf(s){let offset=0;for(let i=0;i<s.phases.length;i++){const p=s.phases[i],end=offset+p.moves.length;if(s.cursor<end){let at=offset;for(let j=0;j<p.groups.length;j++){const next=at+p.groups[j];if(s.cursor<next)return {phase:i,phaseStart:offset,phaseEnd:end,group:j,groupStart:at,groupEnd:next};at=next;}}offset=end;}return {phase:s.phases.length,phaseStart:offset,phaseEnd:offset,group:0,groupStart:offset,groupEnd:offset};}
