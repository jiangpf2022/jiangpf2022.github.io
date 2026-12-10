import {fixtures} from './sql-fixtures.mjs?v=final-practice-20261209';
const numeric=new Set([20,21,23,700,701,1700]);
function canonical(result) {
 const normalize=(v,type)=>v===null?['null']:numeric.has(type)?['number',Number(v).toPrecision(12)]:[typeof v,typeof v==='object'?JSON.stringify(v):v];
 return {columns:result.fields.length,rows:result.rows.map(row=>JSON.stringify(row.map((v,i)=>normalize(v,Number(result.fields[i].dataTypeID))))).sort()};
}
export function equivalent(a,b) { const x=canonical(a),y=canonical(b);return x.columns===y.columns&&JSON.stringify(x.rows)===JSON.stringify(y.rows); }
export async function gradeSql(db,exam,question,sql) {
 if(typeof sql!=='string'||!sql.trim())return {score:0,total:4,cases:[],error:'请先输入 SQL。'};
 if(sql.length>30000)throw new Error('SQL 最多 30,000 个字符。');
 const query=sql.trim().replace(/;+\s*$/,'');
 const results=[];
 for(const fixture of fixtures(exam.family)) {
  await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public; SET search_path=public;');
  await db.exec(fixture.sql);
  const expected=await db.query(question.referenceSql,[],{rowMode:'array'});
  let actual;
  try {
   actual=await db.transaction(async tx=>{
    await tx.exec('SET TRANSACTION READ ONLY;');
    return tx.query(`SELECT * FROM (${query}\n) AS submitted_result LIMIT 5001`,[],{rowMode:'array'});
   });
   if(actual.rows.length>5000)throw new Error('结果超过 5,000 行，请检查连接条件。');
   let pass=equivalent(expected,actual);
   // The latest-loan prompt does not specify multiplicity when dates tie.
   // Accept either the course reference's join rows or one row per member.
   if(!pass&&exam.family==='library'&&question.id===9){
    const unique=await db.query(question.referenceSql.replace(/^SELECT /i,'SELECT DISTINCT '),[],{rowMode:'array'});
    pass=equivalent(unique,actual);
   }
   // Mock 5 explicitly permits pid with or without department.
   if(!pass&&exam.id==='mock-5'&&question.id===4&&actual.fields.length===2) {
    const alternate=await db.query(question.referenceSql.replace(/^SELECT p\.pid FROM/,'SELECT p.pid,p.dept FROM'),[],{rowMode:'array'});
    pass=equivalent(alternate,actual);
   }
   results.push({name:fixture.name,pass,expected:expected.rows.slice(0,8),actual:actual.rows.slice(0,8),expectedCount:expected.rows.length,actualCount:actual.rows.length,fields:actual.fields.map(f=>f.name)});
  }catch(error){results.push({name:fixture.name,pass:false,error:error.message});}
 }
 return {score:results.filter(r=>r.pass).length,total:4,cases:results,at:new Date().toISOString(),sql};
}
