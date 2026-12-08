const literal=v=>v===null?'NULL':typeof v==='number'?String(v):"'"+String(typeof v==='object'?JSON.stringify(v):v).replaceAll("'","''")+"'";
const insert=(t,rows)=>rows.length?`INSERT INTO ${t} VALUES ${rows.map(r=>'('+r.map(literal).join(',')+')').join(',')};`:'';
export const sourceSchemas={
 store:`CREATE TABLE customer(customer_id integer PRIMARY KEY,name text,city text); CREATE TABLE product(product_id integer PRIMARY KEY,name text,category text,price numeric(12,2)); CREATE TABLE orders(order_id integer PRIMARY KEY,customer_id integer NOT NULL REFERENCES customer,order_date date NOT NULL); CREATE TABLE order_line(order_id integer NOT NULL REFERENCES orders,product_id integer NOT NULL REFERENCES product,quantity integer,PRIMARY KEY(order_id,product_id));`,
 airline:`CREATE TABLE airport(code text PRIMARY KEY,city text,country text); CREATE TABLE flight(flight_id integer PRIMARY KEY,origin text REFERENCES airport(code),destination text REFERENCES airport(code),departs timestamp,capacity integer); CREATE TABLE passenger(passenger_id integer PRIMARY KEY,name text NOT NULL,country text); CREATE TABLE booking(flight_id integer REFERENCES flight,passenger_id integer REFERENCES passenger,seat text,price numeric(12,2),PRIMARY KEY(flight_id,passenger_id));`,
 library:`CREATE TABLE member(member_id integer PRIMARY KEY,name text,city text,joined date); CREATE TABLE book(book_id integer PRIMARY KEY,title text,genre text,author text); CREATE TABLE loan(loan_id integer PRIMARY KEY,member_id integer REFERENCES member,book_id integer REFERENCES book,out_date date,returned_date date);`,
 hotel:`CREATE TABLE hotel(hotel_id integer PRIMARY KEY,name text NOT NULL,city text NOT NULL,country text NOT NULL); CREATE TABLE room(hotel_id integer NOT NULL REFERENCES hotel,room_no integer NOT NULL,room_type text NOT NULL,rate integer NOT NULL,PRIMARY KEY(hotel_id,room_no)); CREATE TABLE guest(guest_id integer PRIMARY KEY,name text NOT NULL,country text NOT NULL); CREATE TABLE stay(stay_id integer PRIMARY KEY,guest_id integer NOT NULL REFERENCES guest,hotel_id integer NOT NULL,room_no integer NOT NULL,check_in date NOT NULL,nights integer NOT NULL,FOREIGN KEY(hotel_id,room_no) REFERENCES room(hotel_id,room_no)); CREATE TABLE folio(folio_id integer PRIMARY KEY,bill jsonb NOT NULL);`
};
function store(v){
 const orders=[[1,1,'2026-01-01'],[2,1,'2026-01-04'],[3,2,'2026-01-02'],[4,2,'2026-02-01'],[5,3,'2026-01-10'],[6,4,'2026-01-07'],[7,5,'2026-01-09'],[8,6,'2026-01-09'],[9,7,'2026-01-09']];
 const lines=[[1,1,1],[1,2,0],[2,1,3],[3,1,1],[4,3,1],[5,2,null],[6,3,2],[7,4,null],[8,1,-1],[8,4,2]];
 if(v===1){orders.push([10,1,'2026-02-03']);lines.push([10,3,1]);}
 if(v===2){orders.push([10,3,'2026-01-15'],[11,8,'2026-03-01']);lines.push([10,1,2],[11,2,1]);}
 return insert('customer',Array.from({length:8},(_,i)=>[i+1,i<3?'Same Name':`Customer ${i+1}`,'NY']))+insert('product',[[1,'Book A','Books',10],[2,'Book B','Books',10],[3,'Phone','Electronics',100],[4,'Unknown',null,null],[5,'Empty','Books',20]])+insert('orders',orders)+insert('order_line',lines);
}
function airline(v){
 const flights=[[1,'AAA','BBB'],[2,'BBB','AAA'],[3,'BBB','AAA'],[4,'AAA','BBB'],[5,'AAA','CCC'],[6,'CCC','AAA'],[7,'AAA','AAA'],[8,null,'AAA'],[9,'AAA',null],[10,'BBB','CCC'],[11,'CCC','BBB'],[12,'DDD','AAA']];
 const bookings=[[1,1,'1A',10],[1,2,null,null],[2,1,null,null],[3,2,'2A',20],[4,3,'3A',30],[5,1,null,null],[6,1,null,0],[7,1,'1A',10],[8,1,'1A',10],[9,1,'1A',10],[10,2,'1A',10],[11,2,'1A',10]];
 if(v===1)bookings.push([3,3,null,null],[1,4,'4A',0]);
 if(v===2){bookings.push([4,4,null,null],[2,3,'3A',20],[3,4,'4A',20]);flights.push([13,'AAA','BBB']);}
 return insert('airport',['AAA','BBB','CCC','DDD'].map(c=>[c,c,'Country']))+insert('flight',flights.map(r=>[...r,null,null]))+insert('passenger',Array.from({length:5},(_,i)=>[i+1,'Passenger '+(i+1),null]))+insert('booking',bookings);
}
function library(v){
 const books=[[1,'A','Fiction','Author A'],[2,'B','Fiction','Author A'],[3,'C','Science','Author B'],[4,'D',null,'Author C'],[5,'E','History','Author C'],[6,'F','Fiction','Author D'],[7,'G','Fiction','Author E']];
 const loans=[[1,1,1,'2026-01-01','2026-01-03'],[2,1,2,'2026-01-05',null],[3,2,1,'2026-01-01',null],[4,2,3,'2026-01-06','2026-01-07'],[5,3,2,'2026-01-03','2026-01-04'],[6,4,3,'2026-01-04',null],[7,3,4,'2026-01-05',null],[8,4,5,'2026-01-05',null],[9,1,1,'2026-01-02','2026-01-03'],[10,6,6,'2026-01-08',null]];
 if(v===1)loans.push([11,1,1,'2026-01-05',null],[12,2,2,'2026-01-07',null],[13,3,5,'2026-01-09','2026-01-10']);
 if(v===2)loans.push([11,1,7,'2026-02-01','2026-02-02'],[12,6,1,'2026-02-01',null],[13,2,7,'2026-01-09',null]);
 return insert('member',[[1,'Same Name','New York','2025-01-01'],[2,'Same Name','Boston','2025-02-01'],[3,'NY Member','New York','2025-01-02'],[4,'Boston Member','Boston','2025-03-01'],[5,'No Loans','New York','2025-04-01'],[6,'Case Sensitive','new york','2025-05-01']])+insert('book',books)+insert('loan',loans);
}
function hotel(v){
 const hotels=[[1,'A','Lisbon','Portugal'],[2,'B','Porto','Portugal'],[3,'C','Madrid','Spain'],[4,'D','Seville','Spain'],[5,'Empty','Rome','Italy']];
 const rooms=[[1,101,'Single',100],[1,102,'Double',200],[1,103,'Single',100],[1,104,'Unused',500],[2,101,'Single',150],[2,102,'Double',150],[3,101,'Single',90],[4,101,'Single',120],[5,101,'Single',200]];
 const stays=[[1,1,1,101,'2026-01-01',2],[2,1,1,102,'2026-01-02',1],[3,1,2,101,'2026-01-03',2],[4,2,1,103,'2026-01-01',1],[5,2,3,101,'2026-01-02',3],[6,3,3,101,'2026-01-03',1],[7,3,4,101,'2026-01-04',2],[8,4,1,101,'2026-01-05',1],[9,5,2,102,'2026-01-03',2]];
 if(v===1)stays.push([10,2,2,101,'2026-01-09',1],[11,1,1,102,'2026-01-10',1]);
 if(v===2){stays.push([10,1,1,102,'2026-01-09',1],[11,1,1,102,'2026-01-11',1]);hotels.push([6,'New Required','Faro','Portugal']);rooms.push([6,101,'Single',80]);}
 const docs=[{hotel:'A',charges:[{type:'minibar',amount:12.5},{type:'spa',amount:60},{type:'minibar',amount:7}]},{hotel:'A',charges:[{type:'minibar',amount:7}]},{hotel:'B',charges:[]},{hotel:'C'},{charges:[{type:'minibar',amount:900}]},{hotel:'D',charges:[{type:'spa',amount:50}]},{hotel:'E',charges:[{type:'minibar',amount:0}]},{hotel:'A',charges:[{type:'Minibar',amount:999}]},{hotel:'B',charges:[{type:'minibar',amount:3.25},{type:'minibar',amount:3.25}]}];
 if(v===1)docs.push({hotel:'C',charges:[{type:'minibar',amount:1.01}]});
 if(v===2)docs.push({hotel:'A',charges:[{type:'minibar',amount:0.25},{type:'minibar',amount:12.5}]});
 return insert('hotel',hotels)+insert('room',rooms)+insert('guest',[[1,'Same Name','Portugal'],[2,'Same Name','Portugal'],[3,'Spain Guest','Spain'],[4,'No Home Hotel','Atlantis'],[5,'Only One','Portugal'],[6,'No Stays','Italy']])+insert('stay',stays)+insert('folio',docs.map((d,i)=>[i+1,d]));
}
export function sourceFixtures(family){const make={store,airline,library,hotel}[family];if(!make)return null;return [0,1,2,3].map(v=>({name:['常规与反例数据','NULL、并列与缺失值','变化记录与重复值','空表'][v],sql:sourceSchemas[family]+(v===3?'':make(v))}));}
