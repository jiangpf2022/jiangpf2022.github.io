import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {llmReadingCollections,databaseReadingCollections,readingImpact,readingImpactMarkup} from '../blog-src/source/review/reading-impact.mjs';
import {accessState,requiredTopics} from '../blog-src/source/review/access-gates.mjs';
import {mergeAdvancedDrills} from '../blog-src/source/review/llm/advanced-drills.mjs';
import {mergeCourseUpdate,mergeCourseEvidence} from '../blog-src/source/review/llm/course-update.mjs';
import {mergeExamPractice,mergePracticeEvidence} from '../blog-src/source/review/llm/exam-practice.mjs';
import {mergeWrittenGuide,mergeWrittenEvidence} from '../blog-src/source/review/llm/written-guide.mjs';
import {mergeFinalEvidence} from '../blog-src/source/review/database/final-refresh.mjs';
import {withTranslations} from '../blog-src/source/review/sentence-attention.mjs';
import {requiredContent,requiredEvidence} from '../blog-src/source/review/database/review-scope.mjs';
const root=new URL('../blog-src/source/review/',import.meta.url),read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
const cp=read('llm/checkpoints.json'),c=read('llm/course-update.json'),p=read('llm/exam-practice.json'),w=read('llm/written-guide.json');
let llm=mergeAdvancedDrills(read('llm/content.json'),read('llm/drill-additions.json'));llm.questions.push(...cp.questions);llm.checkpoints=cp.checkpoints;llm=mergeWrittenGuide(mergeExamPractice(mergeCourseUpdate(llm,c),p),w);
const le=mergeWrittenEvidence(mergePracticeEvidence(mergeCourseEvidence(read('llm/sentence-evidence.json'),read('llm/knowledge-zh.json'),c),p),w),lt=llmReadingCollections(llm,le);
assert.equal(lt.length,40);assert.equal(lt.filter(t=>t.mode==='quiz').length,5);assert.equal(lt.filter(t=>t.mode==='exam').length,10);
const fetchOriginal=globalThis.fetch;globalThis.fetch=async url=>({ok:true,json:async()=>read('database/'+String(url).replace(/^\.\//,'').split('?')[0])});
const dbExams=await import('../blog-src/source/review/database/exam.mjs'),dbCheckpoints=await import('../blog-src/source/review/database/checkpoint.mjs');
await dbExams.initialise();const db=requiredContent(read('database/content.json'));await dbCheckpoints.initialise(db);
const de=mergeFinalEvidence(withTranslations(requiredEvidence(read('database/sentence-evidence.json'),db),read('database/knowledge-zh.json')),read('database/final-refresh.json'));
const dt=databaseReadingCollections(dbCheckpoints.list(),dbExams.list(),de);globalThis.fetch=fetchOriginal;
assert.equal(dt.length,27);assert.equal(dt.filter(t=>t.kind==='模拟卷').length,10);assert.equal(dt.filter(t=>t.kind==='试卷').length,7);assert.ok(!dt.some(t=>/^exam:mock-\d+$/.test(t.key)));
let checked=0;
for(const [topics,targets,evidence] of [[llm.topics,lt,le],[db.topics,dt,de]]){
 assert.equal(new Set(targets.map(t=>t.key)).size,targets.length);
 for(const t of targets){assert.ok(t.required.length);assert.ok(t.questionTopics.length);assert.ok(t.questionTopics.every(ids=>ids.length));}
 for(const topic of topics){
  const untouched={read:{},answers:{old:{choice:'A'}},attempts:{old:{history:[{correct:false}]}},exams:{old:{score:4}}},snapshot=JSON.stringify(untouched);
  const rows=readingImpact(untouched.read,topic.id,targets);assert.ok(rows.length,'Every knowledge section shows its actual exercise impact: '+topic.id);
  for(const r of rows){
   const actualBefore=accessState({},r.required),actualAfter=accessState({[topic.id]:true},r.required);
   assert.equal(r.before.percent,actualBefore.percent);assert.equal(r.after.percent,actualAfter.percent);assert.equal(r.delta,actualAfter.percent-actualBefore.percent);assert.ok(r.delta>0);assert.equal(r.after.count,1);
   // Independent per-question oracle: exactly the questions whose only prerequisite is this topic.
   assert.equal(r.newlyUnlocked,r.questionTopics.filter(ids=>new Set(ids.map(String)).size===1&&String(ids[0])===String(topic.id)).length);
   const rest=Object.fromEntries(r.required.filter(id=>String(id)!==String(topic.id)).map(id=>[id,true]));
   const last=readingImpact(rest,topic.id,[r])[0];assert.equal(last.after.percent,100);assert.equal(last.delta,100-last.before.percent);
   assert.equal(last.newlyUnlocked,r.questionTopics.filter(ids=>ids.map(String).includes(String(topic.id))).length);
   const readAlready=readingImpact({...rest,[topic.id]:true},topic.id,[r])[0];assert.equal(readAlready.alreadyRead,true);assert.equal(readAlready.delta,last.delta,'Already-read contribution is counterfactual, not a second grant');
   checked++;
  }
  assert.equal(JSON.stringify(untouched),snapshot,'Preview never marks reading or modifies answer history');
  const html=readingImpactMarkup(rows,{topic:topic.id});assert.match(html,/解锁进度/);assert.match(html,/data-impact-read=/);assert.match(html,/答题完成进度在提交题目后增加/);assert.doesNotMatch(html,/参考答案|option-analysis|<input|<textarea/);
 }
}
// Match the actual collection gates rather than lecture numbers or proportional answer credit.
for(const t of lt){const g=({checkpoint:llm.checkpoints,quiz:llm.quizzes,homework:llm.homeworks,drill:llm.drills,exam:llm.exams})[t.mode].find(g=>g.id===t.group);assert.deepEqual([...t.required].sort(),requiredTopics(le,g.questions).sort());}
for(const t of dt){const keys=t.mode==='exam'?dbExams.list().find(e=>e.id===t.group).questions.map(q=>`exam:${t.group}:${q.id}`):dbCheckpoints.list().find(c=>c.lesson===t.group).questions.map(q=>`cp:${t.group}:${q.id}`);assert.deepEqual([...t.required].sort(),requiredTopics(de,keys).sort());assert.ok(!t.required.includes('036'));}
const example=readingImpact({},1,[{key:'quiz:1',kind:'Quiz',label:'<script>bad</script>',required:[1,2,3],questionTopics:[[1],[1,2],[3]]}]);assert.equal(example[0].delta,33);assert.equal(example[0].newlyUnlocked,1);
const html=readingImpactMarkup(example,{topic:'1" onclick="bad'});assert.doesNotMatch(html,/<script|onclick="bad/);assert.match(html,/&lt;script&gt;/);
const done=readingImpactMarkup(readingImpact({1:true},1,[example[0]]),{topic:1,alreadyRead:true});assert.match(done,/已计入/);assert.doesNotMatch(done,/data-impact-read=/);
console.log(`Reading impact passed: all 164 active knowledge sections, 67 active collections, ${checked} exact topic/collection links; actual gate deltas, new question unlocks, already-read accounting, optional/retired exclusions, immutable progress and escaping.`);
