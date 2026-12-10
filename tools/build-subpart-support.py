"""Compile reviewed subpart references without changing source questions or IDs."""
import json,re
from pathlib import Path
import pymupdf
ROOT=Path(__file__).resolve().parents[1];R=ROOT/'blog-src/source/review';WORK=ROOT.parent/'subparts';WORK.mkdir(exist_ok=True)
def read(path):return json.loads((R/path).read_text())
def clean(s):return re.sub(r'\s+',' ',s).strip()
def labels(text,ids):
 text=re.split(r'\bMarks:|\bPartial credit:|(?m:^Points\s*$)',text)[0]
 detailed=re.search(r'(?m)^\s*\(a\)\s*',text)
 if detailed:text=text[detailed.start():]
 matches=list(re.finditer(r'(?:^|\n|\s)\(([a-h])\)\s*(?:\[[^\]]+\]\s*)?',text));out={}
 for i,m in enumerate(matches):
  if m[1] in ids and m[1] not in out:out[m[1]]=clean(text[m.end():matches[i+1].start() if i+1<len(matches) else len(text)])
 return out
def part_ids(entry,parts,i):
 mapped=entry.get('parts',{})
 return mapped.get(str(i) if '0' in mapped else parts[i]['id'],entry.get('sentences',[]))
def llm():
 cat=read('llm/sentence-evidence.json');qs=[]
 for name in ['content','checkpoints','drill-additions','course-update','exam-practice','written-guide']:
  bank=read(f'llm/{name}.json');qs+=bank['questions']
  for p in bank.get('principles',[]):cat['sentences'][p['id']]={'topic':p['topic'],'text':p['text']}
  for q in bank['questions']:
   if q.get('evidence'):cat['questions'][q['id']]={'sentences':q['evidence'],**({'parts':q['partEvidence']} if q.get('partEvidence') else {})}
 doc=pymupdf.open(R/'llm/review.pdf');source={}
 for ex in range(1,11):
  for num in range(1,5):
   page=103+13*(ex-1)+11+(num-1)//2;text=doc[page-1].get_text(sort=True)
   m=re.search(r'Question\s+'+str(num)+r'\s*·',text);assert m,(ex,num,page)
   body=text[m.end():];end=re.search(r'Question\s+\d+\s*·',body)
   if end:body=body[:end.start()]
   body=re.sub(r'\n\s*\d+\s*$','',body)
   source[f'mock-{ex}-b{num}']=labels(body,list('abcd'));assert len(source[f'mock-{ex}-b{num}'])==4,(ex,num)
 support={};missing=[]
 for q in qs:
  parts=q.get('subparts',[])
  if q.get('kind')=='fields':
   entry=cat['questions'].get(q['id'],{});field_support={}
   matches=[m for m in re.finditer(r'(?<![\w.])(\d+)\.\s+(?=[A-Za-z])',q['prompt']) if 1<=int(m[1])<=len(q['answer'])]
   if [int(m[1]) for m in matches]==list(range(1,len(q['answer'])+1)):
    support[q['id']]={'context':q['prompt'][:matches[0].start()].strip(),'prompts':[q['prompt'][m.end():matches[i+1].start() if i+1<len(matches) else len(q['prompt'])].strip() for i,m in enumerate(matches)]}
   pins={
    'quiz-1-10':[['438c5e6a9e242dba','dd1d92b3462ef509'],['f2e27bc65fceba96','f326af93c94215e6'],['438c5e6a9e242dba','dd1d92b3462ef509'],['f2e27bc65fceba96','f326af93c94215e6'],['3175feffc3ef8384'],['3175feffc3ef8384']],
    'quiz-1-12':[['f2e27bc65fceba96']]*4,
    'quiz-1-8':[['60ed04625b59683a','7a0f2dc44a76bdac'],['4afe126320eac9ce','60ed04625b59683a'],['c2aab2fb952c7f3c','33cbc81ed5e4a5fe'],['bfd41cace68f892d','c2aab2fb952c7f3c','33cbc81ed5e4a5fe'],['60ed04625b59683a','7fd6a9a154207874','c2aab2fb952c7f3c']],
    'quiz-4-26':[['d416cdf550286068','77bc5f6815ada8cc'],['d416cdf550286068','77bc5f6815ada8cc'],['45fb0fbecc9c1208','77bc5f6815ada8cc']]
   }.get(q['id'])
   support.setdefault(q['id'],{})['parts']={str(i+1):{'sentences':pins[i] if pins else entry['sentences']} for i in range(len(q['answer']))}
   if q['id']=='quiz-4-26':support[q['id']]['prompts']=['Compute ROUGE-1 F1 to three decimal places.','Compute ROUGE-2 F1 to three decimal places.','Compute ROUGE-L F1 to three decimal places.']
   continue
  if len(parts)<2:continue
  ref=source.get(q.get('sourceQuestion',q['id']),{});entry=cat['questions'].get(q['id'],{});out={}
  for i,p in enumerate(parts):
   ids=part_ids(entry,parts,i);assert ids,(q['id'],p['id'])
   solution=p.get('solution') or ref.get(p['id'],'')
   if not solution:missing.append({'key':q['id'],'part':p['id'],'q':q})
   out[p['id']]={'sentences':ids,'solution':solution}
  support[q['id']]={'context':q.get('context',q.get('prompt','')),'parts':out}
 return support,missing
def db_topics(prompt):
 rules=[(r'candidate key|closure|所有.*键|候选键',['043']),(r'prime|normal form|范式',['046','047']),(r'canonical cover',['045']),(r'3NF synthesis',['050']),(r'BCNF',['047','049']),(r'preserv|lossless',['049']),(r'BNLJ|nested.loop|外表',['068']),(r'sort|merge pass|runs|归并|有序段',['069']),(r'hash',['070']),(r'pipeline|materializ|流水线|物化',['072','073']),(r'precedence|serial|先行|串行',['081']),(r'recover|cascadeless|read.from|恢复性',['083']),(r'wait.for|deadlock|wait.die|wound|等待图',['085']),(r'holder|lock|锁',['084']),(r'redo|undo|compensation|checkpoint|CLRs',['091']),(r'GROUPING|source NULL|真实NULL',['098']),(r'distinct|non.additive',['096']),(r'ROLLUP|CUBE|grouping set|分组',['097']),(r'grain|dimension|fact',['095']),(r'intermediate|first join|correlat|中间|首个连接',['076','077']),(r'estimat|selectiv|基数|选择率',['075'])]
 return next((ts for pattern,ts in rules if re.search(pattern,prompt,re.I)),[])
def database():
 cat=read('database/sentence-evidence.json');bank=read('database/final-refresh.json');cat['questions'].update(bank['evidence'])
 for p in bank['principles']:cat['sentences'][p['id']]={'topic':p['topic'],'text':p['text']}
 qs=[]
 for f in ['exams','source-exams','final-refresh']:
  b=read(f'database/{f}.json')
  for e in b['exams']+b.get('coursePapers',[]):
   for q in e['questions']:qs.append((f"exam:{e['id']}:{q['id']}",q))
 for c in read('database/checkpoints.json')['checkpoints']:
  for q in c['questions']:qs.append((f"cp:{c['lesson']}:{q['id']}",q))
 for f in ['checkpoint-additions','checkpoint-source-additions']:
  for q in read(f'database/{f}.json')['questions']:qs.append((f"cp:{q['lesson']}:{q['id']}",q))
 authored_path=ROOT/'tools/subpart-database-references.json';authored=json.loads(authored_path.read_text()) if authored_path.exists() else {}
 support={};missing=[]
 for key,q in qs:
  parts=q.get('subparts',[])
  if len(parts)<2 or q.get('kind')=='composite':continue
  entry=cat['questions'].get(key,{});parsed=labels(q.get('solution',''),[p['id'] for p in parts]);out={}
  for i,p in enumerate(parts):
   ids=part_ids(entry,parts,i)
   if not entry.get('parts'):
    wanted=db_topics(p['prompt']);narrow=[sid for sid in ids if str(cat['sentences'][sid]['topic']) in wanted]
    # For old papers the existing index flattened distinct subparts. Resolve each
    # subpart to the existing narrow principles, including the prerequisite key work.
    qid=q.get('id')
    if key.startswith('exam:') and isinstance(qid,int):
     if qid==5:wanted=['043'] if p['id']=='a' else ['043','046','047']
     if qid==6 and 'canonical cover' in q['subparts'][0]['prompt'].lower():wanted={'a':['043','045'],'b':['043'],'c':['049','050']}[p['id']]
     elif qid==6:wanted=['043','047'] if p['id'] in ['a','b'] else ['047','049']
     if qid==9:wanted=['081'] if p['id'] in ['a','b'] else ['083']
     if qid==10:wanted=['084'] if p['id']=='a' or 'commit' in p['prompt'].lower() else ['085']
    if wanted:
     ids=[];words=set(re.findall(r'[a-z]{3,}',p['prompt'].lower()))
     for topic in wanted:
      candidates=[(sid,s) for sid,s in cat['sentences'].items() if str(s['topic'])==topic]
      assert candidates,(key,p['id'],topic)
      sid,_=max(candidates,key=lambda item:(3*(item[0] in entry.get('sentences',[]))+len(words&set(re.findall(r'[a-z]{3,}',item[1]['text'].lower()))),-len(item[1]['text'])))
      ids.append(sid)
    elif narrow:ids=narrow
   solution=authored.get(key,{}).get(p['id']) or p.get('solution') or parsed.get(p['id'],'')
   if not solution:missing.append({'key':key,'part':p['id'],'q':q})
   out[p['id']]={'sentences':ids,'solution':solution}
  support[key]={'parts':out,'context':q.get('context',q.get('text',''))}
 return support,missing
if __name__=='__main__':
 for course,fn in [('llm',llm),('database',database)]:
  support,missing=fn();assert not missing,(course,len(missing));(R/course/'subpart-support.json').write_text(json.dumps(support,ensure_ascii=False,indent=2)+'\n');(WORK/(course+'-missing.json')).write_text(json.dumps(missing,ensure_ascii=False,indent=2));print(course,'supported questions',len(support),'missing references',len(missing))
