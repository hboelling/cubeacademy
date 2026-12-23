import test from 'node:test';
import assert from 'node:assert/strict';
import {Cube} from '../src/model.js';
import {SOLVED,applyMove,stateFromMoves,scramble,faces} from '../src/cube-rules.js';
import {inspectCube,edges,corners,rotateFace,splitFaces,joinFaces,validatePlan} from '../src/physical-rules.js';
import {solveBeginner,stages,tableSizes} from '../src/beginner-solver.js';
import {sampleFace,sampleSquare,classifyColor} from '../src/camera-colors.js';
import {validSession,flatMoves,sessionState,locationOf} from '../src/physical-session.js';
function alter(s,indices,values){const out=[...s];indices.forEach((v,i)=>out[v]=values[i]);return out.join('');}
test('Physical facelet validation rejects impossible edge flip, corner twist, two-piece swap, center/count and mirrored corners',()=>{
 assert.equal(inspectCube(SOLVED).ok,true);assert.equal(inspectCube('?'.repeat(54)).code,'incomplete');
 const edge=edges[0];assert.equal(inspectCube(alter(SOLVED,edge,[SOLVED[edge[1]],SOLVED[edge[0]]])).code,'flip');
 const corner=corners[0];assert.equal(inspectCube(alter(SOLVED,corner,[SOLVED[corner[2]],SOLVED[corner[0]],SOLVED[corner[1]]])).code,'twist');
 assert.equal(inspectCube(alter(SOLVED,[...edges[0],...edges[1]],[...edges[1],...edges[0]].map(i=>SOLVED[i]))).code,'parity');
 assert.equal(inspectCube(alter(SOLVED,[corner[1],corner[2]],[SOLVED[corner[2]],SOLVED[corner[1]]])).code,'pieces');
 assert.equal(inspectCube(alter(SOLVED,[4,13],['R','U'])).code,'centers');assert.equal(inspectCube(alter(SOLVED,[0],['R'])).code,'colors');
});
test('Validation agrees with canonical cubie permutations and orientations over 1000 legal random states',()=>{
 for(let i=0;i<1000;i++){const s=stateFromMoves(scramble(25)),v=inspectCube(s),cube=Cube.fromString(s);assert.ok(v.ok);assert.deepEqual(v.edges.permutation,cube.ep);assert.deepEqual(v.edges.orientations,cube.eo);assert.deepEqual(v.corners.permutation,cube.cp);assert.deepEqual(v.corners.orientations,cube.co);assert.equal(joinFaces(splitFaces(s)),s);}
});
test('All seven stage projection spaces are covered and every randomized cube reaches each true intermediate goal',()=>{
 assert.deepEqual(tableSizes(),[190080,136080,26880,192,24,324,27]);
 for(let i=0;i<300;i++){const initial=i===0?SOLVED:stateFromMoves(scramble(25));const p=solveBeginner(initial);assert.ok(validatePlan(initial,p,stages));let s=initial;
  for(let j=0;j<p.length;j++){let off=0;for(const n of p[j].groups){s=p[j].moves.slice(off,off+n).reduce(applyMove,s);off+=n;if(j>0)assert.ok(stages[j-1][1](s));}assert.equal(off,p[j].moves.length);assert.ok(stages[j][1](s));}assert.equal(s,SOLVED);}
});
test('Face rotations are invertible, centered image sampling detects six colors and marks dark patches uncertain',()=>{
 const a=[0,1,2,3,4,5,6,7,8];assert.deepEqual(rotateFace(a),[6,3,0,7,4,1,8,5,2]);assert.deepEqual(rotateFace(rotateFace(rotateFace(rotateFace(a)))),a);
 const rgb={U:[235,235,230],R:[220,12,15],F:[20,180,60],D:[240,220,15],L:[250,120,15],B:[20,65,215],'?':[12,12,12]};const labels=['U','R','F','D','L','B','?','U','R'];const w=120,h=90,q=sampleSquare(w,h),data=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let col=Math.floor((x-q.x)/(q.size/3)),row=Math.floor((y-q.y)/(q.size/3));const c=row>=0&&row<3&&col>=0&&col<3?labels[row*3+col]:'?';data.set([...rgb[c],255],(y*w+x)*4);}
 const results=sampleFace({width:w,height:h,data});assert.deepEqual(results.map(r=>r.color),labels);assert.ok(results.filter(r=>r.color!=='?').every(r=>r.confidence>=.62));assert.equal(classifyColor(230,0,0).color,'R');
});
test('Session rejects malformed or tampered routes and accurately replays next/previous position and phase',()=>{const initial=stateFromMoves(['R','U','F']),phases=solveBeginner(initial),s={initial,phases,revision:0,cursor:0};assert.ok(validSession(s));const total=flatMoves(s).length;for(let i=0;i<=total;i++){s.cursor=i;assert.ok(validSession(s));assert.equal(sessionState(s),flatMoves(s).slice(0,i).reduce(applyMove,initial));assert.ok(locationOf(s).phase<=7);}assert.equal(sessionState(s),SOLVED);assert.equal(locationOf(s).phase,7);assert.equal(validSession({...s,cursor:total+1}),false);const bad=structuredClone(s);bad.phases[0].moves.push('R');assert.equal(validSession(bad),false);});
