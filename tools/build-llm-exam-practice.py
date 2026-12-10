"""Add exam-oriented homework questions; preserve every prior question ID."""
from pathlib import Path
import json,runpy,random,hashlib
ROOT=Path(__file__).resolve().parents[1];DEST=ROOT/'blog-src/source/review/llm'
read=lambda name:json.loads((DEST/name).read_text())
original=read('content.json');advanced=read('drill-additions.json');current=read('course-update.json');catalog=read('sentence-evidence.json')
source_questions={q['id']:q for q in original['questions']+advanced['questions']+current['questions']}
mappings={**catalog['questions'],**{q['id']:{'sentences':q['evidence'],'parts':q.get('partEvidence',{})} for q in current['questions']}}
auth=runpy.run_path(str(ROOT/'tools/llm-hw-exam-authoring.py'))
bank={'version':1,'homeworks':[],'writtenCollections':[],'questions':[],'fieldChoices':{},'principles':[],'coverage':[]}
def source(hw,problem,part):
 key=f'hw-{hw}-p{problem}-{part.lower()}';assert key in source_questions,key
 return source_questions[key]
def attach(q,src,refs=None):
 q.update(topic=src['topic'],topicIds=src['topicIds'],lesson=src['lesson'],page=src['page'],source=src['source'],images=[],topicTagSource='Exam adaptation grounded in the identified homework problem and knowledge principle.',sourceQuestions=refs or [src['id']])
 q['evidence']=list(dict.fromkeys(sid for ref in q['sourceQuestions'] for sid in mappings[ref]['sentences']))
 bank['questions'].append(q);return q['id']
for hw in range(1,6):
 g={'id':hw,'title':f'HW{hw} · Exam-style multiple choice','questions':[],'summaries':[],'problems':current['homeworks'][hw-1]['problems']}
 rng=random.Random(699800+hw);targets=list("ABCD"*5);rng.shuffle(targets)
 for i,item in enumerate([q for q in auth['MC'] if q['homework']==hw],1):
  q=item.copy();src=source(hw,q['problem'],q['part']);correct=q['choices'][q['answer'][0]];values=list(q['choices'].values());rng.shuffle(values);a=values.index(correct);b="ABCD".index(targets[i-1]);values[a],values[b]=values[b],values[a]
  q.update(id=f'hw-exam-{hw}-mc-{i:02d}',group='homework',origin='homework-exam-choice',kind='choice',label=f'HW{hw} · Exam practice {i:02d}',choices=dict(zip('ABCD',values)),answer=['ABCD'[values.index(correct)]])
  g['questions'].append(attach(q,src))
 bank['homeworks'].append(g)
# Per-part evidence from the closest retained homework requirement. @n selects
# a precise existing advanced-drill subpart rather than its entire question.
PART_REFS=[
 ['1/1/1','1/1/5','1/1/4'],['1/2/1','1/2/4','1/2/3'],['1/3/1','1/3/2','1/3/3'],['1/4/L1-3','advanced-drill-l01-07@1','1/4/L1-4'],['1/5/3','clip-norm','1/5/1'],['1/6/1','1/6/3','1/6/2'],
 ['pipe-forward','2/1/2b','2/1/1a'],['2/1/3b','2/1/1b','2/1/3a'],['2/2/1c','2/2/1a','2/2/2b'],['2/3/3b','2/3/2','2/3/5'],['2/4/1','2/4/2','2/4/6'],['2/4/6','ann-amortize','2/4/2'],
 ['3/1/A4','3/1/A5','3/1/B1'],['3/1/C2','3/1/C3','3/1/D'],['3/2/4','3/2/4','3/2/4'],['3/2/1','3/2/3','3/2/2'],['3/3/A2a','3/3/A2b','3/3/A2c'],['3/3/C1','3/3/C1','3/3/B2c'],
 ['4/1/B2','4/1/B2','4/1/B1'],['4/1/C1','4/1/C1','4/1/C1'],['4/1/D3','4/1/D3','4/1/D1'],['4/2/1','4/2/7','4/2/4'],['4/3/2','4/3/3','4/3/4'],['4/3/6c','4/3/6d','agent-reflection'],
 ['5/1/C2','5/1/C2','5/1/D2'],['5/1/C1','5/1/A2','5/1/B2'],['5/2/B2','output-tpot','5/2/D3'],['5/2/D3','5/2/D4','5/2/D2'],['5/3/A8','5/3/B1','5/3/B6-test6'],['5/3/C3','5/3/C3','5/3/B6-test3']]
PART_REFS[0][0]='bias-decomposition'
PART_REFS[0][1]='bias-decomposition'
PART_REFS[4][2]='1/5/1+1/5/2'
PART_REFS[5]=['1/6/3','1/6/3','1/6/1']
PART_REFS[6][1]='global-batch'
PART_REFS[8][2]='2/2/1b+2/2/2b'
PART_REFS[9][1]='2/3/2+2/3/3a'
PART_REFS[9][2]='2/3/5+2/3/3d'
PART_REFS[10][1]='current-2026-b5@1'
PART_REFS[10][2]='current-2026-b5@2+current-2026-b5@3'
PART_REFS[11][0]='recall-k'
PART_REFS[12][0]='current-2026-b7@1'
PART_REFS[12][2]='3/1/A1+3/1/A3+3/1/B1'
PART_REFS[13][2]='3/1/C4+3/1/D'
PART_REFS[14][0]='current-2026-b6@0'
PART_REFS[14][1]='current-2026-b6@0+3/2/4'
PART_REFS[15][2]='gopher-table'
PART_REFS[18][1]='global-batch'
PART_REFS[19][0]='lora-count'
PART_REFS[19][1]='lora-shapes+lora-scale'
PART_REFS[21][1]='temperature-conversion'
PART_REFS[23][2]='agent-reflection'
PART_REFS[24][0]='dpo-logit'
PART_REFS[24][1]='adapter-reference'
PART_REFS[25][0]='global-batch+5/1/A2'
PART_REFS[25][1]='prompt-holdout'
PART_REFS[25][2]='5/1/B2+5/1/D2'
PART_REFS[26][0]='output-throughput'
PART_REFS[27][0]='tail-threshold'
PART_REFS[27][1]='5/2/D4'
PART_REFS[27][2]='5/2/D1+5/2/D2'
PART_REFS[28][0]='5/3/A2+5/3/A8'
PART_REFS[28][1]='5/3/B1+5/3/B3'
PART_REFS[28][2]='5/3/B6-test6+5/3/B6-test5'
PART_REFS[29][2]='5/3/B6-test3+5/3/B6-test4'
# Add concise explanatory mechanisms missing from the previous integrated notes.
EXTRA={
 'clip-norm':(5,'Global-norm clipping replaces gradient g by g*min(1,c/||g||_2) for a positive threshold c; it preserves direction when rescaling and differs from clipping coordinates independently.','全局范数裁剪将梯度 g 替换为 g*min(1,c/||g||_2)，其中 c 为正阈值；缩放时保留方向，与逐坐标裁剪不同。'),
 'pipe-forward':(6,'For a forward-only pipeline with P balanced stages, m microbatches and stage time t, ideal makespan is (m+P-1)t and stage utilization is m/(m+P-1), excluding communication and backward computation.','对于 P 个均衡 stage、m 个微批、每 stage 耗时 t 的仅前向流水线，理想总耗时为 (m+P-1)t，利用率为 m/(m+P-1)，不包含通信与反向计算。'),
 'ann-amortize':(25,'Including index construction, ANN becomes faster than brute force when build_time+Q*ann_query_time<Q*exact_query_time; solve the inequality and honor whether the required improvement is strict.','把建索引算入后，ANN 比穷举更快的条件为 build_time+Q*ann_query_time<Q*exact_query_time；应解不等式，并注意是否要求严格更快。'),
 'output-tpot':(48,'Under the inter-token interval convention, average TPOT=(end_to_end_latency-TTFT)/(generated_tokens-1) for at least two output tokens; request percentiles still require individual latency observations.','按输出 token 间隔口径，至少生成两个 token 时，平均 TPOT=(端到端延迟-TTFT)/(生成 token 数-1)；请求延迟分位数仍需逐请求观测。'),
 'agent-reflection':(20,'ReAct interleaves reasoning, tool actions and observations within a run; Reflexion retains feedback-derived reflections for later attempts. Both need external task verification rather than confidence in a fluent explanation.','ReAct 在一次执行中交错推理、工具行动和观察；Reflexion 保留反馈形成的反思以指导后续尝试；两者都需要外部任务核验，不能只凭解释流畅度判断成功。')}
EXTRA.update({
 'bias-decomposition':(3,'At a fixed input x with independent zero-mean target noise, expected squared prediction error equals (E[g_D(x)]-f(x))^2+Var(g_D(x))+Var(noise); changing fitted-model variance does not change the irreducible noise term.','在固定输入 x、目标噪声独立且零均值时，期望平方预测误差为 (E[g_D(x)]-f(x))^2+Var(g_D(x))+Var(noise)；拟合模型方差的变化不会改变不可约噪声。'),
 'head-width':(13,'For h equal-width attention heads with total model width d_model, each head has width d_model/h; changing the number of heads at fixed width does not by itself multiply the projection parameter count.','总模型宽度为 d_model、分成 h 个等宽 attention head 时，每头宽度为 d_model/h；固定总宽度而改变头数，不会直接成倍增加投影参数。'),
 'euclidean-distance':(25,'Squared Euclidean distance is the sum over coordinates of (query_i-point_i)^2; compare these nonnegative sums to rank Euclidean neighbors, with an explicit tie rule.','平方欧氏距离为各坐标 (query_i-point_i)^2 的总和；比较这些非负和即可排序欧氏邻居，并需明确并列处理规则。'),
 'gopher-table':(30,'At the 5.76e23-FLOP Gopher budget, Chinchilla v1 Table 3 Approach 1 predicts 67B parameters and 1.5T tokens, distinct from the actual 70B/1.4T Chinchilla run and the 280B/300B Gopher configuration.','在 Gopher 的 5.76e23 FLOPs 预算下，Chinchilla v1 表 3 方法 1 预测为 67B 参数、1.5T token；这不同于实际 Chinchilla 的 70B/1.4T 和 Gopher 的 280B/300B 配置。'),
 'lora-shapes':(35,'Under y=W x with W shaped d_out by d_in, a rank-r LoRA update uses A shaped r by d_in and B shaped d_out by r so that B A has the same shape as W.','采用 y=W x、W 为 d_out×d_in 时，rank-r LoRA 使用 r×d_in 的 A 与 d_out×r 的 B，使 B A 与 W 形状一致。'),
 'adapter-reference':(50,'Disabling a LoRA adapter supplies a fixed reference only when the underlying base remains unchanged and the disabled-adapter path reproduces that reference; other altered trainable state can invalidate the assumption.','只有底层基座未改变、禁用 adapter 后确实复现 reference 时，才能用禁用 LoRA 的路径提供固定 reference；其他已修改的可训练状态可能使该假设失效。'),
 'tail-threshold':(48,'Apply a latency constraint to the declared baseline and inequality: the homework saturation rule uses the first tested load with p99 greater than twice low-load p50, while a feasible p99<=limit constraint includes equality.','延迟约束必须依据指定基线与不等式：作业的饱和规则取 p99 首次严格超过低负载 p50 两倍的已测负载；p99<=limit 的可行约束则允许等号。'),
 'output-throughput':(48,'Aggregate output-token throughput is the total number of actually generated output tokens divided by the measured wall-clock interval; prompt tokens and individual request-latency percentiles are separate quantities.','总输出 token 吞吐为实际生成输出 token 总数除以测量墙钟区间；prompt token 数和单请求延迟分位数属于不同指标。'),
 'temperature-conversion':(58,'Convert temperatures to a shared scale before comparing them: Fahrenheit=9*Celsius/5+32 and Celsius=5*(Fahrenheit-32)/9; also match location and observation time.','比较温度前应统一温标：Fahrenheit=9*Celsius/5+32，Celsius=5*(Fahrenheit-32)/9；还需匹配地点和观测时间。')})
ALIASES={'global-batch':'58f3e10bfd2d1966','recall-k':'fc86563537ace76b','lora-count':'current-2683cfb3f3ac21a5','lora-scale':'current-955c5bd98bd21a66','dpo-logit':'current-e49ee6fe7da08894','prompt-holdout':'43323de49dffe7d7'}
extra_ids={}
for key,(topic,en,zh) in EXTRA.items():
 sid='practice-'+hashlib.sha256(en.encode()).hexdigest()[:16];extra_ids[key]=sid;bank['principles'].append(dict(id=sid,topic=topic,text=en,translation=zh))
def evidence_for(ref):
 if '+' in ref:return list(dict.fromkeys(s for part in ref.split('+') for s in evidence_for(part)))
 if ref in ALIASES:return [ALIASES[ref]]
 if ref in extra_ids:return [extra_ids[ref]]
 if '/' in ref:
  hw,problem,part=ref.split('/');ref=source(int(hw),int(problem),part)['id']
 if '@' in ref:
  key,index=ref.split('@');return mappings[key]['parts'][index]
 return mappings[ref]['sentences']
for i,item in enumerate(auth['WR']):
 hw=item['homework'];src=source(hw,item['problem'],item['part']);n=1+sum(q.get('homework')==hw and q['kind']=='written' for q in bank['questions'])
 parts=[dict(id=k,prompt=p,solution=a,points=2) for k,p,a in item['parts']]
 q=dict(id=f'hw-breakthrough-{hw}-{n:02d}',group='written-breakthrough',origin='homework-exam-written',kind='written',label=f'HW{hw} · Written breakthrough {n:02d} · {item["title"]}',homework=hw,prompt=item['context'],context=item['context'],subparts=parts,points=6,rationale='Compare each part with its reference reasoning, arithmetic, units and assumptions, then assess the parts separately.')
 attach(q,src);q['partEvidence']={str(k):evidence_for(ref) for k,ref in enumerate(PART_REFS[i])};q['evidence']=list(dict.fromkeys(s for values in q['partEvidence'].values() for s in values))
for hw in range(1,6):bank['writtenCollections'].append(dict(id=200+hw,title=f'HW{hw} · Exam written breakthrough',featured=True,homework=hw,questions=[q['id'] for q in bank['questions'] if q['kind']=='written' and q['homework']==hw]))
# Original Quiz keys and IDs stay unchanged; only the input control changes.
bank['fieldChoices']={
 'quiz-1-2':[['Data preprocessing','Model training','Model deployment','Monitoring','Retraining'] for _ in range(5)],
 'quiz-1-3':[['450','550','650','750'],['41.67','58.33','65','35'],['25','75','35','65'],['0.27','0.45','0.50','0.35']],
 'quiz-1-6':[['Fully-sync','K-sync','K-batch sync'] for _ in range(3)],
 'quiz-1-7':[['Async','K-async','K-batch async'] for _ in range(3)],
 'quiz-1-8':[['True','False'] for _ in range(5)],
 'quiz-1-9':[['W97','W98','W99','W100'],['1','2','3','4'],['W100','W101','W102','W103'],['W97','W98','W99','W100'],['2','3','4','5'],['W100','W101','W102','W103'],['W98','W99','W100','W101'],['0','1','2','3'],['W100','W101','W102','W103'],['1','2','3','4'],['W99','W100','W101','W102'],['1','2','3','4'],['2','3','4','5'],['0','1','2','3'],['2','3','4','5']],
 'quiz-1-10':[['2.96','0.37','8','23.68'],['44281.08','5535.14','16384','131072'],['0.82','0.41','1.64','2.96'],['159843.90','79921.95','81920','131072'],['True','False'],['True','False']],
 'quiz-1-12':[['8','64','128','256'] for _ in range(4)],
 'quiz-4-21':[['0.046','0.477','0.523','0.954']],
 'quiz-4-22':[['0.1','0.3','0.7','0.9']],
 'quiz-4-23':[['0.4','0.6','0.8','0.99']],
 'quiz-4-26':[['0.667','0.750','0.833','1.000'],['0.167','0.333','0.400','0.667'],['0.500','0.600','0.667','0.833']]
}
for key,options in bank['fieldChoices'].items():
 q=source_questions[key];assert len(options)==len(q['answer'])
 for correct,values in zip(q['answer'],options):assert correct in values,(key,correct,values)
# Detailed summaries are bilingual and point straight back to existing topics.
SUMMARIES={
1:[
 ('Bias, variance and regularization',[3],'Separate squared bias, prediction variance and irreducible noise at a fixed input. Compare independently fitted models on aligned held-out inputs; variance 0.3 means standard deviation sqrt(0.3). Judge polynomial degree and L2 strength by held-out error, not training fit alone.','在固定输入处分开平方偏差、预测方差与不可约噪声；比较独立训练模型时要对齐测试输入。方差 0.3 对应标准差 sqrt(0.3)。多项式阶数和 L2 强度应依据测试误差选择。'),
 ('Distributed scale and cost',[8],'Calculate global batch from data-parallel workers, steps with the declared tail rule, throughput as examples per measured second, and efficiency under its explicit scaling baseline. Enforce the deadline before minimizing server count times billed runtime times unit price.','按 DP worker 计算全局 batch，按尾批规则算步数，按实测秒数算吞吐，并明确效率基线；先满足截止时间，再最小化服务器数、计费时长和单价的乘积。'),
 ('Update timelines',[7],'Synchronous rounds wait for required distinct learners; K-batch schemes count completions and may include several from one learner. Cancellation rules affect duration traces. Simulate arrivals and round boundaries rather than comparing only the fastest worker.','同步轮次等待规定数量的不同 learner；K-batch 统计完成次数，可重复来自同一 learner。取消规则会影响耗时序列，应逐事件推演到达与轮次边界。'),
 ('Version staleness',[7],'Staleness is the server version immediately before application minus the gradient read version; exclude its own update. Wall-clock age and version lag differ. An admission bound limits lag without making asynchronous training identical to a shared synchronous update.','陈旧度等于应用前服务器版本减去梯度所读版本，不计自身更新；墙钟时间与版本滞后不同。陈旧度上限限制滞后，但不会把异步训练变成同步更新。'),
 ('Seq2seq experiments',[5,12],'Teacher forcing supplies gold previous tokens in training; autoregressive inference uses generated history. Compute sweep size as a Cartesian product, distinguish it from completed random trials, and separate norm clipping, convergence evidence and causal ablations.','Teacher forcing 在训练中提供真实前 token；自回归推理使用生成历史。Sweep 空间为笛卡尔积，不等于实际随机试验数；还要区分范数裁剪、收敛证据和因果消融。'),
 ('Critical experimental reasoning',[1],'Tie a paper claim to its baseline, evidence and tested setting. A controlled proposal changes the claimed mechanism while matching data, model size and evaluation budget; multiple simultaneous improvements do not isolate one cause.','将论文主张对应到基线、证据和测试范围。受控实验改变目标机制，同时匹配数据、模型规模与评估预算；多个因素同时改善不能单独证明一个原因。')],
2:[
 ('Pipeline schedules',[6,8],'Trace GPipe, 1F1B and interleaved stages; distinguish ranks from virtual stages and DP replicas. Use the equal-stage forward model only under its stated assumptions. Compare schedules at matched effective batch, shape, precision and timing boundaries.','推演 GPipe、1F1B 与交错 stage，区分 rank、虚拟 stage 和 DP 副本。均衡 stage 的仅前向公式有明确前提；比较时应固定有效 batch、形状、精度与计时边界。'),
 ('Contrastive decoding',[17],'Within the expert plausibility set pE(v)>=alpha*max pE, maximize log pE-log pA. Ratios alone can favor an implausible token. Match token events across models and vary amateur temperature/context without changing the expert evaluation conditions.','在 pE(v)>=alpha*max pE 的 expert 可信集合中最大化 log pE-log pA；只看概率比可能选中不可信 token。模型间应对齐词表事件，改变 amateur 温度或上下文时保持 expert 条件不变。'),
 ('Prompt evaluation',[19,20,21],'Compare baseline, one-shot, two-shot and CoT with the same held-out items and generation protocol. Keep demonstrations separate from evaluated answers, retain raw outputs and parse final numbers independently. One example cannot establish benchmark-wide superiority.','在相同测试题与生成协议下比较 baseline、one-shot、two-shot 和 CoT。示例不能泄露测试答案；应保留原输出并独立解析最终数值。单题结果不能证明整体 benchmark 优势。'),
 ('Graph retrieval',[25],'For manual NSW/HNSW tasks, specify insertion order, neighbors, sampled levels, pruning and ties; record actual traversal paths. Compare against brute-force distances, calculate recall with the correct denominator, and amortize build cost over the workload.','手算 NSW/HNSW 时要说明插入顺序、邻居、随机层级、裁剪和并列规则，并记录真实遍历。用穷举距离作基准，按正确分母计算召回率，并把建图成本摊入工作量。')],
3:[
 ('ROUGE implementation',[45],'Normalize tokens under the prescribed rules and split sentences before removing punctuation. Compute LCS P/R/F1, union reference positions for Lsum and globally clip token hits. Validate against nontrivial oracle pairs and score only generated continuations on matched examples.','按指定规则规范化 token，并在去标点前分句。计算 LCS 的 P/R/F1，Lsum 合并参考位置后全局裁剪 token 命中；用非平凡样例核验 oracle，在相同样例上只评生成续写。'),
 ('Compute-optimal allocation',[30],'Apply C≈6ND and the classroom D≈20N rule with explicit units; solve N=sqrt(C/120). Distinguish fitted table estimates, actual trained models and lifecycle deployment tradeoffs. Longer training relative to the rule does not itself imply statistical overfitting.','明确单位后应用 C≈6ND、D≈20N，解得 N=sqrt(C/120)。区分拟合表格预测、实际训练配置与全生命周期部署权衡；相对该规律训练更久，不直接表示统计过拟合。'),
 ('Quantization and valid measurements',[28,45,48],'Derive symmetric scales and clip before casting; include scale overhead and weight errors by element count. Separate float/dynamic/static results, calibration and evaluation data. Corpus perplexity is exponentiated token-weighted NLL; forward milliseconds per input token are not decode TPOT.','推导对称 scale，并在类型转换前裁剪；计入 scale 开销，按元素数加权误差。区分浮点、动态和静态结果，分离校准与测试数据。语料 PPL 来自 token 加权 NLL 后取 exp，输入前向均摊耗时不是 decode TPOT。')],
4:[
 ('Full tuning and LoRA',[32,35,45],'Count optimizer updates with effective batch and tail handling, mask padded labels, and compare fresh shared bases on fixed validation items. Derive LoRA factor shapes, r(din+dout) and alpha/r. Choose ranks using quality, parameter/time/memory costs and run variation.','按有效 batch 与尾批规则算更新次数，屏蔽 padding 标签，在相同测试样例上比较全新共同基座。推导 LoRA 因子形状、r(din+dout)、alpha/r；依据质量、参数/时间/内存及运行波动选 rank。'),
 ('Function calling',[58],'Accurate schemas must match the real callable. Separate call generation, validation/execution and observed results; preserve units and entity identity. Independent lookups can run together, while downstream comparisons wait for their inputs.','准确 schema 必须匹配真实函数。区分调用生成、验证执行与观测结果，保留单位及实体身份；独立查询可并行，下游比较必须等待所需输入。'),
 ('Agent orchestration',[20,60],'A Supervisor needs constrained routes, evidence-bearing shared state, verification and bounded termination. Research and coding specialists have distinct roles. Diagnose the earliest faulty trace decision and ground success in actual execution, not plausible code or fluent final prose.','Supervisor 需要受约束路由、带证据共享状态、核验和有限终止；研究与编码角色各有分工。应定位轨迹中最早的错误，并用真实执行支持成功判断。')],
5:[
 ('Preference optimization',[35,50,52],'Keep prompt/chosen/rejected pairs aligned and hold out related prompts together. DPO minimizes -log sigmoid(beta*(deltaChosen-deltaRejected)) relative to a fixed reference. Match before/after generation and evaluate proxy margin separately from factuality or user utility.','保持 prompt/chosen/rejected 对齐，相关 prompt 应整体划分测试集。DPO 相对固定 reference 最小化 -log sigmoid(beta*(deltaChosen-deltaRejected))。前后生成条件保持一致，并将代理 margin 与事实性、用户效用分开评估。'),
 ('Serving benchmarks',[37,39,48],'Control actual input/output tokens, warm-up and engine construction boundaries. Distinguish aggregate throughput, per-request tails, streaming TTFT and inter-token TPOT. Device memory, reserved KV and configured memory fractions are different; select a feasible point under explicit latency/memory constraints.','控制实际输入输出 token、预热及 engine 创建边界；区分总吞吐、请求尾延迟、流式 TTFT 与 token 间 TPOT。设备内存、预留 KV 和配置内存比例不同；按明确延迟与内存约束选择可行配置。'),
 ('MCP tools and runtime',[58],'Initialize a live session before discovery and structured calls; check tool-level errors. Keep stdout for stdio protocol, validate resolved path containment, allowlist analysis operations and test actual file round trips. Separate tool runtime, client round trip and model-mediated end-to-end latency.','先初始化实时会话，再发现工具和发起结构化调用，并检查工具级错误。Stdio 的 stdout 留给协议；验证解析后路径包含关系、白名单分发分析操作、测试真实文件往返。区分工具耗时、client 往返与模型参与的端到端延迟。')]
}
for hw,rows in SUMMARIES.items():
 bank['homeworks'][hw-1]['summaries']=[dict(title=t,topics=ts,english=en,chinese=zh) for t,ts,en,zh in rows]
for hw in range(1,6):
 for problem in current['homeworks'][hw-1]['problems']:
  ids=[q['id'] for q in bank['questions'] if q.get('homework')==hw and q.get('problem')==problem['number'] and q['kind']=='choice']
  assert ids,(hw,problem['number']);bank['coverage'].append(dict(homework=hw,problem=problem['number'],title=problem['title'],questions=ids))
MC_REFS={
 'hw-exam-1-mc-02':'bias-decomposition','hw-exam-1-mc-03':'bias-decomposition+1/1/5','hw-exam-1-mc-14':'1/4/L1-1','hw-exam-1-mc-16':'1/3/5',
 'hw-exam-2-mc-01':'pipe-forward','hw-exam-2-mc-05':'head-width','hw-exam-2-mc-16':'euclidean-distance','hw-exam-2-mc-17':'current-2026-b5@0','hw-exam-2-mc-20':'recall-k',
 'hw-exam-3-mc-01':'current-2026-b7@1','hw-exam-3-mc-03':'3/1/A3','hw-exam-3-mc-09':'gopher-table','hw-exam-3-mc-10':'current-2026-b6@0',
 'hw-exam-4-mc-03':'global-batch','hw-exam-4-mc-05':'lora-count','hw-exam-4-mc-06':'lora-scale','hw-exam-4-mc-10':'temperature-conversion','hw-exam-4-mc-14':'output-throughput',
 'hw-exam-5-mc-02':'dpo-logit','hw-exam-5-mc-03':'adapter-reference','hw-exam-5-mc-05':'global-batch','hw-exam-5-mc-07':'prompt-holdout','hw-exam-5-mc-09':'output-throughput','hw-exam-5-mc-11':'tail-threshold','hw-exam-5-mc-16':'5/3/B1'}
for q in bank['questions']:
 if q['id'] in MC_REFS:q['evidence']=evidence_for(MC_REFS[q['id']])
# Supply precise extra principles to relevant new MCQs as well.
for q in bank['questions']:
 if q['kind']=='choice' and 'gradient vector' in q['prompt']:q['evidence']=[extra_ids['clip-norm']]
 if q['kind']=='choice' and 'smallest integer query count' in q['prompt']:q['evidence']=[extra_ids['ann-amortize']]
 if q['kind']=='choice' and 'TPOT=' in q['prompt']:q['evidence']=[extra_ids['output-tpot']]
(DEST/'exam-practice.json').write_text(json.dumps(bank,ensure_ascii=False,indent=2)+'\n')
print('Generated',len(bank['questions']),'new questions;',len(bank['coverage']),'covered source problems; 12 choice-input Quiz questions.')
