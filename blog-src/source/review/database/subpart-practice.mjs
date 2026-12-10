import {hasSubparts,questionParts,partProgress,unitAccess} from '../subpart-model.mjs?v=subparts-20261210d';
import {SubpartController} from '../subpart-controller.mjs?v=paper-fidelity-20261210';
import {packWritten} from '../written-parts.mjs?v=checkpoint-20261207';
export function createDatabaseSubparts({core,courses,exams,catalog,support,state,save,render,optionBank}){
 const descriptors=new Map();
 for(const c of courses)for(const q of c.questions)if(hasSubparts(q)){const key=`cp:${c.lesson}:${q.id}`;descriptors.set(key,{key,q,course:c,parts:questionParts(q,'database',catalog,key,support),context:support[key]?.context??q.context??q.text});}
 for(const exam of exams)for(const q of exam.questions)if(hasSubparts(q)){const key=`exam:${exam.id}:${q.id}`;descriptors.set(key,{key,q,exam,parts:questionParts(q,'database',catalog,key,support),context:support[key]?.context??q.context??q.text});}
 function legacy(d){
  const s=state();if(d.exam){const a=s.exams[d.exam.id],session=s.mistakePractice,draft=session?.drafts?.[d.key],result=session?.results?.[d.key],fromSession=result?.at&&Array.isArray(draft);const raw=fromSession?(d.q.kind==='tf'?Object.fromEntries(d.parts.map((p,i)=>[p.id,String(draft[i]).toLowerCase()==='true'])):draft):a?.answers[d.q.id];return {raw,submitted:Boolean(fromSession||a?.submittedAt||a?.submittedQuestions?.[d.q.id]),scores:a?.manual[d.q.id]===d.q.points?d.parts.map(p=>p.points):[],wrongCounts:a?.mistakes[d.q.id]?.partWrongCounts};}
  const a=s.checkpoints[d.course.lesson]?.entries[d.q.id];return {raw:a?.draft,submitted:Boolean(a?.history.length&&!a.reviewing),wrongCounts:a?.partWrongCounts};
 }
 function mirror(d,entry,{p,action,wrongDelta}){
  const s=state(),q=d.q,progress=partProgress(entry,d.parts),values=d.parts.map(p=>entry.parts[p.id].draft),raw=q.kind==='tf'?Object.fromEntries(d.parts.filter(p=>entry.parts[p.id].draft!=='').map(p=>[p.id,entry.parts[p.id].draft==='True'])):packWritten(values,entry.legacyText),allCorrect=progress.complete&&progress.graded===d.parts.length&&d.parts.every(p=>entry.parts[p.id].correct===true);
  if(d.exam){
   const r=s.exams[d.exam.id]??={answers:{},sqlResults:{},manual:{},mistakes:{},submittedQuestions:{},current:q.id};r.submittedQuestions??={};r.mistakes??={};r.answers[q.id]=raw;
   if(r.submittedAt){for(const x of d.exam.questions)r.submittedQuestions[x.id]??=r.submittedAt;r.submittedAt=null;}
   if(progress.complete)r.submittedQuestions[q.id]=Date.now();else delete r.submittedQuestions[q.id];
   if(q.kind==='written'){if(progress.graded===d.parts.length)r.manual[q.id]=progress.score;else delete r.manual[q.id];}
   const m=r.mistakes[q.id]??={wasWrong:false,wrongCount:0,partWrongCounts:{}};m.partWrongCounts??={};m.partWrongCounts[p.id]=entry.parts[p.id].wrongCount;
   if(wrongDelta){m.wasWrong=true;m.wrongCount+=wrongDelta;}m.corrected=Object.values(entry.parts).some(p=>p.wrongCount>0)?Object.values(entry.parts).filter(p=>p.wrongCount>0).every(p=>p.submitted&&p.correct===true):allCorrect;m.score=progress.score;m.at=new Date().toISOString();
  }else{
   const c=s.checkpoints[d.course.lesson]??={current:0,parameters:{},entries:{}},r=c.entries[q.id]??={history:[],wrongCount:0};r.draft=raw;r.reviewing=!progress.complete;r.partWrongCounts??={};r.partWrongCounts[p.id]=entry.parts[p.id].wrongCount;
   if(wrongDelta){r.wasWrong=true;r.wrongCount+=wrongDelta;}
   if(action==='submit'&&progress.complete)r.history.push({answer:raw,correct:q.kind==='written'?null:allCorrect,at:new Date().toISOString()});
   if(['score','master','wrong'].includes(action)&&progress.complete&&progress.graded===d.parts.length&&r.history.at(-1))r.history.at(-1).correct=allCorrect;r.corrected=Object.values(entry.parts).some(p=>p.wrongCount>0)?Object.values(entry.parts).filter(p=>p.wrongCount>0).every(p=>p.submitted&&p.correct===true):allCorrect;r.history=r.history.slice(-50);
  }
  if(s.mistakePractice&&(progress.complete||Object.values(entry.parts).filter(p=>p.wrongCount>0).length&&Object.values(entry.parts).filter(p=>p.wrongCount>0).every(p=>p.submitted&&p.correct===true)))s.mistakePractice.done[d.key]=true;
 }
 const runtime=new SubpartController({descriptors,state,legacy,mirror,save,render,topics:core.topics,optionBank,catalog});
 runtime.parts=(key,q)=>descriptors.get(key)?.parts??questionParts(q,'database',catalog,key,support);
 runtime.questionAccess=(key,q)=>{const g=unitAccess(state().read,runtime.parts(key,q));return {...g,fullyUnlocked:g.unlocked,unlocked:g.available};};
 runtime.examAccess=(e,q)=>q?runtime.questionAccess(`exam:${e.id}:${q.id}`,q):unitAccess(state().read,e.questions.flatMap(q=>runtime.parts(`exam:${e.id}:${q.id}`,q)));
 runtime.checkpointAccess=(c,q)=>q?runtime.questionAccess(`cp:${c.lesson}:${q.id}`,q):unitAccess(state().read,c.questions.flatMap(q=>runtime.parts(`cp:${c.lesson}:${q.id}`,q)));
 runtime.courseProgress=c=>c.questions.reduce((v,q)=>{const key=`cp:${c.lesson}:${q.id}`,d=descriptors.get(key);if(d){const p=runtime.progress(key);v.done+=p.done;v.total+=p.total;}else{v.total++;const a=state().checkpoints[c.lesson]?.entries[q.id];v.done+=Number(Boolean(a?.history.length&&!a.reviewing));}return v;},{done:0,total:0});
 runtime.score=(e,q,old)=>{const key=`exam:${e.id}:${q.id}`;if(!descriptors.has(key))return null;const entry=runtime.entry(key);return Object.values(entry.parts).every(p=>p.legacy)&&Number.isFinite(old.manual?.[q.id])?old.manual[q.id]:runtime.progress(key).score;};
 return runtime;
}
