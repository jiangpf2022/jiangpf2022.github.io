const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const attentionLevel=n=>n>3?'red':n>0?'orange':'none';
export function sentenceCounts(catalog,entries){
 const counts=new Map(),seen=new Set();
 for(const e of entries){
  if(seen.has(e.id))continue;seen.add(e.id);
  const targets=e.sentenceWrongCounts??Object.fromEntries((catalog.questions[e.id]?.sentences??[]).map(id=>[id,e.wrongCount]));
  for(const [id,n] of Object.entries(targets)){
   if(!catalog.sentences[id]||!Number.isSafeInteger(n)||n<=0)continue;
   const c=counts.get(id)??{count:0,questions:[]};c.count+=n;c.questions.push({id:e.id,count:n,entry:e});counts.set(id,c);
  }
 }
 return counts;
}
export function evidenceTopics(catalog,id){return [...new Set((catalog.questions[id]?.sentences??[]).map(s=>catalog.sentences[s]?.topic).filter(t=>t!==undefined))];}
export function evidenceEntries(catalog,entries){return entries.map(e=>{const topicIds=evidenceTopics(catalog,e.id);return topicIds.length?{...e,topicIds}:e;});}
export function relatedMistakesMarkup(catalog,sentenceId,stat){
 if(!stat?.questions.length)return '';
 return `<div class="sentence-popover-heading"><strong>这句话关联的历史错题</strong><button type="button" data-close-sentence-popover aria-label="关闭关联错题">×</button></div><p class="sentence-popover-help">${stat.questions.length} 道题 · 关联错误 ${stat.count} 次 · 只显示曾做错的题，订正后仍保留。</p>${stat.questions.map(({id,count,entry={}})=>{
  const q=entry.q??{},label=q.label??(entry.type==='cp'?`Lecture ${entry.c?.lesson} · ${q.title??'Checkpoint'}`:entry.type==='exam'?`${entry.exam?.title??'试卷'} · Q${q.id}`:entry.type==='core'?`知识点 §${entry.t?.id??q.topic??''} · 随堂题 ${String(q.id??'').split('-').at(-1)}`:id);
  const parts=catalog.questions[id]?.parts??{},relevant=Object.keys(parts).filter(p=>parts[p].includes(sentenceId)&&(!entry.wrongPartIds||entry.wrongPartIds.includes(p)));
  const selected=q.statements?.filter(s=>relevant.includes(s.id));
  const writtenParts=q.subparts?.filter((p,i)=>relevant.includes(p.id)||relevant.includes(String(i)));
  const prompt=selected?.length?selected.map(s=>`(${s.id}) ${s.text}`).join('\n'):writtenParts?.length?writtenParts.map(p=>`(${p.id}) ${p.prompt}${p.choices?'\n'+Object.entries(p.choices).map(([a,text])=>`${a}. ${text}`).join('\n'):''}`).join('\n'):q.prompt??q.text??q.title??id;
  return `<article class="sentence-mistake-card"><header><strong>${esc(label)}</strong><span>关联错误 ${count} 次 · ${entry.pending===false?'已订正':'待复习'}</span></header>${q.context?`<p class="sentence-mistake-context" lang="en">${esc(q.context)}</p>`:''}<p class="sentence-mistake-prompt" lang="en">${esc(prompt)}</p>${q.choices&&Object.keys(q.choices).length?`<div class="sentence-mistake-options" lang="en">${Object.entries(q.choices).map(([a,v])=>`<p><b>${esc(a)}.</b> ${esc(v)}</p>`).join('')}</div>`:''}${relevant.length?`<small>对应小题：${relevant.map(p=>esc(q.subparts?.[Number(p)]?.id??p)).join('、')}</small>`:''}<button type="button" class="small-button" data-sentence-review-question="${esc(id)}">重做这道错题</button></article>`;
 }).join('')}`;
}
export function withTranslations(catalog,translations){return {...catalog,translations};}
export function translatedText(catalog,kind,id,source){
 const entry=catalog.translations?.[kind]?.[id];
 return entry?.source===source&&typeof entry.text==='string'&&entry.text.trim()?entry.text:null;
}
export function sentenceMarkup(catalog,id,counts,language='en'){
 const sentence=catalog.sentences[id];if(!sentence)return '';
 const stat=counts.get(id),n=stat?.count??0,level=attentionLevel(n);
 const chinese=language==='zh-CN',text=chinese?translatedText(catalog,'sentences',id,sentence.text):sentence.text;if(!text)return '';
 const body=esc(text);
 return `<span id="${chinese?'translation':'sentence'}-${id}" ${chinese?'data-translation-of':'data-sentence-id'}="${id}" tabindex="-1" class="evidence-sentence ${level==='none'?'':`attention-${level}`}"${n?' data-has-mistakes="true"':''}>${body}${n?`<button type="button" class="sentence-error-count" aria-label="查看关联错题，累计答错 ${n} 次" aria-haspopup="dialog" aria-expanded="false" aria-controls="sentence-mistake-popover" data-sentence-mistakes>关联题错 ${n} 次</button><template class="sentence-mistake-template">${relatedMistakesMarkup(catalog,id,stat)}</template>`:''}</span>`;
}
export function notesMarkup(catalog,topicId,entries){
 const topic=catalog.topics[String(topicId)];if(!topic)return '';
 const counts=sentenceCounts(catalog,entries),pair=(english,chinese)=>chinese?`<div class="bilingual-paragraph">${english}${chinese}</div>`:english;
 const render=block=>{
  const tag=block.kind==='pre'?'pre':'p',english=`<${tag} lang="en">${block.sentences.map(id=>sentenceMarkup(catalog,id,counts)).join(block.kind==='pre'?'\n':' ')}</${tag}>`;
  const complete=block.sentences.every(id=>translatedText(catalog,'sentences',id,catalog.sentences[id].text));
  return pair(english,complete?`<p class="note-translation" lang="zh-CN">${block.sentences.map(id=>sentenceMarkup(catalog,id,counts,'zh-CN')).join(' ')}</p>`:'');
 };
 const blocks=topic.readingBlocks??topic.blocks,figures=topic.figures??[];
 const figure=f=>{const chinese=translatedText(catalog,'captions',f.path,f.caption);return `<figure class="lecture-figure"><a href="${esc(f.path)}" target="_blank" rel="noopener" aria-label="Enlarge: ${esc(f.title)}"><img src="${esc(f.path)}" width="${f.width}" height="${f.height}" loading="lazy" decoding="async" alt="${esc(f.alt)}"></a><figcaption><strong>${esc(f.title)}</strong><span lang="en">${esc(f.caption)}</span>${chinese?`<p class="note-translation" lang="zh-CN">${esc(chinese)}</p>`:''}<small>${esc(f.source)} · Click to enlarge</small></figcaption></figure>`;};
 const introduction=topic.introduction?pair(`<p class="topic-introduction" lang="en">${esc(topic.introduction)}</p>`,translatedText(catalog,'introductions',String(topicId),topic.introduction)?`<p class="topic-introduction note-translation" lang="zh-CN">${esc(translatedText(catalog,'introductions',String(topicId),topic.introduction))}</p>`:''):'';
 const slots=new Map();figures.forEach((f,i)=>{const at=Math.min(blocks.length,Math.max(1,Math.round((i+1)*blocks.length/(figures.length+1))));slots.set(at,[...(slots.get(at)??[]),f]);});
 return `<div class="sentence-legend"><span class="legend-orange">橙色：关联题错 1–3 次</span><span class="legend-red">红色：关联题错 4 次及以上</span><small>悬停标色句或点按错误次数，可查看关联历史错题。答对后保留历史次数。</small></div><div class="evidence-notes" lang="en">${introduction}${blocks.map((b,i)=>render(b)+(slots.get(i+1)??[]).map(figure).join('')).join('')}</div>`;
}
const popoverInstallations=new WeakMap();
export function installSentencePopovers(root=document){
 if(popoverInstallations.has(root))return popoverInstallations.get(root);
 const doc=root.ownerDocument??root,win=doc.defaultView,controller=new AbortController(),{signal}=controller;
 const panel=doc.createElement('div');panel.id='sentence-mistake-popover';panel.className='sentence-mistake-popover';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','这句话关联的历史错题');panel.tabIndex=-1;doc.body.append(panel);
 let active=null,pinned=false,suppressed=null,timer;
 const close=()=>{clearTimeout(timer);active?.querySelector('[data-sentence-mistakes]')?.setAttribute('aria-expanded','false');active?.classList.remove('sentence-popover-open');active=null;pinned=false;panel.hidden=true;};
 const deferClose=()=>{clearTimeout(timer);if(!pinned)timer=setTimeout(close,220);};
 const dismiss=()=>{suppressed=active;close();};
 const open=(el,event,stick=false)=>{
  clearTimeout(timer);if(active!==el){close();panel.innerHTML=el.querySelector('.sentence-mistake-template')?.innerHTML??'';active=el;}
  if(!panel.innerHTML)return;pinned=stick||pinned;panel.hidden=false;el.classList.add('sentence-popover-open');el.querySelector('[data-sentence-mistakes]')?.setAttribute('aria-expanded','true');
  const r=(el.querySelector('[data-sentence-mistakes]')??el).getBoundingClientRect(),box=panel.getBoundingClientRect();
  const x=event?.clientX??r.left,y=event?.clientY??r.bottom;
  panel.style.left=Math.max(12,Math.min(x+12,win.innerWidth-box.width-12))+'px';
  panel.style.top=Math.max(12,Math.min(y+16+box.height>win.innerHeight?y-box.height-12:y+16,win.innerHeight-box.height-12))+'px';
 };
 root.addEventListener('pointerover',event=>{if(panel.contains(event.target)){clearTimeout(timer);return;}const el=event.target.closest?.('.evidence-sentence[data-has-mistakes]');if(el&&el!==suppressed){clearTimeout(timer);if(active!==el)open(el,event);}},{signal});
 root.addEventListener('pointerout',event=>{if(suppressed?.contains(event.target)&&!suppressed.contains(event.relatedTarget))suppressed=null;if(active&&(active.contains(event.target)||panel.contains(event.target))&&!active.contains(event.relatedTarget)&&!panel.contains(event.relatedTarget))deferClose();},{signal});
 root.addEventListener('focusin',event=>{if(panel.contains(event.target)){clearTimeout(timer);return;}const el=event.target.closest?.('.evidence-sentence[data-has-mistakes]');if(el&&el!==suppressed)open(el);},{signal});
 root.addEventListener('focusout',event=>{if(active&&!active.contains(event.relatedTarget)&&!panel.contains(event.relatedTarget))deferClose();},{signal});
 root.addEventListener('click',event=>{
  const badge=event.target.closest?.('[data-sentence-mistakes]');
  if(badge){const el=badge.closest('.evidence-sentence');if(active===el&&pinned)dismiss();else{suppressed=null;open(el,null,true);}return;}
  const retry=event.target.closest?.('[data-sentence-review-question]');if(retry){const id=retry.dataset.sentenceReviewQuestion;close();root.dispatchEvent(new win.CustomEvent('sentence-mistake-open',{detail:id}));return;}
  if(event.target.closest?.('[data-close-sentence-popover]')||active&&!active.contains(event.target)&&!panel.contains(event.target))dismiss();
 },{signal});
 root.addEventListener('keydown',event=>{if(!active)return;if(event.key==='Escape'){const badge=active.querySelector('[data-sentence-mistakes]');dismiss();badge?.focus();event.preventDefault();}else if(event.key==='ArrowDown'&&event.target.matches?.('[data-sentence-mistakes]')){pinned=true;panel.querySelector('[data-sentence-review-question]')?.focus();event.preventDefault();}},{signal});
 root.addEventListener('scroll',event=>{if(!panel.contains(event.target))close();},{signal,capture:true});win.addEventListener('resize',close,{signal});
 const observer=new win.MutationObserver(()=>{if(active&&!active.isConnected)close();});observer.observe(doc.body,{childList:true,subtree:true});
 const destroy=()=>{controller.abort();observer.disconnect();clearTimeout(timer);panel.remove();popoverInstallations.delete(root);};popoverInstallations.set(root,destroy);return destroy;
}
export function explanationLinks(catalog,questionId){
 const ids=catalog.questions[questionId]?.sentences??[];
 return ids.length?`<div class="explanation-links"><span>对应解释：</span>${ids.map(id=>{const s=catalog.sentences[id];return `<button type="button" class="small-button" data-explanation-sentence="${id}" data-explanation-topic="${esc(s.topic)}">§${esc(s.topic)} · ${esc(s.text.slice(0,56))}${s.text.length>56?'…':''}</button>`;}).join('')}</div>`:'';
}
export function focusSentence(id){const el=document.getElementById('sentence-'+id);if(el){el.scrollIntoView({block:'center',behavior:'instant'});el.focus({preventScroll:true});el.classList.add('sentence-target');setTimeout(()=>el.classList.remove('sentence-target'),2400);}}
