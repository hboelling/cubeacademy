import test from 'node:test';
import assert from 'node:assert/strict';
import {betaAction,emptyBeta,cleanBeta,aggregateBetaFeedback} from '../src/beta.js';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';

const input={kind:'submit',clarity:'Klar',obstacle:'Warum dieser Zug?',wish:'Mehr Warum-Erklärungen',consent:true};
test('beta feedback requires explicit consent and only accepts bounded enum values',()=>{
 assert.equal(betaAction(null,{...input,consent:false}),null);
 assert.equal(betaAction(null,{...input,clarity:'<script>'}),null);
 assert.equal(betaAction(null,{...input,comment:'private'}),null);
 assert.equal(betaAction(null,{...input,player:'foreign'}),null);
 assert.equal(betaAction(null,{...input,updatedAt:123}),null);
 assert.equal(betaAction(null,{kind:'delete',player:'foreign'}),null);
 const result=betaAction(null,input,42);
 assert.deepEqual(result,{feedback:{clarity:input.clarity,obstacle:input.obstacle,wish:input.wish,updatedAt:42}});
 assert.deepEqual(cleanBeta({feedback:{...result.feedback,email:'private'}}),result);
 assert.deepEqual(cleanBeta({feedback:{...result.feedback,updatedAt:-1}}),emptyBeta());
 assert.deepEqual(betaAction(result,{kind:'delete'}),emptyBeta());
});
test('existing profiles migrate without resetting progress; beta feedback does not modify XP',()=>{
 const old=emptyProfile();delete old.beta;old.completed=['cross'];
 const p=sanitizeProfile(old);assert.deepEqual(p.beta,emptyBeta());assert.deepEqual(p.completed,['cross']);
 const next=sanitizeProfile({...p,beta:betaAction(p.beta,input,1)});
 assert.equal(xpOf(next),xpOf(p));assert.equal(next.beta.feedback.updatedAt,1);
});
test('beta aggregation suppresses small samples and both small cells and complements',()=>{
 const a=betaAction(null,input,1),b=betaAction(null,{...input,clarity:'Unklar'},2);
 assert.deepEqual(aggregateBetaFeedback(Array(4).fill(a)),{state:'ZuWenigDaten',minimum:5});
 const unanimous=aggregateBetaFeedback(Array(5).fill(a));assert.equal(unanimous.responses,5);assert.ok(unanimous.clarity.every(x=>x.count===null));
 const report=aggregateBetaFeedback([...Array(5).fill(a),...Array(5).fill(b),emptyBeta()]);
 assert.equal(report.responses,10);assert.equal(report.clarity.find(r=>r.label==='Klar').count,5);assert.equal(report.clarity.find(r=>r.label==='Unklar').count,5);assert.ok(report.obstacles.every(x=>x.count===null));assert.ok(!JSON.stringify(report).includes('updatedAt'));
});
