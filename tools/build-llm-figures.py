"""Render selected user-supplied lecture pages and extract original PPTX artwork."""
import io,json,zipfile,xml.etree.ElementTree as ET
from pathlib import Path
import pymupdf as fitz
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];B=ROOT/'blog-src/source/review/llm';OUT=B/'figures';OUT.mkdir(exist_ok=True)
rows=[];docs={};deck=zipfile.ZipFile(B/'lectures/l03.pptx');ns={'a':'http://schemas.openxmlformats.org/drawingml/2006/main','r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
for line in (ROOT/'tools/llm-figure-selections.txt').read_text().splitlines():
 if not line or line.startswith('#'):continue
 tid,l,p,title,caption=line.split('|',4);tid,l,p=map(int,(tid,l,p));suffix='';existing=sum(r['topic']==tid and r.get('page')==p for r in rows)
 if existing:suffix=f'-{existing+1}'
 path=OUT/f'l{l:02}-p{p:03}{suffix}.jpg'
 if l==3:
  rels={r.attrib['Id']:r.attrib['Target'] for r in ET.fromstring(deck.read(f'ppt/slides/_rels/slide{p}.xml.rels'))};slide=ET.fromstring(deck.read(f'ppt/slides/slide{p}.xml'));images=[]
  for node in slide.findall('.//a:blip',ns):
   target=rels.get(node.attrib.get('{'+ns['r']+'}embed',''),'')
   if not target.startswith('../media/'):continue
   try:
    im=Image.open(io.BytesIO(deck.read('ppt/'+target.removeprefix('../')))).convert('RGB');images.append((im.width*im.height,im))
   except (OSError,KeyError):pass
  assert images,(tid,p)
  # Slide 110 contains two separately embedded chain diagrams.
  images.sort(key=lambda x:x[0],reverse=True);im=images[existing][1];im.thumbnail((1800,2000));im.save(path,quality=94,optimize=True)
 else:
  if l not in docs:docs[l]=fitz.open(B/f'lectures/l{l:02}.pdf')
  page=docs[l][p-1];scale=1800/page.rect.width;pix=page.get_pixmap(matrix=fitz.Matrix(scale,scale),alpha=False);im=Image.frombytes('RGB',[pix.width,pix.height],pix.samples);im.save(path,quality=91,optimize=True)
 if (l,p)==(8,28):caption='The example has LCS length 2, candidate length 5 and reference length 4: precision=2/5, recall=2/4 and F1=4/9≈0.444. The slide’s printed F1 value 0.2 is an arithmetic error; use the corrected calculation here.'
 rows.append(dict(topic=tid,lesson=l,page=p,path='figures/'+path.name,title=title,caption=caption,alt=f'{title}. Lecture {l}, page {p}.',source=f'Supplied Lecture {l} · '+('slide' if l==3 else 'PDF page')+f' {p}',width=im.width,height=im.height))
(B/'figures.json').write_text(json.dumps({'version':1,'figures':rows},ensure_ascii=False,indent=2)+'\n')
print(len(rows),'figures across',len({r['topic'] for r in rows}),'topics;',round(sum(p.stat().st_size for p in OUT.glob('*.jpg'))/1e6,1),'MB')
