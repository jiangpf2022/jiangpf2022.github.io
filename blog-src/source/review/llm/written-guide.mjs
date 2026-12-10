import {sentenceCounts,sentenceMarkup} from '../sentence-attention.mjs?v=bilingual-20261208a';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mergeWrittenGuide(data,bank){
 if(bank.version!==1||bank.units?.length!==20)throw Error('问答知识点格式错误');
 const ids=new Set(data.questions.map(q=>q.id));
 for(const q of bank.questions){if(ids.has(q.id))throw Error('问答知识点题号重复');ids.add(q.id);}
 const old=data.writtenCollections.filter(g=>g.featured);
 return {...data,questions:[...data.questions,...bank.questions],legacyWrittenGroups:old,writtenCollections:[...bank.units.map(u=>({...u,featured:true})),...data.writtenCollections.filter(g=>!g.featured)],quizzes:data.quizzes.map(g=>({...g,scope:bank.quizScopes.find(s=>s.id===g.id)})),lessonQuizzes:bank.lessonQuizzes};
}
export function mergeWrittenEvidence(catalog,bank){
 const c=structuredClone(catalog);
 for(const p of bank.principles){c.sentences[p.id]={topic:p.topic,text:p.text,origin:'written-knowledge'};c.translations.sentences[p.id]={source:p.text,text:p.translation};c.topics[p.topic].readingBlocks.push({kind:'prose',sentences:[p.id]});}
 for(const q of bank.questions)c.questions[q.id]={sentences:q.evidence,parts:q.partEvidence};
 return c;
}
export function prepareWrittenGuideState(state,data){
 if(state.writtenGuideVersion===1)return state;
 for(const old of data.legacyWrittenGroups??[]){
  const qid=old.questions[state.positions[`written-${old.id}`]??0],unit=data.writtenCollections.find(g=>g.featured&&g.questions.includes(qid));
  if(!unit)continue;
  state.positions[`written-${unit.id}`]??=unit.questions.indexOf(qid);
  if(state.view==='written'&&state.selected.written===old.id){state.selected.written=unit.id;state.positions[`written-${unit.id}`]=unit.questions.indexOf(qid);}
 }
 state.writtenGuideVersion=1;return state;
}
const pair=([en,zh])=>`<p lang="en">${esc(en)}</p><p class="note-translation" lang="zh-CN">${esc(zh)}</p>`;
export function answerMethodMarkup(unit,catalog,entries,{open=true}={}){
 if(!unit.core)return '';
 const counts=sentenceCounts(catalog,entries),facts=unit.core.map(id=>`<div class="bilingual-paragraph"><p lang="en">${sentenceMarkup(catalog,id,counts)}</p><p class="note-translation" lang="zh-CN">${sentenceMarkup(catalog,id,counts,'zh-CN')}</p></div>`).join('');
 return `<details class="answer-method" data-method-unit="${unit.id}" ${open?'open':''}><summary>知识点与答题方法 · ${esc(unit.chinese)}</summary><div class="method-body"><h3>${esc(unit.title)}</h3>${pair(unit.trigger)}<h4>Essential principles · 必须掌握的原理</h4><p class="help">关联题错 1–3 次标橙，4 次及以上标红；悬停标色句可回看错题。</p>${facts}<h4>How to answer · 按这四步组织答案</h4><ol class="answer-steps">${unit.steps.map(s=>`<li>${pair(s)}</li>`).join('')}</ol><h4>Answer framework · 英文答题框架</h4><div class="answer-framework">${pair(unit.framework)}</div><h4>Scoring checkpoints · 得分检查</h4><ul>${unit.scoring.map(s=>`<li>${pair(s)}</li>`).join('')}</ul><h4>Common mistakes · 常见失分点</h4><ul>${unit.pitfalls.map(s=>`<li>${pair(s)}</li>`).join('')}</ul><div class="method-actions">${unit.topics.map(id=>`<button class="small-button" data-topic="${id}">回读知识点 §${id}</button>`).join('')}<a class="file-button" href="#written-practice">开始本知识点练习 · ${unit.questions.length} 题</a></div></div></details>`;
}
