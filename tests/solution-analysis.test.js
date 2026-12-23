import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {navigatorAction,replayNavigator} from '../src/navigator.js';
import {emptySolutionAnalysis,cleanSolutionAnalysis,analysisSources,analyzeNavigatorRun,simplifyPath,solutionAnalysisAction,solutionAnalysisView,caseKey,replayAnalysisAttempt,practiceGoal,analysisBadges,ANALYSIS_LIMIT} from '../src/solution-analysis.js';
import {SOLVED,movesOf,stateFromMoves,geometricMove,applyMove,scramble} from '../src/cube-rules.js';
import {solveBeginner} from '../src/beginner-solver.js';
const seq=movesOf("R U F2 D L B' R2 U' F D2 L' B U R' F2 L D' B2 U2 R");
const seq2=movesOf("F D2 R B L' U2 F' R2 D L2 B' R' U F2 D' B U' L F D");
const uuid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const now=Date.UTC(2026,11,21,12);
function nav(p,kind,extra={},i=1,m=seq){const next=navigatorAction(p.navigator,{kind,...(kind==='start'?{}:{runId:p.navigator.active.runId}),...extra},now,()=>uuid(i),()=>m);assert.ok(next,kind);return {...p,navigator:next};}
function action(p,kind,extra={},i=10,at=now){const next=solutionAnalysisAction(p,{kind,...(['capture','start'].includes(kind)?{}:{runId:p.solutionAnalysis.active.runId}),...extra},at,()=>uuid(i));assert.ok(next,kind);return {...p,solutionAnalysis:next};}
function setup(m=seq,i=1,success=false){
 let p=nav(emptyProfile(),'start',{track:'beginner'},i,m);
 p=nav(p,'goal',{choice:'cross'});p=nav(p,'turn',{move:'R'});p=nav(p,'turn',{move:"R'"});
 if(success)for(const move of solveBeginner(p.navigator.active.initial)[0].moves)p=nav(p,'turn',{move});
 p=nav(p,'check');return p;
}
function capture(p,i=0){const id=p.navigator.active.runId;return action(p,'capture',{sourceId:id,index:i});}
function begin(p,i=10){return action(p,'start',{caseId:caseKey(p.solutionAnalysis.cases[0].sourceId,p.solutionAnalysis.cases[0].index)},i);}
function finish(p,at=now){
 const v=solutionAnalysisView(p),steps=solveBeginner(v.replay.state).flatMap(x=>x.moves);
 for(const move of steps){if(p.solutionAnalysis.active.state!=='Aktiv')break;p=action(p,'turn',{move},10,at);}
 assert.equal(p.solutionAnalysis.active.state,'Bestanden');return p;
}
test('real navigator replay excludes simulations, counts pre-plan hints and exposes only closed blocks',()=>{
 let p=nav(emptyProfile(),'start',{track:'beginner'});
 p=nav(p,'hint');p=nav(p,'goal',{choice:'cross'});p=nav(p,'compare',{a:['R'],b:['L']});p=nav(p,'turn',{move:'F'});
 let r=analyzeNavigatorRun(p.navigator.active);assert.equal(r.moves.length,1);assert.equal(r.frames[1],geometricMove(r.frames[0],'F'));assert.equal(r.blocks.length,0);
 assert.equal(solutionAnalysisAction(p,{kind:'capture',sourceId:p.navigator.active.runId,index:0}),null);
 p=nav(p,'check');r=analyzeNavigatorRun(p.navigator.active);assert.equal(r.blocks[0].hints,1);assert.equal(r.blocks[0].compares,1);assert.deepEqual(r.blocks[0].moves,['F']);
 assert.equal(r.blocks[0].initial,p.navigator.active.initial);assert.equal(analysisSources(p.navigator).length,1);
});
test('loop erasure and consecutive turn simplification preserve exact endpoint geometrically',()=>{
 const initial=stateFromMoves(seq);
 for(let i=0;i<30;i++){
  const moves=['R',"R'",...scramble(15),'U','U','U2','F','F'];
  const result=simplifyPath(initial,moves);assert.ok(result.saved>=3);assert.ok(result.loops>=1);
  assert.equal(result.moves.reduce(geometricMove,initial),moves.reduce(geometricMove,initial));
 }
 assert.deepEqual(simplifyPath(initial,['U','U']).moves,['U2']);
 assert.deepEqual(simplifyPath(initial,['R',"R'"]).moves,[]);
 assert.equal(simplifyPath(initial,['M']),null);
});
test('repeating own failed block from same start accepts valid solution and records improvement',()=>{
 let p=setup();const initial=p.navigator.active.initial;
 const b=analyzeNavigatorRun(p.navigator.active).blocks[0];assert.equal(b.analysis.success,false);assert.equal(b.analysis.saved,2);assert.equal(b.analysis.state,initial);
 p=begin(capture(p));assert.equal(solutionAnalysisView(p).replay.state,initial);p=finish(p);
 const v=solutionAnalysisView(p);assert.ok(v.replay.done);assert.ok(v.replay.improved);assert.equal(v.proofs,1);assert.equal(v.completed,1);assert.equal(v.weeks[0].week,'2026-12-21');assert.equal(v.skills[0].improved,1);
 assert.ok(analysisBadges[0].earned(p));assert.equal(xpOf(p),0);
});
test('successful baseline can improve by removing a detour, equivalent legal endpoint accepted',()=>{
 let p=setup(seq,1,true);const b=analyzeNavigatorRun(p.navigator.active).blocks[0];assert.ok(b.analysis.success);assert.ok(b.analysis.saved>=2);
 p=begin(capture(p));for(const move of b.analysis.alternative){if(p.solutionAnalysis.active.state!=='Aktiv')break;p=action(p,'turn',{move});}
 const v=solutionAnalysisView(p).replay;assert.ok(v.improved);assert.ok(v.delta>=2);assert.ok(practiceGoal(p.solutionAnalysis.cases[0],v.state));
});
test('assisted completion is not an independent improvement; repeated same case earns proof once',()=>{
 let p=begin(capture(setup()));p=action(p,'hint');
 assert.equal(solutionAnalysisAction(p,{kind:'hint',runId:p.solutionAnalysis.active.runId}),null);
 p=finish(p);assert.equal(solutionAnalysisView(p).proofs,0);assert.equal(solutionAnalysisView(p).completed,1);
 p=begin(p,11);p=finish(p);p=begin(p,12);p=finish(p);assert.equal(solutionAnalysisView(p).proofs,1);
});
test('distinct verified improvements, two-week profile and retained exercises after source pruning',()=>{
 let p=finish(begin(capture(setup())),now);
 const old=p.solutionAnalysis.cases[0];
 p=nav(p,'stop');p=nav(p,'start',{track:'cfop'},2,seq2);p=nav(p,'goal',{choice:'cross'});p=nav(p,'turn',{move:'U'});p=nav(p,'turn',{move:"U'"});p=nav(p,'check');
 p=finish(begin(capture(p),11),now+86400000*7);const v=solutionAnalysisView(p);
 assert.equal(v.proofs,2);assert.equal(v.weeks.length,2);assert.ok(analysisBadges[1].earned(p));
 p.navigator=emptyProfile().navigator;assert.equal(analysisSources(p.navigator).length,0);
 p=action(p,'start',{caseId:caseKey(old.sourceId,old.index)},12);assert.equal(solutionAnalysisView(p).replay.state,old.initial);
 assert.deepEqual(sanitizeProfile(p).solutionAnalysis,p.solutionAnalysis);
});
test('strict action inputs, foreign source, duplicate capture, tampering and bounds',()=>{
 let p=setup(),id=p.navigator.active.runId;
 assert.equal(solutionAnalysisAction(p,{kind:'capture',sourceId:uuid(999),index:0}),null);
 assert.equal(solutionAnalysisAction(p,{kind:'capture',sourceId:id,index:0,initial:SOLVED}),null);
 assert.equal(solutionAnalysisAction(p,{kind:'capture',sourceId:id,index:99}),null);
 p=capture(p);assert.equal(solutionAnalysisAction(p,{kind:'capture',sourceId:id,index:0}),null);
 p=begin(p);const runId=p.solutionAnalysis.active.runId;
 assert.equal(solutionAnalysisAction(p,{kind:'turn',runId:uuid(999),move:'R'}),null);
 assert.equal(solutionAnalysisAction(p,{kind:'turn',runId,move:'M'}),null);
 assert.equal(solutionAnalysisAction(p,{kind:'turn',runId,move:'R',solved:true}),null);
 assert.equal(solutionAnalysisAction(p,{kind:'start',caseId:caseKey(id,0)}),null);
 const c=p.solutionAnalysis.cases[0],a=p.solutionAnalysis.active;
 assert.equal(cleanSolutionAnalysis({...p.solutionAnalysis,active:{...a,state:'Bestanden'}}).active,null);
 assert.equal(cleanSolutionAnalysis({...p.solutionAnalysis,cases:[{...c,initial:SOLVED}]}).cases.length,0);
 assert.equal(replayAnalysisAttempt(c,{...a,events:Array(ANALYSIS_LIMIT.events+1).fill('U')}),null);
 assert.equal(cleanSolutionAnalysis({version:1,proofs:[{source:c,attempt:{...a,state:'Bestanden'}}]}).proofs.length,0);
 const old=emptyProfile();delete old.solutionAnalysis;assert.deepEqual(sanitizeProfile(old).solutionAnalysis,emptySolutionAnalysis());
});

test('reference solution is verified and truncated at the first successful target, invalid worker answer rejected',async()=>{
 const {verifiedAnalysisRoute}=await import('../src/analysis-route.js');
 const p=setup(),b=analyzeNavigatorRun(p.navigator.active).blocks[0],phases=solveBeginner(b.initial);
 const steps=verifiedAnalysisRoute(b,b.initial,phases);
 assert.ok(steps.length);assert.ok(practiceGoal(b,steps.at(-1).after));
 assert.ok(steps.slice(0,-1).every(s=>!practiceGoal(b,s.after)));
 assert.equal(verifiedAnalysisRoute(b,b.initial,[]),null);
 assert.equal(steps.map(s=>s.move).reduce(geometricMove,b.initial),steps.at(-1).after);
});
