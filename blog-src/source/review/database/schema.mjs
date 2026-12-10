import {schemas as executableSchemas} from './sql-fixtures.mjs?v=final-practice-20261209';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const col=(name,type)=>({name,type});
const fk=(columns,table,target=columns)=>({columns,table,target});
const table=(name,columns,primaryKey=[],foreignKeys=[])=>({name,columns:columns.map(([n,t])=>col(n,t)),primaryKey,foreignKeys});
export const universitySchema={id:'course-university',title:'课程大学数据库',notice:'按你提供的标准结构整理。PK 为主键；多个 PK 字段共同组成复合主键。外键按完整字段组列出，未额外假定普通字段为 NOT NULL。',tables:[
 table('department',[['dept_name','VARCHAR(20)'],['building','VARCHAR(15)'],['budget','NUMERIC(12,2)']],['dept_name']),
 table('course',[['course_id','VARCHAR(8)'],['title','VARCHAR(50)'],['dept_name','VARCHAR(20)'],['credits','INTEGER']],['course_id'],[fk(['dept_name'],'department')]),
 table('instructor',[['ID','VARCHAR(5)'],['name','VARCHAR(20)'],['dept_name','VARCHAR(20)'],['salary','NUMERIC(8,2)']],['ID'],[fk(['dept_name'],'department')]),
 table('student',[['ID','VARCHAR(5)'],['name','VARCHAR(20)'],['dept_name','VARCHAR(20)'],['tot_cred','INTEGER']],['ID'],[fk(['dept_name'],'department')]),
 table('classroom',[['building','VARCHAR(15)'],['room_number','VARCHAR(7)'],['capacity','INTEGER']],['building','room_number']),
 table('section',[['course_id','VARCHAR(8)'],['sec_id','VARCHAR(8)'],['semester','VARCHAR(6)'],['year','INTEGER'],['building','VARCHAR(15)'],['room_number','VARCHAR(7)']],['course_id','sec_id','semester','year'],[fk(['course_id'],'course'),fk(['building','room_number'],'classroom')]),
 table('teaches',[['ID','VARCHAR(5)'],['course_id','VARCHAR(8)'],['sec_id','VARCHAR(8)'],['semester','VARCHAR(6)'],['year','INTEGER']],['ID','course_id','sec_id','semester','year'],[fk(['ID'],'instructor'),fk(['course_id','sec_id','semester','year'],'section')]),
 table('takes',[['ID','VARCHAR(5)'],['course_id','VARCHAR(8)'],['sec_id','VARCHAR(8)'],['semester','VARCHAR(6)'],['year','INTEGER'],['grade','VARCHAR(2)']],['ID','course_id','sec_id','semester','year'],[fk(['ID'],'student'),fk(['course_id','sec_id','semester','year'],'section')]),
 table('advisor',[['s_ID','VARCHAR(5)'],['i_ID','VARCHAR(5)']],['s_ID'],[fk(['s_ID'],'student',['ID']),fk(['i_ID'],'instructor',['ID'])]),
 table('prereq',[['course_id','VARCHAR(8)'],['prereq_id','VARCHAR(8)']],['course_id','prereq_id'],[fk(['course_id'],'course'),fk(['prereq_id'],'course',['course_id'])])
]};

// This parser reads the DDL used by the existing four-dataset SQL grader.
// Displayed exam types therefore cannot drift from the executable fixtures.
export function splitColumns(text){let depth=0,start=0,out=[];for(let i=0;i<text.length;i++){if(text[i]==='(')depth++;if(text[i]===')')depth--;if(text[i]===','&&depth===0){out.push(text.slice(start,i).trim());start=i+1;}}out.push(text.slice(start).trim());return out;}
export function parseDDL(ddl,id='runtime',title='本题数据库'){
 const tables=[];
 for(const match of ddl.matchAll(/CREATE TABLE\s+(\w+)\s*\(([^;]+)\);/gi)){
  const t={name:match[1],columns:[],primaryKey:[],foreignKeys:[]};
  for(const part of splitColumns(match[2])){
   const pk=part.match(/^PRIMARY KEY\s*\(([^)]+)\)/i);if(pk){t.primaryKey=pk[1].split(',').map(s=>s.trim());continue;}
   const f=part.match(/^FOREIGN KEY\s*\(([^)]+)\)\s*REFERENCES\s+(\w+)\s*\(([^)]+)\)/i);if(f){t.foreignKeys.push(fk(f[1].split(',').map(s=>s.trim()),f[2],f[3].split(',').map(s=>s.trim())));continue;}
   const c=part.match(/^(\w+)\s+([\w]+(?:\s*\([\d, ]+\))?)/i);if(!c)throw new Error('Unrecognized schema column: '+part);
   t.columns.push({name:c[1],type:c[2].toUpperCase(),notNull:/NOT NULL|PRIMARY KEY/i.test(part)});
   if(/PRIMARY KEY/i.test(part))t.primaryKey.push(c[1]);
   const ref=part.match(/REFERENCES\s+(\w+)(?:\s*\(([^)]+)\))?/i);if(ref)t.foreignKeys.push(fk([c[1]],ref[1],ref[2]?ref[2].split(',').map(s=>s.trim()):[]));
  }
  for(const c of t.columns)if(t.primaryKey.includes(c.name))c.notNull=true;
  tables.push(t);
 }
 for(const t of tables)for(const f of t.foreignKeys)if(!f.target.length)f.target=tables.find(t=>t.name===f.table)?.primaryKey??[];
 return {id,title,tables};
}
export const runtimeSchemas=Object.fromEntries(Object.entries(executableSchemas).map(([family,ddl])=>[family,parseDDL(ddl,family,{university:'本卷示例库：person / course / attempt',hospital:'本卷医院数据库',bike:'本卷共享单车数据库'}[family])]));

const jsonInstructor={id:'json-instructor',title:'教师 JSON 文档表',notice:'课件给出了 doc 查询与文档示例，未给出完整 CREATE TABLE。这里明确补充用于网页练习的参考定义：id 沿用大学库教师标识类型；未声明它必须引用 instructor。JSON 内部字段与普通 SQL 列分开列出。',tables:[table('instructor_doc',[['id','VARCHAR(5)'],['doc','JSONB']],['id'])],paths:[['doc.name.lastname','string','教师姓氏'],['doc.deptname','string','系名'],['doc.teaches','array<object>','可缺失；用空数组处理缺失值'],['doc.teaches[].course_id','string','课程编号'],['doc.teaches[].semester','string','学期']]};
const jsonCourse={id:'json-course',title:'课程 JSON 文档表',notice:'课件以 doc 列中的课程文档为查询对象，未给出完整 DDL。下面只列出本题需要的 JSONB 列；课件未指定物理主键，不作额外假定。course_id 是文档内部的键。',tables:[table('course_doc',[['doc','JSONB']])],paths:[['doc.course_id','string','课程编号'],['doc.credits','number','学分，比较前按需转数值'],['doc.dept.name','string','系名'],['doc.dept.building','string','楼名']]};
const examPaths={
 university:[['doc.dept','string','可缺失'],['doc.status','string | JSON null','可缺失'],['doc.closed','object | JSON null','存在即表示有此键'],['doc.items','array<object>','可缺失，不是 JSON null'],['doc.items[].code / level','string','按题设匹配同一数组对象'],['doc.items[].qty','number','有该键时为非空数值'],['doc.metrics.cost / minutes','number','可缺失'],['doc.tags','array<string>','可缺失']],
 hospital:[['chart.ward','string','可缺失'],['chart.bed','number','可缺失'],['chart.allergies','array<object>','可缺失或为空数组'],['chart.allergies[].substance','string','过敏物质'],['chart.allergies[].severity','string','mild / moderate / severe'],['chart.discharge','object | JSON null','有该键即表示已出院']],
 bike:[['details.bike.code / kind','string','车型 kind 区分 electric / classic'],['details.bike.battery.start / end','number','classic 无 battery；未完成行程无 end'],['details.from.station / district','string','district 可缺失'],['details.to','object','未完成行程可缺失'],['details.minutes','number','未完成行程可缺失']]
};

const supplementalNotice='原题只给出了简写关系模式，未注明的字段类型在此作为练习约定补充；未指定的主键、外键或非空约束不另行假定。题目给出的约束仍适用。';
const drillSchemas={
 '59-1':{id:'drill-dept',title:'部门与员工',notice:supplementalNotice,tables:[table('dept',[['did','INTEGER']],['did']),table('emp',[['eid','INTEGER'],['did','INTEGER'],['active','BOOLEAN']],['eid'],[fk(['did'],'dept')])]},
 '59-2':{id:'drill-member',title:'会员与骑行记录',notice:supplementalNotice+' ride.mid 可为 SQL NULL。',tables:[table('member',[['mid','INTEGER']],['mid']),table('ride',[['rid','INTEGER'],['mid','INTEGER'],['finished','BOOLEAN'],['region','TEXT']],['rid'])]},
 '60-1':{id:'drill-universal',title:'人员、必修课程与完成记录',notice:supplementalNotice,tables:[table('person',[['p','INTEGER']]),table('required',[['c','INTEGER']]),table('done',[['p','INTEGER'],['c','INTEGER']])]},
 '60-2':{id:'drill-sale',title:'销售记录',notice:supplementalNotice,tables:[table('sale',[['id','INTEGER'],['shop','TEXT'],['ts','TIMESTAMP'],['amount','NUMERIC(12,2)']],['id'])]},
 '60-3':{id:'drill-edge',title:'有向边',notice:supplementalNotice+' 允许循环，不附加无环约束。',tables:[table('edge',[['src','INTEGER'],['dst','INTEGER']])]},
 '60-4':{id:'drill-orders',title:'订单时间条件',notice:'本题练习日期/时间戳的筛选谓词，只给出使用的时间列。其他列、主键与外键未指定。',tables:[table('orders',[['ts','TIMESTAMP']])]}
};
drillSchemas['59-3']=drillSchemas['59-1'];

export function checkpointSchema(q){
 if(q.schemaId==='course-university')return universitySchema;
 if(q.lesson<=4&&(q.kind==='written'||universitySchema.tables.some(t=>new RegExp('\\b'+t.name+'\\b','i').test(q.text))))return universitySchema;
 if(q.lesson===10&&q.kind==='written')return /course_doc/.test(q.text)?jsonCourse:jsonInstructor;
 return null;
}
export function examSchema(exam,q){
 if(q.kind!=='sql')return null;
 const base=runtimeSchemas[exam.family];
 if(exam.id.startsWith('dbcourse-'))return {...base,title:'本卷 '+exam.family+' 数据库',tables:base.tables.filter(t=>q.id===13?t.name==='folio':t.name!=='folio'),notice:'字段与本系统 SQL 评分 DDL 一致。电子卷类型按课程页面；纸质卷未指定的类型作为练习约定。',assumptions:exam.schema,...(q.id===13?{paths:[['bill.hotel','string','hotel name; key may be absent'],['bill.charges','array<object>','may be absent or empty'],['bill.charges[].type','string','charge category'],['bill.charges[].amount','number','euros; may contain cents']]}:{})};
 const jsonTable={university:'record',hospital:'patient_chart',bike:'ride_log'}[exam.family];
 return {...base,tables:base.tables.filter(t=>q.id===13?t.name===jsonTable:t.name!==jsonTable),notice:'字段类型与网页 SQL 评分使用的实际 DDL 一致；题设附加假设和 NULL 规则以本题原文为准。'+(exam.family==='university'?' 这里的 course(cid, dept, credits) 是本卷示例表，与课后测验中的 course(course_id, title, dept_name, credits) 不同。':''),...(q.id===13?{paths:examPaths[exam.family]}:{assumptions:exam.schema})};
}
export function drillSchema(page,number){return drillSchemas[`${page}-${number}`]??null;}
export function ddlFor(schema){
 return schema.tables.map(t=>`CREATE TABLE ${t.name} (\n${[...t.columns.map(c=>`  ${c.name} ${c.type}${c.notNull?' NOT NULL':''}`),...(t.primaryKey.length?[`  PRIMARY KEY (${t.primaryKey.join(', ')})`]:[]),...t.foreignKeys.map(f=>`  FOREIGN KEY (${f.columns.join(', ')}) REFERENCES ${f.table} (${f.target.join(', ')})`)].join(',\n')}\n);`).join('\n\n');
}
function tableMarkup(t){return `<section class="schema-table"><h4>${esc(t.name)}</h4><div class="schema-scroll"><table><thead><tr><th scope="col">字段</th><th scope="col">类型</th><th scope="col">键 / 约束</th></tr></thead><tbody>${t.columns.map(c=>`<tr><th scope="row">${esc(c.name)}${t.primaryKey.includes(c.name)?'<span class="schema-pk">PK</span>':''}</th><td><code>${esc(c.type)}</code></td><td>${t.foreignKeys.filter(f=>f.columns.includes(c.name)).map(f=>`FK → ${esc(f.table)}${f.columns.length>1?'（复合）':''}`).join('<br>')}${c.notNull?' · NOT NULL':''}</td></tr>`).join('')}</tbody></table></div><p>${t.primaryKey.length?`主键：(${t.primaryKey.map(esc).join(', ')})`:'主键：题设未指定'}</p>${t.foreignKeys.map(f=>`<p class="schema-fk">${f.columns.length>1?'复合外键':'外键'}：(${f.columns.map(esc).join(', ')}) → ${esc(f.table)}(${f.target.map(esc).join(', ')})</p>`).join('')}</section>`;}
export function schemaMarkup(schema,{text='',open=false}={}){
 if(!schema)return '';
 const required=schema.id==='course-university'?schema.tables.filter(t=>new RegExp('\\b'+t.name+'\\b','i').test(text)):schema.tables;
 const visible=required.length?required:schema.tables,other=schema.tables.filter(t=>!visible.includes(t));
 return `<details class="question-schema" ${open?'open':''}><summary><span class="schema-title">本题 Schema · ${esc(schema.title)}</span><span class="schema-summary-meta">${schema.tables.length} 张表 · <span class="schema-expand-label">展开</span><span class="schema-collapse-label">收起</span></span></summary><div class="schema-panel" role="region" aria-label="Schema 内容：${esc(schema.title)}" tabindex="0"><p class="schema-notice">${esc(schema.notice??'')}</p><div class="schema-grid">${visible.map(tableMarkup).join('')}</div>${other.length?`<details class="schema-other"><summary>展开完整大学库（另 ${other.length} 张表）</summary><div class="schema-grid">${other.map(tableMarkup).join('')}</div></details>`:''}${schema.paths?`<h4>JSON 文档内部结构</h4><div class="schema-scroll"><table class="schema-paths"><thead><tr><th>字段路径</th><th>JSON 类型</th><th>规则</th></tr></thead><tbody>${schema.paths.map(([p,t,n])=>`<tr><th>${esc(p)}</th><td>${esc(t)}</td><td>${esc(n)}</td></tr>`).join('')}</tbody></table></div>`:''}${schema.assumptions?`<details class="schema-assumptions"><summary>题设原有约束与假设</summary><pre>${esc(schema.assumptions)}</pre></details>`:''}<details class="schema-ddl"><summary>查看完整参考 CREATE TABLE</summary><pre>${esc(ddlFor(schema))}</pre></details></div></details>`;
}
export const checkpointSchemaMarkup=q=>schemaMarkup(checkpointSchema(q),{text:q.text});
export const examSchemaMarkup=(exam,q)=>schemaMarkup(examSchema(exam,q));
export const drillSchemaMarkup=(page,number)=>schemaMarkup(drillSchema(page,number));
