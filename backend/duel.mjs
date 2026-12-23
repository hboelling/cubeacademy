import {randomInt,randomUUID} from 'node:crypto';
import {fail} from './errors.mjs';
import {mutate} from './objy.mjs';
import {applyMove,stateFromMoves,scramble,validMove,SOLVED} from '../src/cube-rules.js';
import {duelStats,CODE_PATTERN,normalCode,duelLesson,duelSequence,validDuelLesson} from '../src/duel-rules.js';
import {createExercise,variantsFor,objectiveMet} from '../src/course.js';
const WAIT=15*60*1000,DURATION=30*60*1000,COUNTDOWN=5000,MAX_MOVES=5000;
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codeGen=()=>Array.from({length:8},()=>alphabet[randomInt(alphabet.length)]).join('');
const actionIdOK=s=>typeof s==='string'&&/^[a-f0-9-]{36}$/.test(s);
const member=(p,initial)=>({player:p._id,name:p.name,facelets:initial,seq:0,finishedAt:null,forfeited:false,lastActionId:null});
const collection='duels';
export class DuelService{
 constructor(db,now=Date.now){this.db=db;this.now=now;}
 code(input){const c=normalCode(input);if(!CODE_PATTERN.test(c))fail(400,'DUEL_INVALID_CODE');return c;}
 slot(m,p){return m.players.findIndex(s=>s.player===p._id);}
 requireMember(m,p){const i=this.slot(m,p);if(i<0)fail(404,'DUEL_NOT_FOUND');return i;}
 expire(m){
  if(['Beendet','Abgebrochen'].includes(m.state))return false;
  if(this.now()<m.expiresAt)return false;
  m.state=m.state==='Wartend'?'Abgebrochen':'Beendet';m.endedAt=this.now();m.endReason='Zeitlimit';m.revision++;return true;
 }
 async view(m,p){
  const you=this.requireMember(m,p),lesson=duelLesson(m);
  const players=await Promise.all(m.players.map(async(s,i)=>{
   const subject=i===you?p:s.player?(await this.db.read('players',s.player))?.data:null;
   const available=i===you||subject?.state==='Aktiv';
   const facelets=available?s.facelets:stateFromMoves(duelSequence(m));
   return {name:available?subject.name:(s.player?'Nicht verfügbares Konto':'Gelöschtes Konto'),facelets,moves:available?s.seq:0,finishedAt:available?s.finishedAt:null,forfeited:available?s.forfeited:true,...duelStats(facelets,lesson)};
  }));
  return {code:m._id,state:m.state,revision:m.revision,you,startsAt:m.startsAt,expiresAt:m.expiresAt,endedAt:m.endedAt,endReason:m.endReason,winner:m.winner,serverNow:this.now(),lesson,scramble:lesson?[]:[...duelSequence(m)],players};
 }
 async create(p,input){
  const lesson=input.lesson??null,length=input.difficulty;
  if(lesson!==null&&!validDuelLesson(lesson))fail(400,'INVALID_LESSON');
  if(lesson===null&&![5,12,25].includes(length))fail(400,'DUEL_INVALID_DIFFICULTY');
  let seq;if(lesson){const vs=variantsFor(lesson);seq=createExercise(lesson,vs[randomInt(vs.length)]).startSeq;}else{seq=scramble(length);while(stateFromMoves(seq)===SOLVED)seq=scramble(length);}
  const initial=stateFromMoves(seq),now=this.now();
  for(let i=0;i<5;i++){
   const code=codeGen(),m={_id:code,name:'Cube-Duell '+code,state:'Wartend',revision:0,createdAt:now,expiresAt:now+WAIT,startsAt:null,endedAt:null,endReason:null,winner:null,scramble:lesson?{lesson,moves:seq}:seq,players:[member(p,initial)]};
   try{await this.db.create(collection,m);return this.view(m,p);}catch(e){if(![409,412].includes(e.status))throw e;}
  }
  fail(503,'DUEL_CREATE_FAILED');
 }
 async join(p,input){
  const code=this.code(input.code);
  const row=await this.db.read(collection,code);if(!row)fail(404,'DUEL_NOT_FOUND');
  const m=await mutate(this.db,collection,code,m=>{
   if(this.slot(m,p)>=0)return this.expire(m)?m:null;
   if(m.state!=='Wartend'||m.expiresAt<=this.now()||m.players.length!==1)fail(409,'DUEL_FULL');
   m.players.push(member(p,stateFromMoves(duelSequence(m))));m.state='Aktiv';m.startsAt=this.now()+COUNTDOWN;m.expiresAt=m.startsAt+DURATION;m.revision++;return m;
  },8);
  return this.view(m,p);
 }
 async get(p,codeInput){
  const code=this.code(codeInput);const row=await this.db.read(collection,code);if(!row)fail(404,'DUEL_NOT_FOUND');this.requireMember(row.data,p);
  let m=row.data;if(!['Beendet','Abgebrochen'].includes(m.state)&&this.now()>=m.expiresAt)m=await mutate(this.db,collection,code,d=>this.expire(d)?d:null,8);
  return this.view(m,p);
 }
 async turn(p,input){
  const code=this.code(input.code);
  if(!validMove(input.move)||!Number.isSafeInteger(input.seq)||input.seq<0||!actionIdOK(input.actionId))fail(400,'DUEL_INVALID_MOVE');
  const m=await mutate(this.db,collection,code,m=>{
   const i=this.requireMember(m,p),s=m.players[i];
   // Replay of the latest accepted move is safe, even after finishing.
   if(s.lastActionId===input.actionId)return null;
   const now=this.now();
   if(m.state!=='Aktiv'||now<m.startsAt||now>=m.expiresAt||s.finishedAt!==null||s.forfeited)fail(409,'DUEL_NOT_ACTIVE');
   if(input.seq!==s.seq||s.seq>=MAX_MOVES)fail(409,'DUEL_MOVE_CONFLICT');
   s.facelets=applyMove(s.facelets,input.move);s.seq++;s.lastActionId=input.actionId;
   if(duelLesson(m)?objectiveMet(duelLesson(m),s.facelets):s.facelets===SOLVED){s.finishedAt=now;if(m.winner===null)m.winner=i;if(m.players.every(x=>x.finishedAt!==null||x.forfeited)){m.state='Beendet';m.endedAt=now;m.endReason='Gelöst';}}
   m.revision++;return m;
  },8);
  return this.view(m,p);
 }
 async leave(p,input){
  const code=this.code(input.code);
  const m=await mutate(this.db,collection,code,m=>{
   const i=this.requireMember(m,p);if(['Beendet','Abgebrochen'].includes(m.state))return null;
   if(this.expire(m))return m;
   if(m.state==='Wartend'){m.state='Abgebrochen';m.endReason='Lobby geschlossen';}
   else{const s=m.players[i];if(s.finishedAt===null)s.forfeited=true;if(m.winner===null)m.winner=1-i;m.state='Beendet';m.endReason='Aufgabe';}
   m.endedAt=this.now();m.revision++;return m;
  },8);
  return this.view(m,p);
 }
}
