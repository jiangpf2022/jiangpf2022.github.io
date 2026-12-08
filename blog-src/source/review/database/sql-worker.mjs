import {PGlite} from './vendor/pglite/index.js';
import {gradeSql} from './sql-grader.mjs';
const db=new PGlite();
const examData=fetch('./exams.json').then(r=>r.json());
self.onmessage=async(event)=>{
 const {id,examId,questionId,sql}=event.data;
 try {
  await db.waitReady;
  const exam=(await examData).exams.find(e=>e.id===examId),question=exam.questions.find(q=>q.id===questionId);
  const result=await gradeSql(db,exam,question,sql);
  self.postMessage({id,result});
 }catch(error){self.postMessage({id,error:error.message});}
};
