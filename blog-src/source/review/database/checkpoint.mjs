import {checkpointSchemaMarkup} from './schema.mjs?v=final-practice-20261209';
import {writtenMarkup,writtenComplete,packWritten,unpackWritten} from '../written-parts.mjs?v=checkpoint-20261207';
import {requiredCourses,checkpointPosition,REQUIRED_SCOPE} from './review-scope.mjs?v=required-20261209a';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let courses=[],sourceCourses=[],core,controller;
export function mergeCheckpointBank(original, additions){
 const ids=new Set(original.flatMap(c=>c.questions.map(q=>q.id)));
 for(const q of additions){if(ids.has(q.id)||!original.some(c=>c.lesson===q.lesson)||q.lesson<1||q.lesson>10)throw new Error('Invalid independent checkpoint question: '+q.id);ids.add(q.id);}
 return original.map(c=>({...c,questions:[...c.questions,...additions.filter(q=>q.lesson===c.lesson)]}));
}
export async function initialise(content){core=content;const [bank,extra,restored]=await Promise.all(['checkpoints.json','checkpoint-additions.json','checkpoint-source-additions.json'].map(async p=>{const r=await fetch('./'+p+'?v=hover-20261208a');if(!r.ok)throw new Error('Checkpoint bank unavailable');return r.json();}));sourceCourses=mergeCheckpointBank(mergeCheckpointBank(bank.checkpoints,extra.questions),restored.questions);courses=requiredCourses(sourceCourses,core);return courses;}
export const list=()=>courses;
export function unmount(){controller?.abort();}
const fresh=()=>({current:0,requiredScope:REQUIRED_SCOPE,parameters:{},entries:{}});
export function validateRecords(input){
 const out={};
 for(const c of sourceCourses){
  const s=input?.[c.lesson];if(!s||typeof s!=='object')continue;const dest=fresh();
  dest.current=checkpointPosition(courses.find(active=>active.lesson===c.lesson),c,s);
  for(const k of c.parameters)if(typeof s.parameters?.[k]==='string'&&s.parameters[k].length<=100)dest.parameters[k]=s.parameters[k];
  for(const q of c.questions){
   const v=s.entries?.[q.id];if(!v||!Array.isArray(v.history))continue;
   const entry={draft:q.choices&&Object.keys(q.choices).length?[]:'',history:[],reviewing:v.reviewing===true,wasWrong:v.wasWrong===true,wrongCount:Number.isInteger(v.wrongCount)&&v.wrongCount>=0?v.wrongCount:0};
   const answer=a=>Array.isArray(a)?a.filter(x=>Object.hasOwn(q.choices,x)):typeof a==='string'?a.slice(0,240000):'';
   entry.draft=answer(v.draft);
   entry.history=v.history.slice(-50).filter(a=>Number.isFinite(Date.parse(a.at))).map(a=>({answer:answer(a.answer),correct:q.kind==='choice'?JSON.stringify([...answer(a.answer)].sort())===JSON.stringify([...q.answers].sort()):typeof a.correct==='boolean'?a.correct:null,at:a.at,wasWrong:a.wasWrong===true||a.correct===false}));
   entry.wasWrong=entry.wasWrong||entry.history.some(a=>a.correct===false);entry.wrongCount=Math.max(entry.wrongCount,entry.history.filter(a=>a.correct===false).length);
   if(typeof v.corrected==='boolean')entry.corrected=v.corrected;
   if(v.partWrongCounts&&typeof v.partWrongCounts==='object')entry.partWrongCounts=Object.fromEntries(Object.entries(v.partWrongCounts).filter(([k,n])=>/^[a-h0-9]{1,2}$/.test(k)&&Number.isSafeInteger(n)&&n>=0));
   dest.entries[q.id]=entry;
  }
  out[c.lesson]=dest;
 }
 return out;
}
export function wrongEntries(records){return courses.flatMap(c=>c.questions.map((q,index)=>({q,c,index,entry:records[c.lesson]?.entries[q.id]}))).filter(x=>x.entry?.wasWrong);}
export function mistakeMarkup(records,pendingOnly=false){const items=wrongEntries(records).filter(x=>!pendingOnly||!(x.entry.corrected??x.entry.history.at(-1)?.correct));return `<section class="list-card" style="margin-top:20px"><h2>Checkpoint 错题 · ${items.length} 题</h2>${items.length?items.map(({q,c,index,entry})=>`<div class="list-row"><div><span class="badge">L${String(c.lesson).padStart(2,'0')} · 课件第 ${q.page} 页</span><span class="${(entry.corrected??entry.history.at(-1)?.correct)?'status-fixed':'status-wrong'}"> ${(entry.corrected??entry.history.at(-1)?.correct)?'✓ 已纠正':'待复习'}</span><p>${esc(q.text.replace(/\s+/g,' ').slice(0,170))}</p><small>累计答错 ${entry.wrongCount} 次 · ${q.kind==='choice'?'独立参考答案判分':'自行核对后标记'}</small></div><button data-checkpoint-practice="${c.lesson}:${index}">重新练习</button></div>`).join(''):'<p class="help">课后测验中答错的选择题会自动加入；自由作答题可以在核对后手动加入。</p>'}</section>`;}
export function mount({root,lesson,index,records,read,onChange,onCourse,onNavigate,explain=()=>'',topicNotes=null,access=()=>({unlocked:true,percent:100,count:0,total:0}),lock=()=>'',optionExplain=()=>'',partsMarkup=()=>'',unitProgress=c=>({done:c.questions.filter(q=>records[c.lesson]?.entries[q.id]?.history.length).length,total:c.questions.length})}){
 unmount();controller=new AbortController();const signal=controller.signal;
 const c=courses.find(c=>c.lesson===Number(lesson));
 const save=()=>onChange(records);
 if(!c){
  root.innerHTML=`<section class="list-card"><h2>每课 Checkpoint Quiz</h2><p class="help">复习完整节课后统一做题。${courses.flatMap(c=>c.questions).filter(q=>q.origin!=='independent').length} 道课件练习与例题自测（含 3 道不计分问卷），保留原文和图表；另有 ${courses.flatMap(c=>c.questions).filter(q=>q.origin==='independent').length} 道英文原创练习。${courses.flatMap(c=>c.questions).filter(q=>q.kind==='choice').length} 道选择题按独立参考答案自动判分，自由作答题对照参考解答自行核对。</p><div class="checkpoint-grid">${courses.map(c=>{
   const ts=core.topics.filter(t=>t.lesson===c.lesson),readN=ts.filter(t=>read[t.id]).length,s=records[c.lesson],p=unitProgress(c),n=p.done;
   return `<article class="checkpoint-tile"><span class="badge">LESSON ${String(c.lesson).padStart(2,'0')}</span><h3>${esc(c.title)}</h3><p>解锁进度 ${access(c,null).percent}%（${access(c,null).count}/${access(c,null).total} 小题） · Quiz 已答 ${n} / ${p.total} 小题</p><button class="primary" data-open-checkpoint="${c.lesson}">${n?'继续本课测验':'查看本课题目'}</button><p class="${access(c,null).unlocked?'':'locked-description'}">${c.questions.length} 题 · ${c.questions.filter(q=>q.kind==='choice').length} 道自动判分选择题${c.lesson===7?' · 课件例题改编自测':''}</p></article>`;
  }).join('')}</div></section>`;
  root.addEventListener('click',e=>{const b=e.target.closest('[data-open-checkpoint]');if(b)onNavigate(Number(b.dataset.openCheckpoint));},{signal});return;
 }
 const s=records[c.lesson]||(records[c.lesson]=fresh());
 if(Number.isInteger(index))s.current=Math.max(0,Math.min(c.questions.length-1,index));
 const defaults={dept:'Physics',cap:'50',cr:'3',sem:'Fall',semester:'Fall',n:'3',year:'2017',attr:'course_id',lo:'30',hi:'100'};
 for(const k of c.parameters)if(!Object.hasOwn(s.parameters,k))s.parameters[k]=defaults[k]||'3';
 const replace=text=>text.replace(/\{\{(\w+)\}\}/g,(_,k)=>s.parameters[k]??`{{${k}}}`);
 const image=(n)=>`<a href="./lectures/l${String(c.lesson).padStart(2,'0')}-p${String(n).padStart(3,'0')}.jpg" target="_blank" rel="noopener"><img class="checkpoint-question-image" loading="lazy" src="./lectures/l${String(c.lesson).padStart(2,'0')}-p${String(n).padStart(3,'0')}.jpg" alt="L${c.lesson} 课件原文第 ${n} 页"></a>`;
 function render(){
  const q=c.questions[s.current],entry=s.entries[q.id]||(s.entries[q.id]={draft:Object.keys(q.choices).length?[]:'',history:[],reviewing:false,wasWrong:false,wrongCount:0}),last=entry.history.at(-1),submitted=last&&!entry.reviewing;
  const {done:n,total:unitTotal}=unitProgress(c),chosen=Array.isArray(entry.draft)?entry.draft:[];
  const graded=c.questions.filter(q=>q.kind==='choice'&&s.entries[q.id]?.history.length),correct=graded.filter(q=>s.entries[q.id].history.at(-1).correct).length;
  const ts=core.topics.filter(t=>t.lesson===c.lesson),readN=ts.filter(t=>read[t.id]).length;
  root.innerHTML=`<section class="checkpoint-mode"><header class="exam-cover"><div class="eyebrow">LESSON ${String(c.lesson).padStart(2,'0')} · CHECKPOINT QUIZ</div><h2>${esc(c.title)}</h2><p>统一复习后测验 · 共 ${c.questions.length} 题 · 课堂题和补充题完整保留</p><p class="help">解锁进度 ${access(c,null).percent}%（${access(c,null).count}/${access(c,null).total} 小题）。选择题使用独立参考答案，并非教师官方答案；自由作答题保存后对照参考解答自查。</p><div class="question-actions"><button data-checkpoint-home>课程测验总览</button><a href="./lectures/l${String(c.lesson).padStart(2,'0')}.pdf" target="_blank" rel="noopener">完整原课件 PDF</a></div>${c.parameters.length?`<details><summary>本轮参数（原题含占位符）</summary><div class="checkpoint-params">${c.parameters.map(k=>`<label>${esc(k)}<input data-cp-param="${esc(k)}" value="${esc(s.parameters[k])}" maxlength="100"></label>`).join('')}</div><p class="help">为使参数化原题可作答，默认值在此明确给出，可自行修改。</p></details>`:''}</header><div class="checkpoint-progress-top"><strong>已答 ${n} / ${unitTotal} 小题 · ${Math.round(n/unitTotal*100)}%</strong><span class="checkpoint-counter">选择题最近答对 ${correct} / ${graded.length}</span><progress value="${n}" max="${unitTotal}" aria-label="本课测验完成进度"></progress></div>${n===unitTotal?`<div class="exam-score"><h3>本课题目已全部作答</h3><p>选择题 ${correct} / ${graded.length} 正确。请核对自由作答题，并到错题记录继续巩固。</p>${c.lesson<10?'<button data-next-course>继续下一节课的复习</button>':''}</div>`:''}${partsMarkup(c,q)||(access(c,q).unlocked?`<article class="exam-question"><header><span class="badge">${s.current+1} / ${c.questions.length}</span><h3>${esc(q.sourceKind)}</h3><span class="help">${q.origin==='independent'?'原创练习':'原课件第 '+q.page+' 页'}</span></header><pre class="exam-prompt" lang="en">${esc(replace(q.origin==='source-restored'?q.context:q.text))}</pre>${checkpointSchemaMarkup(q)}${q.contextPages?.length?`<details open><summary>本题引用的课堂表结构</summary>${q.contextPages.map(image).join('')}</details>`:''}${q.origin==='independent'||q.sourceHasSolution||q.sourceKind==='例题自测（改编）'?'':`<details><summary>查看原题图表和版式</summary>${image(q.page)}</details>`}<form class="checkpoint-form" data-cp-question="${q.id}">${Object.keys(q.choices).length?Object.entries(q.choices).map(([letter,text])=>`<label class="option ${chosen.includes(letter)?'chosen':''} ${submitted&&q.answers?.includes(letter)?'correct':''} ${submitted&&chosen.includes(letter)&&q.answers&&!q.answers.includes(letter)?'incorrect':''}"><input type="${q.multiple||q.kind==='survey'?'checkbox':'radio'}" name="cp-answer" value="${letter}" ${chosen.includes(letter)?'checked':''} ${submitted?'disabled':''}><span><b>${letter}</b>${esc(replace(text))}</span></label>`).join(''):writtenMarkup({...q,subparts:q.subparts?.map(p=>({...p,prompt:replace(p.prompt)}))},entry.draft,{prefix:'cp-answer',attrs:i=>`data-cp-text data-part="${i}"`,readonly:submitted})}<div class="question-actions">${submitted?'<button type="button" data-cp-retry>重新作答</button>':`<button type="submit" class="primary">${q.kind==='survey'?'保存问卷（不计分）':'提交答案并查看解析'}</button><span class="help">${q.multiple?'多选题 · 选择所有正确选项':'提交前隐藏解析'}</span>`}</div></form>${submitted?`<div class="answer-feedback ${last.correct===false?'wrong':''}"><strong>${q.kind==='choice'?`${last.correct?'回答正确':'回答错误'} · 参考答案 ${q.answers.join('、')}`:q.kind==='survey'?'已保存问卷，不计入正确率':'作答已保存 · 请对照参考解答自查'}</strong>${q.kind==='choice'?`<p>${q.answers.map(a=>`${a}. ${esc(replace(q.choices[a]))}`).join('<br>')}</p>${q.answerNote?`<p>${esc(q.answerNote)}</p>`:''}`:''}${q.solution?`<pre class="page-text">${esc(replace(q.solution))}</pre>`:''}${q.kind==='written'?'<div class="question-actions"><button type="button" data-cp-self="correct">核对后：答对了</button><button type="button" data-cp-self="wrong">核对后：加入错题</button></div>':''}${optionExplain(c,q)}${explain(`cp:${c.lesson}:${q.id}`)}<p class="help">${last.correct===false?'已加入错题记录。':last.correct===true?'最近结果已保存。':'自由作答不自动评分。'}</p></div>${q.solutionPages.length?`<details class="exam-solution"><summary>查看课件原有推导与答案（${q.solutionPages.length} 页）</summary>${q.solutionPages.map(image).join('')}</details>`:''}${q.kind!=='survey'?q.relatedTopics.map(id=>{const t=core.topics.find(t=>t.id===id);return `<details class="checkpoint-related"><summary>复习依据 §${id} · ${esc(t.title)}</summary><div lang="en">${topicNotes?topicNotes(t.id):t.notes.split(/\n\s*\n/).map(p=>`<p>${esc(p.replace(/\n/g,' '))}</p>`).join('')}</div></details>`;}).join(''):''}`:''}</article>`:lock(c,q))}<footer class="topic-footer"><button data-cp-step="-1" ${s.current===0?'disabled':''}>上一题</button><label class="help">跳到第 <select id="cp-question-select">${c.questions.map((q,i)=>`<option value="${i}" ${i===s.current?'selected':''}>${access(c,q).unlocked?'':'🔒 '}${i+1}${s.entries[q.id]?.history.length?' · 已答':''}</option>`).join('')}</select> 题</label><button class="primary" data-cp-step="1" ${s.current===c.questions.length-1?'disabled':''}>下一题</button></footer></section>`;
 }
 root.addEventListener('submit',e=>{
  if(!e.target.matches('.checkpoint-form'))return;e.preventDefault();
  const q=c.questions[s.current],entry=s.entries[q.id];if(!access(c,q).unlocked)return;
  const answer=Object.keys(q.choices).length?[...root.querySelectorAll('.checkpoint-form input:checked')].map(i=>i.value):entry.draft;
  if(Array.isArray(answer)?!answer.length:!writtenComplete(q,answer)){alert('请先完成作答。');return;}
  const correct=q.kind==='choice'?JSON.stringify([...answer].sort())===JSON.stringify([...q.answers].sort()):null;
  entry.draft=answer;entry.history.push({answer,correct,at:new Date().toISOString()});entry.history=entry.history.slice(-50);entry.reviewing=false;
  if(correct===false){entry.wasWrong=true;entry.wrongCount++;}save();render();root.querySelector('.answer-feedback')?.scrollIntoView({block:'center'});
 },{signal});
 root.addEventListener('input',e=>{
  const q=c.questions[s.current],entry=s.entries[q.id];
  if(e.target.hasAttribute('data-cp-text')){if(!access(c,q).unlocked)return;const {values,legacy}=unpackWritten(q,entry.draft);values[+e.target.dataset.part]=e.target.value;entry.draft=packWritten(values,legacy);save();}
  if(e.target.dataset.cpParam){s.parameters[e.target.dataset.cpParam]=e.target.value;save();}
 },{signal});
 root.addEventListener('change',e=>{
  const q=c.questions[s.current],entry=s.entries[q.id];
  if(e.target.matches('.checkpoint-form input')){if(!access(c,q).unlocked)return;entry.draft=[...root.querySelectorAll('.checkpoint-form input:checked')].map(i=>i.value);save();}
  if(e.target.id==='cp-question-select'){s.current=Number(e.target.value);save();render();}
  if(e.target.dataset.cpParam)render();
 },{signal});
 root.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;const q=c.questions[s.current],entry=s.entries[q.id];
  if(b.dataset.cpStep){s.current+=Number(b.dataset.cpStep);save();render();root.scrollIntoView({block:'start'});}
  if(b.hasAttribute('data-cp-retry')){if(!access(c,q).unlocked)return;entry.reviewing=true;entry.draft=Object.keys(q.choices).length?[]:'';save();render();}
  if(b.dataset.cpSelf){if(!access(c,q).unlocked)return;const last=entry.history.at(-1),correct=b.dataset.cpSelf==='correct';if(last){if(!correct&&!last.wasWrong){entry.wasWrong=true;last.wasWrong=true;entry.wrongCount++;}last.correct=correct;save();render();}}
  if(b.hasAttribute('data-checkpoint-home'))onNavigate(0);
  if(b.hasAttribute('data-next-course'))onCourse(c.lesson+1);
 },{signal});
 render();save();
}
