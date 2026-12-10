import {PGlite} from './vendor/pglite/index.js';
import {gradeSql} from './sql-grader.mjs?v=final-practice-20261209';
const db=new PGlite();
const examData=Promise.all(['./exams.json','./source-exams.json?v=paper-fidelity-20261210','./final-refresh.json?v=paper-fidelity-20261210'].map(url=>fetch(url).then(r=>{if(!r.ok)throw new Error('Exam data unavailable');return r.json();}))).then(banks=>({exams:banks.flatMap(b=>[...(b.exams??[]),...(b.coursePapers??[])])}));
self.onmessage=async(event)=>{
 const {id,examId,questionId,sql}=event.data;
 try {
  await db.waitReady;
  const exam=(await examData).exams.find(e=>e.id===examId),question=exam.questions.find(q=>q.id===questionId);
  const result=await gradeSql(db,exam,question,sql);
  self.postMessage({id,result});
 }catch(error){self.postMessage({id,error:error.message});}
};
