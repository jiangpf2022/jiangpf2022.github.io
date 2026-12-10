import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '../blog-src/source/review/database/vendor/pglite/index.js';
import {fixtures} from '../blog-src/source/review/database/sql-fixtures.mjs';
import {quiz2Rows} from '../blog-src/source/review/database/quiz2-fixtures.mjs';
import {gradeSql} from '../blog-src/source/review/database/sql-grader.mjs';
import {objectiveScore} from '../blog-src/source/review/database/exam-objective.mjs';
import {examSchema} from '../blog-src/source/review/database/schema.mjs';
import {partsOf,writtenMarkup} from '../blog-src/source/review/written-parts.mjs';
import {mergeFinalEvidence} from '../blog-src/source/review/database/final-refresh.mjs';
import {withTranslations} from '../blog-src/source/review/sentence-attention.mjs';
// Civil TIMESTAMP arithmetic is checked in UTC so host DST cannot alter the independent JS oracle.
process.env.TZ='UTC';
const root=new URL('../blog-src/source/review/database/',import.meta.url),read=f=>JSON.parse(readFileSync(new URL(f,root),'utf8')),bank=read('final-refresh.json');
const exams=bank.exams,quiz=bank.coursePapers[0],evidence=mergeFinalEvidence(withTranslations(read('sentence-evidence.json'),read('knowledge-zh.json')),bank);
assert.equal(exams.length,10);assert.equal(quiz.questions.length,11);assert.equal(quiz.minutes,70);assert.equal(quiz.points,42);assert.equal(quiz.questions.reduce((n,q)=>n+q.points,0),42);
assert.doesNotMatch(JSON.stringify(bank),/Panfeng|pj2479|29 \/ 42|You lost|You chose|You wrote|Student ID|Submitted by/);
assert.equal(objectiveScore(quiz.questions[0],'B'),2);assert.equal(objectiveScore(quiz.questions[1],{a:true,b:false,c:true,d:false}),4);
for(const e of exams){
 assert.equal(e.questions.length,13);assert.equal(e.questions.reduce((n,q)=>n+q.points,0),54);assert.deepEqual(e.questions.map(q=>q.id),Array.from({length:13},(_,i)=>i+1));
 assert.deepEqual(e.questions.map(q=>q.kind),['tf','tf','sql','sql',...Array(8).fill('written'),'sql']);assert.equal(e.questions.filter(q=>q.kind==='written').length,8);
 assert.ok(e.questions.filter(q=>q.kind==='written').every(q=>q.text.length>250));
}
for(const n of [7,8,11,12]){
 const normalized=exams.map(e=>e.questions[n-1].context.replace(/\b\d[\d,.]*\b/g,'#').replace(/\s+/g,' ').toLowerCase());
 assert.equal(new Set(normalized).size,10,'Different reasoning scenarios for Q'+n+', beyond numeric changes');
}
for(const e of [...exams,quiz])for(const q of e.questions){
 const key=`exam:${e.id}:${q.id}`,m=evidence.questions[key];assert.ok(m?.sentences.length,key);assert.ok(m.sentences.every(id=>evidence.sentences[id]));
 if(q.kind==='written'){
  assert.ok(partsOf(q).length>=2);assert.equal((writtenMarkup(q,[]).match(/<textarea/g)??[]).length,q.subparts.length);assert.ok(q.subparts.every(p=>p.solution&&p.points));assert.equal(q.subparts.reduce((n,p)=>n+p.points,0),q.points);assert.deepEqual(Object.keys(m.parts),q.subparts.map(p=>p.id));assert.ok(!writtenMarkup(q,[]).includes(q.subparts[0].solution));
 }
 if(q.kind==='tf'){assert.equal(objectiveScore(q,q.answers),q.points);assert.ok(q.statements.every(st=>m.parts[st.id].length>0));}
 if(q.kind==='sql')assert.ok(examSchema(e,q).tables.length);
}
for(const p of bank.principles){assert.equal(evidence.translations.sentences[p.id].source,p.text);assert.ok(evidence.topics[p.topic].readingBlocks.some(b=>b.sentences.includes(p.id)));}
// Independently enumerate FD closures and minimal keys from each actual prompt.
function closure(x,fds){const c=new Set(x);let change=true;while(change){change=false;for(const [a,b]of fds)if([...a].every(v=>c.has(v)))for(const v of b)if(!c.has(v)){c.add(v);change=true;}}return c;}
const subsets=a=>Array.from({length:2**a.length},(_,m)=>a.filter((v,i)=>m>>i&1));
for(const e of exams){const q=e.questions[4],attrs=q.context.match(/R=\(([^)]+)\)/)[1].split(','),fds=[...q.context.matchAll(/([A-Z]+)→([A-Z]+)/g)].map(m=>[m[1],m[2]]),ks=[];let nf='BCNF';
 for(const x of subsets(attrs).sort((a,b)=>a.length-b.length))if(closure(x,fds).size===attrs.length&&!ks.some(k=>k.every(v=>x.includes(v))))ks.push(x);
 const prime=new Set(ks.flat());let bcnf=true,third=true,second=true;
 for(const x of subsets(attrs)){const c=closure(x,fds);for(const y of c)if(!x.includes(y)&&c.size<attrs.length){bcnf=false;if(!prime.has(y))third=false;}}
 for(const k of ks)for(const x of subsets(k))if(x.length<k.length)for(const a of closure(x,fds))if(!prime.has(a))second=false;
 nf=bcnf?'BCNF':third?'3NF':second?'2NF':'1NF';assert.ok(q.subparts[1].solution.startsWith(nf),e.id+' normal form');for(const k of ks)assert.ok(q.subparts[0].solution.includes(k.sort().join('')+'+='),e.id+' key');
}
const t=v=>new Date(v).getTime(),day=v=>t(v)/86400000,oct=v=>t(v)>=Date.UTC(2026,9,1)&&t(v)<Date.UTC(2026,10,1),avg=a=>a.length?a.reduce((n,x)=>n+x,0)/a.length:null;
const distinct=a=>[...new Set(a)],has=(o,k)=>Object.hasOwn(o,k),normalize=rows=>rows.map(r=>JSON.stringify(r.map(v=>{if(v instanceof Date)return v.toISOString();if(v===null)return null;const x=typeof v==='string'&&/^-?\d+(\.\d+)?$/.test(v)?Number(v):v;return typeof x==='number'?Number(x.toPrecision(10)):x;}))).sort();
function oracle(e,q,r){
 const n=+e.id.match(/\d+$/)[0];
 if(e.family==='hospital'){
  const {patient:p,ward:w,doctor:d,admission:a,visit:v,patient_chart:charts}=r,ad=id=>a.find(x=>x.admission_id===id),current=x=>x.discharged_on===null;
  if(q.id===3){
   if(n===1)return p.filter(x=>a.some(y=>y.patient_id===x.patient_id&&!current(y))&&!a.some(y=>y.patient_id===x.patient_id&&current(y))).map(x=>[x.patient_id,x.full_name]);
   if(n===3){const need=w.filter(x=>a.some(y=>y.ward_code===x.ward_code&&current(y)));return d.filter(x=>need.every(z=>v.some(y=>y.doctor_id===x.doctor_id&&ad(y.admission_id).ward_code===z.ward_code))).map(x=>[x.doctor_id,x.full_name]);}
   if(n===5)return a.flatMap(x=>a.filter(y=>x.patient_id===y.patient_id&&x.ward_code!==y.ward_code&&x.discharged_on!==null&&day(y.admitted_on)>=day(x.discharged_on)&&day(y.admitted_on)<=day(x.discharged_on)+14).map(y=>[x.patient_id,x.admission_id,y.admission_id,day(y.admitted_on)-day(x.discharged_on)]));
   if(n===7){const c=w.map(x=>[x.ward_code,x.ward_name,a.filter(y=>y.ward_code===x.ward_code&&current(y)).length]),mean=avg(c.map(x=>x[2]));return c.filter(x=>x[2]>mean);}
   if(n===9){const need=w.filter(x=>v.some(y=>ad(y.admission_id).ward_code===x.ward_code&&d.find(z=>z.doctor_id===y.doctor_id).specialty==='Surgery'));return p.filter(x=>need.every(y=>a.some(z=>z.patient_id===x.patient_id&&z.ward_code===y.ward_code))).map(x=>[x.patient_id,x.full_name]);}
  }
  if(q.id===4){
   if(n===1)return w.map(x=>{const aa=a.filter(y=>y.ward_code===x.ward_code&&current(y)),ids=new Set(aa.map(y=>y.admission_id));return[x.ward_code,x.ward_name,aa.length,distinct(v.filter(y=>ids.has(y.admission_id)).map(y=>y.doctor_id)).length];});
   if(n===3)return a.filter(x=>x.discharged_on!==null&&!a.some(y=>y.patient_id===x.patient_id&&y.discharged_on!==null&&t(y.discharged_on)>t(x.discharged_on))).map(x=>[x.patient_id,x.admission_id,x.discharged_on]);
   if(n===5)return d.map(x=>[x.doctor_id,x.full_name,distinct(v.filter(y=>y.doctor_id===x.doctor_id&&oct(y.visit_date)).map(y=>ad(y.admission_id).patient_id)).length]);
   if(n===7)return p.flatMap(x=>d.filter(y=>distinct(v.filter(z=>z.doctor_id===y.doctor_id&&ad(z.admission_id).patient_id===x.patient_id).map(z=>z.admission_id)).length===2).map(y=>[x.patient_id,y.doctor_id]));
   if(n===9)return w.map(x=>{const aa=a.filter(y=>y.ward_code===x.ward_code&&!current(y));return[x.ward_code,aa.length,distinct(aa.map(y=>y.patient_id)).length,avg(aa.map(y=>day(y.discharged_on)-day(y.admitted_on)))];});
  }
  if(q.id===13){
   const allergies=x=>x.chart.allergies??[],match=(x,sub,sev)=>allergies(x).some(z=>z.substance===sub&&sev.includes(z.severity));
   if(n===1)return charts.filter(x=>!has(x.chart,'discharge')&&match(x,'penicillin',['moderate','severe'])).map(x=>[x.patient_id,x.chart.ward??null]);
   if(n===3){const yes=charts.filter(x=>x.chart.ward!=null&&!has(x.chart,'discharge')&&allergies(x).some(y=>y.severity==='severe'));return distinct(yes.map(x=>x.chart.ward)).map(w=>[w,yes.filter(x=>x.chart.ward===w).length]);}
   if(n===5)return charts.filter(x=>allergies(x).length>0&&allergies(x).every(y=>y.severity==='mild')).map(x=>[x.patient_id]);
   if(n===7)return charts.filter(x=>match(x,'latex',['severe'])&&match(x,'penicillin',['mild'])).map(x=>[x.patient_id,x.chart.ward??null]);
   if(n===9)return charts.filter(x=>has(x.chart,'discharge')&&x.chart.discharge===null&&match(x,'penicillin',['severe'])).map(x=>[x.patient_id]);
  }
 }else if(e.family==='bike'){
  const {member:m,station:s,bike:b,ride:rr,ride_log:logs}=r,rides=rr.filter(x=>x.ended_at!==null),station=id=>s.find(x=>x.station_id===id),bike=id=>b.find(x=>x.bike_id===id);
  if(q.id===3){
   if(n===2)return m.filter(x=>rides.some(y=>y.member_id===x.member_id&&station(y.start_station).district===x.home_district)&&rides.some(y=>y.member_id===x.member_id&&station(y.start_station).district!==x.home_district)).map(x=>[x.member_id,x.member_name]);
   if(n===4)return m.filter(x=>!rides.some(y=>y.member_id===x.member_id&&bike(y.bike_id).kind==='classic')).map(x=>[x.member_id,x.member_name]);
   if(n===6)return rides.filter(x=>x.member_id!==null).flatMap(x=>rides.filter(y=>y.ride_id!==x.ride_id&&y.member_id===x.member_id&&y.start_station===x.end_station&&t(y.started_at)>=t(x.ended_at)&&t(y.started_at)<=t(x.ended_at)+3600000).map(y=>[x.member_id,x.ride_id,y.ride_id]));
   if(n===8){const need=b.filter(x=>x.kind==='electric'&&rides.some(y=>y.bike_id===x.bike_id&&oct(y.started_at)));return m.filter(x=>need.every(z=>rides.some(y=>y.member_id===x.member_id&&y.bike_id===z.bike_id))).map(x=>[x.member_id,x.member_name]);}
   if(n===10)return m.filter(x=>{const rs=rides.filter(y=>y.member_id===x.member_id),max=Math.max(...rs.map(y=>t(y.started_at)));return rs.some(y=>t(y.started_at)===max&&station(y.start_station).district!==x.home_district);}).map(x=>[x.member_id,x.member_name]);
  }
  if(q.id===4){
   if(n===2)return s.map(x=>{const rs=rides.filter(y=>y.start_station===x.station_id&&oct(y.started_at));return[x.station_id,x.station_name,rs.length,avg(rs.map(y=>(t(y.ended_at)-t(y.started_at))/60000))];});
   if(n===4){const c=m.map(x=>[x.member_id,x.member_name,x.home_district,rides.filter(y=>y.member_id===x.member_id&&oct(y.started_at)).length]);return c.filter(x=>x[3]===Math.max(...c.filter(y=>y[2]===x[2]).map(y=>y[3])));}
   if(n===6)return s.filter(x=>!rides.some(y=>y.end_station===x.station_id)).map(x=>[x.station_id,x.station_name]);
   if(n===8)return distinct(m.map(x=>x.home_district)).map(d=>{const members=m.filter(x=>x.home_district===d),ids=new Set(members.map(x=>x.member_id)),rs=rides.filter(x=>ids.has(x.member_id)&&oct(x.started_at));return[d,rs.length,distinct(rs.map(x=>x.member_id)).length];});
   if(n===10)return b.map(x=>{const rs=rides.filter(y=>y.bike_id===x.bike_id);return[x.bike_id,x.kind,rs.length,rs.reduce((n,y)=>n+(t(y.ended_at)-t(y.started_at))/60000,0)];});
  }
  if(q.id===13){
   const ds=logs.map(x=>({id:x.ride_no,d:x.details})),complete=x=>x.d.minutes!=null,group=(a,fn)=>distinct(a.map(x=>x.d.from.district)).map(d=>fn(d,a.filter(x=>x.d.from.district===d)));
   if(n===2)return group(ds.filter(x=>x.d.from?.district!=null&&complete(x)&&x.d.bike?.battery?.end!=null&&x.d.bike.battery.end<20),(d,a)=>[d,a.length,avg(a.map(x=>x.d.minutes))]);
   if(n===4)return ds.filter(x=>has(x.d,'to')&&x.d.minutes>=20&&x.d.from?.district!=null&&x.d.to?.district!=null&&x.d.from.district!==x.d.to.district).map(x=>[x.id,x.d.from.district,x.d.to.district,x.d.minutes]);
   if(n===6)return group(ds.filter(x=>x.d.from?.district!=null&&complete(x)&&x.d.bike?.kind==='electric'&&x.d.bike?.battery?.start!=null&&x.d.bike?.battery?.end!=null&&x.d.bike.battery.start-x.d.bike.battery.end>=50),(d,a)=>[d,a.length,avg(a.map(x=>x.d.bike.battery.start-x.d.bike.battery.end))]);
   if(n===8)return ds.filter(x=>has(x.d,'to')&&complete(x)&&(x.d.bike?.battery?.end===0||x.d.minutes===0)).map(x=>[x.id,x.d.from?.district??null]);
   if(n===10){const a=ds.filter(x=>x.d.from?.district!=null&&complete(x));return distinct(a.map(x=>x.d.from.district)).filter(d=>a.filter(x=>x.d.from.district===d).every(x=>x.d.bike?.kind==='electric'&&x.d.bike?.battery?.end!=null&&x.d.bike.battery.end<20)).map(d=>[d]);}
  }
 }
 throw Error('Missing independent oracle '+e.id+' Q'+q.id);
}
const db=await PGlite.create();let queries=0,cases=0;
for(const e of exams){for(const fixture of fixtures(e.family)){
 await db.exec('DROP SCHEMA public CASCADE;CREATE SCHEMA public;');await db.exec(fixture.sql);
 const tables=e.family==='hospital'?['ward','doctor','patient','admission','visit','patient_chart']:['station','member','bike','ride','ride_log'],rows={};for(const t of tables)rows[t]=(await db.query('SELECT * FROM '+t)).rows;
 for(const q of e.questions.filter(q=>q.kind==='sql')){const result=(await db.query(q.referenceSql,[],{rowMode:'array'})).rows;assert.deepEqual(normalize(result),normalize(oracle(e,q,rows)),`${e.id} Q${q.id} ${fixture.name}`);cases++;}
 }
 for(const q of e.questions.filter(q=>q.kind==='sql')){const r=await gradeSql(db,e,q,q.referenceSql);assert.equal(r.score,4);assert.ok(r.cases.some(c=>c.expectedCount>0),e.id+' Q'+q.id+' positive witness');queries++;}
}
for(const [v,f]of fixtures(quiz.family).entries()){
 await db.exec('DROP SCHEMA public CASCADE;CREATE SCHEMA public;');await db.exec(f.sql);const rows=v===3?{course:[],student:[],section:[],takes:[]}:quiz2Rows(v);
 const needed=distinct(rows.section.filter(x=>x[3]===2017).map(x=>x[0]));const expected8=rows.student.filter(s=>needed.every(c=>rows.takes.some(t=>t[0]===s[0]&&t[1]===c))).map(s=>[s[0],s[1]]);
 const expected9=rows.course.flatMap(c=>{const n=rows.section.filter(s=>s[0]===c[0]&&!rows.takes.some(t=>t[1]===s[0]&&t[2]===s[1]&&t[3]===s[2]&&t[4]===s[3])).length;return n?[[c[0],c[1],n]]:[];});
 for(const [id,expected]of [[8,expected8],[9,expected9]])assert.deepEqual(normalize((await db.query(quiz.questions[id-1].referenceSql,[],{rowMode:'array'})).rows),normalize(expected));
}
for(const q of quiz.questions.filter(q=>q.kind==='sql')){assert.equal((await gradeSql(db,quiz,q,q.referenceSql)).score,4);queries++;}
const bad=quiz.questions[8].referenceSql.replace(' AND t.semester=s.semester AND t.year=s.year','');assert.ok((await gradeSql(db,quiz,quiz.questions[8],bad)).score<4,'Reject incomplete section key');
const badDivision=quiz.questions[7].referenceSql.replace(' WHERE NOT EXISTS',' WHERE EXISTS');assert.ok((await gradeSql(db,quiz,quiz.questions[7],badDivision)).score<4);
await db.close();
console.log(`Final refresh passed:10 varied54-point papers,141 evidence maps,real42-point Quiz2,${queries} runnable SQL questions and${cases+8} independent fixture-oracle comparisons;all original records remain separately keyed.`);
