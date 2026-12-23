import {applyMove,stateFromMoves,scramble,validMove,SOLVED} from './cube-rules.js';
import {correctPieces} from './duel-rules.js';
export const DAY=86400000, COUNTDOWN=3000, ROUND_LIMIT=20*60*1000, MAX_PLAYERS=200, MAX_MOVES=5000;
const dateKey=ms=>new Date(ms).toISOString().slice(0,10);
export const formatTime=ms=>ms==null?'—':(Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(Math.floor(ms/10)%100).padStart(2,'0'));
export const leagueLevels=[{name:'Bronze',min:0,next:200},{name:'Silber',min:200,next:400},{name:'Gold',min:400,next:700},{name:'Meister',min:700,next:null}];
export const leagueFor=points=>[...leagueLevels].reverse().find(l=>points>=l.min)||leagueLevels[0];
export function calendar(now=Date.now()){
 const d=new Date(now),day=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()),week=day-((d.getUTCDay()+6)%7)*DAY;
 return {day,week,dayId:'daily-'+dateKey(day),tournamentId:'tournament-'+dateKey(week),weekEnd:week+7*DAY,dayEnd:day+DAY,dailyIds:Array.from({length:7},(_,i)=>'daily-'+dateKey(week+i*DAY))};
}
export function eventSpec(kind,now=Date.now(),demo=false){
 const c=calendar(now);
 if(kind==='daily')return {id:c.dayId,kind,startsAt:c.day,endsAt:c.dayEnd,lengths:[demo?3:5],name:'Tagesherausforderung'};
 if(kind==='tournament')return {id:c.tournamentId,kind,startsAt:c.week,endsAt:c.weekEnd,lengths:demo?[3,4,5]:[5,12,25],name:'Wochen-Cup'};
 return null;
}
export class CompetitionError extends Error{constructor(code,status=409){super(code);this.code=code;this.status=status;}}
const requireRule=(ok,code,status=409)=>{if(!ok)throw new CompetitionError(code,status);};
const idOK=s=>typeof s==='string'&&/^[a-f0-9-]{36}$/i.test(s);
export function createEvent(spec,generate=scramble){
 const rounds=spec.lengths.map(n=>{let seq;do{seq=generate(n);}while(stateFromMoves(seq)===SOLVED);return stateFromMoves(seq);});
 return {_id:spec.id,name:spec.name,kind:spec.kind,state:'Offen',startsAt:spec.startsAt,endsAt:spec.endsAt,rounds,players:[],revision:0};
}
export const effectiveState=(event,player,now)=>!player?'Nicht gestartet':player.state==='Beendet'||player.state==='Aufgegeben'?player.state:now>=event.endsAt||player.state==='Aktiv'&&now>=player.roundExpiresAt?'Abgelaufen':player.state;
export function beginRound(event,identity,round,now){
 requireRule(now>=event.startsAt&&now<event.endsAt,'COMPETITION_CLOSED');
 requireRule(Number.isInteger(round)&&round>=0&&round<event.rounds.length,'COMPETITION_INVALID_ROUND',400);
 let p=event.players.find(p=>p.player===identity._id);
 if(!p){
  requireRule(event.registrationClosed!==true,'COMPETITION_REGISTRATION_CLOSED');
  requireRule(round===0,'COMPETITION_INVALID_ROUND',400);
  requireRule(event.players.length<MAX_PLAYERS,'COMPETITION_FULL');
  p={player:identity._id,name:identity.name,state:'Bereit',round:0,rounds:[],facelets:null,moves:0,startsAt:null,roundExpiresAt:null,finishedAt:null,lastActionId:null};event.players.push(p);
 }
 const state=effectiveState(event,p,now);
 // Replays, concurrent start requests and reconnections cannot restart a timed round.
 if(state==='Aktiv'&&p.round===round)return false;
 requireRule(state==='Bereit'&&p.rounds.length===round,'COMPETITION_ALREADY_STARTED');
 const startsAt=now+COUNTDOWN;requireRule(startsAt<event.endsAt,'COMPETITION_CLOSED');
 Object.assign(p,{state:'Aktiv',round,facelets:event.rounds[round],moves:0,startsAt,roundExpiresAt:Math.min(event.endsAt,startsAt+ROUND_LIMIT),lastActionId:null});
 event.revision++;return true;
}
export function submitTurn(event,identity,input,now){
 requireRule(validMove(input.move)&&Number.isSafeInteger(input.seq)&&input.seq>=0&&Number.isInteger(input.round)&&idOK(input.actionId),'COMPETITION_INVALID_MOVE',400);
 const p=event.players.find(p=>p.player===identity._id);requireRule(p,'COMPETITION_NOT_STARTED',404);
 if(p.lastActionId===input.actionId&&p.round===input.round)return false;
 requireRule(effectiveState(event,p,now)==='Aktiv'&&now>=p.startsAt,'COMPETITION_NOT_ACTIVE');
 requireRule(p.round===input.round&&p.moves===input.seq&&p.moves<MAX_MOVES,'COMPETITION_CONFLICT');
 p.facelets=applyMove(p.facelets,input.move);p.moves++;p.lastActionId=input.actionId;event.revision++;
 if(p.facelets===SOLVED){
  p.rounds.push({durationMs:Math.max(1,now-p.startsAt),moves:p.moves});
  if(p.rounds.length===event.rounds.length){p.state='Beendet';p.finishedAt=now;}
  else p.state='Bereit';
 }
 return true;
}
export function abandon(event,identity,now){
 const p=event.players.find(p=>p.player===identity._id);requireRule(p,'COMPETITION_NOT_STARTED',404);
 if(!['Aktiv','Bereit'].includes(effectiveState(event,p,now)))return false;
 p.state='Aufgegeben';event.revision++;return true;
}
export const resultOf=p=>({durationMs:p.rounds.reduce((sum,r)=>sum+r.durationMs,0),moves:p.rounds.reduce((sum,r)=>sum+r.moves,0)});
const compareResult=(a,b)=>a.durationMs-b.durationMs||a.moves-b.moves;
function ranked(rows,compare){rows.sort((a,b)=>compare(a,b)||a.name.localeCompare(b.name));return rows.map((r,i)=>({...r,rank:i&&compare(r,rows[i-1])===0?0:i+1})).map((r,i,rows)=>{if(!r.rank){let j=i-1;while(!rows[j].rank)j--;return {...r,rank:rows[j].rank};}return r;});}
export const rankEvent=e=>ranked(e.players.filter(p=>p.state==='Beendet').map(p=>({player:p.player,name:p.name,rankingVisible:p.rankingVisible!==false,finishedAt:p.finishedAt,...resultOf(p)})),compareResult);
export function pointsFor(kind,rank){const base=kind==='daily'?100:300,bonus=([50,30,10][rank-1]||0)*(kind==='tournament'?3:1);return base+bonus;}
export function rankSeason(events){
 const rows=new Map();
 for(const event of events){for(const result of rankEvent(event)){
  const r=rows.get(result.player)||{player:result.player,name:result.name,points:0,daily:0,tournaments:0,durationMs:0};
  r.points+=pointsFor(event.kind,result.rank);r[event.kind==='daily'?'daily':'tournaments']++;r.durationMs+=result.durationMs;r.name=result.name;r.rankingVisible=result.rankingVisible;rows.set(result.player,r);
 }}
 const compare=(a,b)=>b.points-a.points||b.tournaments-a.tournaments||a.durationMs-b.durationMs;
 const global=ranked([...rows.values()].map(r=>({...r,league:leagueFor(r.points).name})),compare);
 const positions=new Map();
 for(const level of leagueLevels)for(const r of ranked(global.filter(r=>r.league===level.name),compare))positions.set(r.player,r.rank);
 return global.map(r=>({...r,leagueRank:positions.get(r.player)}));
}
export function publicRows(rows,identity,limit=50){
 const expose=({player,rankingVisible,...r})=>({...r,isYou:player===identity._id});
 const visible=rows.filter(r=>r.rankingVisible!==false||r.player===identity._id);
 return {rows:visible.slice(0,limit).map(expose),own:rows.find(r=>r.player===identity._id)?expose(rows.find(r=>r.player===identity._id)):null,count:visible.length};
}
export function publicSeason(events,identity){const rows=rankSeason(events);return {...publicRows(rows,identity),leagues:Object.fromEntries(leagueLevels.map(l=>[l.name,publicRows(rows.filter(r=>r.league===l.name),identity)]))};}
export function publicEvent(event,identity,now){
 const p=event.players.find(p=>p.player===identity._id),state=effectiveState(event,p,now);
 return {id:event._id,kind:event.kind,name:event.name,state:now>=event.endsAt?'Beendet':'Offen',registrationClosed:event.registrationClosed===true,startsAt:event.startsAt,endsAt:event.endsAt,roundCount:event.rounds.length,participants:event.players.length,revision:event.revision,serverNow:now,
  standings:publicRows(rankEvent(event),identity),
  run:p?{state,round:p.round,rounds:p.rounds.map(r=>({...r})),facelets:p.facelets,moves:p.moves,startsAt:p.startsAt,roundExpiresAt:p.roundExpiresAt,finishedAt:p.finishedAt,correct:p.facelets?correctPieces(p.facelets):0,...(state==='Beendet'?{result:resultOf(p)}:{})}:null};
}
export function recordResult(records,event,p){
 const next={...(records||{})};if(p.state!=='Beendet')return next;
 const result={eventId:event._id,finishedAt:p.finishedAt,...resultOf(p)};
 const old=next[event.kind]||{};
 const time=old.time==null||compareResult(result,old.time)<0?result:old.time;
 const moves=old.moves==null||result.moves<old.moves.moves||result.moves===old.moves.moves&&result.durationMs<old.moves.durationMs?result:old.moves;
 next[event.kind]={time,moves};return next;
}
