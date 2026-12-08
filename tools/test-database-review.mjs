import {readFile,access} from 'node:fs/promises';
import {PGlite} from '../blog-src/source/review/database/vendor/pglite/index.js';
import {gradeSql} from '../blog-src/source/review/database/sql-grader.mjs';
const exams=JSON.parse(await readFile(new URL('../blog-src/source/review/database/exams.json',import.meta.url),'utf8')).exams;
const checkpointData=JSON.parse(await readFile(new URL('../blog-src/source/review/database/checkpoints.json',import.meta.url),'utf8'));
const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
const expected={1:range(74,98),2:range(80,110),3:range(69,122),4:range(108,176),5:range(113,173),6:range(122,161),7:[16,26,33,43],8:[6,15,...range(122,168)],9:[5,13,22],10:range(45,58)};
let checkpointCount=0,choiceCount=0,surveys=0;
for(const c of checkpointData.checkpoints){
 if(JSON.stringify(c.questions.map(q=>q.page))!==JSON.stringify(expected[c.lesson]))throw new Error(`Missing or repeated source exercise in L${c.lesson}`);
 for(const q of c.questions){
  checkpointCount++;
  await access(new URL(`../blog-src/source/review/database/lectures/l${String(c.lesson).padStart(2,'0')}-p${String(q.page).padStart(3,'0')}.jpg`,import.meta.url));
  if(q.kind==='choice'){choiceCount++;if(!q.answers?.length||q.answers.some(a=>!q.choices[a])||q.answers.length>1&&!q.multiple)throw new Error(`Invalid choice key for ${q.id}`);}
  if(q.kind==='survey')surveys++;
  if(q.kind==='written'&&!q.solution&&!q.solutionPages.length)throw new Error(`Missing reference answer for ${q.id}`);
 }
}
if(checkpointCount!==350||choiceCount!==250||surveys!==3)throw new Error('Checkpoint inventory mismatch');
console.log('Verified all 350 checkpoint items, 250 choice keys, 3 ungraded surveys and every question image.');
const db=await PGlite.create();
let checked=0;
for(const exam of exams) {
 for(const q of exam.questions.filter(q=>q.kind==='sql')) {
  const result=await gradeSql(db,exam,q,q.referenceSql);
  if(result.score!==4)throw new Error(JSON.stringify({exam:exam.id,question:q.id,result}));
  if(!result.cases.some(c=>c.expectedCount>0))throw new Error(`${exam.id} Q${q.id} has no positive witness`);
  checked++;
 }
 console.log(`${exam.id}: all reference queries pass`);
}
const incorrect=[
 ['original-1',4,'SELECT w.ward_code,w.ward_name,count(*) FROM ward w LEFT JOIN admission a ON a.ward_code=w.ward_code AND a.discharged_on IS NULL GROUP BY w.ward_code,w.ward_name'],
 ['original-1',13,`SELECT patient_id,chart->>'ward' FROM patient_chart WHERE NOT(chart ? 'discharge') AND chart @> '{"allergies":[{"substance":"penicillin"},{"severity":"severe"}]}'`],
 ['mock-7',3,'SELECT p.pid,coalesce(sum(DISTINCT c.credits),0) FROM person p LEFT JOIN attempt a ON a.pid=p.pid AND a.score IS NOT NULL LEFT JOIN course c ON c.cid=a.cid GROUP BY p.pid'],
 ['mock-1',3,'SELECT DISTINCT pid FROM attempt WHERE score>=80']
];
for(const [id,qid,sql] of incorrect){const exam=exams.find(e=>e.id===id),q=exam.questions.find(q=>q.id===qid),r=await gradeSql(db,exam,q,sql);if(r.score===4)throw new Error(`${id} Q${qid}: known incorrect query passed`);console.log(`Rejected known incorrect ${id} Q${qid}: ${r.score}/4`);}
await db.close();
console.log(`Verified ${checked} queries across 4 datasets each, including empty tables, NULLs, duplicates and boundary values.`);
