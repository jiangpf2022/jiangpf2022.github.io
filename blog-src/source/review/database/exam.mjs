import {paperPromptMarkup} from '../paper-prompt.mjs?v=paper-fidelity-20261210';
import {hasSubparts} from '../subpart-model.mjs?v=subparts-20261210d';
import {isObjective,valuesOf,packObjective,objectiveErrors,objectiveScore,objectiveComplete,objectiveMarkup} from './exam-objective.mjs?v=papers-20261208b';
import {examSchemaMarkup} from './schema.mjs?v=final-practice-20261209';
import {writtenMarkup,writtenComplete,packWritten,unpackWritten} from '../written-parts.mjs?v=checkpoint-20261207';
import {fixtures} from './sql-fixtures.mjs?v=final-practice-20261209';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let exams=[],retired=[],refresh,interval,controller,active=0,worker,busy=false,sequence=0;
const pending=new Map();
export async function initialise(){
 const banks=await Promise.all(['./source-exams.json?v=paper-fidelity-20261210','./exams.json?v=paper-fidelity-20261210','./final-refresh.json?v=paper-fidelity-20261210'].map(async url=>{const r=await fetch(url);if(!r.ok)throw new Error('试卷数据加载失败');return r.json();}));
 refresh=banks[2];retired=banks[1].exams.filter(e=>e.id.startsWith('mock-'));exams=[...banks[0].exams,...banks[1].exams.filter(e=>!e.id.startsWith('mock-')),...refresh.coursePapers,...refresh.exams];return exams;
}
export function list(){return exams;}
export function all(){return [...exams,...retired];}
export function refreshBank(){return refresh;}
export const submitted=(q,s)=>Boolean(s?.submittedAt||s?.submittedQuestions?.[q.id]);
export function catalogue(){
 const order=['original-1','original-2','dbcourse-final-online','dbcourse-midterm2-paper-1','dbcourse-midterm2-paper-2','dbcourse-midterm2-online','dbcourse-quiz2-version-c'];
 return [{id:'papers',title:'试卷',exams:exams.filter(e=>!e.id.startsWith('mock-')).sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id))},{id:'mock-papers',title:'模拟卷',exams:exams.filter(e=>e.id.startsWith('mock-'))}];
}
const unitIds=q=>q.kind==='tf'?q.statements.map(p=>p.id):hasSubparts(q)?q.subparts.map(p=>p.id):['answer'];
export function paperProgress(exam,record={},partRecords={}){
 const total=exam.questions.reduce((n,q)=>n+unitIds(q).length,0);
 const done=exam.questions.reduce((n,q)=>{const p=partRecords[`exam:${exam.id}:${q.id}`];return n+(p?unitIds(q).filter(id=>p.parts[id]?.submitted).length:submitted(q,record)?unitIds(q).length:0);},0);
 return {done,total};
}
export function progressTotals(records={},partRecords={}){
 return Object.fromEntries(catalogue().map(group=>{
  const progress=group.exams.map(e=>paperProgress(e,records[e.id],partRecords)),total=progress.reduce((n,p)=>n+p.total,0),done=progress.reduce((n,p)=>n+p.done,0);
  return [group.id,{done,total,papers:group.exams.length,percent:total?Math.round(1000*done/total)/10:0}];
 }));
}
export function validateRecords(input) {
 const result={};
 for(const exam of all()) {
  const s=input?.[exam.id];if(!s||typeof s!=='object')continue;
  const out={answers:{},sqlResults:{},manual:{},mistakes:{},startedAt:Number.isFinite(s.startedAt)?s.startedAt:null,submittedAt:Number.isFinite(s.submittedAt)?s.submittedAt:null,current:Number.isInteger(s.current)&&s.current>=1&&s.current<=exam.questions.length?s.current:1,submittedQuestions:{}};
  for(const q of exam.questions)if(Number.isFinite(s.submittedQuestions?.[q.id]))out.submittedQuestions[q.id]=s.submittedQuestions[q.id];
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
export function wrongEntries(records){return all().flatMap(e=>e.questions.map(q=>({exam:e,q,entry:records[e.id]?.mistakes?.[q.id]}))).filter(x=>x.entry?.wasWrong);}
export function mistakeMarkup(records,pendingOnly=false){const items=wrongEntries(records).filter(x=>!pendingOnly||!x.entry.corrected);return `<section class="list-card" style="margin-top:20px"><h2>试卷错题 · ${items.length} 题</h2>${items.length?items.map(({exam,q,entry})=>`<div class="list-row"><div><span class="badge">${esc(exam.title)} · Q${q.id}</span><span class="${entry.corrected?'status-fixed':'status-wrong'}"> ${entry.corrected?'✓ 已纠正':'待复习'}</span><p>${esc(q.kind==='tf'?q.title:q.text.replace(/\s+/g,' ').slice(0,170))}</p><small>最近 ${entry.score} / ${q.points} 分 · 累计 ${entry.wrongCount} 次未满分${q.kind==='written'?' · 自行评分':''}</small></div><button data-exam-practice="${exam.id}:${q.id}">重新练习</button></div>`).join(''):'<p class="help">SQL 自测、交卷后的判断题，以及自行核对未满分的推导题会记录在这里。</p>'}</section>`;}
function run(examId,questionId,sql) {
 if(!worker){worker=new Worker(new URL('./sql-worker.mjs?v=final-practice-20261209',import.meta.url),{type:'module'});worker.onmessage=e=>{const p=pending.get(e.data.id);if(!p)return;clearTimeout(p.timer);pending.delete(e.data.id);e.data.error?p.reject(new Error(e.data.error)):p.resolve(e.data.result);};worker.onerror=e=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(new Error('评分引擎加载失败，请重试。'));}pending.clear();worker.terminate();worker=null;};}
 return new Promise((resolve,reject)=>{const id=++sequence,timer=setTimeout(()=>{worker?.terminate();worker=null;for(const p of pending.values()){clearTimeout(p.timer);p.reject(new Error('查询运行超时，已停止。请检查递归终止条件或连接条件后重试。'));}pending.clear();},30000);pending.set(id,{resolve,reject,timer});worker.postMessage({id,examId,questionId,sql});});
}
export const gradePracticeSQL=(examId,questionId,sql)=>run(examId,questionId,sql);
export const answered=(q,s)=>isObjective(q)?objectiveComplete(q,s.answers[q.id]):q.kind==='written'?writtenComplete(q,s.answers[q.id]):!!s.answers[q.id]?.trim();
export function navigationMarkup(examId,records,access,partRecords={}){
 const exam=all().find(e=>e.id===examId);if(!exam)return '';
 const s=records[exam.id]??{},g=access(exam,null),{done,total}=paperProgress(exam,s,partRecords);
 return `<section class="paper-question-nav"><h3>本卷题目 · 练习模式</h3><p class="paper-progress">解锁进度 ${g.percent}%（${g.count}/${g.total} ${g.unit??'知识点'}）<br>已提交 ${done}/${total} 小题</p>${exam.questions.map(q=>{const a=access(exam,q),complete=submitted(q,s);return `<button class="paper-question-link ${q.id===(s.current??1)?'active':''} ${a.unlocked?'':'locked'}" data-exam-question="${q.id}" data-paper="${exam.id}" aria-label="Q${q.id} ${a.unlocked?q.title:'未解锁'}${complete?'，已提交':''}"><b>Q${q.id}</b><span class="q-title">${esc(q.title)}</span><span class="q-state">${a.unlocked?complete?'✓':a.total>1?a.count+'/'+a.total+' 可做':s.answers?.[q.id]?'✎':'○':'🔒'}</span></button>`;}).join('')}</section>`;
}
export function mount({root,examId,questionId,records,onChange,explain=()=>'',access=()=>({unlocked:true,percent:100,count:0,total:0}),lock=()=>'',onQuestion,partRecords={},optionExplain=()=>'',partsMarkup=()=>'',partScore=()=>null}){
 unmount();const token=active,exam=all().find(e=>e.id===examId)||exams[0];
 const s=records[exam.id]??=( {answers:{},sqlResults:{},manual:{},mistakes:{},startedAt:null,submittedAt:null,current:1,submittedQuestions:{}} );
 s.submittedQuestions??={};s.mistakes??={};s.current=exam.questions.some(q=>q.id===questionId)?questionId:s.current??1;
 controller=new AbortController();const signal=controller.signal,save=()=>onChange(records);
 function remember(q,score){
  const m=s.mistakes[q.id]??{wasWrong:false,wrongCount:0},attempt=s.submittedQuestions[q.id]??s.submittedAt;
  if(score<q.points){m.wasWrong=true;if(q.kind!=='written'||m.lastWrittenAttempt!==attempt){m.wrongCount++;if(q.kind==='written')m.lastWrittenAttempt=attempt;}}
  if(isObjective(q)){m.partWrongCounts??={};for(const id of objectiveErrors(q,s.answers[q.id]))m.partWrongCounts[id]=(m.partWrongCounts[id]??0)+1;}
  m.corrected=score===q.points;m.score=score;m.at=new Date().toISOString();if(m.wasWrong)s.mistakes[q.id]=m;
 }
 function resultMarkup(q){
  const r=s.sqlResults[q.id];if(!r)return '';
  return `<div class="answer-feedback ${r.score===4?'':'wrong'}"><strong>SQL 评分 ${r.score}/4 · ${r.cases.filter(c=>c.pass).length}/4 组数据通过</strong>${r.error?`<p>${esc(r.error)}</p>`:''}<ul>${r.cases.map(c=>`<li>${c.pass?'✓':'×'} ${esc(c.name)}${c.error?`<pre>${esc(c.error)}</pre>`:''}${!c.pass&&!c.error?`<details><summary>结果对照</summary><p>预期 ${c.expectedCount} 行；实际 ${c.actualCount} 行</p><pre>预期：${esc(JSON.stringify(c.expected))}\n实际：${esc(JSON.stringify(c.actual))}</pre></details>`:''}</li>`).join('')}</ul></div>`;
 }
 function questionMarkup(q){
  const split=partsMarkup(exam,q);if(split)return `<article class="exam-question" id="exam-q-${q.id}"><header><span class="badge">Q${q.id} · ${q.points} 分</span><h3>${esc(q.title)}</h3></header>${q.scopeBasis?`<details class="scope-basis"><summary>考点依据 · 前十课范围</summary><ul>${q.scopeBasis.references.map(t=>`<li><button class="small-button" data-topic="${t.id}">§${t.id} ${esc(t.title)}</button> · ${esc(t.reference)}</li>`).join('')}</ul><p>题型参照：Final Paper 1 / 2 · Q${q.id}。</p></details>`:''}${examSchemaMarkup(exam,q)}${split}</article>`;
  if(!access(exam,q).unlocked)return lock(exam,q);
  const a=s.answers[q.id],done=submitted(q,s);
  let controls;
  if(q.kind==='tf')controls=q.statements.map(st=>`<fieldset class="tf-statement"><legend>(${st.id}) ${esc(st.text)}</legend>${[true,false].map(v=>`<label><input type="radio" name="paper-${exam.id}-${q.id}-${st.id}" data-tf="${q.id}" data-letter="${st.id}" value="${v}" ${a?.[st.id]===v?'checked':''} ${done?'disabled':''}>${v?'True':'False'}</label>`).join('')}${done?`<span class="${a?.[st.id]===q.answers[st.id]?'status-fixed':'status-wrong'}">${a?.[st.id]===q.answers[st.id]?'✓ 正确':'正确判断：'+(q.answers[st.id]?'True':'False')}</span>`:''}</fieldset>`).join('');
  else controls=`${q.instructions?`<details class="source-instructions" ${q.kind==='sql'?'':'open'}><summary>原卷公共说明</summary>${paperPromptMarkup(q.instructions,{className:'paper-instructions'})}</details>`:''}${paperPromptMarkup(q.context??q.text)}${['choice','composite'].includes(q.kind)?objectiveMarkup(q,valuesOf(q,a),{prefix:`paper-${q.id}`,attrs:i=>`data-objective="${q.id}" data-part="${i}"`,disabled:done}):q.kind==='written'?writtenMarkup(q,a,{prefix:`exam-answer-${q.id}`,attrs:i=>`data-exam-answer="${q.id}" data-part="${i}"`,readonly:done}):`<label for="exam-answer-${q.id}">你的 SQL（PostgreSQL）</label><textarea class="exam-editor sql-editor" id="exam-answer-${q.id}" data-exam-answer="${q.id}" maxlength="30000" spellcheck="false" ${done?'readonly':''}>${esc(a??'')}</textarea><details class="sample-data"><summary>查看 Schema 与样例数据</summary><pre>${esc(fixtures(exam.family)[0].sql.replaceAll(';',';\n'))}</pre></details>`}`;
  return `<article class="exam-question" id="exam-q-${q.id}"><header><span class="badge">Q${q.id} · ${q.points} 分</span><h3>${esc(q.title)}</h3></header>${q.scopeBasis?`<details class="scope-basis"><summary>考点依据 · 课内范围</summary><ul>${q.scopeBasis.references.map(t=>`<li><button class="small-button" data-topic="${t.id}">§${t.id} ${esc(t.title)}</button><span>${esc(t.reference)}</span></li>`).join('')}</ul><p>题型参照：Final Paper 1 / 2 · Q${q.id}。仅使用列出的课堂原理及题目明确给定的假设。</p></details>`:''}${examSchemaMarkup(exam,q)}${controls}<div class="paper-practice-controls"><button class="primary" data-submit-question="${q.id}" ${busy?'disabled':''}>${busy?'评分中…':done?'重新作答':q.kind==='sql'?'提交 SQL 并评分':'提交本题'}</button><span class="help">${done?'作答已保存':'提交本题后显示解析'}</span></div>${done?`${q.kind==='sql'?resultMarkup(q):''}<section class="answer-feedback"><h4>参考解答与评分要点</h4><pre>${esc(q.solution)}</pre>${optionExplain(exam,q)}${explain(`exam:${exam.id}:${q.id}`)}</section>${q.kind==='written'?`<label class="manual-score">对照参考自行评分<select data-manual="${q.id}"><option value="">尚未自评</option>${Array.from({length:9},(_,i)=>`<option value="${i/2}" ${s.manual[q.id]===i/2?'selected':''}>${i/2}/4 分</option>`).join('')}</select></label>`:''}`:''}</article>`;
 }
 function render(){
  if(active!==token)return;
  const q=exam.questions.find(q=>q.id===s.current)??exam.questions[0],g=access(exam,null),{done,total}=paperProgress(exam,s,partRecords);
  const autos=exam.questions.filter(q=>submitted(q,s)||partScore(exam,q,s)!==null).reduce((n,q)=>n+(partScore(exam,q,s)??(isObjective(q)?objectiveScore(q,s.answers[q.id]):q.kind==='sql'?s.sqlResults[q.id]?.score??0:s.manual[q.id]??0)),0);
  root.innerHTML=`<section class="exam-mode"><header class="exam-cover"><div class="eyebrow">PRACTICE MODE · COMS W4111</div><h2>${esc(exam.title)}</h2><p>逐题练习 · ${exam.questions.length} 道大题 · ${total} 小题 · ${exam.points??exam.questions.reduce((n,q)=>n+q.points,0)} 分。左侧选题，逐题提交后查看解析。</p><div class="practice-progress-summary"><span>${g.unlocked?'🔓':'🔒'} 解锁进度 ${g.percent}%（${g.count}/${g.total} ${g.unit??'知识点'}）</span><span>已提交 ${done}/${total} 小题</span><span>已评分 ${autos} 分（含自评）</span></div>${exam.description?`<p class="${g.unlocked?'help':'locked-description'}">${esc(exam.description)}</p>`:''}<label for="exam-select">选择试卷</label><select id="exam-select">${!exams.some(e=>e.id===exam.id)?`<option value="${exam.id}">历史作答 · ${esc(exam.title)}</option>`:''}${catalogue().map(group=>`<optgroup label="${group.title}">${group.exams.map(e=>`<option value="${e.id}" ${e.id===exam.id?'selected':''}>${esc(e.title)} · 解锁 ${access(e,null).percent}%</option>`).join('')}</optgroup>`).join('')}</select></header><div class="exam-progress"><div class="track" role="progressbar" aria-label="试卷答题进度" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${100*done/total}%"></i></div><nav aria-label="试卷题号">${exam.questions.map(q=>`<button data-jump-question="${q.id}" class="${q.id===s.current?'current':''} ${access(exam,q).unlocked?'':'locked'} ${submitted(q,s)?'filled':''}">${access(exam,q).unlocked?'':'🔒'}${q.id}</button>`).join('')}</nav></div>${questionMarkup(q)}<footer class="paper-practice-controls"><button data-jump-question="${q.id-1}" ${q.id===1?'disabled':''}>上一题</button><button data-jump-question="${q.id+1}" ${q.id===exam.questions.length?'disabled':''}>下一题</button></footer></section>`;
 }
 function jump(id){if(!exam.questions.some(q=>q.id===id))return;s.current=id;save();if(onQuestion)onQuestion(id);else render();}
 root.addEventListener('click',async event=>{
  const b=event.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.jumpQuestion){jump(+b.dataset.jumpQuestion);return;}
  if(!b.dataset.submitQuestion||busy)return;
  const q=exam.questions.find(q=>q.id===+b.dataset.submitQuestion);if(!access(exam,q).unlocked)return;
  if(submitted(q,s)){if(s.submittedAt){for(const x of exam.questions)s.submittedQuestions[x.id]??=s.submittedAt;s.submittedAt=null;}delete s.submittedQuestions[q.id];delete s.manual[q.id];delete s.sqlResults[q.id];save();render();return;}
  if(!answered(q,s)){alert('请完整作答本题后再提交。');return;}
  busy=true;render();
  try{
   if(q.kind==='sql')s.sqlResults[q.id]=await run(exam.id,q.id,s.answers[q.id]);
   s.submittedQuestions[q.id]=Date.now();
   if(isObjective(q))remember(q,objectiveScore(q,s.answers[q.id]));else if(q.kind==='sql')remember(q,s.sqlResults[q.id].score);
   save();
  }catch(e){alert('评分未完成：'+e.message+' 作答已保存，可重试。');}finally{busy=false;render();}
 },{signal});
 root.addEventListener('input',event=>{
  const el=event.target,id=+(el.dataset.objective??el.dataset.examAnswer??0),q=exam.questions.find(q=>q.id===id);
  if(!q||!access(exam,q).unlocked||submitted(q,s))return;
  if(el.dataset.objective){const values=valuesOf(q,s.answers[id]);values[+el.dataset.part]=el.value;s.answers[id]=packObjective(q,values);}
  else if(el.dataset.part!==undefined){const {values,legacy}=unpackWritten(q,s.answers[id]);values[+el.dataset.part]=el.value;s.answers[id]=packWritten(values,legacy);}else s.answers[id]=el.value;
  delete s.sqlResults[id];delete s.manual[id];save();
 },{signal});
 root.addEventListener('change',event=>{
  const el=event.target;if(el.id==='exam-select'){root.dispatchEvent(new CustomEvent('exam-select',{detail:el.value,bubbles:true}));return;}
  const id=+(el.dataset.tf??el.dataset.manual??0),q=exam.questions.find(q=>q.id===id);if(!q||!access(exam,q).unlocked)return;
  if(el.dataset.tf&&!submitted(q,s)){s.answers[id]??={};s.answers[id][el.dataset.letter]=el.value==='true';save();}
  if(el.dataset.manual&&submitted(q,s)){if(el.value==='')delete s.manual[id];else{s.manual[id]=+el.value;remember(q,+el.value);}save();render();}
 },{signal});
 save();render();
}
