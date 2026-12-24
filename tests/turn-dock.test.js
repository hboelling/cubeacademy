import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {TurnDock,turnLabel,turnName,isNarrow} from '../src/turn-dock.js';
const dir=new URL('../src/',import.meta.url),read=f=>readFileSync(new URL(f,dir),'utf8');
const views=readdirSync(dir).filter(f=>f.endsWith('-view.js')||f==='main.js').map(f=>[f,read(f)]);
const docks=t=>t.match(/<TurnDock(?:"[^"]*"|[^>"])*>/g)||[];

test('Every cube mode with turn buttons has the mobile dock and keeps its regular grid for wide screens',()=>{
 for(const [f,t] of views){
  const grid=/class="(face-grid|bp-turn-grid|il-moves|method-turns|method-move-grid|lab-moves|journey-turns)/.test(t),shared=/<TurnControls/.test(t);
  if(!grid&&!shared)continue;
  assert.ok(docks(t).length||shared,f+': dock');assert.match(t,/dock-cube/,f+': cube host');
  if(grid)assert.match(t,/dock-alt/,f+': regular grid is hidden while the dock is shown');
  for(const g of t.match(/class="(?:face-grid|bp-turn-grid|il-moves|method-move-grid|lab-moves)[^"]*"/g)||[])assert.match(g,/dock-alt/,f+': '+g);
 }
 assert.ok(views.filter(([,t])=>docks(t).length||/<TurnControls/.test(t)).length>=23);
});
test('Duel, competition, pilot and entry test never offer a next move or undo in the dock',()=>{
 for(const f of ['duel-view.js','competition-view.js','pilot-view.js','journey-view.js']){
  const found=docks(read(f));assert.ok(found.length,f);
  for(const d of found)assert.doesNotMatch(d,/:next|:highlight|:why|can-undo|@undo/,f);
 }
 assert.match(docks(read('main.js'))[0],/:can-undo="mode==='exam'\|\|quizActive\?null:/);
 assert.match(docks(read('independence-view.js'))[0],/:next="guided&&help===3/);
 assert.match(docks(read('strategy-view.js'))[0],/:highlight="level===3\?hintMove:null"/);
});
test('Labels, half turns and the armed 2x key produce exactly one legal move',()=>{
 assert.equal(turnLabel("R'"),'Rot ↺');assert.equal(turnLabel('U2'),'Weiß 2×');assert.match(turnName('B'),/Blau.*im Uhrzeigersinn/);assert.equal(isNarrow(),false);
 const sent=[],vm={double:false,$emit:(e,m)=>sent.push([e,m])},suffixes=()=>TurnDock.computed.suffixes.call(vm).map(s=>s[0]);
 assert.deepEqual(suffixes(),['',"'"]);vm.double=true;assert.deepEqual(suffixes(),['2']);
 TurnDock.methods.act.call(vm,'F','2');assert.deepEqual(sent,[['turn','F2']]);assert.equal(vm.double,false);
 assert.equal(TurnDock.computed.wantsDouble.call({highlight:'L2',double:false}),true);
 assert.equal(TurnDock.computed.wantsDouble.call({highlight:'L',double:false}),false);
 assert.equal(TurnDock.computed.wantsDouble.call({highlight:null,double:false}),false);
});
test('The dock only takes effect on narrow screens',()=>{
 const css=read('turn-dock.css'),start=css.indexOf('@media(max-width:850px)');
 assert.match(css.slice(0,start),/\.turn-dock\{display:none\}/);assert.doesNotMatch(css.slice(0,start),/dock-cube|dock-alt/);
 assert.match(css,/safe-area-inset-bottom/);assert.match(css,/\.dock-turn\{height:44px/);
});
