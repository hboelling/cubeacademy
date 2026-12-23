import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyNavigator,navigatorAction,replayNavigator,cleanNavigator,navigatorView,navigatorBadges,NAV_LIMIT,evaluateBlock,compareNavigator} from '../src/navigator.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {SOLVED,movesOf,stateFromMoves,inverseSeq,applyMove,geometricMove} from '../src/cube-rules.js';
import {solveBeginner} from '../src/beginner-solver.js';
import {transferMet,goalOrder} from '../src/transfer-catalog.js';
import {inspectCube} from '../src/physical-rules.js';
const seq=movesOf("R U F2 D L B' R2 U' F D2 L' B U R' F2 L D' B2 U2 R");
const seq2=movesOf("F D2 R B L' U2 F' R2 D L2 B' R' U F2 D' B U' L F D");
const uuid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const now=1700000000000;
function start(track='beginner',old=emptyNavigator(),i=1,moves=seq){
 const p=navigatorAction(old,{kind:'start',track},now,()=>uuid(i),()=>moves);assert.ok(p);return p;
}
function act(p,kind,extra={}){const next=navigatorAction(p,{kind,runId:p.active.runId,...extra},now);assert.ok(next,kind+' '+JSON.stringify(extra));return next;}
function solve(p,initialSequence=seq){
 p=act(p,'goal',{choice:'solved'});
 for(const move of inverseSeq(initialSequence)){if(p.active.state!=='Aktiv')break;p=act(p,'turn',{move});}
 return p;
}
test('real full scramble, strict actions, valid arbitrary goal ordering and geometric state',()=>{
 let p=start(),v=replayNavigator(p.active);
 assert.ok(inspectCube(v.state).ok);assert.equal(v.firstOpen,'cross');assert.notEqual(v.state,SOLVED);
 assert.equal(navigatorAction(p,{kind:'turn',runId:p.active.runId,move:'R'}),null);
 assert.equal(navigatorAction(p,{kind:'start',track:'cfop'}),null);
 assert.equal(navigatorAction(p,{kind:'goal',runId:'wrong',choice:'cross'}),null);
 p=act(p,'goal',{choice:'solved'});let physical=v.state;
 for(const move of inverseSeq(seq)){if(p.active.state!=='Aktiv')break;physical=geometricMove(physical,move);p=act(p,'turn',{move});assert.equal(replayNavigator(p.active).state,physical);}
 v=replayNavigator(p.active);assert.equal(v.state,SOLVED);assert.ok(v.independent);assert.equal(p.proofs.length,1);assert.equal(v.checkpoints[0].aligned,false);assert.equal(v.met.length,7);
});
test('all seven stage solutions are accepted at actual cumulative checkpoints',()=>{
 let p=start();const phases=solveBeginner(p.active.initial);
 for(const phase of phases){
  if(!phase.moves.length||p.active.state!=='Aktiv')continue;
  p=act(p,'goal',{choice:phase.id});
  for(const move of phase.moves){if(p.active.state!=='Aktiv')break;p=act(p,'turn',{move});}
  assert.ok(transferMet(phase.id,replayNavigator(p.active).state));
  if(p.active.state==='Aktiv')p=act(p,'check');
  assert.ok(replayNavigator(p.active).lastResult.reached);
  assert.deepEqual(replayNavigator(p.active).lastResult.lost,[]);
 }
 assert.equal(p.active.state,'Bestanden');assert.equal(p.proofs.length,1);
});
test('alternative comparison is exact, non-mutating and counted as assistance',()=>{
 let p=start('cfop');p=act(p,'goal',{choice:'cross'});
 const before=replayNavigator(p.active).state,reference=solveBeginner(before).find(x=>x.moves.length).moves;
 const a=reference,b=[...reference,'R'];
 p=act(p,'compare',{a,b});let v=replayNavigator(p.active);
 assert.equal(v.state,before);assert.equal(v.compares,1);
 for(let i=0;i<2;i++){const moves=[a,b][i],s=moves.reduce(geometricMove,before);assert.equal(v.comparison.options[i].state,s);assert.equal(v.comparison.options[i].reached,transferMet('cross',s));}
 assert.equal(compareNavigator('cfop','cross',before,a,a),null);
 assert.equal(compareNavigator('cfop','cross',before,['M'],b),null);
 p=act(p,'check');p=solve(p);assert.equal(p.active.state,'Bestanden');assert.equal(replayNavigator(p.active).independent,false);assert.equal(p.proofs.length,0);
});
test('two levels of help per plan, replanning, no independent award after any hint',()=>{
 let p=start();p=act(p,'hint');p=act(p,'goal',{choice:'cross'});p=act(p,'hint');
 assert.equal(navigatorAction(p,{kind:'hint',runId:p.active.runId}),null);
 p=act(p,'check');assert.equal(replayNavigator(p.active).help,0);
 p=solve(p);assert.equal(p.active.state,'Bestanden');assert.equal(p.proofs.length,0);assert.ok(p.completion);
 assert.ok(navigatorBadges[0].earned({navigator:p}));assert.equal(navigatorBadges[1].earned({navigator:p}),false);
});
test('checkpoints detect lost goals only at explicitly evaluated boundaries',()=>{
 const before=stateFromMoves(["D"]);const after=applyMove(before,'R');
 const r=evaluateBlock('beginner','solved',before,after,1);
 assert.ok(r.lost.includes('cross'));assert.equal(r.reached,false);
 const restored=evaluateBlock('beginner','solved',before,applyMove(after,"R'"),2);
 assert.deepEqual(restored.lost,[]);assert.equal(restored.before,restored.after);
 let p=start();p=act(p,'goal',{choice:'cross'});p=act(p,'turn',{move:'R'});p=act(p,'turn',{move:"R'"});
 const v=replayNavigator(p.active);assert.equal(v.loops,1);assert.equal(v.sameFace,1);assert.equal(v.checkpoints.length,0);
 p=act(p,'check');assert.equal(replayNavigator(p.active).checkpoints.length,1);assert.equal(replayNavigator(p.active).lastResult.firstOpen,'cross');assert.equal(replayNavigator(p.active).lastResult.aligned,true);
});
test('distinct verified proofs, profile migration, persistent first completion, no double XP',()=>{
 let p=solve(start());assert.equal(p.proofs.length,1);assert.equal(navigatorAction(p,{kind:'start',track:'beginner'},now,()=>uuid(2),()=>seq),null);
 p=solve(start('cfop',p,2,seq2),seq2);assert.equal(p.proofs.length,2);
 assert.ok(navigatorBadges.every(x=>x.earned({navigator:p})));assert.equal(navigatorView({...emptyProfile(),navigator:p}).best,20);
 const profile=emptyProfile();delete profile.navigator;assert.deepEqual(sanitizeProfile(profile).navigator,emptyNavigator());
 const clean=sanitizeProfile({...profile,navigator:p});assert.deepEqual(clean.navigator,p);assert.equal(xpOf(clean),0);
});
test('tampering, unknown fields, event limits and impossible states cannot create evidence',()=>{
 let p=start(),id=p.active.runId;
 for(const input of [{kind:'start',track:'cfop',initial:SOLVED},{kind:'goal',runId:id,choice:'cross',solved:true},{kind:'compare',runId:id,a:['R'],b:['L']},{kind:'goal',runId:id,choice:'__proto__'}])assert.equal(navigatorAction(p,input),null);
 const invalid={...p.active,state:'Bestanden',events:[]};assert.equal(cleanNavigator({version:1,active:invalid,proofs:[invalid]}).active,null);
 assert.equal(cleanNavigator({version:1,active:{...p.active,initial:SOLVED}}).active,null);
 assert.equal(cleanNavigator({version:1,active:{...p.active,events:Array(NAV_LIMIT.events+1).fill('hint')}}).active,null);
 p=act(p,'goal',{choice:'cross'});
 assert.equal(navigatorAction(p,{kind:'turn',runId:id,move:'M'}),null);
 assert.equal(navigatorAction(p,{kind:'compare',runId:id,a:Array(33).fill('U'),b:['R']}),null);
 const long={...p.active,events:[{goal:'cross'},...Array(NAV_LIMIT.turns).fill('U')]};
 const v=replayNavigator(long);assert.ok(v.limited);assert.equal(v.turns,NAV_LIMIT.turns);assert.equal(replayNavigator({...long,events:[...long.events,'check']}),null);
});
