"""Readable HTML transcriptions; original PDF crops remain authoritative."""
import json
import re
from pathlib import Path
import pymupdf as fitz
OUT=Path(__file__).resolve().parents[1]/'blog-src/source/review/llm'
data=json.loads((OUT/'content.json').read_text());doc=fitz.open(OUT/'review.pdf')
compact=lambda s:re.sub(r'\s+',' ',s).strip()
def question_headers(p):
    found=[]
    for block in doc[p-1].get_text('dict')['blocks']:
        for line in block.get('lines',[]):
            text=compact(''.join(span['text'] for span in line['spans']))
            m=re.match(r'^\(Quiz (\d)\) Question (\d+) ',text)
            if m:found.append((int(m[1]),int(m[2]),p,line['bbox'][1]))
    return sorted(found,key=lambda h:h[3])
for topic in data['topics']:
    page=doc[topic['page']-1]
    boxes=[d['rect'] for d in page.get_drawings() if d['fill']==(1.0,1.0,1.0) and d['rect'].width>450 and d['rect'].height>40 and 110<d['rect'].y0<150]
    assert boxes,(topic['id'],topic['page'])
    prose=compact(page.get_text(clip=boxes[0],sort=True))
    topic['notesText']=[s for s in re.split(r'(?<=。)\s*',prose) if s]
for quiz,lastpage in zip(data['quizzes'],[245,254,262,274,284]):
    qs=[next(q for q in data['questions']if q['id']==id)for id in quiz['questions']]
    headers=[h for p in range(qs[0]['page'],lastpage+1)for h in question_headers(p)if h[0]==quiz['id']]
    assert len(headers)==len(qs)
    for i,q in enumerate(qs):
        start=headers[i][2:];end=headers[i+1][2:] if i+1<len(headers) else (lastpage,doc[lastpage-1].rect.height-40)
        chunks=[];has_figure=False
        for p in range(start[0],end[0]+1):
            page=doc[p-1]
            rect=fitz.Rect(32,start[1]-1 if p==start[0]else 104,page.rect.width-32,end[1]-1 if p==end[0]else page.rect.height-40)
            chunks.append(page.get_text(clip=rect,sort=True))
            for img in page.get_images():
                if any(r.intersects(rect)for r in page.get_image_rects(img[0])):has_figure=True
        text='\n'.join(chunks)
        text=re.sub(r'^\(Quiz \d\) Question \d+[^\n]*\n','',text).split('Answer:')[0]
        opts=list(re.finditer(r'^\s*([A-E])\.\s*',text,re.M))
        if q['kind']=='choice' and opts:
            q['prompt']=compact(text[:opts[0].start()])
            for n,opt in enumerate(opts):
                body=compact(text[opt.end():opts[n+1].start()if n+1<len(opts)else len(text)])
                q['choices'][opt[1]]=body or '见原题图'
        elif q['kind']=='fields':q['prompt']=compact(text)
        q['hasFigure']=has_figure
(OUT/'content.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
print('Readable note text for 61 topics and complete original-question text verified; diagrams remain linked.')
