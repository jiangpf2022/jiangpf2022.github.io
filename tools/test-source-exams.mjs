import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '../blog-src/source/review/database/vendor/pglite/index.js';
import {gradeSql} from '../blog-src/source/review/database/sql-grader.mjs';
import {sourceFixtures} from '../blog-src/source/review/database/source-fixtures.mjs';
import {examSchema,ddlFor} from '../blog-src/source/review/database/schema.mjs';
import {objectiveScore,objectiveErrors,objectiveComplete,objectiveMarkup,packObjective} from '../blog-src/source/review/database/exam-objective.mjs';
import {partsOf,packWritten} from '../blog-src/source/review/written-parts.mjs';
import {relatedMistakesMarkup} from '../blog-src/source/review/sentence-attention.mjs';
const root=new URL('../blog-src/source/review/database/',import.meta.url),read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
const bank=read('source-exams.json'),exams=bank.exams;
assert.equal(exams.length,4);assert.equal(exams.flatMap(e=>e.questions).length,49);
const evidence=read('sentence-evidence.json');let sqlCount=0,subparts=0;
for(const [i,e] of exams.entries()){
 assert.equal(e.questions.length,i===0?13:12);assert.equal(e.questions.reduce((n,q)=>n+q.points,0),i===0?54:44);assert.equal(e.minutes,i===0?120:60);
 assert.deepEqual(e.questions.map(q=>q.id),Array.from({length:e.questions.length},(_,i)=>i+1));
 assert.doesNotMatch(JSON.stringify(e),/pj2479|columbia\.edu|6,338 XP|Sitting 2: Submitted|Score: 40\/44/);
 if(i>0){assert.equal(e.questions.at(-1).supplementary,true);assert.match(e.notice,/untimed/);}
 if(e.questionPdf){for(const f of [e.questionPdf,e.answerPdf])assert.equal(readFileSync(new URL(f,root)).subarray(0,5).toString(),'%PDF-');}
 for(const q of e.questions){
  assert.ok(q.text&&q.solution);assert.ok(evidence.questions[`exam:${e.id}:${q.id}`]);
  if(q.kind==='composite'||q.kind==='tf')assert.deepEqual(Object.keys(evidence.questions[`exam:${e.id}:${q.id}`].parts),(q.subparts??q.statements).map(p=>p.id));
  if(q.kind==='written'){assert.ok(partsOf(q).every(p=>p.prompt));subparts+=partsOf(q).length;}
  if(q.kind==='tf'){
   assert.equal(q.statements.length,q.points);assert.equal(objectiveScore(q,q.answers),q.points);assert.ok(objectiveComplete(q,q.answers));
   const first=q.statements[0].id,bad={...q.answers,[first]:!q.answers[first]};assert.equal(objectiveScore(q,bad),q.points-1);assert.deepEqual(objectiveErrors(q,bad),[first]);
  }
  if(q.kind==='composite'||q.kind==='choice'){
   const values=q.kind==='choice'?[q.answers[0]]:q.subparts.map(p=>p.answer),raw=packObjective(q,values);assert.equal(objectiveScore(q,raw),q.points);assert.ok(objectiveComplete(q,raw));
   const html=objectiveMarkup(q,values,{prefix:'test',attrs:i=>`data-field="${i}"`});assert.ok(!html.includes('undefined'));assert.ok(!html.includes(q.solution));
   if(q.kind==='composite'){assert.equal(q.subparts.length,4);assert.equal(objectiveComplete(q,packObjective(q,values.map((v,i)=>i===0?'':v))),false);const bad=[...values];bad[0]='incorrect';assert.equal(objectiveScore(q,packObjective(q,bad)),3);assert.deepEqual(objectiveErrors(q,packObjective(q,bad)),['a']);}
  }
  if(q.kind==='sql'){sqlCount++;const schema=examSchema(e,q);assert.ok(schema.tables.length);assert.ok(ddlFor(schema).includes('CREATE TABLE'));}
 }
}
assert.equal(sqlCount,9);assert.equal(subparts,44);
const composite=exams[0].questions.find(q=>q.id===7),compositeKey=`exam:${exams[0].id}:7`,sentence=evidence.questions[compositeKey].parts.d[0];
const preview=relatedMistakesMarkup(evidence,sentence,{count:1,questions:[{id:compositeKey,count:1,entry:{type:'exam',exam:exams[0],q:composite,wrongPartIds:['d'],pending:false}}]});
assert.match(preview,/Its one pass over the outer relation is shorter/);assert.doesNotMatch(preview,/\(a\) With M=56/);assert.match(preview,/已订正/);assert.doesNotMatch(preview,/324300/);
// Fixed oracles derived by enumerating the canonical fixtures, independently of SQL.
const expected={
 'hotel:3':[[1,'Same Name'],[3,'Spain Guest']],
 'hotel:4':[[1,'Single',400],[2,'Single',300],[2,'Double',300],[3,'Single',360],[4,'Single',240]],
 'hotel:13':[['A',26.5],['B',6.5],['E',0]],
 'library:9':[[1,'Same Name'],[3,'NY Member'],[4,'Boston Member'],[6,'Case Sensitive']],
 'library:12':[['Author A',2]],
 'store:9':[[1,1,'2026-01-01',null],[2,1,'2026-01-04',3],[3,2,'2026-01-02',null],[4,2,'2026-02-01',30],[5,3,'2026-01-10',null],[6,4,'2026-01-07',null],[7,5,'2026-01-09',null],[8,6,'2026-01-09',null],[9,7,'2026-01-09',null]],
 'store:12':[[1,'Same Name',2],[3,'Same Name',1],[6,'Customer 6',1]],
 'airline:9':[['AAA','BBB'],['AAA','CCC'],['BBB','CCC']],
 'airline:12':[[1,'AAA','BBB'],[2,'BBB','AAA'],[3,'BBB','AAA'],[5,'AAA','CCC'],[6,'CCC','AAA'],[10,'BBB','CCC'],[11,'CCC','BBB']]
};
const normalize=rows=>rows.map(r=>r.map(v=>v instanceof Date?v.toISOString().slice(0,10):v===null?null:typeof v==='string'&&/^-?\d+(\.\d+)?$/.test(v)?Number(v):v)).map(r=>JSON.stringify(r)).sort();
const db=await PGlite.create();
for(const e of exams)for(const q of e.questions.filter(q=>q.kind==='sql')){
 const grade=await gradeSql(db,e,q,q.referenceSql);assert.equal(grade.score,4,`${e.id} Q${q.id}: ${JSON.stringify(grade)}`);
 await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');await db.exec(sourceFixtures(e.family)[0].sql);
 const rows=(await db.query(q.referenceSql,[],{rowMode:'array'})).rows;
 assert.deepEqual(normalize(rows),normalize(expected[`${e.family}:${q.id}`]),`${e.family}:${q.id} canonical oracle`);
}
const wrong=[
 ['hotel',3,'SELECT g.guest_id,g.name FROM guest g WHERE NOT EXISTS (SELECT 1 FROM hotel h WHERE h.country=g.country AND NOT EXISTS (SELECT 1 FROM stay s WHERE s.guest_id=g.guest_id AND s.hotel_id=h.hotel_id))'],
 ['hotel',4,'WITH x AS (SELECT s.hotel_id,r.room_type,sum(s.nights*r.rate) t FROM stay s JOIN room r ON r.hotel_id=s.hotel_id AND r.room_no=s.room_no GROUP BY s.hotel_id,r.room_type), y AS (SELECT *,row_number() OVER(PARTITION BY hotel_id ORDER BY t DESC) rn FROM x) SELECT hotel_id,room_type,t FROM y WHERE rn=1'],
 ['hotel',13,"SELECT bill->>'hotel',sum((x->>'amount')::integer) FROM folio CROSS JOIN LATERAL jsonb_array_elements(bill->'charges') x WHERE bill?'hotel' AND x->>'type'='minibar' GROUP BY bill->>'hotel'"],
 ['library',9,'SELECT m.member_id,m.name FROM member m JOIN loan l ON l.member_id=m.member_id WHERE l.out_date=(SELECT max(x.out_date) FROM loan x WHERE x.member_id=m.member_id)'],
 ['library',12,"SELECT b.author,count(*) FROM book b JOIN loan l ON l.book_id=b.book_id JOIN member m ON m.member_id=l.member_id WHERE m.city='New York' GROUP BY b.author"],
 ['store',12,"SELECT c.customer_id,c.name,count(*) FROM customer c JOIN orders o ON o.customer_id=c.customer_id JOIN order_line l ON l.order_id=o.order_id JOIN product p ON p.product_id=l.product_id WHERE p.category='Books' GROUP BY c.customer_id,c.name"],
 ['airline',12,'SELECT f.flight_id,f.origin,f.destination FROM flight f WHERE f.origin<>f.destination AND NOT EXISTS (SELECT 1 FROM booking b WHERE b.flight_id=f.flight_id AND NOT EXISTS (SELECT 1 FROM booking rb JOIN flight r ON r.flight_id=rb.flight_id WHERE rb.passenger_id=b.passenger_id AND r.origin=f.destination AND r.destination=f.origin))']
];
const libraryExam=exams.find(e=>e.family==='library'),latestLoan=libraryExam.questions.find(q=>q.id===9);
assert.equal((await gradeSql(db,libraryExam,latestLoan,latestLoan.referenceSql.replace(/^SELECT /,'SELECT DISTINCT '))).score,4,'Accept one row per member when latest dates tie');
for(const [family,id,query] of wrong){const e=exams.find(e=>e.family===family);assert.ok((await gradeSql(db,e,e.questions.find(q=>q.id===id),query)).score<4,`Rejected ${family} Q${id}`);}
const hotel=exams[0],schema=examSchema(hotel,hotel.questions[2]),stay=schema.tables.find(t=>t.name==='stay');assert.ok(stay.foreignKeys.some(f=>JSON.stringify(f.columns)==='["hotel_id","room_no"]'));
await db.close();
// Browser-state migration is lossless for old answers while recognizing four new IDs.
const originalFetch=globalThis.fetch;globalThis.fetch=async url=>({ok:true,json:async()=>read(String(url).split('?')[0])});
const module=await import('../blog-src/source/review/database/exam.mjs');await module.initialise();assert.equal(module.list().length,17);
const old={answers:{1:{a:false,b:true,c:false,d:true,e:false},5:packWritten(['old A','old B'])},manual:{5:2.5},mistakes:{5:{wasWrong:true,wrongCount:4,score:2.5}},startedAt:100,submittedAt:200};
const migrated=module.validateRecords({'mock-1':old,[exams[1].id]:{...old,answers:{3:exams[1].questions[2].answers}}});assert.deepEqual(migrated['mock-1'].answers,old.answers);assert.equal(migrated['mock-1'].mistakes[5].wrongCount,4);assert.ok(module.answered(exams[1].questions[2],migrated[exams[1].id]));globalThis.fetch=originalFetch;
console.log('Four course papers: 49 questions, 44 written fields, 9 SQL queries × 4 datasets; fixed result oracles, wrong-query rejection, source PDFs, exact subpart evidence and old-progress preservation passed.');
