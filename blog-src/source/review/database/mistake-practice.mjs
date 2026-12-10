import {paperPromptMarkup} from '../paper-prompt.mjs?v=paper-fidelity-20261210';
import {valuesOf,packObjective,objectiveErrors,objectiveScore,objectiveMarkup} from './exam-objective.mjs?v=papers-20261208b';
import {checkpointSchemaMarkup,examSchemaMarkup} from './schema.mjs?v=final-practice-20261209';
import {mistakeQueue,summaryMarkup,mistakeRanking} from '../mistake-tools.mjs?v=subparts-20261210d';
import {gradePracticeSQL} from './exam.mjs?v=paper-fidelity-20261210';
import {writtenMarkup,writtenComplete,packWritten,unpackWritten} from '../written-parts.mjs?v=checkpoint-20261207';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let controller;
export function entries(core,state,courses,exams){
 const all=[];
 for(const t of core.topics)for(const q of t.questions){const a=state.answers[q.id];if(a?.wasWrong)all.push({id:'core:'+q.id,type:'core',q,t,topicIds:[t.id],wrongCount:a.wrongCount||1,pending:!a.history.at(-1)?.correct});}
 for(const c of courses)for(const q of c.questions){const a=state.checkpoints[c.lesson]?.entries[q.id];if(a?.wasWrong)all.push({id:`cp:${c.lesson}:${q.id}`,type:'cp',q,c,topicIds:q.relatedTopics??[],wrongCount:a.wrongCount||1,pending:!(a.corrected??a.history.at(-1)?.correct)});}
 for(const exam of exams)for(const q of exam.questions){const a=state.exams[exam.id]?.mistakes[q.id];if(a?.wasWrong)all.push({id:`exam:${exam.id}:${q.id}`,type:'exam',q,exam,topicIds:[],wrongCount:a.wrongCount||1,pending:!a.corrected});}
 return all;
}
export {summaryMarkup,mistakeRanking};
export function start(records,scope,topic){const queue=mistakeQueue(records,{scope,topic});return queue.length?{ids:queue.map(e=>e.id),index:0,done:{},drafts:{},results:{}}:null;}
export function validate(input,records){
 if(!input||typeof input!=='object'||!Array.isArray(input.ids))return null;
 const known=new Set(records.map(e=>e.id)),ids=[...new Set(input.ids.filter(id=>known.has(id)))].slice(0,900);if(!ids.length)return null;
 const s={ids,index:Math.max(0,Math.min(ids.length,Number.isInteger(input.index)?input.index:0)),done:{},drafts:{},results:{}};
 for(const id of ids){if(input.done?.[id]===true)s.done[id]=true;const draft=input.drafts?.[id];if(Array.isArray(draft))s.drafts[id]=draft.slice(0,20).map(x=>String(x).slice(0,60000));const r=input.results?.[id];if(r&&typeof r==='object'&&typeof r.at==='string')s.results[id]={correct:typeof r.correct==='boolean'?r.correct:null,at:r.at.slice(0,40),score:Number.isFinite(r.score)?Math.max(0,Math.min(5,r.score)):null,selfMarked:r.selfMarked===true};}
 return s;
}
export function unmount(){controller?.abort();}
export function mount({root,core,state,courses,exams,onSave,onExit,onTopic,explain=()=>'',mapEntries=rows=>rows,access=()=>({unlocked:true}),lock=()=>'',optionExplain=()=>'',partsMarkup=()=>''}){
 unmount();controller=new AbortController();const {signal}=controller,session=state.mistakePractice;
 let busy=false;
 const all=()=>mapEntries(entries(core,state,courses,exams)),current=()=>all().find(e=>e.id===session.ids[session.index]);
 function commit(e,answer,correct,score=null){
  const at=new Date().toISOString();
  if(e.type==='core'){
   const a=state.answers[e.q.id];a.history.push({choice:answer[0],correct,at});a.history=a.history.slice(-50);a.reviewing=false;if(!correct){a.wasWrong=true;a.wrongCount=(a.wrongCount||0)+1;}
  }else if(e.type==='cp'){
   const a=state.checkpoints[e.c.lesson].entries[e.q.id];const response=Object.keys(e.q.choices).length?answer:packWritten(unpackWritten(e.q,answer).values,unpackWritten(e.q,answer).legacy);a.history.push({answer:response,correct,at});a.history=a.history.slice(-50);a.draft=response;a.reviewing=false;if(correct===false){a.wasWrong=true;a.wrongCount=(a.wrongCount||0)+1;}
  }else if(correct!==null){const a=state.exams[e.exam.id].mistakes[e.q.id];a.corrected=correct;a.score=score??(correct?e.q.points:0);a.at=at;if(!correct)a.wrongCount=(a.wrongCount||0)+1;if(['tf','choice','composite'].includes(e.q.kind)){const raw=e.q.kind==='tf'?Object.fromEntries(e.q.statements.map((st,i)=>[st.id,answer[i]==='true'])):packObjective(e.q,answer);a.partWrongCounts??={};for(const id of objectiveErrors(e.q,raw))a.partWrongCounts[id]=(a.partWrongCounts[id]??0)+1;}}
  session.results[e.id]={correct,score,at};session.done[e.id]=true;onSave();
 }
 function markWritten(e,correct){
  const result=session.results[e.id];if(!result||result.selfMarked)return;
  if(e.type==='cp'){const a=state.checkpoints[e.c.lesson].entries[e.q.id];a.history.at(-1).correct=correct;if(!correct)a.wrongCount=(a.wrongCount||0)+1;}
  else if(e.type==='exam'){const a=state.exams[e.exam.id].mistakes[e.q.id];a.corrected=correct;a.score=correct?e.q.points:0;a.at=new Date().toISOString();if(!correct)a.wrongCount=(a.wrongCount||0)+1;}
  result.correct=correct;result.selfMarked=true;onSave();render();
 }
 function render(){
  const done=Object.keys(session.done).length;
  if(session.index>=session.ids.length){const pending=session.ids.filter(id=>all().find(e=>e.id===id)?.pending).length;root.innerHTML=`<section class="mistake-session"><h2>本轮错题重刷完成</h2><p>本轮提交 ${done}/${session.ids.length} 道 · 仍需巩固 ${pending} 道。</p><button data-mp-exit class="primary">返回错题总结</button></section>${summaryMarkup(all(),core.topics)}`;return;}
  const e=current();if(!e){onExit();return;}const q=e.q,result=session.results[e.id],draft=session.drafts[e.id]??[],kind=e.type==='core'?'choice':q.kind;
  const split=partsMarkup(e);if(split){root.innerHTML=`<article class="mistake-session"><h2>错题重刷 · ${session.index+1}/${session.ids.length}</h2><div class="session-nav"><button data-mp-exit>返回错题记录</button><button data-mp-step="-1" ${session.index===0?'disabled':''}>上一道错题</button><button data-mp-step="1">下一道错题</button></div>${split}</article>`;return;}
  if(!access(e).unlocked){root.innerHTML=`<article class="mistake-session"><h2>错题重刷 · ${session.index+1}/${session.ids.length}</h2>${lock(e)}<div class="session-nav"><button data-mp-exit>返回错题记录</button><button data-mp-step="1">下一题</button></div></article>`;return;}
  const params=e.type==='cp'?state.checkpoints[e.c.lesson]?.parameters??{}:{};
  const replace=t=>String(t??'').replace(/\{\{(\w+)\}\}/g,(_,k)=>params[k]??`{{${k}}}`);
  const choices=e.type==='core'||e.type==='cp'||kind==='choice'?q.choices:null;
  let inputs='';
  if(choices&&Object.keys(choices).length)inputs=Object.entries(choices).map(([letter,text])=>`<label class="option"><input type="${q.multiple?'checkbox':'radio'}" name="mp-choice" value="${letter}" ${draft.includes(letter)?'checked':''} ${result?'disabled':''}><span><b>${letter}</b>${esc(replace(text))}</span></label>`).join('');
  else if(kind==='composite')inputs=objectiveMarkup(q,draft,{prefix:'mp-objective',attrs:i=>`data-mp-field="${i}"`,disabled:Boolean(result)});
  else if(kind==='tf')inputs=q.statements.map((st,i)=>`<fieldset class="tf-statement"><legend>(${st.id}) ${esc(st.text)}</legend>${['true','false'].map(v=>`<label><input type="radio" name="mp-tf-${i}" data-mp-field="${i}" value="${v}" ${draft[i]===v?'checked':''} ${result?'disabled':''}> ${v==='true'?'True':'False'}</label>`).join('')}</fieldset>`).join('');
  else if(kind==='written')inputs=writtenMarkup({...q,subparts:q.subparts?.map(p=>({...p,prompt:replace(p.prompt)}))},draft,{prefix:'mp-text',attrs:i=>`data-mp-written="${i}"`,readonly:Boolean(result)});
  else inputs=`<label for="mp-text">${kind==='sql'?'你的 SQL（PostgreSQL）':'你的解答与推导'}</label><textarea id="mp-text" class="exam-editor" maxlength="60000" ${result?'readonly':''}>${esc(draft[0]??'')}</textarea>`;
  const answer=kind==='choice'?(e.type==='core'?q.answer:q.answers.join('、')):kind==='tf'?Object.entries(q.answers).map(([k,v])=>`(${k}) ${v?'True':'False'}`).join('；'):'';
  const explanation=e.type==='core'?q.rationale:q.solution??'';
  root.innerHTML=`<article class="mistake-session"><h2>只刷错题 · ${session.index+1}/${session.ids.length}</h2><p>本轮已提交 ${done} 道 · 本题累计错 ${e.wrongCount} 次</p><progress value="${done}" max="${session.ids.length}" aria-label="错题重刷进度"></progress><div class="session-nav"><button data-mp-exit>退出重刷</button><button data-mp-step="-1" ${session.index===0?'disabled':''}>上一道错题</button><button data-mp-step="1" class="primary">${session.index===session.ids.length-1?'结束本轮并总结':'下一道错题 →'}</button></div><h3>${e.type==='core'?`知识点 ${e.t.id}`:e.type==='cp'?`Checkpoint · Lesson ${e.c.lesson}`:`${esc(e.exam.title)} · Q${q.id}`}</h3><p class="help">${e.topicIds.map(id=>{const t=core.topics.find(t=>t.id===id);return `§${id} ${esc(t?.title??'')}`;}).join('；')||'综合试卷题，未归入单一知识点'}</p>${e.type==='exam'?examSchemaMarkup(e.exam,q):e.type==='cp'?checkpointSchemaMarkup(q):''}${q.instructions?`<details class="source-instructions"><summary>原卷公共说明</summary>${paperPromptMarkup(q.instructions,{className:'paper-instructions'})}</details>`:''}${paperPromptMarkup(replace(q.context??q.prompt??q.text??q.title))}${e.type==='cp'&&q.origin!=='independent'&&!q.sourceHasSolution?`<details><summary>原题图表与版式</summary><a href="./lectures/l${String(e.c.lesson).padStart(2,'0')}-p${String(q.page).padStart(3,'0')}.jpg" target="_blank" rel="noopener">打开原课件第 ${q.page} 页</a></details>`:''}<form id="mp-form">${inputs}<div class="question-actions">${result?'<button type="button" data-mp-retry>再做一次</button>':`<button type="submit" class="primary" ${busy?'disabled':''}>${busy?'评分中…':kind==='sql'?'运行 SQL 并评分':'提交答案'}</button>`}</div></form>${result?`<section class="answer-feedback ${result.correct===false?'wrong':''}"><strong>${result.correct===null?'已提交 · 请对照解析自评':result.correct?'本次答对，已订正':'本次仍需巩固'}${result.score!==null?` · ${result.score}/${q.points??4}`:''}</strong>${answer?`<p>参考答案：${esc(answer)}</p>`:''}<pre class="page-text">${esc(replace(explanation))}</pre>${optionExplain(e)}${explain(e.id)}${kind==='written'&&!result.selfMarked?'<div class="question-actions"><button data-mp-self="true">核对后：已掌握</button><button data-mp-self="false">核对后：仍需重刷</button></div>':''}${e.type==='cp'&&q.solutionPages?.length?q.solutionPages.map(p=>`<a target="_blank" rel="noopener" href="./lectures/l${String(e.c.lesson).padStart(2,'0')}-p${String(p).padStart(3,'0')}.jpg">课件参考解 p.${p}</a>`).join(' · '):''}</section>`:'<p class="help">提交后才显示解析；书面题提交后对照参考解自评。</p>'}<div class="session-nav">${e.topicIds.map(id=>`<button data-mp-topic="${id}">回读知识点 ${id}</button>`).join('')}<button data-mp-step="1" class="primary">${session.index===session.ids.length-1?'结束本轮并总结':'下一道错题 →'}</button></div></article>`;
 }
 root.addEventListener('input',e=>{
  const currentEntry=current();if(!currentEntry||!access(currentEntry).unlocked)return;
  if(e.target.dataset.mpWritten!==undefined){const {values,legacy}=unpackWritten(currentEntry.q,session.drafts[currentEntry.id]);values[+e.target.dataset.mpWritten]=e.target.value;session.drafts[currentEntry.id]=legacy?[...values,legacy]:values;}
  else if(e.target.id==='mp-text')session.drafts[currentEntry.id]=[e.target.value];
  else if(e.target.name==='mp-choice')session.drafts[currentEntry.id]=[...root.querySelectorAll('[name="mp-choice"]:checked')].map(el=>el.value);
  else if(e.target.dataset.mpField!==undefined){session.drafts[currentEntry.id]??=[];session.drafts[currentEntry.id][+e.target.dataset.mpField]=e.target.value;}
  onSave();
 },{signal});
 root.addEventListener('submit',async event=>{
  if(event.target.id!=='mp-form')return;event.preventDefault();const e=current();if(!e||!access(e).unlocked||busy||session.results[e.id])return;
  const answer=session.drafts[e.id]??[],q=e.q,kind=e.type==='core'?'choice':q.kind;
  if(!answer.length||kind==='tf'&&!q.statements.every((_,i)=>['true','false'].includes(answer[i]))||kind==='composite'&&!q.subparts.every((_,i)=>answer[i]?.trim())||kind==='written'&&!writtenComplete(q,answer)||kind!=='choice'&&kind!=='tf'&&kind!=='written'&&!answer[0]?.trim()){alert('请完成本题后再提交');return;}
  try{
   if(kind==='sql'){busy=true;render();const grade=await gradePracticeSQL(e.exam.id,q.id,answer[0]);if(signal.aborted)return;commit(e,answer,grade.score===grade.total,grade.score);}
   else if(kind==='composite'){const score=objectiveScore(q,packObjective(q,answer));commit(e,answer,score===q.points,score);}
   else if(kind==='tf'){const score=q.statements.filter((st,i)=>String(q.answers[st.id])===answer[i]).length;commit(e,answer,score===q.points,score);}
   else if(kind==='choice'){const expected=e.type==='core'?[q.answer]:q.answers;commit(e,answer,JSON.stringify([...answer].sort())===JSON.stringify([...expected].sort()),e.type==='exam'?objectiveScore(q,answer[0]):null);}
   else commit(e,answer,null);
  }catch(error){alert(error.message);}finally{busy=false;if(!signal.aborted)render();}
 },{signal});
 root.addEventListener('click',event=>{
  const b=event.target.closest('button');if(!b||busy)return;
  if(b.hasAttribute('data-mp-exit')){onExit();return;}
  if(b.dataset.mpStep){session.index=Math.max(0,Math.min(session.ids.length,session.index+Number(b.dataset.mpStep)));onSave();render();root.scrollIntoView({block:'start'});}
  if(b.hasAttribute('data-mp-retry')){const e=current();if(!access(e).unlocked)return;delete session.results[e.id];session.drafts[e.id]=[];onSave();render();}
  if(b.dataset.mpSelf&&access(current()).unlocked)markWritten(current(),b.dataset.mpSelf==='true');
  if(b.dataset.mpTopic)onTopic(b.dataset.mpTopic);
 },{signal});
 render();
}
