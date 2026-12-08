"""Preserve every question page in the ten supplied lecture handouts."""
import argparse
import json
import re
import shutil
from pathlib import Path
import pymupdf

parser=argparse.ArgumentParser()
parser.add_argument('--input-dir',type=Path,required=True)
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
dest=root/'blog-src/source/review/database'
assets=dest/'lectures'
assets.mkdir(exist_ok=True)
core=json.loads((dest/'content.json').read_text())
key_path=root/'tools/database-checkpoint-keys.json'
keys=json.loads(key_path.read_text()) if key_path.exists() else {}
worked={8:[(6,list(range(7,15))),(15,list(range(16,22)))],9:[(5,list(range(6,13))),(13,list(range(14,22))),(22,list(range(23,29)))]}
examples={
 16:('Scan or index', '一张关系有 1,000 blocks、10,000 rows，非聚簇 secondary B+ tree 高度为 3。假设每条命中记录另读一个块：分别计算 30 条、3,000 条命中时索引查找与线性扫描的 I/O，并估计临界命中数。'),
 26:('Nested-loop join costs','student 有 5,000 rows / 100 blocks；takes 有 10,000 rows / 400 blocks。按 ID 连接。分别以 student、takes 为外表计算 tuple nested-loop join 的块传输成本，比较哪个更低。'),
 33:('External sorting','takes 有 400 blocks，内存 M = 21 blocks。计算初始有序段数量、合并趟数和总块传输数。最终输出写入不计。'),
 43:('Materialization and pipelining','从 1,000-block instructor 关系筛选后，产生 50-block 中间结果，再投影 name。分别计算物化和流水线方案的块传输成本，并解释差额。')
}
checkpoints=[]
for file in sorted(args.input_dir.glob('l[0-9][0-9]-*.pdf')):
 lesson=int(file.name[1:3]);doc=pymupdf.open(file)
 shutil.copyfile(file,assets/f'l{lesson:02}.pdf')
 questions=[];render_pages=set()
 for index,page in enumerate(doc):
  n=index+1;text=page.get_text(sort=True)
  text='\n'.join(l for l in text.splitlines() if not re.match(r'^\s*\d+\s*/\s*\d+\s*$',l)).strip()
  ordinary=re.match(r'^Question(?: (\d+) of (\d+))?\s*\n',text)
  special=next((entry for entry in worked.get(lesson,[]) if entry[0]==n),None)
  adapted=lesson==7 and n in examples
  if not ordinary and not special and not adapted:continue
  qid=f'L{lesson:02}-p{n:03}'
  body=text[ordinary.end():].strip() if ordinary else text
  body=re.sub(r'In class\? Answer at: https?://\S+','',body).strip()
  body=re.sub(r'\n\s*\n\s*\n+', '\n\n',body)
  choices=list(re.finditer(r'^[ \t]*([A-F])\.[ \t]+(.+)',body,re.M)) if ordinary else []
  opts={}
  if len(choices)>=2 and [m[1] for m in choices]==list('ABCDEF')[:len(choices)]:
   opts={m[1]:re.sub(r'\s+',' ',body[m.start(2):choices[i+1].start() if i+1<len(choices) else len(body)]).strip() for i,m in enumerate(choices)}
   prompt=body[:choices[0].start()].strip()
  else:prompt=body
  if adapted:prompt=examples[n][1]
  survey=bool(re.search('no right answer',body,re.I))
  q={'id':qid,'lesson':lesson,'page':n,'title':examples[n][0] if adapted else f'原课件第 {n} 页',
     'text':prompt,'choices':opts,'multiple':bool(re.search(r'Select all|Select every|Which statements|Which are true|Pick as many',body,re.I)) or len(keys.get(qid) or [])>1,
     'kind':'survey' if survey else 'choice' if opts else 'written','sourceKind':'例题自测（改编）' if adapted else '课件复习例题' if special else '课堂题' if ordinary[1] else '补充题',
     'solutionPages':special[1] if special else [n] if adapted else [],'parameters':sorted(set(re.findall(r'\{\{(\w+)\}\}',prompt))),
     'answers':keys.get(qid),'answerNote':keys.get('_notes',{}).get(qid,''),'solution':keys.get('_written',{}).get(qid,''),'sourceFile':file.name}
  if qid=='L02-p103':q['parameters']=['cr']
  q['contextPages']=[39] if qid=='L03-p080' else []
  if q['answers']:assert set(q['answers']).issubset(opts),(qid,q['answers'])
  # Keep references to the closest same-lesson core topics for independent self-check.
  words=set(re.findall(r'[a-z]{3,}',(prompt+' '+' '.join(opts.values())).lower()))
  candidates=[t for t in core['topics'] if t['lesson']==lesson]
  ranked=sorted(candidates,key=lambda t:len(words & set(re.findall(r'[a-z]{3,}',(t['title']+' '+t['notes']).lower()))),reverse=True)
  q['relatedTopics']=[t['id'] for t in ranked[:2]]
  questions.append(q);render_pages.add(n);render_pages.update(q['solutionPages']);render_pages.update(q['contextPages'])
 for n in sorted(render_pages):
  page=doc[n-1];page.get_pixmap(matrix=pymupdf.Matrix(1440/page.rect.width,1440/page.rect.width),alpha=False).save(str(assets/f'l{lesson:02}-p{n:03}.jpg'),jpg_quality=82)
 checkpoints.append({'lesson':lesson,'title':core['lessons'][lesson-1]['title'],'source':file.name,'sourcePages':len(doc),'questions':questions,'parameters':sorted(set(p for q in questions for p in q['parameters']))})

assert len(checkpoints)==10
assert sum(len(c['questions']) for c in checkpoints)==350
ordinary=sum(q['sourceKind'] in ['课堂题','补充题'] for c in checkpoints for q in c['questions'])
assert ordinary==341,ordinary
assert all(q['answers'] for c in checkpoints for q in c['questions'] if q['kind']=='choice')
assert all(q['solution'] or q['solutionPages'] for c in checkpoints for q in c['questions'] if q['kind']=='written')
out={'version':1,'sourceQuestionCount':346,'adaptedQuestionCount':4,'checkpoints':checkpoints}
(dest/'checkpoints.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')))
print('Verified 341 classroom/supplementary question pages + 5 worked review problems + 4 clearly labelled L07 adaptations.')
print([(c['lesson'],len(c['questions'])) for c in checkpoints])
print('Unkeyed multiple-choice:',sum(q['kind']=='choice' and not q['answers'] for c in checkpoints for q in c['questions']))
