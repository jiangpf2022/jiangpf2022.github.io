const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function requiredTopics(catalog,keys,fallback=[]){
 const ids=[...new Set(keys.flatMap(key=>(catalog.questions[key]?.sentences??[]).map(id=>catalog.sentences[id]?.topic)).filter(v=>v!==undefined).map(String))];
 return ids.length?ids:[...new Set(fallback.map(String))];
}
export function accessState(read,topics){
 const required=[...new Set(topics.map(String))],done=required.filter(id=>read[id]===true),missing=required.filter(id=>read[id]!==true);
 return {required,done,missing,total:required.length,count:done.length,percent:required.length?Math.floor(100*done.length/required.length):100,unlocked:missing.length===0};
}
export function unlockLabel(g){return `${g.unlocked?'🔓':'🔒'} 解锁进度 ${g.percent}%（${g.count}/${g.total} ${g.unit??'知识点'}）`;}
export function lockMarkup(g,topics,{title='本题尚未解锁',preview='',topicAttribute='data-topic'}={}){
 const list=g.missing.map(id=>{const t=topics.find(t=>String(t.id)===id);return `<button class="missing-topic" ${topicAttribute}="${esc(id)}">${esc(id)} · ${esc(t?.title??'对应知识点')}</button>`;});
 return `<section class="locked-practice" aria-label="${esc(title)}"><div class="locked-description" aria-hidden="true">${esc(preview||'复习对应知识点后，题目内容将在这里显示。')}</div><div class="lock-message"><span class="lock-icon" aria-hidden="true">🔒</span><h3>${esc(title)}</h3><p>${esc(unlockLabel(g))}</p><p>先完成下列知识点的阅读，再返回作答。已保存的作答与错题记录会保留。</p><div class="missing-topics">${list.slice(0,5).join('')}${list.length>5?`<details><summary>其余 ${list.length-5} 个待复习知识点</summary>${list.slice(5).join('')}</details>`:''}</div></div></section>`;
}
