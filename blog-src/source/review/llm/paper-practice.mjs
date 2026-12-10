import {scoreParts} from './course-update.mjs?v=current-20261209';
import {isAnswered,recordAttempt,examScore} from './model.mjs?v=practice-gates-20261209';
export function submitPaperQuestion(state,exam,q,values,allowed){
 if(!allowed||!isAnswered(q,values))return false;
 const ex=state.exams[exam.id]??={drafts:{},results:{},submitted:false};ex.results??={};ex.drafts[q.id]=[...values];
 recordAttempt(state,q,values);ex.results[q.id]=structuredClone(state.attempts[q.id]);ex.submitted=exam.questions.every(id=>ex.results[id]?.submitted);if(ex.submitted)ex.finishedAt=Date.now();return true;
}
export function reopenPaperQuestion(state,exam,q,allowed){
 if(!allowed||!state.exams[exam.id]?.results?.[q.id])return false;
 delete state.exams[exam.id].results[q.id];state.exams[exam.id].submitted=false;return true;
}
export function paperPracticeScore(exam,state,questions){
 const score=examScore(exam,{...state,attempts:{}},questions);
 for(const id of exam.questions){const q=questions.get(id),entry=state.partPractice?.[id];if(q.kind!=='written'||!entry)continue;
  const parts=scoreParts(q),old=state.exams[exam.id]?.results?.[id],oldComplete=old?.selfScores?.length===parts.length&&old.selfScores.every((v,i)=>v!==null&&Number.isFinite(v)&&v>=0&&v<=parts[i].points);
  if(oldComplete){score.self-=old.selfScores.reduce((a,b)=>a+b,0);score.graded--;}
  const done=parts.filter(p=>{const r=entry.parts[p.id];return r?.submitted&&r.score!==null&&Number.isFinite(r.score)&&r.score>=0&&r.score<=p.points;});
  score.self+=done.reduce((n,p)=>n+entry.parts[p.id].score,0);if(done.length===parts.length)score.graded++;
 }
 score.total=score.auto+score.self;score.complete=score.graded===exam.questions.filter(id=>questions.get(id).kind==='written').length;return score;
}
