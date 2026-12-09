import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {mergeAdvancedDrills} from '../blog-src/source/review/llm/advanced-drills.mjs';
import {mergeCourseUpdate,mergeCourseEvidence,scoreParts,examLimits} from '../blog-src/source/review/llm/course-update.mjs';
import {freshState,restoreState,recordAttempt,recordWrittenMistake,examScore,grade,isAnswered,STORAGE_KEY} from '../blog-src/source/review/llm/model.mjs';
import {writtenMarkup} from '../blog-src/source/review/written-parts.mjs';
import {sentenceCounts,notesMarkup,translatedText} from '../blog-src/source/review/sentence-attention.mjs';
const root=new URL('../blog-src/source/review/llm/',import.meta.url),read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
const original=read('content.json'),drills=read('drill-additions.json'),cp=read('checkpoints.json'),bank=read('course-update.json'),catalog=read('sentence-evidence.json'),translations=read('knowledge-zh.json');
const old=mergeAdvancedDrills(original,drills);old.questions.push(...cp.questions);
const before=JSON.stringify(old),beforeCatalog=JSON.stringify(catalog),data=mergeCourseUpdate(old,bank),evidence=mergeCourseEvidence(catalog,translations,bank),questions=new Map(data.questions.map(q=>[q.id,q]));
assert.equal(JSON.stringify(old),before);assert.equal(JSON.stringify(catalog),beforeCatalog);
assert.equal(STORAGE_KEY,'coms-e6998-final-review-v1');assert.equal(data.topics.length,61);assert.equal(data.exams.length,10);assert.equal(data.retiredExams.length,10);
assert.equal(data.questions.length,1357);assert.equal(questions.size,1357);
assert.deepEqual(data.homeworks.map(h=>h.questions.length),[28,30,32,40,43]);
assert.deepEqual(data.homeworks.map(h=>h.problems.length),[6,4,3,3,3]);
assert.equal(data.homeworks.flatMap(h=>h.problems).length,19);
for(const h of data.homeworks){
 const bytes=readFileSync(new URL(h.path,root));assert.equal(createHash('sha256').update(bytes).digest('hex'),h.sha256);
 assert.deepEqual(h.problems.flatMap(p=>p.questions),h.questions);
 for(const p of h.problems){assert.ok(p.title.length&&p.points>0&&p.pages[0]<=p.pages[1]);}
 for(const id of h.questions){const q=questions.get(id);assert.equal(q.homework,h.id);assert.equal(q.kind,'written');assert.equal(q.subparts.length,1);assert.equal(q.group,'homework');assert.ok(q.rationale.trim().length>40,q.id);assert.doesNotMatch(q.prompt+' '+q.context+' '+q.rationale,/[\u4e00-\u9fff]|TODO|TBD/);assert.ok(q.sourcePages[1]>=q.sourcePages[0]);for(const image of q.images)assert.ok(existsSync(new URL(image,root)));assert.equal((writtenMarkup(q,[]).match(/<textarea/g)??[]).length,1);assert.ok(!writtenMarkup(q,[]).includes(q.rationale));assert.equal(evidence.questions[id].sentences.length,1);}
}
assert.ok(questions.has('hw-3-p3-d3'),'Required quantization extension is included');
assert.ok(!bank.questions.some(q=>q.group==='homework'&&/bonus|14b/i.test(q.prompt)),'Explicit optional alternatives do not create active tasks');
assert.equal(data.guide.mcq,20);assert.equal(data.guide.written,9);assert.equal(data.guide.durationMinutes,null);
assert.equal(createHash('sha256').update(readFileSync(new URL(data.guide.path,root))).digest('hex'),data.guide.sha256);
assert.ok(existsSync(new URL(data.guide.cheatsheet,root)));
const stems=new Set();
for(const e of data.exams){
 assert.ok(!data.retiredExams.some(x=>x.id===e.id));assert.equal(e.questions.length,29);assert.equal(new Set(e.questions).size,29);
 assert.deepEqual(examLimits(e,questions),{choices:20,written:9,auto:40,self:60});
 assert.equal(e.questions.reduce((n,id)=>n+questions.get(id).points,0),100);
 for(const id of e.questions){const q=questions.get(id),text=(q.context??q.prompt).replace(/\s+/g,' ').trim();assert.ok(!stems.has(text),id+' duplicates a question in another new paper');stems.add(text);assert.ok(evidence.questions[id].sentences.length);if(q.kind==='choice'){assert.equal(grade(q,q.answer),true);assert.equal(grade(q,[]),false);}else{assert.ok(q.subparts.length>=1&&q.subparts.length<=4);assert.equal(scoreParts(q).reduce((n,p)=>n+p.points,0),q.points);assert.equal((writtenMarkup(q,[]).match(/<textarea/g)??[]).length,q.subparts.length);}}
 const state=freshState();state.exams[e.id]={results:{},drafts:{},submitted:true};
 for(const id of e.questions){const q=questions.get(id);recordAttempt(state,q,q.answer??q.subparts.map(()=> 'Independent work'));state.exams[e.id].results[id]=structuredClone(state.attempts[id]);if(q.kind==='written')state.exams[e.id].results[id].selfScores=scoreParts(q).map(p=>p.points);}
 assert.deepEqual(examScore(e,state,questions),{auto:40,self:60,graded:9,total:100,complete:true});
 const restored=restoreState(JSON.parse(JSON.stringify(state)),data);assert.deepEqual(examScore(e,restored,questions),{auto:40,self:60,graded:9,total:100,complete:true});
 const q=questions.get(e.questions.find(id=>questions.get(id).kind==='written'));state.exams[e.id].results[q.id].selfScores[0]=null;assert.equal(examScore(e,state,questions).complete,false);
 state.exams[e.id].results[q.id].selfScores[0]=scoreParts(q)[0].points+0.5;assert.equal(restoreState(state,data).exams[e.id].results[q.id].selfScores[0],null);
}
for(const p of bank.principles){assert.ok(translatedText(evidence,'sentences',p.id,p.text));assert.ok(evidence.topics[p.topic].readingBlocks.some(b=>b.sentences.includes(p.id)));}
assert.match(evidence.sentences['06648992155c70e5'].text,/20.*40.*9.*60/);
assert.equal(bank.principles.length,237);
const chosen=id=>{const q=questions.get(id);return q.answer.map(k=>q.choices[k]).join(' ');};
assert.match(chosen('current-2026-a1'),/0\.686.*0\.10/);assert.match(chosen('current-2026-a3'),/3\.2.*0\.8/);assert.equal(chosen('current-2026-a4'),'5');assert.equal(chosen('current-2026-a9'),'B');assert.match(chosen('current-2026-a11'),/168/);assert.match(chosen('current-2026-a13'),/20480/);assert.equal(chosen('current-2026-a15'),'0.2');assert.equal(chosen('current-2026-a17'),'128 KiB');
assert.ok(!notesMarkup(evidence,58,[]).includes('补充辨析'));
const state=freshState(),q=questions.get('hw-5-p3-a8');recordAttempt(state,q,['Need resolved containment']);recordWrittenMistake(state.attempts[q.id]);state.attempts[q.id].self=false;
state.view='homework';state.selected.homework=5;state.positions['homework-5']=7;state.read[4]=true;state.notes['topic-4']='Prior note';state.exams[1]={drafts:{'mock-1-a1':['C']},submitted:false,startedAt:1,deadline:100};
const restored=restoreState(state,data);assert.equal(restored.view,'homework');assert.equal(restored.selected.homework,5);assert.equal(restored.positions['homework-5'],7);assert.equal(restored.notes['topic-4'],'Prior note');assert.equal(restored.exams[1].deadline,100);assert.equal(restored.attempts[q.id].wrongCount,1);
assert.equal(sentenceCounts(evidence,[{id:q.id,wrongCount:4}]).size,1);assert.match(notesMarkup(evidence,q.topic,[{id:q.id,wrongCount:4}]),/attention-red/);
// Independent arithmetic oracles for new calculations.
assert.equal(2*32*8*128*2,131072);assert.equal(16*(1024+256),20480);assert.ok(Math.abs(Math.sqrt(6.3e24/120)/1e9-229.128784747792)<1e-9);assert.ok(Math.abs(2*5/(9+7)-.625)<1e-12);assert.ok(Math.abs(Math.log1p(Math.exp(-.6))-.4374879504858856)<1e-12);
const app=readFileSync(new URL('app.mjs',root),'utf8');assert.match(app,/mergeCourseUpdate/);assert.match(app,/mergeCourseEvidence/);assert.doesNotMatch(app,/作答 \$\{n\}\/14|每小问 0–5|大题评分 \$\{score.graded\}\/4/);
console.log('Current LLM review passed: 5 original-source hashes, 19 problems/173 tasks, 237 bilingual principles, 10 replacement 20+9 papers/100 points, independent arithmetic, precise mistake evidence, hidden solutions and legacy backup preservation.');
