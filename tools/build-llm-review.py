"""Reproducible, page-linked extraction of the supplied E6998 review PDF.

Question/solution crops are canonical: mathematical notation, diagrams and tables
stay as printed. JSON text is for searching and accessible descriptions only.
Run with PyMuPDF installed; production builds use the checked-in static assets.
"""
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
import pymupdf as fitz

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "blog-src/source/review/llm"
SOURCE = Path('/Users/gavin0576/Downloads/COMSE6998_期末复习讲义_图解增强正文版.pdf')
OUT.mkdir(parents=True, exist_ok=True)
if SOURCE.exists():
    shutil.copyfile(SOURCE, OUT / 'review.pdf')
doc = fitz.open(OUT / 'review.pdf')
assert len(doc) == 309
texts = [p.get_text(sort=True) for p in doc]

def compact(s):
    return re.sub(r'\s+', ' ', s).strip()

def lines(p):
    result = []
    for b in doc[p-1].get_text('dict')['blocks']:
        for l in b.get('lines', []):
            result.append((compact(''.join(s['text'] for s in l['spans'])), l['bbox']))
    return sorted(result, key=lambda x: (round(x[1][1], 1), x[1][0]))

def anchors(p, pattern):
    return [(t, b) for t, b in lines(p) if re.match(pattern, t)]

def crop(p, y1, y2, name):
    page = doc[p-1]
    assert y2 > y1, (p, name, y1, y2)
    path = OUT / 'images' / (name + '.jpeg')
    path.parent.mkdir(exist_ok=True)
    page.get_pixmap(matrix=fitz.Matrix(2, 2), clip=fitz.Rect(32, max(36,y1-3), page.rect.width-32, min(y2-3,page.rect.height-35)), alpha=False).save(path, jpg_quality=86)
    return 'images/' + path.name

def segments(start, end, name):
    # Coordinates use physical PDF pages, never the offset printed folios.
    result = []
    for p in range(start[0], end[0]+1):
        y1 = start[1] if p == start[0] else 104
        y2 = end[1] if p == end[0] else doc[p-1].rect.height-40
        if y2-y1 > 10:
            result.append(crop(p,y1,y2,f'{name}-{p}'))
    return result

def parse_choices(chunk):
    matches = list(re.finditer(r'^\s*([A-E])\.\s*', chunk, re.M))
    if not matches:
        return compact(chunk), {}
    choices = {m[1]:compact(chunk[m.end():matches[i+1].start() if i+1<len(matches) else len(chunk)]) for i,m in enumerate(matches)}
    return compact(chunk[:matches[0].start()]), choices

def numbered_keys(start, end, count):
    found = []
    for p in range(start,end+1):
        for t,b in lines(p):
            m = re.match(r'^(\d+)\.\s+(?:\(\d+ correct\)|[A-E]\.|\(1\)|[-.\d])', t)
            if m and int(m[1]) == len(found)+1:
                found.append((p,b[1]))
    assert len(found) == count, (start, len(found), count)
    keys=[]
    for i,a in enumerate(found):
        z = found[i+1] if i+1<len(found) else (end,doc[end-1].rect.height-40)
        chunks=[]
        for p in range(a[0],z[0]+1):
            region=fitz.Rect(32,a[1]-1 if p==a[0] else 104,doc[p-1].rect.width-32,z[1]-1 if p==z[0] else doc[p-1].rect.height-40)
            chunks.append(doc[p-1].get_text(clip=region,sort=True))
        keys.append((compact(' '.join(chunks)),segments(a,z,f'key-{start}-{i+1}')))
    return keys

topics=[]
questions=[]
lessons=[{'id':i,'title':t} for i,t in enumerate(['ML 系统与分布式训练','Attention 与 Transformer','解码、Prompt 与应用','提示工程与 RAG','预训练、Scaling 与显存','微调、PEFT 与 LoRA','高效推理与模型服务','模型与系统评估','RLHF、PPO 与 GRPO','工具学习与 Function Calling','Quiz 补充：容器与云调度'],1)]
for p in range(6,77):
    text=texts[p-1]
    m=re.search(r'^Study Sheet (\d+) ·(.+)$',text,re.M)
    assert m,(p,text[:200])
    tid=int(m[1])
    lecture=re.search(r'Lecture (\d+)',m[2])
    lid=int(lecture[1]) if lecture else 11
    title=re.search(r'^\d{2} (.+)$',text,re.M)[1].replace('·Practice','').strip()
    if not topics or topics[-1]['id']!=tid:
        body_start=anchors(p,r'^核心原理')[0][1][1]
        quiz=anchors(p,r'^Check your understanding')
        stop=quiz[0][1][1] if quiz else doc[p-1].rect.height-40
        topics.append({'id':tid,'title':title,'lesson':lid,'page':p,'reference':m[2],'notes':text.split('核心原理',1)[-1].split('Check your understanding')[0],'images':[crop(p,body_start,stop,f'topic-{tid}')],'questions':[]})
    if 'Check your understanding' not in text:
        continue
    qtext=text.split('Check your understanding',1)[1].split('答案与依据')[0]
    atext=compact(text.split('答案与依据')[1])
    am=list(re.finditer(r'([123])\. ([A-D])\s*—\s*(.*?)(?=\s+[123]\. [A-D]\s*—|$)',atext))
    qm=list(re.finditer(r'^\s*([123])\.\s+',qtext,re.M))
    qa=anchors(p,r'^[123]\. ')
    # Answer lines are also numbered: use the first three question anchors.
    qa=qa[:3]
    ans_y=anchors(p,r'^答案与依据')[0][1][1]
    assert len(am)==len(qm)==len(qa)==3,(tid,p,len(am),len(qm),len(qa))
    for i,q in enumerate(qm):
        chunk=qtext[q.end():qm[i+1].start() if i+1<len(qm) else len(qtext)]
        prompt,choices=parse_choices(chunk)
        assert list(choices)==list('ABCD'),(p,i,choices)
        qid=f'core-{tid}-{i+1}'
        questions.append({'id':qid,'kind':'choice','group':'core','label':f'知识点 {tid:02} · {i+1}','topic':tid,'lesson':lid,'page':p,'prompt':prompt,'choices':choices,'answer':[am[i][2]],'rationale':am[i][3],'images':[crop(p,qa[i][1][1],qa[i+1][1][1] if i<2 else ans_y,qid)]})
        topics[-1]['questions'].append(qid)
assert len(topics)==61 and len(questions)==183

# The appendix assigns one primary topic to every original question.
mapping={}
for quiz in range(1,6):
    for line in texts[286+quiz-1].splitlines():
        m=re.match(r'^\s*(\d+)\s+\d+\s+(\d{2})\s+\d+\s+',line)
        if m:mapping[(quiz,int(m[1]))]=int(m[2])
assert len(mapping)==122,len(mapping)

field_keys={
 (1,2):['Data preprocessing','Model training','Model deployment','Monitoring','Retraining'],
 (1,3):['450','41.67','25','0.27'],(1,6):['K-batch sync','K-sync','Fully-sync'],
 (1,7):['Async','K-batch async','K-async'],(1,8):['False','False','False','True','False'],
 (1,9):['W99','2','W102','W97','5','W103','W100','3','W102','2','W101','4','5','2','3'],
 (1,10):['2.96','44281.08','0.82','159843.90','False','True'],(1,12):['8','128','64','256'],
 (4,21):['0.523'],(4,22):['0.3'],(4,23):['0.6'],(4,26):['0.833','0.400','0.667']}
quizzes=[]
for quiz,(start,end,ks,ke,count) in enumerate([(234,245,246,247,25),(248,254,255,256,23),(257,262,263,266,23),(267,274,275,276,26),(277,284,285,286,25)],1):
    headers=[]
    for p in range(start,end+1):
        for t,b in anchors(p,rf'^\(Quiz {quiz}\) Question \d+ '):
            n=int(re.search(r'Question (\d+)',t)[1]);headers.append((n,p,b[1]))
    assert [h[0] for h in headers]==list(range(1,count+1)),(quiz,headers)
    keys=numbered_keys(ks,ke,count)
    ids=[]
    for i,(n,p,y) in enumerate(headers):
        z=(headers[i+1][1],headers[i+1][2]) if i+1<len(headers) else (end,doc[end-1].rect.height-40)
        qid=f'quiz-{quiz}-{n}'
        key,keyimages=keys[i]
        tid=mapping[(quiz,n)]
        chunks=[]
        for j in range(p,z[0]+1):
            rect=fitz.Rect(32,y-1 if j==p else 104,doc[j-1].rect.width-32,z[1]-1 if j==z[0] else doc[j-1].rect.height-40)
            chunks.append(doc[j-1].get_text(clip=rect,sort=True))
        chunk='\n'.join(chunks)
        q={'id':qid,'group':'quiz','label':f'Quiz {quiz} · Q{n}','quiz':quiz,'topic':tid,'lesson':topics[tid-1]['lesson'],'page':p,'prompt':compact(chunk[chunk.find(f'(Quiz {quiz}) Question {n} '):])[:240],'rationale':key,'solutionImages':keyimages,'images':segments((p,y),z,qid)}
        if (quiz,n) in field_keys:
            q.update(kind='fields',answer=field_keys[(quiz,n)])
        else:
            lead=key.split('Explanation:')[0]
            answer=re.findall(r'(?:^\d+\.\s*(?:\(\d+ correct\)\s*)?|,\s*)([A-E])\.',lead)
            assert answer,(quiz,n,key)
            letters=sorted(set(re.findall(r'^\s*([A-E])\.',chunk,re.M)))
            letters=sorted(set(letters+answer))
            q.update(kind='choice',answer=answer,choices={a:f'选项 {a}（见原题）' for a in letters},multiple='select all' in key.lower() or bool(re.search(r'\(\d+ correct\)',key)))
            # Quiz 1 Q1 says select all even though only one answer is correct.
            if quiz==1 and n==1:q['multiple']=True
        questions.append(q);ids.append(qid)
    quizzes.append({'id':quiz,'title':f'Quiz {quiz} · 原题','questions':ids})

exams=[]
for ex in range(1,11):
    start=103+13*(ex-1)
    keytext=texts[start+9]
    akey=re.findall(r'(\d+)\. ([A-D]+)(?=\s+\d+\.|\s*\n|\s*\Z)',keytext.split('Part A ·Answer key')[1].split('\n\n1.')[0])
    assert len(akey)==10,(ex,akey)
    rationales=list(re.finditer(r'^\s*(\d+)\. ([A-D]+)\s*—\s*(.*?)(?=^\s*\d+\. [A-D]+\s*—|\Z)',keytext,re.M|re.S))
    assert len(rationales)==10,(ex,len(rationales))
    ids=[]
    for offset in range(2):
        p=start+offset; txt=texts[p-1].split('Answers:')[0]
        qm=list(re.finditer(r'^\s*(\d+)\. ',txt,re.M));qa=anchors(p,r'^\d+\. ')
        stop=anchors(p,r'^Answers:')[0][1][1]
        qa=[a for a in qa if a[1][1]<stop-1]
        assert len(qm)==len(qa)==5,(p,len(qm),len(qa))
        for i,m in enumerate(qm):
            n=int(m[1]); prompt,choices=parse_choices(txt[m.end():qm[i+1].start() if i+1<5 else len(txt)])
            assert list(choices)==list('ABCD'),(ex,n,choices)
            qid=f'mock-{ex}-a{n}';answer=list(akey[n-1][1])
            questions.append({'id':qid,'kind':'choice','group':'exam','label':f'Mock {ex:02} · A{n}','page':p,'points':2,'prompt':prompt,'choices':choices,'multiple':'SELECT ALL' in prompt,'answer':answer,'rationale':compact(rationales[n-1][3]),'images':[crop(p,qa[i][1][1],qa[i+1][1][1] if i<4 else stop,qid)]})
            ids.append(qid)
    for n in range(1,5):
        p=start+2+2*(n-1);ap=start+11+(n-1)//2
        qid=f'mock-{ex}-b{n}'
        ka=anchors(ap,r'^Question \d+ ·')
        assert len(ka)==2,(ap,ka)
        ki=(n-1)%2
        questions.append({'id':qid,'kind':'written','group':'exam','label':f'Mock {ex:02} · B{n}','page':p,'points':20,'prompt':compact(texts[p-1])[:280],'images':[crop(j,55,doc[j-1].rect.height-40,f'{qid}-{j}') for j in [p,p+1]],'solutionImages':[crop(ap,ka[ki][1][1],ka[ki+1][1][1] if ki==0 else doc[ap-1].rect.height-40,qid+'-solution')],'rationale':'每小问 5 分。计算题按公式/推导 2 分、代入/步骤 2 分、结果与单位 1 分；解释题按关键机制 2 分、分析与理由 2 分、边界条件或验证 1 分。对照原 PDF 的参考解自评。'})
        ids.append(qid)
    exams.append({'id':ex,'title':f'Mock {ex:02}','questions':ids,'minutes':120,'points':100,'page':start})

drills=[]
for i,p in enumerate(range(78,100,2),1):
    title=[l.strip() for l in texts[p-1].splitlines() if l.strip()][1]
    pattern=r'^Practice\.' if p<90 else r'^\d+\. '
    qa=anchors(p,pattern)
    # Early numeric solution lines do not all match the generic key detector.
    ka=anchors(p+1,r'^\d+\.(?:\s|$)')
    assert len(qa)==len(ka),(p,len(qa),len(ka))
    ids=[]
    for j,(_,b) in enumerate(qa):
        qid=f'drill-{i}-{j+1}'
        questions.append({'id':qid,'group':'drill','kind':'written','label':f'专项 {i} · {j+1}','page':p,'prompt':f'{title} · 练习 {j+1}','images':[crop(p,b[1],qa[j+1][1][1] if j+1<len(qa) else doc[p-1].rect.height-40,qid)],'solutionImages':[crop(p+1,ka[j][1][1],ka[j+1][1][1] if j+1<len(ka) else doc[p].rect.height-40,qid+'-solution')],'rationale':'对照讲义参考解，检查公式、计算、单位与适用条件后自评。'})
        ids.append(qid)
    drills.append({'id':i,'title':title,'questions':ids})

pagesdir=OUT/'pages';pagesdir.mkdir(exist_ok=True)
for p,page in enumerate(doc,1):
    page.get_pixmap(matrix=fitz.Matrix(1.8,1.8),alpha=False).save(pagesdir/f'{p:03}.jpeg',jpg_quality=82)

data={'version':1,'source':SOURCE.name,'sha256':hashlib.sha256((OUT/'review.pdf').read_bytes()).hexdigest(),'pageCount':len(doc),'lessons':lessons,'topics':topics,'questions':questions,'quizzes':quizzes,'exams':exams,'drills':drills,'pages':[{'number':i+1,'text':t} for i,t in enumerate(texts)],'sections':[{'title':t,'start':a,'end':b} for t,a,b in [('考前速查',1,5),('知识点与配套选择题',6,76),('专项题型突破',77,101),('十套模拟卷',102,232),('Quiz 1–5 原题与答案',233,286),('回查索引与计算校核',287,297),('图解增强补充',298,309)]]}
tags=json.loads((ROOT/'tools/llm-topic-tags.json').read_text())
assert set(tags)=={q['id'] for q in questions}
for q in questions:q.update(tags[q['id']])
(OUT/'content.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
print(json.dumps({k:len(data[k]) for k in ['topics','questions','quizzes','exams','drills','pages']}))

subprocess.run([sys.executable,str(ROOT/'tools/build-llm-readable-text.py')],check=True)
