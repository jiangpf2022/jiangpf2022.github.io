"""Ten Final-format mocks, real Quiz2 transcription and narrow evidence mappings."""
from pathlib import Path
from itertools import combinations,permutations
from fractions import Fraction
import json,math,runpy,hashlib,re
ROOT=Path(__file__).resolve().parents[1];DEST=ROOT/'blog-src/source/review/database'
read=lambda f:json.loads((DEST/f).read_text())
auth=runpy.run_path(str(ROOT/'tools/database-final-authoring.py'));old=read('exams.json')['exams'];catalog=read('sentence-evidence.json')
bank={'version':1,'exams':[],'coursePapers':[runpy.run_path(str(ROOT/'tools/database-quiz2-c-authoring.py'))['build']()],'evidence':{},'principles':[]}
def subsets(xs):
 xs=sorted(xs)
 for n in range(len(xs)+1):
  for sub in combinations(xs,n):yield frozenset(sub)
def closure(x,fds):
 out=set(x)
 while True:
  before=len(out)
  for lhs,rhs in fds:
   if set(lhs)<=out:out.update(rhs)
  if len(out)==before:return frozenset(out)
def keys(attrs,fds):
 out=[]
 for x in subsets(attrs):
  if not any(k<=x for k in out) and set(attrs)<=closure(x,fds):out.append(x)
 return out
def project(attrs,fds):return [(x,closure(x,fds)&set(attrs)-x) for x in subsets(attrs) if (closure(x,fds)&set(attrs))-x]
def highest(attrs,fds):
 ks=keys(attrs,fds);prime=set().union(*ks);viol3=[];violb=[];partial=[]
 for x in subsets(attrs):
  if closure(x,fds)>=set(attrs):continue
  for a in (closure(x,fds)&set(attrs))-x:
   violb.append((x,a))
   if a not in prime:viol3.append((x,a))
 for k in ks:
  for x in subsets(k):
   if x<k:
    for a in (closure(x,fds)&set(attrs))-prime:partial.append((x,a))
 return ('1NF' if partial else '2NF' if viol3 else '3NF' if violb else 'BCNF'),ks,prime,partial,viol3,violb
def fmt(x):return ''.join(sorted(x)) or '{}'
def fdstr(fds):return ', '.join(fmt(a)+'→'+fmt(b) for a,b in fds)
def eqfds(a,b,attrs):return all(closure(x,a)==closure(x,b) for x in subsets(attrs))
def unionproj(schemas,fds):return [fd for s in schemas for fd in project(s,fds)]
def bcnf(attrs,fds):
 schemas=[set(attrs)];steps=[]
 while True:
  selected=None
  for lhs,rhs in fds:
   for i,s in enumerate(schemas):
    if set(lhs+rhs)<=s and not s<=closure(lhs,fds):selected=(i,set(lhs),set(rhs));break
   if selected:break
  if not selected:break
  i,x,y=selected;s=schemas.pop(i);a=x|y;b=s-(y-x);schemas.extend([a,b]);steps.append((s,x,y,a,b))
 assert all(highest(s,project(s,fds))[0]=='BCNF' for s in schemas),(attrs,fds,schemas)
 return schemas,steps
FDSETS=[('ABCDE',[('A','BC'),('BC','D'),('D','E')]),('ABCDE',[('AB','C'),('C','DE'),('DE','AB')]),('ABCDE',[('AC','BD'),('B','A'),('D','E')]),('ABCDE',[('A','B'),('B','C'),('CD','E')]),('ABCDE',[('AB','C'),('C','BD')]),('ABCDE',[('AB','C'),('C','A')]),('ABCDE',[('A','BC'),('B','D'),('D','E')]),('ABCDEF',[('A','BC'),('B','D'),('CD','E'),('E','F'),('F','A')]),('ABCDE',[('A','B'),('BC','D'),('D','C')]),('ABCDE',[('AB','C'),('C','B'),('A','D'),('D','E')])]
SYNTH=[
 ('ABCDEF',[('A','B'),('AB','C'),('B','D'),('A','D'),('DE','F')],[('A','BC'),('B','D'),('DE','F')],'B is extraneous in AB→C because A→B. A→D is redundant through A→B→D.'),
 ('ABCDEFG',[('A','BC'),('B','D'),('AC','E'),('A','E'),('DF','G')],[('A','BCE'),('B','D'),('DF','G')],'C is extraneous in AC→E because A already determines C. Its reduced A→E duplicates the given A→E.'),
 ('ABCDEF',[('A','B'),('B','C'),('AC','D'),('A','C'),('DE','F')],[('A','BD'),('B','C'),('DE','F')],'C is extraneous in AC→D because A→B→C. A→C is redundant through A→B→C.'),
 ('ABCDEFG',[('A','BC'),('C','D'),('AB','E'),('A','D'),('EF','G')],[('A','BCE'),('C','D'),('EF','G')],'B is extraneous in AB→E because A→B. A→D is redundant through A→C→D.'),
 ('ABCDEFG',[('A','B'),('AB','C'),('C','D'),('A','D'),('DE','F'),('E','G')],[('A','BC'),('C','D'),('DE','F'),('E','G')],'B is extraneous in AB→C because A→B. A→D is redundant through A→C→D.')]
HASH=[(720,6600,29,15),(1050,12600,36,18),(1320,15000,40,20),(480,5100,24,12),(1680,19200,44,22)]
SORT=[(12000,41,300,20,600),(24000,60,600,20,1000),(18000,50,450,24,960),(4000,80,200,15,270),(30000,70,800,20,1200)]
SCHEDULES=[
 'r1(A),w1(A),r2(A),w2(B),c2,r3(C),c1,r3(B),w3(C),c3',
 'r2(C),r1(A),w1(B),c1,r2(B),w2(D),c2,r3(D),w3(A),c3',
 'r1(A),r2(B),w1(B),w2(A),c1,c2',
 'w1(A),r2(A),w2(B),r3(B),c1,c2,c3',
 'w1(A),w2(A),r3(A),c2,c3,c1',
 'r1(A),w2(A),w1(B),r3(B),c1,c2,c3',
 'w2(C),r1(C),w1(A),r3(A),c3,c1,c2',
 'r1(A),w2(A),r2(B),w3(B),r3(C),w1(C),c1,c2,c3',
 'w3(A),c3,r1(A),w1(B),c1,r2(B),c2',
 'r2(A),w1(A),c1,w3(B),r2(B),c2,c3']
LOCKS=[
 'w3(C),r2(A),r3(A),w1(A),r2(C),w3(B)',
 'r1(A),r2(A),w3(C),w1(A),r2(C),w3(A)',
 'r1(A),r2(B),w3(C),w1(B),r2(C),r3(A),w3(D)',
 'w1(X),w2(Z),r3(Y),r1(Z),w3(W),r3(X),r2(Y)',
 'w2(B),r1(A),r3(A),w3(B),w1(C),r1(B),r2(C)',
 'r2(A),w3(B),r1(C),w2(C),r1(B),w3(A)',
 'r2(P),w1(Q),r3(P),w2(Q),w1(R),w3(P)',
 'w2(X),r1(Y),r3(Z),w1(X),w3(Y),r2(Z)',
 'w3(M),r1(N),r2(N),w2(N),r1(M),r3(N),w3(P)',
 'r1(A),r2(A),w2(B),w3(C),w1(B),w3(A),r2(C)']
def parse_ops(text):
 out=[]
 for op in text.split(','):
  m=re.fullmatch(r'([rwc])(\d)(?:\((\w+)\))?',op);assert m,op;out.append((m[1],int(m[2]),m[3]))
 return out
def schedule_analysis(text):
 ops=parse_ops(text);tx=sorted(set(t for _,t,_ in ops));edges={};reads=[];last={};commits={t:i for i,(k,t,x) in enumerate(ops) if k=='c'}
 for i,(k,t,x) in enumerate(ops):
  if k=='c':continue
  for j,(kind,u,y) in enumerate(ops[:i]):
   if kind!='c' and t!=u and x==y and (k=='w' or kind=='w'):edges.setdefault((u,t),set()).add(x)
  if k=='r' and x in last and last[x]!=t:reads.append((last[x],t,x,i))
  if k=='w':last[x]=t
 orders=[p for p in permutations(tx) if all(p.index(a)<p.index(b) for a,b in edges)]
 recover=all(commits[a]<commits[b] for a,b,x,i in reads);cascadeless=all(commits[a]<i for a,b,x,i in reads)
 held={};firstblock=None
 for i,(k,t,x) in enumerate(ops):
  if k=='c':
   for locks in held.values():locks.pop(t,None)
   continue
  holders=held.setdefault(x,{})
  block=[u for u,mode in holders.items() if u!=t and (k=='w' or mode=='X')]
  if block:firstblock=(i+1,k,t,x,block);break
  holders[t]='X' if k=='w' or holders.get(t)=='X' else 'S'
 return edges,orders,reads,recover,cascadeless,firstblock,commits

def locks_analysis(text,auto_commit=False,waitdie=False,stop_after=None):
 ops=parse_ops(text);held={};pending={};aborted=set();committed=[];events=[];last={t:max(i for i,o in enumerate(ops) if o[1]==t) for k,t,x in ops};grants=[]
 def release(t):
  for h in held.values():h.pop(t,None)
 def blockers(k,t,x):return sorted(u for u,m in held.setdefault(x,{}).items() if u!=t and (k=='w' or m=='X'))
 def grant(i,k,t,x):
  held.setdefault(x,{})[t]='X' if k=='w' or held[x].get(t)=='X' else 'S';grants.append(i+1)
  if auto_commit and i==last[t]:committed.append(t);release(t);events.append(f'T{t} commits after request{i+1} and releases all locks')
 def drain():
  changed=True
  while changed:
   changed=False
   for t,(i,k,x) in list(pending.items()):
    if not blockers(k,t,x):pending.pop(t);events.append(f'Waiting request{i+1} for T{t} is now granted');grant(i,k,t,x);changed=True
 for i,(k,t,x) in enumerate(ops if stop_after is None else ops[:stop_after]):
  if t in aborted:events.append(f'{i+1}:{k}{t}({x}) skipped after abort');continue
  assert t not in pending,('Blocked transaction issued another request',text,i)
  b=blockers(k,t,x)
  if not b:events.append(f'{i+1}:{k}{t}({x}) granted');grant(i,k,t,x);drain()
  elif waitdie and any(t>u for u in b):events.append(f'{i+1}:T{t} aborts; younger requester conflicts with '+','.join('T'+str(u) for u in b));aborted.add(t);release(t);drain()
  else:events.append(f'{i+1}:T{t} waits for '+','.join('T'+str(u) for u in b));pending[t]=(i,k,x)
 edges={(t,u) for t,(i,k,x) in pending.items() for u in blockers(k,t,x)}
 def cycle():
  for p in permutations(sorted(set(t for e in edges for t in e))):
   for n in range(2,len(p)+1):
    if all((p[j],p[(j+1)%n]) in edges for j in range(n)):return p[:n]
  return None
 return events,edges,cycle(),committed,aborted

def written(n,title,context,parts):
 sub=[dict(id='abc'[i],prompt=p,points=pts,solution=sol,evidenceAlias=alias) for i,(p,pts,sol,alias) in enumerate(parts)]
 assert sum(p['points'] for p in sub)==4,(n,sub)
 return dict(id=n,title=title,kind='written',points=4,text=context+'\n\n'+'\n\n'.join(f'({p["id"]}) [{p["points"]} points] {p["prompt"]}' for p in sub),context=context,subparts=sub,solution='\n\n'.join(f'({p["id"]}) {p["solution"]}' for p in sub))
for i in range(1,11):
 family='hospital' if i%2 else 'bike';q=[]
 for n,pool in [(1,auth['TF1'][i-1]),(2,auth['TF2'][i-1])]:
  q.append(dict(id=n,title='True or False',kind='tf',points=5,text='Mark each statement True or False. Each verdict earns1 point; no explanation is required.',statements=[dict(id='abcde'[j],text=t,evidenceAlias=a) for j,(t,v,e,a) in enumerate(pool)],answers={'abcde'[j]:v for j,(t,v,e,a) in enumerate(pool)},solution='\n'.join(f'({"abcde"[j]}) {"True" if v else "False"}. {e}' for j,(t,v,e,a) in enumerate(pool))))
 for number,item in zip([3,4,13],auth['SQL'][i]):
  title,text,sql,alias=item
  q.append(dict(id=number,title=title,kind='sql',points=4,text=text,referenceSql=sql,solution=sql+'\n\nPreserve the stated row identity, NULL rules, multiplicity and boundary conditions. The query is one reference formulation; equivalent results are accepted.',evidenceAlias=alias))
 # Closures, all candidate keys and the strongest normal form.
 attrs,fds=FDSETS[i-1];nf,ks,prime,partial,v3,vb=highest(attrs,fds)
 keyproof='; '.join(fmt(k)+'+='+fmt(closure(k,fds))+'; proper-subset closures '+', '.join(fmt(x)+'+='+fmt(closure(x,fds)) for x in subsets(k) if len(x)==len(k)-1) for k in ks)
 nextbad=partial if nf=='1NF' else v3 if nf=='2NF' else vb
 why=('No nontrivial projected dependency has a non-superkey determinant, so BCNF holds.' if nf=='BCNF' else f'{fmt(nextbad[0][0])}→{nextbad[0][1]} prevents '+('2NF: a proper key subset determines a non-prime attribute.' if nf=='1NF' else '3NF: determinant is not a superkey and RHS is non-prime.' if nf=='2NF' else 'BCNF: determinant is not a superkey.'))
 q.append(written(5,'Candidate keys and strongest normal form',f'R=({",".join(attrs)}) is in1NF and satisfies exactly the following FDs and their implications: {fdstr(fds)}. Show closures, minimality and normal-form reasoning.',[
  ('List every candidate key, with its closure and a minimality argument.',1,keyproof+'. Exhaustive minimal-determinant enumeration gives no other keys.','candidate'),
  ('State the strongest form among1NF,2NF,3NF andBCNF.',1,nf+'. Prime attributes are '+fmt(prime)+'.','normal-form'),
  ('Justify that form and, unless it is BCNF, identify a dependency preventing the next form. Explain why checking only one chosen primary key is insufficient.',2,why+' Primeness and partial dependencies must be evaluated using all candidate keys. '+('No proper key subset determines a non-prime attribute. ' if not partial else '')+('Every nontrivial FD has a superkey determinant or prime RHS. ' if nf in ['3NF','BCNF'] else ''),'normal-form')]))
 if i%2:
  j=(i-1)//2;names=[['patient','program','test_date','clinic','nurse','phone'],['device','shift','reading','lab','technician','pager'],['patient','service','visit_day','unit','supervisor','email'],['item','delivery','quantity','vendor','coordinator','phone'],['employee','module','score','team','mentor','email']][j]
  f=[('PC','D'),('P','H'),('HC','N'),('N','T')];orders=[[0,1,2,3],[3,1,2,0],[2,0,1,3],[1,3,0,2],[3,2,1,0]][j];f=[f[n] for n in orders]
  schemas,steps=bcnf('PCDHNT',f);missing=[(a,b) for a,b in f if not set(b)<=closure(a,unionproj(schemas,f))]
  alt,altsteps=bcnf('PCDHNT',[('N','T'),('HC','N'),('P','H'),('PC','D')]);assert not [(a,b) for a,b in f if not set(b)<=closure(a,unionproj(alt,f))]
  context='A '+('hospital' if family=='hospital' else 'service')+' program records '+', '.join(names)+'. Use aliases P,C,D,H,N,T respectively. Dependencies, in the required priority order, are: '+fdstr(f)+'. Only these and their implications hold. At each step split a current schema using the first listed applicable BCNF-violating FD; retain projections of the original dependency set.'
  splittext='; '.join(fmt(s)+' on '+fmt(x)+'→'+fmt(y)+' gives '+fmt(a)+' and '+fmt(b) for s,x,y,a,b in steps)
  q.append(written(6,'Ordered BCNF decomposition',context,[
   ('Compute every listed determinant’s closure in the full schema and identify the BCNF violations.',1,'; '.join(fmt(a)+'+='+fmt(closure(a,f))+(' (superkey)' if set('PCDHNT')<=closure(a,f) else ' (violates BCNF)') for a,b in f),'closure'),
   ('Carry out the prescribed splits, naming the FD and both result schemas at every step.',1.5,splittext+'. Final schemas: '+', '.join(fmt(s) for s in schemas)+'. Each final projected schema is BCNF.','bcnf'),
   ('Explain losslessness at each split and test dependency preservation. Give a preserving BCNF split order if needed; if all are preserved, explain which order avoids losing them.',1.5,'Each split intersects in its determinant, which determines the extracted component, so each is lossless. '+('Not locally preserved: '+fdstr(missing)+'. ' if missing else 'All listed dependencies are preserved. ')+'A preserving order is N→T, then HC→N, then P→H, producing NT,HCN,PH,PCD. Every original FD is then locally enforceable.','preservation')]))
 else:
  attrs2,f,cover,reason=SYNTH[i//2-1];assert eqfds(f,cover,attrs2)
  k2=keys(attrs2,f);schemas=[set(a+b) for a,b in cover];schemas=[s for s in schemas if not any(s<t for t in schemas)]
  added=None
  if not any(set(k)<=s for k in k2 for s in schemas):added=set(k2[0]);schemas.append(added)
  assert all(highest(s,project(s,f))[0] in ['3NF','BCNF'] for s in schemas)
  q.append(written(6,'Canonical cover and3NF synthesis',f'R=({",".join(attrs2)}) satisfies {fdstr(f)}, and no other FDs except implications. Show why each reduction is valid and keep attribute closures visible.',[
   ('Compute a canonical cover. Identify extraneous attributes and redundant dependencies removed.',1.5,reason+' An equivalent grouped cover is '+fdstr(cover)+'. Its equivalence is verified by determinant closures.','cover'),
   ('Give every candidate key and its closure.',.5,'; '.join(fmt(k)+'+='+fmt(closure(k,f)) for k in k2)+'. Minimality follows by dropping each member and recomputing closure.','candidate'),
   ('Use3NF synthesis to give a lossless, dependency-preserving decomposition. Explain any key relation added.',2,'One relation per grouped determinant: '+', '.join(fmt(s) for s in schemas)+'. '+('Add '+fmt(added)+' because no FD-generated relation contains a full candidate key. ' if added else 'An existing generated relation already contains a candidate key. ')+'The cover FDs are enforceable locally; the cover is equivalent to the originals. The key-containing3NF synthesis construction is lossless.','synthesis')]))
 # Physical join plans with exact buffer and pipeline conventions.
 if i%2:
  br,bs,m,small=HASH[(i-1)//2]
  def bn(mm):return min((br+math.ceil(br/(mm-2))*bs,'build-side'),(bs+math.ceil(bs/(mm-2))*br,'probe-side'))
  def levels(mm):
   b=br;n=0
   while b>mm-2:b=math.ceil(b/(mm-1));n+=1
   return n
  lev=levels(m);lev2=levels(small);assert lev==1 and lev2==2
  context=f'A hospital joins a build relation of{br:,} blocks with a probe relation of{bs:,} blocks on an equality key. Neither is usefully sorted or indexed. Count each block read/write once; exclude seeks and result writes; memory starts empty. Block nested-loop holds M−2 outer blocks. Grace hash builds on the smaller relation, permits at most M−1 partitions per level and needs each final build partition to fit in M−2 blocks. Assume uniform full partitions and that each required recursive level repartitions both inputs completely.'
  q.append(written(7,'Block nested loops and recursive hash join',context,[
   (f'At M={m}, compare both block nested-loop orientations and choose one.',1,f'Build outer:{br}+ceil({br}/{m-2})×{bs}={br+math.ceil(br/(m-2))*bs:,}. Probe outer:{bs}+ceil({bs}/{m-2})×{br}={bs+math.ceil(bs/(m-2))*br:,}. Choose {bn(m)[1]} outer, cost{bn(m)[0]:,}.','bnlj'),
   (f'At M={m}, find the minimum partition count, decide whether recursion is needed and calculate hash cost.',1.5,f'Need ceil({br}/{m-2})={math.ceil(br/(m-2))} partitions, at most{m-1} available; one level suffices. Read/write partitioning plus final read costs3×({br}+{bs})={3*(br+bs):,}.','hash'),
   (f'At M={small}, find required hash partition levels, total cost and the cheaper comparison with block nested loops.',1.5,f'Max fanout={small-1}; build partition sizes{br}→{math.ceil(br/(small-1))}→{math.ceil(math.ceil(br/(small-1))/(small-1))}, finally fitting{small-2}. Two full partition levels cost5×({br}+{bs})={5*(br+bs):,}. Best BNLJ={bn(small)[0]:,} with {bn(small)[1]} outer. Hash is cheaper.','hash')]))
 else:
  b,m,outer,rowsper,electric=SORT[i//2-1];runs=math.ceil(b/m);r=runs;passes=0;trace=[r]
  while r>1:r=math.ceil(r/(m-1));passes+=1;trace.append(r)
  sortcost=(2*passes+1)*b # initial read/write + nonfinal merges + final pipelined read
  selected=math.ceil(electric/rowsper);assert selected<=m-2
  q.append(written(7,'Pipelined sort-merge and selection pushdown',f'A bike report joins ride({b:,} blocks,unsorted) to bike({outer:,} blocks,already ordered on bike_id). Each bike block holds{rowsper} rows; exactly{electric:,} bikes satisfy kind=electric. Memory M={m}. Count disk reads/writes; no seeks or result writes. BNLJ uses M−2 outer buffers. Sort runs hold M blocks; merges combine M−1 runs, and the last merge streams directly into the join without writing its output. Apply the bike selection while its ordered scan runs.',[
   ('Compute initial ride runs, merge passes and total sort-merge join cost.',2,f'Initial ceil({b}/{m})={runs} runs; merge progression'+ '→'.join(map(str,trace))+f', requiring{passes} merge passes. Ride sort including final streamed read={(sortcost):,}; add one bike scan{outer:,}: total{sortcost+outer:,}. Do not add another ride scan.','sort-pipeline'),
   ('Use all of bike as the BNLJ outer input, filtering only the join output. Compute cost.',1,f'{outer}+ceil({outer}/{m-2})×{b}={outer+math.ceil(outer/(m-2))*b:,} transfers.','bnlj'),
   ('Filter bike while reading it, retain the selected rows in memory as the outer input, and compute BNLJ cost. Which plan is cheapest?',1,f'Selected outer occupies ceil({electric}/{rowsper})={selected} blocks≤{m-2}. Scan original bike once and ride once: {outer}+{b}={outer+b:,}, with no materialization write. This pushed-down BNLJ is cheapest.','pushdown')]))
 # Statistical estimates: alternating key/FK and non-key OR cases.
 if i%2:
  j=(i-1)//2;np=[24000,36000,42000,18000,54000][j];nr=np*[15,12,20,18,10][j];nd=[1800,2400,3000,1200,3600][j];v=[18,24,30,12,36][j];maxage=[100,120,100,90,120][j];low=[80,90,75,75,100][j];sel=Fraction(maxage-low,maxage)
  q.append(written(8,'Range, category and FK join estimates',f'patient has{np:,} rows, prescription has{nr:,}, and drug has{nd:,}. prescription.patient_id and drug_code are non-NULL foreign keys to the corresponding primary keys. Every patient/drug is referenced. age ranges continuously from0 to{maxage}; drug_class is non-NULL with V={v}. Assume uniformity, independence and continuous range interpolation without endpoint corrections. Estimate sigma_age>={low}(patient) JOIN prescription JOIN sigma_drug_class=target(drug).',[
   ('Estimate each selected base relation.',1,f'Age fraction=({maxage}−{low})/{maxage}={sel}; selected patients={np*sel}. Category fraction=1/{v}; selected drugs={nd//v}.','selectivity'),
   ('Estimate each possible first join with prescription.',2,f'Patient-first intermediate={nr}×{sel}={nr*sel}. Drug-first intermediate={nr}/{v}={Fraction(nr,v)} by key/FK preservation and uniform selection.','fk-join'),
   ('Choose the smaller intermediate and estimate the final output. State a correlation that could break the estimate.',1,('Drug' if Fraction(1,v)<sel else 'Patient')+f'-first is smaller. Final={nr}×{sel}/{v}={nr*sel/v}. Correlation between patient age and prescribed drug class would invalidate multiplying these selectivities.','independence')]))
 else:
  j=i//2-1;nr=[180000,288000,240000,360000,192000][j];na=[7200,12000,9600,14400,8000][j];vr=[600,960,800,1200,640][j];va=[480,800,640,900,500][j];cat=[4,6,5,4,8][j];orprob=Fraction(1,vr)+Fraction(1,cat)-Fraction(1,vr*cat);join=Fraction(nr*na,max(vr,va));out=join/cat
  q.append(written(8,'OR predicates and non-key joins',f'ride has{nr:,} rows, alert has{na:,}. V(start_station,ride)={vr}, V(station_id,alert)={va}, V(pass_type,ride)={cat}. Both join columns and pass_type are non-NULL. Station17 occurs in ride; every alert station is a ride start station. Assume uniformity and independent attributes. Neither station column is a key. The selected day-pass subset still contains every ride station.',[
   ('Estimate NOT(pass_type=annual) and start_station=17 OR pass_type=annual. Derive OR from equality and AND.',2,f'NOT count={nr}×(1−1/{cat})={nr*(cat-1)//cat}. OR selectivity=1/{vr}+1/{cat}−1/({vr}×{cat})={orprob}; rows={nr*orprob}.','or'),
   ('Estimate ride JOIN alert on the two station columns.',1,f'Non-key equality under containment gives {nr}×{na}/max({vr},{va})={join} rows.','nonkey'),
   ('Compare filtering to day passes before versus after the join: intermediate sizes, final size and preferred order.',1,f'Filter first: intermediate{Fraction(nr,cat)}; join first: intermediate{join}. Final in either order={out}. Prefer pushdown under the stated preserved-distinct-values assumption.','pushdown')]))
 # Graph, dirty-read and rigorous-locking reasoning.
 schedule=SCHEDULES[i-1];edges,orders,reads,recover,cl,block,commits=schedule_analysis(schedule)
 edgewords='; '.join(f'T{a}→T{b} on'+','.join(sorted(items)) for (a,b),items in sorted(edges.items())) or 'No edges'
 readwords='; '.join(f'r{b}({x}) reads w{a}({x}); writer commit at operation{commits[a]+1}, read at{i0+1}, reader commit at{commits[b]+1}' for a,b,x,i0 in reads) or 'All reads see initial or own values'
 cprompt='Decide recoverability and cascadelessness, identifying actual read-from dependencies and commit positions.' if i%2 else 'Decide cascadelessness with read-from evidence. Would rigorous2PL permit the exact operation order? Identify its earliest blocked operation, or explain why none waits.'
 csol=f'Recoverable:{recover}; cascadeless:{cl}. '+readwords+'.' if i%2 else f'Cascadeless:{cl}. '+readwords+'. '+(f'Rigorous2PL first blocks operation{block[0]} ({block[1]}{block[2]}({block[3]})) on locks held by'+','.join('T'+str(t) for t in block[4])+'.' if block else 'Rigorous2PL permits this order:all conflicting previous holders commit before the requested operation; concurrent S locks are compatible.')
 q.append(written(9,'Precedence and recoverability',f'All reads and writes complete successfully. ri(X)/wi(X) mean reads/writes; ci commits. The schedule is:\n\n{schedule}\n\nUse the latest preceding write to determine which transaction supplied a read.',[
  ('Give every precedence edge and an item causing it.',1,edgewords+'. Read-read pairs create no conflict.','conflict'),
  ('Decide conflict serializability and list all equivalent serial orders, if any.',1,('Acyclic. Orders:'+ '; '.join(','.join('T'+str(t) for t in o) for o in orders) if orders else 'The graph has a directed cycle, so there is no conflict-equivalent serial order.')+' The schedule’s first operation alone does not determine serial order.','conflict'),
  (cprompt,2,csol,'recoverable' if i%2 else 'rigorous')]))
 requests=LOCKS[i-1];auto=bool(i%2);events,wedges,cyc,commit_order,aborted=locks_analysis(requests,auto_commit=auto)
 reqdesc='No transaction aborts. A transaction commits immediately after its final listed request is granted; blocked requests are granted when conflicting locks release. Hold every S/X lock until commit.' if auto else 'No transaction commits during these requests. A blocked transaction issues no further request until granted. In part(c), an aborted transaction is not restarted. T1 is oldest,T3 youngest.'
 if auto:third=('Can all transactions finish? Give commit order and the releases that allow blocked requests to proceed, or explain why no commit can resolve the deadlock.',1,('Commit order:'+','.join('T'+str(t) for t in commit_order)+'. Reevaluate pending locks after each commit releases all holdings.' if len(commit_order)==len(set(t for k,t,x in parse_ops(requests))) else 'No complete commit sequence is possible without an abort:remaining pending requests form the stated wait cycle, and their holders cannot reach their final requests.'),'rigorous')
 else:
  ev2,we2,cy2,co2,ab2=locks_analysis(requests,waitdie=True)
  third=('Process from the beginning with wait-die. Name every aborted requester and the request causing it. Was an existing deadlock needed for that abort?',1,'; '.join(ev2)+'. Wait-die aborts a younger requester conflicting with an older holder; an older requester may wait. It can prevent a cycle before one exists.','wait-die')
 if auto:
  _,wedges,cyc,_,_=locks_analysis(requests,auto_commit=True,stop_after=len(parse_ops(requests))-1)
 q.append(written(10,'Lock requests and deadlock',f'Reads require S and writes X; S locks are mutually compatible. Upgrading S to X waits for every other conflicting holder. {reqdesc}\n\nRequests in order:{requests}',[
  ('Trace every request from request4 onward; say granted or waiting and identify all blocking holders.',2,'; '.join(events)+'.','locking'),
  (('Give the wait-for graph just before the final listed request is issued, and identify a cycle if there is one.' if auto else 'Give the wait-for graph after the final request and identify a cycle if there is one.'),1,'Edges:'+(','.join(f'T{a}→T{b}' for a,b in sorted(wedges)) or 'none')+'. '+('Deadlock cycle:'+ '→'.join('T'+str(t) for t in (*cyc,cyc[0])) if cyc else 'No directed cycle; no deadlock in this state.')+' Completed transactions hold no locks.','deadlock'),third]))
 # Basic repeat-history recovery (explicitly not ARIES).
 a,b,c,d=20+i*3,10+i*2,40+i*4,5+i;an,bn,cn,dn=a+11,b+7,c+9,d+4
 if i%2:
  log=[f'<T1 start>',f'<T1,A,{a},{an}>','<T2 start>',f'<T2,B,{b},{bn}>','<T3 start>',f'<T3,C,{c},{cn}>',f'<T1,D,{d},{dn}>','<T1 commit>',f'<T2,B,{b}>','<T2 abort>',f'<T3,B,{b},{b+13}>']
  redo='Start at record1. Replay update/redo-only records2,4,6,7,9,11. T2’s original update and compensation are both repeated even though its abort completed.';undo=f'<T3,B,{b}>, <T3,C,{c}>, <T3 abort>';final=f'A={an},B={b},C={c},D={dn}';undolist='Only T3:lacks commit/abort. T1 committed at8; T2 completed abort at10.';extra='No checkpoint exists. Record9 is a redo-only compensation that restores B; record10 is completed abort.'
 else:
  log=['<T1 start>',f'<T1,A,{a},{an}>','<T2 start>',f'<T2,B,{b},{bn}>','<T1 commit>','<checkpoint {T2}>','<T3 start>',f'<T3,C,{c},{cn}>',f'<T2,D,{d},{d+12}>',f'<T3,A,{an},{an+6}>','<T3 commit>']
  redo='Start at flushed checkpoint record6. Replay8,9,10. Earlier page contents are already on disk, including T2’s uncommitted B change; flushing does not commit it.';undo=f'<T2,D,{d}>, <T2,B,{b}>, <T2 abort>';final=f'A={an+6},B={b},C={cn},D={d}';undolist='Only T2:active at checkpoint6 and no later commit/abort. T1 committed before checkpoint; T3 commits at11.';extra='Before writing checkpoint6, all dirty pages were flushed. The checkpoint records active T2. Undo can scan earlier records.'
 q.append(written(11,'Basic redo and undo recovery','Use the basic forward-redo/backward-undo scheme, not ARIES. Records with old,new values are updates; a one-value compensation is redo-only. The log starts at its first record. '+extra+'\n\n'+'\n'.join(f'{j+1:2}  {x}' for j,x in enumerate(log))+'\n-- crash',[('After redo, which transactions remain to undo? Cite commit/abort/checkpoint evidence.',1,undolist,'recovery'),('Where does redo begin, which records are replayed, and why are any earlier or aborted updates included/excluded?',1,redo,'checkpoint' if i%2==0 else 'recovery'),('List undo’s appended records in order and final item values.',2,'Append '+undo+'. Final '+final+'. Undo proceeds backward over all loser updates, including before a checkpoint when necessary.','undo')]))
 # Concrete star-schema aggregation, not vocabulary-only warehousing.
 if i%2:
  j=(i-1)//2;facts=[('Mon','A',1),('Mon','A',2),('Mon','B',1),('Tue','A',1),('Tue','A',3),('Tue','B',4),('Wed','B',2),('Wed','B',4)]
  if j%2:facts.append(('Wed','A',3))
  if j>=2:facts.extend([('Thu','A',2),('Thu','B',5)])
  detail={(s,day) for day,s,p in facts};sites={s for day,s,p in facts};days={day for day,s,p in facts};na=[p for day,s,p in facts if s=='A'];macro=sum(len({p for day0,s0,p in facts if day0==day and s0==s}) for s,day in detail)
  context='A visit warehouse has site_dim(site_key,site_name) with A=North,B=South,C=Unused; visit_fact(day,site_key,person_key) has exactly the following rows, one per visit. C has no fact.\n'+'\n'.join(f'{day:4} {s} {p}' for day,s,p in facts)+'\n\nQuery:SELECT site_name,day,count(*) visits,count(DISTINCT person_key) people FROM visit_fact JOIN site_dim USING(site_key) GROUP BY CUBE(site_name,day).'
  q.append(written(12,'CUBE and distinct-count rollups',context,[('List grouping sets and count result rows.',1,f'(site,day):{len(detail)},(site):{len(sites)},(day):{len(days)},():1; total{len(detail)+len(sites)+len(days)+1}. Unused C contributes no group under this inner join.','cube'),('Give North’s all-days subtotal and the grand total for both measures.',1,f'North:visits={len(na)},people={len(set(na))}. Grand:visits={len(facts)},people={len({p for d,s,p in facts})}.','distinct-measure'),('Can all subtotals be reconstructed by summing detail counts? Give the incorrect grand distinct count this would produce.',2,f'Visit count is additive across disjoint detail groups. Summed detail distinct counts={macro}, but true grand distinct people={len({p for d,s,p in facts})}; repeated people across days/sites are counted more than once. Retain sets/sketches or compute distinct counts at the required grouping grain.','distinct-measure')]))
 else:
  j=i//2-1;year=2023+j;dates=[(year,11,30),(year,12,1),(year,12,31),(year+1,1,1)];vals=[(10+i,7+i),(8+i,9+i),(5+i,11+i),(2+i,12+i)];vals2=[(6+i,10+i),(4+i,8+i),(3+i,13+i),(4+i,9+i)];dec1=vals[1][1]+vals2[1][1];dec2=vals[2][1]+vals2[2][1]
  rows='\n'.join(f'{y}-{mo:02}-{day:02} {station} rides={pair[0]} closing_stock={pair[1]}' for k,(y,mo,day) in enumerate(dates) for station,pair in [('A',vals[k]),('B',vals2[k])])
  q.append(written(12,'ROLLUP and semi-additive inventory','The warehouse grain is one row per station per recorded day. The complete fact data are below; date dimensions provide cal_year and cal_month.\n'+rows+'\n\nQuery:SELECT cal_year,cal_month,sum(rides),sum(closing_stock) FROM facts GROUP BY ROLLUP(cal_year,cal_month).',[('List grouping sets and total result-row count.',1,'(year,month):3 distinct pairs;(year):2;():1. Total6 rows.','rollup'),('Rewrite using GROUPING SETS. How many rows would GROUPING SETS((year),(month)) return instead?',1,'GROUP BY GROUPING SETS((cal_year,cal_month),(cal_year),()). Separate year-only/month-only grouping yields2+3=5 rows, not the same result.','grouping'),('Which displayed stock sums are meaningful? Give a meaningful December system-wide stock statistic using only recorded days.',2,f'Inventory is additive across stations at a time, not across dates. Meaningful rows span one recorded date:November{year},January{year+1},and year{year+1} subtotal. December and earlier-year/grand totals mix dates. December recorded-day totals are{dec1} and{dec2}; their average is{(dec1+dec2)/2}, or use{dec2} as the recorded month-end stock.','inventory')]))
 q.sort(key=lambda x:x['id']);assert [x['id'] for x in q]==list(range(1,14));assert sum(x['points'] for x in q)==54
 schema=next(e for e in old if e['family']==family)['schema']
 chart_contract='patient_chart(patient_id PRIMARY KEY,chart JSONB) stores optional ward text, optional allergies array of objects with substance/severity strings and possible extra keys, and optional discharge whose presence marks discharge even if its value is JSON null. Allergies may be absent or empty, but when present is not JSON null.' if family=='hospital' else 'ride_log(ride_no PRIMARY KEY,details JSONB) uses optional numeric bike.battery.start/end, bike.kind text, from/to station/district objects and numeric minutes. Classic bikes have no battery; unfinished logs lack to and minutes and battery.end. Missing district is permitted. All present numbers are JSON numbers.'
 q[-1]['text']=chart_contract+'\n\n'+q[-1]['text']
 bank['exams'].append(dict(id=f'mock-final-{i:02d}',title=f'Final-style Mock {i:02d} · '+('Hospital' if family=='hospital' else 'Bike Share'),minutes=120,points=54,family=family,schema=schema,format='final-paper-1-2',notice='Independent practice modeled on Final Paper1 and2:two5-point True/False blocks,two SQL queries,eight multi-part4-point problems,and one JSONB query. Show calculations and state assumptions; the120-minute timer is the practice setting.',solutionSource='Independently authored worked references, checked against the stated assumptions; not an official exam or teacher grading standard.',questions=q))
runpy.run_path(str(ROOT/'tools/database-final-depth.py'))['revise'](bank['exams'],globals())
# Evidence is resolved below, with exact statement/subpart targets.
ALIASES={
 'order':['a6db23121a98321b'],'null':['3d0a86fd8ed9de8a'], # SQL NULL alias replaced below with topic6
 'left-count':['38095f41f1d52079'],'division':['f78c6736ac273550'],'foreign-key':[],'time':[],'group-key':['7406d40d669b9be3'],'outer':[],'distinct':['a65fefed95fbc5e0'],'key':[],'candidate':['e5b39cdfde53fe68','7c8f046af6caf6ba'],'bcnf':['e2d4906f8a983e30'],'preservation':['3c8ada07193850ea'],'setops':[],'exists':['919050ff84dd161a'],'zero-average':['880ee035ccfb5d0b'],'composite-key':[],'anti':['b207606ca6486b36'],'fk-join':['70ba256c29fa5a4f'],'fd':['48bfc21d055f7dcf'],'prime':['0164cdca07eb160a'],'rank':['6e02e65479f59b06'],'3nf':[],'json-numeric':['d07a2813bbe35a25'],'aggregate':[],'join':[],'not-in':['b207606ca6486b36'],'2nf':['2c3210673f087ad7'],'cover':['0712fbe0aec205bb'],'synthesis':['6970c76ca38aea50'],'grouping':['7c0cdf918b071a8c'],'lossless':['b56590bcc7838a44'],'json-key':['3d0a86fd8ed9de8a','175e7ca3d38ec3e1'],'fanout':[],'btree':['4b137784d57f500a','b213acc9987e5e35'],'hash-skew':[],'covering':[],'conflict':[],'recoverable':['9b229fa157ef2816'],'sort':['d92d4aa05d93d020'],'sort-pipeline':['185859bb04280805'],'rigorous':[],'wait-die':['e35ddcec6cc54df0'],'lock-upgrade':[],'lru':[],'bnlj':['d81bdb9bebab6237'],'hash':['928d7d24ca120856','f8945e49cf01ae8b'],'btree-split':['e97efce069faee9f','ecd55f7610d4c494'],'deadlock':['d00ee7718cb1cb91'],'pushdown':['bd699d9e5f064f3f','a81831fbd2ff58ab'],'nonkey':['e33d5525491d95c3'],'recovery':['2c7e79c00229ea49','890db2c80373102b'],'selectivity':['0c0002964f586dad','276fcfdfab9c9d56'],'or':[],'checkpoint':['ea45e3813053fbf2','d7fc62d975e5e207'],'index-join':['6388c05234a8ea51'],'rollup':['880eccc17ccee6c8'],'cube':['0998628377b3e527'],'distinct-measure':['f689cb1fbdd6840b'],'inventory':[],'locking':['48e2022d4686e71e'],'additive':['f96939bc5a99e2d9'],'average':['62f0326ef532fa1c'],'json-path':['fc94f1bf1e0e5cb1'],'json-array':['ec8d4d6fd5df0454'],'closure':['e5b39cdfde53fe68'],'normal-form':[],'independence':[],'undo':['c6e77acfcf0a289e'],'buffer-policy':[],'wal':[],'scd':[]}
# Inspect and reuse concrete knowledge sentences instead of creating a second notes section.
def pick(topic,pattern):
 found=[sid for sid,s in catalog['sentences'].items() if str(s['topic'])==topic and re.search(pattern,s['text'],re.I)]
 assert found,(topic,pattern)
 return found[0]
for alias,topic,pattern in [
 ('null','006',r'NULL.*UNKNOWN'),('foreign-key','007',r'foreign key.*(candidate|unique|primary)'),('outer','024',r'WHERE.*(NULL|outer|unmatched)|ON.*WHERE'),('key','007',r'primary key.*NULL'),('setops','020',r'UNION ALL'),('time','031',r'half.open|exclusive|2026-11-01'),('3nf','046',r'3NF.*(prime|superkey)'),('aggregate','023',r'COUNT\(\*\).*COUNT'),('join','013',r'join.*(pair|predicate)|Cartesian'),('conflict','081',r'conflict.*(write|cycle)|read.read'),('rigorous','084',r'rigorous.*(all|shared|lock)'),('lock-upgrade','084',r'upgrad'),('or','075',r'OR.*(intersection|subtract|AND)|inclusion'),('inventory','096',r'(inventory|stock|snapshot).*(time|date)'),('independence','076',r'correlat'),('normal-form','046',r'3NF.*(prime|superkey)'),('buffer-policy','090',r'(steal|force).*(undo|redo)'),('wal','089',r'WAL.*(before|flush)'),('scd','096',r'Type.?2|surrogate.*histor')]:
 ALIASES[alias]=[pick(topic,pattern)]
# Narrow mechanisms not already fully stated in the retained prose.
EXTRA={
 'lru':('058','After an LRU buffer of M blocks reads M+1 distinct blocks once and immediately reads them in reverse order, the reverse pass hits on the last M blocks and misses only on the first forward-read block, assuming no other accesses or prefetching.','容量为 M 的 LRU buffer 顺序读完 M+1 个不同块后立即反向读取，在没有其他访问或预取时，反向先命中仍保留的后 M 块，只在最初那一块未命中。'),
 'hash-skew':('070','When every row in an overflowing hash-join partition has the same join-key value, any deterministic repartitioning hash on that same key still sends them together; changing the hash function cannot split the equal-key group.','溢出的 hash-join 分区若所有行连接键相同，换用该键上的任何确定性哈希仍会把它们放在一起，不能靠换 hash 函数拆开同键组。'),
 'covering':('064','An index covers a query when it contains every needed output and predicate value; a non-leading-column predicate can still be covered even when it cannot define a selective leading-key lookup, so coverage alone does not establish a cheap seek.','索引包含所有输出与谓词值时即可覆盖查询；非首列谓词也可能被覆盖，但未必能形成高选择性的前缀查找，因此覆盖本身不证明查找便宜。'),
 'fanout':('023','Joining one fact to multiple matching detail rows can repeat the fact’s measures; count distinct fact or entity keys at the requested grain, or preaggregate the detail, rather than using SUM(DISTINCT amount) to collapse legitimate equal-valued facts.','一个事实连接多个明细匹配会重复事实度量；应在目标粒度对事实或实体键去重，或先聚合明细，不能用 SUM(DISTINCT amount) 把合法同金额事实合并。'),
 'repeatable-update':('087','In PostgreSQL REPEATABLE READ, an attempt to update a row changed by another committed transaction after the updater’s snapshot can fail with a serialization error; without a retry, the failed transaction rolls back instead of overwriting the committed change.','PostgreSQL REPEATABLE READ 下，若要更新的行已被另一事务在当前 snapshot 之后修改并提交，更新可能因序列化错误失败；没有重试时，失败事务回滚，不会覆盖已提交变化。'),
 'composite-key':('011','A section identified by (course_id,sec_id,semester,year) must be matched to enrollments using all four components; matching only course_id and sec_id can confuse repeated section labels across terms, and a NULL grade does not remove an enrollment row.','若 section 的标识为 (course_id,sec_id,semester,year)，匹配选课记录必须比较全部四项；仅比较前两项会混淆不同学期的重复 section 编号，grade 为 NULL 也不会让选课记录消失。')}
EXTRA.update({
 'unflushed-checkpoint':('091','An active-list checkpoint without a dirty-page flush or another safe redo boundary does not prove earlier committed updates are on disk; basic recovery must retain a redo start that can still restore those winner updates.','只记录活跃事务、没有脏页刷盘或其他安全 redo 边界的 checkpoint，不能证明之前的已提交更新已在磁盘上；基本恢复仍需从能够重放这些 winner 更新的位置开始。')})
for alias,(topic,en,zh) in EXTRA.items():
 sid='final-'+hashlib.sha256(en.encode()).hexdigest()[:16];bank['principles'].append(dict(id=sid,topic=topic,text=en,translation=zh));ALIASES[alias]=[sid]
# Refine some compound principles to the smallest sufficient existing sentence set.
ALIASES['json-array']=['09daa8616286a17b', 'ec8d4d6fd5df0454']
ALIASES['bcnf']=['ebb77437b269b8b1','e2d4906f8a983e30']
ALIASES['normal-form']=['2c3210673f087ad7',*ALIASES['3nf'],'ebb77437b269b8b1']
for exam in bank['exams']+bank['coursePapers']:
 for q in exam['questions']:
  parts={}
  if q['kind']=='tf':parts={s['id']:ALIASES[s['evidenceAlias']] for s in q['statements']}
  elif q['kind']=='written':parts={p['id']:ALIASES[p['evidenceAlias']] for p in q['subparts']}
  refs=list(dict.fromkeys(s for ids in parts.values() for s in ids)) if parts else ALIASES[q['evidenceAlias']]
  assert refs,(exam['id'],q['id'])
  bank['evidence'][f'exam:{exam["id"]}:{q["id"]}']={'sentences':refs,**({'parts':parts} if parts else {})}
  # These authored topic tags support mistake retrieval as well as sentence maps.
  allsent={**catalog['sentences'],**{p['id']:{'topic':p['topic']} for p in bank['principles']}}
  q['topicIds']=list(dict.fromkeys(allsent[s]['topic'] for s in refs))
 # Improve ordinary prose spacing without changing SQL, attribute names or T1 labels.
 def readable(value):
  if isinstance(value,str):return re.sub(r'\b(in|from|of|than|and|or|before|after|only|total|cost|request|operation|record|partitions|transfers|final|with|requiring)(?=\d)',r'\1 ',value)
  if isinstance(value,list):return [readable(x) for x in value]
  if isinstance(value,dict):return {k:(v if k=='referenceSql' else readable(v)) for k,v in value.items()}
  return value
 exam.update(readable(exam))
for exam in bank['exams']:
 for q in exam['questions']:
  if q['kind']=='written':
   q['scopeBasis']={'knowledgeTopics':q['topicIds'],'references':[{'id':t['id'],'title':t['title'],'reference':t['reference']} for t in read('content.json')['topics'] if t['id'] in q['topicIds']],'teacherAnalogue':[{'paper':'Final Paper 1','question':q['id']},{'paper':'Final Paper 2','question':q['id']}],'boundary':'Required Lectures 1–10; use only the named classroom principles and the question’s explicit assumptions.'}
fidelity=runpy.run_path(str(ROOT/'tools/apply-database-paper-fidelity.py'))
for e in bank['coursePapers']:fidelity['restore_paper'](e)
for e in bank['exams']:fidelity['polish_mock'](e)
assert len(bank['exams'])==10 and len(bank['coursePapers'])==1
assert len(bank['evidence'])==141
raw=json.dumps(bank,ensure_ascii=False,indent=2)+'\n'
assert not any(v in raw for v in ['Panfeng Jiang','pj2479','29 / 42','You lost','You chose','You wrote'])
(DEST/'final-refresh.json').write_text(raw)
print(f"Built10 Final-style54-point mocks/130questions and real Quiz2 VersionC/11questions42points;141 precise mappings;{len(bank['principles'])} integrated bilingual principles.")
