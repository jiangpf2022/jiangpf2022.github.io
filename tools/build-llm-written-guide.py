"""Build knowledge-first written units and content-matched Quiz placements."""
from pathlib import Path
import json,runpy,hashlib
ROOT=Path(__file__).resolve().parents[1];DEST=ROOT/'blog-src/source/review/llm'
read=lambda f:json.loads((DEST/f).read_text())
auth=runpy.run_path(str(ROOT/'tools/llm-written-guide-authoring.py'))
base,course,practice,cat=map(read,['content.json','course-update.json','exam-practice.json','sentence-evidence.json'])
all_questions={q['id']:q for q in base['questions']+read('drill-additions.json')['questions']+course['questions']+practice['questions']}
sentences={**cat['sentences'],**{p['id']:{'topic':p['topic'],'text':p['text']} for p in course['principles']+practice['principles']}}
maps={**cat['questions'],**{q['id']:{'sentences':q['evidence'],'parts':q.get('partEvidence',{})} for q in course['questions']+practice['questions']}}
bank={'version':1,'units':[],'questions':[],'principles':[],'quizScopes':[],'lessonQuizzes':[]}
REFS={
 'bias':'hw-breakthrough-1-01@0','variance':'hw-breakthrough-1-01@2','r2':'#c32e2d5da5179f72',
 'backprop':'@current-backprop','training-update':'#ee10e22f0f6de4fb','clip':'hw-breakthrough-1-05@1','batch':'hw-breakthrough-2-01@1','momentum':'@current-momentum',
 'cost':'hw-breakthrough-1-02@1','scale':'hw-breakthrough-1-02@2','ring':'#58881077604a0146','timing-controls':'hw-breakthrough-2-02@2',
 'sync':'hw-breakthrough-1-03@0','ksync':'hw-breakthrough-1-03@1','batch-sync':'hw-breakthrough-1-03@2','stale':'hw-breakthrough-1-04@0',
 'pipe':'hw-breakthrough-2-01@0','pipeline-memory':'hw-breakthrough-2-01@2',
 'attention':'#41df2b9ab6a2c132','mask':'#d6ed15d79c553d2d','mask-renormalize':'#7ab3d65babf56a3a','attention-memory':'#9d6707622a02e675','head-width':'hw-exam-2-mc-05','attention-scale':'#3367c86f94fc50dd','softmax-shift':'#568845af0f59dd8d',
 'temperature':'#95c4ab4941f433cf','contrastive':'hw-breakthrough-2-03@0+hw-breakthrough-2-03@1','sequence-prob':'#6c932f7aa037f7ff','decode-correctness':'#25048376171053ab','token-alignment':'hw-exam-2-mc-09',
 'ablation':'hw-breakthrough-1-06@1','prompt-holdout':'#43323de49dffe7d7','acceptable-cost':'#5d303b424d0c3d91',
 'nsw':'#29bab8c5f3a67f9f','graph-greedy':'#5e74778947f45f55','recall':'hw-breakthrough-2-06@0','ann-amortize':'hw-breakthrough-2-06@1','rrf':'#827d125cec0acdab','retrieval-filter':'#0ee8cc6ef56e0021','rag-evaluation':'#94165d73f2400a9b',
 'rouge':'#0ce5dd3f9c8538bc','lcs':'#45fb0fbecc9c1208','lsum':'hw-breakthrough-3-02@0+hw-breakthrough-3-02@1','metric-limits':'#51c8627b9eae74c4','metric-averaging':'#16dea586b4625423','rouge-tests':'hw-breakthrough-3-01@2',
 'compute':'hw-breakthrough-3-03@0','gopher':'hw-breakthrough-3-04@2','compute-units':'#c5c4c3920179ad71','compute-limits':'#dfcde18edd8a2b67',
 'quantize':'hw-breakthrough-3-05@0+hw-breakthrough-3-05@1','dtype':'#dac3f265d6e6e8c3','zero':'#9bc32367c746d24c','ppl':'hw-breakthrough-3-06@0','quantize-calibration':'hw-3-p3-a2b','quantize-metadata':'hw-3-p3-a2c','quantize-evaluation':'hw-3-p3-a2c','memory-peak':'#debdddb5e6eeff84',
 'lora-count':'#a55fcd9150c37bba','lora-shape':'hw-breakthrough-4-02@1','lora-init':'#18176ddff69baf02','finetune-control':'hw-breakthrough-4-02@2','lora-memory':'#09538c2a24657571','rank-tradeoff':'hw-breakthrough-4-03@1',
 'ppo':'#97583624808926c0','ppo-reference':'#e560c1d96a143f7c','kl':'#a6dbee954663f0a6','grpo':'#c8400f108e912381','grpo-degenerate':'#a82ba4a45ee296d4',
 'dpo':'hw-breakthrough-5-01@0','adapter-reference':'hw-breakthrough-5-01@1','dpo-pairs':'hw-5-p1-a2','dpo-evaluation':'hw-breakthrough-5-02@2',
 'kv':'#49a572091fd87532','pages':'#ba6c9c3373b91980','prefix':'#e407d04eef39dfca','kv-growth':'#4447b7049629f4fc','radix-eviction':'@current-radix-eviction',
 'output-throughput':'hw-breakthrough-5-03@0','tpot':'hw-breakthrough-5-03@1','tail':'hw-breakthrough-5-04@0','batching':'@continuous-batching',
 'tool-cycle':'#740349e0c3a43fcd','temperature-units':'hw-breakthrough-4-04@1','tool-stages':'#9d3305a9a06fcc65',
 'agent-state':'hw-breakthrough-4-05@0','agent-verification':'hw-breakthrough-4-05@2','reflection':'hw-breakthrough-4-06@2',
 'mcp-session':'hw-breakthrough-5-05@1','mcp-stdio':'hw-5-p3-a2','mcp-path':'hw-5-p3-a8','mcp-timing':'hw-breakthrough-5-06@0','mcp-result':'hw-5-p3-b3','mcp-tests':'hw-breakthrough-5-05@2'
}
# Locate exact authored course mechanisms; fail if their text changes unexpectedly.
lookups={
 'current-backprop':'Backpropagation applies the chain rule in reverse:',
 'current-momentum':'Under v_new=mu*v+gradient(w)',
 'current-radix-eviction':'Cache-aware request ordering can prioritize',
 'continuous-batching':'Continuous batching'
}
for name,prefix in lookups.items():
 candidates=[sid for sid,s in sentences.items() if s['text'].startswith(prefix)]
 assert candidates,(name,prefix)
 REFS['@'+name]=['#'+candidates[0]]
NEW={
 'batch-mean':(5,'When accumulated microbatches contain different example counts n_j and provide mean gradients g_j at the same weights, the combined example-mean gradient is sum(n_j*g_j)/sum(n_j); an unweighted mean of microbatch means can overweight a short final batch.','累积微批的样本数 n_j 不同时，若各自提供同一权重下的平均梯度 g_j，整体样本均值梯度为 sum(n_j*g_j)/sum(n_j)；直接平均各微批均值可能使尾批权重过大。'),
 'pipeline-dependency':(6,'For ordered forward microbatches with stage durations t_s and no transfer time, finish(i,s)=max(finish(i,s-1),finish(i-1,s))+t_s, using zero for missing predecessors; unequal stage times require this dependency calculation rather than an average-stage substitution.','有序前向微批在 stage 耗时 t_s、无传输时间时，finish(i,s)=max(finish(i,s-1),finish(i-1,s))+t_s，缺失前驱记零；stage 不等时要按依赖计算，不能代入平均耗时。'),
 'paired-evaluation':(45,'On the same n evaluated items, the paired accuracy change equals (new-only correct minus baseline-only correct)/n; report regressions as well as improvements and quantify uncertainty with a method suited to the paired observations.','同一批 n 道评价题的配对准确率变化为（仅新方法正确数−仅基线正确数）/n；既报告改善也报告退步，并用适合配对观测的方法量化不确定性。'),
 'lifecycle':(30,'Under a declared linear request-cost model, lifecycle cost is training_cost+Q*per_request_cost; solve cost equality for the break-even workload only after confirming comparable quality, latency and capacity constraints.','在线性请求成本假设下，生命周期成本为 training_cost+Q*per_request_cost；只有质量、延迟和容量约束可比较时，才应通过成本相等式求盈亏平衡工作量。'),
 'quantiles':(48,'For n sorted request latencies and the nearest-rank convention, percentile p uses element ceil(p*n), with p expressed between zero and one; finite tested samples do not establish an exact unmeasured load threshold.','将 n 个请求延迟排序后，nearest-rank 约定下分位点 p 取第 ceil(p*n) 项，p 用零到一表示；有限已测样本不能确定未测负载的精确阈值。'),
 'agent-dependencies':(58,'Independent evidence-producing tasks may overlap, but synthesis must await all required validated inputs; with ideal concurrency its start time is the maximum predecessor completion time, and sequential downstream stages add to that critical path.','独立的证据任务可重叠执行，但综合步骤必须等到全部必需输入验证完成；理想并行时，其开始时间为前驱完成时间的最大值，后续串行阶段继续加在关键路径上。')}
for alias,(topic,en,zh) in NEW.items():
 sid='written-'+hashlib.sha256(en.encode()).hexdigest()[:16]
 bank['principles'].append(dict(id=sid,topic=topic,text=en,translation=zh));sentences[sid]={'topic':topic,'text':en};REFS[alias]='#'+sid
def refs(key):
 if '+' in key:return list(dict.fromkeys(s for k in key.split('+') for s in refs(k)))
 if key.startswith('#'):
  assert key[1:] in sentences,key
  return [key[1:]]
 if key in REFS:
  v=REFS[key]
  return list(dict.fromkeys(s for r in (v if isinstance(v,list) else [v]) for s in refs(r)))
 if '@' in key and not key.startswith('@'):
  q,p=key.split('@');return maps[q]['parts'][p]
 assert key in maps,key
 return maps[key]['sentences']
for u in auth['UNITS']:
 u=dict(u);u['title']=f'{u["number"]:02d} · {u["title"]}';u['questions']=list(u.pop('oldQuestions'));u['core']=list(dict.fromkeys(s for k in u['core'] for s in refs(k)))
 for n,item in enumerate([q for q in auth['QUESTIONS'] if q['unit']==u['id']],1):
  qid=f'written-knowledge-{u["number"]:02d}-{n:02d}';parts=[dict(id='abc'[i],prompt=p,solution=a,points=2) for i,(p,a,_) in enumerate(item['parts'])]
  partEvidence={str(i):refs(k) for i,(_,_,k) in enumerate(item['parts'])};evidence=list(dict.fromkeys(s for ids in partEvidence.values() for s in ids));topic=sentences[evidence[0]]['topic'];t=base['topics'][topic-1]
  bank['questions'].append(dict(id=qid,kind='written',group='written-breakthrough',origin='written-knowledge',label=f'Knowledge {u["number"]:02d} · {item["title"]}',prompt=item['context'],context=item['context'],subparts=parts,points=6,topic=topic,topicIds=list(dict.fromkeys(sentences[s]['topic'] for s in evidence)),lesson=t['lesson'],source='review.pdf',page=t['page'],images=[],evidence=evidence,partEvidence=partEvidence,rationale='Compare each part with its reference reasoning, arithmetic, units and assumptions, then assess the parts separately.'))
  u['questions'].append(qid)
 bank['units'].append(u)
# Per-question lecture placement follows the existing audited topic mapping and
# actual uploaded lecture decks, not the differently ordered syllabus schedule.
anchors={1:2,2:4,3:5,4:8,5:10}
for quiz in base['quizzes']:
 qs=[all_questions[id] for id in quiz['questions']];lessons=sorted(set(q['lesson'] for q in qs));primary=[l for l in lessons if l<=10]
 label='Lec '+', '.join(str(l) for l in primary)+(' + containers/cloud supplement' if 11 in lessons else '')
 bank['quizScopes'].append(dict(id=quiz['id'],afterLesson=anchors[quiz['id']],lessons=lessons,label=label,basis='Matched from the supplied Quiz questions to the uploaded lecture topics; not an official range announcement.',counts={str(l):sum(q['lesson']==l for q in qs) for l in lessons}))
 for lesson in lessons:
  bank['lessonQuizzes'].append(dict(id=100+lesson*10+quiz['id'],quiz=quiz['id'],lesson=lesson,title=f'Quiz {quiz["id"]} · '+('Containers/cloud supplement' if lesson==11 else f'Lecture {lesson} questions'),questions=[q['id'] for q in qs if q['lesson']==lesson]))
assert len(bank['questions'])==60
assert len(set(q for u in bank['units'] for q in u['questions']))==90
assert len([q for g in bank['lessonQuizzes'] for q in g['questions']])==122
(DEST/'written-guide.json').write_text(json.dumps(bank,ensure_ascii=False,indent=2)+'\n')
print('Built20 bilingual answer guides,60 new/90 focused written problems,6 integrated principles and122 content-matched Quiz placements.')
