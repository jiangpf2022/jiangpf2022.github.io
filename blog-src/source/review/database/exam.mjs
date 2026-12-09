import {isObjective,valuesOf,packObjective,objectiveErrors,objectiveScore,objectiveComplete,objectiveMarkup} from './exam-objective.mjs?v=papers-20261208b';
import {examSchemaMarkup} from './schema.mjs?v=compact-schema-20261209a';
import {writtenMarkup,writtenComplete,packWritten,unpackWritten} from '../written-parts.mjs?v=checkpoint-20261207';
import {fixtures} from './sql-fixtures.mjs?v=papers-20261208b';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let exams=[],interval,controller,active=0,worker,busy=false,sequence=0;
const pending=new Map();
export async function initialise(){exams=(await Promise.all(['./source-exams.json?v=papers-20261208b','./exams.json?v=exam-groups-20261209'].map(async url=>{const r=await fetch(url);if(!r.ok)throw new Error('试卷数据加载失败');return r.json();}))).flatMap(b=>b.exams);return exams;}
export function list(){return exams;}
export function catalogue(){
 const order=['original-1','original-2','dbcourse-final-online','dbcourse-midterm2-paper-1','dbcourse-midterm2-paper-2','dbcourse-midterm2-online'];
 return [{id:'papers',title:'试卷',exams:exams.filter(e=>!e.id.startsWith('mock-')).sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id))},{id:'mock-papers',title:'模拟卷',exams:exams.filter(e=>e.id.startsWith('mock-'))}];
}
export function validateRecords(input) {
 const result={};
 for(const exam of exams) {
  const s=input?.[exam.id];if(!s||typeof s!=='object')continue;
  const out={answers:{},sqlResults:{},manual:{},mistakes:{},startedAt:Number.isFinite(s.startedAt)?s.startedAt:null,submittedAt:Number.isFinite(s.submittedAt)?s.submittedAt:null};
  for(const q of exam.questions){
   const answer=s.answers?.[q.id];
   if(q.kind==='tf'&&answer&&typeof answer==='object'){out.answers[q.id]={};for(const {id:l} of q.statements)if(typeof answer?.[l]==='boolean')out.answers[q.id][l]=answer[l];}
   else if(typeof answer==='string'&&answer.length<=(q.kind==='written'?240000:60000))out.answers[q.id]=answer;
   if(q.kind==='written'&&typeof s.manual?.[q.id]==='number'&&s.manual[q.id]>=0&&s.manual[q.id]<=4)out.manual[q.id]=s.manual[q.id];
   const grade=s.sqlResults?.[q.id];
   const mistake=s.mistakes?.[q.id];if(mistake?.wasWrong===true)out.mistakes[q.id]={wasWrong:true,corrected:mistake.corrected===true,wrongCount:Number.isInteger(mistake.wrongCount)&&mistake.wrongCount>0?mistake.wrongCount:1,lastWrittenAttempt:Number.isFinite(mistake.lastWrittenAttempt)?mistake.lastWrittenAttempt:null,partWrongCounts:Object.fromEntries(Object.entries(mistake.partWrongCounts??{}).filter(([k,v])=>['answer','a','b','c','d','e'].includes(k)&&Number.isSafeInteger(v)&&v>=0)),score:Number(mistake.score)||0,at:typeof mistake.at==='string'?mistake.at:''};
   if(q.kind==='sql'&&grade&&typeof grade.sql==='string'&&grade.sql===answer&&Array.isArray(grade.cases)&&grade.cases.length<=4){out.sqlResults[q.id]={...grade,cases:grade.cases.map(c=>({...c,pass:c.pass===true})),score:grade.cases.filter(c=>c.pass===true).length,total:4};}
  }
  result[exam.id]=out;
 }
 return result;
}
export function unmount(){active++;clearInterval(interval);controller?.abort();}
export function wrongEntries(records){return exams.flatMap(e=>e.questions.map(q=>({exam:e,q,entry:records[e.id]?.mistakes?.[q.id]}))).filter(x=>x.entry?.wasWrong);}
export function mistakeMarkup(records,pendingOnly=false){const items=wrongEntries(records).filter(x=>!pendingOnly||!x.entry.corrected);return `<section class="list-card" style="margin-top:20px"><h2>试卷错题 · ${items.length} 题</h2>${items.length?items.map(({exam,q,entry})=>`<div class="list-row"><div><span class="badge">${esc(exam.title)} · Q${q.id}</span><span class="${entry.corrected?'status-fixed':'status-wrong'}"> ${entry.corrected?'✓ 已纠正':'待复习'}</span><p>${esc(q.kind==='tf'?q.title:q.text.replace(/\s+/g,' ').slice(0,170))}</p><small>最近 ${entry.score} / ${q.points} 分 · 累计 ${entry.wrongCount} 次未满分${q.kind==='written'?' · 自行评分':''}</small></div><button data-exam-practice="${exam.id}:${q.id}">重新练习</button></div>`).join(''):'<p class="help">SQL 自测、交卷后的判断题，以及自行核对未满分的推导题会记录在这里。</p>'}</section>`;}
function run(examId,questionId,sql) {
 if(!worker){worker=new Worker(new URL('./sql-worker.mjs?v=papers-20261208b',import.meta.url),{type:'module'});worker.onmessage=e=>{const p=pending.get(e.data.id);if(!p)return;clearTimeout(p.timer);pending.delete(e.data.id);e.data.error?p.reject(new Error(e.data.error)):p.resolve(e.data.result);};worker.onerror=e=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(new Error('评分引擎加载失败，请重试。'));}pending.clear();worker.terminate();worker=null;};}
 return new Promise((resolve,reject)=>{const id=++sequence,timer=setTimeout(()=>{worker?.terminate();worker=null;for(const p of pending.values()){clearTimeout(p.timer);p.reject(new Error('查询运行超时，已停止。请检查递归终止条件或连接条件后重试。'));}pending.clear();},30000);pending.set(id,{resolve,reject,timer});worker.postMessage({id,examId,questionId,sql});});
}
export const gradePracticeSQL=(examId,questionId,sql)=>run(examId,questionId,sql);
export const answered=(q,s)=>isObjective(q)?objectiveComplete(q,s.answers[q.id]):q.kind==='written'?writtenComplete(q,s.answers[q.id]):!!s.answers[q.id]?.trim();
export function mount({root,examId,records,onChange,explain=()=>''}) {
 unmount();const token=active;
 const exam=exams.find(e=>e.id===examId)||exams[0];
 const total=exam.questions.length,maxPoints=exam.questions.reduce((n,q)=>n+q.points,0),minutes=exam.minutes??120,manualQuestions=exam.questions.filter(q=>q.kind==='written'),autoMax=maxPoints-manualQuestions.reduce((n,q)=>n+q.points,0);
 const s=records[exam.id]||(records[exam.id]={answers:{},sqlResults:{},manual:{},mistakes:{},startedAt:null,submittedAt:null});
 s.mistakes||={};
 function remember(q,score){const m=s.mistakes[q.id]||{wasWrong:false,wrongCount:0};if(score<q.points){m.wasWrong=true;if(q.kind!=='written'||m.lastWrittenAttempt!==s.submittedAt){m.wrongCount++;if(q.kind==='written')m.lastWrittenAttempt=s.submittedAt;}}if(isObjective(q)){m.partWrongCounts??={};for(const id of objectiveErrors(q,s.answers[q.id]))m.partWrongCounts[id]=(m.partWrongCounts[id]??0)+1;}m.corrected=score===q.points;m.score=score;m.at=new Date().toISOString();if(m.wasWrong)s.mistakes[q.id]=m;}
 controller=new AbortController();const signal=controller.signal;
 const save=()=>onChange(records);
 function progress(){
  const n=exam.questions.filter(q=>answered(q,s)).length;
  const node=root.querySelector('[data-exam-progress]');if(node)node.textContent=`已答 ${n} / ${total} 题 · ${Math.round(n/total*100)}%`;
  const bar=root.querySelector('[data-exam-bar]');if(bar){bar.style.width=`${n/total*100}%`;bar.parentElement.setAttribute('aria-valuenow',n);}
  root.querySelectorAll('[data-jump-question]').forEach(b=>b.classList.toggle('filled',answered(exam.questions.find(q=>q.id===Number(b.dataset.jumpQuestion)),s)));
 }
 function clock(){const node=root.querySelector('[data-exam-clock]');if(!node)return;if(!s.startedAt){node.textContent=`未开始计时 · ${minutes} 分钟`;return;}const seconds=Math.max(0,minutes*60-Math.floor(((s.submittedAt||Date.now())-s.startedAt)/1000));node.textContent=seconds?`剩余 ${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`:'时间已到 · 请保存并交卷';}
 function autoScore(){return exam.questions.reduce((sum,q)=>sum+(isObjective(q)?objectiveScore(q,s.answers[q.id]):q.kind==='sql'?(s.sqlResults[q.id]?.score||0):0),0);}
 function sqlResult(q){
  const r=s.sqlResults[q.id];if(!r)return '';
  return `<div class="answer-feedback ${r.score===4?'':'wrong'}"><strong>SQL 自测 ${r.score} / 4 · ${r.cases.filter(c=>c.pass).length} / 4 组测试通过</strong>${r.error?`<p>${esc(r.error)}</p>`:''}<ul>${r.cases.map(c=>`<li>${c.pass?'✓':'×'} ${esc(c.name)}${c.error?`<pre>${esc(c.error)}</pre>`:''}${s.submittedAt&&!c.pass&&!c.error?`<details><summary>对照结果（前 8 行）</summary><p>预期 ${c.expectedCount} 行；实际 ${c.actualCount} 行</p><pre>预期：${esc(JSON.stringify(c.expected,null,2))}\n实际：${esc(JSON.stringify(c.actual,null,2))}</pre></details>`:''}</li>`).join('')}</ul><small>比较结果与重复行，忽略列别名和结果行顺序。自动分数用于复习自测。</small></div>`;
 }
 function question(q){
  const a=s.answers[q.id], submitted=!!s.submittedAt;
  return `<article class="exam-question" id="exam-q-${q.id}"><header><span class="badge">Q${String(q.id).padStart(2,'0')} · ${q.points} 分</span><h3>${esc(q.title)}</h3>${q.page?`<a href="./review.pdf#page=${q.page}" target="_blank" rel="noopener">题卷第 ${q.page} 页</a>`:q.supplementary?'<span class="badge">Supplementary · untimed</span>':''}</header>${examSchemaMarkup(exam,q)}${q.kind==='tf'?q.statements.map(st=>`<fieldset class="tf-statement"><legend>(${st.id}) ${esc(st.text)}</legend><label><input type="radio" name="exam-${exam.id}-${q.id}-${st.id}" data-tf="${q.id}" data-letter="${st.id}" value="true" ${a?.[st.id]===true?'checked':''} ${submitted?'disabled':''}> True</label><label><input type="radio" name="exam-${exam.id}-${q.id}-${st.id}" data-tf="${q.id}" data-letter="${st.id}" value="false" ${a?.[st.id]===false?'checked':''} ${submitted?'disabled':''}> False</label>${submitted?`<span class="${a?.[st.id]===q.answers[st.id]?'status-fixed':'status-wrong'}">${a?.[st.id]===q.answers[st.id]?'✓ 正确':'× 正确答案：'+(q.answers[st.id]?'True':'False')}</span>`:''}</fieldset>`).join(''):`<pre class="exam-prompt" lang="en">${esc(q.context??q.text)}</pre>${['choice','composite'].includes(q.kind)?objectiveMarkup(q,valuesOf(q,a),{prefix:`exam-objective-${q.id}`,attrs:i=>`data-objective="${q.id}" data-part="${i}"`,disabled:submitted}):q.kind==='written'?writtenMarkup(q,a,{prefix:`exam-answer-${q.id}`,attrs:i=>`data-exam-answer="${q.id}" data-part="${i}"`,readonly:submitted}):`<label class="editor-label" for="exam-answer-${q.id}">${q.kind==='sql'?'你的 SQL（PostgreSQL）':'作答、计算过程与推导'}</label><textarea class="exam-editor ${q.kind==='sql'?'sql-editor':''}" id="exam-answer-${q.id}" data-exam-answer="${q.id}" maxlength="${q.kind==='sql'?30000:60000}" spellcheck="false" ${submitted?'readonly':''} placeholder="${q.kind==='sql'?'SELECT …':'写下你的解题步骤…'}">${esc(a||'')}</textarea>`}${q.kind==='sql'?`<div class="question-actions"><button data-run-sql="${q.id}" ${busy?'disabled':''}>${busy?'评分引擎运行中…':'运行 SQL 自测'}</button><span class="help">4 组数据 · 支持等价 SQL · 在浏览器内执行</span></div><div id="sql-result-${q.id}">${sqlResult(q)}</div><details class="sample-data"><summary>查看表结构与样例数据</summary><pre>${esc(fixtures(exam.family)[0].sql.replaceAll(';',';\n'))}</pre></details>`:''}`}${submitted?`<details class="exam-solution"><summary>查看本题参考解答与解析</summary><pre>${esc(q.solution)}</pre>${explain(`exam:${exam.id}:${q.id}`)}</details>${q.kind==='written'?`<label class="manual-score">对照解答自行评分（非自动评分）：<select data-manual="${q.id}"><option value="">尚未自评</option>${Array.from({length:9},(_,i)=>`<option value="${i/2}" ${s.manual[q.id]===i/2?'selected':''}>${i/2} / 4 分</option>`).join('')}</select></label>`:''}`:''}</article>`;
 }
 function render(){
  if(active!==token)return;
  const self=Object.values(s.manual).reduce((a,b)=>a+b,0),selfCount=Object.keys(s.manual).length;
  root.innerHTML=`<section class="exam-mode"><header class="exam-cover"><div class="eyebrow">EXAM MODE · COMS W4111</div><h2>${esc(exam.title)}</h2><p>${total} 道题 · ${maxPoints} 分 · ${minutes} 分钟。整卷提交后展开参考解答；作答持续自动保存。</p>${exam.notice?`<p class="help" lang="en">${esc(exam.notice)}</p>`:''}${exam.questionPdf?`<a href="${exam.questionPdf}" target="_blank" rel="noopener">原始题卷 PDF（含语法参考卡）</a>`:''}<div class="exam-selector"><label for="exam-select">选择试卷</label><select id="exam-select">${catalogue().map(group=>`<optgroup label="${esc(group.title)}">${group.exams.map(e=>`<option value="${e.id}" ${e.id===exam.id?'selected':''}>${esc(e.title)}</option>`).join('')}</optgroup>`).join('')}</select><button data-start-exam ${s.startedAt||s.submittedAt?'disabled':''}>${s.submittedAt?'已交卷':s.startedAt?'已开始计时':`开始 ${minutes} 分钟计时`}</button></div><p class="help">SQL 要求可执行的查询；选择列顺序按题意，列别名可自由选择。测试分数不等同于教师评分；推导题交卷后自行核对评分。</p></header><div class="exam-progress"><div><strong data-exam-progress></strong><span data-exam-clock></span></div><div class="track" role="progressbar" aria-label="试卷作答进度" aria-valuemin="0" aria-valuemax="${total}"><i data-exam-bar></i></div><nav aria-label="试卷题号">${exam.questions.map(q=>`<button data-jump-question="${q.id}" aria-label="跳到 Q${q.id}">${q.id}</button>`).join('')}</nav></div>${s.submittedAt?`<section class="exam-score"><h3>已交卷 · 自动评分 ${autoScore()} / ${autoMax}</h3><p>选择、判断、数值与 SQL 自动评分；${manualQuestions.length} 道书面题需自评：目前 ${self} 分，已自评 ${selfCount} / ${manualQuestions.length} 题。${selfCount===manualQuestions.length?`总分（含自评）：${autoScore()+self} / ${maxPoints}。`:''}</p>${exam.answerPdf?`<a href="${exam.answerPdf}" target="_blank" rel="noopener">原始答案 PDF</a>`:''}<button data-edit-exam>保留答案，重新作答</button></section>`:''}${exam.questions.map(question).join('')}<footer class="exam-submit"><button class="primary" data-submit-exam ${busy||s.submittedAt?'disabled':''}>${s.submittedAt?'试卷已提交':busy?'正在运行评分…':'提交整张试卷并查看解析'}</button><p class="help">未答题记 0 分；自由作答题由你对照参考解答自行评分。${esc(exam.solutionSource??'参考解答来自复习 PDF，并非教师官方评分标准。')}</p></footer></section>`;
  progress();clock();
 }
 async function gradeOne(q,useCached=false){
  const sql=s.answers[q.id]||'';if(useCached&&s.sqlResults[q.id]?.sql===sql)return;
  if(!sql.trim()){s.sqlResults[q.id]={score:0,total:4,cases:[],sql,error:'未填写 SQL，记 0 分。'};remember(q,0);return;}
  const grade=await run(exam.id,q.id,sql);
  if(s.answers[q.id]===sql){s.sqlResults[q.id]=grade;remember(q,grade.score);}
 }
 root.addEventListener('click',async event=>{
  const b=event.target.closest('button');if(!b)return;
  if(b.dataset.jumpQuestion)root.querySelector(`#exam-q-${b.dataset.jumpQuestion}`).scrollIntoView({block:'start'});
  if(b.hasAttribute('data-start-exam')){s.startedAt=Date.now();save();render();}
  if(b.hasAttribute('data-edit-exam')){s.submittedAt=null;s.startedAt=null;s.manual={};s.sqlResults={};save();render();}
  if(b.dataset.runSql&&!busy){busy=true;render();try{await gradeOne(exam.questions.find(q=>q.id===Number(b.dataset.runSql)));save();}catch(e){alert(e.message);}finally{busy=false;render();}}
  if(b.hasAttribute('data-submit-exam')&&!busy&&!s.submittedAt){
   const missing=exam.questions.filter(q=>!answered(q,s)).length;
   if(missing&&!confirm(`还有 ${missing} 题未完整作答，仍然交卷吗？`))return;
   busy=true;render();
   try{for(const q of exam.questions.filter(q=>q.kind==='sql'))await gradeOne(q,true);for(const q of exam.questions.filter(isObjective))remember(q,objectiveScore(q,s.answers[q.id]));s.submittedAt=Date.now();save();}catch(e){alert('评分未完成：'+e.message+' 已保存作答，可以重试交卷。');}finally{busy=false;render();root.querySelector('.exam-score')?.scrollIntoView({block:'start'});}
  }
 },{signal});
 root.addEventListener('input',event=>{const el=event.target;if(el.dataset.objective){const q=exam.questions.find(q=>q.id===Number(el.dataset.objective)),values=valuesOf(q,s.answers[q.id]);values[+el.dataset.part]=el.value;s.answers[q.id]=packObjective(q,values);save();progress();return;}if(el.dataset.examAnswer){const id=Number(el.dataset.examAnswer);if(el.dataset.part!==undefined){const q=exam.questions.find(q=>q.id===id),{values,legacy}=unpackWritten(q,s.answers[id]);values[+el.dataset.part]=el.value;s.answers[id]=packWritten(values,legacy);}else s.answers[id]=el.value;delete s.sqlResults[id];delete s.manual[id];root.querySelector(`#sql-result-${id}`)?.replaceChildren();save();progress();}},{signal});
 root.addEventListener('change',event=>{const el=event.target;if(el.dataset.tf){const id=Number(el.dataset.tf);s.answers[id]||={};s.answers[id][el.dataset.letter]=el.value==='true';save();progress();}if(el.dataset.manual){if(el.value==='')delete s.manual[el.dataset.manual];else{s.manual[el.dataset.manual]=Number(el.value);remember(exam.questions.find(q=>q.id===Number(el.dataset.manual)),Number(el.value));}save();render();}if(el.id==='exam-select')root.dispatchEvent(new CustomEvent('exam-select',{detail:el.value,bubbles:true}));},{signal});
 render();interval=setInterval(clock,1000);
}
