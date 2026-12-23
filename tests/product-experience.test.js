import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyProfile,sanitizeProfile,xpOf} from '../src/progress.js';
import {cleanExperience,experienceAction,guestSummary,hasGuestLearning,homeRecommendation,feedbackLink} from '../src/product-experience.js';
import {beginnerAction,INTRO_TASKS,correctIndices} from '../src/beginner-path.js';
import {isUnlocked} from '../src/course.js';
const at=1760000000000;
const choose=focus=>({kind:'choose',focus});
function sample(){const p=emptyProfile();p.completed=['basics'];p.mastered=['basics'];const t=INTRO_TASKS[0];p.beginner=beginnerAction(p.beginner,{kind:'pick',taskId:t.id,index:correctIndices(t)[0]},at);return p;}
test('V40 adds preferences with safe migration; onboarding routes reflect experience and resumable training',()=>{
 const p=sanitizeProfile({version:2});assert.equal(homeRecommendation(p,at).route,'beginner');
 p.experience=experienceAction(p.experience,choose('Vertiefen'),at);assert.equal(homeRecommendation(p,at).route,'diagnostic');
 p.experience=experienceAction(p.experience,choose('Wettkampf'),at);assert.equal(homeRecommendation(p,at).route,'competition');
 p.beginner=sample().beginner;assert.equal(homeRecommendation(p,at).route,'beginner');
 assert.equal(xpOf(p),0);
});
test('V40 guest summary stays separate from verified progress; import is idempotent and preserves existing account choices',()=>{
 const source=sample(),summary=guestSummary(source);assert.equal(hasGuestLearning(summary),true);assert.equal(summary.intro,1);
 let p=emptyProfile();p.experience=experienceAction(p.experience,choose('Anfangen'),at);
 p.experience=experienceAction(p.experience,{kind:'importGuest',summary},at);
 assert.equal(p.experience.focus,'Anfangen');assert.deepEqual(p.experience.guest.summary,summary);
 assert.equal(xpOf(p),0);assert.equal(isUnlocked('cross',p),false);assert.deepEqual(p.completed,[]);assert.deepEqual(p.mastered,[]);
 assert.deepEqual(experienceAction(p.experience,{kind:'importGuest',summary},at+100),p.experience);
 assert.deepEqual(sanitizeProfile(JSON.parse(JSON.stringify(p))).experience,p.experience);
 assert.deepEqual(source.completed,['basics']);
});
test('V40 rejects foreign identity, forged rewards, unexpected fields, invalid milestones and oversized histories',()=>{
 const summary=guestSummary(sample()),p=emptyProfile().experience;
 for(const input of [{...choose('Anfangen'),player:'foreign'},choose('anything'),{kind:'importGuest',summary,xp:9000},{kind:'importGuest',summary:{...summary,completed:['bad']}},{kind:'importGuest',summary:{...summary,completed:Array(9).fill('basics')}},{kind:'importGuest',summary:{...summary,mastered:['cross']}},{kind:'importGuest',summary:{...summary,solo:true}},{kind:'importGuest',summary:{...summary,focus:{}}},{kind:'importGuest',summary:guestSummary(emptyProfile())}])assert.equal(experienceAction(p,input,at),null);
 assert.deepEqual(cleanExperience({version:1,focus:'unknown',guest:{importedAt:at,summary:{...summary,xp:900}}}),p);
});
test('V40 feedback creates only an encoded message draft, validates category and bounds input',()=>{
 assert.equal(feedbackLink('Idee',''),null);assert.equal(feedbackLink('x','Feedback'),null);assert.equal(feedbackLink('Idee','x'.repeat(1001)),null);
 const link=feedbackLink('Idee','Bitte prüfen &subject=Manipulation\nHallo');assert.ok(link.startsWith('mailto:info@spoo-group.com?subject='));
 assert.ok(link.includes('%26subject%3DManipulation'));assert.equal((link.match(/&subject=/g)||[]).length,0);
});
