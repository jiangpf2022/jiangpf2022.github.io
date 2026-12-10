#!/usr/bin/env python3
"""Build independently authored Chinese option reasoning without renumbering source records."""
import json, re, hashlib, math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
R=ROOT/'blog-src/source/review'
def read(p): return json.loads((R/p).read_text())
def author(name):
 out={}
 for no,line in enumerate((ROOT/'tools'/name).read_text().splitlines(),1):
  if not line.strip() or line.startswith('#'):continue
  key,*values=line.split('|')
  if key in out:raise ValueError((name,no,key))
  out[key]=values
 return out

def signature(q):
 value=[q.get('prompt',q.get('text')),q.get('choices'),q.get('fieldChoices'),q.get('statements'),q.get('answer',q.get('answers')),q.get('subparts') if q.get('kind')=='composite' else None]
 return hashlib.sha256(json.dumps(value,sort_keys=True,ensure_ascii=False).encode()).hexdigest()[:20]
def options(q,course):
 if q.get('kind')=='tf':return [dict(id=s['id'],prompt=s['text'],choices={'True':'True','False':'False'},correct=['True' if q['answers'][s['id']] else 'False']) for s in q['statements']]
 if q.get('kind')=='composite':return [dict(id=p['id'],prompt=p['prompt'],choices=p.get('choices',{}),correct=[str(p['answer'])]) for p in q['subparts']]
 if q.get('kind')=='fields':return [dict(id=str(i+1),prompt=f'({i+1})',choices={str(x):str(x) for x in (q.get('fieldChoices',{}).get(i,[]) if isinstance(q.get('fieldChoices'),dict) else q.get('fieldChoices',[[]]*len(q['answer']))[i])} if q.get('fieldChoices') else ({'True':'True','False':'False'} if str(a).lower() in ['true','false'] else {}),correct=[str(a)]) for i,a in enumerate(q['answer'])]
 if q.get('choices'):
  a=q.get('answer',q.get('answers',[]));a=a if isinstance(a,list) else [a]
  return [dict(id='answer',prompt='',choices=q['choices'],correct=a)]
 return []
def same(a,b):
 def canon(v):return re.sub(r'[\s_,%]','',str(v).lower()).replace('−','-')
 x,y=canon(a),canon(b)
 if x==y:return True
 try:return float(x)==float(y)
 except ValueError:return False

def add_comparison_context(bank):
 # Reuse the authored reasoning for this exact part, never a generic topic template.
 # Short distractor explanations also show the rule that makes the right answer work.
 for entry in bank['questions'].values():
  for p in entry['parts']:
   rows=p['options'];original={k:o['explanation'] for k,o in rows.items()}
   right=[k for k,o in rows.items() if o['correct']]
   wrong=[k for k,o in rows.items() if not o['correct']]
   for k,o in rows.items():
    if len(original[k])>=45:continue
    if not o['correct']:
     basis=' '.join(original[x] for x in right)
     if basis and basis not in original[k]:o['explanation']=original[k]+' 判断依据：'+basis
    elif wrong:
     contrast=' '.join(f'{x}项：{original[x]}' for x in sorted(wrong,key=lambda x:len(original[x]),reverse=True)[:2])
     o['explanation']=original[k]+' 对比其他候选：'+contrast
 return bank
def candidate_reason(value,correct,reason):
 if same(value,correct):return reason+' 该候选与此计算或顺序一致。'
 # Do not invent why the student made an error; state the actual numerical discrepancy.
 try:
  x,y=float(str(value).replace(',','')),float(str(correct).replace(',',''))
  delta=x-y
  compare=f'此候选比应得值{y:g}'+('高' if delta>0 else '低')+f'{abs(delta):.8g}，不符合上述结果。'
 except ValueError:
  if str(value).lower() in ['true','false']:compare=f'因此此命题应判为{correct}，选择{value}会把上述判断反过来。'
  else:compare=f'此小问要求{correct}；候选{value}与上述阶段、版本或顺序不符。'
 return reason+' '+compare

def legacy_numeric(q):
 text=q.get('prompt','')
 if not q['id'].startswith('mock-'):return None
 m=re.search(r'uses (\d+) workers.*step times (\d+) ms.*and (\d+) ms',text)
 if m:
  p,a,b=map(int,m.groups());value=p*a/b
  return value,f'固定local batch使总batch按worker数放大；speedup=P×t₁/tP={p}×{a}/{b}={value:.6f}，三位小数{value:.3f}。t₁/tP仅为weak-scaling efficiency，不能与总吞吐speedup混淆。'
 m=re.search(r'maps (\d+) inputs to (\d+) outputs.*rank is (\d+)',text)
 if m:
  a,b,r=map(int,m.groups());value=r*(a+b)
  return value,f'LoRA新增A为{r}×{a}、B为{b}×{r}，共r(din+dout)={r}×({a}+{b})={value}；原dense矩阵{a*b}不是新增量，单一因子也不完整。'
 m=re.search(r'has (\d+) layers, (\d+) KV heads and head dimension (\d+).*sequence of (\d+) tokens.*blocks of (\d+)',text)
 if m:
  l,h,d,t,b=map(int,m.groups());n=math.ceil(t/b)*b;per=2*l*h*d*2;value=per*n
  return value,f'BF16每元素2字节，K与V两份；每token=2×{l}×{h}×{d}×2={per}字节。分页向上取整ceil({t}/{b})×{b}={n}token槽，总{per}×{n}={value}字节；不能漏K/V、BF16字节或尾块。'
 m=re.search(r'ratio = ([\d.]+), advantage = (-[\d.]+), epsilon = ([\d.]+)',text)
 if m:
  r,a,e=(float(x.rstrip('.')) for x in m.groups());c=min(max(r,1-e),1+e);x,y=r*a,c*a;value=min(x,y)
  return value,f'最大化约定下比较rA={r:g}×({a:g})={x:.3f}和clip(r,{1-e:g},{1+e:g})A={c:g}×({a:g})={y:.3f}，取较小值{value:.3f}。负advantage需保留负号比较，不能取绝对值或默认用未剪裁项。'
 return None

def build_llm():
 qs=[]
 for f in ['content','checkpoints','drill-additions','course-update','exam-practice','written-guide']:qs.extend(read(f'llm/{f}.json')['questions'])
 field=read('llm/exam-practice.json')['fieldChoices']
 for q in qs:
  if q['id'] in field:q['fieldChoices']=field[q['id']]
 sets={k:author('option-analysis-llm-'+k+'.txt') for k in ['core','checkpoints','drills','homework','quizzes','current','retired']}
 bank={};missing=[]
 for q in qs:
  parts=options(q,'llm')
  if not parts:continue
  m=re.fullmatch(r'core-(\d+)-(\d+)',q['id']);key=f'{m[1]}-{m[2]}' if m else None
  reasons=sets['core'].get(key) if m else None
  for pattern,name in [(r'checkpoint-l(\d+)-(\d+)','checkpoints'),(r'advanced-drill-l(\d+)-(\d+)','drills'),(r'hw-exam-(\d+)-mc-(\d+)','homework'),(r'quiz-(\d+)-(\d+)','quizzes')]:
   m=re.fullmatch(pattern,q['id'])
   if m:
    key=f'{m[1]}-{m[2]}'
    reasons=sets[name].get(key)
  m=re.fullmatch(r'current-2026-a(\d+)',q['id'])
  if m:reasons=sets['current'].get(m[1])
  if q['id'] in sets['retired']:reasons=sets['retired'][q['id']]
  numeric=legacy_numeric(q)
  if numeric:
   actual=float(str(q['choices'][q['answer'][0]]).replace(',',''))
   assert math.isclose(actual,numeric[0],abs_tol=.00051),(q['id'],actual,numeric[0])
   reasons=[candidate_reason(v,q['choices'][q['answer'][0]],numeric[1]) for v in q['choices'].values()]
  rows=[]
  for p in parts:
   detail=sets['quizzes'].get(key+'@'+p['id']) if q.get('kind')=='fields' else None
   if detail:
    entries={k:dict(text=v,correct=any(same(k,a) for a in p['correct']),explanation=candidate_reason(k,p['correct'][0],detail[0])) for k,v in p['choices'].items()}
   elif reasons and len(reasons)==len(p['choices']):
    entries={k:dict(text=v,correct=k in p['correct'],explanation=reasons[i]) for i,(k,v) in enumerate(p['choices'].items())}
   else:
    missing.append(q['id']+':'+p['id']);continue
   rows.append(dict(id=p['id'],prompt=p['prompt'],options=entries))
  if len(rows)==len(parts):bank[q['id']]=dict(fingerprint=signature(q),parts=rows)
 # Recompiled papers copy an existing question without changing the choice semantics.
 by_signature={signature(q):bank[q['id']] for q in qs if q['id'] in bank}
 for q in qs:
  if q['id'] not in bank and signature(q) in by_signature:bank[q['id']]=by_signature[signature(q)]
 missing=[q['id'] for q in qs if options(q,'llm') and q['id'] not in bank]
 result=dict(version=1,language='zh-CN',questions=bank,displayCorrections={'quiz-5-23':{'choices':{'A':'Calculator(85 / 23) → 3.70; usefulness −0.02','B':'QA(Who was last time I was with?) → The Last Time; usefulness −1.23','C':'QA(approximate length of the Nile) → 6,853 km; usefulness 2.08','D':'Calendar() → Thursday, March 9, 2017; usefulness 2.11','E':'Calculator(735 / 499) → 1.47; usefulness 1.59'}}})
 for key,correction in result['displayCorrections'].items():
  for part in bank[key]['parts']:
   for k,o in part['options'].items():o['text']=correction['choices'][k]
 return add_comparison_context(result),missing
def build_database():
 qs=[]
 for t in read('database/content.json')['topics']:
  for q in t['questions']:qs.append(dict(q,key=q['id']))
 for c in read('database/checkpoints.json')['checkpoints']:
  for q in c['questions']:qs.append(dict(q,key=f"cp:{c['lesson']}:{q['id']}"))
 for f in ['checkpoint-additions','checkpoint-source-additions']:
  for q in read(f'database/{f}.json')['questions']:qs.append(dict(q,key=f"cp:{q['lesson']}:{q['id']}"))
 for f in ['exams','source-exams','final-refresh']:
  v=read(f'database/{f}.json')
  for e in v['exams']+v.get('coursePapers',[]):
   for q in e['questions']:qs.append(dict(q,key=f"exam:{e['id']}:{q['id']}"))
 core=author('option-analysis-database-core.txt');cp=author('option-analysis-database-checkpoints.txt')
 exam_path=ROOT/'tools/option-analysis-database-exams.txt'
 ex=author(exam_path.name) if exam_path.exists() else {}
 bank={};missing=[]
 for q in qs:
  parts=options(q,'database')
  if not parts:continue
  key=q['key'];reasons=cp.get(q['id']) if key.startswith('cp:') else core.get(key) if not key.startswith('exam:') else ex.get(key)
  rows=[]
  for p in parts:
   criterion=ex.get(key+':'+p['id'])
   if q.get('kind')=='tf' and criterion:
    entries={k:dict(text=v,correct=k in p['correct'],explanation=criterion[0]+(' 因此该命题为'+p['correct'][0]+'。' if k in p['correct'] else ' 选择'+k+'会把上述真假条件反过来。')) for k,v in p['choices'].items()}
   elif q.get('kind')=='composite' and criterion and len(criterion)==len(p['choices']) and len(criterion)>1:
    entries={k:dict(text=v,correct=k in p['correct'],explanation=criterion[i]) for i,(k,v) in enumerate(p['choices'].items())}
   elif q.get('kind')=='composite' and criterion:
    entries={k:dict(text=v,correct=k in p['correct'],explanation=candidate_reason(k,p['correct'][0],criterion[0])) for k,v in p['choices'].items()}
   elif reasons and len(reasons)==len(p['choices']):
    entries={k:dict(text=v,correct=k in p['correct'],explanation=reasons[i]) for i,(k,v) in enumerate(p['choices'].items())}
   else:continue
   rows.append(dict(id=p['id'],prompt=p['prompt'],options=entries,**({'derivation':criterion[0]} if not entries and criterion else {})))
  if len(rows)==len(parts):bank[key]=dict(fingerprint=signature(q),parts=rows)
  else:missing.append(key)
 return add_comparison_context(dict(version=1,language='zh-CN',questions=bank)),missing

if __name__=='__main__':
 for course,fn in [('llm',build_llm),('database',build_database)]:
  bank,missing=fn()
  assert not missing,(course,missing)
  (R/course/'option-analysis.json').write_text(json.dumps(bank,ensure_ascii=False,indent=2)+'\n')
  (ROOT/'../option-analysis'/f'{course}-missing.json').resolve().write_text(json.dumps(missing,ensure_ascii=False,indent=2))
  print(course,'authored:',len(bank['questions']),'missing:',len(missing),missing[:8])
