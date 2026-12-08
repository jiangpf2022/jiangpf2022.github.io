const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const attentionLevel=n=>n>3?'red':n>0?'orange':'none';
export function sentenceCounts(catalog,entries){
 const counts=new Map(),seen=new Set();
 for(const e of entries){
  if(seen.has(e.id))continue;seen.add(e.id);
  const targets=e.sentenceWrongCounts??Object.fromEntries((catalog.questions[e.id]?.sentences??[]).map(id=>[id,e.wrongCount]));
  for(const [id,n] of Object.entries(targets)){
   if(!catalog.sentences[id]||!Number.isSafeInteger(n)||n<=0)continue;
   const c=counts.get(id)??{count:0,questions:[]};c.count+=n;c.questions.push({id:e.id,count:n});counts.set(id,c);
  }
 }
 return counts;
}
export function evidenceTopics(catalog,id){return [...new Set((catalog.questions[id]?.sentences??[]).map(s=>catalog.sentences[s]?.topic).filter(t=>t!==undefined))];}
export function evidenceEntries(catalog,entries){return entries.map(e=>{const topicIds=evidenceTopics(catalog,e.id);return topicIds.length?{...e,topicIds}:e;});}
export function sentenceMarkup(catalog,id,counts){
 const sentence=catalog.sentences[id];if(!sentence)return '';
 const stat=counts.get(id),n=stat?.count??0,level=attentionLevel(n);
 const body=esc(sentence.text);
 return `<span id="sentence-${id}" data-sentence-id="${id}" tabindex="-1" class="evidence-sentence ${level==='none'?'':`attention-${level}`}"${n?` title="关联 ${stat.questions.length} 道题，累计答错 ${n} 次"`:''}>${body}${n?`<small class="sentence-error-count" aria-label="关联题累计答错 ${n} 次">关联题错 ${n} 次</small>`:''}</span>`;
}
export function notesMarkup(catalog,topicId,entries){
 const topic=catalog.topics[String(topicId)];if(!topic)return '';
 const counts=sentenceCounts(catalog,entries),render=block=>`<${block.kind==='pre'?'pre':'p'}>${block.sentences.map(id=>sentenceMarkup(catalog,id,counts)).join(block.kind==='pre'?'\n':' ')}</${block.kind==='pre'?'pre':'p'}>`;
 const blocks=topic.readingBlocks??topic.blocks,figures=topic.figures??[];
 const figure=f=>`<figure class="lecture-figure"><a href="${esc(f.path)}" target="_blank" rel="noopener" aria-label="Enlarge: ${esc(f.title)}"><img src="${esc(f.path)}" width="${f.width}" height="${f.height}" loading="lazy" decoding="async" alt="${esc(f.alt)}"></a><figcaption><strong>${esc(f.title)}</strong><span>${esc(f.caption)}</span><small>${esc(f.source)} · Click to enlarge</small></figcaption></figure>`;
 const slots=new Map();figures.forEach((f,i)=>{const at=Math.min(blocks.length,Math.max(1,Math.round((i+1)*blocks.length/(figures.length+1))));slots.set(at,[...(slots.get(at)??[]),f]);});
 return `<div class="sentence-legend"><span class="legend-orange">橙色：关联题错 1–3 次</span><span class="legend-red">红色：关联题错 4 次及以上</span><small>按解释句累计；答对后保留历史次数。</small></div><div class="evidence-notes" lang="en">${topic.introduction?`<p class="topic-introduction">${esc(topic.introduction)}</p>`:''}${blocks.map((b,i)=>render(b)+(slots.get(i+1)??[]).map(figure).join('')).join('')}</div>`;
}
export function explanationLinks(catalog,questionId){
 const ids=catalog.questions[questionId]?.sentences??[];
 return ids.length?`<div class="explanation-links"><span>对应解释：</span>${ids.map(id=>{const s=catalog.sentences[id];return `<button type="button" class="small-button" data-explanation-sentence="${id}" data-explanation-topic="${esc(s.topic)}">§${esc(s.topic)} · ${esc(s.text.slice(0,56))}${s.text.length>56?'…':''}</button>`;}).join('')}</div>`:'';
}
export function focusSentence(id){const el=document.getElementById('sentence-'+id);if(el){el.scrollIntoView({block:'center',behavior:'instant'});el.focus({preventScroll:true});el.classList.add('sentence-target');setTimeout(()=>el.classList.remove('sentence-target'),2400);}}
