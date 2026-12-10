import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeAdvancedDrills} from '../blog-src/source/review/llm/advanced-drills.mjs';
import {mergeCourseUpdate,mergeCourseEvidence} from '../blog-src/source/review/llm/course-update.mjs';
import {mergeExamPractice,mergePracticeEvidence,preparePracticeState} from '../blog-src/source/review/llm/exam-practice.mjs';
import {grade,isAnswered,freshState,restoreState,recordAttempt,recordWrittenMistake} from '../blog-src/source/review/llm/model.mjs';
import {fieldsMarkup,collectFieldValues} from '../blog-src/source/review/llm/field-inputs.mjs';
import {writtenMarkup} from '../blog-src/source/review/written-parts.mjs';
import {sentenceCounts,notesMarkup} from '../blog-src/source/review/sentence-attention.mjs';
const root=new URL('../blog-src/source/review/llm/',import.meta.url),read=f=>JSON.parse(readFileSync(new URL(f,root),'utf8'));
const source=read('content.json'),cp=read('checkpoints.json'),course=read('course-update.json'),bank=read('exam-practice.json');
let prior=mergeAdvancedDrills(source,read('drill-additions.json'));prior.questions.push(...cp.questions);prior.checkpoints=cp.checkpoints;prior=mergeCourseUpdate(prior,course);
const snapshot=JSON.stringify(prior),data=mergeExamPractice(prior,bank),map=new Map(data.questions.map(q=>[q.id,q]));
const evidence=mergePracticeEvidence(mergeCourseEvidence(read('sentence-evidence.json'),read('knowledge-zh.json'),course),bank);
assert.equal(JSON.stringify(prior),snapshot,'Do not overwrite original questions, keys or collections');
assert.equal(data.questions.length,1487);assert.equal(map.size,1487);assert.deepEqual(data.exams,prior.exams);
assert.deepEqual(data.homeworks.map(g=>g.questions.length),[20,20,20,20,20]);assert.equal(bank.coverage.length,19);
assert.deepEqual(bank.writtenCollections.map(g=>g.questions.length),[6,6,6,6,6]);
assert.equal(data.writtenCollections.flatMap(g=>g.questions).length,292);assert.equal(new Set(data.writtenCollections.flatMap(g=>g.questions)).size,292);
assert.equal(data.drills.length,10);assert.ok(data.drills.every(g=>g.questions.length===6));
const daily=[...data.topics.flatMap(t=>t.questions),...data.checkpoints.flatMap(g=>g.questions),...data.quizzes.flatMap(g=>g.questions),...data.drills.flatMap(g=>g.questions),...data.homeworks.flatMap(g=>g.questions)];
assert.equal(daily.length,765);assert.equal(new Set(daily).size,765);
for(const id of daily){const q=map.get(id);assert.ok(q.kind==='choice'||q.kind==='fields'&&q.fieldChoices,id);}
for(const g of data.legacyHomeworks)for(const id of g.questions){assert.ok(data.writtenCollections.some(g=>g.questions.includes(id)));assert.deepEqual(map.get(id),prior.questions.find(q=>q.id===id));}
for(const g of data.legacyDrills)for(const id of g.questions.filter(id=>map.get(id).kind==='written'))assert.ok(data.writtenCollections.some(g=>g.questions.includes(id)));
const oldStems=new Set(prior.questions.map(q=>(q.context??q.prompt).replace(/\s+/g,' ').toLowerCase().trim()));
const newStems=new Set(),counts={A:0,B:0,C:0,D:0};
for(const q of bank.questions){
 const stem=(q.context??q.prompt).replace(/\s+/g,' ').toLowerCase().trim();assert.ok(!oldStems.has(stem),q.id+' repeats an old stem');assert.ok(!newStems.has(stem),q.id+' duplicate');newStems.add(stem);
 assert.ok(q.sourceQuestions.every(id=>map.has(id)));assert.ok(q.evidence.length);assert.ok(q.evidence.every(id=>evidence.sentences[id]));
 assert.doesNotMatch(q.prompt+' '+q.rationale+' '+Object.values(q.choices??{}).join(' '),/[\u4e00-\u9fff]|TODO|TBD/);
 if(q.kind==='choice'){
  counts[q.answer[0]]++;assert.equal(new Set(Object.values(q.choices)).size,4);assert.equal(q.answer.length,1);
  for(const key of 'ABCD')assert.equal(grade(q,[key]),q.answer[0]===key,q.id);assert.equal(grade(q,[]),false);assert.equal(grade(q,['A','B']),false);
 }else{
  assert.equal(q.subparts.length,3);assert.equal((writtenMarkup(q,[]).match(/<textarea/g)??[]).length,3);assert.equal(isAnswered(q,['a','b','']),false);assert.equal(isAnswered(q,['a','b','c']),true);
  for(const p of q.subparts){assert.ok(p.prompt&&p.solution);assert.ok(!writtenMarkup(q,[]).includes(p.solution));}
  assert.deepEqual(Object.keys(evidence.questions[q.id].parts),['0','1','2']);
 }
}
assert.deepEqual(counts,{A:25,B:25,C:25,D:25});
for(const row of bank.coverage){assert.ok(row.questions.length);assert.ok(row.questions.every(id=>map.get(id).homework===row.homework&&map.get(id).problem===row.problem));}
assert.equal(bank.principles.length,14);
for(const p of bank.principles){assert.equal(evidence.translations.sentences[p.id].source,p.text);assert.ok(evidence.topics[p.topic].readingBlocks.some(b=>b.sentences.includes(p.id)));}
// Each input option is checked against the unchanged source grader, including
// rounding tolerance; there must be exactly one correct option per subfield.
for(const [id,choices]of Object.entries(bank.fieldChoices)){
 const q=map.get(id),old=prior.questions.find(q=>q.id===id);assert.deepEqual(q.answer,old.answer);
 const html=fieldsMarkup(q,[]);assert.doesNotMatch(html,/type="text"|<textarea|class="option [^"]*correct/);assert.equal((html.match(/<fieldset/g)??[]).length,q.answer.length);
 choices.forEach((options,i)=>{assert.equal(options.filter(option=>{const a=[...q.answer];a[i]=option;return grade(q,a);}).length,1,id+':'+i);});
 const controls=choices.flatMap((values,i)=>values.map(value=>({dataset:{field:String(i)},value,checked:value===q.answer[i]})));
 assert.deepEqual(collectFieldValues(q,controls),q.answer);assert.equal(grade(q,collectFieldValues(q,controls)),true);
 controls.filter(x=>x.dataset.field==='0').forEach(x=>x.checked=false);assert.equal(collectFieldValues(q,controls)[0],'');assert.equal(isAnswered(q,collectFieldValues(q,controls)),false);
}
const mixed=map.get('quiz-1-10');assert.match(fieldsMarkup(mixed,['2.960','44281.08','0.82','159843.9','false','true']),/checked/);
assert.match(fieldsMarkup(mixed,['legacy <value>']),/legacy &lt;value&gt;/);
// Preserve old answers and route a saved written task into the new written area.
const state=freshState(),oldQuestion=map.get('hw-5-p3-a8');recordAttempt(state,oldQuestion,['Resolved containment']);recordWrittenMistake(state.attempts[oldQuestion.id]);state.view='homework';state.selected.homework=5;state.positions['homework-5']=data.legacyHomeworks[4].questions.indexOf(oldQuestion.id);state.read[3]=true;state.notes['topic-3']='Keep my note';
const clean=restoreState(JSON.parse(JSON.stringify(state)),data),migrated=preparePracticeState(clean,data);assert.equal(migrated.view,'written');assert.equal(migrated.selected.written,305);assert.equal(data.writtenCollections.find(g=>g.id===305).questions[migrated.positions['written-305']],oldQuestion.id);assert.equal(migrated.read[3],true);assert.equal(migrated.notes['topic-3'],'Keep my note');assert.equal(migrated.attempts[oldQuestion.id].wrongCount,1);
const again=preparePracticeState(restoreState(migrated,data),data);assert.equal(again.view,'written');assert.equal(again.practiceVersion,1);assert.equal(again.positions['written-305'],migrated.positions['written-305']);
const w=map.get('hw-breakthrough-1-01');recordAttempt(again,w,['a','b','c']);again.attempts[w.id].partSelf=[true,false,true];recordWrittenMistake(again.attempts[w.id],1);
const backup=restoreState(again,data);assert.deepEqual(backup.attempts[w.id].partSelf,[true,false,true]);assert.deepEqual(backup.attempts[w.id].partWrongCounts,{1:1});
const targets=evidence.questions[w.id].parts['1'];const countsMap=sentenceCounts(evidence,[{id:w.id,wrongCount:1,sentenceWrongCounts:Object.fromEntries(targets.map(id=>[id,1]))}]);assert.equal(countsMap.size,targets.length);assert.ok(notesMarkup(evidence,evidence.sentences[targets[0]].topic,[{id:w.id,wrongCount:4}]).includes('attention-red'));
// Numerical checks use independently computed quantities, not the authoring key.
const answer=id=>{const q=map.get(id);return q.choices[q.answer[0]];},near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
near((2-1.8)**2+.09+.16,.29);assert.match(answer('hw-exam-1-mc-02'),/0\.29/);
near(3*8*64/.6,2560);assert.match(answer('hw-exam-1-mc-06'),/2560/);
near(2*4*2500/60,1000/3);assert.match(answer('hw-exam-1-mc-09'),/333\.33/);
assert.equal((8+4-1)*2,22);assert.match(answer('hw-exam-2-mc-01'),/22.*8\/11/);
assert.equal(Math.floor(2/(.01-.001))+1,223);assert.equal(answer('hw-exam-2-mc-19'),'223');
assert.equal(Math.sqrt(4.8e24/120)/1e9,200);assert.match(answer('hw-exam-3-mc-10'),/200B.*4T/);
near((100*.1+900*.01)/1000,.019);assert.equal(answer('hw-exam-3-mc-16'),'.019');
assert.equal(Math.ceil(1003/8)*3,378);assert.equal(answer('hw-exam-4-mc-02'),'378');
assert.equal(2*8*(512+512),16384);assert.equal(answer('hw-exam-4-mc-05'),'16384');
near((1-.2)/49*1000,16.3265306122449);assert.match(answer('hw-exam-5-mc-10'),/16\.33/);
assert.equal(answer('hw-exam-5-mc-11'),'100');
console.log('Exam-style homework passed: 100 balanced MCQs, 30 three-part written problems, 19-source-problem coverage, 765 choice-only daily questions, 12 converted Quiz inputs, 292 preserved/new written questions, numerical oracles, exact subpart mistakes and legacy progress migration.');
