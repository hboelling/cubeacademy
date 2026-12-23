import {randomInt} from 'node:crypto';
import {ApiError,fail} from './errors.mjs';
import {readOrCreate,mutate} from './objy.mjs';
import {faces} from '../src/cube-rules.js';
import {calendar,eventSpec,createEvent,beginRound,submitTurn,abandon,publicEvent,publicSeason,recordResult,CompetitionError} from '../src/competition-rules.js';
const EVENTS='competitionEvents',RECORDS='competitionRecords';
// Random facelets only; the scramble/solution sequence is never returned from the competition API.
function secureScramble(n){const moves=[];while(moves.length<n){const f=faces[randomInt(6)];if(moves.at(-1)?.[0]!==f)moves.push(f+['',"'",'2'][randomInt(3)]);}return moves;}
function checked(fn){try{return fn();}catch(e){if(e instanceof CompetitionError)throw new ApiError(e.status,e.code);throw e;}}
export class CompetitionService{
 constructor(db,now=Date.now){this.db=db;this.now=now;}
 spec(kind,now=this.now()){const s=eventSpec(kind,now);if(!s)fail(400,'COMPETITION_INVALID_EVENT');return s;}
 async ensureEvent(spec){return (await readOrCreate(this.db,EVENTS,spec.id,()=>createEvent(spec,secureScramble))).data;}
 async ensureRecords(p){return (await readOrCreate(this.db,RECORDS,p._id,()=>({_id:p._id,name:'Persönliche Rekorde',player:p._id,pending:[],records:{},updatedAt:this.now()}))).data;}
 async track(p,id){
  await this.ensureRecords(p);await mutate(this.db,RECORDS,p._id,d=>{
   if(d.player!==p._id)fail(403,'FORBIDDEN');if(d.pending.includes(id))return null;
   if(d.pending.length>=32)fail(409,'COMPETITION_RECORDS_PENDING');d.pending.push(id);d.updatedAt=this.now();return d;
  },8);
 }
 // The event object is the authoritative ledger. A pending pointer is stored BEFORE a run can start.
 // Reconcile on every overview, including after a process crash between event finish and cache update.
 async reconcile(p,known=new Map()){
  const profile=await this.ensureRecords(p),now=this.now();
  if(!profile.pending.length)return profile.records;
  const settled=[];
  for(const id of profile.pending){
   const event=(await this.db.read(EVENTS,id))?.data;
   if(!event)continue;
   const player=event.players.find(x=>x.player===p._id);
   if(player?.state==='Beendet'||player?.state==='Aufgegeben'||now>=event.endsAt+10*60*1000)settled.push({event,player});
  }
  if(!settled.length)return profile.records;
  const row=await mutate(this.db,RECORDS,p._id,d=>{
   let changed=false;
   for(const {event,player} of settled){if(!d.pending.includes(event._id))continue;
    if(player?.state==='Beendet')d.records=recordResult(d.records,event,player);
    d.pending=d.pending.filter(id=>id!==event._id);changed=true;
   }
   if(!changed)return null;d.updatedAt=this.now();return d;
  },8);
  return row.records;
 }
 // Resolve current names and opt-in settings from authoritative players, never
 // rely on captured old names or client flags. One bounded batch per 200 IDs.
 async rankingEvents(events,identity){
  const ids=[...new Set(events.flatMap(e=>e.players.filter(p=>p.state==='Beendet').map(p=>p.player)))];
  const profiles=new Map();
  for(let i=0;i<ids.length;i+=200){
   const batch=ids.slice(i,i+200);
   const rows=await this.db.search('players',{_id:{$in:batch},$limit:200});
   if(rows.some(r=>!batch.includes(r._id)))throw new ApiError(503,'DATABASE_UNAVAILABLE');
   for(const r of rows)profiles.set(r._id,r);
  }
  return events.map(event=>({...event,players:event.players.map(s=>{
   const player=profiles.get(s.player),isYou=s.player===identity._id;
   const rankingVisible=player?.state==='Aktiv'&&player.rankingVisible===true;
   return {...s,rankingVisible,name:isYou?identity.name:rankingVisible?player.name:'Privates Profil'};
  })}));
 }
 async visibleEvent(event,identity,now){return publicEvent((await this.rankingEvents([event],identity))[0],identity,now);}
 async overview(p,previous=false){
  const now=this.now(),c=calendar(now),daily=this.spec('daily',now),tournament=this.spec('tournament',now);
  const [day,cup]=await Promise.all([this.ensureEvent(daily),this.ensureEvent(tournament)]);
  const known=new Map([[day._id,day],[cup._id,cup]]);
  const week=previous?calendar(c.week-1):c;
  const ids=[...week.dailyIds,week.tournamentId];
  const events=(await Promise.all(ids.map(async id=>known.get(id)??(await this.db.read(EVENTS,id))?.data))).filter(Boolean);
  for(const e of events)known.set(e._id,e);
  const records=await this.reconcile(p,known);
  const visible=await this.rankingEvents([...new Map([day,cup,...events].map(e=>[e._id,e])).values()],p),map=new Map(visible.map(e=>[e._id,e]));
  const season=events.map(e=>map.get(e._id)),seasonCup=map.get(week.tournamentId);
  return {serverNow:now,weekStart:week.week,weekEnd:week.weekEnd,previous:!!previous,daily:publicEvent(map.get(day._id),p,now),tournament:publicEvent(map.get(cup._id),p,now),season:publicSeason(season,p),seasonTournament:seasonCup?publicEvent(seasonCup,p,now).standings:null,records};
 }
 async event(p,kind,id){
  const spec=this.spec(kind);if(id!==spec.id)fail(409,'COMPETITION_PERIOD_CHANGED');
  return this.visibleEvent(await this.ensureEvent(spec),p,this.now());
 }
 async start(p,input){
  const spec=this.spec(input.kind);if(input.eventId!==spec.id)fail(409,'COMPETITION_PERIOD_CHANGED');
  if(!Number.isInteger(input.round)||input.round<0||input.round>=spec.lengths.length)fail(400,'COMPETITION_INVALID_ROUND');
  await this.ensureEvent(spec);await this.reconcile(p);await this.track(p,spec.id);
  const event=await mutate(this.db,EVENTS,spec.id,d=>checked(()=>beginRound(d,p,input.round,this.now()))?d:null,8);
  return this.visibleEvent(event,p,this.now());
 }
 async turn(p,input){
  const spec=this.spec(input.kind);if(input.eventId!==spec.id)fail(409,'COMPETITION_PERIOD_CHANGED');
  const event=await mutate(this.db,EVENTS,spec.id,d=>checked(()=>submitTurn(d,p,input,this.now()))?d:null,8);
  // No cross-object transaction required for correctness: records are repaired on overview.
  return this.visibleEvent(event,p,this.now());
 }
 async leave(p,input){
  const spec=this.spec(input.kind);if(input.eventId!==spec.id)fail(409,'COMPETITION_PERIOD_CHANGED');
  const event=await mutate(this.db,EVENTS,spec.id,d=>checked(()=>abandon(d,p,this.now()))?d:null,8);
  return this.visibleEvent(event,p,this.now());
 }
}
