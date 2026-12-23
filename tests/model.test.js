import test from 'node:test';
import assert from 'node:assert/strict';
import {Cube,createCube,faces,geometricMove,scramble,inverseSeq,stickerCorrect,fullFaces} from '../src/model.js';
const solved=createCube().asString();
test('All 18 physical moves: geometry agrees with canonical cubie model',()=>{for(const f of faces)for(const suffix of ['', "'", '2']){const m=f+suffix;assert.equal(geometricMove(solved,m),createCube([m]).asString(),m);}});
test('Random sequences preserve sticker counts, geometry, and inverse',()=>{for(let j=0;j<100;j++){const seq=scramble(35),cube=createCube();let state=solved;for(const m of seq){cube.move(m);state=geometricMove(state,m);assert.equal(state,cube.asString());}for(const f of faces)assert.equal([...state].filter(c=>c===f).length,9);cube.move(inverseSeq(seq).join(' '));assert.ok(cube.isSolved());}});
test('Four quarter turns and two half turns return to initial state',()=>{for(const f of faces){assert.ok(createCube([f,f,f,f]).isSolved());assert.ok(createCube([f+'2',f+'2']).isSolved());}});
test('State roundtrip and real two-phase solver',()=>{Cube.initSolver();for(let i=0;i<20;i++){const c=createCube(scramble(20));const copy=Cube.fromString(c.asString());assert.equal(copy.asString(),c.asString());copy.move(copy.solve());assert.ok(copy.isSolved());}});
test('Metrics',()=>{assert.equal(stickerCorrect(solved),54);assert.equal(fullFaces(solved),6);assert.ok(stickerCorrect(createCube(['R']).asString())<54);});
