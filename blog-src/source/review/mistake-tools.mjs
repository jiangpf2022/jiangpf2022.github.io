const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mistakeRanking(entries,topics){
  const ranks=new Map();
  for(const entry of entries)for(const id of new Set(entry.topicIds??[])){
    const topic=topics.find(t=>String(t.id)===String(id));if(!topic)continue;
    const rank=ranks.get(String(id))??{id:topic.id,title:topic.title,errors:0,questions:0,pending:0};
    rank.errors+=entry.topicWrongCounts?.[id]??entry.wrongCount;rank.questions++;rank.pending+=Number(entry.pending);ranks.set(String(id),rank);
  }
  return [...ranks.values()].sort((a,b)=>b.errors-a.errors||b.pending-a.pending||String(a.id).localeCompare(String(b.id)));
}
export function mistakeQueue(entries,{scope='pending',topic='all'}={}){
  return entries.filter(e=>(scope==='all'||e.pending)&&(topic==='all'||e.topicIds?.some(id=>String(id)===String(topic)))).sort((a,b)=>b.wrongCount-a.wrongCount||a.id.localeCompare(b.id));
}
export function summaryMarkup(entries,topics){
  const ranks=mistakeRanking(entries,topics),pending=entries.filter(e=>e.pending).length,total=entries.reduce((n,e)=>n+e.wrongCount,0),unmapped=entries.filter(e=>!e.topicIds?.length).length;
  const advice=ranks.filter(t=>t.pending>0).slice(0,3).map(t=>`「${t.title}」累计错 ${t.errors} 次，${t.pending} 道仍需重刷`).join('；');
  return `<section class="mistake-summary"><h3>薄弱知识点与复习建议</h3><p>累计 ${entries.length} 道错题 · 错误 ${total} 次 · 待巩固 ${pending} 道 · 已订正 ${entries.length-pending} 道。</p>${advice?`<p class="review-advice">优先复习：${esc(advice)}。建议先重刷这些知识点的错题，再回读笔记，最后做一次本课测验。</p>`:entries.length?`<p class="review-advice">${pending?'请优先重刷尚未订正的综合试卷题，再回看相关原题。':'当前错题均已订正。可以选择“所有历史错题”复测，重点关注下方累计错误次数较多的知识点。'}</p>`:'<p class="help">做题后，这里会根据实际错误记录整理复习重点。</p>'}<p class="help">一次提交计一次错误；跨知识点题分别计入相关知识点，次数不宜相加作为错题总数。书面题按你的自评记录统计。${unmapped?`${unmapped} 道综合试卷题未归入单一知识点，保留在错题队列中。`:''}</p>${ranks.length?`<div class="weak-topic-list">${ranks.slice(0,5).map(rankRow).join('')}</div>${ranks.length>5?`<details><summary>展开全部 ${ranks.length} 个薄弱知识点</summary><div class="weak-topic-list">${ranks.slice(5).map(rankRow).join('')}</div></details>`:''}`:''}<div class="mistake-filters"><label>重刷范围<select id="mistake-scope"><option value="pending">只刷尚未订正的错题 (${pending})</option><option value="all">所有历史错题 (${entries.length})</option></select></label><label>知识点<select id="mistake-topic"><option value="all">全部知识点</option>${ranks.map(t=>`<option value="${esc(t.id)}">${esc(t.id)} · ${esc(t.title)}（错 ${t.errors} 次）</option>`).join('')}</select></label><button class="primary" data-mistake-start ${entries.length?'':'disabled'}>开始只刷错题</button></div></section>`;
}
function rankRow(t){return `<div class="weak-topic"><div><b>§${esc(t.id)} · ${esc(t.title)}</b><small>${t.questions} 道错题 · ${t.pending} 道待巩固</small></div><strong>错 ${t.errors} 次</strong><button class="small-button" data-weak-topic="${esc(t.id)}">回读知识点</button></div>`;}
