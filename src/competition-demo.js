import {calendar,eventSpec,createEvent,beginRound,submitTurn,abandon,publicEvent,publicSeason,recordResult} from './competition-rules.js';
const STORE='cubeAcademy.competitionDemo.v1';
export const demoIdentity={_id:'local-demo',name:'Du (Demo)'};
const demoNames=['Mara · Beispiel','Leon · Beispiel','Nina · Beispiel'];
function seedExamples(event){
 // Illustrative finish times, never inserted into objyDB or presented as real competitors.
 const durations=event.kind==='daily'?[18500,26000,48000]:[83000,120000,190000];
 demoNames.forEach((name,i)=>event.players.push({player:'example-'+i,name,state:'Beendet',rounds:event.rounds.map((_,j)=>({durationMs:Math.round(durations[i]/event.rounds.length),moves:(j+1)*5+i*3})),finishedAt:event.startsAt+1000+i}));
 return event;
}
function read(storage){try{const d=JSON.parse(storage.getItem(STORE));if(d?.version===1&&d.events&&d.records)return d;}catch{}return {version:1,events:{},records:{}};}
export class CompetitionDemo{
 constructor(storage,now=Date.now){this.storage=storage;this.now=now;this.data=read(storage);}
 save(){try{this.storage.setItem(STORE,JSON.stringify(this.data));}catch{}}
 ensure(kind){
  const spec=eventSpec(kind,this.now(),true);
  if(!this.data.events[spec.id]){
   this.data.events[spec.id]=seedExamples(createEvent(spec));
   // Keep the current and previous week, all-time demo records are retained separately.
   const cutoff=calendar(this.now()).week-7*86400000;
   for(const [id,e] of Object.entries(this.data.events))if(e.endsAt<cutoff)delete this.data.events[id];
   this.save();
  }
  return this.data.events[spec.id];
 }
 overview(previous=false){
  const now=this.now(),c=calendar(now),d=this.ensure('daily'),t=this.ensure('tournament'),week=previous?calendar(c.week-1):c;
  const events=[...week.dailyIds,week.tournamentId].map(id=>this.data.events[id]).filter(Boolean);
  return {serverNow:now,weekStart:week.week,weekEnd:week.weekEnd,previous,daily:publicEvent(d,demoIdentity,now),tournament:publicEvent(t,demoIdentity,now),season:publicSeason(events,demoIdentity),seasonTournament:events.find(e=>e._id===week.tournamentId)?publicEvent(events.find(e=>e._id===week.tournamentId),demoIdentity,now).standings:null,records:this.data.records};
 }
 event(kind){return publicEvent(this.ensure(kind),demoIdentity,this.now());}
 action(kind,input){
  const e=this.ensure(input.kind),now=this.now();
  if(input.eventId!==e._id)throw Object.assign(Error(),{code:'COMPETITION_PERIOD_CHANGED'});
  if(kind==='start')beginRound(e,demoIdentity,input.round,now);
  else if(kind==='turn')submitTurn(e,demoIdentity,input,now);
  else if(kind==='leave')abandon(e,demoIdentity,now);
  const p=e.players.find(p=>p.player===demoIdentity._id);
  if(p?.state==='Beendet')this.data.records=recordResult(this.data.records,e,p);
  this.save();return publicEvent(e,demoIdentity,now);
 }
 reset(){this.data={version:1,events:{},records:{}};this.save();}
}
