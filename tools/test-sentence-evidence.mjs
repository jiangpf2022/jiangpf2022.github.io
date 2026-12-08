import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {attentionLevel,sentenceCounts,notesMarkup,explanationLinks,evidenceEntries,relatedMistakesMarkup} from '../blog-src/source/review/sentence-attention.mjs';
import {freshState,recordAttempt,restoreState,recordWrittenMistake} from '../blog-src/source/review/llm/model.mjs';
const root=new URL('../blog-src/source/review/',import.meta.url),read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
assert.deepEqual([0,1,3,4,100].map(attentionLevel),['none','orange','orange','red','red']);
for(const [course,n] of [['llm',894],['database',891]]){
 const c=read(course+'/sentence-evidence.json');assert.equal(Object.keys(c.questions).length,n);
 const displayed=new Set();
 for(const [tid,t] of Object.entries(c.topics)){
  const ids=[...t.readingBlocks.flatMap(b=>b.sentences)];
  for(const id of ids){assert.equal(String(c.sentences[id].topic),tid);displayed.add(id);}
 }
 for(const [id,q] of Object.entries(c.questions)){
  assert.ok(q.sentences.length>0,id);assert.equal(new Set(q.sentences).size,q.sentences.length,id);
  for(const sid of q.sentences){assert.ok(displayed.has(sid),id);assert.ok(c.sentences[sid].text.length>8,id);assert.ok(!/每小问 5 分|对照原 PDF 的参考解自评/.test(c.sentences[sid].text),id);}
 }
 const id=Object.keys(c.questions)[0],sid=c.questions[id].sentences[0];
 const old=JSON.stringify(c),counts=sentenceCounts(c,[{id,wrongCount:3},{id,wrongCount:3}]);
 assert.equal(counts.get(sid).count,3,'Duplicate records must not double-count');
 const enriched=evidenceEntries(c,[{id,topicIds:[],wrongCount:4}]);assert.ok(enriched[0].topicIds.length);
 const html=notesMarkup(c,c.sentences[sid].topic,enriched);assert.ok(html.includes('attention-red'));assert.ok(html.includes('关联题错 4 次'));assert.ok(explanationLinks(c,id).includes(sid));
 assert.equal(JSON.stringify(c),old,'Reviewing must not create or mutate knowledge text');
 const exact=sentenceCounts(c,[{id,wrongCount:9,sentenceWrongCounts:{[sid]:2}}]);assert.equal(exact.get(sid).count,2);assert.equal(exact.size,1,'Only identified subpart should be colored');
}
const db=read('database/sentence-evidence.json'),support=key=>db.questions[key].sentences.map(id=>db.sentences[id].text).join(' ');
assert.match(support('core:022-2'),/TRUE OR UNKNOWN = TRUE/);assert.match(support('core:022-2'),/FALSE AND UNKNOWN = FALSE/);
assert.equal(db.questions['core:043-1'].sentences.length,3);
assert.match(support('core:029-2'),/ROW_NUMBER/);assert.match(support('core:029-2'),/DENSE_RANK/);
assert.match(support('cp:2:L02-p084'),/surrogate identifier/);assert.doesNotMatch(support('cp:2:L02-p084'),/PRIMARY KEY\(building/);
assert.match(support('cp:10:L10-p048'),/JSONB.*pars/i);assert.match(support('cp:3:L03-p091'),/WHERE.*before.*group/i);
assert.match(support('exam:mock-1:5'),/closure/i);assert.match(support('exam:mock-1:5'),/BCNF/);
for(const q of Object.entries(db.questions).filter(([id,q])=>id.startsWith('exam:')&&!id.startsWith('exam:dbcourse-')&&q.parts).map(([,q])=>q)){assert.deepEqual(Object.keys(q.parts),['a','b','c','d','e']);assert.ok(Object.values(q.parts).every(a=>a.length===1));}
assert.equal(Object.entries(db.questions).filter(([id,q])=>id.startsWith('exam:')&&!id.startsWith('exam:dbcourse-')&&q.parts).map(([,q])=>q).length,24);
const llm=read('llm/sentence-evidence.json'),content=read('llm/content.json'),bank=read('llm/checkpoints.json'),coverage=read('llm/coverage.json');
assert.equal(Object.keys(llm.topics).length,61);assert.ok(Object.values(llm.topics).every(t=>t.detailed.length>=3));
assert.equal(coverage.lectures.length,10);assert.equal(coverage.totalPages,1097);
for(const l of coverage.lectures){const pages=new Set(l.topics.filter(t=>t.sourceRange).flatMap(t=>Array.from({length:t.sourceRange[1]-t.sourceRange[0]+1},(_,i)=>i+t.sourceRange[0])));assert.equal(pages.size,l.pageCount);for(let p=1;p<=l.pageCount;p++)assert.ok(pages.has(p));}
const data={...content,questions:[...content.questions,...bank.questions]},state=freshState(),q=data.questions[0];recordAttempt(state,q,[q.answer[0]]);state.read[1]=true;state.notes['topic-1']='existing note';state.view='coverage';
const restored=restoreState(state,data);assert.deepEqual(restored.attempts[q.id],JSON.parse(JSON.stringify(state.attempts[q.id])));assert.equal(restored.read[1],true);assert.equal(restored.notes['topic-1'],'existing note');assert.equal(restored.view,'coverage');
const figures=read('llm/figures.json').figures;
assert.equal(figures.length,152);assert.equal(new Set(figures.map(f=>f.topic)).size,59);
for(const [tid,t] of Object.entries(llm.topics)){
 assert.ok(t.introduction.length>180,tid);
 assert.equal(new Set(t.readingBlocks.flatMap(b=>b.sentences)).size,t.readingBlocks.flatMap(b=>b.sentences).length);
 assert.ok(t.readingBlocks.flatMap(b=>b.sentences).every(id=>!/[\u4e00-\u9fff]/.test(llm.sentences[id].text)),tid);
 const html=notesMarkup(llm,tid,[]);assert.doesNotMatch(html,/补充辨析|audited-additions|detailed-notes/);
 for(const f of t.figures){assert.ok(html.includes(f.path));assert.ok(f.caption.length>80);assert.ok(f.width>=700&&f.height>=150);readFileSync(new URL('llm/'+f.path,root));}
}
assert.match(figures.find(f=>f.lesson===8&&f.page===28).caption,/0\.444/);
const dbCode=readFileSync(new URL('database/review.js',root),'utf8');assert.doesNotMatch(dbCode,/dbcourse\.app|officialTopicLinks|renderOfficial/);
console.log('Sentence review passed: 1,785 mappings, precise mistake colors, integrated English notes, 61 topic introductions, 152 captioned figures, and 1,097 source pages.');

const partAttempt={history:[{at:'2026-12-08T00:00:00Z'}],wrongCount:0};recordWrittenMistake(partAttempt,0);recordWrittenMistake(partAttempt,0);recordWrittenMistake(partAttempt,2);assert.equal(partAttempt.wrongCount,1);assert.deepEqual(partAttempt.partWrongCounts,{0:1,2:1});
const written=data.questions.find(q=>q.id==='mock-1-b1');recordAttempt(state,written,['a','b','c','d']);recordWrittenMistake(state.attempts[written.id],2);const partRestored=restoreState(state,data).attempts[written.id];assert.deepEqual(partRestored.partWrongCounts,{2:1});assert.deepEqual(partRestored.history.at(-1).wrongParts,[2]);assert.equal(llm.questions[written.id].parts['2'].length,1);

// Popovers show actual historical mistakes only, preserve exact subparts, and escape content.
const previewCatalog={sentences:{one:{topic:1,text:'A precise principle.'},two:{topic:1,text:'Another principle.'}},topics:{1:{blocks:[{kind:'prose',sentences:['one','two']}]}},questions:{bad:{sentences:['one'],parts:{a:['one'],b:['two']}},other:{sentences:['two']},fixed:{sentences:['one']}}};
const previewRows=[{id:'bad',wrongCount:6,pending:true,q:{id:'bad',kind:'tf',title:'Exam <sample>',statements:[{id:'a',text:'Related wrong statement <x>'},{id:'b',text:'Unrelated statement'}]},sentenceWrongCounts:{one:2},wrongPartIds:['a']},{id:'fixed',wrongCount:1,pending:false,q:{label:'Earlier checkpoint',prompt:'Which key is valid?',choices:{A:'<script>alert(1)</script>',B:'Candidate key'}}},{id:'other',wrongCount:8,q:{prompt:'Must not appear for this sentence'}}];
const previewStat=sentenceCounts(previewCatalog,[...previewRows,previewRows[0]]).get('one');assert.equal(previewStat.count,3);assert.equal(previewStat.questions.length,2);
const preview=relatedMistakesMarkup(previewCatalog,'one',previewStat);assert.match(preview,/Related wrong statement &lt;x&gt;/);assert.match(preview,/已订正/);assert.match(preview,/关联错误 2 次/);assert.match(preview,/data-sentence-review-question="fixed"/);assert.match(preview,/&lt;script&gt;/);assert.doesNotMatch(preview,/<script>|Unrelated statement|Must not appear/);
const highlighted=notesMarkup(previewCatalog,1,previewRows);assert.match(highlighted,/data-has-mistakes/);assert.match(highlighted,/aria-haspopup="dialog"/);assert.match(highlighted,/<template class="sentence-mistake-template">/);
assert.equal(relatedMistakesMarkup(previewCatalog,'one',null),'');
console.log('Related-mistake previews passed: precise subparts, corrected history, deduplication, real question options, no unrelated questions or answer reveal, and HTML escaping.');
