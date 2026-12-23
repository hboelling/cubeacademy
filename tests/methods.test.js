import test from 'node:test';
import assert from 'node:assert/strict';
import {Cube} from '../src/model.js';
import {goals} from '../src/course.js';
import {inspectCube} from '../src/physical-rules.js';
import {SOLVED,applyMove} from '../src/cube-rules.js';
import {methodLessons,methodCase,methodFrames,methodComparison,methodGoal,methodPieces,yellowOriented,methodMoveEffect} from '../src/method-catalog.js';
import {emptyMethods,cleanMethods,methodAction,methodState,methodStats,recommendMethod,methodBadges,METHOD_MOVE_LIMIT} from '../src/methods.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';

let id=0;const makeId=()=>('00000000-0000-4000-8000-'+String(++id).padStart(12,'0'));
const action=(p,input)=>methodAction(p,input,1700000000000,makeId);
const start=(p,lesson)=>action(p,{kind:'start',lesson});
const next=(p,kind,fields={})=>action(p,{kind,runId:p.active.runId,...fields});
function solve(p,moves=methodCase(p.active.lesson,p.active.variant).reference){for(const move of moves){if(p.active.state!=='Aktiv')break;p=next(p,'turn',{move});assert.ok(p);}assert.equal(p.active.state,'Bestanden');return p;}
test('40 distinct rotated legal cases, independent cubie verification of every reference move',()=>{
 for(const lesson of methodLessons){const seen=new Set();
  for(let v=0;v<4;v++){
   const example=methodCase(lesson.id,v);assert.ok(inspectCube(example.initial).ok);assert.equal(methodGoal(lesson.id,example.initial),false);seen.add(example.initial);
   const cube=Cube.fromString(example.initial);let state=example.initial;
   for(const move of example.reference){cube.move(move);state=applyMove(state,move);assert.equal(state,cube.asString());}
   assert.ok(methodGoal(lesson.id,state),lesson.id);
   if(lesson.stage==='f2l'){assert.ok(goals.cross(example.initial));assert.ok(goals.middle(state));assert.equal(methodPieces(example,example.initial).length,2);assert.ok(methodPieces(example,state).every(p=>p.exact));}
   if(lesson.stage==='oll'){assert.ok(goals.middle(example.initial));assert.ok(goals.middle(state));}
   if(lesson.stage==='pll'){assert.ok(yellowOriented(example.initial));assert.equal(state,SOLVED);}
  }
  assert.equal(seen.size,4,lesson.id);
 }
});
test('F2L comparison uses same initial state and equivalent objective; beginner corner checkpoint verified',()=>{
 for(const lesson of methodLessons.filter(l=>l.stage==='f2l'))for(let v=0;v<4;v++){
  const c=methodCase(lesson.id,v),r=methodComparison(c);assert.ok(r.goalA&&r.goalB);assert.ok(goals.first(r.firstState));assert.ok(goals.middle(r.endA)&&goals.middle(r.endB));
  assert.equal(r.saved,r.separate.length-r.combined.length);const cube=Cube.fromString(c.initial);cube.move(r.separate.join(' '));assert.equal(cube.asString(),r.endA);
 }
 assert.equal(methodComparison(methodCase('pairAligned')).saved,8);assert.equal(methodComparison(methodCase('pairCornerHome')).saved,0);
});
test('OLL edges then corners, PLL preserves orientation and ends solved',()=>{
 const edges=methodCase('ollEdges'),corners=methodCase('ollCorners');
 assert.equal(goals.yellowCross(edges.initial),false);assert.equal(goals.yellowCross(corners.initial),true);assert.equal(yellowOriented(corners.initial),false);
 assert.ok(yellowOriented(methodFrames(corners,corners.reference).at(-1)));
 for(const id of ['pllEdges','pllSwap'])assert.equal(methodFrames(methodCase(id),methodCase(id).reference).at(-1),SOLVED);
});
test('method action accepts other valid routes and two distinct unassisted variants earn XP once',()=>{
 let p=start(emptyMethods(),'pairAligned');
 p=solve(p,methodComparison(methodCase('pairAligned',p.active.variant)).separate);
 assert.equal(methodStats(p).xp,0);assert.equal(p.items.pairAligned.independent.length,1);
 const first=p.active.variant;p=start(p,'pairAligned');assert.notEqual(p.active.variant,first);p=solve(p);
 assert.equal(methodStats(p).xp,20);assert.equal(p.items.pairAligned.independent.length,2);
 p=solve(start(p,'pairAligned'));assert.equal(methodStats(p).xp,20);
 const profile=sanitizeProfile({...emptyProfile(),methods:p});assert.equal(xpOf(profile),20);assert.equal(methodStats(profile.methods).mastered,1);
});
test('hint and reset retain assistance; undo and all real executed turns count; no XP for guided',()=>{
 let p=start(emptyMethods(),'pairAligned');const initial=methodState(p);
 p=next(p,'turn',{move:'U'});p=next(p,'undo');assert.equal(methodState(p),initial);assert.equal(p.active.turns,2);
 p=next(p,'hint');p=next(p,'turn',{move:'D'});p=next(p,'reset');assert.equal(methodState(p),initial);assert.ok(p.active.assisted);
 p=solve(p);assert.equal(p.items.pairAligned.guided,1);assert.equal(p.items.pairAligned.independent.length,0);assert.equal(methodStats(p).xp,0);
});
test('strict action schemas, run binding, bounded histories and sanitizer migration',()=>{
 const empty=emptyMethods();assert.equal(start(empty,'unknown'),null);assert.equal(action(empty,{kind:'start',lesson:'cross',xp:9999}),null);
 let p=start(empty,'pairAligned');assert.equal(start(p,'cross'),null);
 assert.equal(next(p,'turn',{move:'X'}),null);assert.equal(next(p,'turn',{move:'R',facelets:SOLVED}),null);assert.equal(next(p,'turn',{move:'R',runId:makeId()}),null);
 assert.equal(next(p,'reset'),null);
 for(let i=0;i<METHOD_MOVE_LIMIT;i++){p=next(p,'turn',{move:i%2?'U\'':'U'});assert.ok(p);}
 assert.equal(p.active.turns,METHOD_MOVE_LIMIT);assert.equal(next(p,'turn',{move:'R'}),null);p=next(p,'abandon');assert.equal(p.active.state,'Abgebrochen');assert.equal(next(p,'turn',{move:'R'}),null);
 assert.equal(cleanMethods({...p,active:{...p.active,history:Array(121).fill('U')}}).active,null);
 const input={...emptyProfile()};delete input.methods;assert.deepEqual(sanitizeProfile(input).methods,emptyMethods());
 assert.equal(recommendMethod({...emptyProfile(),mastered:['basics','cross','first','middle']}),'pairAligned');
 assert.ok(methodBadges.every(x=>!x.earned(emptyProfile())));
});

test('move explanation matches actual pair trajectories and detects temporarily opened cross',()=>{
 const e=methodCase('pairAligned'),states=methodFrames(e,e.reference);
 const open=methodMoveEffect(e,states[0],e.reference[0]);
 assert.ok(open.lost.includes('cross'));assert.ok(open.pieces.every(p=>!p.changed));
 const insert=methodMoveEffect(e,states[2],e.reference[2]);
 assert.ok(insert.goal);assert.ok(insert.gained.includes('middle'));assert.ok(insert.pieces.every(p=>p.gained));
});
test('badges require distinct evidence for each necessary lesson, all method XP bounded at 200',()=>{
 let p=emptyMethods();
 for(const l of methodLessons){p=solve(start(p,l.id));p=solve(start(p,l.id));}
 assert.equal(methodStats(p).xp,200);assert.equal(methodStats(p).mastered,10);
 assert.ok(methodBadges.every(x=>x.earned({...emptyProfile(),methods:p})));
});
