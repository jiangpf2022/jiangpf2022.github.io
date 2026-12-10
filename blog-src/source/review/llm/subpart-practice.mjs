import {hasSubparts,questionParts,partProgress,unitAccess,gradePart} from '../subpart-model.mjs?v=subparts-20261210d';
import {SubpartController} from '../subpart-controller.mjs?v=paper-fidelity-20261210';
export function createLlmSubparts({data,catalog,support,state,save,render,optionBank}){
 const descriptors=new Map(data.questions.filter(hasSubparts).map(q=>[q.id,{key:q.id,q,parts:questionParts(q,'llm',catalog,q.id,support),context:support[q.id]?.context??q.context??q.prompt}]));
 const paperFor=q=>[...data.exams,...(data.retiredExams??[])].find(e=>e.questions.includes(q.id));
 const legacy=d=>{const s=state(),e=paperFor(d.q),a=s.exams[e?.id]?.results?.[d.key]??s.attempts[d.key];const wrongCounts={...a?.partWrongCounts};for(const p of d.parts){const count=(a?.history??[]).filter(h=>d.q.kind==='written'?h.wrongParts?.includes(p.index):h.answer?.[p.index]!==undefined&&String(h.answer[p.index]).trim()!==''&&!gradePart(p,h.answer[p.index],d.q)).length;wrongCounts[p.index]=Math.max(wrongCounts[p.index]??0,count);}return {raw:s.exams[e?.id]?.drafts?.[d.key]??a?.draft,submitted:a?.submitted===true,scores:a?.selfScores,correct:a?.partSelf,wrongCounts};};
 function mirror(d,entry,{p,action,wrongDelta}){
  const s=state(),q=d.q,progress=partProgress(entry,d.parts),a=s.attempts[q.id]??={history:[],wrongCount:0};a.history??=[];
  const values=d.parts.map(p=>entry.parts[p.id].draft);a.draft=entry.legacyText?[...values,entry.legacyText]:values;a.submitted=progress.complete;
  a.correct=q.kind==='written'||!progress.complete?null:d.parts.every(p=>entry.parts[p.id].correct===true);
  a.partWrongCounts??={};a.partWrongCounts[p.index]=entry.parts[p.id].wrongCount;
  if(wrongDelta){a.wrongCount=(a.wrongCount??0)+wrongDelta;a.everNeedsReview=true;}
  if(q.kind==='written'){
   a.selfScores=d.parts.map(p=>entry.parts[p.id].submitted?entry.parts[p.id].score:null);a.partSelf=d.parts.map(p=>entry.parts[p.id].correct);
   a.self=progress.complete&&progress.graded===d.parts.length?d.parts.every(p=>entry.parts[p.id].correct===true):null;
  }
  if(action==='submit'&&progress.complete)a.history.push({answer:[...a.draft],correct:a.correct,at:new Date().toISOString()});
  a.history=a.history.slice(-100);
  if(wrongDelta&&a.history.at(-1)){a.history.at(-1).wasWrong=true;a.history.at(-1).wrongParts=[...new Set([...(a.history.at(-1).wrongParts??[]),p.index])];}
  const e=paperFor(q);if(e){const ex=s.exams[e.id]??={drafts:{},results:{},submitted:false};ex.drafts??={};ex.results??={};ex.drafts[q.id]=[...a.draft];ex.results[q.id]=structuredClone(a);ex.submitted=e.questions.every(id=>ex.results[id]?.submitted);}
  if(s.mistakeSession&&(progress.complete||Object.values(entry.parts).filter(p=>p.wrongCount>0).length&&Object.values(entry.parts).filter(p=>p.wrongCount>0).every(p=>p.submitted&&p.correct===true)))s.mistakeSession.done[q.id]=true;
 }
 const runtime=new SubpartController({descriptors,state,legacy,mirror,save,render,topics:data.topics,optionBank,catalog});
 runtime.parts=q=>descriptors.get(q.id)?.parts??questionParts(q,'llm',catalog,q.id,support);
 runtime.access=q=>{const g=unitAccess(state().read,runtime.parts(q));return {...g,fullyUnlocked:g.unlocked,unlocked:g.available};};
 runtime.collectionAccess=ids=>unitAccess(state().read,ids.flatMap(id=>runtime.parts(data.questions.find(q=>q.id===id))));
 runtime.collectionProgress=ids=>ids.reduce((v,id)=>{const d=descriptors.get(id),q=data.questions.find(q=>q.id===id);if(d){const p=runtime.progress(id);v.done+=p.done;v.total+=p.total;}else{v.total++;v.done+=Number(Boolean(state().attempts[id]?.submitted===true||paperFor(q)&&state().exams[paperFor(q).id]?.results?.[id]?.submitted===true));}return v;},{done:0,total:0});
 return runtime;
}
