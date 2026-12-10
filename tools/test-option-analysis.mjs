import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {optionAnalysisMarkup,applyDisplayCorrections} from '../blog-src/source/review/option-analysis.mjs';
const root=new URL('../blog-src/source/review/',import.meta.url),read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
const llm=read('llm/option-analysis.json'),database=read('database/option-analysis.json');
const rawLlm=['content','checkpoints','drill-additions','course-update','exam-practice','written-guide'].flatMap(f=>read(`llm/${f}.json`).questions);
const fieldChoices=read('llm/exam-practice.json').fieldChoices;
const core=read('database/content.json').topics.flatMap(t=>t.questions.map(q=>[q.id,q]));
const checkpoints=read('database/checkpoints.json').checkpoints.flatMap(c=>c.questions.map(q=>[`cp:${c.lesson}:${q.id}`,q]));
for(const f of ['checkpoint-additions','checkpoint-source-additions'])checkpoints.push(...read(`database/${f}.json`).questions.map(q=>[`cp:${q.lesson}:${q.id}`,q]));
const examQs=['exams','source-exams','final-refresh'].flatMap(f=>{const b=read(`database/${f}.json`);return [...b.exams,...(b.coursePapers??[])].flatMap(e=>e.questions.map(q=>[`exam:${e.id}:${q.id}`,q]));});
let optionCount=0,tfStatements=0,numericParts=0,objectiveCount=0;
function verify(bank,key,expected){
 const entry=bank.questions[key];assert.ok(entry,key+' has Chinese analysis');assert.equal(entry.parts.length,expected.length,key);
 for(const [i,p] of expected.entries()){
  const actual=entry.parts[i];assert.equal(actual.id,p.id,key);assert.deepEqual(Object.keys(actual.options),Object.keys(p.choices),key+':'+p.id);
  for(const [letter,text] of Object.entries(p.choices)){
   const row=actual.options[letter];assert.equal(row.text,text,key+':'+letter);assert.equal(row.correct,p.answers.includes(letter),key+':'+letter);
   assert.ok(/[\u3400-\u9fff]/.test(row.explanation)&&row.explanation.length>=21,key+' meaningful Chinese');
   assert.doesNotMatch(row.explanation,/TODO|待补|暂无解析|请参见|此选项正确|此选项错误/);optionCount++;
  }
  if(!Object.keys(p.choices).length){assert.ok(actual.derivation?.length>30,key+' has a worked derivation');numericParts++;}
 }
 const html=optionAnalysisMarkup(bank,key,{submitted:true});assert.match(html,/逐选项中文解析/);
 assert.equal(optionAnalysisMarkup(bank,key),'','Answers are absent before submission');assert.equal(optionAnalysisMarkup(bank,key,{submitted:false}),'');objectiveCount++;
}
const canonical=v=>String(v).toLowerCase().replace(/[\s_,%]/g,'').replace('−','-');
const equivalent=(a,b)=>canonical(a)===canonical(b)||Number.isFinite(+canonical(a))&&Number.isFinite(+canonical(b))&&+canonical(a)===+canonical(b);
for(const raw of rawLlm){
 const q=applyDisplayCorrections({questions:[raw]},llm).questions[0];
 if(q.kind==='fields'){
  const fields=fieldChoices[q.id];
  verify(llm,q.id,q.answer.map((a,i)=>{const candidates=fields?.[i]??['True','False'];const choices=Object.fromEntries(candidates.map(v=>[String(v),String(v)]));return {id:String(i+1),choices,answers:Object.keys(choices).filter(k=>equivalent(k,a))};}));
 }else if(q.choices){verify(llm,q.id,[{id:'answer',choices:q.choices,answers:Array.isArray(q.answer)?q.answer:[q.answer]}]);}
}
assert.equal(Object.keys(llm.questions).length,1065);
for(const [key,q] of [...core,...checkpoints,...examQs]){
 if(q.kind==='tf'){
  tfStatements+=q.statements.length;verify(database,key,q.statements.map(s=>({id:s.id,choices:{True:'True',False:'False'},answers:[q.answers[s.id]?'True':'False']})));
 }else if(q.kind==='composite')verify(database,key,q.subparts.map(p=>({id:p.id,choices:p.choices??{},answers:[String(p.answer)]})));
 else if(Object.keys(q.choices??{}).length)verify(database,key,[{id:'answer',choices:q.choices,answers:q.answers??[q.answer]}]);
}
assert.equal(Object.keys(database.questions).length,656);assert.equal(tfStatements,246);assert.equal(numericParts,27);
assert.equal(optionCount,7074);assert.equal(objectiveCount,1721);
// Independently solve the repeated numerical families, including old saved-paper IDs.
let computed=0;
for(const q of rawLlm.filter(q=>/^mock-/.test(q.id)&&q.choices)){
 let m,value;const t=q.prompt;
 if(m=t.match(/uses (\d+) workers.*step times (\d+) ms.*and (\d+) ms/))value=+m[1]*+m[2]/+m[3];
 else if(m=t.match(/maps (\d+) inputs to (\d+) outputs.*rank is (\d+)/))value=(+m[1]+ +m[2])*+m[3];
 else if(m=t.match(/has (\d+) layers, (\d+) KV heads and head dimension (\d+).*sequence of (\d+) tokens.*blocks of (\d+)/))value=4*+m[1]*+m[2]*+m[3]*Math.ceil(+m[4]/+m[5])*+m[5];
 else if(m=t.match(/ratio = ([\d.]+), advantage = (-[\d.]+), epsilon = ([\d.]+)/)){const [r,a,e]=m.slice(1).map(s=>+s.replace(/\.$/,''));value=Math.min(r*a,Math.max(1-e,Math.min(r,1+e))*a);}
 if(value!==undefined){assert.ok(Math.abs(+q.choices[q.answer[0]].replaceAll(',','')-value)<.00051,q.id);computed++;}
}
assert.equal(computed,40);
// Preserve the actual raw source answer while repairing the visible OCR, not renumbering.
const q23=rawLlm.find(q=>q.id==='quiz-5-23'),copy=JSON.stringify(q23),fixed=applyDisplayCorrections({questions:[q23]},llm).questions[0];
assert.equal(JSON.stringify(q23),copy);assert.deepEqual(fixed.answer,['A','B','E']);assert.match(fixed.choices.C,/6,853 km.*2.08/);assert.match(fixed.choices.D,/2.11/);
assert.match(llm.questions['quiz-1-10'].parts[0].options['2.96'].explanation,/2.96/);
assert.match(database.questions['exam:dbcourse-final-online:7'].parts[3].options.A.explanation,/324300|324,300|1224|1,224/);
const escaped=optionAnalysisMarkup({questions:{x:{parts:[{id:'answer',prompt:'<img onerror=bad>',options:{'<':{text:'<script>x</script>',correct:false,explanation:'中文 <b>内容</b>'}}}]}}},'x',{submitted:true});
assert.doesNotMatch(escaped,/<script|<img|<b>内容/);assert.match(escaped,/&lt;script&gt;/);assert.equal(optionAnalysisMarkup(llm,'missing',{submitted:true}),'');
const singlePart=optionAnalysisMarkup(database,'exam:original-1:2',{submitted:true,partIds:['b']});assert.equal((singlePart.match(/class="option-analysis-row/g)??[]).length,2);assert.doesNotMatch(singlePart,/inner node of a B\+ tree splits|READ UNCOMMITTED level|star schema/);
console.log(`Chinese option analysis passed: ${objectiveCount} records, ${optionCount} options, ${tfStatements} True/False statements, ${numericParts} numeric subparts; 40 independent numerical oracles, OCR repair, immutable sources, escaping and submission-only visibility.`);
