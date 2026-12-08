"""Compile 300 independently authored lecture checkpoints, without altering source quizzes."""
import collections,hashlib,json,random
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'blog-src/source/review/llm'
original=json.loads((OUT/'content.json').read_text())
topics={t['id']:t for t in original['topics']}
sources={s['lesson']:s for s in original['sources']}
records=collections.defaultdict(list);lesson=None
for line in (ROOT/'tools/llm-checkpoint-authoring.txt').read_text().splitlines():
    if not line or line.startswith('#'):continue
    if line.startswith('@'):lesson=int(line[1:]);continue
    fields=line.split('|');assert len(fields)==6,(lesson,line)
    records[lesson].append(fields)
assert sorted(records)==list(range(1,11))
questions=[];checkpoints=[];objectives=set()
for lesson,rows in sorted(records.items()):
    assert len(rows)==30,(lesson,len(rows))
    ids=[];single=0
    single_targets=[i%4 for i in range(sum(len(row[4])==1 for row in rows))]
    random.Random(699800+lesson).shuffle(single_targets)
    for index,(topic,objective,prompt,options,key,rationale) in enumerate(rows,1):
        topic=int(topic);t=topics[topic];assert t['lesson']==lesson,(lesson,topic)
        assert objective not in objectives,objective
        objectives.add(objective)
        choices=options.split('~');assert len(choices)==4 and len(set(choices))==4,objective
        assert len(key)==len(set(key)) and all(c in 'ABCD' for c in key),objective
        correct={ord(c)-65 for c in key}
        order=list(range(4));random.Random(int(hashlib.sha256(objective.encode()).hexdigest()[:12],16)).shuffle(order)
        if len(correct)==1:
            # Balance single-answer positions within each lecture, rather than exposing drafting order.
            target=single_targets[single];single+=1
            current=next(i for i,v in enumerate(order) if v in correct)
            order[current],order[target]=order[target],order[current]
        answer=[chr(65+i) for i,v in enumerate(order) if v in correct]
        qid=f'checkpoint-l{lesson:02}-{index:02}'
        q={'id':qid,'kind':'choice','group':'checkpoint','origin':'independently-authored','label':f'Lecture {lesson:02} · Checkpoint {index:02}',
           'lesson':lesson,'topic':topic,'topicIds':[topic],'topicTagSource':'本课进阶测验：按考查目标逐题归类',
           'objective':objective,'difficulty':'advanced','prompt':prompt,'choices':{chr(65+i):choices[v] for i,v in enumerate(order)},
           'answer':answer,'multiple':len(answer)>1,'images':[],'page':t['page'],'rationale':rationale,
           'reference':{'lesson':lesson,'path':sources[lesson]['path'],'pageRange':t.get('sourceRange'),'reviewPage':t['page'],'topicTitle':t['title']}}
        assert q['reference']['pageRange'],objective
        questions.append(q);ids.append(qid)
    checkpoints.append({'id':lesson,'title':original['lessons'][lesson-1]['title'],'questions':ids})
result={'version':1,'notice':'独立编写的高难度练习，非课程官方试题。每课 30 题；原始 Quiz 的题目、答案与记录独立保留。','checkpoints':checkpoints,'questions':questions}
(OUT/'checkpoints.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n')
print('Built',len(questions),'unique questions;',sum(q['multiple'] for q in questions),'multi-select; 10 × 30.')
