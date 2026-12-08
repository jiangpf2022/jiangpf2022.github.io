"""Compile a static, auditable answer-to-sentence index. No runtime text generation.

Original PDF data is retained. Corrections and explanation additions live in the
compiled reading layer; imports and all pre-existing question IDs stay intact.
"""
import collections,hashlib,itertools,json,math,re,functools
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'blog-src/source/review'
AUDIT=ROOT/'docs/sentence-evidence-audit.json'
compact=lambda x:re.sub(r'\s+',' ',str(x)).strip()
def sentences(text):
    text=compact(text)
    text=re.sub(r'^(\d+)\.\s+',r'\1__NUMBER_DOT__ ',text)
    return [x.replace('__NUMBER_DOT__','.').strip() for x in re.split(r'(?<=[。!?])\s*|(?<=[.])\s+(?=[A-Z(])',text) if x.strip()]
def clauses(text):
    # A semicolon separates independently highlightable propositions, not whole chapters.
    return [x.strip() for x in re.split(r'[；;]\s*',text) if x.strip()]

# Correct damaged PDF text extraction while retaining the supplied PDF unchanged.
FIX={
 (3,0):'线性回归用 MSE = (1/n) Σᵢ(yᵢ−ŷᵢ)² 衡量均方误差；R² = 1 − RSS/TSS，其中 RSS 为残差平方和，TSS 为相对样本均值的总平方和。',
 (4,1):'Accuracy = (TP+TN)/(TP+TN+FP+FN)；Precision = TP/(TP+FP)；Recall = TP/(TP+FN)；Specificity = TN/(TN+FP)；F1 = 2TP/(2TP+FP+FN)；Balanced accuracy = (Recall+Specificity)/2。',
 (8,1):'Ring AllReduce 包含 reduce-scatter 和 all-gather，各有 P−1 步；每个 worker 的通信量约为 2N(P−1)/P 个元素；中心 parameter server 的 reducer 收发瓶颈约为 2N(P−1) 个元素。',
 (8,2):'固定每卡 batch 时，scaling efficiency = t₁/tₚ；吞吐量 = global batch / iteration time；speedup = P × efficiency。',
 (8,3):'2D torus 用横向与纵向环组织通信。',
 (8,5):'同一数据集 D 个样本、P 卡、每卡 batch 为 b 且可整除时，steps per epoch = D/(Pb)；epoch time = steps per epoch × step time。',
 (26,0):'Hybrid retrieval 合并词法与 dense 候选并去重；RRF(d) = Σᵢ 1/(k+rankᵢ(d))，文档缺席某榜单时该榜单贡献为零。',
 (26,1):'重排只调整已召回候选；cross-encoder 联合编码 query-document，计算较贵；bi-encoder 可预计算文档向量。',
 (30,0):'1 PFLOP/s-day = 10¹⁵ × 86,400 FLOPs = 8.64 × 10¹⁹ FLOPs。',
 (35,0):'LoRA 冻结基座 W₀，学习低秩增量 ΔW = (α/r)BA。',
 (45,0):'ROUGE-1/2 按 unigram/bigram 的 multiset 重叠计数 m；Precision = m/n_generated；Recall = m/n_reference；F1 = 2m/(n_generated+n_reference)；ROUGE-L 用保序但允许跳词的 LCS 代替重叠计数。',
 (45,1):'ROUGE 重叠不能可靠判断语义、事实正确性或释义；latency、throughput、成本等系统指标也不能替代任务质量。',
 (46,1):'r-align(h→s) = maxⱼ [(1+cos(h,sⱼ))/2]；self-consistency = 1 − max(推理步骤之间的矛盾概率)；source-consistency = 1 − max(推理与源文本之间的矛盾概率)。',
 (50,3):'n 个互不相同且严格排序的回答产生 n(n−1)/2 个 chosen/rejected 偏好对，每个无序组合只计一次。',
 (51,0):'PPO 从 rollout old policy 采样并计算奖励和 advantage；likelihood ratio r = π_current(a|s)/π_old(a|s)。',
}

# Explicit source-sentence references for all 183 original LLM core questions.
CORE={
1:[1,2,5],2:[3,1,2],3:[0,1,3],4:[1,1,2],5:[0,1,2],6:[0,1,0],7:[3,0,7],8:[7,2,2],9:[0,1,2],10:[0,1,2],11:[1,3,9],12:[1,0,2],13:[3,1,4],14:[2,3,2],15:[0,0,3],16:[0,1,2],17:[1,2,6],18:[1,0,2],19:[2,2,1],20:[4,0,2],21:[0,2,1],22:[0,1,3],23:[3,1,0],24:[3,0,1],25:[3,6,1],26:[4,0,1],27:[1,1,0],28:[0,1,0],29:[1,1,2],30:[0,1,3],31:[0,0,4],32:[0,1,1],33:[0,1,2],34:[2,0,2],35:[1,0,1],36:[0,2,None],37:[1,0,1],38:[1,4,1],39:[4,1,2],40:[3,1,1],41:[0,3,4],42:[0,1,3],43:[0,1,0],44:[3,1,4],45:[0,0,6],46:[1,1,2],47:[1,1,5],48:[0,1,3],49:[0,1,1],50:[3,6,1],51:[6,None,7],52:[0,1,4],53:[0,0,1],54:[0,None,1],55:[0,1,3],56:[0,1,1],57:[3,0,None],58:[0,0,4],59:[1,0,2],60:[0,1,2],61:[5,4,1]}
EXTRA_CORE={
 'core-21-3':'Prompt iteration 需要明确的停止准则，例如独立验证达到目标、预算用尽或连续修改不再改善；不能无界迭代或直接按测试集反复调优。',
 'quiz-5-21':'Function calling 先由应用声明工具，模型生成函数与参数，应用验证并执行后回传结果，模型依据结果组织最终回答。',
 'core-18-2':'Persona 提示规定回答的角色、风格、视角及任务行为，不会自动更新模型参数。',
 'core-19-2':'在示例和测试中一致地翻转标签，可检验 in-context task mapping 是否覆盖预训练形成的标签偏好。',
 'core-22-2':'检验 CoT 的效果需固定模型、任务、评价集和解码设置，并与直接回答 baseline 比较。',
 'core-36-3':'m 个、每个 d 维的可训练 input soft-prompt embedding 共含 md 个参数。',
 'core-51-2':'PPO critic/value model 估计给定状态的预期回报，供 baseline 与 advantage 估计使用；它不同于输出偏好分数的 reward model。',
 'core-54-2':'对非恒定 reward group，Aᵢ=(rᵢ−mean(r))/std(r)；标准差为正时，高于组均值的奖励对应正优势。',
 'core-57-3':'Toolformer 候选按 usefulness 筛选；若设定只能保留两个，就在满足阈值的候选中取收益最大的两个。'
}

# Existing minimal principles explicitly reviewed against the new 300-question bank.
# Other items supply genuinely finer-grained facts in their independently authored rationale.
PIN={}
def pins(topic,index,names):
 for name in names.split():PIN[name]=[(topic,index)]
pins(2,3,'drift-isolation rollback-monitoring')
PIN['negative-test-r2']=[(3,0),(3,7)]
pins(3,2,'regularization-selection')
pins(5,3,'partial-last-batch')
pins(5,0,'optimizer-order')
pins(6,0,'parallelism-feasibility')
pins(7,7,'batch-v-worker')
pins(7,3,'staleness-timeline')
pins(9,4,'quality-matched-cost')
pins(9,1,'benchmark-confound')
pins(9,2,'batchnorm-inference')
pins(1,5,'system-v-model-quality')
pins(8,2,'throughput-v-step-time')
pins(10,1,'elmo-directionality')
pins(10,2,'polysemy-evidence contextual-caching')
pins(11,1,'equal-keys-different-values')
pins(11,8,'head-identical-projections')
pins(12,2,'cross-attention-shapes cross-cache-reuse padding-mask-direction')
pins(13,1,'mask-before-softmax')
pins(13,6,'sequence-length-memory')
pins(14,1,'permutation-equivariance')
pins(14,5,'layernorm-axis')
pins(14,2,'tied-embedding-savings vocabulary-logit-axis')
pins(14,3,'ffn-v-attention prenorm-residual')
pins(15,3,'moe-capacity-overflow expert-bottleneck-diagnosis')
PIN['moe-routing-cost']=[(15,0),(15,1),(15,3)]
PIN['moe-shared-attention']=[(15,0),(15,2)]
pins(16,0,'mlm-v-generation architecture-task-match')
pins(11,3,'scale-variance')
pins(17,0,'log-probability-underflow eos-probability conditional-normalization')
pins(17,1,'length-normalization-reversal beam-pruning-irreversibility')
pins(17,2,'temperature-log-odds top-p-boundary sampling-factuality truncation-renormalization')
pins(17,6,'temperature-top-p-interaction')
pins(18,1,'label-mapping-collision')
pins(18,4,'output-contract template-variable-integrity ambiguous-requirement')
pins(18,2,'prompt-v-parameter-intervention')
pins(19,0,'icl-v-sft-evidence')
pins(19,2,'many-shot-controlled-design label-reversal-consistency')
pins(20,4,'react-observation-loop')
pins(20,5,'agent-stop-budget memory-window')
pins(22,1,'cot-faithfulness')
pins(21,3,'specification-conflict')
pins(21,4,'prompt-ablation')
pins(22,0,'clarification-value')
pins(22,3,'demonstration-boundary')
pins(23,3,'json-v-semantics schema-extra-fields constrained-decoding-limit')
pins(26,2,'retrieval-v-generation-localization citation-entailment retrieved-instruction-trust')
pins(26,4,'retrieval-recall-bottleneck')
pins(24,3,'bm25-v-dense')
pins(24,4,'chunk-boundary')
pins(25,7,'hnsw-search-budget ann-ground-truth-metric')
pins(24,1,'unnormalized-dot-product normalized-vector-metric')
pins(26,0,'rrf-missing-document hybrid-complementarity dedup-before-context')
pins(26,3,'rrf-invariance')
pins(26,1,'fusion-v-reranking')
pins(21,1,'prompt-regression-testing')
pins(21,2,'reasoning-v-missing-evidence')
pins(27,1,'objective-data-match')
pins(27,0,'domain-base-selection')
pins(28,7,'mixed-state-memory activation-bottleneck')
pins(28,6,'precision-v-range')
pins(29,1,'zero-stage-components zero2-memory')
pins(29,3,'zero3-transient-peak')
pins(29,0,'ddp-scaling-memory')
pins(30,3,'fixed-compute-reallocation tokens-per-parameter')
PIN['training-time-utilization']=[(30,0),(30,1)]
pins(31,4,'domain-mixture-ablation')
pins(31,1,'domain-benchmark-coverage')
pins(30,0,'budget-hour-conversion')
pins(32,2,'sft-target-masking')
pins(33,3,'forgetting-diagnosis')
pins(34,0,'peft-memory-limit')
pins(35,1,'rectangular-lora-budget selective-module-budget')
pins(35,2,'merged-v-unmerged rank-v-storage-quality')
pins(35,0,'lora-scaling-invariance')
pins(36,2,'softprompt-context-cost')
pins(36,4,'qlora-gradient-path frozen-does-not-mean-no-grad')
pins(28,7,'adapter-total-memory')
pins(33,1,'retention-mitigation-test')
pins(34,3,'peft-deployment-accounting')
pins(37,0,'prefill-decode-resource')
pins(37,1,'continuous-batching-slots')
pins(37,2,'batch-throughput-latency')
pins(38,1,'flash-exactness')
pins(38,4,'flash-complexity-distinction')
pins(38,3,'online-softmax-combine')
pins(39,0,'gqa-kv-count kv-v-weight-quantization')
pins(39,1,'paged-tail-waste')
pins(39,5,'page-size-tradeoff')
pins(39,2,'prefix-copy-on-write')
pins(42,4,'prefix-validity-conditions')
pins(23,3,'fsm-v-semantic-validity')
pins(42,0,'multiadapter-storage')
pins(42,3,'heterogeneous-rank-padding')
pins(42,1,'unified-paging-contention')
pins(43,0,'mig-v-timesharing')
pins(43,1,'slice-peak-feasibility')
pins(41,0,'first-token-accounting')
pins(45,5,'rouge-clipped-counts lcs-v-substring')
pins(45,0,'rouge2-boundary')
pins(45,6,'overlap-factual-counterexample')
pins(46,1,'roscoe-directional-alignment consistency-min-worst')
pins(46,5,'self-v-source-consistency')
pins(46,2,'redundancy-v-contradiction')
pins(47,1,'micro-variable-constraints')
pins(47,5,'one-hard-constraint')
pins(48,3,'tokenizer-rate-comparison')
pins(48,2,'correctness-v-speed')
pins(45,0,'precision-recall-summary')
pins(44,2,'multimetric-model-selection')
pins(49,1,'rl-state-action alignment-v-inference-speed')
pins(50,6,'reward-shift-invariance reward-gap-probability')
pins(50,7,'prompt-level-split')
pins(52,4,'ranking-label-noise reward-hacking-diagnostic')
pins(51,1,'ppo-positive-lower-ratio ppo-negative-upper-ratio')
pins(51,4,'ppo-flat-region ratio-not-hard-bound')
pins(51,7,'old-v-reference off-policy-ratio-zero-case')
pins(52,1,'kl-beta-selection')
pins(53,1,'constitutional-feedback-bias judge-policy-correlation')
pins(54,0,'grpo-numeric-group grpo-relative-v-absolute')
pins(54,7,'grpo-zero-variance process-v-outcome-error')
pins(54,1,'rft-v-grpo')
pins(55,3,'calculator-unit-error')
pins(55,4,'pal-language-program-boundary')
pins(56,0,'talm-iteration-quality')
pins(57,4,'toolformer-text-baseline')
pins(57,3,'toolformer-threshold-selection predictive-utility-v-validity')
pins(58,2,'function-execution-responsibility')
pins(58,4,'schema-v-user-intent tool-error-feedback')
pins(59,1,'ast-keyword-order')
pins(59,3,'structural-v-semantic api-retrieval-failure')
pins(60,0,'simulated-tool-gap')
pins(60,2,'verification-stages multi-hop-trace-integrity')
pins(59,2,'evaluation-partial-credit')

ALIASES=[
 ('r2',r'r[²2]|rsquared'),('mse',r'均方误差|mean squared error'),('rss',r'残差平方和|residual sum'),('tss',r'总平方和|total sum'),
 ('precision',r'精确率|查准率'),('recall',r'召回|查全率'),('specificity',r'特异'),('balancedaccuracy',r'balanced accuracy|平衡准确'),
 ('variance',r'方差|overfit|过拟合'),('bias',r'偏差|underfit|欠拟合'),('sparse',r'稀疏'),('regularization',r'正则'),
 ('tensor',r'张量'),('pipeline',r'流水线'),('dataparallel',r'data.parallel|数据并行'),('gradient',r'梯度'),('batch',r'批次|批量'),
 ('staleness',r'陈旧|版本差|过时'),('sync',r'同步|synchronous'),('async',r'异步|asynchronous'),('throughput',r'吞吐'),('latency',r'延迟'),('cost',r'成本|费用'),
 ('weight',r'权重|weights'),('memory',r'显存|内存'),('activation',r'激活'),('parameter',r'参数|parameters'),('communication',r'通信'),('epoch',r'轮次'),
 ('attention',r'注意力'),('mask',r'掩码|屏蔽'),('causal',r'因果'),('key',r'键'),('value',r'值'),('query',r'查询'),('position',r'位置'),
 ('token',r'词元|tokens'),('vocabulary',r'词表'),('hidden',r'隐藏'),('embedding',r'嵌入|词向量'),('context',r'上下文'),('prefix',r'前缀'),
 ('decode',r'解码'),('sample',r'采样'),('temperature',r'温度'),('probability',r'概率|probabilities'),('rank',r'排名|秩'),('sequence',r'序列'),
 ('retrieval',r'检索|召回'),('evidence',r'证据'),('candidate',r'候选'),('contradiction',r'矛盾'),('consistency',r'一致性'),('precision',r'精度'),
 ('source',r'源文本|源句'),('reference',r'参考'),('reward',r'奖励'),('advantage',r'优势'),('critic',r'价值模型|value model'),('policy',r'策略'),
 ('strict',r'严格'),('normalization',r'归一化|正规化|范式'),('lossless',r'无损'),('closure',r'闭包'),('dependency',r'依赖|dependencies'),('preserve',r'保持|preservation'),
 ('null',r'空值'),('distinct',r'去重|唯一'),('outer',r'外连接'),('count',r'计数'),('lock',r'锁'),('commit',r'提交'),('abort',r'回滚|中止'),('recovery',r'恢复'),
 ('optimizer',r'优化器'),('schema',r'模式|结构'),('training',r'训练'),('evaluation',r'评估|评价|验证'),('semantic',r'语义'),('format',r'格式'),('fact',r'事实'),
 ('tool',r'工具'),('call',r'调用'),('argument',r'参数类型|实参'),('execute',r'执行'),('freeze',r'冻结'),('quantization',r'量化'),('instruction',r'指令'),('prompt',r'提示'),
]
STOP=set('a an the of to and or in for from with is are be by on as at that this it its their which what how why can may has have not only all each any same more than per one two three true false should must do does been also when after before then into given using use'.split())
@functools.lru_cache(maxsize=20000)
def tokens(text):
    text=compact(text).lower();text=re.sub(r'(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])','',text)
    for canon,pattern in ALIASES:text=re.sub(pattern,' '+canon+' ',text,flags=re.I)
    words=set(re.findall(r'[a-z][a-z0-9_]*',text))-STOP
    for seq in re.findall(r'[\u4e00-\u9fff]+',text):words.update(seq[i:i+2] for i in range(len(seq)-1))
    return words
def score(query,text):
    a,b=tokens(query),tokens(text)
    if not a or not b:return 0
    common=a&b
    return len(common)/math.sqrt(len(a)*len(b))

class Catalog:
 def __init__(self,course,data):
    self.course=course;self.data=data;self.sentences={};self.topics={};self.original={};self.question_map={};self.part_maps={};self.decisions=[]
    for t in data['topics']:
      tid=str(t['id']);topic={'title':t['title'],'blocks':[],'additions':[],'detailed':[]};self.topics[tid]=topic
      ps=t.get('notesText') or t['notes'].split('\n\n');original_index=0
      for p in ps:
       for sentence in sentences(p):
        idx=original_index;original_index+=1
        sentence=FIX.get((int(tid),idx),sentence) if course=='llm' else sentence
        # Keep SQL/table formatting when it is an actual preformatted block.
        ispre=bool(course=='database' and '\n' in p and re.search(r'\S {4,}\S',p))
        parts=[sentence] if ispre else clauses(sentence)
        ids=[self.add(t['id'],s,'summary') for s in parts]
        self.original[(tid,idx)]=ids
        if len(topic['blocks'])<=ps.index(p):topic['blocks'].append({'kind':'pre' if ispre else 'prose','sentences':[]})
        topic['blocks'][-1]['sentences'].extend(ids)
 def add(self,topic,text,origin,source=None):
    text=compact(text);sid=hashlib.sha256((str(topic)+'|'+text).encode()).hexdigest()[:16]
    if sid not in self.sentences:self.sentences[sid]={'topic':topic,'text':text,'origin':origin,**({'sourceQuestion':source} if source else {})}
    if origin=='course-expansion' and sid not in self.topics[str(topic)]['detailed']:self.topics[str(topic)]['detailed'].append(sid)
    if origin=='audit-addition' and sid not in self.topics[str(topic)]['additions']:self.topics[str(topic)]['additions'].append(sid)
    return sid
 def choose(self,ids,query,answer=''):
    ids=list(dict.fromkeys(ids));useful=[id for id in ids if len(self.sentences[id]['text'])>10 and not re.fullmatch(r'例题与辨析。?',self.sentences[id]['text'])];ids=useful or ids;return max(ids,key=lambda id:(3*score(answer,self.sentences[id]['text'])+score(query,self.sentences[id]['text']),-len(self.sentences[id]['text']))) if ids else None
 def pin(self,refs,query):
    return list(dict.fromkeys(self.choose(self.original[(str(t),i)],query) for t,i in refs))
 def all(self,topics):return [id for id,s in self.sentences.items() if str(s['topic']) in set(map(str,topics)) ]
 def bind(self,key,ids,basis):
    ids=list(dict.fromkeys(x for x in ids if x));assert ids,key
    self.question_map[key]={'sentences':ids,'basis':basis}
 def supplement(self,key,topic,text,requirements):
    candidates=[s for s in sentences(text) if len(s)>22 and not re.match(r'^(?:\d+\.\s*)?[A-E][.、]\s*$',s)]
    if not candidates:candidates=[compact(text)]
    chosen=[]
    # Each independent correct conclusion is a requirement. Select an exact smallest
    # cover among these source-supported explanatory sentences; no whole-topic coloring.
    requirements=requirements or [text]
    scores=[[score(r,s) for s in candidates] for r in requirements]
    coverage=[]
    for j,s in enumerate(candidates):coverage.append({i for i,row in enumerate(scores) if row[j]>=max(row)*.88 and row[j]>0})
    wanted=set(range(len(requirements)))
    for size in range(1,len(candidates)+1):
      valid=[combo for combo in itertools.combinations(range(len(candidates)),size) if set().union(*(coverage[i] for i in combo))>=wanted]
      if valid:chosen=min(valid,key=lambda c:sum(len(candidates[i]) for i in c));break
    if not chosen:chosen=[max(range(len(candidates)),key=lambda j:sum(row[j] for row in scores))]
    ids=[self.add(topic,candidates[i],'audit-addition',key) for i in chosen]
    return ids
 def write(self):
    # Translate only after the source-language audit has resolved every stable anchor.
    # Sentence IDs stay unchanged so existing mistake histories keep their targets.
    english=json.loads((ROOT/'tools/review-note-english.json').read_text())
    introductions=json.loads((ROOT/'tools/llm-topic-introductions.json').read_text()) if self.course=='llm' else {}
    figures=json.loads((BASE/'llm/figures.json').read_text())['figures'] if self.course=='llm' else []
    for sid,s in self.sentences.items():
     if sid in english:s['text']=english[sid]
     if self.course=='llm':s['text']=s['text'].replace('。','.').replace('；','; ')
     if self.course=='llm' or s['origin']!='summary':
      assert not re.search(r'[\u4e00-\u9fff]',s['text']),('Untranslated reading sentence',sid,s['text'])
    aliases=json.loads((ROOT/'tools/llm-equivalent-sentences.json').read_text()) if self.course=='llm' else {}
    for old,new in aliases.items():
     assert self.sentences[old]['topic']==self.sentences[new]['topic']
    for q in self.question_map.values():
     q['sentences']=list(dict.fromkeys(aliases.get(s,s) for s in q['sentences']))
     if 'parts' in q:q['parts']={p:list(dict.fromkeys(aliases.get(s,s) for s in ss)) for p,ss in q['parts'].items()}
    for t in self.topics.values():
     for b in t['blocks']:b['sentences']=[aliases.get(s,s) for s in b['sentences']]
     for field in ['detailed','additions']:t[field]=list(dict.fromkeys(aliases.get(s,s) for s in t[field]))
    used={sid for q in self.question_map.values() for sid in q['sentences']}
    for tid,t in self.topics.items():
     # Integrate explanatory facts beside their closest source paragraph. Every
     # independently highlightable sentence appears once in the reading body.
     blocks=[];seen=set()
     for b in t['blocks']:
      ids=[]
      for sid in b['sentences']:
       if sid in seen:continue
       if self.sentences[sid]['text']=='Worked example.' and sid not in used:continue
       seen.add(sid);ids.append(sid)
      if ids:blocks.append({'kind':b['kind'],'sentences':ids})
     if not blocks:blocks=[{'kind':'prose','sentences':[]}]
     base=[list(b['sentences']) for b in blocks]
     for sid in t['detailed']+t['additions']:
      if sid in seen:continue
      seen.add(sid)
      best=max(range(len(blocks)),key=lambda i:score(self.sentences[sid]['text'],' '.join(self.sentences[x]['text'] for x in base[i])))
      blocks[best]['sentences'].append(sid)
     # Keep long paragraphs readable without reintroducing separate supplements.
     reading=[]
     for b in blocks:
      pending=[];size=0
      for sid in b['sentences']:
       if b['kind']!='pre' and pending and size+len(self.sentences[sid]['text'])>820:
        reading.append({'kind':'prose','sentences':pending});pending=[];size=0
       pending.append(sid);size+=len(self.sentences[sid]['text'])
      if pending:reading.append({'kind':b['kind'],'sentences':pending})
     paragraphs=[]
     for b in reading:
      if paragraphs and b['kind']=='prose' and paragraphs[-1]['kind']=='prose' and sum(len(self.sentences[s]['text']) for s in paragraphs[-1]['sentences'])<220:
       paragraphs[-1]['sentences'].extend(b['sentences'])
      else:paragraphs.append(b)
     t['readingBlocks']=paragraphs
     for b in paragraphs:
      if b['kind']=='prose':
       for sid in b['sentences']:
        s=self.sentences[sid]
        if not re.search(r'[.!?:;。]$',s['text']):s['text']+='.'
     if tid in introductions:t['introduction']=introductions[tid]
     if self.course=='llm':t['figures']=[f for f in figures if str(f['topic'])==tid]
    output={'version':1,'course':self.course,'sentences':self.sentences,'topics':self.topics,'questions':self.question_map,'audit':{'questionCount':len(self.question_map),'additionCount':sum(len(t['additions']) for t in self.topics.values()),'correctedSourceSentences':len(FIX) if self.course=='llm' else 0}}
    (BASE/self.course/'sentence-evidence.json').write_text(json.dumps(output,ensure_ascii=False,separators=(',',':'))+'\n')
    return output

NEW_FACTS={}
for line in (ROOT/'tools/llm-sentence-additions.txt').read_text().splitlines():
 if line and not line.startswith('#'):
  key,text=line.split('|',1);NEW_FACTS[key]=text.split('§')

def llm_catalog():
 data=json.loads((BASE/'llm/content.json').read_text());bank=json.loads((BASE/'llm/checkpoints.json').read_text());cat=Catalog('llm',data)
 for line in (ROOT/'tools/llm-detailed-notes.txt').read_text().splitlines():
  if line and not line.startswith('#'):
   tid,text=line.split('|',1)
   for sentence in text.split('§'):cat.add(int(tid),sentence,'course-expansion')
 cat.written_procedures=[]
 for line in (ROOT/'tools/llm-written-principles.txt').read_text().splitlines():
  if line and not line.startswith('#'):
   pattern,topic,text=line.split('|',2);cat.written_procedures.append((pattern,cat.add(int(topic),text,'audit-addition','written-audit')))
 quizrefs={}
 for line in (ROOT/'tools/llm-quiz-principles.txt').read_text().splitlines():
  if line and not line.startswith('#'):
   keys,topic,text=line.split('|',2);ids=[cat.add(int(topic),v,'audit-addition','quiz-audit') for v in text.split('§')]
   for key in keys.split(','):quizrefs[key]=ids
 newrefs={}
 for q in bank['questions']:
  if q['objective'] in NEW_FACTS:newrefs[q['objective']]=[cat.add(q['topic'],text,'audit-addition',q['id']) for text in NEW_FACTS[q['objective']]]
 for q in data['questions']+bank['questions']:
  key=q['id'];topic=(q.get('topicIds') or [q.get('topic',1)])[0];rationale=q['rationale'];query=q.get('context',q['prompt'])+' '+rationale
  gold=[q['choices'][a] for a in q.get('answer',[]) if q.get('kind')=='choice']
  if key in quizrefs:
   ids=quizrefs[key];basis='explicit source quiz principle'
  elif q.get('objective') in newrefs:
   ids=newrefs[q['objective']];basis='reviewed missing principle; explicit minimal support'
  elif key in EXTRA_CORE:
   ids=[cat.add(topic,EXTRA_CORE[key],'audit-addition',key)];basis='reviewed missing principle'
  elif q['group']=='core':
   n=int(key.rsplit('-',1)[1])-1;index=CORE[topic][n];assert index is not None,key
   ids=cat.pin([(topic,index)],query);basis='explicit original core principle'
  elif q.get('objective')=='prompt-ablation':
   ids=[cat.add(21,'Prompt 改动应一次检验一个主要因素，并在预先固定的验证案例上衡量改善、回归与资源成本；停止条件应事先定义。','audit-addition',key)];basis='explicit stopping and ablation criteria'
  elif q.get('objective') in PIN:
   ids=cat.pin(PIN[q['objective']],query);basis='reviewed checkpoint principle'
  elif q['group']=='checkpoint':
   ids=cat.supplement(key,topic,rationale,gold);basis='reviewed checkpoint explanation gap'
  else:
   assert q['group']!='quiz' or q['kind']=='fields',key
   ids=map_llm_original(cat,q);basis='original quiz/drill/exam principle'
  cat.bind(key,ids,basis)
  if key in cat.part_maps:cat.question_map[key]['parts']=cat.part_maps[key]
 # New drills have explicitly authored, reusable minimal principles. Reuse an
 # existing English anchor on exact text matches; append genuinely missing facts
 # into the same reading body. Never let lexical matching choose these anchors.
 english=json.loads((ROOT/'tools/review-note-english.json').read_text())
 canonical=lambda text:re.sub(r'\s+',' ',text).strip().rstrip('.').casefold()
 known={(s['topic'],canonical(english.get(sid,s['text']))):sid for sid,s in cat.sentences.items()}
 def anchor(topic,text,key):
  lookup=(topic,canonical(text))
  if lookup not in known:known[lookup]=cat.add(topic,text,'audit-addition',key)
  return known[lookup]
 for q in json.loads((BASE/'llm/drill-additions.json').read_text())['questions']:
  parts={str(i):[anchor(q['topic'],p,q['id']) for p in part['principles']]
         for i,part in enumerate(q.get('subparts',[]))}
  ids=[s for ss in parts.values() for s in ss] if parts else [anchor(q['topic'],p,q['id']) for p in q['principles']]
  cat.bind(q['id'],ids,'explicit advanced-drill minimal principles')
  if parts:cat.question_map[q['id']]['parts']=parts
 return cat

# Formula/procedure anchors for original numeric and written work; these are reusable
# principles rather than duplicating every numerical answer into a summary.
LLM_CUES=[
 (r'precision|recall|specificity|confusion|balanced accuracy|false positive|false negative',4,1),
 (r'\brss\b|\btss\b|regression|least.squares',3,0),
 (r'staleness|server version|gradient.*version|asynchron',7,3),
 (r'ring|reducer|allreduce|all.reduce|communication.*entries',8,1),
 (r'steps per epoch|samples/s|throughput|scaling efficiency|speedup',8,2),
 (r'gpu.cost|rental|cheapest|dollars|\$|gpu.hour',9,4),
 (r'controlled experiment|controlled.*compar|fixed.*quality',9,1),
 (r'raw.*scaled.*score|attention|causal mask',11,1),
 (r'mask|future token',13,1),
 (r'nucleus|top.p|temperature|sampling|beam|greedy|joint probability|candidate.*probabil',17,2),
 (r'rrf|reciprocal rank',26,0),
 (r'retriev|gold evidence|recall.*union',24,0),
 (r'token budget|context budget|evidence.*budget',26,5),
 (r'lora.*rank|adapter parameter|rank.*lora|low.rank',35,1),
 (r'zero.[123]|fsdp|ddp|shard',29,1),
 (r'bytes|memory|bf16|fp32|fp16|4.bit|gb\b',28,7),
 (r'kv|cache.*block|block.*token|allocated.*token',39,0),
 (r'prefill|ttft|tpot|goodput|slo',41,3),
 (r'rouge|lcs|unigram|bigram',45,0),
 (r'source.consistency|self.consistency|contradiction|r.align|cosine similarit',46,1),
 (r'micro.*pass|macro.*pass|constraint.*pass',47,1),
 (r'ppo|clipped|surrogate|likelihood ratio',51,1),
 (r'grpo|standardized advantage|standard deviation|population standard',54,0),
 (r'preference|ranked response|chosen|rejected|reward.*score',50,1),
 (r'kl\b|reward hacking|regularized objective',52,1),
 (r'flops|pflop|compute.*budget|6nd|training.*tokens',30,1),
 (r'toolformer|usefulness|call.only|loss improvement|no.call',57,4),
 (r'\bapi\b|function.call|tool.call|\bast\b',58,4),
 (r'container|kubernetes|kubelet|scheduler|docker|cgroups',61,2),
]
def map_llm_original(cat,q):
 topic=(q.get('topicIds') or [q.get('topic',1)])[0]
 if q['kind']=='written':
  result=[];cat.part_maps[q['id']]={}
  for partindex,part in enumerate(q.get('subparts',[])):
   text=q.get('context','')+' '+part['prompt']
   exact=[sid for pattern,sid in cat.written_procedures if re.search(pattern,part['prompt'],re.I)]
   if not exact and part['id']=='answer':exact=[sid for pattern,sid in cat.written_procedures if re.search(pattern,text,re.I)]
   if not exact:exact=[cat.choose(cat.all(q.get('topicIds',[topic])),part['prompt'],q.get('context','') if part['id']=='answer' else '')]
   cat.part_maps[q['id']][str(partindex)]=list(dict.fromkeys(exact));result+=exact
  return result or [cat.choose(cat.all([topic]),q['context'])]
 if q['kind']=='fields':
  special={
   'quiz-1-2':[(2,2)],'quiz-1-3':[(4,1)],'quiz-1-6':[(7,1),(7,0)],'quiz-1-7':[(7,2),(7,1)],'quiz-1-8':[(7,1),(7,2)],'quiz-1-9':[(7,3)],'quiz-1-10':[(8,2),(8,5)],'quiz-1-12':[(9,4),(8,2)],'quiz-4-21':[(46,1)],'quiz-4-22':[(46,1)],'quiz-4-23':[(46,1)],'quiz-4-26':[(45,0)]}
  if q['id']=='quiz-1-3':
   refs=[cat.add(4,'正确分类数=TP+TN；预测阴性却实际阳性的比例为 FN/(FN+TN)，Precision=TP/(TP+FP)，F1=2TP/(2TP+FP+FN)。','audit-addition',q['id'])]
   return refs
  if q['id']=='quiz-4-26':return cat.original[('45',0)]
  return cat.pin(special[q['id']],q['prompt']+' '+q['rationale'])
 # Source multiple-choice questions have curated topic tags. Rank individual clauses,
 # retaining the smallest set needed for the independent correct conclusions.
 ids=[]
 for gold in [q['choices'][a] for a in q['answer']]:
  ids.append(cat.choose(cat.all(q.get('topicIds',[topic])),q['prompt'],gold+' '+q['rationale']))
 return ids

DB_CUES=[
 (r'null|unknown|three.valued|check\s*\(',['006','022','100']),
 (r'candidate key|superkey|primary key|unique|foreign key|referential|composite key', ['007','008','011']),
 (r'requirements|physical design|conceptual|logical design',['003']),
 (r'entity|cardinality|participation|relationship|crow|weak|discriminator|specialization|inheritance|multivalued|atomic',['004','009','010','011','014','015','017','018','019','027']),
 (r'outer join|left join|zero count|null.exten',['024']),
 (r'anti.join|never|no .*course|not exists',['025','026','028']),
 (r'every|all\(|any\(|division|universal|vacuous',['026','028']),
 (r'group by|having|aggregate|count\(|avg\(|sum\(',['023','024']),
 (r'window|rank\(|row_number|dense_rank|lag|lead|running|frame|first.*last|latest',['029','030']),
 (r'recurs|union all|cycle|fixed point',['032','033']),
 (r'insert|update|delete|returning',['034']),
 (r'view|check option|materialized',['035']),
 (r'inject|parameteriz|bind|placeholder',['038']),
 (r'grant|revoke|privilege|authoriz|authentic|role|public',['039']),
 (r'http|rest|idempoten|status code',['040','041']),
 (r'closure|canonical|functional depend|fd\b|candidate key.*r\(|normal form|bcnf|3nf|2nf|1nf|4nf|5nf|lossless|decompos|prime attribute',['043','044','045','046','047','048','049','050','051']),
 (r'raid|disk|ssd|storage hierarch',['053','055','056']),
 (r'slotted|record|buffer|replacement|lru|pinning',['057','058']),
 (r'b\+|b.tree|leaf|separator|fan.out|split',['054','061']),
 (r'bloom|false.positive|hash index',['062','063']),
 (r'cluster|dense|sparse index|secondary index|covering|composite index|bitmap',['059','060','064']),
 (r'selection|linear scan|access.path|index lookup',['066','067']),
 (r'nested.loop|bnlj|outer.*block|m.2',['068','072']),
 (r'external sort|sort.merge|merge pass|sorted run|fan.in',['069','072']),
 (r'hash join|partition depth|build.*partition',['070','072']),
 (r'materializ|pipelin|blocking operator',['071']),
 (r'selectivity|cardinality estimat|independen|uniform|v\(|distinct.*values',['075','076']),
 (r'join.order|push.down|equivalen.*rule|dynamic programming',['073','074','077']),
 (r'atomicity|consistency|isolation|durability|acid',['078','079']),
 (r'conflict|precedence|serializab|blind write|read.from',['080','081','082','083']),
 (r'recoverable|cascadeless|strict schedule|dirty read',['083']),
 (r'2pl|shared lock|exclusive lock|lock.point|rigorous',['084']),
 (r'deadlock|wait.for|wait.die|wound.wait|lock grant',['085']),
 (r'read committed|repeatable read|snapshot|write skew|mvcc|phantom',['086','087']),
 (r'recovery|checkpoint|wal|steal|force|redo|undo|compensation|aries|crash',['089','090','091','092']),
 (r'warehouse|lakehouse|data lake|oltp|olap|etl|elt|column.store|row.store',['093','094']),
 (r'fact table|dimension|grain|star|snowflake|slowly.chang|inventory|additiv',['095','096']),
 (r'cube|rollup|grouping|subtotal|grand total|grouping set',['097','098']),
 (r'json|jsonb|containment|doc\b|\->>|\@>|array.*object|missing key',['100','101','102','103','104']),
]
def db_topics(text,default):
 found=[]
 for pattern,topics in DB_CUES:
  if re.search(pattern,text,re.I):found.extend(topics)
 return list(dict.fromkeys(default+found))
def choose_db(cat,q,topics,explanation=''):
 query=explanation+' '+q.get('text',q.get('prompt',''))
 candidates=cat.all(topics)
 if not candidates:candidates=cat.all([t['id'] for t in cat.data['topics']])
 # Distinguish different locking protocols instead of matching their shared word '2PL'.
 protocol=next((p for p in ['basic','rigorous','strict'] if re.search(p+r'\s+(?:two.phase locking|2pl)',query,re.I)),None)
 if protocol:
  filtered=[id for id in candidates if not re.search(r'\b(?:basic|rigorous|strict)\s+(?:two.phase locking|2pl)',cat.sentences[id]['text'],re.I) or re.search(protocol+r'\s+(?:two.phase locking|2pl)',cat.sentences[id]['text'],re.I)]
  if filtered:candidates=filtered
 return cat.choose(candidates,q.get('text',q.get('prompt','')),explanation)
DB_FACTS={}
for line in (ROOT/'tools/database-checkpoint-principles.txt').read_text().splitlines():
 if line and not line.startswith('#'):
  keys,topic,text=line.split('|',2)
  for key in keys.split(','):DB_FACTS[key]=(topic,text.split('§'))

for line in (ROOT/'tools/database-checkpoint-written.txt').read_text().splitlines():
 if line and not line.startswith('#'):
  keys,topic,text=line.split('|',2)
  for key in keys.split(','):DB_FACTS[key]=(topic,text.split('§'))

def db_anchors(cat,refs):
 result=[]
 for topic,needle in refs:
  found=[id for id in cat.all([topic]) if needle.lower() in cat.sentences[id]['text'].lower()]
  assert found,(topic,needle)
  result.append(min(found,key=lambda id:len(cat.sentences[id]['text'])))
 return result

DB_CORE_PINS={
 '011-2':[('011','entirely of FKs')],
 '014-3':[('014','Recursive relationships use distinct roles')],
 '044-2':[('044','F+=Fc+'),('044','not be unique')],
 '061-2':[('061','copy its new right minimum'),('061','move its median')],
 '077-1':[('077','intermediate')],
 '086-3':[('087','write skew')],
 '092-1':[('092','Analysis'),('092','Redo'),('092','Undo')],
 '040-2':[('040','application server enforces')],
 '022-2':[('022','TRUE OR UNKNOWN = TRUE'),('022','FALSE AND UNKNOWN')],
 '029-2':[('029','ROW_NUMBER ='),('029','RANK ='),('029','DENSE_RANK =')],
 '034-1':[('034','DML must obey')],
 '043-1':[('043','Reflexivity:'),('043','Augmentation:'),('043','Transitivity:')],
 '049-1':[('049','(R1∩R2)')],
 '055-2':[('055','RAID 5 distributes'),('055','RAID 6 dual')],
 '059-3':[('059','Indexes consume space')],
 '061-3':[('054','近似查找高度')],
 '068-3':[('068','2790')],
 '074-3':[('074','Inner join is commutative')],
 '085-3':[('085','original timestamp')],
 '099-2':[('099','schema-on-read'),('099','Flexible evolution shifts')],
 '103-2':[('103','more compactly'),('103','but not ?')],
}
def database_catalog():
 data=json.loads((BASE/'database/content.json').read_text());cat=Catalog('database',data)
 for topic,text in [
  ('084','Lock point 是事务获取最后一个新锁、结束 growing phase 的时刻；2PL 下可用各事务 lock point 顺序证明冲突串行化。'),
  ('047','Two-attribute 关系若不存在非平凡空左侧 FD，则任何非平凡 FD 的单属性 determinant 都决定两列，因此是超键，关系满足 BCNF。'),
  ('060','Index-only scan 要求查询所需属性可从索引取得，但 MVCC visibility 不充分时仍可能访问 heap，covering index 不保证零回表。'),
  ('089','No-steal 禁止未提交脏页写出；force 要求提交时写出本事务修改页，而 no-force 允许已提交修改暂留内存。'),
  ('102','JSONB containment 的结构必须匹配；数组中某一个对象必须同时含所要求字段，不能把两个不同对象的属性拼成一个满足项。')
 ]:cat.add(topic,text,'audit-addition','exam-audit')
 procedures=[]
 for line in (ROOT/'tools/database-written-principles.txt').read_text().splitlines():
  if line and not line.startswith('#'):
   name,pattern,topic,text=line.split('|',3);procedures.append((pattern,cat.add(topic,text,'audit-addition','written-audit')))
 explicit={}
 for key,(tid,texts) in DB_FACTS.items():
  ids=[]
  for text in texts:
   match=re.match(r'^\[(\d{3})\](.*)',text)
   ids.append(cat.add(match[1] if match else tid,match[2] if match else text,'audit-addition',key))
  explicit[key]=ids
 for t in data['topics']:
  for q in t['questions']:
   ref=re.search(r'§(\d{3})\.(\d)',q['rationale']);assert ref,q['id']
   paragraphs=t['notes'].split('\n\n');pidx=int(ref[2])-1;sentence_start=sum(len(sentences(p)) for p in paragraphs[:pidx]);sentence_end=sentence_start+len(sentences(paragraphs[pidx]));ids=[id for i in range(sentence_start,sentence_end) for id in cat.original[(t['id'],i)]]
   best=cat.choose(ids,q['prompt']+' '+q['rationale'],q['choices'][q['answer']])
   cat.bind('core:'+q['id'],db_anchors(cat,DB_CORE_PINS[q['id']]) if q['id'] in DB_CORE_PINS else [best],'explicit source paragraph; narrow answer clause')
 for c in json.loads((BASE/'database/checkpoints.json').read_text())['checkpoints']:
  for q in c['questions']:
   if q['kind']=='survey':continue
   key=f"cp:{c['lesson']}:{q['id']}";topics=q['relatedTopics'];ids=[]
   if q['id'] in explicit:
    ids=explicit[q['id']]
   elif q['kind']=='choice':
    raise AssertionError('Missing explicit checkpoint principle: '+q['id'])
   else:raise AssertionError('Missing explicit written checkpoint principle: '+q['id'])
   cat.bind(key,ids,'source checkpoint principle')
 for q in json.loads((BASE/'database/checkpoint-additions.json').read_text())['questions']:
  key=f"cp:{q['lesson']}:{q['id']}"
  cat.bind(key,[cat.add(q['relatedTopics'][0],q['principle'],'audit-addition',key)],'independently authored gap practice principle')
 for q in json.loads((BASE/'database/checkpoint-source-additions.json').read_text())['questions']:
  key=f"cp:{q['lesson']}:{q['id']}";parts={p:[cat.add(t,text,'audit-addition',key)] for p,(t,text) in q['principles'].items()}
  cat.bind(key,[sid for ids in parts.values() for sid in ids],'restored source Practice/Worked exercise, by subpart')
  cat.question_map[key]['parts']=parts
 sqlpins={}
 for line in (ROOT/'tools/database-exam-sql-principles.txt').read_text().splitlines():
  if line and not line.startswith('#'):
   keys,topic,text=line.split('|',2);sid=cat.add(topic,text,'audit-addition','sql-exam-audit')
   for key in keys.split(','):sqlpins[key]=[sid]
 tfpins={}
 for line in (ROOT/'tools/database-tf-principles.txt').read_text().splitlines():
  if line and not line.startswith('#'):
   key,refs=line.split('|',1);tfpins[key]=[tuple(x.split(':',1)) for x in refs.split('§')]
 for e in json.loads((BASE/'database/exams.json').read_text())['exams']:
  for q in e['questions']:
   key=f"exam:{e['id']}:{q['id']}";ids=[]
   if q['kind']=='tf':
    ids=db_anchors(cat,tfpins[e['id']+':'+str(q['id'])])
   elif q['kind']=='written':
    by_title={'Highest normal form':['043','044','046','047'],'Normalization':['043','045','049','050'],'Join cost':['068','069','070','072'],'Cardinality estimation':['075','076','077'],'Schedules and recoverability':['081','083'],'Locking and deadlock prevention':['084','085'],'Crash recovery':['089','091','092'],'Data warehousing / OLAP':['095','096','097','098']}
    for part in q['subparts']:
     found=[sid for pattern,sid in procedures if re.search(pattern,part['prompt'],re.I)]
     ids.extend(found or [choose_db(cat,{'text':part['prompt']},db_topics(part['prompt'],by_title.get(q['title'],list(by_title.values())[q['id']-5])),q['title'])])
   else:
    ids=sqlpins[e['id']+':'+str(q['id'])]
   cat.bind(key,ids,'source exam subquestion principle')
   if q['kind']=='tf':cat.question_map[key]['parts']={st['id']:[sid] for st,sid in zip(q['statements'],ids)}
 for e in json.loads((BASE/'database/source-exams.json').read_text())['exams']:
  for q in e['questions']:
   key=f"exam:{e['id']}:{q['id']}"
   parts={p:[cat.add(t,text,'audit-addition',key)] for p,(t,text) in q['principles'].items()}
   cat.bind(key,[sid for ids in parts.values() for sid in ids],'reviewed course practice exam principle, by source subpart')
   cat.question_map[key]['parts']=parts
 return cat

if __name__=='__main__':
 reports={}
 for make in [llm_catalog,database_catalog]:
  cat=make();out=cat.write();reports[cat.course]=out['audit'];print(cat.course,out['audit'])
  lines=[]
  for key,m in cat.question_map.items():lines.append({'question':key,'basis':m['basis'],'support':[cat.sentences[id] for id in m['sentences']]})
  (ROOT/f'docs/{cat.course}-sentence-map-audit.json').write_text(json.dumps(lines,ensure_ascii=False,indent=2)+'\n')
 AUDIT.write_text(json.dumps(reports,ensure_ascii=False,indent=2)+'\n')
