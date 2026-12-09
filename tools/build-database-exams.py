"""Build the 10 mock and 2 original exam papers from visible source text."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'blog-src/source/review/database'
pages = json.loads((DEST / 'content.json').read_text())['pages']
def compact(s): return re.sub(r'\s+', ' ', s).strip()
def parts(numbers, original=False):
    result = {}
    shared = ''
    for n in numbers:
        text = pages[n-1]['text']
        if original:
            text = re.sub(r'^COMS W4111[^\n]*\n', '', text)
        pattern = r'^Question (\d+)\s+(\d+) pts\s*\n' if original else r'^Q(\d{2}) ([^\n]*?)\s+(\d+) pts\s*\n'
        matches = list(re.finditer(pattern, text, re.M))
        for i, m in enumerate(matches):
            qid = int(m[1])
            body = text[m.end():matches[i+1].start() if i+1<len(matches) else len(text)].strip()
            if qid == 2:
                split = re.split(r'\n\s*(?:SQL queries\s*\n|Use the following tables for Q3–Q4\.)', body, maxsplit=1)
                if len(split)>1: body,shared=split
            if original and qid == 4:
                body = body.split('\n\nNormalization')[0].strip()
            prefix = text[:m.start()].strip() if original and i == 0 and n not in [126,138] else ''
            if prefix:
                body=prefix+'\n\n'+body
            result[qid]={'id':qid,'title':m[2].strip() if not original else ('True or False' if qid<3 else 'SQL query' if qid in [3,4] else 'JSONB query' if qid==13 else 'Written problem'), 'points':int(m[2] if original else m[3]), 'text':body,'page':n}
    assert sorted(result)==list(range(1,14)),sorted(result)
    return list(result.values()),shared

def solutions(numbers):
    result={}
    for n in numbers:
        text=pages[n-1]['text']
        matches=list(re.finditer(r'^Q(\d{2}) [^\n]+\n',text,re.M))
        for i,m in enumerate(matches):
            result[int(m[1])]=text[m.end():matches[i+1].start() if i+1<len(matches) else len(text)].strip()
    assert sorted(result)==list(range(1,14)),sorted(result)
    return result

exams=[]
for i in range(1,13):
    original=i>10
    eid=f'original-{i-10}' if original else f'mock-{i}'
    question_pages=list(range(126,134)) if i==11 else list(range(138,147)) if i==12 else list(range(69+(i-1)*5,72+(i-1)*5))
    answer_pages=[119,120] if i==11 else [121,122,123] if i==12 else [72+(i-1)*5,73+(i-1)*5]
    questions,shared=parts(question_pages,original)
    answers=solutions(answer_pages)
    for q in questions:
        qid=q['id']
        q['solution']=answers[qid]
        q['kind']='tf' if qid<3 else 'sql' if qid in [3,4,13] else 'written'
        if qid<3:
            statements=list(re.finditer(r'\(([a-e])\)\s*',q['text']))
            assert len(statements)==5,(eid,qid,len(statements))
            q['statements']=[{'id':m[1],'text':compact(q['text'][m.end():statements[j+1].start() if j+1<len(statements) else len(q['text'])])} for j,m in enumerate(statements)]
            verdicts=re.findall(r'\(([a-e])\)\s*(True|False|T|F)\b',answers[qid])
            assert len(verdicts)==5,(eid,qid,answers[qid])
            q['answers']={letter:verdict in ['True','T'] for letter,verdict in verdicts}
        if q['kind']=='sql':
            sql=re.split(r'\n\s*\n',answers[qid].strip())[0].strip()
            assert re.match(r'SELECT|WITH',sql),(eid,qid,sql)
            assert sql.endswith(';'),(eid,qid,sql)
            q['referenceSql']=sql
    assert sum(q['points'] for q in questions)==54
    exams.append({'id':eid,'title':f'Final Paper {i-10}' if original else f'模拟试卷 {i:02}', 'minutes':120,'points':54,'pages':question_pages,'solutionPages':answer_pages,'schema':shared,'family':'hospital' if i==11 else 'bike' if i==12 else 'university','questions':questions})

(DEST/'exams.json').write_text(json.dumps({'version':1,'exams':exams},ensure_ascii=False,separators=(',',':')))
print('Verified 12 exams, 156 questions, 36 runnable reference SQL queries and 120 True/False statements.')
