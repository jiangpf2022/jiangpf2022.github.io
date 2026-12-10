import {createLlmSubparts} from './subpart-practice.mjs?v=paper-fidelity-20261210';
import {hasSubparts,withSubpartSupport,subpartMistakeEvidence} from '../subpart-model.mjs?v=subparts-20261210d';
import {llmReadingCollections,readingImpact,readingImpactMarkup} from '../reading-impact.mjs?v=subparts-20261210d';
import {optionAnalysisMarkup,applyDisplayCorrections} from '../option-analysis.mjs?v=paper-fidelity-20261210';
import {submitPaperQuestion,reopenPaperQuestion,paperPracticeScore} from './paper-practice.mjs?v=subparts-20261210d';
import {requiredTopics,accessState,unlockLabel,lockMarkup} from '../access-gates.mjs?v=subparts-20261210d';
import {mergeWrittenGuide,mergeWrittenEvidence,prepareWrittenGuideState,answerMethodMarkup} from './written-guide.mjs?v=written-guide-20261209';
import {mergeExamPractice,mergePracticeEvidence,preparePracticeState} from './exam-practice.mjs?v=hw-exam-20261209';
import {mergeCourseUpdate,mergeCourseEvidence,scoreParts,examLimits} from './course-update.mjs?v=current-20261209';
import {notesMarkup,evidenceEntries,explanationLinks,focusSentence,installSentencePopovers,withTranslations} from '../sentence-attention.mjs?v=bilingual-20261208a';
import {mistakeRanking,mistakeQueue,summaryMarkup} from '../mistake-tools.mjs?v=subparts-20261210d';
import {STORAGE_KEY,freshState,grade,isAnswered,recordAttempt,examScore,restoreState,recordWrittenMistake} from './model.mjs?v=subparts-20261210d';
import {writtenMarkup,unpackWritten,writtenDisplay} from '../written-parts.mjs?v=checkpoint-20261207';
import {mergeAdvancedDrills} from './advanced-drills.mjs?v=drills-20261208b';
import {fieldsMarkup,collectFieldValues,isBooleanField,isBooleanChoice} from './field-inputs.mjs?v=hw-exam-20261209';

const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data,state,questions,evidence,coverage,optionBank,readingTargets,partRuntime,partSupport,sequence=null,toastTimer,searchTimer,saveFailed=false;
const methodOpen=new Map();
document.addEventListener('toggle',e=>{if(e.target.matches?.('[data-method-unit]'))methodOpen.set(+e.target.dataset.methodUnit,e.target.open);},true);
const view=$('#view');
const figures=(paths,alt)=>paths.map((p,i)=>`<a class="source-figure" href="./${esc(p)}" target="_blank" rel="noopener" aria-label="放大原图：${esc(alt)}${i?'（续）':''}"><img src="./${esc(p)}" alt="${esc(alt)}${i?'（续）':''}" loading="lazy"></a>`).join('');
const progress=(n,total)=>`<div class="progress-track" role="progressbar" aria-label="完成进度" aria-valuemin="0" aria-valuemax="${total||1}" aria-valuenow="${n}"><span style="width:${total?100*n/total:0}%"></span></div>`;
function toast(message){$('#toast').textContent=message;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3500);}
function save(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));$('#save-status').textContent='已自动保存 · 当前浏览器';saveFailed=false;}catch{saveFailed=true;$('#save-status').textContent='保存失败 · 请立即导出备份';$('#save-status').classList.add('storage-error');}}
const completed=id=>partRuntime?.descriptors.has(id)?partRuntime.progress(id).complete:Boolean(state.attempts[id]?.history?.length);
const mastered=id=>{const entry=state.partPractice?.[id],wrong=entry?Object.values(entry.parts).filter(p=>p.wrongCount>0):[];if(wrong.length)return wrong.every(p=>p.submitted&&p.correct===true);const a=state.attempts[id];return Boolean(a&&(a.correct===true||a.self===true||a.selfScores?.length===scoreParts(questions.get(id)).length&&a.selfScores.every((v,i)=>v===scoreParts(questions.get(id))[i].points)));};
const countDone=ids=>ids.filter(completed).length;
const returnTopic=q=>Number(partRuntime?.parts(q)?.[0]?.required[0]??q.topic)||null;
function stats(){
  const core=data.questions.filter(q=>q.group==='core'),quiz=data.questions.filter(q=>q.group==='quiz'),cp=data.questions.filter(q=>q.group==='checkpoint'),drills=data.drills.flatMap(g=>g.questions).map(id=>questions.get(id));
  const quizUnits=partRuntime.collectionProgress(quiz.map(q=>q.id)),writtenUnits=partRuntime.collectionProgress(data.writtenCollections.filter(g=>g.featured).flatMap(g=>g.questions));
  const read=Object.values(state.read).filter(Boolean).length,doneCore=core.filter(q=>completed(q.id)).length,doneQuiz=quiz.filter(q=>completed(q.id)).length,exams=data.exams.filter(e=>state.exams[e.id]?.submitted).length;
  $('#stats').innerHTML=[[`${read} / 61`,'知识点已读',read,61],[`${doneCore} / 183`,'配套选择题',doneCore,183],[`${cp.filter(q=>completed(q.id)).length} / 300`,'每课 Checkpoint',cp.filter(q=>completed(q.id)).length,300],[`${quizUnits.done} / ${quizUnits.total}`,'Quiz 原题小问',quizUnits.done,quizUnits.total],[`${countDone(drills.map(q=>q.id))} / ${drills.length}`,'专项练习',countDone(drills.map(q=>q.id)),drills.length],[`${countDone(data.homeworks.flatMap(h=>h.questions))} / ${data.homeworks.flatMap(h=>h.questions).length}`,'作业改编选择',countDone(data.homeworks.flatMap(h=>h.questions)),data.homeworks.flatMap(h=>h.questions).length],[`${writtenUnits.done} / ${writtenUnits.total}`,'问答突破小问',writtenUnits.done,writtenUnits.total],[`${exams} / ${data.exams.length}`,'试卷练习完成',exams,data.exams.length]].map(([n,t,a,b])=>`<div class="stat"><strong>${n}</strong><small>${t}</small>${progress(a,b)}</div>`).join('');
  $('#mistake-count').textContent=data.questions.filter(q=>isMistake(q.id)).length;
}
function mistakeEntries(){return evidenceEntries(evidence,data.questions.filter(q=>isMistake(q.id)).map(q=>{const a=state.attempts[q.id];return {id:q.id,q,topicIds:q.topicIds??(q.topic?[q.topic]:[]),wrongCount:Math.max(a.wrongCount??0,a.history.filter(h=>h.correct===false||h.wasWrong).length,1),pending:!mastered(q.id)}; })).map(e=>{
 const a=state.attempts[e.id],d=partRuntime?.descriptors.get(e.id),entry=state.partPractice?.[e.id],counts=d&&entry?Object.fromEntries(d.parts.map(p=>[p.index,entry.parts[p.id]?.wrongCount??0])):a.partWrongCounts,detail=subpartMistakeEvidence(evidence,e.id,counts);return detail?{...e,...detail}:e;
 });}
document.addEventListener('sentence-mistake-open',event=>{const id=event.detail;if(!data||!questions.has(id)||!isMistake(id))return;state.mistakeSession={ids:[id],index:0,done:{},prepared:{}};delete state.selected.mistakes;prepareMistake();navigate('mistakes');});
function markWrittenWrong(a,part=null){recordWrittenMistake(a,part);}
function isMistake(id){const a=state.attempts[id];return Boolean(a?.everNeedsReview||a?.history?.some(h=>h.correct===false)||a?.self===false||a?.selfScores?.some((v,i)=>v!==null&&v<scoreParts(questions.get(id))[i].points));}
function questionAccess(q){return partRuntime?partRuntime.access(q):accessState(state.read,requiredTopics(evidence,[q.id],q.topicIds??(q.topic?[q.topic]:[])));}
function collectionAccess(g){return partRuntime.collectionAccess(g.questions);}
function paperDone(e){return partRuntime.collectionProgress(e.questions).done;}
function paperTotal(e){return partRuntime.collectionProgress(e.questions).total;}
function paperNavigation(){
 const e=data.exams.find(e=>e.id===state.selected.exam);if(state.view!=='exam'||!e)return '';
 const ex=state.exams[e.id],g=collectionAccess(e),pos=state.positions[`exam-${e.id}`]??0;
 return `<section class="paper-question-nav"><h3>本卷题目 · 练习模式</h3><p class="paper-progress">${esc(unlockLabel(g))}<br>已提交 ${paperDone(e)}/${paperTotal(e)} 小题</p>${e.questions.map((id,i)=>{const q=questions.get(id),a=questionAccess(q),name=i<20?'A'+(i+1):'B'+(i-19);return `<button class="paper-question-link ${pos===i?'active':''} ${a.unlocked?'':'locked'}" data-paper-pos="${i}" aria-label="${name} ${a.unlocked?q.label:'未解锁'}"><b>${name}</b><span class="q-title">${esc(q.label)}</span><span class="q-state">${a.unlocked?ex?.results?.[id]?.submitted?'✓':ex?.drafts?.[id]?.some(Boolean)?'✎':'○':'🔒'}</span></button>`;}).join('')}</section>`;
}
function practiceLink(mode,g,label=g.title){
 const active=state.view===mode&&state.selected[mode]===g.id,total=g.questions.length,done=mode==='exam'?g.questions.filter(id=>isAnswered(questions.get(id),state.exams[g.id]?.drafts?.[id]??[])).length:countDone(g.questions);
 const gate=collectionAccess(g);return `<button class="practice-link ${active?'active':''}" data-quick-mode="${mode}" data-quick-group="${g.id}" ${active?'aria-current="page"':''}><span>${esc(label)}</span><small>${esc(unlockLabel(gate))}<br>已答 ${partRuntime.collectionProgress(g.questions).done}/${partRuntime.collectionProgress(g.questions).total} 小题</small></button>`;
}
function lessonQuizLinks(lesson){
 const matched=data.lessonQuizzes.filter(g=>g.lesson===lesson),whole=data.quizzes.filter(g=>g.scope.afterLesson===lesson);
 if(!matched.length&&!whole.length)return '';
 return `<div class="lesson-quiz-links"><p class="help">Quiz 按本课考点归类 · 与整份 Quiz 共用作答记录</p>${matched.map(g=>practiceLink('quiz',g,`Quiz ${g.quiz} · 本课 ${g.questions.length} 题`)).join('')}${whole.map(g=>practiceLink('quiz',g,`Quiz ${g.id} · 完整 ${g.questions.length} 题`)).join('')}</div>`;
}
function quizScopeNote(g){
 const source=data.quizzes.find(q=>q.id===(g.quiz??g.id)),scope=source.scope;
 return `<p class="quiz-scope">${g.quiz?`本组为 Lecture ${g.lesson===11?'补充':g.lesson} 的关联题 · `:''}整份 Quiz ${source.id} 按考点关联：${esc(scope.label)}。归类依据为题目与现有课件内容。</p>${g.quiz?`<button class="small-button" data-quick-mode="quiz" data-quick-group="${source.id}">打开整份 Quiz ${source.id} · ${source.questions.length} 题</button>`:''}`;
}
function directory(query=''){
 const needle=query.trim().toLowerCase();
 if(needle){
  const hits=[],seen=new Set();
  for(const t of data.topics)if(`${t.title} ${Object.values(evidence.sentences).filter(s=>s.topic===t.id).map(s=>s.text).join(' ')} ${t.reference}`.toLowerCase().includes(needle))hits.push(`<button class="search-hit" data-topic="${t.id}">知识点 ${String(t.id).padStart(2,'0')} · ${esc(t.title)}</button>`);
  for(const mode of ['checkpoint','quiz','homework','drill','written'])for(const g of groups(mode))for(const id of g.questions){const q=questions.get(id);if(!seen.has(mode+id)&&`${q.label} ${q.context??''} ${q.prompt} ${(q.subparts??[]).map(p=>p.prompt).join(' ')} ${Object.values(q.choices??{}).join(' ')}`.toLowerCase().includes(needle))(seen.add(mode+id),hits.push(`<button class="search-hit" data-practice-question="${id}" data-practice-mode="${mode}">${esc(q.label)} · ${esc(q.prompt.slice(0,80))}</button>`));}
  for(const p of data.pages)if(p.text.toLowerCase().includes(needle))hits.push(`<button class="search-hit" data-page="${p.number}">讲义第 ${p.number} 页 · ${esc(p.text.replace(/\s+/g,' ').slice(90,165))}</button>`);
  $('#directory').innerHTML=`<p class="help">${hits.length} 个匹配结果</p>${hits.slice(0,100).join('')||'<p>没有找到，试试英文术语。</p>'}`;return;
 }
 const opened=new Set([...$('#directory').querySelectorAll('details[data-practice-open][open]')].map(el=>el.dataset.practiceOpen));
 const section=(mode,title,body)=>`<details class="lesson-group practice-group" data-practice-open="${mode}" ${state.view===mode||opened.has(mode)?'open':''}><summary>${title}</summary>${body}</details>`;
 const practiceDirectory=paperNavigation()+`<button class="checkpoint-link" data-view="guide">最新考纲 · 2 页 Cheatsheet</button><div class="practice-heading">练习快捷入口</div>`+
 section('quiz','Quiz 1–5 · 选择练习',data.quizzes.map(g=>practiceLink('quiz',g,`Quiz ${g.id}`)).join(''))+
 section('homework','HW1–5 · 作业考点选择题',data.homeworks.map(g=>practiceLink('homework',g,`HW${g.id} · 20 道改编题`)).join(''))+
 section('drill','专项选择题',data.drills.map(g=>practiceLink('drill',g)).join(''))+
 section('written','问答题突破',data.writtenCollections.filter(g=>g.featured).map(g=>practiceLink('written',g,`${String(g.number).padStart(2,'0')} · ${g.chinese} · ${g.questions.length} 题`)).join('')+`<details class="practice-archive" ${state.view==='written'&&data.writtenCollections.find(g=>g.id===state.selected.written)?.featured===false?'open':''}><summary>原有问答与作业练习</summary>${data.writtenCollections.filter(g=>!g.featured).map(g=>practiceLink('written',g)).join('')}</details>`)+
 section('exam','样卷 · 20 选择 + 9 问答',data.exams.map((g,i)=>practiceLink('exam',g,`模拟卷 ${String(i+1).padStart(2,'0')}`)).join(''));
 const lectureDirectory=`<div class="practice-heading">Lecture 1–10 · 知识点与 Checkpoint</div>`+data.lessons.map(l=>{
  const ts=data.topics.filter(t=>t.lesson===l.id),n=ts.filter(t=>state.read[t.id]).length,cp=data.checkpoints.find(c=>c.id===l.id),done=cp?countDone(cp.questions):0;
  const quizActive=state.view==='quiz'&&(data.lessonQuizzes.find(g=>g.id===state.selected.quiz)?.lesson===l.id||data.quizzes.find(g=>g.id===state.selected.quiz)?.scope?.afterLesson===l.id);
  const inCheckpoint=state.view==='checkpoint'&&data.checkpoints.some(c=>c.id===state.selected.checkpoint),active=inCheckpoint&&state.selected.checkpoint===l.id,open=quizActive||(inCheckpoint?active:state.view==='study'&&ts.some(t=>t.id===state.topic));
  return `<details class="lesson-group" data-lesson="${l.id}" ${open?'open':''}><summary>${l.id===11?'补充':`Lecture ${String(l.id).padStart(2,'0')}`} · ${esc(l.title)}<span class="lesson-progress">已读 ${n}/${ts.length}${cp?` · 测验 ${done}/${cp.questions.length}`:''}</span></summary>${ts.map(t=>`<button class="topic-link ${state.view==='study'&&t.id===state.topic?'active':''}" data-topic="${t.id}"><span>${String(t.id).padStart(2,'0')}</span><span class="topic-name">${esc(t.title)}</span><span class="tick">${state.read[t.id]?'✓':''}</span>${topicWrong(t.id)?`<span class="wrong-badge">错 ${topicWrong(t.id)} 次</span>`:''}</button>`).join('')}${cp?`<button class="checkpoint-link ${active?'active':''}" data-coverage-checkpoint="${cp.id}" ${active?'aria-current="page"':''} aria-label="Lecture ${l.id} Checkpoint Quiz，已答 ${done}/${cp.questions.length} 题"><span>Checkpoint Quiz</span><span class="checkpoint-progress">${done}/${cp.questions.length} 题</span></button>`:''}${lessonQuizLinks(l.id)}</details>`;
 }).join('');
 $('#directory').innerHTML=lectureDirectory+practiceDirectory;
}
function openPracticeQuestion(mode,id){
 let g=groups(mode).find(g=>g.questions.includes(id));
 if(!g){g=data.writtenCollections.find(g=>g.questions.includes(id));mode='written';}
 if(!g)return;
 const prefix=mode==='checkpoint'?'checkpoint-v2':mode==='homework'?'homework-choice-v1':mode==='drill'?'drill-choice-v1':mode;
 state.selected[mode]=g.id;state.positions[`${prefix}-${g.id}`]=g.questions.indexOf(id);navigate(mode);
}
function navigate(mode,scroll=true){state.view=mode;save();render();if(scroll)view.scrollIntoView({behavior:'instant',block:'start'});}
function render(){
  sequence=null;stats();directory($('#search').value);
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===state.view)));
  if(state.view==='study')study();
  else if(['checkpoint','quiz','drill','homework','written'].includes(state.view))collection(state.view);
  else if(state.view==='exam')examView();
  else if(state.view==='mistakes')mistakes();
  else if(state.view==='bookmarks')bookmarks();
  else if(state.view==='coverage')coverageView();
  else if(state.view==='guide')guideView();
  else reader();
  view.setAttribute('aria-busy','false');
}
function note(key){return `<div class="notebook"><label for="note-${key}">我的笔记 · 自动保存</label><textarea id="note-${key}" data-note="${key}" placeholder="记下易错点、推导或复习问题…">${esc(state.notes[key]??'')}</textarea></div>`;}
function study(){
  const t=data.topics[state.topic-1],l=data.lessons[t.lesson-1],src=data.sources?.find(s=>s.lesson===t.lesson);
  view.innerHTML=`<article class="topic-card"><header class="topic-header"><div class="eyebrow">${t.lesson===11?'QUIZ 补充':`LECTURE ${t.lesson}`} · 知识点 ${String(t.id).padStart(2,'0')}</div><h2>${esc(t.title)}</h2><p class="help">讲义标注：${esc(t.reference)} · 复习讲义物理页 ${t.page}${t.sourceRange?`<br>本次原课件：${src?.format==='pptx'?'幻灯片':'物理页'} ${t.sourceRange[0]}–${t.sourceRange[1]}`:''}</p><div class="topic-actions"><button data-action="bookmark">${state.bookmarks[t.id]?'★ 已标记':'☆ 标记知识点'}</button><button data-page="${t.page}">打开原文</button>${src?`<a class="file-button" target="_blank" rel="noopener" href="./${esc(src.path)}${src.format==='pdf'?`#page=${t.sourcePage??1}`:''}">原课件 ${src.format.toUpperCase()}${src.lesson===3?' · Spring 2026':''}</a>`:''}</div></header><div class="topic-body">${readingImpactMarkup(readingImpact(state.read,t.id,readingTargets),{topic:t.id,alreadyRead:state.read[t.id]===true})}${t.sourceNotice?`<p class="review-note">${esc(t.sourceNotice)}</p>`:''}<div class="section-heading"><h3>核心原理与图解</h3><span class="help">正文说明公式与适用条件；课件图可点击放大</span></div><div class="native-notes">${notesMarkup(evidence,t.id,mistakeEntries())}</div><details class="source-notes"><summary>查看原图、完整公式与课件插图</summary>${figures(t.images,t.title+' · 核心笔记')}</details>${data.illustrations?.[t.lesson]?`<details class="lesson-illustrations"><summary>展开本课图解增强补充（${data.illustrations[t.lesson].length} 页）</summary>${figures(data.illustrations[t.lesson].map(p=>`pages/${String(p).padStart(3,'0')}.jpeg`),'本课图解增强补充')}</details>`:''}<div class="review-note">先理解原理和图解，再独立完成下面三道题。提交前不显示答案。</div><h3>Check your understanding</h3>${t.questions.map(id=>questionHTML(questions.get(id))).join('')}${data.topics.filter(x=>x.lesson===t.lesson).at(-1)?.id===t.id?`<section class="lesson-quiz-review"><h3>本课之后 · Quiz 原题练习</h3>${lessonQuizLinks(t.lesson)}</section>`:''}${note('topic-'+t.id)}</div><footer class="topic-footer"><button data-action="read" class="${state.read[t.id]?'':'primary'}">${state.read[t.id]?'✓ 已读，可取消':'标记本知识点已读'}</button><div class="right"><button data-topic="${Math.max(1,t.id-1)}" ${t.id===1?'disabled':''}>上一点</button><button data-action="read-next" class="primary">${t.id===61?'完成 · 每课测验':'已读，下一点 →'}</button></div></footer></article>`;
}
function promptHTML(q){
  const prompt=q.kind==='written'?(q.context??q.prompt):q.prompt;
  const source=q.images.length?(q.hasFigure?figures(q.images,prompt):`<details class="source-question"><summary>查看原题完整图表与数学排版</summary>${figures(q.images,prompt)}</details>`):'';
  return `<p class="question-prompt" lang="en">${esc(prompt)}</p>${source}`;
}
function questionHTML(q, exam=null){
  if(hasSubparts(q))return `<section class="question" data-question="${q.id}"><div class="question-title"><h3>${esc(q.label)}</h3><a href="./${esc(q.source??'review.pdf')}#page=${q.page}" target="_blank" rel="noopener">原文 p.${q.page}</a></div>${q.kind==='fields'&&q.hasFigure&&questionAccess(q).unlocked?figures(q.images,q.label+' · 题目图表'):''}${partRuntime.markup(q.id,{onlyWrong:state.view==='mistakes'})}</section>`;
  const gate=questionAccess(q);if(!gate.unlocked)return lockMarkup(gate,data.topics,{title:q.label+' · 尚未解锁',preview:q.context??q.prompt});
  const ex=exam?state.exams[exam.id]:null,a=(exam?ex?.results?.[q.id]:null)??state.attempts[q.id]??{},submitted=exam?Boolean(ex?.results?.[q.id]?.submitted):Boolean(a.submitted),draft=exam?(ex?.drafts[q.id]??[]):(a.draft??[]);
  const type=isBooleanChoice(q)?'判断题 · 选择 True 或 False':q.kind==='choice'?(q.multiple||q.answer.length>1?'多选 · 全选正确才得分':'单选'):q.kind==='fields'?(q.fieldChoices?'分项选择题 · 每小问单选':q.answer.every((_,i)=>isBooleanField(q,i))?'判断题 · 每小题选择 True 或 False':q.answer.some((_,i)=>isBooleanField(q,i))?'填空与判断 · 按原题编号作答':'填空 · 按原题编号填写'):'书面作答 · 提交后自评';
  let input;
  if(q.kind==='choice'){
    const multi=q.multiple||q.answer.length>1;
    input=`<fieldset class="choice-fieldset"><legend class="visually-hidden">${esc(q.label)} · ${type}</legend><div class="choice-grid readable-options ${isBooleanChoice(q)?'boolean-options':''}">${Object.keys(q.choices).map(k=>`<label class="option ${draft.includes(k)?'chosen':''} ${submitted&&q.answer.includes(k)?'correct':''} ${submitted&&draft.includes(k)&&!q.answer.includes(k)?'incorrect':''}"><input type="${multi?'checkbox':'radio'}" name="${q.id}" value="${k}" data-q="${q.id}" ${draft.includes(k)?'checked':''} ${submitted?'disabled':''}>${isBooleanChoice(q)?'':`<b>${k}</b>`}<span class="option-text">${esc(q.choices[k])}</span></label>`).join('')}</div></fieldset>`;
  }else if(q.kind==='fields')input=`<p class="help">按原题编号选择答案。每个小问独立单选，判断题选择 True 或 False。</p>${fieldsMarkup(q,draft,submitted)}`;
  else input=writtenMarkup(q,draft,{prefix:`write-${q.id}`,attrs:i=>`data-q="${q.id}" data-field="${i}"`,readonly:submitted});
  return `<section class="question" data-question="${q.id}"><div class="question-title"><h3>${esc(q.label)}</h3><a href="./${esc(q.source??'review.pdf')}#page=${q.page}" target="_blank" rel="noopener">${q.source==='final-study-guide.pdf'?'题型依据':q.origin==='written-knowledge'?'参考知识点':q.origin==='homework-exam-choice'||q.origin==='homework-exam-written'?'作业考点来源':q.group==='homework'?'作业原题':q.group==='checkpoint'||q.origin==='independent-advanced'?'参考知识点':'原文'} p.${q.page}</a></div><p class="help">${type}${q.points?` · ${q.points} 分`:''}</p>${q.group==='checkpoint'||q.origin==='independent-advanced'?`<p class="help">考点：§${q.topic} ${esc(q.reference.topicTitle)} · <a href="./${esc(q.reference.path)}${q.reference.path.endsWith('.pdf')?'#page='+q.reference.pageRange[0]:''}" target="_blank" rel="noopener">原课件 ${q.reference.path.endsWith('.pptx')?'幻灯片':'p.'}${q.reference.pageRange.join('–')}</a></p>`:''}${promptHTML(q)}${input}<div class="question-actions"><button class="${submitted?'':'primary'}" ${exam?'data-paper-submit':'data-submit'}="${q.id}">${submitted?'重新作答':'提交本题'}</button><span class="help">${submitted?'记录已保存':'提交后才显示解析'}</span></div>${submitted?feedback(q,a,Boolean(exam)):''}</section>`;
}
function feedback(q,a,inExam){
  const correct=q.kind==='written'?a.self:a.correct;
  const title=q.kind==='written'?'已提交 · 对照参考解自评':correct?'回答正确':'本次回答有误';
  return `<div class="answer-feedback ${correct===false?'wrong':''}" role="status"><strong>${title}</strong>${q.kind!=='written'?`<p>参考答案：${q.kind==='choice'?q.answer.join('、'):q.answer.map((x,i)=>`(${i+1}) ${esc(x)}`).join('；')}</p>`:''}${q.solutionImages?figures(q.solutionImages,q.label+' · 参考解'):''}<p class="source-answer">${esc(q.rationale)}</p>${['independent-advanced','current-independent','current-recompiled','homework-exam-written','written-knowledge'].includes(q.origin)&&q.subparts?.some(p=>p.solution)?`<div class="part-solutions" lang="en">${q.subparts.map(p=>`<section><h4>(${esc(p.id)}) Reference solution</h4><p>${esc(p.solution)}</p></section>`).join('')}</div>`:''}${optionAnalysisMarkup(optionBank,q.id,{submitted:true})}${explanationLinks(evidence,q.id)}${q.quiz===1&&[1,3,9,10,11,12].some(n=>q.id===`quiz-1-${n}`)?'<p class="help">计算口径可结合讲义第 292–293 页复核。</p>':''}${q.quiz===4?'<p class="help">相关计算口径和显存假设见讲义第 294、297 页。</p>':''}${q.kind==='written'?(inExam?`<p>按各小问标注的满分自评；留空表示尚未评分。</p><div class="score-fields">${scoreParts(q).map((p,i)=>`<label>(${esc(p.id)}) / ${p.points}<input type="number" min="0" max="${p.points}" step="0.5" data-score="${q.id}" data-field="${i}" value="${a.selfScores?.[i]??''}"></label>`).join('')}</div>`:`${q.subparts?.length>1?`<div class="part-assessment">${q.subparts.map((p,i)=>`<div><span>(${esc(p.id)}) 自评</span><button class="small-button ${a.partSelf?.[i]===true?'bookmark-active':''}" data-self-part="${q.id}" data-part="${i}" data-value="true">已掌握</button><button class="small-button ${a.partSelf?.[i]===false?'bookmark-active':''}" data-self-part="${q.id}" data-part="${i}" data-value="false">需要再练</button></div>`).join('')}</div>`:''}<div class="question-actions"><button data-self="${q.id}" data-value="true" ${a.self===true?'class="bookmark-active"':''}>${a.self===true?'✓ ':''}已掌握</button><button data-self="${q.id}" data-value="false" ${a.self===false?'class="bookmark-active"':''}>${a.self===false?'✓ ':''}需要再练</button></div>`):''}<small>${q.origin==='homework-exam-choice'?'根据作业考点独立改编的考试型选择题。':q.origin==='written-knowledge'?'根据课程原理独立编写的知识点问答练习。':q.origin==='homework-exam-written'?'根据作业考点独立编写的考试型问答题。':q.group==='homework'?'依据原作业独立整理的复习参考；实验题按核对要点自评，实际结果须由实验获得。':q.origin==='current-recompiled'?'按新结构重编的练习题，分值以当前页面为准；参考解保留原题依据。':q.origin==='current-independent'||q.group==='checkpoint'||q.origin==='independent-advanced'?'独立编写的练习，非官方试题；解析依据本课原理与题中假设。':'答案来自你提供的复习 PDF。'}${a.history?.length?`已作答 ${a.history.length} 次。`:''}</small></div>`;
}
function groups(mode){
  if(mode==='written')return data.writtenCollections;
  if(mode==='homework')return data.homeworks;
  if(mode==='quiz')return [...data.quizzes,...data.lessonQuizzes];
  if(mode==='drill')return data.drills;
  return data.checkpoints;
}
function homeworkSummary(g){return g.summaries?.length?`<details class="homework-summary"><summary>作业考点总结 · 中英对照</summary>${g.summaries.map(s=>`<section><h4>${esc(s.title)}</h4><p lang="en">${esc(s.english)}</p><p class="note-translation" lang="zh-CN">${esc(s.chinese)}</p><div>${s.topics.map(id=>`<button class="small-button" data-topic="${id}">§${id} ${esc(data.topics[id-1].title)}</button>`).join(' ')}</div></section>`).join('')}</details>`:'';}
function collection(mode){
 const all=groups(mode),g=all.find(g=>g.id===state.selected[mode]);if(g){sequenceView(mode,g);return;}
 const titles={checkpoint:'每课 Checkpoint Quiz',quiz:'Quiz 1–5 · 选择练习',drill:'专项选择题训练',homework:'HW1–5 · 作业考点改编',written:'问答题突破 · 计算、推导与设计'};
 const descriptions={checkpoint:'Lecture 1–10 各 30 道高难度选择题，共 300 道。包含单选、多选和计算；提交后显示解析并记录错题。',quiz:'保留五份 Quiz 的全部 122 道题和答案。原数值、排序小问也提供选项，每小问单选；提交后查看解析。',drill:'Lecture 1–10 各 6 道专项选择题，共 60 道。覆盖计算与概念判断；综合问答在“问答题突破”中练习。',homework:'从五次作业的 19 个大题提炼考试考点，各编 20 道选择题，共 100 道。先看考点总结，再做数值计算、机制判断和错误诊断；逐题提交后显示解析。',written:'按 20 个知识点归纳答题方法，包含 90 道重点问答题、270 个独立作答小问。每个单元先讲原理、四步答法、英文框架、得分检查和易错点，再用不同情境练习；提交后逐小问查看参考解与自评。原有逐项练习保留在下方。'};
 const card=g=>{const ts=mode==='checkpoint'?data.topics.filter(t=>t.lesson===g.id):[],read=ts.filter(t=>state.read[t.id]).length,n=partRuntime.collectionProgress(g.questions).done,unitTotal=partRuntime.collectionProgress(g.questions).total;return `<section class="lesson-card"><h3>${esc(g.title)}</h3>${mode==='checkpoint'?`<p>知识点已读 ${read}/${ts.length}</p>`:''}${g.chinese?`<p class="unit-chinese">${esc(g.chinese)}</p><p>原理 · 四步答法 · 英文框架 · 得分检查</p>`:''}<p class="unlock-progress">${esc(unlockLabel(collectionAccess(g)))}</p>${g.scope?`<p class="${collectionAccess(g).unlocked?'':'locked-description'}">按题目考点关联：${esc(g.scope.label)}</p>`:''}${g.summaries?`<p class="${collectionAccess(g).unlocked?'':'locked-description'}">${g.summaries.map(s=>esc(s.title)).join(' · ')}</p>`:''}<p>${g.questions.length} 道题 · 已提交 ${n}/${unitTotal} 小问 · 已掌握 ${g.questions.filter(mastered).length}</p>${progress(n,unitTotal)}<button data-group="${g.id}" class="primary">${n?'继续练习':'开始练习'}</button>${mode==='checkpoint'&&ts.length?`<button data-topic="${ts[0].id}">复习本课</button>`:''}</section>`;};
 view.innerHTML=`<article class="list-card"><h2>${titles[mode]}</h2><p class="tab-description">${descriptions[mode]}</p><div class="lesson-grid">${(mode==='written'?all.filter(g=>g.featured):mode==='quiz'?data.quizzes:all).map(card).join('')}</div>${mode==='written'?`<details class="written-archive"><summary>原有问答与作业练习 · ${all.filter(g=>!g.featured).reduce((n,g)=>n+g.questions.length,0)} 题</summary><div class="lesson-grid">${all.filter(g=>!g.featured).map(card).join('')}</div></details>`:''}</article>`;
}
function sequenceView(mode,g,coreLesson=false){
  const key=coreLesson?`core-lesson-${g.id}`:`${mode==='checkpoint'?'checkpoint-v2':mode==='homework'?'homework-choice-v1':mode==='drill'?'drill-choice-v1':mode}-${g.id}`,pos=Math.min(state.positions[key]??0,g.questions.length-1),q=questions.get(g.questions[pos]);
  sequence={mode,g,key,pos,coreLesson};
  view.innerHTML=`<article class="topic-card"><header class="sequence-head"><button data-action="group-back" class="small-button">← 测验列表</button><h2>${esc(g.title)}</h2><p class="help">已提交 ${partRuntime.collectionProgress(g.questions).done} / ${partRuntime.collectionProgress(g.questions).total} 小题 · 各小问提交后显示解析${coreLesson?' · 本课配套选择题':''}</p>${progress(partRuntime.collectionProgress(g.questions).done,partRuntime.collectionProgress(g.questions).total)}${mode==='homework'?homeworkSummary(g):''}<p class="unlock-progress">${esc(unlockLabel(collectionAccess(g)))}</p>${mode==='written'&&g.core?answerMethodMarkup(g,evidence,mistakeEntries(),{open:methodOpen.get(g.id)??true}):''}${mode==='quiz'?quizScopeNote(g):''}<div class="question-dots">${g.questions.map((id,i)=>`<button data-pos="${i}" class="${i===pos?'current':''} ${completed(id)?'done':''} ${questionAccess(questions.get(id)).unlocked?'':'locked'}" aria-label="第 ${i+1} 题${completed(id)?'，已提交':''}">${i+1}</button>`).join('')}</div></header><div class="sequence-body" ${mode==='written'?'id="written-practice"':''}>${questionHTML(q)}<footer class="sequence-footer"><button data-pos="${pos-1}" ${pos===0?'disabled':''}>上一题</button>${returnTopic(q)?`<button data-topic="${returnTopic(q)}">回读知识点 ${String(returnTopic(q)).padStart(2,'0')}</button>`:''}<button data-pos="${pos+1}" ${pos===g.questions.length-1?'disabled':''}>下一题 →</button></footer></div></article>`;
}
function examBanner(e,score){const limits=examLimits(e,questions);return `<strong>${score.total} / 100</strong><span class="result-line">自动判分 ${score.auto}/${limits.auto} · 自评 ${score.self}/${limits.self} · 简答题评分 ${score.graded}/${limits.written}${score.complete?'':'（总分尚未评完）'}</span>`;}
function examView(){
 const e=data.exams.find(e=>e.id===state.selected.exam);
 if(!e){view.innerHTML=`<article class="list-card"><h2>模拟卷 · 逐题练习</h2><p>每套 20 道选择题与 9 道问答题。可随时选做已解锁题；未解锁题需先完成对应知识点。逐题提交后查看解析。</p><div class="lesson-grid">${data.exams.map(e=>{const g=collectionAccess(e),n=paperDone(e);return `<section class="lesson-card"><h3>${esc(e.title)}</h3><p class="unlock-progress">${esc(unlockLabel(g))}</p><p class="${g.unlocked?'':'locked-description'}">20 道选择题占 40 分，9 道问答题占 60 分；每小问独立输入与自评。</p><p>已提交 ${n}/${paperTotal(e)} 小题</p>${progress(n,paperTotal(e))}<button data-exam="${e.id}" class="primary">查看题目与进度</button></section>`;}).join('')}</div></article>`;return;}
 const ex=state.exams[e.id]??={drafts:{},results:{},submitted:false,startedAt:null,deadline:null};ex.results??={};
 const n=e.questions.length,key=`exam-${e.id}`,pos=Math.min(state.positions[key]??0,n-1),q=questions.get(e.questions[pos]),g=collectionAccess(e),done=paperDone(e),score=paperPracticeScore(e,state,questions);
 sequence={mode:'exam',g:e,key,pos};
 view.innerHTML=`<article class="topic-card"><header class="sequence-head"><button data-action="exam-back" class="small-button">← 试卷列表</button><h2>${esc(e.title)} · 练习模式</h2><div class="practice-progress-summary"><span>${esc(unlockLabel(g))}</span><span id="exam-answered">已提交 ${done}/${paperTotal(e)} 小题</span></div><div id="exam-progress">${progress(done,paperTotal(e))}</div><div class="score-banner">${examBanner(e,score)}</div><p class="help">左侧可直接选题；提交本题后显示解析。旧作答和评分记录持续保留。</p><div class="question-dots">${e.questions.map((id,i)=>`<button data-pos="${i}" class="${i===pos?'current':''} ${ex.results[id]?.submitted?'done':''} ${questionAccess(questions.get(id)).unlocked?'':'locked'}" aria-label="${i<20?'A'+(i+1):'B'+(i-19)}">${questionAccess(questions.get(id)).unlocked?'':'🔒'}${i<20?'A'+(i+1):'B'+(i-19)}</button>`).join('')}</div></header><div class="sequence-body">${questionHTML(q,e)}<footer class="sequence-footer"><button data-pos="${pos-1}" ${pos===0?'disabled':''}>上一题</button><span>${pos+1}/${n}</span><button data-pos="${pos+1}" ${pos===n-1?'disabled':''}>下一题</button></footer></div></article>`;
}
function mistakes(){
  if(state.mistakeSession){mistakePractice();return;}
  const list=data.questions.filter(q=>isMistake(q.id)),open=state.selected.mistakes;
  if(open&&list[open-1]){const q=list[open-1];view.innerHTML=`<article class="list-card"><button data-action="mistakes-back">← 错题列表</button><h2>错题再练</h2>${questionHTML(q)}${q.topic?`<button data-topic="${q.topic}">回读相关知识点</button>`:''}</article>`;return;}
  view.innerHTML=`${summaryMarkup(mistakeEntries(),data.topics)}<article class="list-card"><h2>错题记录</h2><p class="help">保留做错过的题，订正后仍可回看。书面题标记“需要再练”或大题未满分也会收录。</p>${list.length?list.map((q,i)=>{const a=state.attempts[q.id],fixed=mastered(q.id);return `<div class="list-row"><div><b>${esc(q.label)}</b><p>${esc(q.prompt.slice(0,170))}</p><span class="${fixed?'status-fixed':'status-wrong'}">${fixed?'✓ 已订正 / 已掌握':'需要再练'}</span><small> · 累计错 ${Math.max(a.wrongCount??0,1)} 次 · ${esc((q.topicIds??[]).map(id=>`§${id} ${data.topics[id-1].title}`).join('；'))}</small><details class="history"><summary>作答记录 (${a.history.length})</summary><ul>${a.history.map(h=>`<li>${esc(new Date(h.at).toLocaleString('zh-CN'))} · ${h.correct===null?'书面作答':h.correct?'正确':'有误'} · ${esc((q.kind==='written'?writtenDisplay(q,h.answer):h.answer.join(' / ')).slice(0,150))}</li>`).join('')}</ul></details></div><button data-mistake="${i+1}">重新练习</button></div>`;}).join(''):'<div class="empty">目前没有错题。先做一组题，提交后会自动整理到这里。</div>'}</article>`;
}
function topicWrong(id){return mistakeEntries().filter(e=>e.topicIds.some(t=>String(t)===String(id))).reduce((n,e)=>n+(e.topicWrongCounts?.[id]??e.wrongCount),0);}
function startMistakes(){
  const scope=$('#mistake-scope')?.value??'pending',topic=$('#mistake-topic')?.value??'all',queue=mistakeQueue(mistakeEntries(),{scope,topic});
  if(!queue.length){toast('当前筛选范围没有待刷错题，可选择所有历史错题');return;}
  state.mistakeSession={ids:queue.map(e=>e.id),index:0,done:{},prepared:{}};delete state.selected.mistakes;prepareMistake();save();render();
}
function prepareMistake(){const session=state.mistakeSession,id=session?.ids[session.index];if(id&&!session.done[id]&&!session.prepared?.[id]){const a=state.attempts[id];if(hasSubparts(questions.get(id))){partRuntime.reopenWrong(id);a.submitted=false;}else{a.submitted=false;a.draft=[];}session.prepared??={};session.prepared[id]=true;}}
function mistakePractice(){
  const session=state.mistakeSession,finished=session.index>=session.ids.length,done=Object.keys(session.done).length;
  if(finished){const fixed=session.ids.filter(mastered).length;view.innerHTML=`<section class="mistake-session"><h2>本轮错题重刷完成</h2><p>本轮提交 ${done}/${session.ids.length} 道 · 当前掌握 ${fixed} 道 · 仍需巩固 ${session.ids.length-fixed} 道。</p><button data-mistake-exit class="primary">返回总结与错题列表</button></section>${summaryMarkup(mistakeEntries(),data.topics)}`;return;}
  const q=questions.get(session.ids[session.index]);
  view.innerHTML=`<article class="mistake-session"><h2>只刷错题 · ${session.index+1}/${session.ids.length}</h2><p class="help">本轮已提交 ${done} 道。先独立作答，再查看解析；重刷顺序优先考虑累计错误次数。</p><progress value="${done}" max="${session.ids.length}" aria-label="本轮错题重刷进度"></progress><div class="session-nav"><button data-mistake-exit>退出重刷，保留记录</button><button data-mistake-step="-1" ${session.index===0?'disabled':''}>上一道错题</button><button data-mistake-step="1" class="primary">${session.index===session.ids.length-1?'结束本轮并总结':'下一道错题 →'}</button></div><p class="review-note">累计错 ${Math.max(state.attempts[q.id].wrongCount??0,1)} 次 · ${(q.topicIds??[]).map(id=>`§${id} ${esc(data.topics[id-1].title)}`).join('；')}<br><small>${esc(q.topicTagSource??'')}</small></p>${questionHTML(q)}<div class="session-nav">${(q.topicIds??[]).map(id=>`<button data-topic="${id}">回读知识点 ${id}</button>`).join('')}<button data-mistake-step="1" class="primary">${session.index===session.ids.length-1?'结束本轮并总结':'下一道错题 →'}</button></div></article>`;
}
function bookmarks(){
  const list=data.topics.filter(t=>state.bookmarks[t.id]||state.notes['topic-'+t.id]);
  view.innerHTML=`<article class="list-card"><h2>我的标记与笔记</h2>${list.length?list.map(t=>`<div class="list-row"><div><b>${state.bookmarks[t.id]?'★ ':''}${String(t.id).padStart(2,'0')} · ${esc(t.title)}</b><p>${esc((state.notes['topic-'+t.id]??'').slice(0,220))}</p></div><button data-topic="${t.id}">继续复习</button></div>`).join(''):'<div class="empty">在知识点页面标记重点或写下笔记，就能在这里找到。</div>'}${Object.entries(state.notes).filter(([k,v])=>k.startsWith('page-')&&v).map(([k,v])=>`<div class="list-row"><div><b>讲义第 ${k.slice(5)} 页笔记</b><p>${esc(v.slice(0,220))}</p></div><button data-page="${k.slice(5)}">查看</button></div>`).join('')}</article>`;
}
function reader(){
  const p=state.page,section=data.sections.find(s=>p>=s.start&&p<=s.end);
  view.innerHTML=`<article class="reader-card"><header class="reader-header"><h2>完整讲义 · 第 ${p} / 309 页</h2><p class="help">${esc(section.title)} · 包含原书全部笔记、图解、题目及答案。本模式按原书原样阅读。</p><div class="reader-jumps">${data.sections.map(s=>`<button data-page="${s.start}">${esc(s.title)}</button>`).join('')}</div><div class="reader-controls"><button data-page="${p-1}" ${p===1?'disabled':''}>上一页</button><label>跳至 <input id="page-number" type="number" min="1" max="309" value="${p}"> 页</label><button data-action="jump-page">前往</button><button data-page="${p+1}" ${p===309?'disabled':''}>下一页</button><a href="./review.pdf#page=${p}" target="_blank" rel="noopener">打开完整 PDF</a></div></header><div class="reader-body">${figures([`pages/${String(p).padStart(3,'0')}.jpeg`],`讲义第 ${p} 页`)}<details><summary>原文文本（用于搜索；公式以图像为准）</summary><pre class="source-answer">${esc(data.pages[p-1].text)}</pre></details>${note('page-'+p)}<div class="sequence-footer"><button data-page="${p-1}" ${p===1?'disabled':''}>上一页</button><button data-page="${p+1}" ${p===309?'disabled':''}>下一页 →</button></div></div></article>`;
}
function persistDraft(target){
  const id=target.dataset.q,q=questions.get(id);if(!q||!questionAccess(q).unlocked)return;
  const card=target.closest('[data-question]');let values;
  if(q.kind==='choice')values=[...card.querySelectorAll('input[data-q]:checked')].map(x=>x.value);
  else if(q.kind==='fields')values=collectFieldValues(q,[...card.querySelectorAll('[data-q]')]);
  else {values=[...card.querySelectorAll('[data-q]')].map(x=>x.value);if(q.kind==='written'){const prior=state.view==='exam'&&sequence?.mode==='exam'?state.exams[sequence.g.id].drafts[id]:state.attempts[id]?.draft;const {legacy}=unpackWritten(q,prior);if(legacy)values.push(legacy);}}
  if(state.view==='exam'&&sequence?.mode==='exam'){
    const ex=state.exams[sequence.g.id];if(ex.results?.[id]?.submitted)return;ex.drafts[id]=values;
    const i=sequence.g.questions.indexOf(id),dot=view.querySelector(`[data-pos="${i}"]`);if(dot){dot.classList.toggle('done',Boolean(isAnswered(q,values)));dot.classList.toggle('drafted',!isAnswered(q,values)&&values.some(Boolean));}
  }else{state.attempts[id]??={history:[]};if(state.attempts[id].submitted)return;state.attempts[id].draft=values;}
  if(state.view==='exam'&&sequence){const e=sequence.g,ex=state.exams[e.id],n=e.questions.filter(id=>isAnswered(questions.get(id),ex.drafts[id]??[])).length;if($('#exam-answered'))$('#exam-answered').textContent=`作答 ${n}/${e.questions.length}`;if($('#exam-progress'))$('#exam-progress').innerHTML=progress(n,paperTotal(e));}
  if(q.kind==='choice'||q.kind==='fields')card.querySelectorAll('.option').forEach(l=>l.classList.toggle('chosen',l.querySelector('input').checked));
  save();directory($('#search').value);
}
view.addEventListener('input',e=>{
  if(partRuntime?.handle(e))return;
  if(e.target.dataset.note){state.notes[e.target.dataset.note]=e.target.value;save();}
  else if(e.target.dataset.q)persistDraft(e.target);
  else if(e.target.dataset.score){
    const id=e.target.dataset.score,a=state.exams[sequence.g.id]?.results?.[id]??state.attempts[id],value=e.target.value===''?null:Number(e.target.value);
    if(!questionAccess(questions.get(id)).unlocked)return;const parts=scoreParts(questions.get(id)),maximum=parts[+e.target.dataset.field]?.points;
    if(!a||!a.submitted||!Number.isFinite(maximum)||value!==null&&(!Number.isFinite(value)||value<0||value>maximum))return;
    a.selfScores??=parts.map(()=>null);a.selfScores[+e.target.dataset.field]=value;if(value!==null&&value<maximum)markWrittenWrong(a,+e.target.dataset.field);a.self=a.selfScores.every((v,i)=>v===parts[i].points);if(state.attempts[id]){state.attempts[id].selfScores=[...a.selfScores];state.attempts[id].self=a.self;state.attempts[id].everNeedsReview ||= a.everNeedsReview;state.attempts[id].wrongCount=a.wrongCount;if(a.partWrongCounts)state.attempts[id].partWrongCounts={...a.partWrongCounts};if(a.history.at(-1)?.wasWrong&&state.attempts[id].history.at(-1)){state.attempts[id].history.at(-1).wasWrong=true;if(a.history.at(-1).wrongParts)state.attempts[id].history.at(-1).wrongParts=[...a.history.at(-1).wrongParts];}}save();stats();directory($('#search').value);
    const score=paperPracticeScore(sequence.g,state,questions),banner=$('.score-banner');if(banner)banner.innerHTML=examBanner(sequence.g,score);
  }
});
view.addEventListener('change',e=>partRuntime?.handle(e));
document.addEventListener('click',e=>{
  if(partRuntime?.handle(e))return;
  const b=e.target.closest('button');if(!b||b.disabled||!data)return;
  if(b.hasAttribute('data-mistake-start')){startMistakes();return;}
  if(b.dataset.weakTopic){state.topic=+b.dataset.weakTopic;navigate('study');return;}
  if(b.dataset.mistakeStep){const session=state.mistakeSession;if(session){session.index=Math.max(0,Math.min(session.ids.length,session.index+Number(b.dataset.mistakeStep)));prepareMistake();save();render();}return;}
  if(b.hasAttribute('data-mistake-exit')){state.mistakeSession=null;delete state.selected.mistakes;save();render();return;}
  if(b.dataset.paperPos!==undefined){const e=data.exams.find(e=>e.id===state.selected.exam);if(e){state.positions[`exam-${e.id}`]=+b.dataset.paperPos;navigate('exam');}return;}
  if(b.dataset.paperSubmit){
   if(sequence?.mode!=='exam')return;const e=sequence.g,ex=state.exams[e.id],q=questions.get(b.dataset.paperSubmit);if(!questionAccess(q).unlocked)return;
   if(ex.results[q.id]?.submitted)reopenPaperQuestion(state,e,q,true);
   else if(!submitPaperQuestion(state,e,q,ex.drafts[q.id]??[],true)){toast('请完整作答本题后再提交');return;}
   save();render();return;
  }
  if(b.dataset.impactRead){state.read[b.dataset.impactRead]=true;save();render();return;}
  if(b.dataset.impactTarget){const target=readingTargets.find(t=>t.key===b.dataset.impactTarget);if(target){state.selected[target.mode]=target.group;navigate(target.mode);}return;}
  if(b.dataset.quickMode){const mode=b.dataset.quickMode;if(!['quiz','homework','drill','written','exam'].includes(mode))return;state.selected[mode]=+b.dataset.quickGroup;navigate(mode);return;}
  if(b.dataset.practiceQuestion){openPracticeQuestion(b.dataset.practiceMode,b.dataset.practiceQuestion);return;}
  if(b.dataset.selfPart){const q=questions.get(b.dataset.selfPart);if(!questionAccess(q).unlocked)return;const a=state.attempts[q.id],i=+b.dataset.part;if(!a?.submitted||!q.subparts?.[i])return;a.partSelf??=q.subparts.map(()=>null);a.partSelf[i]=b.dataset.value==='true';if(!a.partSelf[i])markWrittenWrong(a,i);a.self=a.partSelf.every(v=>v===true)?true:a.partSelf.some(v=>v===false)?false:null;save();renderPreservingSequence();return;}
  if(b.dataset.coverageCheckpoint){state.selected.checkpoint=+b.dataset.coverageCheckpoint;navigate('checkpoint');return;}
  if(b.dataset.explanationSentence){state.topic=+b.dataset.explanationTopic;navigate('study');requestAnimationFrame(()=>focusSentence(b.dataset.explanationSentence));return;}
  if(b.dataset.view){navigate(b.dataset.view);return;}
  if(b.dataset.checkpointQuestion){openPracticeQuestion('checkpoint',b.dataset.checkpointQuestion);return;}
  if(b.dataset.drillQuestion){openPracticeQuestion('drill',b.dataset.drillQuestion);return;}
  if(b.dataset.topic){state.topic=Math.max(1,Math.min(61,+b.dataset.topic));navigate('study');return;}
  if(b.dataset.page){state.page=Math.max(1,Math.min(309,+b.dataset.page));navigate('pdf');return;}
  if(b.dataset.group){state.selected[state.view]=+b.dataset.group;save();render();return;}
  if(b.dataset.coreLesson){const lid=+b.dataset.coreLesson,g={id:lid,title:`Lecture ${lid} · 配套题`,questions:data.topics.filter(t=>t.lesson===lid).flatMap(t=>t.questions)};sequenceView('checkpoint',g,true);return;}
  if(b.dataset.pos!==undefined&&sequence){state.positions[sequence.key]=Math.max(0,Math.min(sequence.g.questions.length-1,+b.dataset.pos));save();if(sequence.coreLesson)sequenceView(sequence.mode,sequence.g,true);else render();view.scrollIntoView({behavior:'instant',block:'start'});return;}
  if(b.dataset.submit){
    const q=questions.get(b.dataset.submit);if(!questionAccess(q).unlocked)return;const a=state.attempts[q.id]??{};
    if(a.submitted){a.submitted=false;a.draft=[];state.attempts[q.id]=a;save();renderPreservingSequence();return;}
    if(!isAnswered(q,a.draft??[])){toast('请完成作答后再提交');return;}
    recordAttempt(state,q,a.draft);if(state.mistakeSession)state.mistakeSession.done[q.id]=true;save();renderPreservingSequence();return;
  }
  if(b.dataset.self){const q=questions.get(b.dataset.self);if(!questionAccess(q).unlocked)return;const a=state.attempts[b.dataset.self];a.self=b.dataset.value==='true';if(q.subparts?.length>1){a.partSelf=q.subparts.map(()=>a.self);if(!a.self)q.subparts.forEach((_,i)=>markWrittenWrong(a,i));}else if(!a.self)markWrittenWrong(a);save();renderPreservingSequence();return;}
  if(b.dataset.homework){state.selected.homework=+b.dataset.homework;navigate('homework');return;}
  if(b.dataset.homeworkQuestion){openPracticeQuestion('homework',b.dataset.homeworkQuestion);return;}
  if(b.dataset.exam){state.selected.exam=+b.dataset.exam;save();render();return;}
  if(b.dataset.mistake){state.selected.mistakes=+b.dataset.mistake;save();render();return;}
  const action=b.dataset.action;
  if(action==='bookmark'){state.bookmarks[state.topic]=!state.bookmarks[state.topic];save();render();}
  else if(action==='read'){state.read[state.topic]=!state.read[state.topic];save();render();}
  else if(action==='read-next'){state.read[state.topic]=true;if(state.topic<61)state.topic++;else state.view='checkpoint';save();render();view.scrollIntoView({behavior:'instant'});}
  else if(action==='group-back'){delete state.selected[state.view];save();render();}
  else if(action==='exam-back'){delete state.selected.exam;save();render();}

  else if(action==='exam-restart'){
    // Preserve past attempts in the mistake history; reset only this paper's draft.
    const e=sequence.g;delete state.exams[e.id];state.positions[`exam-${e.id}`]=0;save();render();
  }
  else if(action==='mistakes-back'){delete state.selected.mistakes;save();render();}
  else if(action==='jump-page'){const n=Number($('#page-number').value);if(Number.isInteger(n)&&n>=1&&n<=309){state.page=n;save();render();}else toast('请输入 1–309 页');}
});
function renderPreservingSequence(){const s=sequence;stats();directory($('#search').value);if(s?.coreLesson)sequenceView(s.mode,s.g,true);else render();}
$('#search').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>directory($('#search').value),150);});
$('#resume').addEventListener('click',()=>{render();view.scrollIntoView({behavior:'instant'});});
$('#export').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify({course:'COMS-E6998',exportedAt:new Date().toISOString(),state},null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`llm-review-progress-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('进度备份已导出');
});
$('#import').addEventListener('change',async e=>{
  try{const file=e.target.files[0];if(!file)return;if(file.size>12*1024*1024)throw new Error('文件过大');const payload=JSON.parse(await file.text());if(payload.course!=='COMS-E6998')throw new Error('这不是 LLM 复习备份');const next=restoreState(payload.state,data);state=prepareWrittenGuideState(preparePracticeState(next,data),data);save();render();toast('已导入复习进度');}catch(error){toast(`导入失败：${error.message}`);}finally{e.target.value='';}
});
try{
  const response=await fetch('./content.json?v=hover-20261208a');if(!response.ok)throw new Error(`HTTP ${response.status}`);data=await response.json();const [bank,drillBank]=await Promise.all(['checkpoints.json?v=checkpoint-20261207','drill-additions.json?v=drills-20261208b'].map(async path=>{const r=await fetch('./'+path);if(!r.ok)throw new Error('练习题库加载失败');return r.json();}));data=mergeAdvancedDrills(data,drillBank);data.checkpoints=bank.checkpoints;data.questions.push(...bank.questions);const updateResponse=await fetch('./course-update.json?v=current-20261209');if(!updateResponse.ok)throw Error('最新考纲与作业加载失败');const updateBank=await updateResponse.json();data=mergeCourseUpdate(data,updateBank);const pr=await fetch('./exam-practice.json?v=zh-options-20261209b');if(!pr.ok)throw Error('作业考试题库加载失败');const practiceBank=await pr.json();data=mergeExamPractice(data,practiceBank);const wr=await fetch('./written-guide.json?v=written-guide-20261209');if(!wr.ok)throw Error('问答知识点加载失败');const writtenBank=await wr.json();data=mergeWrittenGuide(data,writtenBank);const ar=await fetch('./option-analysis.json?v=paper-fidelity-20261210');if(!ar.ok)throw Error('中文选项解析加载失败');optionBank=await ar.json();data=applyDisplayCorrections(data,optionBank);questions=new Map(data.questions.map(q=>[q.id,q]));[evidence,coverage]=await Promise.all(['sentence-evidence.json','coverage.json'].map(async path=>{const r=await fetch('./'+path+'?v=drills-20261208b');if(!r.ok)throw new Error('复习索引加载失败');return r.json();}));
  const zr=await fetch('./knowledge-zh.json?v=bilingual-20261208a');if(!zr.ok)throw new Error('中文译文加载失败');evidence=mergeWrittenEvidence(mergePracticeEvidence(mergeCourseEvidence(evidence,await zr.json(),updateBank),practiceBank),writtenBank);
  const sr=await fetch('./subpart-support.json?v=paper-fidelity-20261210');if(!sr.ok)throw Error('小问考点索引加载失败');partSupport=await sr.json();evidence=withSubpartSupport(evidence,partSupport,'llm');
  readingTargets=llmReadingCollections(data,evidence,partSupport);
  state=freshState();try{const raw=localStorage.getItem(STORAGE_KEY);if(raw)state=restoreState(JSON.parse(raw),data);}catch{toast('本地记录无法读取；可从备份恢复');}
  state=prepareWrittenGuideState(preparePracticeState(state,data),data);partRuntime=createLlmSubparts({data,catalog:evidence,support:partSupport,state:()=>state,save,render:renderPreservingSequence,optionBank});save();installSentencePopovers();render();
}catch(error){view.innerHTML=`<div class="empty">复习内容暂时无法载入，请刷新重试。<br><a href="./review.pdf">打开完整 PDF</a><p class="help">${esc(error.message)}</p></div>`;view.setAttribute('aria-busy','false');}

function coverageView(){
 view.innerHTML=`<article class="list-card"><h2>原课件覆盖索引</h2><p>以你上传的 10 份原课件为范围：${coverage.totalPages} 页／张幻灯片，61 个复习知识点，300 道进阶 Checkpoint。每个知识点已整理为连贯的英文正文，并配有课件框架图和阅读说明。</p><p class="help">页码索引包括封面、议程、重复示例和参考资料；知识摘要用于归纳，原课件完整保留，可逐页核对图表、公式和具体案例。</p>${coverage.notices.map(n=>`<p class="review-note">${esc(n)}</p>`).join('')}${coverage.lectures.map(l=>`<section class="coverage-lecture"><h3>Lecture ${l.lesson} · ${esc(l.title)}</h3><p>${l.pageCount} 页／张 · <a href="./${esc(l.path)}" target="_blank" rel="noopener">完整原课件</a> · <button data-core-lesson="${l.lesson}">配套练习</button></p>${l.topics.map(t=>`<div class="coverage-row"><button data-topic="${t.id}">§${t.id} ${esc(t.title)}</button><span>${state.read[t.id]?'✓ 已读':'待复习'} · ${t.sourceRange?t.sourceRange[0]+'–'+t.sourceRange[1]+' 页／张':'复习讲义补充'} · ${t.detailCount} 条机制讲解</span></div>`).join('')}<button data-coverage-checkpoint="${l.lesson}">本课 30 题 Checkpoint</button></section>`).join('')}<p><button data-topic="61">Quiz 补充：容器、Kubernetes 与云调度</button></p></article>`;
}

function guideView(){
 const guide=data.guide;
 view.innerHTML=`<article class="list-card"><h2>Latest Final Study Guide · 最新考纲</h2><p>20 MCQ · 40 points + 9 Free Response · 60 points</p><p class="note-translation">20 道选择题占 40 分，9 道简答题占 60 分。官方文件没有说明考试时长或可带 cheatsheet 的规格。</p><p><a class="file-button" href="./${esc(guide.cheatsheet)}" target="_blank" rel="noopener">下载整合后的 2 页 Cheatsheet</a> <a href="./${esc(guide.path)}" target="_blank" rel="noopener">查看最新指南原文</a></p><p>The scope is Lectures 1–10, Quizzes 1–5 and Homeworks 1–5. Each domain below leads to the existing integrated knowledge notes.</p><p class="note-translation">范围为前十课、五次 Quiz 与五次作业。下列考点直接回到原有知识点正文。</p>${guide.domains.map((d,i)=>`<section class="coverage-lecture"><h3>${i+1}. ${esc(d.title)}</h3><p lang="en">${esc(d.text)}</p><p class="note-translation" lang="zh-CN">${esc(d.zh)}</p><div>${d.topics.map(id=>`<button class="small-button" data-topic="${id}">§${id} ${esc(data.topics[id-1].title)}</button>`).join(' ')}</div></section>`).join('')}<h3>Homework review · 作业复习</h3>${data.homeworks.map(h=>`<p><button data-homework="${h.id}">HW${h.id} · ${h.problems.length} 个大题考点 · ${h.questions.length} 道改编选择题</button> · 已提交 ${countDone(h.questions)}/${h.questions.length}</p>`).join('')}<button data-view="exam" class="primary">开始新结构模拟卷</button></article>`;
}
