import {readOrCreate,mutate} from './objy.mjs';
import {fail} from './errors.mjs';
import {applyLiveCheck,initialLive} from '../src/live-check.js';
import {validVoice,voiceDefaults} from '../src/voice-coach.js';
import {validSession,flatMoves,sessionState} from '../src/physical-session.js';
export class PhysicalService{
 constructor(db,now=Date.now){this.db=db;this.now=now;}
 ensure(player){return readOrCreate(this.db,'physicalSessions',player._id,()=>({_id:player._id,name:'Physischer Würfel',player:player._id,session:null,revision:0,updatedAt:this.now()}));}
 view(p){return {session:p.session,revision:p.revision};}
 async get(player){return this.view((await this.ensure(player)).data);}
 async change(player,input,fn){if(!Number.isSafeInteger(input?.revision)||input.revision<0||typeof input.actionId!=='string'||!/^[a-f0-9-]{36}$/.test(input.actionId))fail(400,'PHYSICAL_INVALID');await this.ensure(player);const p=await mutate(this.db,'physicalSessions',player._id,row=>{if(row.player!==player._id)fail(403,'FORBIDDEN');if(row.lastActionId===input.actionId)return null;if(row.revision!==input.revision)fail(409,'PHYSICAL_CONFLICT');fn(row);row.revision++;if(row.session)row.session.revision=row.revision;row.lastActionId=input.actionId;row.updatedAt=this.now();return row;});return this.view(p);}
 async start(player,input){const s={initial:input.initial,phases:input.phases,cursor:0,revision:0,source:input.source??'manual',live:initialLive()};if(!validSession(s))fail(400,'PHYSICAL_INVALID');return this.change(player,input,row=>{row.session={...s,voice:row.session?.voice||voiceDefaults(),phases:s.phases.map(p=>({id:p.id,moves:p.moves,groups:p.groups})),startedAt:this.now()};});}
 async step(player,input){return this.change(player,input,row=>{const s=row.session;if(s?.live?.pending)fail(409,'PHYSICAL_LIVE_PENDING');if(!s||![-1,1].includes(input.direction)||input.cursor!==s.cursor)fail(409,'PHYSICAL_CONFLICT');const next=s.cursor+input.direction;if(next<0||next>flatMoves(s).length)fail(400,'PHYSICAL_INVALID');s.cursor=next;if(s.live){s.live.last=null;if(s.live.ar)s.live.ar.streak=0;}});}
 async voice(player,input){if(!input.voice||!validVoice(input.voice))fail(400,'PHYSICAL_INVALID');return this.change(player,input,row=>{if(!row.session)fail(409,'PHYSICAL_CONFLICT');row.session.voice={version:1,rate:input.voice.rate,autoExplain:input.voice.autoExplain};});}
 async check(player,input){return this.change(player,input,row=>{const s=row.session;if(!s||input.cursor!==s.cursor)fail(409,'PHYSICAL_CONFLICT');const result=applyLiveCheck(s,sessionState(s),flatMoves(s)[s.cursor],input.observations,this.now());if(!result.session)fail(400,'PHYSICAL_LIVE_UNCLEAR');row.session=result.session;});}
}
