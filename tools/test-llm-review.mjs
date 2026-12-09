import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {freshState,grade,isAnswered,recordAttempt,restoreState,examScore,STORAGE_KEY} from '../blog-src/source/review/llm/model.mjs';
import {fieldsMarkup,collectFieldValues,isBooleanField,isBooleanChoice} from '../blog-src/source/review/llm/field-inputs.mjs';
const root=fileURLToPath(new URL('../blog-src/source/review/llm/',import.meta.url));
const data=JSON.parse(readFileSync(root+'content.json','utf8')),map=new Map(data.questions.map(q=>[q.id,q]));
assert.equal(data.pageCount,309);assert.equal(data.pages.length,309);assert.equal(data.topics.length,61);
assert.equal(data.questions.length,494);assert.equal(map.size,494);
assert.equal(data.questions.filter(q=>q.group==='core').length,183);
assert.equal(data.questions.filter(q=>q.group==='quiz').length,122);
assert.equal(data.questions.filter(q=>q.group==='drill').length,49);
assert.equal(data.questions.filter(q=>q.kind==='fields').length,12);
assert.equal(data.quizzes.length,5);assert.deepEqual(data.quizzes.map(q=>q.questions.length),[25,23,23,26,25]);
assert.equal(data.drills.length,11);assert.equal(data.exams.length,10);
for(const t of data.topics){assert.ok(t.notesText.length);assert.equal(t.questions.length,3);for(const id of t.questions)assert.equal(map.get(id).topic,t.id);}
for(let n=1;n<=309;n++)assert.ok(existsSync(root+`pages/${String(n).padStart(3,'0')}.jpeg`));
for(const q of data.questions){
  assert.ok(q.page>=1&&q.page<=309);
  for(const p of [...q.images,...q.solutionImages??[]]){assert.match(p,/^images\/[a-z0-9-]+\.jpeg$/);assert.ok(existsSync(root+p),p);}
  if(q.kind!=='written'){
    assert.equal(grade(q,q.answer),true,q.id);
    assert.equal(grade(q,[]),false,q.id);
    assert.equal(isAnswered(q,q.answer),true,q.id);
  }
  if(q.kind==='choice')for(const a of q.answer)assert.ok(Object.hasOwn(q.choices,a),`${q.id}: ${a}`);
  if(q.group==='quiz')assert.ok(q.topic>=1&&q.topic<=61&&q.lesson>=1&&q.lesson<=11);
}
// Independently transcribed from the PDF's key tables and original Quiz keys.
for(const [id,key]of Object.entries({'core-1-1':'D','core-12-1':'A','quiz-1-4':'BC','quiz-1-11':'ACD','quiz-1-16':'BD','quiz-3-5':'ABCD','quiz-4-18':'ABD','quiz-5-23':'ABE','mock-1-a7':'C','mock-1-a9':'AC'}))assert.equal(map.get(id).answer.join(''),key,id);
assert.equal(grade(map.get('quiz-1-4'),['B']),false);
assert.equal(grade(map.get('quiz-1-4'),['B','C','D']),false);
assert.equal(grade(map.get('quiz-1-4'),['C','B']),true);
assert.equal(grade(map.get('quiz-1-3'),['450.00','41.67','25.0','.27']),true);
assert.equal(grade(map.get('quiz-1-3'),['450','41.60','25','.27']),false);
assert.equal(grade(map.get('quiz-4-26'),['.833','.4','.667']),true);
assert.equal(grade(map.get('quiz-4-26'),['.83','.4','.667']),false);
assert.equal(grade(map.get('quiz-1-6'),['k batch sync','K–sync','Fully-sync']),false,'hyphen meaning is retained');
assert.equal(grade(map.get('quiz-1-6'),['K-batch sync',' k–sync ','fully-sync']),true);
assert.equal(grade(map.get('quiz-1-8'),['False','False','False','True','False']),true);
// Boolean subparts use separate radio groups while mixed numeric values keep
// their original indexes. Selecting False must count as an answer.
const verdictQuestion=map.get('quiz-1-8'),mixedQuestion=map.get('quiz-1-10');
assert.equal(data.questions.filter(q=>q.kind==='fields').reduce((n,q)=>n+q.answer.filter((_,i)=>isBooleanField(q,i)).length,0),7);
assert.equal(isBooleanChoice(map.get('quiz-1-17')),true);
assert.equal(isBooleanChoice(map.get('quiz-1-4')),false);
const radioMarkup=fieldsMarkup(verdictQuestion,[' false ','','','TRUE','']);
assert.equal((radioMarkup.match(/type="radio"/g)??[]).length,10);
assert.equal((radioMarkup.match(/type="text"/g)??[]).length,0);
assert.equal((radioMarkup.match(/ checked/g)??[]).length,2);
assert.equal(new Set([...radioMarkup.matchAll(/name="([^"]+)"/g)].map(m=>m[1])).size,5);
assert.match(radioMarkup,/When K=P, K-batch sync is same as Sync/);
assert.equal((fieldsMarkup(mixedQuestion).match(/type="text"/g)??[]).length,4);
assert.equal((fieldsMarkup(mixedQuestion).match(/type="radio"/g)??[]).length,4);
assert.equal((fieldsMarkup(mixedQuestion,[],true).match(/ disabled/g)??[]).length,8);
const controls=mixedQuestion.answer.flatMap((value,i)=>isBooleanField(mixedQuestion,i)?['True','False'].map(v=>({dataset:{field:String(i)},value:v,checked:v===value})):[{dataset:{field:String(i)},value}]);
const mixedValues=collectFieldValues(mixedQuestion,controls);
assert.deepEqual(mixedValues,mixedQuestion.answer);assert.equal(grade(mixedQuestion,mixedValues),true);assert.equal(isAnswered(mixedQuestion,mixedValues),true);
controls.filter(c=>c.dataset.field==='4').forEach(c=>c.checked=false);
assert.equal(collectFieldValues(mixedQuestion,controls)[4],'');
assert.equal(isAnswered(mixedQuestion,collectFieldValues(mixedQuestion,controls)),false);
const verdictState=freshState();recordAttempt(verdictState,verdictQuestion,['True','False','False','True','False']);recordAttempt(verdictState,verdictQuestion,verdictQuestion.answer);
assert.equal(verdictState.attempts[verdictQuestion.id].wrongCount,1);
assert.deepEqual(restoreState(JSON.parse(JSON.stringify(verdictState)),data).attempts[verdictQuestion.id],JSON.parse(JSON.stringify(verdictState.attempts[verdictQuestion.id])));
assert.equal(isAnswered(map.get('quiz-1-3'),['450','','25','.27']),false);
const s=freshState(),q=map.get('quiz-1-4');
recordAttempt(s,q,['B'],'2026-12-07T12:00:00Z');recordAttempt(s,q,['B','C'],'2026-12-07T12:01:00Z');
assert.equal(s.attempts[q.id].history.length,2);assert.equal(s.attempts[q.id].everNeedsReview,true);assert.equal(s.attempts[q.id].correct,true);
const written=map.get('drill-1-1');recordAttempt(s,written,['RSS = ...']);s.attempts[written.id].self=false;s.attempts[written.id].everNeedsReview=true;
recordAttempt(s,written,['ESS = 310']);s.attempts[written.id].self=true;
assert.equal(s.attempts[written.id].everNeedsReview,true);
for(const e of data.exams){assert.equal(e.questions.length,14);assert.equal(e.questions.reduce((n,id)=>n+map.get(id).points,0),100);}
const e=data.exams[0];for(const id of e.questions){const q=map.get(id);recordAttempt(s,q,q.answer??['work']);if(q.kind==='written')s.attempts[id].selfScores=[5,4,3,2];}
assert.deepEqual(examScore(e,s,map),{auto:20,self:56,graded:4,total:76,complete:true});
s.attempts['mock-1-b4'].selfScores=[5,null,3,2];assert.equal(examScore(e,s,map).complete,false);
s.exams[1]={startedAt:Date.now(),deadline:Date.now()+60000,submitted:false,drafts:{'mock-1-a1':['C']}};
const roundtrip=restoreState(JSON.parse(JSON.stringify(s)),data);assert.deepEqual(roundtrip.attempts['quiz-1-4'].history,s.attempts['quiz-1-4'].history);assert.equal(roundtrip.exams[1].deadline,s.exams[1].deadline);
assert.equal(roundtrip.attempts[written.id].everNeedsReview,true);
assert.throws(()=>restoreState({version:999},data));
const dirty=restoreState({version:1,topic:-1,page:999,attempts:{unknown:{draft:['x']},'mock-1-b1':{selfScores:[999,-1,'oops',5],history:[]}}},data);
assert.equal(dirty.topic,1);assert.equal(dirty.page,1);assert.ok(!dirty.attempts.unknown);assert.deepEqual(dirty.attempts['mock-1-b1'].selfScores,[null,null,null,5]);
assert.notEqual(STORAGE_KEY,'coms-w4111-final-review-v1');
assert.equal(data.sources.length,10);
for(const source of data.sources){const bytes=readFileSync(root+source.path);assert.equal(createHash('sha256').update(bytes).digest('hex'),source.sha256);}
assert.equal(createHash('sha256').update(readFileSync(root+'review.pdf')).digest('hex'),data.sha256);
assert.equal(data.sources[2].version,'Spring 2026');assert.equal(data.sources[6].pageCount,161);
assert.equal(data.topics[40].sourcePage,null);assert.match(data.topics[40].sourceNotice,/未含 DistServe/);
assert.deepEqual(data.topics[41].sourceRange,[102,143]);assert.deepEqual(data.topics[42].sourceRange,[144,161]);
console.log('LLM review passed: 309 pages; 494 questions; 10 source hashes; grading, exam totals, history and backup checks.');
