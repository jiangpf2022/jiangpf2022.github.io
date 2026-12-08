import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {grade,freshState,restoreState,isAnswered,recordAttempt} from '../blog-src/source/review/llm/model.mjs';
import {unpackWritten,writtenArray,packWritten,writtenComplete,writtenMarkup,parseWritten} from '../blog-src/source/review/written-parts.mjs';
const root=fileURLToPath(new URL('../blog-src/source/review/',import.meta.url));
const read=p=>JSON.parse(readFileSync(root+p,'utf8'));
const original=read('llm/content.json'),bank=read('llm/checkpoints.json'),data={...original,questions:[...original.questions,...bank.questions]};
assert.equal(bank.questions.length,300);assert.equal(bank.checkpoints.length,10);
const map=new Map(bank.questions.map(q=>[q.id,q])),byObjective=new Map(bank.questions.map(q=>[q.objective,q]));
assert.equal(map.size,300);assert.equal(byObjective.size,300);
const normalize=t=>t.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const prompts=new Set(original.questions.map(q=>normalize(q.prompt)));
const extra=JSON.parse(readFileSync(root+'../data/llm-generated-practice.json','utf8'));
for(const a of Object.values(extra.articles))for(const b of a.banks)for(const q of b.questions)prompts.add(normalize(q.prompt));
for(const group of bank.checkpoints){
 assert.equal(group.questions.length,30);const singleCounts=[0,0,0,0];
 for(const id of group.questions){
  const q=map.get(id);assert.equal(q.lesson,group.id);assert.equal(q.group,'checkpoint');
  assert.ok(!prompts.has(normalize(q.prompt)),`Repeated stem: ${id}`);prompts.add(normalize(q.prompt));
  assert.equal(Object.keys(q.choices).length,4);assert.equal(new Set(Object.values(q.choices)).size,4);
  assert.ok(q.rationale.trim());assert.ok(q.prompt.trim());
  assert.equal(q.multiple,q.answer.length>1);assert.ok(q.answer.length<4);
  assert.equal(original.topics[q.topic-1].lesson,q.lesson);assert.ok(q.reference.pageRange);
  assert.ok(existsSync(root+'llm/'+q.reference.path));
  const source=original.sources.find(s=>s.lesson===q.lesson);assert.ok(q.reference.pageRange[0]>=1&&q.reference.pageRange[1]<=source.pageCount);
  // Exhaust all 16 possible choice sets, including partial selections and extra choices.
  for(let mask=0;mask<16;mask++){const selected=['A','B','C','D'].filter((_,i)=>mask&(1<<i));assert.equal(grade(q,selected),selected.join('')===q.answer.join(''),id);}
  if(!q.multiple)singleCounts[q.answer[0].charCodeAt(0)-65]++;
 }
 assert.ok(Math.max(...singleCounts)-Math.min(...singleCounts)<=1);
}
assert.ok(bank.questions.filter(q=>q.multiple).length>=60);
// Independent numeric recomputation: each check ties a derived value to the selected option text.
const checks=[
 ['negative-test-r2',()=>1-150/100,-.5,'−0.5'],
 ['cost-sensitive-action',()=>3*(1-.12),2.64,'2.64'],
 ['partial-last-batch',()=>1030%128,6,'six'],
 ['pipeline-bubble',()=>8/(8+4-1),8/11,'8/11'],
 ['hybrid-world-size',()=>2*4*3,24,'24'],
 ['staleness-timeline',()=>[20-18,21-20,22-19].join(','),'2,1,3','2,1,3'],
 ['overlap-critical-path',()=>80+50-30,100,'100'],
 ['weighted-reduction',()=>30/(10+30),.75,'0.75'],
 ['quality-matched-cost',()=>8*3*3,72,'$72'],
 ['f1-aggregation',()=>2*10/(2*10+1+9),2/3,'2/3'],
 ['optimizer-order',()=>1-.25*(1-3),1.5,'1.5'],
 ['compression-accounting',()=>40-(40*.4+12+8),4,'4 ms'],
 ['throughput-v-step-time',()=>(512/.1)/(128/.04),1.6,'1.6'],
 ['equal-keys-different-values',()=>(2+10)/2,6,'6'],
 ['mask-before-softmax',()=>Math.exp(Math.log(3))/(1+Math.exp(Math.log(3))),.75,'3/4'],
 ['triangular-count',()=>128*129/2,8256,'8,256'],
 ['sequence-length-memory',()=>2*8*2048**2*2/2**20,128,'128 MiB'],
 ['layernorm-axis',()=>3*5,15,'15'],
 ['tied-embedding-savings',()=>32000*768,24576000,'24,576,000'],
 ['moe-capacity-overflow',()=>Math.max(45-30,0),15,'15'],
 ['moe-shared-attention',()=>2+2*4,10,'10M active'],
 ['length-normalization-reversal',()=>-5/5,-1,'−1'],
 ['temperature-log-odds',()=>Math.sqrt(.8)/(Math.sqrt(.8)+Math.sqrt(.2)),2/3,'2/3'],
 ['eos-probability',()=>.6*.8*.1,.048,'0.048'],
 ['context-budget-design',()=>Math.floor((4096-600-400)/220),14,'14'],
 ['truncation-renormalization',()=>.3/(.5+.3),.375,'0.375'],
 ['unnormalized-dot-product',()=>10*1+0*1,10,'Dot product ranks u higher'],
 ['rrf-missing-document',()=>2/23>1/21,true,'Y'],
 ['context-selection-knapsack',()=>7+7>8,true,'B and C'],
 ['hybrid-complementarity',()=>3/4,.75,'0.75'],
 ['mixed-state-memory',()=>2e9*(2+2+4+4+4)/1e9,32,'32'],
 ['checkpointing-time-memory',()=>18-6,12,'12 GB'],
 ['zero2-memory',()=>12+(12+48)/4,27,'27 GB'],
 ['training-time-utilization',()=>8.64e19/(2e15*.25)/3600,48,'48 hours'],
 ['tokens-per-parameter',()=>(200/10)/(100/20),4,'quarter'],
 ['tokenizer-compute-budget',()=>3/2,1.5,'1.5'],
 ['decimal-binary-budget',()=>Number((16*2**30/1e9).toFixed(2)),17.18,'17.18'],
 ['budget-hour-conversion',()=>3*10/24,1.25,'1.25'],
 ['peak-memory-not-sum',()=>Math.max(10+6,10+5),16,'16 GB'],
 ['rectangular-lora-budget',()=>16*(3072+1024),65536,'65,536'],
 ['lora-rank-bound',()=>4+4,8,'at most 8'],
 ['selective-module-budget',()=>2*2,4,'4dr'],
 ['softprompt-context-cost',()=>2048-64-256,1728,'1,728'],
 ['adapter-total-memory',()=>5+.2+.2+.8+6,12.2,'12.2'],
 ['batch-throughput-latency',()=>8/.024,1000/3,'333'],
 ['online-softmax-combine',()=>2*Math.exp(-Math.log(2))+3,4,'4'],
 ['gqa-kv-count',()=>2*24*4*64*2,24576,'24,576'],
 ['paged-tail-waste',()=>[32,33,63].reduce((s,n)=>s+Math.ceil(n/32),0),5,'5 blocks'],
 ['prefix-copy-on-write',()=>3+2*(5-3),7,'7'],
 ['admission-reserved-growth',()=>6*(20+25),270,'270'],
 ['multiadapter-storage',()=>12+50*.04,14,'14 GB'],
 ['heterogeneous-rank-padding',()=>Number((3*32/(4+8+32)).toFixed(2)),2.18,'2.18'],
 ['slice-peak-feasibility',()=>6+1+4-10,1,'1 GB'],
 ['first-token-accounting',()=>70+110+20,200,'200 ms'],
 ['output-throughput-denominator',()=>20*100/10,200,'200 tokens/s'],
 ['kernel-v-system-amdahl',()=>1/(.6+.4/2),1.25,'1.25'],
 ['rouge-clipped-counts',()=>3/5,.6,'3/5'],
 ['rouge2-boundary',()=>2*2/(3+4),4/7,'4/7'],
 ['macro-micro-rouge',()=>(1+1/9)/2,5/9,'5/9'],
 ['roscoe-directional-alignment',()=>(1+.8)/2,.9,'0.9'],
 ['consistency-min-worst',()=>1-Math.max(.05,.10,.85),.15,'0.15'],
 ['micro-variable-constraints',()=>(2+6+1)/(2+8+1),9/11,'9/11'],
 ['constraint-dependence',()=>.9,.9,'0.9'],
 ['little-law-consistency',()=>50*.4,20,'20'],
 ['cost-correct-denominator',()=>12/800,.015,'0.015'],
 ['macro-pass-bounds',()=>10-(50-45),5,'At least five'],
 ['reward-gap-probability',()=>1/(1+Math.exp(-Math.log(3))),.75,'0.75'],
 ['tied-ranking-pairs',()=>2*1+2*2+1*2,8,'8'],
 ['ppo-positive-lower-ratio',()=>Math.min(.5*2,.8*2),1,'1.0'],
 ['ppo-negative-upper-ratio',()=>Math.min(1.5*-2,1.2*-2),-3,'−3.0'],
 ['grpo-numeric-group',()=>Math.sqrt([0,0,2,2].reduce((s,v)=>s+(v-1)**2,0)/4),1,'−1,−1,1,1'],
 ['off-policy-ratio-zero-case',()=>.1/.2,.5,'0.5'],
 ['toolformer-baseline-selection',()=>Math.min(2,1.4)-1.5,-.1,'−0.1'],
 ['bestofn-cost-quality',()=>8*(2+1),24,'24']
];
for(const [objective,compute,expected,text] of checks){
 const actual=compute();if(typeof actual==='number')assert.ok(Math.abs(actual-expected)<1e-9,objective);else assert.equal(actual,expected,objective);
 const q=byObjective.get(objective);assert.ok(q,objective);assert.ok(q.answer.map(k=>q.choices[k]).join(' ').includes(text),`${objective}: expected selected text ${text}`);
}
for(const q of original.questions.filter(q=>q.kind==='written')){
 assert.ok(q.context.length>30);assert.ok(q.subparts.length>=1);assert.equal(q.subparts.length,q.group==='exam'?4:1);
 const values=q.subparts.map((p,i)=>`answer ${i}: <script>literal & safe</script>`);
 assert.ok(writtenComplete(q,values));assert.equal(isAnswered(q,values),true);
 const state=freshState();recordAttempt(state,q,values);assert.deepEqual(restoreState(state,data).attempts[q.id].draft,values);
 assert.ok(!writtenMarkup(q,values,{prefix:'test'}).includes('<script>')); // answers must render as literal text
 if(q.subparts.length>1){
  assert.equal(writtenComplete(q,[values[0],'','','']),false);
  const migrated=writtenArray(q,['old whole answer']);assert.equal(unpackWritten(q,migrated).legacy,'old whole answer');
  assert.equal(writtenComplete(q,migrated),true);assert.equal(migrated.length,5);
  const state=freshState();state.exams[1]={drafts:{[q.id]:['old whole answer']}};
  if(original.exams[0].questions.includes(q.id))assert.equal(unpackWritten(q,restoreState(state,data).exams[1].drafts[q.id]).legacy,'old whole answer');
 }
}
const dbExams=read('database/exams.json').exams,dbCp=read('database/checkpoints.json').checkpoints;
for(const q of [...dbExams.flatMap(e=>e.questions),...dbCp.flatMap(c=>c.questions)].filter(q=>q.kind==='written')){
 assert.ok(q.context);assert.ok(q.subparts.length);const values=q.subparts.map((p,i)=>`distinct part ${i}`),packed=packWritten(values,'old answer');
 assert.deepEqual(unpackWritten(q,packed),{values,legacy:'old answer'});assert.equal(writtenComplete(q,packed),true);
 if(q.subparts.length>1)assert.equal(writtenComplete(q,packWritten([values[0],...values.slice(1).map(()=> '')])),false);
}
assert.equal(dbExams.flatMap(e=>e.questions).filter(q=>q.kind==='written'&&q.subparts.length===3).length,96);
assert.equal(parseWritten('Context\n(a) First task\n(b) Second task').subparts.length,2);
assert.equal(parseWritten('Attribute f(a) and relation (b) are data.').subparts,undefined);
// Exercise the actual database backup validators with both old strings and new structured strings.
const savedFetch=globalThis.fetch;
try{
 globalThis.fetch=async url=>({ok:true,json:async()=>read('database/'+String(url).replace('./','').split('?')[0])});
 const cp=await import('../blog-src/source/review/database/checkpoint.mjs');
 const exams=await import('../blog-src/source/review/database/exam.mjs');
 await cp.initialise(read('database/content.json'));await exams.initialise();
 const q=dbExams[0].questions.find(q=>q.kind==='written'),packed=packWritten(['a response','b response','c response'],'old whole answer');
 const imported=exams.validateRecords({[dbExams[0].id]:{answers:{[q.id]:packed},manual:{[q.id]:3.5},submittedAt:100}});
 assert.equal(imported[dbExams[0].id].answers[q.id],packed);assert.equal(imported[dbExams[0].id].manual[q.id],3.5);
 const legacy=exams.validateRecords({[dbExams[0].id]:{answers:{[q.id]:'old whole answer'}}});
 assert.equal(unpackWritten(q,legacy[dbExams[0].id].answers[q.id]).legacy,'old whole answer');
 const c=dbCp.find(c=>c.lesson===7),cq=c.questions[0],response=packWritten(['part a','part b','part c']);
 const importedCp=cp.validateRecords({7:{current:2,parameters:{},entries:{[cq.id]:{draft:response,history:[{answer:response,correct:false,at:'2026-12-07T20:00:00Z'}],wasWrong:true,wrongCount:4}}}});
 assert.equal(importedCp[7].entries[cq.id].draft,response);assert.equal(importedCp[7].entries[cq.id].wrongCount,4);assert.equal(importedCp[7].current,2);
}finally{globalThis.fetch=savedFetch;}
// The new IDs coexist with old histories and enter ordinary mistake/progress storage.
const sample=bank.questions[0],s=freshState();recordAttempt(s,sample,['Z']);recordAttempt(s,sample,sample.answer);
const roundtrip=restoreState(s,data);assert.equal(roundtrip.attempts[sample.id].history.length,2);assert.equal(roundtrip.attempts[sample.id].wrongCount,1);assert.equal(roundtrip.attempts[sample.id].correct,true);
console.log(`Review checkpoint checks passed: 10×30, ${bank.questions.filter(q=>q.multiple).length} multi-select, ${checks.length} independent calculations; all choice combinations, subparts, old-answer migration and state restoration.`);

// Independent gap practice is appended, preserving every source question and old index.
{
const {mergeCheckpointBank}=await import('../blog-src/source/review/database/checkpoint.mjs');
const extra=read('database/checkpoint-additions.json').questions,merged=mergeCheckpointBank(dbCp,extra);
assert.equal(extra.length,24);assert.equal(merged.flatMap(c=>c.questions).length,374);
const gapTopics=['044','045','051','060','065','066','070','072','088','089','090','091','092','093','094','095','096','097','098'];
assert.deepEqual([...new Set(extra.flatMap(q=>q.relatedTopics))].sort(),gapTopics);
const sourceTexts=new Set(dbCp.flatMap(c=>c.questions.map(q=>q.text.trim())));
for(const c of merged){assert.ok(c.lesson>=1&&c.lesson<=10);assert.deepEqual(c.questions.slice(0,dbCp.find(x=>x.lesson===c.lesson).questions.length),dbCp.find(x=>x.lesson===c.lesson).questions);}
for(const q of extra){assert.ok(!sourceTexts.has(q.text.trim()));assert.ok(q.origin==='independent');assert.ok(!/[\u4e00-\u9fff]/.test(q.text+q.solution));assert.ok(q.answers.length&&q.answers.every(a=>Object.hasOwn(q.choices,a)));assert.equal(q.multiple,q.answers.length>1);assert.ok(q.relatedTopics.every(id=>read('database/content.json').topics.some(t=>t.id===id)));}
assert.throws(()=>mergeCheckpointBank(dbCp,[extra[0],extra[0]]));assert.throws(()=>mergeCheckpointBank(dbCp,[{...extra[0],lesson:11}]));
const byTitle=title=>extra.find(q=>q.title===title),goldText=title=>{const q=byTitle(title);return q.choices[q.answers[0]];};
assert.match(goldText('Cached index levels'),new RegExp(String((4-2)+Math.ceil(170/40))));
assert.match(goldText('Recursive Grace hash join'),new RegExp(String((2*2+1)*(132+528))));
assert.match(goldText('External-sort boundary'),new RegExp(String(2*90*2)));assert.match(goldText('External-sort boundary'),new RegExp(String(2*100*3)));
assert.match(goldText('Block nested-loop orientation'),new RegExp(String(100+Math.ceil(100/10)*51)));
assert.match(goldText('Weighted aggregation'),new RegExp(String((2*80+8*50)/10)));
assert.match(goldText('CUBE row count'),new RegExp(String(3+2+2+1)));
console.log('Independent DB practice passed: 24 English questions, 19 gap topics, source-order preservation, unique IDs and verified calculations.');

}

{
 const {mergeCheckpointBank}=await import('../blog-src/source/review/database/checkpoint.mjs');
 const source=read('database/checkpoint-source-additions.json').questions;
 const full=mergeCheckpointBank(mergeCheckpointBank(dbCp,read('database/checkpoint-additions.json').questions),source);
 assert.equal(full.flatMap(c=>c.questions).length,377);assert.equal(source.length,3);
 for(const c of full){const previous=mergeCheckpointBank(dbCp,read('database/checkpoint-additions.json').questions).find(x=>x.lesson===c.lesson);assert.deepEqual(c.questions.slice(0,previous.questions.length),previous.questions);}
 assert.deepEqual(source.map(q=>[q.lesson,q.page,q.subparts.length]),[[6,5,3],[6,16,2],[9,74,4]]);
 for(const q of source){assert.equal(q.kind,'written');assert.equal(q.origin,'source-restored');assert.equal(q.sourceHasSolution,true);assert.ok(q.solution.length>300);assert.ok(q.solutionPages.length);assert.deepEqual(Object.keys(q.principles),q.subparts.map(p=>p.id));for(const p of [q.page,...q.solutionPages])readFileSync(root+`database/lectures/l${String(q.lesson).padStart(2,'0')}-p${String(p).padStart(3,'0')}.jpg`);}
 // Independently enumerate minimal superkeys for the restored exercises.
 const attrs=['A','B','C','D','E'],closure=(set,f)=>{const out=new Set(set);let changed;do{changed=false;for(const [lhs,rhs] of f)if([...lhs].every(a=>out.has(a)))for(const a of rhs)if(!out.has(a)){out.add(a);changed=true;}}while(changed);return out;};
 const keys=f=>Array.from({length:31},(_,i)=>attrs.filter((_,j)=>(i+1)&(1<<j))).filter(s=>closure(s,f).size===5&&s.every((_,j)=>closure(s.filter((_,k)=>k!==j),f).size<5)).map(s=>s.join('')).sort();
 assert.deepEqual(keys([['A','B'],['BC','E'],['ED','A']]),['ACD','BCD','CDE']);assert.deepEqual(keys([['AB','C'],['C','D'],['D','E'],['E','AB']]),['AB','C','D','E']);
 assert.equal(closure('BC',[['A','B'],['DE','A']]).has('E'),false,'The displayed decomposition does not preserve BC→E');
 console.log('Restored source practice passed: 3 exercises / 9 subparts, source images, independent key enumeration and dependency-preservation counterexample.');
}
