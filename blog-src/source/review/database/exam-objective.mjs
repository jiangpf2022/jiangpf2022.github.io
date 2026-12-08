import {packWritten,unpackWritten} from '../written-parts.mjs?v=checkpoint-20261207';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const isObjective=q=>['choice','composite','tf'].includes(q.kind);
export const valuesOf=(q,raw)=>q.kind==='composite'?unpackWritten(q,raw).values:[String(raw??'')];
export const packObjective=(q,values)=>q.kind==='composite'?packWritten(values):values[0];
const equal=(p,value)=>p.type==='number'?/^[-+]?\d+(?:\.\d+)?$/.test(String(value??'').replaceAll(',','').trim())&&Number(String(value).replaceAll(',',''))===Number(p.answer):value===p.answer;
export function objectiveErrors(q,raw){if(q.kind==='tf')return q.statements.filter(st=>raw?.[st.id]!==q.answers[st.id]).map(st=>st.id);if(q.kind==='choice')return q.answers.includes(raw)?[]:['answer'];const values=valuesOf(q,raw);return q.subparts.filter((p,i)=>!equal(p,values[i])).map(p=>p.id);}
export const objectiveScore=(q,raw)=>q.kind==='choice'?(objectiveErrors(q,raw).length?0:q.points):q.points-objectiveErrors(q,raw).length;
export const objectiveComplete=(q,raw)=>q.kind==='tf'?q.statements.every(st=>typeof raw?.[st.id]==='boolean'):valuesOf(q,raw).every(v=>v.trim());
export function objectiveMarkup(q,values,{prefix,attrs,disabled=false}){
 const fields=q.kind==='choice'?[{id:'answer',prompt:'Select the best answer.',choices:q.choices}]:q.subparts;
 return fields.map((p,i)=>`<fieldset class="written-part"><legend>${q.kind==='composite'?`(${esc(p.id)}) `:''}${esc(p.prompt)}</legend>${p.choices?Object.entries(p.choices).map(([letter,text])=>`<label class="option"><input type="radio" name="${esc(prefix)}-${i}" ${attrs(i)} value="${letter}" ${values[i]===letter?'checked':''} ${disabled?'disabled':''}><span><b>${letter}</b> ${esc(text)}</span></label>`).join(''):`<label for="${esc(prefix)}-${i}">Answer to part (${esc(p.id)})</label><input id="${esc(prefix)}-${i}" class="exam-number" type="text" inputmode="decimal" maxlength="100" ${attrs(i)} value="${esc(values[i]??'')}" ${disabled?'disabled':''}>`}</fieldset>`).join('');
}
