// Render source prose, code/data blocks and relational-algebra subscripts safely.
// No authored HTML, remote math service or answer data is evaluated.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function promptInline(value){
 let s=String(value??'');
 // The review-PDF extractor writes sigma subscripts without braces. Recover only
 // a selection predicate immediately followed by its relation parentheses.
 s=s.replace(/σ(?!_\{)([a-zA-Z_]+\s*(?:=|≥|≤|>|<)[^(\n]+)\(/g,'σ_{$1}(');
 return esc(s).replace(/([σπρ])_\{([^{}]+)\}/g,'<span class="relational-math">$1<sub>$2</sub></span>');
}
export function paperPromptMarkup(value,{className='exam-prompt',locked=false}={}){
 const blocks=String(value??'').trim().split(/\n\s*\n/).filter(Boolean).map(block=>{
  const code=/^\s*(?:SELECT\b|WITH\b|FROM\b|GROUP BY\b|\{|\[|\d+\s+<T|T\d:|[A-Z]\s*=\s*[a-z_]+\(|request\s+\d|root:|leaves:|[rw]\d\(|[a-z_]+\s{2,}[\dA-Z]|[a-z_]+\n[a-z_]+\s{2,})/i.test(block)||/\n\s*(?:V\(|\d+\s+<T|[a-z_]+\s{2,}\d)/.test(block);
  return code?`<pre class="paper-data">${promptInline(block)}</pre>`:`<p>${promptInline(block.replace(/\s*\n\s*/g,' '))}</p>`;
 }).join('');
 return `<div class="${esc(className)} paper-prompt${locked?' locked-description':''}" lang="en">${blocks}</div>`;
}
