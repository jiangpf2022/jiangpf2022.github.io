import {restorePartPractice,hasSubparts} from '../subpart-model.mjs?v=subparts-20261210d';
import {scoreParts} from './course-update.mjs?v=current-20261209';
import {writtenComplete,writtenArray} from '../written-parts.mjs?v=checkpoint-20261207';
export const STORAGE_KEY = 'coms-e6998-final-review-v1';
export function freshState() {
  return {version:1,view:'study',topic:1,page:1,selected:{},positions:{},read:{},bookmarks:{},notes:{},attempts:{},exams:{},mistakeSession:null,practiceVersion:0,writtenGuideVersion:0,partPractice:{}};
}
export function normalize(value) {
  return String(value??'').normalize('NFKC').trim().toLowerCase().replace(/[\s_,%]/g,'').replace(/[–−—]/g,'-');
}
export function grade(q, values) {
  if (q.kind==='written') return null;
  if (q.kind==='choice') return [...values].sort().join('')===[...q.answer].sort().join('');
  return q.answer.length===values.length && q.answer.every((a,i)=>{
    const expected=normalize(a), actual=normalize(values[i]);
    if (!actual) return false;
    if (/^-?\d*\.?\d+$/.test(expected) && /^-?\d*\.?\d+$/.test(actual)) {
      // Source keys specify two decimals in Quiz 1, three in Quiz 4.
      const tolerance=q.quiz===4 ? 0.000500001 : 0.005000001;
      return Math.abs(Number(actual)-Number(expected))<tolerance;
    }
    return actual===expected;
  });
}
export function isAnswered(q, values) {
  return Array.isArray(values) && (q.kind==='choice' ? values.length>0 : q.kind==='fields' ? values.length===q.answer.length&&values.every(v=>String(v).trim()) : Boolean(writtenComplete(q,values)));
}
export function recordAttempt(state,q,values,at=new Date().toISOString()) {
  const prior=state.attempts[q.id]??{};
  const correct=grade(q,values);
  const item={answer:[...values],correct,at};
  state.attempts[q.id]={...prior,draft:[...values],submitted:true,correct,self:null,selfScores:undefined,wrongCount:(prior.wrongCount??prior.history?.filter(h=>h.correct===false||h.wasWrong).length??0)+Number(correct===false),everNeedsReview:Boolean(prior.everNeedsReview||correct===false),history:[...(prior.history??[]),item].slice(-100)};
  delete state.attempts[q.id].partSelf;
  return state.attempts[q.id];
}
export function examScore(exam,state,questions) {
  let auto=0,self=0,graded=0;
  for (const id of exam.questions) {
    const q=questions.get(id),a=state.exams[exam.id]?.results?.[id]??state.attempts[id];
    if(q.kind==='choice'&&a?.correct)auto+=q.points;
    if(q.kind==='written'&&Array.isArray(a?.selfScores)&&a.selfScores.length===scoreParts(q).length&&a.selfScores.every((v,i)=>v!==null&&Number.isFinite(v)&&v>=0&&v<=scoreParts(q)[i].points)){
      self+=a.selfScores.reduce((s,v)=>s+v,0);graded++;
    }
  }
  return {auto,self,graded,total:auto+self,complete:graded===exam.questions.filter(id=>questions.get(id).kind==='written').length};
}
export function restoreState(raw, data) {
  if(!raw||raw.version!==1||typeof raw!=='object')throw new Error('备份版本不兼容');
  const s=freshState(), ids=new Set(data.questions.map(q=>q.id));
  s.partPractice=restorePartPractice(raw.partPractice);
  if(['study','checkpoint','quiz','drill','exam','mistakes','bookmarks','coverage','pdf','homework','guide','written'].includes(raw.view))s.view=raw.view;
  s.practiceVersion=raw.practiceVersion===1?1:0;
  s.writtenGuideVersion=raw.writtenGuideVersion===1?1:0;
  s.topic=Number.isInteger(raw.topic)&&raw.topic>=1&&raw.topic<=61?raw.topic:1;
  s.page=Number.isInteger(raw.page)&&raw.page>=1&&raw.page<=309?raw.page:1;
  for(const key of ['selected','positions'])if(raw[key]&&typeof raw[key]==='object'){
    for(const [k,v]of Object.entries(raw[key]))if(/^[\w-]{1,60}$/.test(k)&&Number.isInteger(v)&&v>=0&&v<=350)s[key][k]=v;
  }
  for(const key of ['read','bookmarks'])if(raw[key]&&typeof raw[key]==='object'){
    for(const [k,v]of Object.entries(raw[key]))if(/^\d+$/.test(k)&&+k>=1&&+k<=61)s[key][k]=Boolean(v);
  }
  if(raw.notes&&typeof raw.notes==='object')for(const [k,v]of Object.entries(raw.notes))if(/^(topic-\d+|page-\d+)$/.test(k)&&typeof v==='string')s.notes[k]=v.slice(0,30000);
  if(raw.attempts&&typeof raw.attempts==='object')for(const [id,a]of Object.entries(raw.attempts)){
    if(!ids.has(id)||!a||typeof a!=='object')continue;
    const q=data.questions.find(q=>q.id===id),clean=v=>Array.isArray(v)?v.slice(0,30).map(x=>String(x).slice(0,30000)):[];
    const history=Array.isArray(a.history)?a.history.slice(-100).filter(h=>h&&typeof h.at==='string').map(h=>({answer:q.kind==='written'?writtenArray(q,clean(h.answer)):clean(h.answer),correct:grade(q,clean(h.answer)),at:h.at.slice(0,40),...(h.wasWrong?{wasWrong:true}:{}),...(Array.isArray(h.wrongParts)?{wrongParts:[...new Set(h.wrongParts.filter(p=>Number.isInteger(p)&&p>=0&&p<30))]}:{})})):[];
    const draft=q.kind==='written'?writtenArray(q,clean(a.draft)):clean(a.draft);
    const latest=history.at(-1);
    s.attempts[id]={draft,submitted:Boolean(a.submitted&&latest),correct:latest?.correct??null,history,self:typeof a.self==='boolean'?a.self:null,wrongCount:Math.max(Number.isSafeInteger(a.wrongCount)&&a.wrongCount>=0?a.wrongCount:0,history.filter(h=>h.correct===false||h.wasWrong).length,q.kind==='written'&&a.everNeedsReview?1:0),everNeedsReview:Boolean(a.everNeedsReview||history.some(h=>h.correct===false)||a.self===false)};
    if(q.kind==='written'&&Array.isArray(a.partSelf)&&a.partSelf.length===(q.subparts?.length??1))s.attempts[id].partSelf=a.partSelf.map(v=>typeof v==='boolean'?v:null);
    if(hasSubparts(q)&&a.partWrongCounts&&typeof a.partWrongCounts==='object')s.attempts[id].partWrongCounts=Object.fromEntries(Object.entries(a.partWrongCounts).filter(([k,n])=>/^\d{1,2}$/.test(k)&&Number.isSafeInteger(n)&&n>=0));
    if(q.kind==='written'&&Array.isArray(a.selfScores)&&a.selfScores.length===scoreParts(q).length)s.attempts[id].selfScores=a.selfScores.map((v,i)=>v!==null&&Number.isFinite(v)&&v>=0&&v<=scoreParts(q)[i].points?v:null);
  }
  if(raw.exams&&typeof raw.exams==='object')for(const e of [...data.exams,...(data.retiredExams??[])]){
    const a=raw.exams[e.id];if(!a||typeof a!=='object')continue;
    const drafts={};for(const id of e.questions)if(Array.isArray(a.drafts?.[id]))drafts[id]=data.questions.find(q=>q.id===id)?.kind==='written'?writtenArray(data.questions.find(q=>q.id===id),a.drafts[id].slice(0,30).map(x=>String(x).slice(0,30000))):a.drafts[id].slice(0,30).map(x=>String(x).slice(0,30000));
    const results=a.results?restoreState({version:1,attempts:a.results},data).attempts:undefined;
    if(results)for(const id of Object.keys(results))if(!e.questions.includes(id))delete results[id];
    s.exams[e.id]={drafts,results,submitted:Boolean(a.submitted),startedAt:Number.isFinite(a.startedAt)?a.startedAt:null,deadline:Number.isFinite(a.deadline)?a.deadline:null,finishedAt:Number.isFinite(a.finishedAt)?a.finishedAt:null};
  }
  if(raw.mistakeSession&&typeof raw.mistakeSession==='object'){
    const v=raw.mistakeSession,queue=Array.isArray(v.ids)?[...new Set(v.ids.filter(id=>ids.has(id)))]:[];
    if(queue.length)s.mistakeSession={ids:queue,index:Math.max(0,Math.min(queue.length,Number.isInteger(v.index)?v.index:0)),done:Object.fromEntries(queue.filter(id=>v.done?.[id]===true).map(id=>[id,true])),prepared:Object.fromEntries(queue.filter(id=>v.prepared?.[id]===true).map(id=>[id,true]))};
  }
  return s;
}

export function recordWrittenMistake(attempt,part=null){
 const h=attempt.history.at(-1);if(!h)return;
 if(!h.wasWrong){h.wasWrong=true;attempt.wrongCount=(attempt.wrongCount??0)+1;}
 if(Number.isInteger(part)&&part>=0&&part<4){h.wrongParts??=[];if(!h.wrongParts.includes(part)){h.wrongParts.push(part);attempt.partWrongCounts??={};attempt.partWrongCounts[part]=(attempt.partWrongCounts[part]??0)+1;}}
 attempt.everNeedsReview=true;
}
