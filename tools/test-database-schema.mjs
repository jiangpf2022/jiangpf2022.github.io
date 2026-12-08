import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '../blog-src/source/review/database/vendor/pglite/index.js';
import {universitySchema,runtimeSchemas,ddlFor,checkpointSchema,examSchema,drillSchema,schemaMarkup} from '../blog-src/source/review/database/schema.mjs';
const root=new URL('../blog-src/source/review/database/',import.meta.url);
assert.equal(universitySchema.tables.length,10);
assert.equal(universitySchema.tables.reduce((n,t)=>n+t.columns.length,0),39);
const tables=new Map(universitySchema.tables.map(t=>[t.name,t]));
assert.equal(tables.get('department').columns.find(c=>c.name==='budget').type,'NUMERIC(12,2)');
assert.equal(tables.get('instructor').columns.find(c=>c.name==='salary').type,'NUMERIC(8,2)');
assert.deepEqual(tables.get('section').primaryKey,['course_id','sec_id','semester','year']);
assert.deepEqual(tables.get('takes').primaryKey,['ID','course_id','sec_id','semester','year']);
assert.deepEqual(tables.get('section').foreignKeys[1],{columns:['building','room_number'],table:'classroom',target:['building','room_number']});
for(const name of ['teaches','takes'])assert.deepEqual(tables.get(name).foreignKeys[1],{columns:['course_id','sec_id','semester','year'],table:'section',target:['course_id','sec_id','semester','year']});
for(const t of universitySchema.tables)for(const f of t.foreignKeys){assert.equal(f.columns.length,f.target.length);const parent=tables.get(f.table);assert.ok(parent);for(let i=0;i<f.columns.length;i++)assert.equal(t.columns.find(c=>c.name===f.columns[i]).type,parent.columns.find(c=>c.name===f.target[i]).type);}
const cp=JSON.parse(readFileSync(new URL('checkpoints.json',root),'utf8')).checkpoints;
let codeCount=0;
for(const c of cp)for(const q of c.questions){if(q.kind==='written'&&(q.lesson<=4||q.lesson===10)){const schema=checkpointSchema(q);assert.ok(schema,q.id);assert.ok(schema.tables.every(t=>t.columns.every(c=>c.name&&c.type)));assert.match(schemaMarkup(schema,{text:q.text}),/本题 Schema/);codeCount++;}}
assert.equal(checkpointSchema(cp[2].questions.find(q=>q.id==='L03-p080')),null,'do not attach the university schema to the separate specialization DDL');
const exams=JSON.parse(readFileSync(new URL('exams.json',root),'utf8')).exams;
let examCount=0;
for(const e of exams)for(const q of e.questions.filter(q=>q.kind==='sql')){
 const schema=examSchema(e,q);assert.ok(schema);assert.ok(schema.tables.length);examCount++;
 if(q.id===13){assert.equal(schema.tables.length,1);assert.ok(schema.paths.length);assert.ok(schema.tables[0].columns.some(c=>c.type==='JSONB'));}
 else assert.ok(!schema.tables.some(t=>t.columns.some(c=>c.type==='JSONB')));
}
assert.equal(examCount,36);
assert.equal(runtimeSchemas.university.tables.find(t=>t.name==='course').columns[0].name,'cid');
assert.equal(universitySchema.tables.find(t=>t.name==='course').columns[0].name,'course_id');
assert.ok(runtimeSchemas.hospital.tables.some(t=>t.name==='admission'));
assert.ok(runtimeSchemas.bike.tables.some(t=>t.name==='ride'));
for(const [page,n]of [[59,1],[59,2],[59,3],[60,1],[60,2],[60,3],[60,4]])assert.ok(drillSchema(page,n));
assert.equal(drillSchema(58,1),null);
const db=new PGlite();
await db.exec(ddlFor(universitySchema));
await db.exec("INSERT INTO department VALUES ('Physics','B1',10000); INSERT INTO course VALUES ('CS101','Intro','Physics',3); INSERT INTO classroom VALUES ('B1','101',30),('B2','202',40); INSERT INTO instructor VALUES ('i1','Teacher','Physics',80000); INSERT INTO section VALUES ('CS101','1','Fall',2026,'B1','101'); INSERT INTO teaches VALUES ('i1','CS101','1','Fall',2026);");
await assert.rejects(()=>db.exec("INSERT INTO section VALUES ('CS101','2','Fall',2026,'B1','202');"),/foreign key/i);
await assert.rejects(()=>db.exec("INSERT INTO teaches VALUES ('i1','CS101','1','Spring',2026);"),/foreign key/i);
await db.close();
console.log(`Schema checks passed: 10 university tables / 39 fields; ${codeCount} checkpoint code questions; 36 exam SQL questions; 7 drills; executable composite foreign keys.`);
const restoredStar=JSON.parse(readFileSync(new URL('checkpoint-source-additions.json',root),'utf8')).questions.find(q=>q.id==='L09-star-worked');
assert.equal(checkpointSchema(restoredStar),universitySchema);
assert.match(schemaMarkup(checkpointSchema(restoredStar),{text:restoredStar.text}),/takes/);
