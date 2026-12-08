"""Source-deck coverage metadata for the supplied first ten LLM lectures."""
import json
from pathlib import Path
B=Path(__file__).resolve().parents[1]/'blog-src/source/review'
llm=json.loads((B/'llm/content.json').read_text());evidence=json.loads((B/'llm/sentence-evidence.json').read_text())
lectures=[]
for s in llm['sources']:
 ts=[t for t in llm['topics'] if t['lesson']==s['lesson']]
 covered={p for t in ts if t.get('sourceRange') for p in range(t['sourceRange'][0],t['sourceRange'][1]+1)}
 assert covered==set(range(1,s['pageCount']+1)),s['lesson']
 lectures.append({**s,'title':llm['lessons'][s['lesson']-1]['title'],'topics':[{'id':t['id'],'title':t['title'],'sourceRange':t.get('sourceRange'),'detailCount':len(evidence['topics'][str(t['id'])]['detailed'])} for t in ts]})
coverage={'checkedAt':'2026-12-08','totalPages':sum(s['pageCount'] for s in llm['sources']),'lectures':lectures,'notices':['Lecture 3 使用你上传的 Spring 2026 文件；课件内部标题与文件名有版本差异，页码按实际文件的 113 张幻灯片计算，开头的 BERT 回顾也保留在原文件中。','Lecture 7 上传版本包含 batching、FlashAttention、KV/PagedAttention、SGLang、S-LoRA 和 GPU sharing；DistServe 是复习讲义的补充，未把它冒称为该版本课件内容。','容器与 Kubernetes 是 Quiz 补充；L1 议程提及的后续语音、视觉、多智能体等主题，未上传完整后续课件，不能视为已有完整章节。']}
(B/'llm/coverage.json').write_text(json.dumps(coverage,ensure_ascii=False,indent=2)+'\n')
print('LLM: 10 decks,',coverage['totalPages'],'pages/slides')
