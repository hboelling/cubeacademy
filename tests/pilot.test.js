import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyPilot,pilotAction,pilotStage,pilotSummary,cleanPilot,aggregatePilot,preQuestions,postQuestions,drillQuestions} from '../src/pilot.js';
import {SOLVED,applyMove,faces,inverseSeq,stateFromMoves} from '../src/cube-rules.js';
import {answerResult} from '../src/journey.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
const moves=faces.flatMap(f=>['',"'",'2'].map(x=>f+x)),solution=q=>q.choices?q.correct:moves.find(m=>applyMove(q.initial,m)===SOLVED);
const wrong=q=>q.choices?q.choices.find(([id])=>id!==q.correct)[0]:moves.find(m=>m!==solution(q));
const mix=()=>['R','U','F','D','L','B','R','U','F','D','L','B','R','U','F','D','L','B','R','U'];
function begin({beginner=true,share=false}={}){return pilotAction({...emptyPilot(),share},{kind:'start',beginner},{makeId:randomUUID,mastery:1,now:1});}
function step(p,kind,extra={},mastery=2){return pilotAction(p,{kind,runId:p.run.id,...extra},{now:2,mastery,mix});}
function respond(p,a){const s=pilotStage(p.run);return step(p,'answer',{phase:s.phase,index:s.index,answer:a,...(s.phase==='drill'?{attempt:p.run.drills[s.index].length}:{})});}
function finished({mistake=true,beginner=true,share=true,solve=true}={}){
 let p=begin({beginner,share});for(let i=0;i<6;i++)p=respond(p,mistake&&i===2?wrong(preQuestions[i]):solution(preQuestions[i]));
 if(mistake){assert.equal(pilotStage(p.run).index,2);p=respond(p,wrong(drillQuestions[2]));p=respond(p,solution(drillQuestions[2]));}
 assert.equal(pilotStage(p.run).phase,'study');p=step(p,'postStart');
 for(const q of postQuestions)p=respond(p,solution(q));p=step(p,'challenge');
 if(solve){for(const m of inverseSeq(p.run.challenge.base))p=step(p,'turn',{index:p.run.challenge.history.length,move:m});}
 else p=step(p,'stop',{index:0});
 return p;
}
test('18 questions are legal, and every turn question has exactly one valid solution',()=>{for(const q of [...preQuestions,...postQuestions,...drillQuestions]){assert.equal(q.initial.length,54);assert.notEqual(q.initial,SOLVED);assert.equal(answerResult(q,solution(q)).correct,true);if(!q.choices)assert.equal(moves.filter(m=>answerResult(q,m).correct).length,1);}});
test('full beginner workflow measures actual responses, targets errors, compares independent checks and replays cube',()=>{const p=finished();assert.deepEqual(p,cleanPilot(p));const s=pilotSummary(p);assert.equal(s.pre,5);assert.equal(s.post,6);assert.deepEqual(s.errors,[2]);assert.equal(s.drillErrors[2],1);assert.equal(s.challenge,'Gelöst');assert.equal(s.moves,20);assert.equal(s.before,1);assert.equal(s.after,2);});
test('rejects forged results, bypass, wrong run, duplicate response and invalid moves',()=>{let p=begin();assert.equal(step(p,'challenge'),null);assert.equal(step(p,'postStart'),null);assert.equal(step(p,'answer',{phase:'pre',index:0,runId:randomUUID(),answer:solution(preQuestions[0])}),null);p=step(p,'answer',{phase:'pre',index:0,answer:wrong(preQuestions[0]),correct:true,score:6});assert.equal(step(p,'answer',{phase:'pre',index:0,answer:solution(preQuestions[0])}),null);assert.equal(pilotSummary(p).pre,null);for(let i=1;i<6;i++)p=respond(p,solution(preQuestions[i]));assert.equal(pilotStage(p.run).phase,'drill');assert.equal(step(p,'answer',{phase:'drill',index:0,attempt:7,answer:solution(drillQuestions[0])}),null);assert.equal(step(p,'postStart'),null);});
test('challenge cannot be submitted by declaring solved, no hint, restart, undo; terminal stops',()=>{let p=begin();for(const q of preQuestions)p=respond(p,solution(q));p=step(p,'postStart');for(const q of postQuestions)p=respond(p,solution(q));p=step(p,'challenge');assert.equal(step(p,'complete',{solved:true}),null);assert.equal(step(p,'turn',{index:0,move:'X'}),null);assert.equal(step(p,'hint'),null);assert.equal(step(p,'undo'),null);assert.equal(step(p,'challenge'),null);p=step(p,'stop',{index:0});assert.equal(pilotSummary(p).challenge,'Beendet');assert.equal(step(p,'turn',{index:0,move:'R'}),null);});
test('consent separate and withdrawable, reset leaves no test evidence, old profile compatible and XP unchanged',()=>{const p=finished(),profile=emptyProfile();const a=sanitizeProfile({...profile,pilot:p});assert.equal(xpOf(a),xpOf(profile));assert.equal(a.pilot.share,true);const b=step(p,'share',{enabled:false});assert.equal(b.share,false);assert.equal(b.run.id,p.run.id);assert.deepEqual(step(b,'reset'),emptyPilot());assert.deepEqual(sanitizeProfile({...profile,pilot:undefined}).pilot,emptyPilot());});
test('grouped reports only include opted in true beginners, suppress small groups and small cells',()=>{const p=finished();assert.deepEqual(aggregatePilot([p,p,p,p,finished({share:false}),finished({beginner:false})]),{state:'ZuWenigDaten',minimum:5});const r=aggregatePilot([...Array.from({length:5},()=>p),...Array.from({length:5},()=>finished({mistake:false,solve:false}))]);assert.equal(r.participants,10);assert.equal(r.paired.pre,5.5);assert.equal(r.paired.post,6);assert.equal(r.concepts[2].errors,5);assert.equal(r.concepts[0].errors,null);assert.equal(r.challenge.solved,5);assert.equal(JSON.stringify(r).includes(p.run.id),false);});
test('error feedback distinguishes face, angle, direction and actual before-after stickers',async()=>{const {explainPilotAnswer}=await import('../src/pilot.js');const q=preQuestions[2];assert.match(explainPilotAnswer(q,'F').message,/verdreht war/);assert.match(explainPilotAnswer(q,'R2').message,/Drehwinkel/);assert.match(explainPilotAnswer(q,'R').message,/Drehrichtung/);const good=explainPilotAnswer(q,"R'");assert.equal(good.correct,true);assert.equal(good.after,SOLVED);assert.equal(good.before,q.initial);});
