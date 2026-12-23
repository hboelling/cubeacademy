import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=name=>readFile(new URL('../'+name,import.meta.url),'utf8');

test('Legal links are in the shared footer outside the conditional game main and available in registration',async()=>{
 const app=await source('src/main.js');
 const foot=app.match(/<\/main>\s*<footer class="site-footer">([\s\S]*?)<\/footer>/);
 assert.ok(foot);
 assert.match(foot[1],/href="\/impressum\.html">Impressum<\/a>/);
 assert.match(foot[1],/href="\/datenschutz\.html">Datenschutz<\/a>/);
 assert.match(app,/authMode==='register'" class="muted"[^>]*>Informationen zur Datenverarbeitung: <a[^>]*href="\/datenschutz\.html"/);
});
test('Standalone legal pages have readable identity, internal navigation and local stylesheet only',async()=>{
 for(const [name,title,sourceLink] of [['impressum','Impressum','impressum'],['datenschutz','Datenschutz','datenschutz']]){
  const html=await source(name+'.html');
  assert.match(html,new RegExp('<title>'+title+' – Cube Academy</title>'));
  assert.match(html,new RegExp('<h1>'+title+'</h1>'));
  assert.match(html,/SPOO Group GmbH/);
  assert.match(html,/Heinrich-Hertz-Straße 2/);
  assert.match(html,/mailto:info@spoo-group\.com/);
  assert.match(html,new RegExp('https://www\\.spoo-group\\.com/'+sourceLink+'"'));
  assert.match(html,/href="\/impressum\.html"/);
  assert.match(html,/href="\/datenschutz\.html"/);
  assert.match(html,/href="\/"/);
  assert.match(html,/href="\/src\/legal\.css"/);
  assert.doesNotMatch(html,/<script\b|<iframe\b|<img\b|<link[^>]+href="https?:|\son[a-z]+\s*=/i);
 }
});
test('Imprint data and privacy information match sourced business details and documented app capabilities',async()=>{
 const imprint=await source('impressum.html'),privacy=await source('datenschutz.html');
 for(const item of ['Heinz-Joachim Bölling','HRB 260821','DE 151412006','Amtsgericht Freiburg','Verbraucherstreitbeilegung'])assert.ok(imprint.includes(item),item);
 assert.doesNotMatch(imprint,/ec\.europa\.eu\/consumers\/odr/);
 for(const item of ['Gastmodus','objyDB','Sitzungscookie','Kamera, Fotos und Sprachcoach','Aufbewahrungsfristen','Datenschutzerklärung der SPOO Group öffnen','Hetzner Online GmbH','Einladung zur geschlossenen Beta','Rechtsgrundlagen','Baden-Württemberg'])assert.ok(privacy.includes(item),item);
 assert.doesNotMatch(privacy,/zu vervollständigen|Betriebskonfiguration/);
});
