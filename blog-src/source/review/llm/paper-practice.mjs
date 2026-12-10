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
export function paperPracticeScore(exam,state,questions){return examScore(exam,{...state,attempts:{}},questions);}
