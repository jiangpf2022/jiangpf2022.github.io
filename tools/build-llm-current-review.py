"""Rebuild the additive, source-audited current-guide and HW1–5 layer."""
from pathlib import Path
import json,runpy,hashlib,shutil
ROOT=Path(__file__).resolve().parents[1]
DEST=ROOT/'blog-src/source/review/llm'; HOME=Path.home()
OD=HOME/'Library/CloudStorage/OneDrive-个人/Columbia University/LLM Based Generative AI'
SOURCE=[OD/'HW1/COMSE6998-7_HW1-1.pdf',OD/'HW2/hw2 (1).pdf',OD/'HW3/hw3 (1).pdf',OD/'HW4/hw4.pdf',OD/'HW5/hw5.pdf']
problems=runpy.run_path(str(ROOT/'tools/llm-homework-authoring.py'))['PROBLEMS']
auth=runpy.run_path(str(ROOT/'tools/llm-final-authoring.py'))
base=json.loads((DEST/'content.json').read_text()); topics={t['id']:t for t in base['topics']}
bank={'version':1,'date':'2026-12-09','homeworks':[],'questions':[],'principles':[],'exams':[]}
def principle(topic,en,zh,key):
 sid='current-'+hashlib.sha256(f'{topic}:{en}'.encode()).hexdigest()[:16]
 if not any(p['id']==sid for p in bank['principles']):bank['principles'].append(dict(id=sid,topic=topic,text=en,translation=zh))
 return sid
def finish(q,targets):
 q.update(images=q.get('images',[]),topicIds=[q['topic']],topicTagSource='Mapped to the narrow reference principle; source assignment identifiers retained.')
 q['evidence']=targets;bank['questions'].append(q);return q['id']
for hw,source in enumerate(SOURCE,1):
 rel=f'homeworks/hw{hw}.pdf';target=DEST/rel;target.parent.mkdir(exist_ok=True);shutil.copy2(source,target)
 group=dict(id=hw,title=f'Homework {hw}',path=rel,sha256=hashlib.sha256(source.read_bytes()).hexdigest(),questions=[],problems=[])
 for p in [p for p in problems if p['homework']==hw]:
  meta={k:p[k] for k in ['number','title','points','pages']};meta['questions']=[]
  for part,topic,prompt,answer,en,zh in p['rows']:
   qid=f'hw-{hw}-p{p["number"]}-{part.lower()}'
   q=dict(id=qid,group='homework',origin='homework-review',kind='written',label=f'HW{hw} · Problem {p["number"]} · {part}',homework=hw,problem=p['number'],part=part,topic=topic,lesson=topics[topic]['lesson'],page=p['pages'][0],source=rel,sourcePages=p['pages'],prompt=prompt,context=p['context'],rationale=answer,subparts=[dict(id=part,prompt=prompt)])
   if hw==1 and p['number']==2:q.update(images=['homeworks/hw1-p02.jpg'],hasFigure=True)
   sid=principle(topic,en,zh,qid);finish(q,[sid]);group['questions'].append(qid);meta['questions'].append(qid)
  group['problems'].append(meta)
 bank['homeworks'].append(group)
# Independent paper matching the latest structure, not a reconstruction of an exam.
paper=dict(id=101,title='Current-format Practice · 20 MCQ + 9 Free Response',minutes=120,points=100,format='current',questions=[])
for i,q in enumerate(auth['MC'],1):
 q=q.copy();en=q.pop('principle');zh=q.pop('translation');qid=f'current-2026-a{i}'
 q.update(id=qid,group='exam',origin='current-independent',kind='choice',label=f'Current-format · A{i}',points=2,page=1,source='final-study-guide.pdf',lesson=topics[q['topic']]['lesson'])
 paper['questions'].append(finish(q,[principle(q['topic'],en,zh,qid)]))
for i,w in enumerate(auth['WR'],1):
 targets=[];parts=[]
 for ident,prompt,points,solution,en,zh in w['parts']:
  parts.append(dict(id=ident,prompt=prompt,points=points,solution=solution));targets.append(principle(w['topic'],en,zh,f'b{i}-{ident}'))
 qid=f'current-2026-b{i}'
 q=dict(id=qid,group='exam',origin='current-independent',kind='written',label=f'Current-format · B{i} · {w["title"]}',topic=w['topic'],lesson=topics[w['topic']]['lesson'],context=w['context'],prompt=w['context'],rationale='Independent reference solutions follow. Award each part up to its displayed maximum for correct reasoning, arithmetic, units and assumptions.',subparts=parts,points=sum(p['points'] for p in parts),page=1,source='final-study-guide.pdf',partEvidence={str(k):[s] for k,s in enumerate(targets)})
 paper['questions'].append(finish(q,targets))
bank['exams']=[paper]
bank['guide']={'path':'final-study-guide.pdf','sha256':None,'mcq':20,'mcqPoints':40,'written':9,'writtenPoints':60,'durationMinutes':None,'cheatsheet':'cheatsheet-2026.pdf','domains':[
 {'title':'Foundations of deep learning','topics':[3,4,5],'text':'Review confusion matrices, accuracy, precision/recall/F1 and ROC; bias–variance and L1/L2; feedforward layers, activation derivatives, forward/backpropagation; SGD, batches, learning-rate decay, momentum and Nesterov; early stopping, dropout, BatchNorm and LayerNorm.','zh':'复习混淆矩阵、准确率、precision/recall/F1 与 ROC；偏差—方差及 L1/L2；前馈层、激活导数、前反向传播；SGD、batch、学习率衰减、动量与 Nesterov；早停、dropout、BatchNorm 与 LayerNorm。'},
 {'title':'Distributed deep learning','topics':[6,7,8],'text':'Distinguish data/model/tensor/pipeline parallelism and state sharding; trace parameter-server and AllReduce updates, synchronous/asynchronous arrivals and staleness; calculate ring communication, throughput, speedup and explicitly defined scaling efficiency.','zh':'区分数据、模型、张量、流水线并行与状态分片；推演参数服务器、AllReduce、同步异步到达及陈旧度；计算 ring 通信、吞吐、加速比与明确口径的扩展效率。'},
 {'title':'Attention and Transformers','topics':[10,11,12,13,14,15,16],'text':'Connect Word2Vec and ELMo to contextual embeddings; calculate scaled QK attention, masks, multiple heads and tensor shapes; distinguish encoder-only, decoder-only and encoder–decoder models; explain positions, residuals, LayerNorm, FFNs and MoE routing.','zh':'串联 Word2Vec、ELMo 与上下文 embedding；计算缩放 QK attention、mask、多头与张量形状；区分三类架构；解释位置、残差、LayerNorm、FFN 与 MoE 路由。'},
 {'title':'Prompt engineering','topics':[18,19,20,21,22,23],'text':'Compare zero/few-shot prompting, chain-of-thought, self-consistency and ReAct. Design controlled prompts and structured-output checks; fluent intermediate reasoning or valid JSON alone does not certify task correctness.','zh':'比较 zero/few-shot、思维链、self-consistency 与 ReAct；设计受控 prompt 实验与结构化输出检查；流畅推理或合法 JSON 本身不能证明任务正确。'},
 {'title':'RAG and vector search','topics':[24,25,26],'text':'Explain retrieval, embeddings and vector similarity; calculate Euclidean distances; draw the requested NSW/HNSW insertion and search traces under stated neighbor, level and tie rules; distinguish approximate candidates from exact nearest neighbors.','zh':'解释检索、embedding 与向量相似度；计算欧氏距离；按给定邻居、层级及并列规则画 NSW/HNSW 插入与搜索；区分近似候选和精确最近邻。'},
 {'title':'Pretraining and quantization','topics':[27,28,29,30],'text':'Decode floating-point layouts and precision/range tradeoffs; calculate the course 24-byte-per-parameter training estimate and its assumptions; apply C≈6ND and the approximate D≈20N training-compute rule; compare DDP/FSDP and measure quantization storage, speed and quality separately.','zh':'理解浮点位布局及精度与范围；按明确假设计算课程每参数 24 字节训练估算；应用 C≈6ND 与近似 D≈20N；比较 DDP/FSDP，并分别测量量化的存储、速度与质量。'},
 {'title':'Fine-tuning and PEFT','topics':[32,33,34,35,36,45],'text':'Compare full tuning, selective/additive/reparameterized PEFT, LoRA and QLoRA; calculate r(din+dout), alpha/r and actual parameter reduction; evaluate ROUGE-n/L/Lsum using the correct token counts, normalization and held-out examples.','zh':'比较全量微调、三类 PEFT、LoRA 与 QLoRA；计算 r(din+dout)、alpha/r 及实际参数降幅；按正确 token 数、规范化及测试样例计算 ROUGE-n/L/Lsum。'},
 {'title':'RLHF and preference optimization','topics':[49,50,51,52,53,54],'text':'Explain SFT→reward-model→PPO with frozen reference KL, value fitting and entropy; calculate clipped objectives with the stated maximize/minimize signs; contrast DPO, Constitutional AI and group-relative reasoning training; discuss proxy-reward failure modes.','zh':'解释 SFT→reward model→PPO，以及固定 reference KL、value 拟合和 entropy；按给定最大化或最小化符号计算 clipping；比较 DPO、Constitutional AI 与组相对训练；讨论代理奖励失败。'},
 {'title':'LLM serving','topics':[37,38,39,40,48],'text':'Separate prefill and decode; compute general KV size with KV-head count; explain paged blocks, fragmentation, copy-on-write, swapping/recompute and continuous batching. Trace RadixAttention prefix lookup, scheduling and eligible-leaf eviction; measure TTFT, TPOT, throughput and tail latency.','zh':'区分 prefill/decode；用 KV 头数计算通用 KV 大小；解释分页、碎片、COW、swap/recompute 与连续 batching；推演 RadixAttention 前缀查找、调度及可淘汰叶节点；测量 TTFT、TPOT、吞吐与尾延迟。'},
 {'title':'Agents and tools','topics':[20,55,56,57,58,59,60],'text':'Use the LM + Tools + Orchestration + Runtime decomposition and schema→call→validated execution→observation loop. Compare ReAct, Reflexion and ReWOO; build bounded Supervisor/specialist state graphs and evaluate semantic tool correctness, MCP transport behavior and execution evidence.','zh':'使用 LM + Tools + Orchestration + Runtime 分解，以及 schema→call→验证执行→observation 循环；比较 ReAct、Reflexion、ReWOO；构建有限步 Supervisor/专业 agent 状态图，核验工具语义、MCP 传输与执行证据。'}]}
# Explicit guide mechanisms not fully explained by the old topic prose.
for topic,en,zh in [
(5,'For a feedforward layer, z=W a+b and a_next=phi(z); stacking affine layers without a nonlinear activation collapses to one affine map, whereas nonlinear activations allow nonlinear decision boundaries.','前馈层计算 z=W a+b、a_next=phi(z)；若没有非线性激活，多层仿射变换仍等价于一层，非线性激活才允许非线性决策边界。'),
(5,'Sigmoid has derivative sigma(z)(1-sigma(z)); tanh has derivative 1-tanh(z)^2; ReLU has derivative 1 for positive inputs and 0 for negative inputs, with a chosen subgradient at zero. Saturated sigmoid/tanh derivatives can weaken gradients across many layers.','Sigmoid 导数为 sigma(z)(1-sigma(z))，tanh 导数为 1-tanh(z)^2；ReLU 正输入导数为 1、负输入为 0，零点采用约定次梯度；sigmoid/tanh 饱和会削弱深层梯度。'),
(5,'Backpropagation applies the chain rule in reverse: for a layer, delta_z=delta_a elementwise-multiplied by phi-prime(z), dW=delta_z times a-transpose, db=delta_z, and delta_a_previous=W-transpose delta_z. Accumulate contributions when a value feeds multiple paths.','反向传播逆序使用链式法则：delta_z=delta_a 与 phi 导数逐元素相乘，dW=delta_z 乘 a 转置，db=delta_z，上一层梯度为 W 转置乘 delta_z；多条路径贡献需相加。'),
(5,'Gradient descent uses the full-data gradient, SGD uses a sampled example or minibatch, and batch size controls the gradient estimate and update count. Learning-rate decay changes step size over training; it does not replace checking convergence and held-out quality.','梯度下降使用全数据梯度，SGD 使用采样样本或微批；batch 大小影响梯度估计与更新次数；学习率衰减随训练改变步长，但仍需检查收敛及测试质量。'),
(5,'Under v_new=mu*v+gradient(w) and w_new=w-eta*v_new, Nesterov replaces the gradient with gradient(w-eta*mu*v). Other textbooks absorb eta or a minus sign into velocity, so write the convention before a numerical timeline.','在 v_new=mu*v+gradient(w)、w_new=w-eta*v_new 约定下，Nesterov 将梯度换成 gradient(w-eta*mu*v)；其他定义可能把学习率或负号吸收进 velocity，计算前要明确约定。'),
(5,'Inverted dropout retains each activation with probability 1-p and divides retained values by 1-p during training; inference disables the random mask. Early stopping selects a checkpoint using validation behavior rather than inspecting the test set for the best epoch.','Inverted dropout 在训练中以 1-p 概率保留激活并除以 1-p，推理关闭随机 mask；早停根据验证表现选 checkpoint，不能通过测试集挑选最佳 epoch。'),
(5,'BatchNorm typically computes per-feature batch/spatial statistics during training and uses accumulated running estimates at inference; LayerNorm computes each token or sample’s configured feature statistics in both phases. Small-batch behavior, normalized axes and epsilon matter; both can learn affine gamma and beta.','BatchNorm 通常在训练中沿 batch/空间轴统计特征、推理用运行统计；LayerNorm 在训练和推理均计算每个 token 或样本指定维度统计；需明确小 batch、归一化轴和 epsilon，两者均可学习 gamma/beta。'),
(25,'To hand-trace a simplified NSW insertion, compute each distance to existing points, select the permitted nearest neighbors using the stated tie rule, add reciprocal edges if required, and apply the stated pruning rule. Record insertion order: connecting M new edges does not by itself bound every existing degree by M.','手算简化 NSW 插入时，应计算到已有点的距离，按并列规则选邻居，按要求添加双向边并执行裁剪；记录插入顺序，新连 M 条边本身不保证旧节点度数都不超过 M。'),
(25,'A full HNSW insertion samples a maximum level, greedily descends above that level, searches candidate neighbors in shared layers, and links/prunes under its neighbor heuristic. At query time efSearch maintains a bounded candidate exploration at the base layer after upper-layer navigation; distinguish the entry point, visited nodes and returned neighbors.','完整 HNSW 插入会采样最高层，在更高层贪心下降，在共享层搜索候选并按邻居策略连接裁剪；查询先走高层再用 efSearch 控制底层候选探索，需区分入口、访问节点与返回邻居。'),
(40,'A radix cache stores token-prefix segments; split a tree edge when a new request shares only part of its segment. Longest-prefix lookup reuses compatible cached KV, then computes the unmatched suffix. Model weights, adapter, positions and relevant masks belong to the cache-compatibility conditions.','Radix cache 保存 token 前缀段；新请求只共享某段的一部分时需分裂边；最长前缀查找复用兼容 KV，随后计算未匹配后缀；模型、adapter、位置及相关 mask 必须兼容。'),
(40,'Cache-aware request ordering can prioritize longer reusable prefixes; LRU eviction removes eligible unused leaf segments and can expose their parents as new leaves. Referenced live KV must remain valid. Reused-token fraction is total reused input tokens divided by total input tokens, while request-hit fraction counts requests with any hit and can hide hit-length differences.','Cache-aware 调度可优先处理复用前缀较长的请求；LRU 淘汰可释放的未用叶段，父节点随后可能成为叶；活跃引用 KV 必须有效。Token 复用率为复用输入 token 总数除输入 token 总数，请求命中率只统计有无命中，可能掩盖长度差异。'),
(50,'For chosen yw and rejected yl under prompt x, define delta_w=log pi_theta(yw given x)-log pi_ref(yw given x) and delta_l analogously. DPO minimizes -log sigmoid(beta*(delta_w-delta_l)) using sequence log probabilities and a fixed reference; beta-scaled margin is the preference logit, not the loss itself.','对同一 prompt 的 chosen yw 与 rejected yl，定义 delta_w=log pi_theta(yw given x)-log pi_ref(yw given x)，delta_l 同理；DPO 最小化 -log sigmoid(beta*(delta_w-delta_l))，使用序列对数概率及固定 reference；缩放 margin 是偏好 logit，不是 loss 本身。'),
(20,'Reflexion uses task feedback to create retained natural-language reflections that guide subsequent attempts; self-consistency instead aggregates several sampled reasoning outcomes. ReAct interleaves actions and observations, while ReWOO plans evidence placeholders before execution and must still honor data dependencies.','Reflexion 将任务反馈转成保留的自然语言反思以指导后续尝试；self-consistency 汇总多个采样推理结果；ReAct 交错行动与观察，ReWOO 先规划证据占位符再执行，但仍要遵循数据依赖。'),
(58,'An LLM agent combines a language-model decision component, tools, an orchestration policy and an execution runtime. A basic tool cycle exposes schemas, generates a call, validates and executes it in the runtime, then integrates the checked observation before another action or termination; tool output is data rather than new user authority.','LLM agent 由语言模型决策、工具、调度策略及执行 runtime 构成；基本循环为提供 schema、生成调用、验证执行、整合已检查观察，再决定继续或终止；工具输出是数据，不是新的用户授权。')
]: principle(topic,en,zh,'guide-detail')

# Update the old unspecified-format sentence in place at runtime, retaining its anchor.
cat=json.loads((DEST/'sentence-evidence.json').read_text())
for sid,s in cat['sentences'].items():
 if s['topic']==1 and ('format' in s['text'].lower() or 'exam' in s['text'].lower()):print('Existing scope sentence:',sid,s['text'])
source=HOME/'Downloads/COMSE6998_007_Fall_2026.pdf';shutil.copy2(source,DEST/'final-study-guide.pdf');bank['guide']['sha256']=hashlib.sha256(source.read_bytes()).hexdigest()
(DEST/'course-update.json').write_text(json.dumps(bank,ensure_ascii=False,indent=2)+'\n')
print('Created',len(bank['questions']),'questions;',len(bank['principles']),'narrow bilingual principles;',len(problems),'source problems')
# Replace every active legacy paper with the current structure. Recompiled items
# get fresh IDs; archived IDs stay available for history/backup restoration only.
import copy
cp=json.loads((DEST/'checkpoints.json').read_text()); drills=json.loads((DEST/'drill-additions.json').read_text())
oldmap={q['id']:q for q in base['questions']+drills['questions']+cp['questions']}
choices=[q for q in cp['questions'] if q['kind']=='choice']
written_pool=[q for q in base['questions'] if q['group']=='exam' and q['kind']=='written']+[q for q in drills['questions'] if q['kind']=='written']+[q for q in base['questions'] if q['group']=='drill' and q['kind']=='written']
# Interleave lecture groups so each new paper has broad coverage.
bylesson={l:[q for q in choices if q['lesson']==l] for l in range(1,11)}
mc_pool=[bylesson[l][i] for i in range(30) for l in range(1,11)]
assert len(written_pool)>=81
for k in range(9):
 exam=dict(id=102+k,title=f'Current-format Practice {k+2:02d} · 20 MCQ + 9 Free Response',minutes=120,points=100,format='current',questions=[],provenance='Recompiled from the existing review question bank; new format and scoring, not an official paper.')
 for i,source in enumerate(mc_pool[k*20:(k+1)*20],1):
  q=copy.deepcopy(source);qid=f'current-paper-{k+2}-a{i}';q.update(id=qid,group='exam',origin='current-recompiled',label=f'Practice {k+2:02d} · A{i}',points=2,sourceQuestion=source['id'])
  exam['questions'].append(finish(q,cat['questions'][source['id']]['sentences']))
 for i,source in enumerate(written_pool[k*9:(k+1)*9],1):
  q=copy.deepcopy(source);qid=f'current-paper-{k+2}-b{i}';points=[6,6,6,6,8,6,6,8,8][i-1];n=len(q['subparts'])
  # Allocate half-point increments without changing total; 4-part questions get
  # 1.5 or 2 each, 3-part questions get 2 each or 2/3/3.
  weights=([points/n]*n if points%n==0 or n==4 else [2,3,3])
  assert len(weights)==n and sum(weights)==points
  for p,weight in zip(q['subparts'],weights):p['points']=weight
  q.update(id=qid,group='exam',origin='current-recompiled',label=f'Practice {k+2:02d} · B{i}',points=points,sourceQuestion=source['id'],topic=q.get('topic',q['topicIds'][0]))
  q['partEvidence']=cat['questions'][source['id']].get('parts',{})
  exam['questions'].append(finish(q,cat['questions'][source['id']]['sentences']))
 bank['exams'].append(exam)
# Every original problem remains available with its full original formatting.
for q in bank['questions']:
 if q['group']=='homework':
  q['images']=[f'homeworks/hw{q["homework"]}-p{p:02d}.jpg' for p in range(q['sourcePages'][0],q['sourcePages'][1]+1)]
(DEST/'course-update.json').write_text(json.dumps(bank,ensure_ascii=False,indent=2)+'\n')
print('Active current-format papers:',len(bank['exams']),'total additive questions:',len(bank['questions']))
