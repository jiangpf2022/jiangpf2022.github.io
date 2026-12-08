// Keep the old whole-question answer alongside new per-part answers.
const PREFIX='@@review-parts-v1@@';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const partsOf=q=>q.subparts?.length?q.subparts:[{id:'answer',prompt:'你的解答与推导'}];
export function parseWritten(text){
 const matches=[...text.matchAll(/^\s*\(([a-h])\)\s*(?:\[[^\]]+\]\s*)?/gm)];
 return matches.length>1?{context:text.slice(0,matches[0].index).trim(),subparts:matches.map((m,i)=>({id:m[1],prompt:text.slice(m.index+m[0].length,matches[i+1]?.index??text.length).trim()}))}:{context:text};
}
export function unpackWritten(q,raw){
 const n=partsOf(q).length;let values=[],legacy='';
 if(typeof raw==='string'){
  if(raw.startsWith(PREFIX)){try{const p=JSON.parse(raw.slice(PREFIX.length));values=Array.isArray(p.values)?p.values:[];legacy=typeof p.legacy==='string'?p.legacy:'';}catch{legacy=raw;}}
  else if(n===1)values=[raw];else legacy=raw;
 }else if(Array.isArray(raw)){
  if(n>1&&raw.length===1)legacy=String(raw[0]??'');
  else{values=raw.slice(0,n);legacy=String(raw[n]??'');}
 }
 return {values:Array.from({length:n},(_,i)=>String(values[i]??'')),legacy};
}
export function writtenArray(q,raw){const {values,legacy}=unpackWritten(q,raw);return legacy?[...values,legacy]:values;}
export function packWritten(values,legacy=''){return values.length===1&&!legacy?values[0]:PREFIX+JSON.stringify({values,legacy});}
export function writtenComplete(q,raw){const {values,legacy}=unpackWritten(q,raw);return values.every(v=>v.trim())||Boolean(legacy.trim()&&values.every(v=>!v.trim()));}
export function writtenDisplay(q,raw){const {values,legacy}=unpackWritten(q,raw);return [legacy?`更新前整题答案：\n${legacy}`:'',...partsOf(q).map((p,i)=>values[i]?`(${p.id}) ${values[i]}`:'')].filter(Boolean).join('\n\n');}
export function writtenMarkup(q,raw,{prefix,attrs=()=>'',readonly=false}={}){
 const {values,legacy}=unpackWritten(q,raw),parts=partsOf(q);
 return `<div class="written-parts">${parts.map((p,i)=>`<section class="written-part"><label class="editor-label" for="${esc(prefix)}-${i}">${parts.length>1?`(${esc(p.id)}) `:''}${esc(p.prompt)}${p.points?` <small>· ${p.points} 分</small>`:''}</label><textarea id="${esc(prefix)}-${i}" class="exam-editor written-answer" maxlength="30000" ${attrs(i)} ${readonly?'readonly':''} placeholder="写下本小题的答案、计算步骤与单位…">${esc(values[i])}</textarea></section>`).join('')}${legacy?`<details class="legacy-answer" open><summary>更新前的整题答案（已保留，可复制到各小题）</summary><textarea aria-label="更新前的整题答案" class="exam-editor" readonly>${esc(legacy)}</textarea></details>`:''}</div>`;
}
