import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {techniqueWhy,modeWhy,whyForMethod} from '../src/why.js';
import {lessons,createExercise,goals,objectiveMet} from '../src/course.js';
import {BEGINNER_PHASES} from '../src/beginner-path.js';
import {phaseInfo} from '../src/beginner-solver.js';
import {methodLessons,methodCase,methodComparison,yellowOriented} from '../src/method-catalog.js';
import {groupEffect} from '../src/algorithm-training-catalog.js';
import {explainMove,borrowedUntil,assessGoal} from '../src/coach.js';
import {competence} from '../src/learning.js';
import {emptyProfile} from '../src/progress.js';
import {SOLVED,applyMove,movesOf,stateFromMoves} from '../src/cube-rules.js';
const run=(s,seq)=>movesOf(seq).reduce(applyMove,s),seq=id=>lessons.find(l=>l.id===id).moves.join(' ');
const changed=(s,q)=>groupEffect(s,movesOf(q)).changed,edge=p=>p.key.length===2,corner=p=>p.key.length===3;
const yellowEdges=s=>[28,30,32,34].filter(i=>s[i]==='D').length,yellowCorners=s=>[27,29,33,35].filter(i=>s[i]==='D').length;

test('Every mode, technique and method lesson has complete, distinct explanations',()=>{
 for(const l of lessons.filter(l=>l.id!=='exam'))assert.equal(l.why,techniqueWhy[l.id].short);
 for(const p of BEGINNER_PHASES){assert.equal(p.why,techniqueWhy[p.id].short);assert.equal(p.sign,techniqueWhy[p.id].sign);}
 assert.deepEqual(phaseInfo.map(p=>p.id),BEGINNER_PHASES.map(p=>p.id));
 for(const l of methodLessons)assert.ok(techniqueWhy[whyForMethod[l.id]],l.id);
 const texts=[];
 for(const w of Object.values(techniqueWhy)){assert.deepEqual(Object.keys(w),['short','now','works','mistake','sign']);texts.push(...Object.values(w));}
 for(const m of Object.values(modeWhy)){assert.deepEqual(Object.keys(m),['lead','why','when']);texts.push(...Object.values(m));}
 assert.equal(new Set(texts).size,texts.length);assert.ok(texts.every(t=>t.length>25&&/[.?!]$/.test(t)));
});
test('Every mode explanation is shown exactly once, and assessments stay free of technique help',()=>{
 const dir=new URL('../src/',import.meta.url),all=readdirSync(dir).filter(f=>f.endsWith('-view.js')||f==='main.js').map(f=>[f,readFileSync(new URL(f,dir),'utf8')]);
 for(const mode of Object.keys(modeWhy)){
  const n=all.reduce((sum,[,t])=>sum+t.split(`<WhyMode mode="${mode}"`).length-1,0);
  assert.equal(n,['academy','free'].includes(mode)?0:1,mode);
 }
 assert.match(all.find(([f])=>f==='main.js')[1],/<WhyMode v-if="mode!=='exam'" :mode="mode==='free'\?'free':'academy'"\/>/);
 for(const f of ['duel','competition','pilot','transfer-training','independence'])assert.ok(!all.find(([n])=>n===f+'-view.js')[1].includes('<WhyTechnique'),f);
});
test('Explained effects are true on the cube: first two layers',()=>{
 const first=seq('first'),e=changed(SOLVED,first).filter(corner);
 const up=e.find(p=>p.before.pos==='1,1,-1'),down=e.find(p=>p.after.pos==='1,1,-1');
 assert.equal(up.after.pos,down.before.pos); // the two corners swap their layers
 assert.ok(goals.cross(run(SOLVED,first))&&!goals.cross(run(SOLVED,"R D")));
 const twice=run(run(SOLVED,first),first),twisted=groupEffect(SOLVED,movesOf(first+' '+first)).pieces.find(p=>p.key===up.key);
 assert.ok(!twisted.positionChanged&&twisted.orientationChanged&&twice!==SOLVED);
 const x=createExercise('middle',0),half=x.moves.slice(0,4).reduce(applyMove,stateFromMoves(x.startSeq));
 assert.ok(!goals.first(half)&&goals.middle(x.moves.slice(4).reduce(applyMove,half)));
 const second=groupEffect(half,x.moves.slice(4)),white=second.gained.find(p=>corner(p)&&p.key.includes('U')),mid=second.gained.find(p=>edge(p)&&!/[UD]/.test(p.key));
 for(const p of [white,mid])assert.equal(p.before.pos.split(',')[1],'-1'); // both wait in the yellow layer, then enter together
});
test('Explained effects are true on the cube: last layer',()=>{
 const only=(q,test)=>changed(SOLVED,q).every(test),yellow=p=>p.key.includes('D');
 for(const id of ['yellowCross','yellowEdges','yellowCorners'])assert.ok(only(seq(id),yellow),id);
 assert.equal(yellowEdges(run(SOLVED,seq('yellowCross'))),2);
 const swap=changed(SOLVED,seq('yellowEdges')).filter(edge);assert.equal(swap.length,2);assert.equal(swap[0].after.pos,swap[1].before.pos);
 const [a,b]=swap.map(p=>p.before.pos.split(',').map(Number));assert.ok(a[0]*b[0]+a[2]*b[2]===0); // neighbours
 assert.equal(yellowEdges(run(SOLVED,seq('yellowEdges'))),4);
 const three=changed(SOLVED,seq('yellowCorners'));assert.ok(three.length===3&&three.every(corner));
 const q=seq('yellowCorners');assert.equal(run(SOLVED,[q,q,q].join(' ')),SOLVED);
 const sune=methodCase('ollCorners',0).reference.join(' ');assert.equal(yellowCorners(run(SOLVED,sune)),1);assert.equal(yellowEdges(run(SOLVED,sune)),4);
 const u=changed(SOLVED,methodCase('pllEdges',0).reference.join(' '));assert.ok(u.length===3&&u.every(edge));
 const t=changed(SOLVED,methodCase('pllSwap',0).reference.join(' '));assert.deepEqual([t.filter(edge).length,t.filter(corner).length],[2,2]);
 for(const id of ['pllEdges','pllSwap'])assert.ok(yellowOriented(run(SOLVED,methodCase(id,0).reference.join(' '))));
});
test('Final corners: the four-turn group cancels after six rounds and always needs 6 or 12',()=>{
 const four="R' U' R U",rounds=n=>Array(n).fill(four).join(' ');
 for(let n=1;n<6;n++)assert.notEqual(run(SOLVED,rounds(n)),SOLVED);
 assert.equal(run(SOLVED,rounds(6)),SOLVED);
 const totals=new Set();
 for(let n=1;n<81;n++){const twist=[0,1,2,3].map(i=>Math.floor(n/3**i)%3);if(twist.reduce((a,b)=>a+b)%3===0)totals.add(twist.reduce((a,b)=>a+2*b,0));}
 assert.deepEqual([...totals].sort((a,b)=>a-b),[6,12]);
 for(const total of totals)assert.equal(run(SOLVED,rounds(total)),SOLVED);
});
test('Mode texts match the app: pair comparison and highest competence level',()=>{
 const saved=['pairAligned','pairSeparated','pairCornerHome'].map(id=>methodComparison(methodCase(id,0)).saved);
 assert.ok(Math.max(...saved)>=5&&Math.min(...saved)===0,saved.join());
 for(const l of methodLessons)assert.equal(!!methodComparison(methodCase(l.id,0)),l.id.startsWith('pair'),l.id);
 const stage=(independent,knowledge)=>{const p=emptyProfile();p.completed=['basics','cross'];p.knowledge=knowledge.map(k=>'cross:'+k);
  p.training={cross:{independent,attempts:3,hints:0,undos:0,quizMisses:0,quizCorrect:0,turns:0,dueAt:0}};return competence(p,'cross').stage;};
 assert.equal(stage([0,1],['a','b','c']),5);assert.ok(stage([0],['a','b','c'])<5);assert.ok(stage([0,1],['a','b'])<5);
});
test('Yellow edges: some turn of the yellow layer always matches at least two edges',()=>{
 const perms=a=>a.length<2?[a]:a.flatMap((x,i)=>perms([...a.slice(0,i),...a.slice(i+1)]).map(p=>[x,...p]));
 for(const p of perms([0,1,2,3]))assert.ok([0,1,2,3].some(r=>p.filter((x,i)=>x===(i+r)%4).length>=2));
});
test('A prepared stone was really open before the move; a stone that travels along is named as such',()=>{
 let prepared=0;
 for(const l of lessons.filter(l=>l.moves?.length)){
  const e=createExercise(l.id,0);let s=stateFromMoves(e.startSeq);
  e.moves.forEach((m,i)=>{
   const x=explainMove(s,e.moves.slice(i),l.id);
   if(x.kind==='setup'){
    const open=assessGoal(s,l.id).pending.some(p=>p.key===x.pieceKey);
    assert.equal(/bereitet die/.test(x.reason),open);assert.equal(/saß schon richtig/.test(x.reason),!open);prepared+=open;
   }
   s=applyMove(s,m);
  });
 }
 assert.ok(prepared>5);
 const e=createExercise('middle',0),s=applyMove(stateFromMoves(e.startSeq),e.moves[0]);
 assert.match(explainMove(s,e.moves.slice(1),'middle').reason,/Grün–Rot-Kante saß schon richtig.*Eigentlich geht es um die Blau–Rot-Kante\. Im übernächsten Zug drehst du die rote Ebene wieder zurück/);
});
test('Move reasons announce a return only when the plan really turns that layer back',()=>{
 assert.equal(borrowedUntil(movesOf("R D R' D'")),2);assert.equal(borrowedUntil(movesOf("B R D R' D' B'")),5);
 assert.equal(borrowedUntil(movesOf("R L R'")),0);assert.equal(borrowedUntil(movesOf("R D R")),0);assert.equal(borrowedUntil(movesOf("R2 D R2")),2);assert.equal(borrowedUntil(['R']),0);
 let returns=0,work=0;
 for(const l of lessons.filter(l=>l.moves?.length)){
  const e=createExercise(l.id,0);let s=stateFromMoves(e.startSeq);
  e.moves.forEach((m,i)=>{
   const plan=e.moves.slice(i),x=explainMove(s,plan,l.id),j=borrowedUntil(plan);
   assert.equal(/wieder zurück/.test(x.reason),j>0);returns+=j>0;
   if(/Arbeitsbereich/.test(x.reason)){assert.equal(m[0],'D');assert.equal(x.lost,0);work++;}
   if(/schon\. Dieser Zug führt/.test(x.reason))assert.ok(objectiveMet(l.id,s));
   s=applyMove(s,m);
  });
 }
 assert.ok(returns>8&&work>0,returns+'/'+work);
});
