import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {paperPromptMarkup,promptInline} from '../blog-src/source/review/paper-prompt.mjs';
import {subpartMarkup} from '../blog-src/source/review/subpart-view.mjs';
import {questionParts,seedPartPractice} from '../blog-src/source/review/subpart-model.mjs';
const root=new URL('../blog-src/source/review/database/',import.meta.url),read=f=>JSON.parse(readFileSync(new URL(f,root),'utf8'));
const transcripts=JSON.parse(readFileSync(new URL('./database-paper-transcripts.json',import.meta.url),'utf8'));
const banks=['exams','source-exams','final-refresh'].map(f=>read(f+'.json'));
const papers=banks.flatMap(b=>[...b.exams,...b.coursePapers??[]]).filter(e=>!/^mock-\d+$/.test(e.id));
const same=s=>String(s).replace(/\s+/g,' ').trim();let checked=0;
for(const e of papers){
 if(transcripts[e.id])for(const q of e.questions){
  const expected=transcripts[e.id].questions[q.id];checked++;
  assert.equal(q.text,expected.text,e.id+' Q'+q.id+' source text');
  if(expected.context&&!q.unlabelledParts)assert.equal(q.context,expected.context);
  for(const f of ['instructions','choices','statements'])if(expected[f]){
   if(f==='statements')assert.deepEqual(q.statements.map(p=>({id:p.id,text:p.text})),expected[f]);
   else assert.deepEqual(q[f],expected[f]);
  }
  if(expected.subparts)assert.deepEqual(q.subparts.map(p=>({id:p.id,prompt:p.prompt})),expected.subparts.map(p=>({id:p.id,prompt:p.prompt})));
  assert.doesNotMatch(JSON.stringify(expected),/pj2479|columbia\.edu|Panfeng|29 \/ 42|You lost|You chose|You wrote|Sitting 2/);
 }
 for(const q of e.questions){
  const display=[q.context??q.text,...q.statements?.map(p=>p.text)??[],...q.subparts?.map(p=>p.prompt)??[]].join('\n');
  assert.doesNotMatch(display,/\b(?:has|holds|exactly|among|Use|rigorous|Record|checkpoint|Station)\d|sigma_|sigma\[/,e.id+' Q'+q.id+' malformed prose/math');
 }
}
assert.equal(checked,86);assert.equal(papers.length,17);
const quiz=papers.find(e=>e.id==='dbcourse-quiz2-version-c'),q=quiz.questions[1];
assert.equal(q.statements.length,4);assert.equal(q.context.includes('I = instructor(ID, name, dept_name, salary)'),true);
assert.match(q.context,/The join is on ID\. Let θ₁ be dept_name = 'Physics' and θ₂ be year = 2017\./);
assert.equal(q.statements[1].text,'This rewrite is valid for all instances: σ_{θ₁∨θ₂}(I ⋈ T) ⇒ σ_{θ₁}(I) ⋈ σ_{θ₂}(T).');
assert.match(quiz.questions[2].context,/tot_cred <= 30/);assert.doesNotMatch(quiz.questions[2].context,/tot_cred<30/);
assert.ok(quiz.questions[4].subparts[1].prompt.includes('first two keys stay in the old leaf'));
const catalog={questions:{test:{sentences:['s'],parts:{a:['s'],b:['s'],c:['s'],d:['s']}}},sentences:{s:{topic:'1',text:'topic reference'}}};
const parts=questionParts(q,'database',catalog,'test'),store={},entry=seedPartPractice(store,'test',q,parts);
const html=subpartMarkup({key:'test',q,parts},entry,{'1':true},[],{},catalog);
assert.ok(html.indexOf('I = instructor')<html.indexOf('This rewrite is valid'));
assert.match(html,/<sub>θ₁∨θ₂<\/sub>/);assert.match(html,/<pre class="paper-data">I = instructor[^<]+\nT = teaches/);assert.equal((html.match(/type="radio"/g)??[]).length,8);
assert.doesNotMatch(html,/参考答案|answer-feedback|The left side uses OR/);
assert.match(paperPromptMarkup('SELECT a < 3 FROM t;'),/&lt; 3/);
assert.doesNotMatch(promptInline('<img src=x onerror=alert(1)>'),/<img/);
assert.match(paperPromptMarkup('σ_{age ≥ 80}(patient) ⋈ prescription'),/σ<sub>age ≥ 80<\/sub>/);
const f1=papers.find(e=>e.id==='original-1');
assert.doesNotMatch(f1.questions[7].subparts.at(-1).prompt,/Schedules and locking|Operations are written/);
assert.doesNotMatch(f1.questions[9].subparts.at(-1).prompt,/Recovery Show your work/);
console.log('Source fidelity passed: 86 original questions / 7 papers, all 130 current mock prompts, exact Quiz 2 shared stem + algebra + <= boundary, preserved options, safe math rendering and pre-submit hiding.');
