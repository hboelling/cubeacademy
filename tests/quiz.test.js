import test from 'node:test';
import assert from 'node:assert/strict';
import {required,createExercise} from '../src/course.js';
import {grid,stateFromMoves,applyMove} from '../src/cube-rules.js';
import {questionFor,answerQuiz,advanceQuiz,newQuiz,knowledgeKeys,QUIZ_COUNT,QUESTION_XP} from '../src/quiz.js';
import {emptyProfile,sanitizeProfile,recordKnowledge,recordAttempt,xpOf,badgeCatalog} from '../src/progress.js';
const slot=indices=>indices.map(i=>grid[i].face).sort().join('');
test('All 96 rotated questions have four unique choices and geometrically verified answers',()=>{
 for(const lesson of required)for(let variant=0;variant<4;variant++){
  const e=createExercise(lesson.id,variant),state=stateFromMoves(e.startSeq);
  for(let i=0;i<QUIZ_COUNT;i++){
   const q=questionFor(lesson.id,variant,i);
   assert.equal(q.state,state);assert.equal(new Set(q.options.map(o=>o.id)).size,4);assert.equal(q.options.filter(o=>o.id===q.answer).length,1);
   if(i===0)assert.equal(q.answer,slot(q.indices));
   if(i===1)assert.equal(q.answer,q.indices.map(j=>state[j]).sort().join(''));
   if(i===2){assert.equal(q.afterState,applyMove(state,e.moves[0]));assert.equal(q.answer,slot(q.afterIndices));assert.equal(q.indices.map(j=>q.state[j]).sort().join(''),q.afterIndices.map(j=>q.afterState[j]).sort().join(''));}
  }
 }
});
test('Knowledge XP awarded once per lesson concept across retries and variants; old profiles migrate',()=>{
 let p=emptyProfile();
 assert.equal(recordKnowledge(p,'cross:target').knowledge.length,0);
 assert.equal(advanceQuiz(newQuiz()),null);let q=newQuiz();
 for(let i=0;i<3;i++){const question=questionFor('basics',0,i);q=answerQuiz(q,'basics',0,question.answer,p.knowledge.includes(question.key));assert.equal(q.results[i].earned,QUESTION_XP);assert.equal(answerQuiz(q,'basics',0,question.answer,false),null);p=recordKnowledge(p,question.key);q=advanceQuiz(q);}
 assert.equal(q.index,3);assert.equal(xpOf(p),30);assert.ok(badgeCatalog.find(b=>b.id==='aha').earned(p));assert.equal(p.completed.length,0);
 const repeat=questionFor('basics',1,0);assert.equal(answerQuiz(newQuiz(),'basics',1,repeat.answer,true).results[0].earned,0);
 assert.equal(xpOf(recordKnowledge(p,repeat.key)),30);
 assert.equal(xpOf(sanitizeProfile({version:2,completed:['basics'],knowledge:['invalid','basics:position','basics:position']})),40);
 let migrated=sanitizeProfile({version:2,completed:['basics']});assert.equal(migrated.knowledge.length,0);assert.equal(xpOf(migrated),30);
});
test('Incorrect answers, skipped questions, invalid IDs and out-of-order transitions cannot award XP',()=>{
 let quiz=newQuiz(),question=questionFor('basics',2,0);
 assert.equal(answerQuiz(quiz,'basics',2,'made-up',false),null);
 const wrong=question.options.find(o=>o.id!==question.answer).id;
 quiz=answerQuiz(quiz,'basics',2,wrong,false);assert.equal(quiz.results[0].earned,0);assert.equal(quiz.results[0].correct,false);
 quiz=advanceQuiz(quiz);quiz=answerQuiz(quiz,'basics',2,null,false);assert.equal(quiz.results[1].earned,0);assert.equal(quiz.results[1].choice,null);
});
