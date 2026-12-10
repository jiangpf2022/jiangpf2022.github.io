import assert from 'node:assert/strict';
import {reviewFixtures} from './review-test-fixtures.mjs';
import {llmReadingCollections,databaseReadingCollections,readingImpact,readingImpactMarkup} from '../blog-src/source/review/reading-impact.mjs';
import {requiredTopics} from '../blog-src/source/review/access-gates.mjs';
const f=await reviewFixtures(),lt=llmReadingCollections(f.llm,f.llmCatalog,f.llmSupport),dt=databaseReadingCollections(f.dbCourses,f.dbModule.list(),f.dbCatalog,f.dbSupport);
assert.equal(lt.length,40);assert.equal(dt.length,27);assert.equal(lt.filter(t=>t.mode==='quiz').length,5);assert.equal(dt.filter(t=>t.kind==='模拟卷').length,10);assert.ok(!dt.some(t=>/^exam:mock-\d+$/.test(t.key)));
const pct=(read,units)=>Math.floor(1000*units.filter(ids=>ids.every(id=>read[id]===true)).length/units.length)/10;
let links=0;
for(const [topics,targets] of [[f.llm.topics,lt],[f.db.topics,dt]]){
 assert.equal(new Set(targets.map(t=>t.key)).size,targets.length);
 for(const t of targets){assert.ok(t.required.length);assert.ok(t.questionTopics.every(ids=>ids.length));}
 for(const topic of topics){
  const state={read:{},answers:{old:{choice:'A'}},exams:{old:{score:4}}},before=JSON.stringify(state),rows=readingImpact(state.read,topic.id,targets);assert.ok(rows.length,'Every section has real exercise associations: '+topic.id);
  for(const row of rows){
   const after={[topic.id]:true},newUnits=row.questionTopics.filter(ids=>ids.every(id=>after[id]===true)).length;
   assert.equal(row.before.percent,pct({},row.questionTopics));assert.equal(row.after.percent,pct(after,row.questionTopics));assert.equal(row.after.count,newUnits);assert.equal(row.newlyUnlocked,newUnits);assert.equal(row.delta,Math.round(10*(row.after.percent-row.before.percent))/10);
   const rest=Object.fromEntries(row.required.filter(id=>String(id)!==String(topic.id)).map(id=>[id,true])),last=readingImpact(rest,topic.id,[row])[0];assert.equal(last.after.percent,100);assert.equal(last.newlyUnlocked,row.questionTopics.filter(ids=>ids.map(String).includes(String(topic.id))).length);
   const done=readingImpact({...rest,[topic.id]:true},topic.id,[row])[0];assert.equal(done.alreadyRead,true);assert.equal(done.delta,last.delta);links++;
  }
  assert.equal(JSON.stringify(state),before,'A preview never grants reading or answer credit');
  const html=readingImpactMarkup(rows,{topic:topic.id});assert.match(html,/可做 .*小题/);assert.match(html,/data-impact-read=/);assert.match(html,/答题完成进度在提交题目后增加/);assert.doesNotMatch(html,/参考答案|option-analysis|<input|<textarea/);
 }
}
for(const t of lt){const g=({checkpoint:f.llm.checkpoints,quiz:f.llm.quizzes,homework:f.llm.homeworks,drill:f.llm.drills,exam:f.llm.exams})[t.mode].find(g=>g.id===t.group);assert.deepEqual([...t.required].sort(),requiredTopics(f.llmCatalog,g.questions).sort());}
for(const t of dt){const keys=t.mode==='exam'?f.dbModule.list().find(e=>e.id===t.group).questions.map(q=>`exam:${t.group}:${q.id}`):f.dbCourses.find(c=>c.lesson===t.group).questions.map(q=>`cp:${t.group}:${q.id}`);assert.deepEqual([...t.required].sort(),requiredTopics(f.dbCatalog,keys).sort());assert.ok(!t.required.includes('036'));}
const example=readingImpact({},1,[{key:'quiz:1',kind:'Quiz',label:'<script>bad</script>',required:['1','2','3'],questionTopics:[['1'],['1','2'],['3']]}]);assert.equal(example[0].delta,33.3);assert.equal(example[0].newlyUnlocked,1);const html=readingImpactMarkup(example,{topic:'1" onclick="bad'});assert.doesNotMatch(html,/<script|onclick="bad/);assert.match(html,/&lt;script&gt;/);
const done=readingImpactMarkup(readingImpact({1:true},1,[example[0]]),{topic:1,alreadyRead:true});assert.match(done,/已计入/);assert.doesNotMatch(done,/data-impact-read=/);
console.log(`Reading impact passed: 164 sections, 67 collections, ${links} reviewed links; exact subpart unlock percentages, new available units, immutable progress, already-read accounting, optional/retired exclusions and escaping.`);
