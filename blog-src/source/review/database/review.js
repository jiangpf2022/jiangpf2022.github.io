(() => {
  'use strict';
  const KEY = 'coms-w4111-final-review-v1';
  const $ = (selector) => document.querySelector(selector);
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let data, state, route, searchTimer, toastTimer, examModule, checkpointModule, mistakeModule, schemaModule, writtenModule, evidenceModule, evidence, official;
  let wrongFilter = 'all';
  const drafts = {};
  const drillQuestions = new Map();
  const revealedSolutions = new Set();
  const emptyState = () => ({version:1, answers:{}, read:{}, bookmarks:{}, notes:{}, pages:{}, written:{}, exams:{}, checkpoints:{}, mistakePractice:null, last:{mode:'study',topic:'001'}, lastPage:1});
  const sectionList = [
    ...Array.from({length:11}, (_,i) => ({id:`drill-${i+1}`, title:`专项训练 ${String(i+1).padStart(2,'0')}`, pages:[58+i], kind:'drill'})),
    ...Array.from({length:10}, (_,i) => ({id:`mock-${i+1}`, title:`模拟试卷 ${String(i+1).padStart(2,'0')}`, pages:Array.from({length:5},(_,j)=>69+i*5+j), kind:'mock'})),
    {id:'original-1',title:'原始试卷 V1 与参考解答',pages:[...Array.from({length:12},(_,i)=>126+i),119,120],kind:'original'},
    {id:'original-2',title:'原始试卷 V2 与参考解答',pages:[...Array.from({length:13},(_,i)=>138+i),121,122,123],kind:'original'},
    {id:'coverage',title:'课件覆盖索引',pages:[124,125],kind:'coverage'},
    {id:'all',title:'完整 PDF · 全部 150 页',pages:Array.from({length:150},(_,i)=>i+1),kind:'all'}
  ];
  const topicById = (id) => data.topics.find(t => t.id === id);
  const questionById = (id) => data.topics.flatMap(t=>t.questions).find(q => q.id === id);
  function toast(message) {
    $('#toast').textContent = message; $('#toast').hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(()=>$('#toast').hidden=true,3800);
  }
  function validState(input) {
    if (!input || input.version !== 1 || typeof input !== 'object') throw new Error('备份格式不正确');
    const result = emptyState();
    const object = v => v && typeof v === 'object' && !Array.isArray(v);
    for (const field of ['answers','read','bookmarks','notes','pages','written']) {
      if (input[field] !== undefined && !object(input[field])) throw new Error('备份内容不正确');
    }
    for (const topic of data.topics) {
      if (input.read?.[topic.id] === true) result.read[topic.id] = true;
      if (input.bookmarks?.[topic.id] === true) result.bookmarks[topic.id] = true;
      for (const q of topic.questions) {
        const value = input.answers?.[q.id];
        if (!value) continue;
        if (!Array.isArray(value.history)) throw new Error('作答记录格式不正确');
        const history = value.history.slice(-50).map(attempt => {
          if (!['A','B','C'].includes(attempt.choice) || !Number.isFinite(Date.parse(attempt.at))) throw new Error('作答记录格式不正确');
          return {choice:attempt.choice,correct:attempt.choice===q.answer,at:attempt.at};
        });
        if (history.length) result.answers[q.id] = {history, reviewing:value.reviewing === true, wasWrong:value.wasWrong===true||history.some(a=>!a.correct), wrongCount:Math.max(Number.isInteger(value.wrongCount)?value.wrongCount:0,history.filter(a=>!a.correct).length)};
      }
    }
    for (let i=1;i<=150;i++) if(input.pages?.[i] === true) result.pages[i] = true;
    for (const [key,value] of Object.entries(input.notes || {})) {
      if (/^(topic-\d{3}|page-\d{1,3}|exam-(mock-\d{1,2}|original-[12])-\d{1,2})$/.test(key) && typeof value === 'string' && value.length <= 60000) result.notes[key] = value;
    }
    for (const [key,value] of Object.entries(input.written || {})) {
      if (/^drill-\d{1,2}-\d{1,2}$/.test(key) && object(value) && typeof value.text === 'string' && value.text.length <= 240000) result.written[key] = {text:value.text,submitted:value.submitted===true};
    }
    result.exams=examModule.validateRecords(input.exams);
    result.checkpoints=checkpointModule.validateRecords(input.checkpoints);
    result.mistakePractice=mistakeModule.validate(input.mistakePractice,mistakeModule.entries(data,result,checkpointModule.list(),examModule.list()));
    if (object(input.last)) result.last = sanitizeRoute(input.last);
    if (Number.isInteger(input.lastPage) && input.lastPage>=1 && input.lastPage<=150) result.lastPage = input.lastPage;
    return result;
  }
  function save() {
    try {
      localStorage.setItem(KEY,JSON.stringify(state));
      $('#save-status').textContent = '已自动保存 · 当前浏览器';
      $('#save-status').classList.remove('storage-error');
    } catch {
      $('#save-status').textContent = '自动保存失败，请立即导出进度备份';
      $('#save-status').classList.add('storage-error');
    }
  }
  function sanitizeRoute(value) {
    const mode = ['study','mistakes','bookmarks','pdf','reader','exam','checkpoint','official'].includes(value.mode) ? value.mode : 'study';
    const topic = topicById(value.topic) ? value.topic : '001';
    const section = sectionList.some(s=>s.id===value.section) ? value.section : 'all';
    const def = sectionList.find(s=>s.id===section).pages[0];
    const page = Math.max(1,Math.min(150,parseInt(value.page,10)||def));
    const exam=examModule?.list().some(e=>e.id===value.exam)?value.exam:'mock-1';
    const lesson=Math.max(0,Math.min(10,parseInt(value.lesson,10)||0));
    const cpIndex=Number.isInteger(Number(value.cpIndex))&&value.cpIndex!==''?Math.max(0,Number(value.cpIndex)):undefined;
    return {mode,topic,section,page,exam,lesson,...(cpIndex!==undefined?{cpIndex}:{}),...(questionById(value.q)?{q:value.q}:{})};
  }
  function go(value, scroll=true) {
    const next = sanitizeRoute({...route,...value});
    history.pushState(null,'',`#${new URLSearchParams(next)}`);
    route = next; render();
    if(scroll) $('#view').scrollIntoView({block:'start',behavior:'instant'});
    if(next.q) requestAnimationFrame(()=>document.getElementById(`question-${next.q}`)?.scrollIntoView({block:'start'}));
  }
  function latest(id) { return state.answers[id]?.history.at(-1); }
  function mistakes() { return data.topics.flatMap(t=>t.questions.map(q=>({q,t}))).filter(({q})=>state.answers[q.id]?.wasWrong); }
  function renderStats() {
    const answered = Object.values(state.answers).filter(a=>a.history.length).length;
    const checkpointAnswered=checkpointModule.list().reduce((n,c)=>n+c.questions.filter(q=>state.checkpoints[c.lesson]?.entries[q.id]?.history.length).length,0);
    const read = Object.values(state.read).filter(Boolean).length;
    const checkpointWrong=checkpointModule.wrongEntries(state.checkpoints);
    const examWrong=examModule.wrongEntries(state.exams);
    const wrong = mistakes().filter(({q})=>!latest(q.id)?.correct).length+checkpointWrong.filter(x=>!x.entry.history.at(-1)?.correct).length+examWrong.filter(x=>!x.entry.corrected).length;
    $('#stats').innerHTML = [
      [read,'/ 104','已读知识点',read/104],
      [answered,'/ 312','知识点随堂题已答',answered/312],
      [checkpointAnswered,'/ 350','课后测验已答',checkpointAnswered/350],
      [wrong,'题','待复习错题',null]
    ].map(([n,unit,label,p])=>`<div class="stat"><strong>${n}</strong><small>${unit}</small><label>${label}</label>${p!==null?`<div class="track" role="progressbar" aria-label="${label}" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="${label==='已读知识点'?104:label==='课后测验已答'?350:312}"><i style="width:${p*100}%"></i></div>`:''}</div>`).join('');
    $('#mistake-count').textContent = mistakes().length+checkpointWrong.length+examWrong.length;
  }
  function topicLink(t) {
    const practiced = t.questions.every(q=>latest(q.id));
    const errors=mistakeRecords().filter(e=>e.topicIds.includes(t.id)).reduce((n,e)=>n+e.wrongCount,0);
    return `<button class="topic-link ${route.mode==='study'&&route.topic===t.id?'active':''}" data-topic="${t.id}" ${route.mode==='study'&&route.topic===t.id?'aria-current="true"':''}><span class="topic-id">${t.id}</span><span>${escape(t.title)}</span>${state.read[t.id]?'<span class="read-indicator" title="已读">✓</span>':practiced?'<span class="read-indicator" title="三题已作答">●</span>':''}${errors?`<span class="wrong-badge">错 ${errors} 次</span>`:''}</button>`;
  }
  function renderDirectory() {
    const term = $('#search').value.trim().toLowerCase();
    if (term) {
      const matches = data.topics.filter(t=>(t.title+' '+t.notes+' '+t.questions.map(q=>q.prompt+' '+Object.values(q.choices).join(' ')).join(' ')).toLowerCase().includes(term));
      const pages = data.pages.filter(p=>p.number>57 && p.text.toLowerCase().includes(term));
      $('#directory').innerHTML=`<div class="search-results"><p>${matches.length} 个知识点 · ${pages.length} 页补充内容</p>${matches.map(topicLink).join('')}${pages.map(p=>`<button class="section-link" data-page="${p.number}">PDF 第 ${p.number} 页</button>`).join('')}${!matches.length&&!pages.length?'<p>没有找到匹配内容。</p>':''}</div>`;
      return;
    }
    const expanded = new Set([...$('#directory').querySelectorAll('details[open]')].map(el=>el.dataset.lesson));
    $('#directory').innerHTML = data.lessons.map(l=>{
      const ts=data.topics.filter(t=>t.lesson===l.id), current=topicById(route.topic);
      const cp=checkpointModule.list().find(c=>c.lesson===l.id),done=cp.questions.filter(q=>state.checkpoints[l.id]?.entries[q.id]?.history.length).length;
      return `<details data-lesson="${l.id}" ${expanded.has(String(l.id))||route.mode==='study'&&current?.lesson===l.id||route.mode==='checkpoint'&&route.lesson===l.id?'open':''}><summary><span class="lesson-index">L${String(l.id).padStart(2,'0')}</span>${escape(l.title)}</summary>${ts.map(topicLink).join('')}<button class="section-link checkpoint-lesson-link" data-checkpoint-lesson="${l.id}">Checkpoint Quiz · ${done} / ${cp.questions.length} 题</button></details>`;
    }).join('') + `<div class="directory-section"><p>专项练习与模拟试卷</p>${sectionList.slice(0,11).map(s=>sectionButton(s,escape(data.pages[s.pages[0]-1].text.split('\n').filter(x=>x.trim())[1]||s.title))).join('')}${sectionList.slice(11,21).map(s=>sectionButton(s,`${s.title} · 13 题`)).join('')}</div><div class="directory-section"><p>原始试卷与附录</p>${sectionList.slice(21).map(s=>sectionButton(s,s.title)).join('')}</div>`;
  }
  function sectionButton(s,title) { return `<button class="section-link ${route.section===s.id&&['reader','pdf'].includes(route.mode)||route.mode==='exam'&&route.exam===s.id?'active':''}" data-section="${s.id}">${title}</button>`; }
  function noteMarkup(text) {
    return text.trim().split(/\n\s*\n/).map(p=>{
      const isTable = p.split('\n').length>1 && p.split('\n').some(l=>/\S {4,}\S/.test(l));
      if(isTable) return `<pre>${escape(p)}</pre>`;
      let safe=escape(p.replace(/\n\s*/g,' ').replace(/^\s+/,''));
      safe=safe.replace(/^([123]\. [^:]{1,80}:)/,'<b>$1</b>');
      return `<p>${safe}</p>`;
    }).join('');
  }
  function noteField(id,label='我的笔记',placeholder='写下易错点、自己的理解，或需要再复习的内容…') {
    return `<div class="notebook"><label for="note-${id}">${label} <span class="help">· 自动保存</span></label><textarea id="note-${id}" data-note="${id}" maxlength="60000" placeholder="${placeholder}">${escape(state.notes[id]||'')}</textarea></div>`;
  }
  function renderQuestion(q) {
    const answer=state.answers[q.id], last=latest(q.id), submitted=last&&!answer.reviewing;
    const selection=submitted?last.choice:(drafts[q.id]||'');
    return `<form class="question" id="question-${q.id}" data-question="${q.id}"><fieldset><legend><span class="q-number">Q${q.id.split('-')[1]}</span>${escape(q.prompt)}</legend>${Object.entries(q.choices).map(([letter,text])=>`<label class="option ${selection===letter?'chosen':''} ${submitted&&q.answer===letter?'correct':''} ${submitted&&last.choice===letter&&!last.correct?'incorrect':''}"><input type="radio" name="answer-${q.id}" value="${letter}" ${selection===letter?'checked':''} ${submitted?'disabled':''}><span><b>${letter}</b>${escape(text)}</span></label>`).join('')}</fieldset><div class="question-actions">${submitted?`<button type="button" data-retry="${q.id}">重新作答</button><span class="help">已记录 ${answer.history.length} 次作答</span>`:`<button class="primary" type="submit" ${selection?'':'disabled'}>提交答案</button><span class="help">提交后才显示对错与解析</span>`}</div>${submitted?`<div class="answer-feedback ${last.correct?'':'wrong'}" role="status"><strong>${last.correct?'回答正确':'回答错误'} · 正确答案 ${q.answer}</strong><p>${escape(q.rationale)}</p>${explain('core:'+q.id)}<small>解析来自 PDF；${last.correct?'本次结果已保存。':'已加入错题记录，可以稍后重做。'}</small></div>`:''}</form>`;
  }
  function renderStudy() {
    const t=topicById(route.topic), index=data.topics.indexOf(t), l=data.lessons.find(l=>l.id===t.lesson);
    const submitted=t.questions.filter(q=>latest(q.id)).length;
    $('#view').innerHTML=`<article class="topic-card"><header class="topic-header"><div class="breadcrumb"><span>LESSON ${String(t.lesson).padStart(2,'0')} · 知识点 ${t.id} / 104</span><button class="subtle ${state.bookmarks[t.id]?'bookmark-active':''}" data-bookmark="${t.id}" aria-pressed="${!!state.bookmarks[t.id]}">${state.bookmarks[t.id]?'已标记 ★':'标记复习 ☆'}</button></div><h2 lang="en">${escape(t.title)}</h2><div class="reference"><span>${escape(t.reference)} · ${escape(l.title)}</span><a href="#mode=pdf&page=${t.page}&section=all" data-page="${t.page}">PDF 第 ${t.page} 页（含答案）</a></div></header><div class="topic-body"><div class="notes" lang="en">${evidenceModule.notesMarkup(evidence,t.id,mistakeRecords())}${officialTopicLinks(t.id)}<p class="help">试卷判断题按可识别的小题累计；旧版只保存整题历史的部分从现存错项起计。书面题按整题自评关联解释。</p></div><section class="quiz-area"><div class="section-heading"><h3>检查一下，你学会了吗？</h3><span>单选题 · 本知识点已提交 ${submitted} / 3 题</span></div>${t.questions.map(renderQuestion).join('')}</section>${noteField(`topic-${t.id}`)}</div><footer class="topic-footer"><button data-topic="${data.topics[index-1]?.id||t.id}" ${index===0?'disabled':''}>上一个知识点</button><div class="right"><button data-read="${t.id}" aria-pressed="${!!state.read[t.id]}">${state.read[t.id]?'✓ 已读（点击取消）':'标记已读'}</button>${index<103?`<button class="primary" data-next="${t.id}">标记已读并继续</button>`:'<button class="primary" data-view="mistakes">回看错题记录</button>'}</div></footer></article>`;
    if(!data.topics[index+1]||data.topics[index+1].lesson!==t.lesson){
      const next=$('#view [data-next]');
      if(next)next.textContent='标记已读并开始本课测验';
      else $('#view .topic-footer .right').insertAdjacentHTML('afterbegin',`<button class="primary" data-next="${t.id}">标记已读并开始本课测验</button>`);
    }
  }
  function explain(key){return evidenceModule.explanationLinks(evidence,key);}
  function mappedMistakes(rows){return evidenceModule.evidenceEntries(evidence,rows).map(e=>{
   if(e.type!=='exam'||e.q.kind!=='tf')return e;
   const s=state.exams[e.exam.id],partCounts=s.mistakes[e.q.id]?.partWrongCounts,targets={};
   for(const st of e.q.statements){const n=partCounts?.[st.id]??(s.submittedAt&&s.answers[e.q.id]?.[st.id]!==e.q.answers[st.id]?1:0);for(const id of evidence.questions[e.id]?.parts?.[st.id]??[])targets[id]=Math.max(targets[id]??0,n);}
   return {...e,sentenceWrongCounts:targets};
  });}
  function mistakeRecords(){return mappedMistakes(mistakeModule.entries(data,state,checkpointModule.list(),examModule.list()));}
  function renderMistakes() {
    if(state.mistakePractice){mistakeModule.mount({root:$('#view'),core:data,state,courses:checkpointModule.list(),exams:examModule.list(),explain,mapEntries:mappedMistakes,onSave:()=>{save();renderStats();renderDirectory();},onExit:()=>{state.mistakePractice=null;save();render();},onTopic:topic=>go({mode:'study',topic,q:''})});return;}
    const all=mistakes(), pending=all.filter(({q})=>!latest(q.id)?.correct), items=wrongFilter==='pending'?pending:all,cpWrong=checkpointModule.wrongEntries(state.checkpoints),examWrong=examModule.wrongEntries(state.exams),allCount=all.length+cpWrong.length+examWrong.length,pendingCount=pending.length+cpWrong.filter(x=>!x.entry.history.at(-1)?.correct).length+examWrong.filter(x=>!x.entry.corrected).length;
    $('#view').innerHTML=`${mistakeModule.summaryMarkup(mistakeRecords(),data.topics)}<section class="list-card"><h2>错题记录</h2><p class="help">保留每道题的作答历史。重做答对后仍留在这里，标记为「已纠正」。</p><div class="tabs"><button data-wrong-filter="all" aria-pressed="${wrongFilter==='all'}">全部错题 ${allCount}</button><button data-wrong-filter="pending" aria-pressed="${wrongFilter==='pending'}">待复习 ${pendingCount}</button></div>${items.length?items.map(({q,t})=>{
      const h=state.answers[q.id].history, last=h.at(-1);
      return `<div class="list-row"><div><span class="badge">知识点 ${t.id} · Q${q.id.split('-')[1]}</span> <span class="${last.correct?'status-fixed':'status-wrong'}">${last.correct?'✓ 已纠正':'待复习'}</span><p lang="en">${escape(q.prompt)}</p><small>累计答错 ${state.answers[q.id].wrongCount} 次 · 最近作答 ${escape(new Date(last.at).toLocaleString('zh-CN'))}</small><details class="history"><summary>查看 ${h.length} 次作答记录</summary><ul>${[...h].reverse().map(a=>`<li>${escape(new Date(a.at).toLocaleString('zh-CN'))} · 选择 ${a.choice} · ${a.correct?'正确':'错误'}</li>`).join('')}</ul></details></div><button data-practice="${q.id}">重新练习</button></div>`;
    }).join(''):'<div class="empty">'+(all.length?'当前没有待复习错题。':'知识点随堂题暂无错题；课后测验和试卷的错题记录在下方。')+'</div>'}</section>`;
    $('#view').insertAdjacentHTML('beforeend',checkpointModule.mistakeMarkup(state.checkpoints,wrongFilter==='pending')+examModule.mistakeMarkup(state.exams,wrongFilter==='pending'));
  }
  function renderBookmarks() {
    const items=data.topics.filter(t=>state.bookmarks[t.id]);
    $('#view').innerHTML=`<section class="list-card"><h2>我的复习标记</h2><p class="help">收藏需要再看一遍的知识点。</p>${items.length?items.map(t=>`<div class="list-row"><div><span class="badge">${t.id}</span><p lang="en">${escape(t.title)}</p><small>${state.read[t.id]?'已读':'未标记已读'} · 已答 ${t.questions.filter(q=>latest(q.id)).length}/3 题</small></div><button data-topic="${t.id}">继续复习</button></div>`).join(''):'<div class="empty">点击知识点右上角的「标记复习」，就可以收集在这里。</div>'}</section>`;
  }
  function solutionPage(section,page) { return section.kind==='mock'?section.pages.indexOf(page)>=3:section.kind==='original'&&page<124; }
  function renderDrill(s,p) {
    const parts=p.text.split(/(?=^\s*\d+\. [^\n]+)/m);
    return `<div class="notes" lang="en">${parts.map((part,i)=>{
      if(!part.includes('Worked solution')) return noteMarkup(part);
      const [question,...solution]=part.split('Worked solution'), key=`${s.id}-${i}`, written=state.written[key]||{text:'',submitted:false},q=writtenModule.parseWritten(question);drillQuestions.set(key,q);
      return `${noteMarkup(question)}${schemaModule.drillSchemaMarkup(p.number,Number(question.match(/(?:^|\n)\s*(\d+)\./)?.[1]))}${writtenModule.writtenMarkup(q,written.text,{prefix:`written-${key}`,attrs:i=>`data-written="${key}" data-part="${i}"`,readonly:written.submitted})}${written.submitted?`<button data-retry-written="${key}">重新作答</button>`:`<button data-reveal-written="${key}" class="primary" ${writtenModule.writtenComplete(q,written.text)?'':'disabled'}>保存作答并查看解析</button>`}${written.submitted?`<div class="answer-feedback"><strong>参考解答</strong>${noteMarkup(solution.join('Worked solution'))}<small>请对照自己的推导；自由作答不自动判分。</small></div>`:''}`;
    }).join('')}</div><details><summary>打开 PDF 原页（包含参考解答）</summary>${pageImage(p.number)}</details>`;
  }
  function pageImage(n) { return `<a class="page-image" href="./pages/${String(n).padStart(3,'0')}.jpg" target="_blank" rel="noopener" aria-label="放大 PDF 第 ${n} 页"><img src="./pages/${String(n).padStart(3,'0')}.jpg" width="1429" height="2021" alt="PDF 第 ${n} 页；可在下方展开可复制文字" loading="lazy"></a>`; }
  function renderReader() {
    const s=sectionList.find(s=>s.id===route.section), page=route.page, p=data.pages[page-1];
    const idx=s.pages.indexOf(page), isSolution=solutionPage(s,page), locked=isSolution&&!revealedSolutions.has(s.id);
    const questionPages=s.kind==='mock'?s.pages.slice(0,3):s.kind==='original'?s.pages.filter(n=>n>=126):[];
    const solutionPages=s.pages.filter(n=>solutionPage(s,n));
    $('#view').innerHTML=`<article class="reader-card"><header class="reader-header"><div class="breadcrumb"><span>${escape(s.title)}</span><span>已读原文 ${Object.values(state.pages).filter(Boolean).length} / 150 页</span></div><h2>${s.kind==='all'?`完整原文 · 第 ${page} 页`:escape(s.title)} ${isSolution?'· 参考解答':''}</h2><p class="help">${s.kind==='mock'||s.kind==='original'?'可以在下方保存每道题的作答，主动打开参考解答后自行核对。':'保留 PDF 全部内容、表格、公式和附录。'} ${s.kind==='all'?'原始 PDF 含答案；逐题练习请切换「逐点学习」。':''}</p><div class="reader-controls"><button data-reader-step="-1" ${idx<=0?'disabled':''}>上一页</button><label for="page-select">PDF 页码</label><select id="page-select">${s.pages.map(n=>`<option value="${n}" ${n===page?'selected':''}>第 ${n} 页${solutionPage(s,n)?' · 解答':''}</option>`).join('')}</select><button data-reader-step="1" ${idx===s.pages.length-1?'disabled':''}>下一页</button>${solutionPages.length?`<button class="solution-toggle" data-show-solutions="${s.id}">${isSolution?'返回题卷':'我已作答，查看参考解答'}</button>`:''}<a href="./review.pdf#page=${page}" target="_blank" rel="noopener">打开原 PDF</a></div></header><div class="reader-body">${locked?'<div class="empty">参考解答默认收起。完成作答后，点击上方按钮查看。</div>':s.kind==='drill'?renderDrill(s,p):`${pageImage(page)}<details><summary>展开可复制原文</summary><pre class="page-text" lang="en">${escape(p.text)}</pre></details>`}${!isSolution&&questionPages.length?`<section class="mock-answer"><h3>我的试卷作答</h3><p class="help">Q01–Q13 独立保存。SQL、计算过程和推导都可以写在这里；这些题按参考解答自行核对。</p>${Array.from({length:13},(_,i)=>`<details><summary>Q${String(i+1).padStart(2,'0')}${state.notes[`exam-${s.id}-${i+1}`]?' · 已保存作答':''}</summary>${noteField(`exam-${s.id}-${i+1}`,'作答与推导','在这里记录你的解题过程…')}</details>`).join('')}</section>`:''}${noteField(`page-${page}`,'本页复习笔记')}</div><footer class="topic-footer"><span class="reader-page-number">PDF 第 ${page} / 150 页</span><div class="right"><button data-read-page="${page}">${state.pages[page]?'✓ 本页已读（点击取消）':'标记本页已读'}</button><button class="primary" data-reader-next="${page}" ${idx===s.pages.length-1?'disabled':''}>标记已读并继续</button></div></footer></article>`;
  }
  function officialTopicLinks(id){const units=official.lessons.flatMap(l=>l.units).filter(u=>u.topicIds.includes(id));return units.length?`<section class="official-topic-links"><h3>对应官方练习</h3>${units.map(u=>`<p><a href="${escape(u.url)}" target="_blank" rel="noopener">${escape(u.title)} · dbcourse 课程小节与练习 ↗</a></p>`).join('')}<p class="help">在 dbcourse 登录后练习；官方完成情况保存在原网站。</p></section>`:'';}
  function renderOfficial(){
   $('#view').innerHTML=`<article class="list-card"><h2>dbcourse 官方练习索引</h2><p>已整理 Lessons 0–13 的 ${official.lessons.reduce((n,l)=>n+l.units.length,0)} 个小节入口，并把课程 1–10 对应到本系统的 104 个知识点。</p><p><a href="https://dbcourse.app/practice" target="_blank" rel="noopener">打开 Practice 题库 ↗</a> · <a href="https://dbcourse.app/lessons" target="_blank" rel="noopener">打开 Lessons ↗</a></p><p class="review-note">官方题库通过原站登录访问。<a href="https://dbcourse.app/terms" target="_blank" rel="noopener">课程使用条款</a>限制批量抓取及公开再分发，因此这里保留练习入口；你提供的课件练习已在「每课测验」中。</p><p class="help">入口与可见数量核对于 ${official.checkedAt}；解锁状态及题目数量以原站为准，官方进度与本博客分别保存。</p>${official.lessons.map(l=>`<section class="coverage-lecture"><h3>Lesson ${l.lesson} · ${escape(l.title)}</h3><div class="topic-actions">${l.practiceUrl?`<a href="${l.practiceUrl}" target="_blank" rel="noopener">官方 Practice${l.availableCount?' · 当时可见 '+l.availableCount+' 题':''} ↗</a>`:''}${l.checkpointUrl?`<a href="${l.checkpointUrl}" target="_blank" rel="noopener">官方 Checkpoint ↗</a>`:''}${l.lesson>=1&&l.lesson<=10?`<button data-checkpoint-lesson="${l.lesson}">本地课件 Quiz</button>`:''}</div>${l.units.map(u=>`<div class="coverage-row"><a href="${u.url}" target="_blank" rel="noopener">${escape(u.title)} ↗</a><span>${u.topicIds.map(id=>`<button class="small-button" data-topic="${id}">§${id}</button>`).join('')}</span></div>`).join('')}</section>`).join('')}</article>`;
  }
  function render(persist=true) {
    examModule?.unmount();
    checkpointModule?.unmount();
    mistakeModule?.unmount();
    if(persist&&['study','reader','pdf','exam','checkpoint'].includes(route.mode)) { state.last={...route}; if(['reader','pdf'].includes(route.mode)) state.lastPage=route.page; save(); }
    renderStats(); renderDirectory();
    document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===route.mode||b.dataset.view==='pdf'&&route.mode==='reader')));
    if(route.mode==='study') renderStudy();
    else if(route.mode==='mistakes') renderMistakes();
    else if(route.mode==='bookmarks') renderBookmarks();
    else if(route.mode==='official') renderOfficial();
    else if(route.mode==='exam')examModule.mount({root:$('#view'),examId:route.exam,records:state.exams,explain,onChange:records=>{state.exams=records;save();renderStats();}});
    else if(route.mode==='checkpoint')checkpointModule.mount({root:$('#view'),lesson:route.lesson,index:route.cpIndex,records:state.checkpoints,read:state.read,explain,topicNotes:id=>evidenceModule.notesMarkup(evidence,id,mistakeRecords()),onChange:records=>{state.checkpoints=records;if(route.lesson&&records[route.lesson])route.cpIndex=records[route.lesson].current;state.last={...route};history.replaceState(null,'',`#${new URLSearchParams(route)}`);save();renderStats();renderDirectory();},onCourse:lesson=>go({mode:'study',topic:data.topics.find(t=>t.lesson===lesson).id,q:''}),onNavigate:lesson=>go({mode:'checkpoint',lesson,cpIndex:'',q:''})});
    else renderReader();
    $('#view').setAttribute('aria-busy','false');
  }
  document.addEventListener('click',(event)=>{
    if(!data) return;
    const el=event.target.closest('button,a[data-page]'); if(!el||el.disabled) return;
    if(el.dataset.explanationSentence){go({mode:'study',topic:el.dataset.explanationTopic,q:''});requestAnimationFrame(()=>evidenceModule.focusSentence(el.dataset.explanationSentence));return;}
    if(el.hasAttribute('data-mistake-start')){const queue=mistakeModule.start(mistakeRecords(),$('#mistake-scope')?.value||'pending',$('#mistake-topic')?.value||'all');if(!queue){toast('筛选范围没有待刷错题，可选择所有历史错题');return;}state.mistakePractice=queue;save();render();return;}
    if(el.dataset.weakTopic){go({mode:'study',topic:el.dataset.weakTopic,q:''});return;}
    if(el.dataset.topic) { event.preventDefault(); go({mode:'study',topic:el.dataset.topic,q:''}); }
    if(el.dataset.view) go(el.dataset.view==='pdf'?{mode:'pdf',section:'all',page:state.lastPage,q:''}:el.dataset.view==='checkpoint'?{mode:'checkpoint',lesson:0,cpIndex:'',q:''}:{mode:el.dataset.view,q:''});
    if(el.dataset.examPractice){const [exam,id]=el.dataset.examPractice.split(':');state.exams[exam].submittedAt=null;save();go({mode:'exam',exam,q:''});requestAnimationFrame(()=>document.getElementById('exam-q-'+id)?.scrollIntoView({block:'start'}));}
    if(el.dataset.checkpointLesson)go({mode:'checkpoint',lesson:Number(el.dataset.checkpointLesson),cpIndex:'',q:''});
    if(el.dataset.checkpointPractice){const [lesson,index]=el.dataset.checkpointPractice.split(':').map(Number),q=checkpointModule.list().find(c=>c.lesson===lesson).questions[index],entry=state.checkpoints[lesson].entries[q.id];entry.reviewing=true;entry.draft=Object.keys(q.choices).length?[]:'';save();go({mode:'checkpoint',lesson,cpIndex:index,q:''});}
    if(el.dataset.page) { event.preventDefault(); go({mode:'pdf',section:'all',page:Number(el.dataset.page),q:''}); }
    if(el.dataset.section) { const s=sectionList.find(s=>s.id===el.dataset.section); go(s.kind==='mock'||s.kind==='original'?{mode:'exam',exam:s.id,q:''}:{mode:'reader',section:s.id,page:s.pages[0],q:''}); }
    if(el.dataset.bookmark) { state.bookmarks[el.dataset.bookmark]=!state.bookmarks[el.dataset.bookmark]; save(); render(); }
    if(el.dataset.read) { state.read[el.dataset.read]=!state.read[el.dataset.read]; save();render(); }
    if(el.dataset.next) { const i=data.topics.findIndex(t=>t.id===el.dataset.next),t=data.topics[i],next=data.topics[i+1]; state.read[el.dataset.next]=true; save(); go(!next||next.lesson!==t.lesson?{mode:'checkpoint',lesson:t.lesson,cpIndex:'',q:''}:{mode:'study',topic:next.id,q:''}); }
    if(el.dataset.retry) { state.answers[el.dataset.retry].reviewing=true; delete drafts[el.dataset.retry];save();render();document.getElementById(`question-${el.dataset.retry}`)?.scrollIntoView({block:'center'}); }
    if(el.dataset.practice) { const q=el.dataset.practice; state.answers[q].reviewing=true; delete drafts[q];save(); go({mode:'study',topic:q.split('-')[0],q}); }
    if(el.dataset.wrongFilter) { wrongFilter=el.dataset.wrongFilter; renderMistakes(); }
    if(el.dataset.readerStep) { const s=sectionList.find(s=>s.id===route.section),i=s.pages.indexOf(route.page);go({page:s.pages[i+Number(el.dataset.readerStep)],q:''}); }
    if(el.dataset.readPage) { state.pages[el.dataset.readPage]=!state.pages[el.dataset.readPage]; save();render(); }
    if(el.dataset.readerNext) { const s=sectionList.find(s=>s.id===route.section),i=s.pages.indexOf(route.page); state.pages[route.page]=true;save();if(i<s.pages.length-1)go({page:s.pages[i+1],q:''}); }
    if(el.dataset.showSolutions) { const s=sectionList.find(s=>s.id===el.dataset.showSolutions); if(solutionPage(s,route.page))go({page:s.pages[0],q:''});else{revealedSolutions.add(s.id);go({page:s.pages.find(n=>solutionPage(s,n)),q:''});} }
    if(el.dataset.retryWritten){state.written[el.dataset.retryWritten].submitted=false;save();renderReader();}
    if(el.dataset.revealWritten) { const key=el.dataset.revealWritten; if(state.written[key]?.text.trim()){state.written[key].submitted=true;save();renderReader();toast('作答已保存，参考解答已展开');} }
    if(el.id==='resume') go(state.last);
    if(el.id==='export') {
      const blob=new Blob([JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'}), url=URL.createObjectURL(blob);
      const a=document.createElement('a');a.href=url;a.download=`COMS-W4111-progress-${[new Date().getFullYear(),String(new Date().getMonth()+1).padStart(2,'0'),String(new Date().getDate()).padStart(2,'0')].join('-')}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('进度备份已导出');
    }
  });
  document.addEventListener('change',(event)=>{
    const el=event.target;
    if(el.matches('.question input[type=radio]')) { const form=el.closest('form');drafts[form.dataset.question]=el.value;form.querySelector('button[type=submit]').disabled=false;form.querySelectorAll('.option').forEach(o=>o.classList.toggle('chosen',o.contains(el))); }
    if(el.id==='page-select') go({page:Number(el.value),q:''});
  });
  document.addEventListener('submit',(event)=>{
    const form=event.target.closest('[data-question]'); if(!form) return; event.preventDefault();
    const id=form.dataset.question,q=questionById(id),choice=form.querySelector('input:checked')?.value;
    if(!choice || state.answers[id]&&!state.answers[id].reviewing) return;
    const answer=state.answers[id]||{history:[]}; answer.history.push({choice,correct:choice===q.answer,at:new Date().toISOString()});
    answer.wasWrong=answer.wasWrong||choice!==q.answer;answer.wrongCount=(answer.wrongCount||0)+(choice!==q.answer?1:0);answer.history=answer.history.slice(-50);answer.reviewing=false;state.answers[id]=answer;delete drafts[id];save();
    const scroll=window.scrollY;render();window.scrollTo(0,scroll);
  });
  document.addEventListener('input',(event)=>{
    const el=event.target;
    if(el.dataset.note){state.notes[el.dataset.note]=el.value;save();}
    if(el.dataset.written){ const key=el.dataset.written;const q=drillQuestions.get(key),{values,legacy}=writtenModule.unpackWritten(q,state.written[key]?.text);values[+el.dataset.part]=el.value;state.written[key]={text:writtenModule.packWritten(values,legacy),submitted:false};save();document.querySelector(`[data-reveal-written="${key}"]`).disabled=!writtenModule.writtenComplete(q,state.written[key].text); }
  });
  $('#search').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(renderDirectory,150);});
  $('#view').addEventListener('exam-select',event=>go({mode:'exam',exam:event.detail,q:''}));
  $('#import').addEventListener('change',async(event)=>{
    const file=event.target.files[0]; if(!file)return;
    try {
      if(file.size>8*1024*1024)throw new Error('备份文件过大');
      const imported=validState(JSON.parse(await file.text()));
      state=imported;save();go(state.last);toast('已导入作答、错题、笔记和学习进度');
    } catch(error) { toast(`导入失败：${error.message}`); }
    finally {event.target.value='';}
  });
  window.addEventListener('popstate',()=>{route=sanitizeRoute(Object.fromEntries(new URLSearchParams(location.hash.slice(1))));render();});
  window.addEventListener('storage',(event)=>{if(event.key===KEY&&event.newValue)toast('另一个标签页更新了进度；刷新页面可以同步最新记录。');});
  async function init() {
    try {
      const response=await fetch('./content.json');if(!response.ok)throw new Error('复习内容暂时无法载入');data=await response.json();
      examModule=await import('./exam.mjs?v=sentences-20261208');await examModule.initialise();
      checkpointModule=await import('./checkpoint.mjs?v=sentences-20261208');await checkpointModule.initialise(data);
      mistakeModule=await import('./mistake-practice.mjs?v=sentences-20261208');
      schemaModule=await import('./schema.mjs?v=sentences-20261208');
      writtenModule=await import('../written-parts.mjs?v=sentences-20261208');
      evidenceModule=await import('../sentence-attention.mjs?v=sentences-20261208');
      [evidence,official]=await Promise.all(['sentence-evidence.json','official-practice.json'].map(async path=>{const r=await fetch('./'+path+'?v=sentences-20261208');if(!r.ok)throw new Error('复习索引加载失败');return r.json();}));
      state=emptyState();
      try { const stored=localStorage.getItem(KEY);if(stored)state=validState(JSON.parse(stored)); } catch {toast('无法读取已保存进度，可尝试导入之前的备份。');}
      route=sanitizeRoute(location.hash.length>1?Object.fromEntries(new URLSearchParams(location.hash.slice(1))):state.last);
      render();
    } catch(error) {$('#view').innerHTML=`<div class="empty"><p>${escape(error.message)}</p><p>请刷新重试，或先<a href="./review.pdf">打开完整 PDF</a>复习。</p></div>`;$('#view').setAttribute('aria-busy','false');}
  }
  init();
})();
