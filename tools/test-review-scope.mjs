import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {requiredContent,requiredCourses,requiredEvidence,reviewTotals,checkpointPosition,REQUIRED_SCOPE} from '../blog-src/source/review/database/review-scope.mjs';
import {mergeCheckpointBank,initialise,validateRecords,wrongEntries} from '../blog-src/source/review/database/checkpoint.mjs';
import {entries as mistakeEntries} from '../blog-src/source/review/database/mistake-practice.mjs';
const root=new URL('../blog-src/source/review/database/',import.meta.url),read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
const original=read('content.json'),catalog=read('sentence-evidence.json'),originalCourses=mergeCheckpointBank(mergeCheckpointBank(read('checkpoints.json').checkpoints,read('checkpoint-additions.json').questions),read('checkpoint-source-additions.json').questions);
const before=JSON.stringify({original,catalog,originalCourses}),active=requiredContent(original),courses=requiredCourses(originalCourses,active),evidence=requiredEvidence(catalog,active);
assert.equal(active.topics.length,103);assert.equal(active.topics.flatMap(t=>t.questions).length,309);
assert.deepEqual(original.topics.filter(t=>!active.topics.includes(t)).map(t=>t.id),['036']);
assert.equal(active.topics[34].id,'035');assert.equal(active.topics[35].id,'037');assert.equal(active.topics.at(-1).id,'104');
assert.equal(courses.flatMap(c=>c.questions).length,373);
const removed=originalCourses.flatMap(c=>c.questions).filter(q=>!courses.flatMap(c=>c.questions).some(p=>p.id===q.id));
assert.deepEqual(removed.map(q=>q.id),['L04-p141','L04-p142','L04-p143','L04-p144']);
assert.ok(courses.flatMap(c=>c.questions).every(q=>!q.relatedTopics.includes('036')));
assert.equal(Object.keys(evidence.questions).length,884);
assert.ok(!evidence.topics['036']);assert.ok(Object.values(evidence.sentences).every(s=>s.topic!=='036'));
for(const q of Object.values(evidence.questions))for(const id of q.sentences)assert.ok(evidence.sentences[id]);
for(const id of ['L04-p131','L04-p135','L04-p136','L04-p175','L04-p176'])assert.ok(courses.find(c=>c.lesson===4).questions.some(q=>q.id===id),'Required recursion, DML and views remain');
// "Optional" in a data model describes required subject matter, not an elective.
assert.ok(active.topics.find(t=>t.id==='015').notes.includes('0..1 means optional'));
assert.ok(courses[0].questions.find(q=>q.id==='L01-p076').text.includes('optional fields'));
const state={
 read:{'035':true,'036':true,'037':true},
 answers:{'035-1':{history:[{choice:'A',correct:true}],wasWrong:false},'036-1':{history:[{choice:'B',correct:false}],wasWrong:true},'037-1':{history:[{choice:'C',correct:false}],wasWrong:true}},
 checkpoints:{4:{entries:{'L04-p141':{history:[{answer:['B'],correct:false}],wasWrong:true},'L04-p175':{history:[{answer:['A'],correct:false}],wasWrong:true}}}},exams:{}
};
const stateSnapshot=JSON.stringify(state);
assert.deepEqual(reviewTotals(active,state),{topics:103,questions:309,read:2,answered:2});
const mistakes=mistakeEntries(active,state,courses,[]);
assert.deepEqual(mistakes.map(e=>e.id),['core:037-1','cp:4:L04-p175']);
assert.equal(JSON.stringify(state),stateSnapshot,'Removing from the active review must not erase stored history');
const source=originalCourses.find(c=>c.lesson===4),lesson=courses.find(c=>c.lesson===4),oldIndex=source.questions.findIndex(q=>q.id==='L04-p175'),newIndex=lesson.questions.findIndex(q=>q.id==='L04-p175');
assert.equal(checkpointPosition(lesson,source,{current:oldIndex}),newIndex);
assert.equal(checkpointPosition(lesson,source,{current:newIndex,requiredScope:REQUIRED_SCOPE}),newIndex,'A refreshed checkpoint must not migrate its position twice');
const removedIndex=source.questions.findIndex(q=>q.id==='L04-p141');
assert.equal(lesson.questions[checkpointPosition(lesson,source,{current:removedIndex})].id,'L04-p145');
const originalFetch=globalThis.fetch;
try{
 globalThis.fetch=async path=>new Response(readFileSync(new URL(path.split('?')[0],root),'utf8'));
 await initialise(active);
}finally{globalThis.fetch=originalFetch;}
const backup=structuredClone(state.checkpoints);backup[4].current=oldIndex;
for(const entry of Object.values(backup[4].entries))for(const h of entry.history)h.at='2026-12-09T12:00:00Z';
const restored=validateRecords(backup);
assert.equal(restored[4].current,newIndex);assert.equal(restored[4].requiredScope,REQUIRED_SCOPE);
assert.equal(restored[4].entries['L04-p141'].history.length,1,'Archived optional history survives import and refresh');
assert.equal(restored[4].entries['L04-p175'].history.length,1);
assert.deepEqual(wrongEntries(restored).map(e=>e.q.id),['L04-p175']);
assert.deepEqual(validateRecords(restored),restored,'Reopening the saved review is idempotent');
assert.equal(JSON.stringify({original,catalog,originalCourses}),before,'Source archives and stable IDs stay unchanged');
console.log('Required review scope passed: 103 topics, 309 core questions, 373 checkpoints; seven optional questions excluded, required optional-field concepts retained, history and checkpoint positions preserved.');
