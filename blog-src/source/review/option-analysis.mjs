import {promptInline} from './paper-prompt.mjs?v=paper-fidelity-20261210';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Callers must explicitly confirm submission; never render answers in an unfinished form.
export function optionAnalysisMarkup(bank,key,{submitted=false,partIds=null}={}){
 if(!submitted)return '';
 const entry=bank?.questions?.[key];if(!entry)return '';
 const parts=entry.parts.filter(p=>!partIds||partIds.includes(p.id));if(!parts.length)return '';
 return `<section class="option-analysis" aria-label="逐选项中文解析" lang="zh-CN"><h4>逐选项中文解析</h4>${parts.map(p=>`<section class="option-analysis-part">${p.prompt?`<h5>${p.id==='answer'?'':`(${esc(p.id)}) `}${promptInline(p.prompt)}</h5>`:''}${Object.entries(p.options).map(([key,o])=>`<div class="option-analysis-row ${o.correct?'analysis-correct':'analysis-incorrect'}"><div class="option-analysis-label"><b>${esc(key)}</b><span>${o.correct?'正确选项':'不应选择'}</span></div><p class="option-analysis-text" lang="en">${promptInline(o.text)}</p><p>${esc(o.explanation)}</p></div>`).join('')}${p.derivation?`<p class="option-derivation">${esc(p.derivation)}</p>`:''}</section>`).join('')}</section>`;
}

export function applyDisplayCorrections(data,bank){
 const corrections=bank?.displayCorrections??{};
 return {...data,questions:data.questions.map(q=>corrections[q.id]?{...q,...corrections[q.id]}:q)};
}
