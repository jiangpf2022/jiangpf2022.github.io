import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeAdvancedDrills} from '../blog-src/source/review/llm/advanced-drills.mjs';
import {mergeCourseUpdate,mergeCourseEvidence} from '../blog-src/source/review/llm/course-update.mjs';
import {mergeExamPractice,mergePracticeEvidence,preparePracticeState} from '../blog-src/source/review/llm/exam-practice.mjs';
import {mergeWrittenGuide,mergeWrittenEvidence,prepareWrittenGuideState,answerMethodMarkup} from '../blog-src/source/review/llm/written-guide.mjs';
import {freshState,restoreState,recordAttempt,recordWrittenMistake,grade} from '../blog-src/source/review/llm/model.mjs';
import {writtenMarkup} from '../blog-src/source/review/written-parts.mjs';
import {sentenceCounts} from '../blog-src/source/review/sentence-attention.mjs';
const root=new URL('../blog-src/source/review/llm/',import.meta.url),read=f=>JSON.parse(readFileSync(new URL(f,root),'utf8'));
const source=read('content.json'),cp=read('checkpoints.json'),course=read('course-update.json'),practice=read('exam-practice.json'),bank=read('written-guide.json');
let prior=mergeAdvancedDrills(source,read('drill-additions.json'));prior.questions.push(...cp.questions);prior.checkpoints=cp.checkpoints;prior=mergeExamPractice(mergeCourseUpdate(prior,course),practice);
const snapshot=JSON.stringify(prior),data=mergeWrittenGuide(prior,bank),map=new Map(data.questions.map(q=>[q.id,q]));
const evidence=mergeWrittenEvidence(mergePracticeEvidence(mergeCourseEvidence(read('sentence-evidence.json'),read('knowledge-zh.json'),course),practice),bank);
assert.equal(JSON.stringify(prior),snapshot);assert.equal(data.questions.length,1547);assert.equal(map.size,1547);assert.deepEqual(data.exams,prior.exams);
for(const q of prior.questions)assert.deepEqual(map.get(q.id),q,'Retain every existing question, grading key and ID');
const featured=data.writtenCollections.filter(g=>g.featured),all=data.writtenCollections.flatMap(g=>g.questions);
assert.equal(featured.length,20);assert.equal(featured.flatMap(g=>g.questions).length,90);assert.equal(new Set(all).size,352);assert.equal(all.length,352);
for(const id of prior.writtenCollections.flatMap(g=>g.questions))assert.ok(all.includes(id));
const stems=new Set(prior.questions.map(q=>(q.context??q.prompt).replace(/\s+/g,' ').toLowerCase()));
for(const q of bank.questions){
 const stem=q.context.replace(/\s+/g,' ').toLowerCase();assert.ok(!stems.has(stem),q.id);stems.add(stem);
 assert.equal(q.kind,'written');assert.equal(q.subparts.length,3);assert.equal(q.points,6);assert.equal((writtenMarkup(q,[]).match(/<textarea/g)??[]).length,3);
 const promptHTML=writtenMarkup(q,[]);for(const p of q.subparts){assert.ok(p.prompt.trim()&&p.solution.trim(),q.id);assert.ok(!promptHTML.includes(p.solution));assert.doesNotMatch(p.prompt+' '+p.solution,/[\u4e00-\u9fff]|TODO|TBD/);}
 assert.deepEqual(Object.keys(q.partEvidence),['0','1','2']);for(const ids of Object.values(q.partEvidence)){assert.ok(ids.length>=1&&ids.length<=4,q.id+' precise evidence');assert.ok(ids.every(id=>evidence.sentences[id]));}
 assert.deepEqual(evidence.questions[q.id].parts,q.partEvidence);
}
for(const u of bank.units){
 assert.equal(u.steps.length,4);assert.equal(u.scoring.length,3);assert.equal(u.pitfalls.length,2);assert.ok(u.questions.length>=3);assert.ok(u.core.length>=1);
 for(const pair of [u.trigger,u.framework,...u.steps,...u.scoring,...u.pitfalls]){assert.equal(pair.length,2);assert.doesNotMatch(pair[0],/[\u4e00-\u9fff]|TODO|TBD/);assert.match(pair[1],/[\u4e00-\u9fff]/);}
 const html=answerMethodMarkup(u,evidence,[]);assert.match(html,/How to answer/);assert.match(html,/Answer framework/);assert.match(html,/lang="zh-CN"/);assert.doesNotMatch(html,/undefined|<textarea/);
 for(const id of u.core)assert.ok(evidence.translations.sentences[id],id+' bilingual core excerpt');
 for(const qid of u.questions){assert.ok(map.has(qid));assert.ok(!html.includes(map.get(qid).subparts[0].solution),'Methods must not reveal the current exercise reference');}
}
// Existing histories and focused problem positions survive regrouping and backups.
const state=freshState(),q=map.get('hw-breakthrough-5-06');recordAttempt(state,q,['first','second','third']);recordWrittenMistake(state.attempts[q.id],2);state.attempts[q.id].partSelf=[true,true,false];state.view='written';state.selected.written=205;state.positions['written-205']=5;state.practiceVersion=1;
state.read[50]=true;state.notes['topic-50']='Retain my preference note';
const migrated=prepareWrittenGuideState(preparePracticeState(restoreState(state,data),data),data),unit=featured.find(g=>g.questions.includes(q.id));
assert.equal(migrated.selected.written,unit.id);assert.equal(unit.questions[migrated.positions[`written-${unit.id}`]],q.id);assert.equal(migrated.positions['written-205'],5);assert.equal(migrated.attempts[q.id].partWrongCounts[2],1);assert.deepEqual(migrated.attempts[q.id].partSelf,[true,true,false]);assert.equal(migrated.read[50],true);assert.equal(migrated.notes['topic-50'],state.notes['topic-50']);
const restored=prepareWrittenGuideState(restoreState(migrated,data),data);assert.equal(restored.writtenGuideVersion,1);assert.equal(restored.selected.written,unit.id);assert.equal(restored.positions[`written-${unit.id}`],migrated.positions[`written-${unit.id}`]);
// Precise existing mistake colors also work in the answer-guide principles.
const target=bank.units[13].core[0],newq=bank.questions.find(q=>q.partEvidence['0'].includes(target));assert.ok(newq);
const entries=[{id:newq.id,q:newq,wrongCount:4,sentenceWrongCounts:{[target]:4},pending:true}];
const colored=answerMethodMarkup(bank.units[13],evidence,entries);assert.match(colored,/attention-red/);const counts=sentenceCounts(evidence,entries);assert.equal(counts.get(target).count,4);
// Each original Quiz question appears once in the lesson-specific partition.
assert.equal(data.quizzes.length,5);assert.deepEqual(data.quizzes.map(g=>g.questions),prior.quizzes.map(g=>g.questions));
const placed=data.lessonQuizzes.flatMap(g=>g.questions);assert.equal(placed.length,122);assert.equal(new Set(placed).size,122);assert.deepEqual(new Set(placed),new Set(source.quizzes.flatMap(g=>g.questions)));
assert.deepEqual(bank.quizScopes.map(s=>s.afterLesson),[2,4,5,8,10]);
for(const g of data.lessonQuizzes){assert.ok(g.id<=350);assert.ok(g.questions.every(id=>map.get(id).quiz===g.quiz&&map.get(id).lesson===g.lesson));}
for(const quiz of data.quizzes){assert.match(quiz.scope.basis,/not an official range/);assert.equal(Object.values(quiz.scope.counts).reduce((a,b)=>a+b,0),quiz.questions.length);}
const scoped=data.lessonQuizzes.find(g=>g.quiz===1&&g.lesson===1),id=scoped.questions[0],quizq=map.get(id);recordAttempt(restored,quizq,quizq.answer);assert.equal(grade(quizq,restored.attempts[id].draft),true);assert.ok(data.quizzes[0].questions.includes(id));assert.ok(scoped.questions.includes(id));assert.equal(Object.keys(restored.attempts).filter(k=>k===id).length,1);
for(const p of bank.principles){assert.ok(evidence.topics[p.topic].readingBlocks.some(b=>b.sentences.includes(p.id)));assert.equal(evidence.translations.sentences[p.id].source,p.text);}
// Independent arithmetic oracles check the linked reference, not just its format.
const solution=(u,n,p)=>map.get(`written-knowledge-${String(u).padStart(2,'0')}-${String(n).padStart(2,'0')}`).subparts[p].solution;
assert.ok(Math.abs((5-4.6)**2+.12+.09-.37)<1e-10);assert.match(solution(1,1,0),/0\.37/);
assert.equal(4*1.5*2400/3600,4);assert.match(solution(3,1,1),/\$4/);
assert.equal(2*4*120/5,192);assert.match(solution(3,2,0),/192/);
assert.equal((9+6-1)*1.5,21);assert.match(solution(5,1,0),/21 ms/);
assert.equal(2*8*64*64*2/1024,128);assert.match(solution(6,2,1),/128 KiB/);
assert.equal(3/(.008-.002),500);assert.match(solution(9,3,1),/501/);
assert.equal(Math.sqrt(1.2e24/120),1e11);assert.match(solution(11,1,0),/100B/);
assert.equal(8*200e12*2*86400,2.7648e20);assert.match(solution(11,2,1),/2\.7648/);
assert.equal(24*8*(512+512),196608);assert.match(solution(13,1,0),/196,608/);
assert.ok(Math.abs(Math.log1p(Math.exp(-.4))-.5130152524)<1e-9);assert.match(solution(15,1,1),/0\.513015/);
assert.equal((17+8+3)*49152*16/1024**2,21);assert.match(solution(16,1,1),/21 MiB/);
assert.ok(Math.abs((1.1-.5)/30-.02)<1e-10);assert.match(solution(17,1,1),/20 ms/);
assert.equal(180*.75*.75,101.25);assert.match(solution(18,2,1),/101\.25/);
console.log('Written guides passed:20 bilingual methods,90 focused/352 total problems,60 new three-part problems, old progress and exact mistakes, all122 shared Quiz lesson placements and independent numerical oracles.');
