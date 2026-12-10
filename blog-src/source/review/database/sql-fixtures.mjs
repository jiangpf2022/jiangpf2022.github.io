import {quiz2Schema,quiz2Fixtures} from './quiz2-fixtures.mjs?v=final-depth-20261209';
import {sourceSchemas,sourceFixtures} from './source-fixtures.mjs?v=papers-20261208b';
const literal = v => v === null ? 'NULL' : typeof v === 'number' ? String(v) : "'"+String(typeof v==='object'?JSON.stringify(v):v).replaceAll("'","''")+"'";
const insert = (table,rows) => rows.length ? `INSERT INTO ${table} VALUES ${rows.map(r=>'('+r.map(literal).join(',')+')').join(',')};` : '';
export const schemas = {
 ...sourceSchemas,
 'course-university':quiz2Schema,
 university:`CREATE TABLE person(pid int PRIMARY KEY,dept text NOT NULL); CREATE TABLE course(cid int PRIMARY KEY,dept text NOT NULL,credits int NOT NULL); CREATE TABLE attempt(aid int PRIMARY KEY,pid int NOT NULL REFERENCES person,cid int NOT NULL REFERENCES course,ts timestamp NOT NULL,score int); CREATE TABLE prereq(cid int REFERENCES course,pre int REFERENCES course,PRIMARY KEY(cid,pre)); CREATE TABLE record(id int PRIMARY KEY,doc jsonb NOT NULL);`,
 hospital:`CREATE TABLE ward(ward_code text PRIMARY KEY,ward_name text,beds int); CREATE TABLE doctor(doctor_id int PRIMARY KEY,full_name text,specialty text); CREATE TABLE patient(patient_id int PRIMARY KEY,full_name text,birth_date date); CREATE TABLE admission(admission_id int PRIMARY KEY,patient_id int NOT NULL REFERENCES patient,ward_code text NOT NULL REFERENCES ward,admitted_on date NOT NULL,discharged_on date); CREATE TABLE visit(admission_id int REFERENCES admission,doctor_id int REFERENCES doctor,visit_date date,PRIMARY KEY(admission_id,doctor_id,visit_date)); CREATE TABLE patient_chart(patient_id int PRIMARY KEY,chart jsonb NOT NULL);`,
 bike:`CREATE TABLE station(station_id int PRIMARY KEY,station_name text NOT NULL,district text NOT NULL); CREATE TABLE member(member_id int PRIMARY KEY,member_name text NOT NULL,home_district text NOT NULL,joined_on date NOT NULL); CREATE TABLE bike(bike_id int PRIMARY KEY,model text NOT NULL,kind text NOT NULL); CREATE TABLE ride(ride_id int PRIMARY KEY,bike_id int NOT NULL REFERENCES bike,member_id int REFERENCES member,start_station int NOT NULL REFERENCES station,end_station int REFERENCES station,started_at timestamp NOT NULL,ended_at timestamp); CREATE TABLE ride_log(ride_no int PRIMARY KEY,details jsonb NOT NULL);`
};
function university(variant) {
 const o=variant*100, id=x=>x+o;
 const people=[[1,'CS'],[2,'CS'],[3,'CS'],[4,'Math'],[5,'Math'],[6,'Solo'],[7,'Empty'],[8,'Cross'],[9,'CS']].map(([i,d])=>[id(i),d]);
 const courses=[[1,'CS',3],[2,'CS',3],[3,'Math',4],[4,'Math',4],[5,'Physics',2],[6,'CS',1]].map(([i,d,c])=>[id(i),d,c]);
 const base=[
 [1,1,1,'2026-10-01 12:00',60],[2,1,1,'2026-10-01 12:00',75],[3,1,1,'2026-10-31 23:59:59',90],[4,1,1,'2026-11-02',90],[5,1,1,'2026-11-03',null],
 [6,1,2,'2026-10-09',85],[7,1,3,'2026-11-01',80],[8,1,6,'2026-11-02',80],
 [9,2,1,'2026-10-01 12:00',95],[10,2,1,'2026-11-02',95],[11,3,2,'2026-10-01',null],
 [12,4,3,'2026-09-30 23:59:59',80],[13,4,3,'2026-10-10',80],[14,4,4,'2026-10-31 23:59:59',90],
 [15,5,3,'2026-10-05',85],[16,5,3,'2026-11-01',85],[17,8,1,'2026-11-01',85],
 [18,9,3,'2026-10-08',80],[19,9,1,'2026-10-09',80],[20,9,1,'2026-10-09',100],
 [21,9,1,'2026-10-10',95],[22,2,3,'2026-11-02',null]
 ];
 if(variant>0)base.push([23,2,2,'2026-10-31 23:59:59.999',79],[24,2,2,'2026-11-01',94],[25,5,4,'2026-11-02',80]);
 if(variant>1) {
  let seed=9182;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
  for(let n=0;n<45;n++)base.push([30+n,1+Math.floor(rnd()*5),1+Math.floor(rnd()*6),`2026-${rnd()<.5?'10':'11'}-${String(1+Math.floor(rnd()*28)).padStart(2,'0')} 12:00`,rnd()<.2?null:Math.floor(rnd()*101)]);
 }
 const attempts=base.map(([a,p,c,t,s])=>[id(a),id(p),id(c),t,s]);
 const prereqs=[[2,1],[3,2],[1,3],[4,3],[6,1]].map(r=>r.map(id));
 const docs=[
 {dept:'CS',status:null,items:[{code:'x',qty:3,level:'high'},{code:'y',qty:2,level:'high'}],metrics:{cost:40,minutes:10},tags:['urgent']},
 {dept:'CS',status:'done',closed:null,items:[{code:'x',qty:3,level:'high'},{code:'y',level:'low'}],metrics:{cost:100,minutes:20},tags:['urgent']},
 {dept:'Math',status:'pending',items:[{code:'x',qty:2,level:'high'},{code:'x',qty:2,level:'high'},{code:'y',qty:4}],metrics:{cost:100,minutes:30},tags:['urgent']},
 {status:null,items:[{code:'x',qty:3,level:'low'},{code:'x',qty:3,level:'low'},{code:'z',qty:0}],metrics:{cost:500,minutes:0}},
 {dept:'Physics',metrics:{cost:9,minutes:8},tags:['urgent']},
 {dept:'CS',status:null,closed:{},items:[{code:'x',qty:3,level:'high'},{code:'y',qty:1,level:'low'}],metrics:{cost:20}},
 {dept:'Math',status:'done',items:[],metrics:{cost:110}},
 {dept:'Empty',metrics:{cost:150,minutes:12},tags:['other']},
 {dept:'CS',status:'ready',items:[{code:'x',qty:2},{code:'y',qty:2}],metrics:{cost:50,minutes:15},tags:['urgent']},
 {dept:'Math',status:'pending',items:[{code:'x',qty:3,level:'high'},{code:'y',qty:3},{code:'x',qty:3,level:'high'}],metrics:{cost:99.99,minutes:5},tags:['urgent']},
 {dept:'CS',status:null,closed:null,metrics:{cost:100,minutes:0}},
 {items:[{code:'x',qty:3,level:'high'}]}, {dept:'CS',items:[{level:'high',qty:4},{code:'x',qty:3,level:'high'}]},
 {dept:'Math',status:null,items:[{code:'x',qty:3.5,level:'high'},{code:'y',qty:2.5}],metrics:{cost:49.99,minutes:2.5}},
 {dept:'CS',items:[{code:'x',qty:1},{code:'y',qty:5}]}, {dept:'CS',status:'done',tags:['urgent'],items:[]}
 ];
 if(variant)docs.push({dept:'Math',status:null,items:[{code:'x',qty:2},{code:'y',qty:3}],metrics:{cost:100,minutes:99},tags:['urgent']});
 return insert('person',people)+insert('course',courses)+insert('attempt',attempts)+insert('prereq',prereqs)+insert('record',docs.map((d,i)=>[id(i+1),d]));
}
function hospital(variant) {
 const o=variant*100,id=x=>x+o;
 const admissions=[[1,1,'A','2026-01-01','2026-01-05'],[2,1,'A','2026-01-05','2026-01-05'],[3,1,'A','2026-02-04','2026-02-04'],[4,1,'A','2026-03-07',null],[5,2,'B','2026-01-01','2026-01-02'],[6,2,'A','2026-01-10','2026-01-12'],[7,2,'B','2026-02-01',null],[8,3,'D','2026-01-01','2026-01-10'],[9,4,'A','2026-10-01',null]];
 if(variant)admissions.push([10,5,'B','2026-01-01','2026-01-02'],[11,5,'B','2026-02-02',null]);
 if(variant===1)for(const row of admissions)if(row[4]===null)row[4]=row[3];
 const charts=[{ward:'4B',allergies:[{substance:'penicillin',severity:'severe'}]}, {ward:'4B',discharge:null,allergies:[{substance:'penicillin',severity:'severe'}]}, {ward:'X',allergies:[{substance:'penicillin',severity:'mild'},{substance:'latex',severity:'severe'}]}, {allergies:[{substance:'penicillin',severity:'severe',extra:1}]}, {ward:'A',allergies:[{substance:'penicillin',severity:'severe'},{substance:'penicillin',severity:'severe'}]}, {allergies:[]},{ward:'A'},{ward:'A',discharge:{to:'home'},allergies:[{substance:'penicillin',severity:'severe'}]}, {ward:'M',allergies:[{substance:'latex',severity:'mild'}]}, {ward:'M',allergies:[{substance:'penicillin',severity:'moderate'}]}, {ward:'M',discharge:null,allergies:[{substance:'penicillin',severity:'severe'}]}, {ward:'Y',allergies:[{substance:'penicillin',severity:'mild'},{substance:'latex',severity:'severe'},{substance:'latex',severity:'severe'}]}];
 const visits=[[1,1,'2026-10-01'],[1,1,'2026-10-02'],[2,1,'2026-10-03'],[5,1,'2026-09-30'],[7,1,'2026-10-31'],[4,2,'2026-10-04'],[7,2,'2026-10-05'],[7,2,'2026-11-01']];
 if(variant)visits.push([3,1,'2026-10-06']);
 if(variant>1)visits.push([8,3,'2026-10-07']);
 return insert('ward',[['A','North',10],['B','South',12],['C','Empty',20],['D','Past',10]])+insert('doctor',[[id(1),'Lee','General'],[id(2),'Lee','Surgery'],[id(3),'Kim','General'],[id(4),'No visit','General']])+insert('patient',Array.from({length:12},(_,i)=>[id(i+1),`Patient ${i+1}`,'2000-01-01']))+insert('admission',admissions.map(([a,p,...r])=>[id(a),id(p),...r]))+insert('visit',visits.map(([a,d,t])=>[id(a),id(d),t]))+insert('patient_chart',charts.map((d,i)=>[id(i+1),d]));
}
function bike(variant) {
 const o=variant*100,id=x=>x+o;
 const rides=[[1,1,1,1,2,'2026-10-01','2026-10-01 01:00'],[2,1,1,2,1,'2026-10-31 23:59:59','2026-11-01 01:00'],[3,2,1,1,2,'2026-10-15','2026-10-15 01:00'],[4,1,2,1,2,'2026-10-10','2026-10-10 01:00'],[5,1,3,2,null,'2026-10-12',null],[6,2,null,1,2,'2026-10-15','2026-10-15 01:00'],[7,2,2,2,1,'2026-11-01','2026-11-01 01:00'],[8,1,1,1,2,'2026-09-30 23:59:59','2026-10-01 01:00']];
 if(variant)rides.push([9,1,2,1,2,'2026-10-31 23:59:59.999','2026-11-01 02:00']);
 rides.push([10,1,1,2,1,'2026-10-01 01:30','2026-10-01 02:00'],[11,2,2,1,2,'2026-10-31 23:59:59.999','2026-11-01 00:15'],[12,1,3,3,1,'2026-10-02','2026-10-02 00:30']);
 if(variant>1)rides.push([13,3,1,1,2,'2026-10-03','2026-10-03 00:20'],[14,1,1,1,2,'2026-10-31 23:59:59','2026-11-01 01:00'],[15,2,4,4,4,'2026-10-20','2026-10-20']);
 const log=(district,end,minutes,extra={})=>({bike:{code:'E-1',kind:'electric',battery:{start:64,...(end===null?{}:{end})}},from:{station:'Pier',...(district===null?{}:{district})},...(minutes===null?{}:{to:{station:'Oak',district:'Uptown'},minutes}),...extra});
 const logs=[log('Harbor',9,22),log('Harbor',15,40),log('Harbor',14.9,3),log('Uptown',0,0),log(null,3,20),log('Harbor',null,null),log('Uptown',10,12,{bike:{code:'C-1',kind:'classic'}}),log('Empty',90,20),log('Harbor',14,38),log('Valid',5,21),log('Valid',10,24)];
 return insert('station',[[id(1),'Pier','Harbor'],[id(2),'Oak','Uptown'],[id(3),'West','Harbor'],[id(4),'Zero','Empty']])+insert('member',Array.from({length:9},(_,i)=>[id(i+1),`Member ${i+1}`,i>=7?'Empty':i%2?'Uptown':'Harbor','2026-01-01']))+insert('bike',[[id(1),'X',variant===1?'classic':'electric'],[id(2),'Y','classic'],[id(3),'Unused electric','electric']])+insert('ride',rides.map(([r,b,m,s,e,...t])=>[id(r),id(b),m===null?null:id(m),id(s),e===null?null:id(e),...t]))+insert('ride_log',logs.map((d,i)=>[id(i+1),d]));
}
export function fixtures(family) {
 if(family==='course-university')return quiz2Fixtures();
 const source=sourceFixtures(family);if(source)return source;
 const make={university,hospital,bike}[family];
 if(!make)throw new Error('Unknown question schema');
 return [{name:'常规数据与重复记录',sql:schemas[family]+make(0)},{name:'边界、NULL 与零匹配',sql:schemas[family]+make(1)},{name:'变化数据与额外记录',sql:schemas[family]+make(2)},{name:'空表',sql:schemas[family]}];
}
