import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {CompetitionService} from '../backend/competition.mjs';
import {calendar,eventSpec,createEvent,beginRound,submitTurn,abandon,publicEvent,rankEvent,rankSeason,pointsFor,leagueFor,recordResult,MAX_PLAYERS,COUNTDOWN,DAY} from '../src/competition-rules.js';
import {CompetitionDemo} from '../src/competition-demo.js';
import {SOLVED,inverseSeq,stateFromMoves} from '../src/cube-rules.js';
class DB{
 constructor(){this.rows=new Map();}
 key(c,id){return c+'/'+id;}
 async search(c,query){return [...this.rows.entries()].filter(([k,v])=>k.startsWith(c+'/')&&query._id.$in.includes(v.data._id)).map(([,v])=>structuredClone(v.data));}
 async read(c,id){const r=this.rows.get(this.key(c,id));return r?structuredClone(r):null;}
 async create(c,data){const key=this.key(c,data._id);if(this.rows.has(key))throw Object.assign(Error(),{status:409});this.rows.set(key,{data:structuredClone(data),version:'1'});}
 async replace(c,id,v,data){const key=this.key(c,id),row=this.rows.get(key);if(!row||row.version!==v)throw Object.assign(Error(),{status:412});const next={data:structuredClone(data),version:String(Number(v)+1)};this.rows.set(key,next);return structuredClone(next);}
}
const a={_id:'a',name:'Ada'},b={_id:'b',name:'Ben'},c={_id:'c',name:'Clara'};
const base=Date.UTC(2026,11,22,12);
const action=(round,seq,move,actionId=randomUUID())=>({round,seq,move,actionId});
const deterministic=n=>Array.from({length:n},(_,i)=>['R','U','F','L','D','B'][i%6]);
test('UTC period rollover, Monday league and 1 daily / 3 cup rounds',()=>{
 const mon=Date.UTC(2026,11,21),sun=mon+6*DAY+DAY-1;
 assert.equal(calendar(mon).week,mon);assert.equal(calendar(sun).week,mon);assert.equal(calendar(sun+1).week,mon+7*DAY);
 assert.equal(eventSpec('daily',sun).endsAt,sun+1);assert.deepEqual(eventSpec('tournament',mon).lengths,[5,12,25]);
});
test('Daily starts are synchronized by state, server countdown, duplicate turn, no restarting or client score',()=>{
 const e=createEvent(eventSpec('daily',base),deterministic);
 assert.equal(beginRound(e,a,0,base),true);assert.equal(beginRound(e,a,0,base+100),false);
 beginRound(e,b,0,base+500);
 assert.equal(e.players[0].facelets,e.players[1].facelets);
 const first=action(0,0,inverseSeq(deterministic(5))[0]);
 assert.throws(()=>submitTurn(e,a,first,base+100),x=>x.code==='COMPETITION_NOT_ACTIVE');
 assert.equal(submitTurn(e,a,{...first,durationMs:0,points:999},base+COUNTDOWN+1000),true);
 assert.equal(submitTurn(e,a,first,base+COUNTDOWN+1100),false);
 assert.throws(()=>submitTurn(e,a,action(0,0,'R'),base+COUNTDOWN+1200),x=>x.code==='COMPETITION_CONFLICT');
 const seq=inverseSeq(deterministic(5));for(let i=1;i<seq.length;i++)submitTurn(e,a,action(0,i,seq[i]),base+COUNTDOWN+1000+i*100);
 assert.equal(e.players[0].state,'Beendet');assert.equal(e.players[0].facelets,SOLVED);assert.equal(rankEvent(e)[0].durationMs,1400);
 assert.throws(()=>beginRound(e,a,0,base+5000),x=>x.code==='COMPETITION_ALREADY_STARTED');
 const view=publicEvent(e,b,base+5000);
 assert.equal(view.run.facelets,stateFromMoves(deterministic(5)));assert.ok(!('rounds' in view));assert.ok(!('player' in view.standings.rows[0]));
 assert.ok(!JSON.stringify(view).includes('lastActionId'));
});
test('Cup uses three increasingly difficult rounds; pauses do not count, final-only ranking and no replay',()=>{
 const e=createEvent({...eventSpec('tournament',base),lengths:[1,2,3]},deterministic);
 let now=base;
 for(let r=0;r<3;r++){
  beginRound(e,a,r,now);assert.equal(e.players[0].facelets,stateFromMoves(deterministic(r+1)));
  const seq=inverseSeq(deterministic(r+1));for(let i=0;i<seq.length;i++)submitTurn(e,a,action(r,i,seq[i]),now+COUNTDOWN+1000*(i+1));
  assert.equal(rankEvent(e).length,r===2?1:0);now+=60000;
 }
 assert.equal(rankEvent(e)[0].durationMs,6000);assert.equal(rankEvent(e)[0].moves,6);
 assert.equal(recordResult({},e,e.players[0]).tournament.time.durationMs,6000);
 assert.throws(()=>beginRound(e,a,2,now),x=>x.code==='COMPETITION_ALREADY_STARTED');
});
test('Expiry and abandonment prevent scoring, capacity bounded',()=>{
 const e=createEvent(eventSpec('daily',base),deterministic);beginRound(e,a,0,base);abandon(e,a,base+COUNTDOWN+1);
 assert.throws(()=>submitTurn(e,a,action(0,0,'R'),base+COUNTDOWN+2),x=>x.code==='COMPETITION_NOT_ACTIVE');
 beginRound(e,b,0,base);assert.equal(publicEvent(e,b,base+COUNTDOWN+20*60000).run.state,'Abgelaufen');
 assert.throws(()=>submitTurn(e,b,action(0,0,'R'),base+COUNTDOWN+20*60000),x=>x.code==='COMPETITION_NOT_ACTIVE');
 e.players=Array.from({length:MAX_PLAYERS},(_,i)=>({player:'x'+i}));
 assert.throws(()=>beginRound(e,c,0,base),x=>x.code==='COMPETITION_FULL');
 assert.equal(rankEvent(e).length,0);
});
test('Rank and points with ties, actual league thresholds, separate personal time/move records',()=>{
 const e=createEvent(eventSpec('daily',base),deterministic);
 e.players=[{player:a._id,name:a.name,state:'Beendet',rounds:[{durationMs:5000,moves:12}],finishedAt:base},{player:b._id,name:b.name,state:'Beendet',rounds:[{durationMs:5000,moves:12}],finishedAt:base},{player:c._id,name:c.name,state:'Beendet',rounds:[{durationMs:6000,moves:8}],finishedAt:base}];
 assert.deepEqual(rankEvent(e).map(x=>x.rank),[1,1,3]);assert.equal(pointsFor('daily',1),150);assert.equal(pointsFor('tournament',1),450);
 const other={...e,_id:'daily-other',players:[{...e.players[0],rounds:[{durationMs:6000,moves:7}]}]};
 const ranks=rankSeason([e,other]);assert.equal(ranks[0].points,300);assert.equal(ranks[0].league,'Silber');assert.equal(leagueFor(700).name,'Meister');
 const records=recordResult(recordResult({},e,e.players[0]),other,other.players[0]);assert.equal(records.daily.time.durationMs,5000);assert.equal(records.daily.moves.moves,7);
});
test('Two services use central CAS; interrupted record update repaired from persistent event',async()=>{
 const db=new DB();let now=base;const x=new CompetitionService(db,()=>now),y=new CompetitionService(db,()=>now);
 const spec=eventSpec('daily',now),event=createEvent(spec,deterministic);
 await db.create('competitionEvents',event);
 const [s,t]=await Promise.all([x.start(a,{kind:'daily',eventId:spec.id,round:0}),y.start(b,{kind:'daily',eventId:spec.id,round:0})]);
 assert.equal(s.run.facelets,t.run.facelets);now+=COUNTDOWN+100;
 const moves=inverseSeq(deterministic(5));
 const input=(i,move)=>({kind:'daily',eventId:spec.id,...action(0,i,move)});
 await Promise.all([x.turn(a,input(0,moves[0])),y.turn(b,input(0,moves[0]))]);
 for(let i=1;i<moves.length;i++){now+=100;await x.turn(a,input(i,moves[i]));}
 assert.equal((await db.read('competitionRecords',a._id)).data.pending[0],spec.id);
 const z=new CompetitionService(db,()=>now);const restored=await z.overview(a);
 assert.equal(restored.records.daily.time.moves,5);assert.equal(restored.daily.standings.own.rank,1);assert.equal(restored.season.own.points,150);
 assert.equal((await db.read('competitionRecords',a._id)).data.pending.length,0);
 assert.equal((await z.overview(a)).records.daily.time.moves,5);
 assert.equal((await z.overview(b)).daily.run.moves,1);
 now+=DAY;assert.ok((await z.overview(a)).records.daily.time);
 assert.equal((await z.overview(a)).daily.run,null);
 await assert.rejects(z.turn(a,input(5,'R')),e=>e.code==='COMPETITION_PERIOD_CHANGED');
});
test('Demo has clearly marked synthetic entries, local state and reset; no remote dependency',()=>{
 let now=base;const backing=new Map(),storage={getItem:k=>backing.get(k),setItem:(k,v)=>backing.set(k,v)};
 const d=new CompetitionDemo(storage,()=>now),o=d.overview();assert.equal(o.daily.standings.rows.length,3);assert.ok(o.daily.standings.rows.every(r=>r.name.includes('Beispiel')));
 d.action('start',{kind:'daily',eventId:o.daily.id,round:0});
 assert.equal(new CompetitionDemo(storage,()=>now).overview().daily.run.state,'Aktiv');
 d.reset();assert.equal(d.overview().daily.run,null);
});
test('League filtering has independent capped lists and correct rank even outside global top 50',async()=>{
 const {publicSeason}=await import('../src/competition-rules.js');
 const e=createEvent(eventSpec('daily',base),deterministic);
 e.players=Array.from({length:80},(_,i)=>({player:'p'+i,name:'Spieler '+i,state:'Beendet',rounds:[{durationMs:1000+i,moves:5}],finishedAt:base}));
 const cup={...e,_id:'cup',kind:'tournament',players:e.players.slice(0,55)};
 const view=publicSeason([e,cup],{_id:'p79'});
 assert.equal(view.rows.length,50);assert.equal(view.own.rank,80);assert.equal(view.own.league,'Bronze');assert.equal(view.leagues.Bronze.count,25);assert.equal(view.leagues.Bronze.own.leagueRank,25);assert.equal(view.leagues.Bronze.rows.length,25);
});
