const literal=v=>v===null?'NULL':typeof v==='number'?String(v):"'"+String(v).replaceAll("'","''")+"'";
const insert=(t,rows)=>rows.length?`INSERT INTO ${t} VALUES ${rows.map(r=>'('+r.map(literal).join(',')+')').join(',')};`:'';
export const quiz2Schema=`CREATE TABLE course(course_id VARCHAR(8) PRIMARY KEY,title VARCHAR(50),dept_name VARCHAR(20),credits INTEGER); CREATE TABLE student(ID VARCHAR(5) PRIMARY KEY,name VARCHAR(20) NOT NULL,dept_name VARCHAR(20),tot_cred INTEGER); CREATE TABLE section(course_id VARCHAR(8) REFERENCES course,sec_id VARCHAR(8),semester VARCHAR(6),year INTEGER,building VARCHAR(15),room_number VARCHAR(7),PRIMARY KEY(course_id,sec_id,semester,year)); CREATE TABLE takes(ID VARCHAR(5) REFERENCES student,course_id VARCHAR(8),sec_id VARCHAR(8),semester VARCHAR(6),year INTEGER,grade VARCHAR(2),PRIMARY KEY(ID,course_id,sec_id,semester,year),FOREIGN KEY(course_id,sec_id,semester,year) REFERENCES section(course_id,sec_id,semester,year));`;
export function quiz2Rows(variant=0){
 const course=[['C1','Same title','CS',3],['C2','Same title','Math',3],['C3','Other','CS',4],['C4','No section','CS',1]];
 const student=[['S1','Same name','CS',30],['S2','Same name','Math',10],['S3','Third','CS',60],['S4','No enrollment','CS',0]];
 const year=variant===1?2016:2017;
 const section=[['C1','1','Fall',year,'Main','1'],['C1','1','Spring',year,'Main','1'],['C1','1','Fall',2018,'Main','1'],['C2','1','Fall',year,'Main','2'],['C2','1','Fall',2018,'Main','2'],['C2','2','Spring',2018,'Main','2'],['C3','1','Fall',2018,'Main','3']];
 const takes=[['S1','C1','1','Fall',year,null],['S1','C2','1','Fall',year,'A'],['S2','C1','1','Fall',year,'B'],['S2','C2','1','Fall',2018,'A'],['S3','C1','1','Fall',2018,null]];
 if(variant===2){section.push(['C1','2','Spring',2017,'Main','1']);takes.push(['S1','C1','1','Fall',2018,'A']);student.push(['S5','No enrollment','CS',0]);}
 return {course,student,section,takes};
}
export function quiz2Fixtures(){return [0,1,2,3].map(v=>({name:['复合主键与NULL成绩','2017无要求课程的空集','重名、跨学期与重复课程','全空表'][v],sql:quiz2Schema+(v===3?'':Object.entries(quiz2Rows(v)).map(([t,rows])=>insert(t,rows)).join(''))}));}
