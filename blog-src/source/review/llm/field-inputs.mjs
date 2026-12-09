const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const verdict=value=>/^(true|false)$/i.test(String(value??'').trim())?String(value).trim().toLowerCase():null;
export const isBooleanField=(q,index)=>q.kind==='fields'&&verdict(q.answer[index])!==null;
export const isBooleanChoice=q=>q.kind==='choice'&&Object.values(q.choices).length===2&&new Set(Object.values(q.choices).map(verdict)).size===2&&Object.values(q.choices).every(v=>verdict(v)!==null);

export function fieldsMarkup(q,draft=[],disabled=false){
 return `<div class="fields-grid">${q.answer.map((_,i)=>{
  if(!isBooleanField(q,i))return `<label>(${i+1})<input type="text" data-q="${esc(q.id)}" data-field="${i}" value="${esc(draft[i]??'')}" autocomplete="off" ${disabled?'disabled':''}></label>`;
  const number=i+1,statement=q.prompt.match(new RegExp(`(?:^|\\s)${number}\\.\\s+([\\s\\S]*?)\\s*\\(${number}\\)(?=\\s|$)`))?.[1];
  return `<fieldset class="boolean-field"><legend>(${number})${statement?' '+esc(statement):''}</legend><div class="boolean-options">${['True','False'].map(value=>`<label class="option ${verdict(draft[i])===verdict(value)?'chosen':''}"><input type="radio" name="${esc(q.id)}-field-${i}" data-q="${esc(q.id)}" data-field="${i}" value="${value}" ${verdict(draft[i])===verdict(value)?'checked':''} ${disabled?'disabled':''}><span>${value}</span></label>`).join('')}</div></fieldset>`;
 }).join('')}</div>`;
}

// A radio pair contributes one value, including an empty slot until selected.
export function collectFieldValues(q,inputs){
 return q.answer.map((_,i)=>String(inputs.find(input=>Number(input.dataset.field)===i&&(!isBooleanField(q,i)||input.checked))?.value??''));
}
