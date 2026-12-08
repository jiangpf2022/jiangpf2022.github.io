"""Add native written prompts and explicit subparts; preserve all source assets/IDs."""
import json,re
from pathlib import Path
import pymupdf as fitz
ROOT=Path(__file__).resolve().parents[1]/'blog-src/source/review'
def compact(s):return re.sub(r'\s+',' ',s).strip()
def split(q,text):
    matches=list(re.finditer(r'(?m)^\s*\(([a-h])\)\s*(?:\[([^\]]+)\]\s*)?',text))
    if len(matches)>1:
        q['context']=text[:matches[0].start()].strip()
        q['subparts']=[{'id':m[1],'prompt':compact(text[m.end():matches[i+1].start() if i+1<len(matches) else len(text)]),'points':float(re.search(r'[0-9.]+',m[2])[0]) if m[2] and re.search(r'[0-9.]+',m[2]) else None} for i,m in enumerate(matches)]
    else:q['context']=text.strip();q['subparts']=[{'id':'answer','prompt':'你的解答与推导'}]

path=ROOT/'llm/content.json';data=json.loads(path.read_text());doc=fitz.open(ROOT/'llm/review.pdf')
def body(p):
    page=doc[p-1];return page.get_text(clip=fitz.Rect(32,60,page.rect.width-32,page.rect.height-40),sort=True)
for q in data['questions']:
    if q['kind']!='written':continue
    if q['group']=='exam':
        a,b=body(q['page']),body(q['page']+1)
        a=re.sub(r'^.*?\|\s*20 points\s*','',a,flags=re.S)
        b=re.sub(r'^.*?Use the scenario and assumptions from the preceding page\.\s*','',b,flags=re.S)
        split(q,a+'\n'+b)
        assert [p['id'] for p in q['subparts']]==list('abcd'),q['id']
    else:
        _,group,idx=q['id'].split('-');page=doc[q['page']-1];pattern=r'^Practice\.' if q['page']<90 else r'^\d+\. '
        lines=[]
        for block in page.get_text('dict')['blocks']:
            for line in block.get('lines',[]):
                text=compact(''.join(s['text'] for s in line['spans']))
                if re.match(pattern,text):lines.append(line['bbox'][1])
        lines.sort();i=int(idx)-1
        text=page.get_text(clip=fitz.Rect(32,lines[i]-1,page.rect.width-32,lines[i+1]-3 if i+1<len(lines) else page.rect.height-40),sort=True)
        split(q,re.sub(r'^(Practice\.|\d+\.)\s*','',text.strip()))
path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')

path=ROOT/'database/exams.json';data=json.loads(path.read_text())
for e in data['exams']:
    for q in e['questions']:
        if q['kind']=='written':split(q,q['text']);assert len(q['subparts'])==3,(e['id'],q['id'])
path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')

labels={
 'L07-p016':['计算命中 30 条时的索引与扫描 I/O。','计算命中 3,000 条时的索引与扫描 I/O。','估计两种方案的临界命中数并解释选择。'],
 'L07-p026':['以 student 为外表计算 tuple nested-loop join 的块传输成本。','以 takes 为外表计算成本，并比较两种方向。'],
 'L07-p033':['计算初始有序段数量。','计算合并趟数。','计算总块传输数（不计最终输出写入）。'],
 'L07-p043':['计算物化方案的块传输成本。','计算流水线方案的成本，并解释差额。'],
 'L08-p006':['How many outer blocks fit at once, and how many times is s read?','Calculate the total block transfers.'],
 'L08-p015':['How many initial runs are made, and what is the merge fan-in?','Calculate merge passes and total transfers, excluding the final write.'],
 'L09-p005':['Build the precedence graph, labeling each edge with its data item.','Decide conflict serializability and justify your answer.','Decide recoverability and cascadelessness, identifying read-from dependencies.'],
 'L09-p013':['Trace holders, waiting requests, and the transactions they wait for.','Draw the wait-for graph and decide whether a deadlock exists.','Repeat under wait-die with the given transaction ages.'],
 'L09-p022':['Estimate the number of listeners remaining after selection.','Choose the first join and compare estimated intermediate sizes.','Explain what the estimate got wrong when the jazz join returns 420,000 rows.']
}
path=ROOT/'database/checkpoints.json';data=json.loads(path.read_text())
for c in data['checkpoints']:
    for q in c['questions']:
        if q['kind']!='written':continue
        split(q,q['text'])
        if q['id'] in labels:q['subparts']=[{'id':chr(97+i),'prompt':p} for i,p in enumerate(labels[q['id']])]
path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
print('Written prompts extracted: 89 LLM questions, 96 database exam questions, 97 database checkpoints.')
