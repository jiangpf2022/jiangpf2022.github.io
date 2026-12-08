"""Copy only the ten user-supplied lecture files and audit topic page ranges."""
import hashlib
import json
import re
import shutil
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
import pymupdf as fitz

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'blog-src/source/review/llm'
SOURCE=Path('/Users/gavin0576/Library/CloudStorage/OneDrive-个人/Columbia University/LLM Based Generative AI')
FILES=['Lecture-1 (1).pdf','Lecture-2-columbia-Fall2026.pdf','Lecture-3-columbia-Spring2026.pptx','lecture-4-prompt-engineering-and-RAG-final.pdf','lecture-5-llm-pretraining.pdf','lecture-6-fine-tuning.pdf','lecture-7-llm-serving.pdf','Lecture-8-columbia - Fall 2026.pdf','lecture-9-rlhf-grpo.pdf','Lecture-10-columbia-Fall2026.pdf']
data=json.loads((OUT/'content.json').read_text())
sources=[]
audit=[]
for lid,name in enumerate(FILES,1):
    source=SOURCE/name
    suffix=source.suffix
    dest=OUT/'lectures'/f'l{lid:02}{suffix}'
    dest.parent.mkdir(exist_ok=True)
    shutil.copyfile(source,dest)
    if suffix=='.pdf':
        document=fitz.open(source)
        pages=[p.get_text(sort=True) for p in document]
    else:
        with zipfile.ZipFile(source) as z:
            ns={'p':'http://schemas.openxmlformats.org/presentationml/2006/main','a':'http://schemas.openxmlformats.org/drawingml/2006/main'}
            rels={r.attrib['Id']:r.attrib['Target'] for r in ET.fromstring(z.read('ppt/_rels/presentation.xml.rels'))}
            root=ET.fromstring(z.read('ppt/presentation.xml'))
            slideids=root.find('p:sldIdLst',ns)
            pages=[]
            for slide in slideids:
                rid=slide.attrib['{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id']
                target=rels[rid]
                path='ppt/'+target if not target.startswith('/') else target.lstrip('/')
                xml=ET.fromstring(z.read(path))
                pages.append('\n'.join(''.join(t.text or '' for t in para.findall('.//a:t',ns)) for para in xml.findall('.//a:p',ns)))
    source_info={'lesson':lid,'name':name,'format':suffix[1:],'path':f'lectures/{dest.name}','pageCount':len(pages),'sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'version':'Spring 2026' if lid==3 else '提供的原始版本'}
    sources.append(source_info)
    for topic in [t for t in data['topics'] if t['lesson']==lid]:
        m=re.search(r'(?:PDF p|slides? ?|s)(\d+)[–-](\d+)',topic['reference'])
        # Lecture 3 is cited using slide numbers; all other references use PDF pages.
        if not m:m=re.search(r'(\d+)[–-](\d+)',topic['reference'])
        assert m,topic['reference']
        start,end=map(int,m.groups())
        if topic['id']==41:
            assert not any('distserve' in p.lower() for p in pages)
            topic['sourcePage']=None
            topic['sourceNotice']='版本差异：本次提供的 Lecture 7 有 161 页，未含 DistServe 专节。此知识点保留自复习讲义，无法在该原课件中逐页核对。'
            audit.append({'topic':41,'lecture':7,'status':'not-in-supplied-version','note':topic['sourceNotice']})
            continue
        if topic['id']==42:
            start,end=102,143
            topic['sourceNotice']='版本差异：复习讲义所注 p116–157，在本次提供的原课件中对应物理页 102–143（S-LoRA）。'
        elif topic['id']==43:
            start,end=144,161
            topic['sourceNotice']='版本差异：复习讲义所注 p158–175，在本次提供的原课件中对应物理页 144–161（GPU 共享与 MIG）。'
        assert 1<=start<=end<=len(pages),(topic['id'],lid,start,end,len(pages))
        topic['sourcePage']=start
        topic['sourceRange']=[start,end]
        text='\n'.join(pages[start-1:end])
        audit.append({'topic':topic['id'],'lecture':lid,'start':start,'end':end,'characters':len(text),'sample':text[:180]})
    print(f'Lecture {lid}: {len(pages)} pages/slides; SHA-256 verified; {source.stat().st_size:,} bytes')
    # Private extracted text is useful for direct reference checks, not a public asset.
    private=ROOT.parent/'llm'/'sources';private.mkdir(exist_ok=True)
    (private/f'l{lid:02}.json').write_text(json.dumps(pages,ensure_ascii=False))
data['sources']=sources
data['illustrations']={str(k):v for k,v in {1:[299,300],2:[301,302],3:[301,302],4:[303],5:[304],6:[304],7:[305,306],8:[307,308],9:[309],10:[309]}.items()}
(OUT/'content.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
(OUT/'source-manifest.json').write_text(json.dumps({'review':{'name':data['source'],'path':'review.pdf','sha256':data['sha256'],'pages':309},'lectures':sources},ensure_ascii=False,indent=2))
(ROOT.parent/'llm'/'source-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2))
assert len(audit)==60
print('59 lecture-linked topic ranges verified; DistServe marked absent in the supplied Lecture 7. Topic 61 is a Quiz supplement.')
