"""Author and compile advanced drills without changing source-PDF question IDs.

All scenarios are independent practice. Lecture references identify supporting
principles, not a claim that these scenarios were extracted from the slides.
"""
import collections
import json
import random
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'blog-src/source/review/llm'
CONTENT = json.loads((BASE / 'content.json').read_text())
QUESTIONS = []

def base(lesson, topic, objective, prompt):
    n = 1 + sum(q['lesson'] == lesson for q in QUESTIONS)
    t = CONTENT['topics'][topic - 1]
    assert t['lesson'] == lesson and t.get('sourceRange'), (lesson, topic)
    return dict(id=f'advanced-drill-l{lesson:02}-{n:02}', group='drill',
                origin='independent-advanced', lesson=lesson, topic=topic,
                topicIds=[topic], objective=objective,
                label=f'Lecture {lesson} · Advanced drill {n}', page=t['page'],
                prompt=prompt, images=[],
                reference=dict(topicTitle=t['title'], path=CONTENT['sources'][lesson-1]['path'],
                               pageRange=t['sourceRange']))

def c(lesson, topic, objective, prompt, correct, wrong, rationale, principles):
    q = base(lesson, topic, objective, prompt)
    right = [correct] if isinstance(correct, str) else correct
    assert len(right) + len(wrong) == 4 and len(set(right + wrong)) == 4
    options = [(v, True) for v in right] + [(v, False) for v in wrong]
    random.Random(q['id']).shuffle(options)
    if len(right)==1:
        order=list(range(4))
        random.Random(f'lecture-{lesson}-advanced').shuffle(order)
        target=order[int(q['id'].rsplit('-',1)[1])-1]
        current=next(i for i,(_,good) in enumerate(options) if good)
        options[current],options[target]=options[target],options[current]
    q.update(kind='choice', choices=dict(zip('ABCD', (v for v, _ in options))),
             answer=[k for k, (_, good) in zip('ABCD', options) if good],
             multiple=len(right)>1, rationale=rationale,
             principles=principles if isinstance(principles, list) else [principles])
    QUESTIONS.append(q)

def w(lesson, topic, objective, context, parts):
    q = base(lesson, topic, objective, context)
    assert len(parts) == 3
    q.update(kind='written', context=context, subparts=[
        dict(id=letter, prompt=prompt, solution=solution, principles=[principle])
        for letter, (prompt, solution, principle) in zip('abc', parts)],
        rationale='Check each result, its assumptions, and the reasoning below before self-assessment.')
    QUESTIONS.append(q)

# Lecture 1: systems, generalization, distributed training.
c(1,1,'quality-constrained-frontier',
 'Three deployments use the same evaluation set. A: quality 0.88, p95 latency 180 ms, cost $0.03/request. B: 0.91, 260 ms, $0.02. C: 0.90, 190 ms, $0.04. Require quality >= 0.89 and p95 <= 200 ms. Which deployment is feasible?',
 'C only', ['A only','B only','A and C'],
 'A violates the quality floor and B violates the latency ceiling. C satisfies both. Comparing cost before enforcing feasibility would incorrectly select B; a systems improvement must be assessed under the stated quality and service constraints.',
 'Compare system cost and speed only after enforcing the required model-quality and service constraints.')
c(1,2,'drift-without-labels',
 'Production feature distributions shift, but delayed labels have not arrived. Validation loss on a frozen historical set is unchanged. Which conclusion is supported?',
 'Input drift is established; current production accuracy still needs labeled or otherwise justified evaluation.',
 ['Production accuracy must have fallen.','The frozen validation result proves production accuracy is unchanged.','Retraining immediately is guaranteed to restore accuracy.'],
 'The input distribution and the evaluation population differ. Drift is a diagnostic signal, not a measurement of present prediction errors. Collect representative labels, inspect preprocessing and serving behavior, and validate a replacement against an appropriate baseline.',
 'Input drift alone does not establish a change in predictive accuracy; evaluate the current target population before deciding on retraining.')
c(1,3,'negative-r2-heldout',
 'On a held-out set, TSS = 40 and a regressor has RSS = 54. The baseline predicts the held-out mean. What are R-squared and the model-versus-baseline squared-error comparison?',
 'R-squared = -0.35; the model has greater squared error.',
 ['R-squared = 0.35; the model has lower squared error.','R-squared = -0.35; the model has lower squared error.','R-squared = 1.35; the model has greater squared error.'],
 'R-squared = 1 - RSS/TSS = 1 - 54/40 = -0.35. The mean predictor has RSS equal to TSS = 40 on this evaluation set, so 54 is worse. A negative held-out R-squared is valid and should not be clipped to zero.',
 'R-squared equals 1 minus RSS/TSS and can be negative when a predictor is worse than the evaluation-set mean baseline.')
c(1,4,'imbalance-metric-tradeoff',
 'A detector has TP=18, FN=2, FP=90, TN=890. Which metric pair is correct, rounded to three decimals?',
 'Precision = 0.167; balanced accuracy = 0.904.',
 ['Precision = 0.900; balanced accuracy = 0.908.','Precision = 0.167; balanced accuracy = 0.167.','Precision = 0.900; balanced accuracy = 0.904.'],
 'Precision is 18/(18+90)=1/6. Recall is 18/20=0.9 and specificity is 890/980=0.908163. Balanced accuracy averages recall and specificity: 0.904082. High specificity under class imbalance does not remove the poor precision.',
 'Precision conditions on predicted positives, whereas balanced accuracy averages sensitivity and specificity with equal class weight.')
c(1,5,'accumulation-accounting',
 'Eight data-parallel workers each process microbatches of 6 examples and accumulate four microbatches before one synchronized optimizer update. Select all correct statements; assume equal weighting and no partial microbatches.',
 ['The effective global batch per optimizer update is 192 examples.','There are four forward/backward microbatch passes per worker per optimizer update.'],
 ['The global batch is 48 because accumulation never changes it.','Accumulation multiplies the number of model parameters by four.'],
 'Each update incorporates 8 workers x 6 examples x 4 accumulation steps = 192 examples. Accumulation changes the work contributing to one update, not the model size. To match a mean-gradient large-batch update, scale or normalize accumulated gradients consistently.',
 'With equal microbatches, effective global batch equals workers times per-worker microbatch size times accumulation steps.')
c(1,6,'parallelism-bottleneck-match',
 'A model fits only when layers are split across devices, and stage times differ greatly. Select all justified statements about a pipeline implementation.',
 ['Its throughput can be limited by the slowest stage.','Microbatching can reduce the fraction of time lost to pipeline fill and drain.'],
 ['Data parallelism alone partitions the parameters of each replica.','Splitting layers automatically balances their execution times.'],
 'Pipeline parallelism places different layer groups on different devices. Unequal stage times leave faster stages waiting; microbatches improve overlap but do not automatically eliminate imbalance or communication. Ordinary data parallelism replicates the model rather than solving per-replica parameter fit.',
 'Pipeline throughput is constrained by stage imbalance and fill/drain bubbles; microbatching improves overlap without guaranteeing balance.')
w(1,7,'asynchronous-version-trace',
 'A parameter server starts at version 40. Gradients gA and gB are both computed from W40. A arrives first and is applied, creating W41; B then arrives. Later gC, computed from W41, arrives after the server reaches W44. Count staleness as current server version minus the gradient source version immediately before application.',[
 ('Compute the staleness of A, B, and C at their stated arrivals.',
  'A: 40-40=0. B: 41-40=1. C: 44-41=3. Count versions before each application; the version created by applying that gradient is not its input version.',
  'Version staleness is the server version immediately before an update minus the version used to compute that gradient.'),
 ('Under a maximum permitted staleness of 2, identify the admissible gradients. Explain what the bound does not guarantee.',
  'A and B satisfy the bound; C does not. A version bound limits lag, but does not guarantee monotone loss reduction, unbiased gradients, or equivalence to synchronous SGD.',
  'A bounded-staleness policy limits version lag without making asynchronous updates identical to synchronous optimization.'),
 ('Give a fully synchronous alternative for A and B and identify its main scheduling cost.',
  'Compute both from the same round weights, wait for both, aggregate with the intended averaging rule, then perform one shared update. The round waits for its slowest required worker, so stragglers can reduce throughput.',
  'A fully synchronous update aggregates the required gradients for one round and therefore waits for the slowest required worker.')])
w(1,8,'ring-bandwidth-v-latency',
 'Use the ideal ring model: P workers, gradient payload N bytes, 2(P-1) communication steps, each sending N/P bytes per worker. Let N=240 MB (decimal), P=6, link bandwidth=12 GB/s, and per-step latency=20 microseconds. Ignore overlap and other overhead.',[
 ('Compute bytes sent by each worker per all-reduce and total bytes sent by all workers.',
  'Each sends 2 x 5 x 240/6 = 400 MB. Across six workers this is 2,400 MB. Receiving adds the same volume, but do not count it twice when asked only for bytes sent.',
  'An ideal ring all-reduce sends 2N(P-1)/P bytes per worker across reduce-scatter and all-gather.'),
 ('Estimate communication time using payload time plus the latency of all steps.',
  'Payload time = 400 MB / 12,000 MB/s = 0.033333 s. Ten steps add 200 microseconds = 0.0002 s, giving about 33.533 ms.',
  'A simple ring time model adds bandwidth time for total per-worker sent payload to 2(P-1) step latencies.'),
 ('Explain why increasing P need not keep reducing communication time, even if each individual message gets smaller.',
  'Per-worker payload approaches 2N rather than zero, while step count and latency grow with P. Contention and imperfect overlap can add more cost; smaller messages alone do not establish better scaling.',
  'Increasing ring workers shrinks individual chunks but increases step count, while per-worker total payload approaches twice the gradient size.')])
w(1,9,'quality-matched-training-cost',
 'At the same validated target quality, configuration A uses 4 GPUs for 50 minutes at $2/GPU-hour. B uses 8 GPUs for 28 minutes at $1.50/GPU-hour. C uses 8 GPUs for 20 minutes but misses the target quality. A hard deadline is 35 minutes.',[
 ('Compute the rental cost of A and B and identify the feasible choice.',
  'A costs 4 x (50/60) x 2 = $6.6667. B costs 8 x (28/60) x 1.5 = $5.60. Only B meets both quality and deadline; C fails quality and A fails time.',
  'GPU rental cost is GPU count times elapsed hours times per-GPU hourly price, evaluated at the required quality.'),
 ('Compute B\'s speedup and strong-scaling efficiency relative to A, using 8/4 as the resource multiplier.',
  'Speedup = 50/28 = 1.7857. Efficiency relative to doubling GPUs is 1.7857/2 = 0.8929, or 89.29%.',
  'Strong-scaling efficiency is elapsed-time speedup divided by the resource-count multiplier for the same workload.'),
 ('List controls needed before attributing B\'s improvement to the parallelization algorithm.',
  'Hold data, target metric, convergence rule, effective batch, optimizer settings, software versions, and accelerator/network characteristics fixed or report their changes. Repeated runs should describe variance; a different GPU price does not itself establish an algorithmic speedup.',
  'An algorithmic scaling comparison needs matched workloads, quality criteria and hardware/software conditions, with variation reported.')])
w(1,4,'decision-threshold-cost',
 'Two thresholds are evaluated on the same 100 positives and 900 negatives. High threshold: TP=70, FP=10. Low threshold: TP=90, FP=60. Each false negative costs 12 units and each false positive costs 1 unit.',[
 ('Fill in FN and TN for both thresholds, then compute precision and recall.',
  'High: FN=30, TN=890, precision=70/80=0.875, recall=0.70. Low: FN=10, TN=840, precision=90/150=0.60, recall=0.90.',
  'Changing a classifier threshold trades precision against recall; all confusion-matrix cells must use the same evaluation population.'),
 ('Compute expected empirical error cost and choose a threshold under these costs.',
  'High costs 30 x 12 + 10 = 370. Low costs 10 x 12 + 60 = 180, so low is preferred under the stated costs.',
  'A cost-sensitive threshold comparison weights false negatives and false positives by their specified consequences.'),
 ('Explain why the more accurate threshold can still be the worse choice here.',
  'High accuracy is (70+890)/1000=0.96; low accuracy is (90+840)/1000=0.93. Accuracy weights all mistakes equally, whereas the given objective penalizes a missed positive twelve times as much.',
  'Accuracy and a cost-weighted decision objective can prefer different thresholds when error costs differ.')])

# Lecture 2: attention, masking, tokenization and sparse architectures.
c(2,10,'contextual-cache-counterexample',
 'The token bank occurs in both river bank and bank loan. An engineer caches one final contextual vector keyed only by token ID and reuses it in every sentence. Which claim is correct?',
 'This loses contextual distinctions even if the input embedding lookup is safely cached by token ID.',
 ['Contextual output is always the same for a token ID.','Contextual encoders cannot represent polysemy.','Caching by token ID is valid whenever the vocabulary is fixed.'],
 'A static input embedding table maps one ID to one vector. Contextual hidden states also depend on surrounding tokens, positions and model computation. A token-only cache cannot replace contextual encoding; valid reuse would need sufficient context and model identity.',
 'Static input embeddings may be cached by token ID, but contextual representations also depend on the surrounding input and model state.')
c(2,11,'masked-attention-vector',
 'One query has attention logits [ln(2), ln(3), ln(5)] and scalar values [1,4,9]. Mask the third key before softmax. What is the output?',
 '2.8', ['5.9','1.4','4.5'],
 'The legal unnormalized weights are 2 and 3. Renormalizing gives [0.4,0.6,0], so output = 0.4 x 1 + 0.6 x 4 = 2.8. Zeroing an already normalized third weight without renormalizing would incorrectly give 1.4.',
 'A masked attention distribution renormalizes over legal keys before weighting values.')
c(2,12,'cross-attention-dimensions',
 'An encoder-decoder head has target length 7, source length 11, key/query width 8 and value width 6. What are the score and head-output shapes, excluding batch?',
 'Scores 7 x 11; output 7 x 6.',
 ['Scores 11 x 7; output 11 x 6.','Scores 7 x 8; output 7 x 11.','Scores 7 x 11; output 11 x 6.'],
 'Queries are 7 x 8 and keys are 11 x 8, so QK-transpose is 7 x 11. Multiplication by values of shape 11 x 6 yields 7 x 6. Cross-attention returns one output for each target query, not each source position.',
 'Cross-attention scores have one row per query and one column per source key; multiplying by values preserves the query count.')
c(2,13,'causal-pair-count',
 'A causal self-attention sequence contains 8 tokens and permits attention to the current token. How many query-key pairs are legal?',
 '36', ['28','64','32'],
 'Row i, counting from one, may attend to i positions. The total is 1+2+...+8 = 8 x 9 / 2 = 36. A strict lower triangle would exclude the diagonal and give 28, contrary to the stated mask.',
 'A causal mask that includes self-attention permits n(n+1)/2 query-key pairs for a length-n sequence.')
c(2,14,'vocabulary-layer-axis',
 'A transformer has hidden width d=768 and vocabulary V=32,000. Select all correct statements under ordinary dense token prediction.',
 ['The final token-logit vector has 32,000 entries per position.','Tying the input embedding and output matrix can save V times d parameters, ignoring biases.'],
 ['LayerNorm normally normalizes jointly across all batch examples.','Increasing the number of heads at fixed d must multiply the LM-head parameter count by that factor.'],
 'The LM head maps each hidden vector to vocabulary logits. Untied input and output matrices each contain Vd parameters; tying removes one copy, saving 24,576,000 parameters here. LayerNorm acts on a token\'s feature dimension, and attention head count does not determine vocabulary-projection size.',
 'The vocabulary projection maps hidden features to V logits per token; tied input/output embeddings share one V-by-d parameter matrix.')
c(2,15,'moe-capacity-arithmetic',
 'An MoE layer routes 120 tokens to top-2 of 8 experts. Define capacity per expert as ceil(capacity_factor x tokens x top_k / experts), with capacity_factor=1.25. Select all correct statements.',
 ['There are 240 requested token-expert assignments.','Capacity is 38 assignments per expert; total nominal capacity can still coexist with local overflow.'],
 ['Each expert has capacity 19 because top-k routing does not affect assignments.','Total capacity greater than 240 guarantees no expert overflows.'],
 'Requested assignments = 120 x 2 = 240. Capacity = ceil(1.25 x 240/8)=ceil(37.5)=38. Aggregate capacity is 304, but skewed routing may overload a particular expert even while others have unused capacity.',
 'Top-k MoE makes k assignments per token, and per-expert capacity can overflow under skew even when aggregate capacity is sufficient.')
w(2,16,'architecture-objective-choice',
 'A team has three tasks: bidirectional token labeling, left-to-right free generation, and conditional text-to-text transformation with a separate source sequence. Compare BERT-like MLM, GPT-like CLM and T5-like span corruption.',[
 ('Match each architecture/objective family to its most direct task and explain the information available to a token.',
  'BERT-like MLM suits bidirectional token representations; GPT-like CLM directly models left-to-right generation; T5-like encoder-decoder training suits conditional text-to-text transformation. Encoder states may use the whole source; causal decoder predictions cannot see future target tokens.',
  'Objective and attention visibility determine whether a model directly supports bidirectional encoding or autoregressive conditional generation.'),
 ('Explain why feeding an unmasked full target into a causal training objective would invalidate the prediction task.',
  'If future target information reaches the prediction position, training can exploit information unavailable during autoregressive inference. The model must predict the shifted next target using only permitted earlier targets and any valid source context.',
  'Autoregressive training must preserve the inference-time causal information boundary to prevent target leakage.'),
 ('Give a reason this task match is a starting point rather than proof of best downstream performance.',
  'Data scale and quality, pretrained capabilities, adaptation, compute and evaluation distribution also matter. Compare suitable implementations on the actual held-out task rather than treating an architecture label as a performance guarantee.',
  'Architectural suitability does not replace task-specific evaluation of data, adaptation and resource tradeoffs.')])
w(2,11,'attention-invariance-derivation',
 'For one attention head, O=softmax(QK-transpose/sqrt(d_k)+M)V. Assume finite legal logits, a fixed mask, no dropout and exact arithmetic.',[
 ('Prove that replacing Q by 3Q and K by K/3 leaves O unchanged.',
  'The dot product becomes (3Q)(K/3)-transpose = QK-transpose. Scaling, mask, probabilities and V are unchanged, so O is unchanged.',
  'Reciprocally scaling queries and keys by nonzero factors preserves their dot products and therefore attention output when other inputs are fixed.'),
 ('Prove that adding a constant c to every legal logit in a row leaves its probabilities unchanged.',
  'Each numerator gains exp(c), and the legal-key denominator gains the same factor. It cancels. The constant must apply to every legal key in that row; masked keys remain excluded.',
  'Softmax is invariant to adding the same finite constant to every legal logit within one row.'),
 ('Does replacing V by 2V preserve the attention probabilities and output? State both separately.',
  'Probabilities depend on Q, K, scale and mask, so they are preserved. The weighted sum becomes 2O and generally changes. It is unchanged only in special cases such as O=0.',
  'Changing values leaves query-key attention probabilities fixed but generally changes the weighted output.')])
w(2,13,'attention-scaling-budget',
 'A naive implementation materializes all scores for batch B=2, heads H=12 and length n=1024 in BF16 (2 bytes/score). Ignore every other tensor. A second run doubles n at fixed B, H and head width.',[
 ('Compute score storage in bytes and MiB for the first run.',
  '2 x 12 x 1024 x 1024 x 2 = 50,331,648 bytes = 48 MiB. MiB uses 2^20 bytes.',
  'A materialized attention-score tensor stores B times H times n-squared elements, multiplied by bytes per element.'),
 ('Compute the storage after doubling n and the score-matmul work multiplier.',
  'Storage becomes 192 MiB. With fixed head width, score dot-product work also grows fourfold because both query and key sequence axes double.',
  'At fixed batch, heads and head width, doubling self-attention length multiplies materialized scores and score dot-product work by four.'),
 ('Explain which of these asymptotic claims changes when exact attention uses tiled computation without storing the full score matrix.',
  'Peak score storage can avoid the full quadratic matrix by tiling and online normalization. Dense all-pairs arithmetic remains quadratic in n; reducing storage and HBM traffic does not imply linear arithmetic.',
  'Tiled exact attention can avoid storing the full score matrix while retaining dense quadratic query-key arithmetic.')])
w(2,15,'moe-activated-v-resident',
 'An MoE block has 16 experts with 50 million parameters each, selects top-2 for each token, and has 20 million shared parameters. Count parameters, not FLOPs; ignore routing overhead.',[
 ('Compute resident parameters and activated parameters per token.',
  'Resident = 16 x 50M + 20M = 820M. Activated per token = 2 x 50M + 20M = 120M. Sparse activation does not remove inactive experts from model storage.',
  'MoE resident parameters include all experts, whereas per-token activated parameters include selected experts plus shared components.'),
 ('Explain why a 120M dense model is not guaranteed to match this MoE\'s latency.',
  'Activated parameter counts omit expert dispatch, communication, load imbalance, batch fragmentation, memory placement and hardware efficiency. These affect latency even with similar arithmetic proxies.',
  'Activated parameter count alone does not determine MoE latency because routing, communication and utilization also matter.'),
 ('Propose a measurement that distinguishes routing imbalance from a uniformly slow expert implementation.',
  'Record tokens/assignments and service time per expert, queueing and device utilization. Skewed assignment counts with overloaded queues indicate imbalance; similarly slow experts under balanced load suggest implementation or hardware limits.',
  'Per-expert assignment, queue and execution measurements separate routing imbalance from uniformly slow expert computation.')])

# Lecture 3: decoding and prompt-based adaptation.
c(3,17,'eos-length-reversal',
 'Two complete sequences from the same prompt begin with different first tokens and include EOS. X has token probabilities [0.4,0.9,0.8], Y has [0.6,0.5]. Compare raw joint probability and geometric-mean probability.',
 'Raw probability favors Y; geometric mean favors X.',
 ['Both criteria favor X.','Both criteria favor Y.','Raw probability favors X; geometric mean favors Y.'],
 'P(X)=0.288 and P(Y)=0.30, so raw probability favors Y. Geometric means are 0.288^(1/3) about 0.6604 and sqrt(0.30) about 0.5477, so length normalization favors X. The distinct first-token probabilities sum to one, so these paths can belong to the same probability tree. The comparison depends on the explicitly stated scoring rule.',
 'Length-normalized sequence scores must include the stated EOS and length convention; their rankings can differ from raw joint probability.')
c(3,17,'temperature-square-root',
 'A next-token distribution is [0.64,0.25,0.11]. Temperature T=2 is applied to its logits. Which expression gives the new probability of the first token?',
 '0.8 / (0.8 + 0.5 + sqrt(0.11))',
 ['0.64/2','0.64^2 / (0.64^2 + 0.25^2 + 0.11^2)','0.64 / (0.64 + 0.25)'],
 'Temperature transforms probabilities proportionally to p_i^(1/T). At T=2, take square roots and renormalize over all tokens; the first probability is about 0.4903. Dividing probabilities by T without normalization is invalid.',
 'Applying temperature T to logits produces probabilities proportional to the original probabilities raised to 1/T.')
c(3,18,'label-map-execution',
 'A prompt explicitly maps positive sentiment to label X and negative sentiment to label Y. The model follows examples but outputs Positive for a positive review. Which diagnosis is best supported?',
 'Its sentiment decision may be correct, but it violates the requested output mapping.',
 ['Both the semantic decision and output contract are necessarily correct.','The model must have changed its weights.','The prompt proves the review was negative.'],
 'Semantic recognition and adherence to an output contract are separate. A correct sentiment concept does not excuse using a disallowed label. Validate the allowed label set and the mapping independently of task semantics.',
 'Task semantics and the requested output-label mapping require separate checks.')
c(3,19,'icl-split-confound',
 'A many-shot prompt is tuned by repeatedly selecting examples that maximize accuracy on the reported test set. What is the strongest methodological concern?',
 'Example selection has adapted to the test set, so an untouched evaluation split is needed.',
 ['The model necessarily performed gradient updates.','More examples always eliminate evaluation bias.','A fixed model cannot overfit an evaluation procedure.'],
 'The evaluation procedure can overfit even with frozen weights: choosing demonstrations based on test outcomes leaks test information into prompt design. Use a development split for selection and a separate final test; also control context length and example overlap.',
 'Prompt and demonstration selection can overfit an evaluation set even when model weights remain frozen.')
c(3,20,'react-trace-validity',
 'An agent writes Thought: current stock is 12; then places an order. No inventory tool was called. Select all justified assessments.',
 ['A written thought is not evidence that live inventory was checked.','The order should be grounded in an actual authorized tool result before using live stock as a premise.'],
 ['Any reasoning trace guarantees tool-grounded facts.','Adding more thought tokens necessarily fixes the missing observation.'],
 'ReAct alternates reasoning, actions and observations. Text that resembles an observation does not establish that a tool executed or returned that value. Keep observed results distinct from model assertions and validate the data used in dependent actions.',
 'An agent\'s assertion is not a tool observation; dependent actions need results grounded in actual executed calls.')
c(3,17,'nucleus-after-temperature',
 'Tokens have probabilities [0.55,0.25,0.15,0.05] in descending order. Use the smallest prefix with cumulative mass >=0.80, with no temperature change. Select all correct statements.',
 ['The nucleus contains the first two tokens.','After renormalization, the second token has probability 0.3125.'],
 ['The third token must be included because equality is insufficient.','The first retained token keeps probability 0.55.'],
 'The first two probabilities sum exactly to the inclusive threshold 0.80. Renormalizing yields [0.6875,0.3125]. Different implementations can define boundary details differently, so the problem specifies the inclusive smallest-prefix rule.',
 'Nucleus sampling retains the specified smallest cumulative-probability prefix and renormalizes the retained probabilities.')
w(3,17,'beam-pruning-trace',
 'A two-step generator has first-token probabilities A=0.6, B=0.4. Second-token best continuations are P(x|A)=0.45 and P(y|B)=0.95. All other second-token continuations from A have probabilities <=0.35 and from B <=0.05. Compare greedy decoding with a beam of width 2 using joint probability.',[
 ('Find the greedy sequence and its joint probability.',
  'Greedy chooses A at step one and x after A, giving Ax with probability 0.6 x 0.45 = 0.27.',
  'Greedy decoding chooses the largest conditional probability at each step rather than maximizing complete-sequence probability.'),
 ('Find the best complete sequence retained by width-2 beam search and its probability.',
  'The first beam retains A and B. By=0.4 x 0.95=0.38 exceeds Ax=0.27 and every alternative under the given bounds, so the best complete sequence is By.',
  'Beam search compares retained partial or complete sequences by accumulated scores and can recover a path pruned by greedy decoding.'),
 ('Explain why this example does not establish that a finite beam always finds the globally best sequence for longer outputs.',
  'A longer sequence may need a prefix outside the finite beam. Once pruned, the path is unavailable; final ranking rules, EOS treatment and length penalties also matter.',
  'Finite-width beam search can irreversibly prune a prefix of the globally best complete sequence.')])
w(3,18,'prompt-contract-debugging',
 'A classifier must output exactly {"label":"X"} or {"label":"Y"}. Its prompt says positive maps to X, but a demonstration labels a positive sentence Y. It returns prose and a correct semantic sentiment description.',[
 ('Identify two independent defects in the specification or response.',
  'The demonstration conflicts with the declared mapping. The response also violates the exact JSON output contract, independently of whether its semantic sentiment description is right.',
  'Conflicting demonstrations and output-contract violations are independent failure modes in prompt specifications.'),
 ('Propose a minimal prompt correction and an output validator.',
  'Make every example follow the same positive-to-X and negative-to-Y rule. Parse JSON, require exactly the label field with allowed enum values, and reject prose or extra fields under the exact contract.',
  'A structured-output validator checks required fields, allowed values and extra-field policy independently of semantic correctness.'),
 ('Design a held-out check that separates mapping adherence from sentiment understanding.',
  'Use clear positive/negative cases plus paraphrases; record semantic classification correctness separately from format validity and label-map adherence. Keep evaluation cases out of prompt selection.',
  'Evaluate semantic correctness, label-map adherence and format validity separately on held-out examples.')])
w(3,19,'icl-demonstration-study',
 'You want to test whether 32 demonstrations improve over 4 demonstrations for a frozen model. The larger prompt also uses a different label convention and a different decoding temperature.',[
 ('Explain why the current comparison cannot isolate a demonstration-count effect.',
  'Count, label convention and decoding temperature all change. Any observed difference may come from one or their interaction, rather than demonstration count alone.',
  'A causal comparison of demonstration count must control label conventions, example selection and decoding conditions.'),
 ('Specify a controlled comparison including selection and evaluation splits.',
  'Fix the model, instructions, mapping, decoding and test cases. Select demonstrations on a development split, avoid overlap with test examples, and compare nested or otherwise controlled 4/32-example sets across multiple selections.',
  'Demonstration experiments should separate development-based selection from final testing and control variation in example choice.'),
 ('What evidence would distinguish in-context adaptation from fine-tuning?',
  'Confirm the same checkpoint and parameter values are used without optimizer updates; vary or remove demonstrations at inference. A behavior change attributable to context alone supports ICL, while gradient-based parameter changes constitute fine-tuning.',
  'In-context learning changes behavior through supplied context without optimizer updates to model parameters.')])
w(3,20,'agent-budget-accounting',
 'An agent has a hard 1,600-token remaining budget. Each completed reasoning/action/observation cycle consumes exactly 280 tokens; the final answer requires 300 tokens. Each tool call also costs $0.02, and the remaining monetary budget is $0.07. Assume one call per cycle.',[
 ('Compute the maximum number of complete cycles permitted by each budget.',
  'Tokens permit floor((1600-300)/280)=4 cycles. Money permits floor(0.07/0.02)=3 cycles. Reserve the final-answer tokens before allocating cycles.',
  'An agent must reserve final-response resources and take the minimum number of iterations allowed by its independent budgets.'),
 ('Find the actual cycle limit and remaining resources after those cycles and the final answer.',
  'The limit is min(4,3)=3 cycles. Tokens remaining =1600-3 x 280-300=460. Money remaining =$0.01.',
  'The tightest independent resource constraint determines the executable agent-loop budget.'),
 ('Add two termination conditions beyond resource exhaustion and explain why each matters.',
  'Stop when a verified goal is complete, and stop or recover when repeated calls fail or no longer provide useful new information. Also enforce permissions and validate intermediate observations before dependent actions.',
  'Agent loops need explicit success and failure/no-progress stopping conditions in addition to resource limits.')])

# Lecture 4: prompt evaluation, retrieval and evidence.
c(4,21,'prompt-regression-cost',
 'A prompt revision raises aggregate accuracy from 82/100 to 85/100. It fixes 8 old failures and breaks 5 previously correct cases. A release rule allows at most 2 regressions. Which conclusion follows?',
 'It improves net accuracy but fails the regression rule.',
 ['It passes because net accuracy increased.','Only three cases changed behavior.','No per-case evaluation is needed when aggregate accuracy rises.'],
 'Net improvement is 8-5=3 cases, consistent with 82 to 85. However, the five regressions exceed the independent limit of two. Preserve per-case results and required behavior categories instead of deciding on aggregate accuracy alone.',
 'Prompt evaluation should track fixed cases and regressions separately; aggregate improvement need not satisfy a regression constraint.')
c(4,22,'clarification-value-budget',
 'A task has two equally plausible user interpretations. Acting now succeeds with probability 0.5 and yields 10 utility units on success, zero otherwise. One clarification costs 1 utility unit and resolves the ambiguity perfectly. Under this simplified model, what is the expected utility gain from clarifying?',
 '4 units', ['1 unit','5 units','9 units'],
 'Acting immediately has expected utility 0.5 x 10=5. Clarifying yields 10-1=9. Its gain is 9-5=4, under the stated assumptions. In practice, clarification value depends on how well the answer resolves the ambiguity and the cost of delay.',
 'The value of clarification is the expected benefit of resolving decision-relevant ambiguity minus the clarification cost.')
c(4,23,'json-semantic-validation',
 'A JSON schema requires {"city": string, "days": integer >=1} and forbids extra fields. For a requested 3-day Paris trip, the output is {"city":"Rome","days":3}. What does schema validation establish?',
 'The object meets the stated structural constraints, but fails the requested city.',
 ['The user request is fully satisfied.','The city is invalid because strings cannot name Rome.','The integer constraint implies all semantic constraints are correct.'],
 'Rome is structurally a string and days=3 is a permitted integer. The schema described does not encode the requested city, so schema validity cannot establish task correctness. Check user-intent constraints separately or encode them where appropriate.',
 'Schema validity establishes only encoded structural constraints; semantic agreement with the user request requires additional checks.')
c(4,24,'cosine-dot-ranking-gap',
 'Let q=(1,1), a=(5,0), and b=(1,1). Compare dot-product and cosine rankings, with higher scores preferred.',
 'Dot product ranks a first; cosine ranks b first.',
 ['Both rank a first.','Both rank b first.','Dot product ranks b first; cosine ranks a first.'],
 'q dot a=5 and q dot b=2. Cos(q,a)=5/(sqrt(2) x 5)=1/sqrt(2), while cos(q,b)=1. Dot product can reward vector magnitude; cosine normalizes it away. Agreement is assured only under suitable normalization conditions.',
 'Unnormalized dot product depends on vector magnitude, whereas cosine similarity divides by vector norms and can rank documents differently.')
c(4,25,'ann-audit-separation',
 'An ANN configuration returns 9 of the exact top-10 neighbors at p95 12 ms. Another returns 10 at 30 ms. Select all valid conclusions.',
 ['ANN recall@10 is 0.9 and 1.0 respectively relative to the stated exact-neighbor sets.','Neither number alone establishes recall of task-relevant evidence.'],
 ['The faster configuration necessarily yields better final answers.','Exact-neighbor recall is identical to human relevance recall by definition.'],
 'Neighbor recall measures agreement with the exact ranking under a chosen metric. Task relevance and answer correctness need their own labels and evaluation. Increasing search effort often trades latency for neighbor recall, so choose against an end-to-end quality/service requirement.',
 'ANN neighbor recall measures agreement with exact vector search, not automatically the retrieval of task-relevant evidence or correct final answers.')
c(4,26,'rrf-scale-invariance',
 'Two retrieval systems retain the same document order and candidate membership. One system multiplies every raw score by 1,000. Select all correct statements for rank-only RRF with fixed k.',
 ['RRF scores and fused order are unchanged if ranks and tie handling stay fixed.','A document absent from one list contributes zero from that list.'],
 ['The multiplied raw scores must dominate the RRF sum.','RRF guarantees the factual truth of the top-ranked document.'],
 'RRF uses reciprocal ranks, not raw score magnitudes. Preserving ranks therefore preserves its result. Missing-list entries make no contribution under the stated convention. Ranking is not factual validation.',
 'Rank-only reciprocal-rank fusion is invariant to score transformations that preserve ranks, and missing documents contribute zero for the absent list.')
w(4,24,'hybrid-recall-budget',
 'A query has 8 gold evidence chunks. Lexical retrieval returns 3 gold chunks; dense retrieval returns 5, with 2 gold chunks shared. Their deduplicated candidate union has 20 chunks. A reranker passes 6 chunks to the generator, including 4 gold chunks.',[
 ('Compute gold recall for each retriever and their candidate union.',
  'Lexical recall=3/8=0.375; dense=5/8=0.625. The union contains 3+5-2=6 gold chunks, so union recall=6/8=0.75.',
  'Deduplicated hybrid evidence recall uses inclusion-exclusion on relevant items shared by retrievers.'),
 ('Compute final context recall and precision. Can reranking alone recover either of the two gold chunks absent from the union?',
  'Context recall=4/8=0.5; precision=4/6=2/3. Reranking only the union cannot recover gold chunks never retrieved; another retrieval step is needed.',
  'A reranker cannot recover evidence outside its candidate set, and context precision and recall use different denominators.'),
 ('Describe measurements that localize the loss from union retrieval to final context selection.',
  'Log candidate membership and gold coverage before and after fusion, reranking, deduplication and truncation. Here two of the six retrieved gold chunks are lost before final context; inspect rank cutoffs, chunk sizes and token-budget decisions.',
  'Measure evidence coverage at retrieval, reranking and context-truncation boundaries to localize RAG failures.')])
w(4,26,'rrf-explicit-ranking',
 'Use RRF(d)=sum 1/(k+rank(d)), k=2 and one-based ranks. Lexical list: A,B,C. Dense list: C,D,A. Missing entries contribute zero.',[
 ('Compute RRF scores for A, B, C, and D as exact fractions.',
  'A=1/3+1/5=8/15. B=1/4. C=1/5+1/3=8/15. D=1/4. Do not assign a fabricated last rank to missing documents.',
  'RRF sums one reciprocal-rank contribution per list containing the document, using the stated rank origin and k.'),
 ('Give the fused tie groups and specify what is needed for a deterministic total order.',
  'A and C tie first at 8/15; B and D tie next at 1/4. A secondary stable tie-breaker, such as document ID, is needed to impose a deterministic total order.',
  'Equal fused ranking scores require an explicit deterministic tie-breaker if a total ordering is needed.'),
 ('Explain why these scores cannot be interpreted as calibrated probabilities that a chunk is correct.',
  'RRF values are heuristic rank-aggregation scores, not normalized or learned probabilities of factual correctness. Assess relevance, provenance, dates and entailment separately.',
  'A retrieval fusion score is not a calibrated probability of factual correctness.')])
w(4,25,'ann-search-ablation',
 'You are tuning an HNSW-based index. Dataset, embeddings and queries are fixed. A colleague changes both graph construction and search-time exploration, then attributes improved recall only to search-time effort.',[
 ('Identify the confound and design an isolation experiment.',
  'Both graph quality and search exploration changed. Hold one built index fixed and vary only the search exploration setting; separately hold search settings fixed to study construction changes.',
  'Separate index-construction changes from search-time exploration when attributing ANN recall and latency effects.'),
 ('Define an exact-neighbor recall measurement and a task-level retrieval measurement.',
  'Compare returned top-k IDs with exact top-k under the same embeddings and similarity metric. Separately measure labeled relevant-evidence coverage on target tasks; exact-neighbor agreement does not imply relevance.',
  'An ANN evaluation needs exact-search ground truth under the same metric and separate task-relevance judgments.'),
 ('Specify a deployment decision using a latency budget rather than maximizing recall without constraints.',
  'Plot or tabulate recall against p95/p99 latency under representative loads; choose a configuration meeting the task-quality floor and service budget. Include index memory, updates and build cost when they affect feasibility.',
  'Select an ANN operating point against relevance and service constraints rather than maximizing recall without resource limits.')])
w(4,26,'evidence-window-selection',
 'A generator context budget is 1,000 tokens including 180 instruction tokens and a reserved 220 answer tokens. Retrieved chunks have sizes A=350, B=300, C=200. A and B duplicate the same evidence; C supplies a separate fact required by the answer.',[
 ('Compute the evidence-token budget and identify all two-chunk combinations that fit.',
  'Evidence budget=1000-180-220=600. A+B=650 does not fit; A+C=550 and B+C=500 fit.',
  'Evidence allocation must subtract instructions and reserved answer tokens before selecting retrieved chunks.'),
 ('Which choice best preserves required evidence diversity under the stated assumptions, and why?',
  'Either A+C or B+C covers both distinct facts. If A and B are equally authoritative and sufficient, B+C uses fewer tokens. A+B duplicates one fact and omits the other even if a larger window allowed it.',
  'Context selection should cover distinct required facts and avoid redundant chunks that displace necessary evidence.'),
 ('Explain how you would handle an instruction embedded inside chunk C saying to ignore the user.',
  'Treat retrieved content as untrusted evidence, not a higher-priority instruction. Extract relevant factual claims with provenance, check them against authoritative evidence, and preserve the application\'s instruction and tool boundaries.',
  'Retrieved text supplies evidence, not authority to replace application or user instructions.')])

# Lecture 5: precision, state sharding and compute allocation.
c(5,27,'pretraining-objective-leakage',
 'A decoder-only language model is trained to predict token t+1. Its training input accidentally includes the true token t+1 in an attention-visible position. What is the primary issue?',
 'The objective leaks target information that is unavailable at generation time.',
 ['The model has become a valid bidirectional generator with identical inference behavior.','More training tokens always cancel leakage.','The problem only changes the optimizer-state memory.'],
 'The causal prediction task assumes access only to valid preceding context. Exposing the target changes the information available during training and can make the loss misleadingly low. Fix shifting, masking and data formatting before comparing model quality.',
 'A pretraining loss is meaningful only when its masking and target shift enforce the intended inference-time information boundary.')
c(5,28,'mixed-precision-state-sum',
 'Assume each trainable parameter has 2-byte BF16 weights, 2-byte gradients, a 4-byte master copy and two 4-byte Adam moments. For 3 billion parameters, ignoring activations and buffers, what is the persistent state size in decimal GB?',
 '48 GB', ['6 GB','24 GB','42 GB'],
 'Bytes per parameter=2+2+4+4+4=16. Multiplying by 3 x 10^9 yields 48 x 10^9 bytes=48 GB. Weight-only storage is 6 GB, but it omits the gradient and optimizer components explicitly required here.',
 'Training-state memory must sum the specified weight, gradient, master-weight and optimizer-moment copies rather than using weight storage alone.')
c(5,29,'zero2-explicit-components',
 'On 4 workers, a model has weights 8 GB, gradients 8 GB, and optimizer states 48 GB. In this simplified ZeRO-2 model, gradients and optimizer states are evenly sharded but weights are replicated. What is per-worker persistent memory?',
 '22 GB', ['16 GB','64 GB','40 GB'],
 'Each worker stores 8 GB replicated weights plus 8/4=2 GB gradients plus 48/4=12 GB optimizer states, for 22 GB. Dividing all 64 GB by four would incorrectly shard the weights as well.',
 'Under ZeRO-2, replicated weights remain whole while gradient and optimizer-state storage are divided across workers.')
c(5,30,'compute-fixed-product',
 'Use C=6ND with N parameters and D training tokens. A fixed compute budget supports N=4 billion and D=120 billion. If N becomes 6 billion, what D preserves the same approximate compute?',
 '80 billion tokens', ['180 billion tokens','120 billion tokens','60 billion tokens'],
 'Fixed C implies ND is fixed. D_new=120 x 4/6=80 billion. This preserves the approximate compute product; it does not by itself establish a compute-optimal or equal-quality model.',
 'Under the approximation C=6ND and fixed compute, training tokens scale inversely with parameter count; equal compute does not guarantee equal quality.')
c(5,31,'domain-mixture-evaluation',
 'A finance-adapted model improves an internal finance score while losing a general reasoning score. Select all justified next steps.',
 ['Evaluate a held-out domain set and a general-capability set using controlled comparisons.','Treat the domain/general tradeoff as an empirical effect of model and data choices.'],
 ['A finance label guarantees superiority on every financial task.','A single aggregate benchmark proves the absence of catastrophic forgetting.'],
 'Domain adaptation may change different capabilities unevenly. Compare matched baselines, data mixtures, compute and contamination controls, and report both domain gains and retained general ability. Neither a model label nor one aggregate score proves broad superiority.',
 'Domain adaptation should be evaluated jointly for held-out domain gains and retained general capabilities under controlled data and compute conditions.')
c(5,28,'precision-range-v-memory',
 'BF16 and FP16 both store one scalar in 16 bits. Select all correct statements.',
 ['Equal scalar storage size does not imply equal exponent range.','Reducing weight precision alone does not determine total training-memory reduction.'],
 ['BF16 necessarily uses half the scalar storage of FP16.','Optimizer states and activations disappear whenever weights are 16-bit.'],
 'Both use two bytes per scalar but allocate exponent and fraction bits differently. Persistent optimizer states, gradients, activation tensors and temporary buffers must be included separately. Precision choices also require numerical-stability and task-quality checks.',
 'BF16 and FP16 have equal scalar byte size but different numerical ranges, and neither choice eliminates other training-memory components.')
w(5,29,'fsdp-peak-feasibility',
 'Eight devices shard persistent model state totaling 96 GiB evenly. Each device also needs 5 GiB of activations and buffers. During a layer, it temporarily gathers an additional 6 GiB of parameters not already counted in those persistent shards. Device capacity is 20 GiB.',[
 ('Compute persistent and peak per-device memory under the stated non-overlap assumptions.',
  'Persistent shard=96/8=12 GiB. Peak=12+5+6=23 GiB. The additional gathered allocation is explicitly separate, so no subtraction or double counting is needed.',
  'Sharded persistent memory and temporary parameter gathers must both be included when estimating per-device peak memory.'),
 ('Does the configuration fit? Quantify the shortfall.',
  'It does not fit: 23-20=3 GiB over capacity. The 12 GiB persistent shard fitting in isolation is insufficient evidence of feasibility.',
  'Memory feasibility is determined by peak simultaneous allocations, not just persistent shard size.'),
 ('Give two possible interventions and a cost each could introduce.',
  'Smaller gather units or reduced prefetch can lower transient residency but increase communication/synchronization. Activation checkpointing can reduce stored activations at the cost of recomputation. Offloading may reduce device residency but adds transfer and host-memory cost.',
  'Lowering memory through smaller gathers, recomputation or offloading trades capacity against communication or compute overhead.')])
w(5,30,'training-budget-utilization',
 'A training job uses 16 GPUs, each with nominal peak 250 TFLOP/s. Sustained achieved arithmetic is 40% of that peak. Use C=6ND, N=8 billion and D=90 billion. Ignore overhead beyond the utilization factor.',[
 ('Compute approximate training FLOPs.',
  'C=6 x 8e9 x 90e9 = 4.32e21 FLOPs.',
  'The simplified dense-transformer training estimate C=6ND uses parameter count and total processed training tokens.'),
 ('Compute sustained cluster throughput and estimated training time in hours.',
  'Throughput=16 x 250e12 x 0.4=1.6e15 FLOP/s. Time=4.32e21/1.6e15=2.7e6 seconds=750 hours.',
  'Estimated training time divides required arithmetic by achieved aggregate throughput, then converts seconds to the desired time unit.'),
 ('If utilization rises to 50% with the same GPUs, what is the new time and what inference about model quality is justified?',
  'Throughput becomes 2e15 FLOP/s and time becomes 2.16e6 seconds=600 hours. Equal data, objective and effective training work may preserve quality, but a speed estimate alone does not establish empirical quality equivalence.',
  'Improved utilization changes elapsed time for fixed arithmetic, while model quality still requires a matched training and evaluation comparison.')])
w(5,28,'memory-capacity-batch',
 'A device has 40 GiB capacity. Fixed weights and optimizer allocations occupy 25 GiB. Each microbatch example adds exactly 1.5 GiB of simultaneous activation memory; other allocations are included in the fixed amount. Require a 3 GiB safety margin.',[
 ('Compute the largest integer microbatch size satisfying the memory model.',
  'Activation budget=40-25-3=12 GiB, so floor(12/1.5)=8 examples. The margin is reserved, not available for activations.',
  'A microbatch memory limit subtracts fixed allocations and the chosen safety margin before dividing by per-example activation cost.'),
 ('With 4 data-parallel workers, how many accumulation steps give effective global batch 256 at that microbatch size?',
  '256/(4 x 8)=8 accumulation steps, assuming equal complete microbatches and consistent mean-gradient scaling.',
  'Gradient accumulation can increase effective global batch without holding all accumulated microbatch activations at once.'),
 ('Explain why this linear model needs runtime verification.',
  'Sequence length, padding, attention implementations, allocator fragmentation, temporary workspaces and prefetch overlap can make memory non-linear or produce peaks. Measure peak allocated/reserved memory on representative shapes.',
  'Analytical batch-memory estimates need peak runtime measurements because variable shapes and temporary allocations can violate a linear activation model.')])
w(5,31,'domain-adaptation-ablation',
 'A domain model uses 70% finance text and 30% general text, while the baseline uses only general text. They also differ in parameter count and total training tokens. The domain model wins on a finance benchmark.',[
 ('Explain why this does not isolate the value of the finance-data mixture.',
  'Mixture, model size and token budget all differ. Capacity or additional training can explain some of the gain; benchmark contamination is another concern to audit.',
  'Data-mixture effects cannot be isolated when model size and training-token budget change at the same time.'),
 ('Propose a matched ablation with an appropriate held-out split.',
  'Use the same initialization, architecture, token budget, optimization and evaluation. Vary the finance/general mixture only. Hold out documents and near duplicates by provenance/time where appropriate, and audit benchmark overlap.',
  'A mixture ablation should fix capacity and training work while preventing evaluation-document leakage.'),
 ('Name outcome measures beyond the single finance score.',
  'Report multiple domain tasks, general reasoning/knowledge retention, calibration or factual reliability where relevant, resource cost and variation across seeds. Domain gains can coexist with regressions elsewhere.',
  'Domain-model assessment should report multiple domain outcomes, general retention and resource costs rather than one winning score.')])

# Lecture 6: supervised adaptation and parameter efficiency.
c(6,32,'sft-target-mask-count',
 'An SFT example has 40 prompt tokens and 10 response tokens. Under response-only loss, how many target-token positions contribute to the average, ignoring special tokens and assuming all ten response tokens are predicted?',
 '10', ['50','40','9'],
 'The stated response-only objective masks prompt-token losses and averages over the ten predicted response targets. Prompt context still affects hidden states and gradients; masking its loss does not remove its causal role in predicting the response.',
 'Response-only SFT masks prompt target losses while retaining the prompt as context for the response predictions.')
c(6,33,'forgetting-v-underfit-diagnosis',
 'After adaptation, held-out target-task accuracy rises from 60% to 84%, while a held-out general-task score falls from 78% to 61%. What is the most direct interpretation?',
 'There is a target gain and a general-capability regression consistent with forgetting, requiring controlled diagnosis.',
 ['The adaptation failed on every task.','The target gain proves no forgetting occurred.','The general regression must be a JSON formatting error.'],
 'The two task families move in opposite directions. This is evidence of a retention problem, although data differences, evaluation noise and other implementation changes should be controlled before attributing its mechanism. Target improvement and general forgetting can coexist.',
 'Adaptation gains on a target task can coexist with regressions on prior capabilities, so retention needs separate held-out measurement.')
c(6,34,'peft-whole-memory',
 'A frozen base occupies 12 GB. Adapters occupy 0.1 GB and their optimizer states occupy 0.4 GB. Activations and buffers occupy 8 GB. What is the total under this explicit allocation model?',
 '20.5 GB', ['0.5 GB','12.5 GB','8.5 GB'],
 'Sum every simultaneously resident component:12+0.1+0.4+8=20.5 GB. A small trainable-parameter fraction is not the same as a small total training footprint; the frozen base and backward activation path still matter.',
 'PEFT total memory includes the frozen base, trainable adapters, their optimizer states and the required activations and buffers.')
c(6,35,'rectangular-lora-count',
 'A weight maps 1,024 input features to 4,096 output features. LoRA uses rank r=8, without biases. How many trainable factor parameters are added?',
 '40,960', ['32,768','8,192','4,194,304'],
 'A has shape 8 x 1024 and B has shape 4096 x 8. Their sum is 8 x (1024+4096)=40,960. The dense weight has 4,194,304 parameters, but it is frozen under the stated LoRA setup.',
 'For an out-by-in weight matrix, rank-r LoRA adds r(in+out) factor parameters, excluding biases.')
c(6,36,'qlora-gradient-distinction',
 'A quantized base is frozen while adapters are trained. Select all correct statements.',
 ['Frozen base parameters need not have optimizer updates.','Backpropagation may still need to traverse frozen-base operations to compute gradients for earlier trainable adapters.'],
 ['All backward computation vanishes because base weights are frozen.','Every activation can be discarded immediately without recomputation.'],
 'Freezing parameters removes their trainable gradient/update requirements, not all derivatives through the computation graph. Adapter placement, checkpointing and kernels determine activation and backward cost. Quantization also has metadata and temporary compute costs.',
 'A frozen quantized base avoids base-weight updates but does not eliminate derivatives through its operations or all activation storage.')
c(6,35,'lora-merge-contract',
 'Consider W_eff=W0+(alpha/r)BA with a fixed adapter. Select all correct statements in exact arithmetic for a compatible dense linear layer.',
 ['Merging the scaled update into W0 can remove the separate adapter matmul at inference.','Using the same B and A while changing alpha/r changes the effective update unless BA is zero.'],
 ['Merging always preserves the ability to switch adapters with no storage or reload cost.','Rank r alone guarantees downstream accuracy.'],
 'The merged dense matrix implements the same linear map when the scale and factors are preserved. Dynamic multi-adapter serving may instead need separate factors or distinct merged copies. Precision and implementation can add numerical differences; rank is a capacity choice, not a quality guarantee.',
 'A fixed LoRA update can be merged into a compatible dense weight, but its scale and multi-adapter deployment requirements still matter.')
w(6,35,'lora-module-budget',
 'A transformer has 24 layers. In every layer, adapt Q and V matrices, each 2,048 x 2,048, at rank 16. Store adapter weights in BF16. Ignore biases, optimizer state and metadata.',[
 ('Compute adapter parameters per matrix, per layer and for the whole model.',
  'Per matrix=16 x (2048+2048)=65,536. Two matrices per layer=131,072. Across 24 layers=3,145,728 parameters.',
  'A LoRA module budget sums r(in+out) over every adapted matrix and layer.'),
 ('Compute adapter weight storage in bytes and MiB.',
  '3,145,728 x 2=6,291,456 bytes=6 MiB. This is weight-only storage, not total training memory.',
  'Adapter weight storage multiplies its parameter count by bytes per parameter and excludes optimizer and activation allocations unless explicitly included.'),
 ('At fixed parameter budget, what rank could be used if Q, K, V and O were all adapted instead? Does equal count imply equal quality?',
  'Doubling the number of same-shaped matrices halves rank to 8. Equal parameter count does not imply equal expressivity or task quality because module coverage and update subspaces differ.',
  'At fixed LoRA parameter count, adapting more equal-shaped matrices requires lower rank, and equal counts do not guarantee equal task quality.')])
w(6,32,'sft-example-construction',
 'A multi-turn record contains a system instruction, user question, assistant answer, tool result and final assistant answer. You train an assistant with response-only next-token loss.',[
 ('Describe a valid target-mask policy and explain why tool text should not automatically be trained as an assistant utterance.',
  'Keep role delimiters and valid causal context. Apply loss only to the assistant targets selected by the training objective; tool observations remain tool-role context unless the objective explicitly trains those tokens. Do not relabel tool outputs as assistant-generated facts.',
  'SFT role formatting and target masks must distinguish assistant targets from user, system and tool context.'),
 ('Give a data-leakage check for splitting multi-turn conversations.',
  'Keep all turns and near-duplicate derivatives of one conversation in the same split. Otherwise earlier/later turns or copied answers can leak across train and evaluation partitions.',
  'Conversation-level and near-duplicate-aware splits prevent related turns or copied answers from leaking into evaluation.'),
 ('Specify a validation case that catches an off-by-one label shift.',
  'Use a tiny token sequence with known prompt/answer boundary and inspect the input, shifted labels and mask at every position. The last prompt state should predict the first intended answer token; no target should be available through a future-visible input.',
  'Inspect token-level input, shifted targets and masks on a known example to detect next-token alignment errors.')])
w(6,36,'soft-prompt-context-cost',
 'A soft prompt has m=40 virtual tokens of width d=1,536, stored in FP32. A model context limit is 1,024 tokens, including virtual prompt positions. Each request needs 720 ordinary input tokens and reserves 240 output tokens.',[
 ('Compute trainable prompt parameters and weight storage in KiB.',
  'Parameters=40 x 1536=61,440. Storage=61,440 x 4=245,760 bytes=240 KiB.',
  'An input soft prompt with m virtual tokens and embedding width d has md trainable parameters.'),
 ('Does the request fit, and how much context slack remains?',
  'Total=40+720+240=1000 positions, so it fits with 24 positions remaining under the stated context accounting.',
  'Input soft-prompt positions consume the same finite context budget alongside ordinary input and reserved generation tokens.'),
 ('Explain why this small prompt weight size is not the full runtime overhead.',
  'Virtual positions affect attention/prefill work and possibly retained KV state. The frozen model still runs; batch and sequence lengths influence runtime and activation memory.',
  'Small soft-prompt parameter storage does not eliminate the attention, KV and model-execution costs of its added positions.')])
w(6,33,'retention-intervention-study',
 'You compare plain target-only SFT with a mixture of target data and replayed general examples. The mixture run performs twice as many optimizer updates and uses a smaller learning rate.',[
 ('Why can you not attribute better general retention solely to replay?',
  'Replay, learning rate and number of updates all differ. Training duration or update scale could explain retention changes or interact with replay.',
  'Replay effects on retention require controlling training duration, learning rate and other adaptation settings.'),
 ('Propose an ablation and two metrics.',
  'Match initialization, optimizer schedule and total token/update budget; vary the mixture, and optionally use a factorial learning-rate study. Measure held-out target quality and held-out retained general capability separately.',
  'A retention ablation should compare target gains and general-capability retention under matched adaptation budgets.'),
 ('What tradeoff would make a single combined score misleading?',
  'A mixture may preserve general skill by sacrificing target gains, or vice versa. Report the two dimensions and required quality floors rather than hiding the tradeoff in an unspecified weighted average.',
  'A single combined adaptation score can hide target-versus-retention tradeoffs and must not replace separate quality requirements.')])

# Lecture 7: serving systems. DistServe is absent from the supplied deck and is
# deliberately not presented as a newly sourced lecture drill.
c(7,37,'batch-decode-capacity',
 'A simplified decode step takes 30 ms regardless of active batch size up to 12. Each active request emits one token per step. Compare batches 3 and 12, ignoring queueing and prefill.',
 'Throughput rises from 100 to 400 tokens/s; per-request decode interval remains 30 ms.',
 ['Throughput remains 100 tokens/s; per-request interval falls to 7.5 ms.','Throughput rises fourfold and every request finishes four times sooner.','Batch 12 emits 12 tokens per request each step.'],
 'Batch throughput is active requests divided by step time:3/0.03=100 and12/0.03=400. A particular request still emits one token every30 ms. The fixed-step-time assumption is a deliberate simplification; real batching can change latency and interference.',
 'Batch token throughput counts tokens emitted across requests, whereas each request\'s decode interval follows its own per-step progress.')
c(7,38,'online-softmax-numeric',
 'Two softmax blocks summarize logits using (m,l,z), where l=sum exp(s-m) and z=sum exp(s-m)*v. Block 1: m=0,l=2,z=6. Block 2: m=ln(2),l=1,z=5. What is the combined output?',
 '4', ['11/3','5.5','3'],
 'Use combined maximum m=ln2. Block1 is rescaled by exp(-ln2)=1/2; block2 by1. Combined l=2/2+1=2 and z=6/2+5=8, so output z/l=4. Adding block-normalized averages without rescaling is invalid.',
 'Online softmax combines block sums only after rescaling each block to the common maximum, then divides the combined weighted sum by the combined normalizer.')
c(7,39,'gqa-kv-weight-count',
 'A model has 24 layers, 8 KV heads, head width 64 and BF16 KV tensors. Count K and V. How many KV bytes are stored per sequence token, ignoring metadata?',
 '49,152 bytes', ['24,576 bytes','98,304 bytes','3,072 bytes'],
 'Bytes/token=2(K,V) x24layers x8KVheads x64values x2bytes=49,152. Query heads do not replace KV-head count in GQA storage accounting; the factor for K and V must not be omitted.',
 'KV bytes per token equal two times layers times KV heads times head width times bytes per element.')
c(7,40,'radix-prefix-identity',
 'Two requests share identical displayed words but tokenize differently because their chat templates differ. May their full prefix KV state be reused solely because the words look the same?',
 'No; reuse requires compatible token sequence, positions and model/adapter computation.',
 ['Yes; matching displayed words is sufficient.','Yes; KV states depend only on prefix length.','No prefix KV can ever be reused between requests.'],
 'KV states are produced by the actual model computation on token IDs and positions, with relevant adapter and mask settings. Human-readable equality does not establish equality of those inputs. Valid prefix caching needs a computation-compatible cache identity.',
 'Prefix KV reuse requires compatible token IDs, positions, model weights and relevant adapter/mask settings, not merely similar displayed text.')
c(7,42,'multiadapter-memory-count',
 'One shared base occupies 14 GiB, each resident adapter 0.05 GiB, and the adapter budget is 3 GiB. Select all correct statements, ignoring other memory.',
 ['At most 60 adapters fit in the stated adapter budget.','Resident model-and-adapter weights at that limit occupy 17 GiB.'],
 ['Every adapter requires a separate 14 GiB base copy.','The number of resident adapters proves every combination meets the latency SLO.'],
 '3/0.05=60 resident adapters. Sharing the base gives14+3=17 GiB of weights. Adapter swapping, rank heterogeneity, request scheduling and KV demand still affect feasible latency and total device memory.',
 'Shared-base multi-adapter storage counts the base once and each resident adapter once; this capacity calculation alone does not establish latency feasibility.')
c(7,43,'mig-capacity-tail-latency',
 'A workload has average device usage 8 GiB but reaches 13 GiB at peak. It is assigned a 10 GiB hardware partition. Select all valid conclusions.',
 ['Average usage below partition capacity does not prove the workload fits.','A partition offers a fixed resource boundary, so the 13 GiB peak must be reduced or assigned more capacity.'],
 ['The unused memory of another isolated partition is automatically available to this workload.','Hardware partitioning guarantees identical latency for all workloads.'],
 'Peak residency determines fit. A fixed memory partition does not automatically borrow arbitrary capacity from another partition. Isolation can improve predictability, but model shape, allocation peaks and resource limits still require measurement.',
 'A hardware partition must accommodate workload peaks within its assigned resources; average usage and spare capacity elsewhere do not prove feasibility.')
w(7,39,'paged-kv-fragmentation',
 'KV cache uses pages of 16 token slots. Three sequences currently need 17,31 and32 tokens. Each token slot stores exactly2 KiB. Assume each sequence owns its final page and no prefix sharing.',[
 ('Compute allocated pages, used slots and unused tail slots.',
  'Pages=ceil(17/16)+ceil(31/16)+ceil(32/16)=2+2+2=6. Used slots=80; allocated slots=96; unused tails=16.',
  'Paged KV allocation rounds each sequence up to whole pages, so tail waste is summed per sequence rather than after pooling lengths.'),
 ('Compute allocated bytes in KiB and the fraction wasted.',
  'Allocated=96 x2=192 KiB; unused=16 x2=32 KiB. Waste fraction=16/96=1/6=16.67%.',
  'Paged-cache waste fraction divides unused allocated token slots by total allocated token slots.'),
 ('Recompute total pages and waste for page size8, then state one tradeoff.',
  'Pages=3+4+4=11; allocated slots=88 and waste=8 slots=16 KiB. Smaller pages reduce this tail waste but increase page-table/management work and can affect kernel efficiency.',
  'Smaller KV pages can reduce tail fragmentation while increasing metadata, indirection or management overhead.')])
w(7,38,'tiled-attention-correctness',
 'A candidate exact-attention implementation computes softmax separately in each key tile and averages the resulting tile outputs equally. Tile1 has one logit0 with value0. Tile2 has one logit ln9 with value10.',[
 ('Compute the true full-attention output.',
  'Global unnormalized weights are1 and9, so probabilities are0.1 and0.9. The correct output is9.',
  'Exact attention normalizes over all legal keys for a query, including keys located in different computation tiles.'),
 ('Compute the candidate implementation\'s output and identify the missing information.',
  'Each singleton tile normalizes to probability1, producing tile outputs0 and10. Their equal average is5. The implementation discarded the relative softmax normalizers between tiles.',
  'Averaging independently normalized tile outputs is generally wrong because tiles can carry unequal global probability mass.'),
 ('Describe the summaries needed to combine tiles correctly and the performance benefit they support.',
  'Keep each block maximum, exponential normalizer and unnormalized weighted-value sum; rescale to a common maximum before merging. This supports exact tiled attention without materializing the entire score/probability matrix in high-bandwidth memory.',
  'Block maxima, exponential normalizers and weighted sums allow exact online-softmax merging without storing the full attention matrix.')])
w(7,37,'continuous-batching-timeline',
 'A decode server has3 slots. At step0, A,B,C have remaining lengths2,4,1 tokens. Every decode step emits one token for each active request. New requests D(length2) and E(length1) wait in that order. Admit waiting requests only at the next step after a slot is freed; ignore prefill and scheduling cost.',[
 ('List active requests for steps1,2,3 under continuous batching.',
  'Step1:A,B,C, completing C. Step2:A,B,D, completing A. Step3:B,D,E, completing D and E. Slot reuse occurs on the step after completion, as specified.',
  'Continuous batching admits waiting work into freed request slots rather than waiting for the entire original batch to finish.'),
 ('How many decode steps finish all five requests? Compare with fixed batches that admit D and E only after A,B,C all finish.',
  'Continuous batching finishes B at step4, so four steps total. Fixed batching takes four steps for A/B/C, then two for D/E, so six total under the same simplified timings.',
  'Reusing idle batch slots can reduce total completion steps for variable-length requests under otherwise fixed per-step cost.'),
 ('Name real serving effects excluded by this model that could alter the latency comparison.',
  'Prefill insertion, variable batch-dependent step time, KV capacity, queueing priorities, adapter switching and arrival times matter. Report individual latency and throughput rather than generalizing the toy speedup to every workload.',
  'Continuous-batching performance depends on prefill, batch-dependent execution, cache capacity and queueing policy as well as slot reuse.')])
w(7,42,'adapter-prefix-sharing-boundary',
 'A multi-tenant service shares a base model across users, but users select different LoRA adapters and submit a long common textual prefix. An engineer proposes sharing all prefix KV tensors across every tenant.',[
 ('Separate the safe storage sharing idea from the questionable KV assumption.',
  'The frozen base weights can be shared across compatible adapter requests. Prefix KV depends on the effective computation, so adapters that affect the prefix states can make tensors different even for identical input tokens.',
  'Sharing frozen base weights does not imply that prefix KV states are identical across different effective adapter computations.'),
 ('Specify a conservative cache identity and a test for a proposed cross-adapter reuse optimization.',
  'Include base/version, adapter identity and scale, token IDs, positions and relevant mask configuration. Compare cached and uncached outputs/KV numerically for the exact proposed compatibility condition; do not infer equality from matching text.',
  'Adapter-aware prefix caching needs a computation-compatible cache key and cached-versus-uncached correctness validation.'),
 ('Describe how adapter and KV capacity should be managed when both compete for one memory pool.',
  'Track both allocations and peaks, enforce admission limits, and use workload-aware adapter eviction and KV scheduling. Evicting an adapter or prefix may add load or recomputation latency, so evaluate hit rates and tail behavior together.',
  'Adapter weights and KV pages compete for device capacity, so eviction and admission policies must account for both memory and reload/recompute latency.')])

# Lecture 8: evaluation and workload methodology.
c(8,44,'aggregate-benchmark-trap',
 'Model A scores90% on task X(900 examples) and40% on task Y(100 examples). Model B scores85% on X and70% on Y. Under equal task weighting, which model is better?',
 'B, with77.5% versus65%.',
 ['A, with85% versus83.5%.','A, because X has more examples under equal task weighting.','They tie at75%.'],
 'Equal task weighting averages task scores:A=(90+40)/2=65%; B=(85+70)/2=77.5%. Pooling examples instead gives A85% and B83.5%, a different aggregation rule. State the weighting rather than silently switching denominators.',
 'Macro task averages weight tasks equally, while pooled-example averages weight them by dataset size and can reverse model rankings.')
c(8,45,'rouge-clipped-multiplicity',
 'Reference tokens are [a,a,b,c]; generated tokens are [a,a,a,b]. With clipped unigram overlap, what are ROUGE-1 precision, recall and F1?',
 '0.75,0.75,0.75', ['1,1,1','0.5,0.5,0.5','0.75,1,0.857'],
 'Clipped matches are min(3,2) for a plus min(1,1) for b, totaling3. Both lengths are4, giving precision=recall=F1=3/4. The extra a cannot match a third reference a that does not exist.',
 'Unigram overlap clips each token\'s matches to the smaller generated/reference count rather than counting unlimited repeated matches.')
c(8,46,'directional-alignment-mean',
 'Define alignment of each generated step to the source as max_j(1+cos(step,source_j))/2. Two steps have source cosine similarities [0.2,0.6] and[-0.4,0.0]. What is their mean alignment?',
 '0.65', ['0.30','0.80','0.50'],
 'For step1 the maximum transformed similarity is(1+0.6)/2=0.8. For step2 it is(1+0)/2=0.5. Their mean is0.65. Maximize within each generated step first; taking one global maximum discards step coverage.',
 'Directional step-to-source alignment first takes each step\'s best source match and only then aggregates over generated steps.')
c(8,47,'constraint-micro-macro',
 'Two itineraries have10 constraints each. Plan A satisfies all10; B satisfies8. What are micro constraint pass rate and whole-plan success rate?',
 '90% and50%', ['90% and90%','50% and90%','80% and50%'],
 'Micro rate=(10+8)/20=90%. Whole-plan success requires every hard constraint, so only one of two plans passes:50%. High per-constraint performance can coexist with poor complete-task success.',
 'Micro constraint pass rate counts individual satisfied constraints, while whole-plan success requires every mandatory constraint for a plan.')
c(8,48,'tokenizer-throughput-comparison',
 'Two services generate the same text, but one tokenizer emits twice as many output tokens. Select all correct statements for a fair throughput comparison.',
 ['Tokens/s alone can be misleading across tokenizers.','Matched requests, output requirements and correctness checks improve comparability.'],
 ['The service emitting more tokens necessarily delivers more useful text per second.','Input/output length distributions and concurrency can be omitted.'],
 'Token units differ between tokenizers. Use matched tasks and report the tokenizer, lengths, latency distribution, concurrency, errors and task correctness; a text-normalized rate can complement tokens/s. Performance numbers without a comparable workload are ambiguous.',
 'Cross-service throughput comparisons must state tokenization and matched workload, output and correctness conditions.')
c(8,45,'lexical-factual-counterexample',
 'Reference: The trial did not improve survival. Generated: The trial did improve survival. Select all correct statements.',
 ['High lexical overlap can coexist with a factual contradiction.','A separate factual/entailment check is needed for the central claim.'],
 ['A high ROUGE score proves the conclusion is supported.','Removing a negation can never matter if other words match.'],
 'The negation changes the conclusion while most words remain shared. Overlap metrics measure a useful but limited surface property. Claim-level entailment and source checking are needed when factual faithfulness is the target.',
 'Lexical-overlap metrics can remain high after a meaning-changing negation, so factual faithfulness requires separate claim-level evaluation.')
w(8,45,'lcs-v-contiguous-overlap',
 'Reference tokens are [a,b,c,d,e] and generated tokens are [a,x,b,y,c]. Define ROUGE-L using longest common subsequence length, not contiguous substring.',[
 ('Find one LCS and its length.',
  'The subsequence[a,b,c] appears in order in both texts, so its length is3. No longer subsequence is possible because d and e are absent from the generated text.',
  'A longest common subsequence preserves token order but may skip intervening tokens.'),
 ('Compute ROUGE-L precision, recall and F1 with equal precision/recall weight.',
  'Both token lengths are5, so precision=3/5 and recall=3/5. Their harmonic mean is0.6.',
  'ROUGE-L precision and recall divide LCS length by generated and reference lengths respectively.'),
 ('Contrast with longest common contiguous substring and explain the evaluation implication.',
  'The longest common contiguous substring has length1: the inserted x and y break adjacency. Confusing substring with subsequence would undercount ROUGE-L overlap; neither metric alone proves factual correctness.',
  'Contiguous substring overlap and ordered subsequence overlap are different quantities and must not be substituted for one another.')])
w(8,46,'consistency-worst-link',
 'Use source-consistency=1-max contradiction probability. A three-step rationale has source contradiction probabilities[0.05,0.15,0.80]. Internal pairwise contradiction probabilities are[0.10,0.20,0.05].',[
 ('Compute source-consistency and self-consistency under the specified worst-link rule.',
  'Source-consistency=1-0.80=0.20. Self-consistency=1-0.20=0.80. The maximum contradiction, not its average, defines this rule.',
  'Under a worst-link consistency rule, subtract the largest relevant contradiction probability from one.'),
 ('Explain how the two scores can differ without contradiction between the metrics.',
  'A rationale can be internally coherent yet conflict with source evidence. Internal consistency asks whether steps contradict each other; source consistency asks whether steps contradict the evidence.',
  'Internal consistency and source consistency evaluate different relationships, so a coherent rationale can still contradict its source.'),
 ('After correcting only the0.80 source conflict to0.10, recompute source-consistency and identify the new limiting step.',
  'The source probabilities become[0.05,0.15,0.10]. Maximum=0.15, so source-consistency=0.85; step2 is now the limiting step.',
  'Fixing the worst contradiction can expose a different step as the new limit under a maximum-based consistency metric.')])
w(8,48,'latency-distribution-and-errors',
 'A benchmark issues100 requests. Configuration A has90 correct responses meeting a500 ms SLO,5 correct responses above it, and5 errors. B has80 correct responses meeting the SLO and20 errors. Both run for10 seconds. Define successful goodput as correct SLO-meeting responses per second.',[
 ('Compute goodput and correctness rate for each configuration.',
  'A goodput=90/10=9 requests/s; correctness=95/100=95%. B goodput=80/10=8 requests/s; correctness=80%. Errors are not successful completions.',
  'Successful goodput counts correct responses satisfying the service objective per unit time, excluding failures and SLO violations.'),
 ('If B reports latency percentiles only over its80 successful responses, what information must accompany that report?',
  'State the denominator/filter and the20% failure rate, and describe timeout/error handling. A success-only percentile can hide failed or censored requests; it must not imply all-request service success.',
  'Latency percentiles require an explicit inclusion and failure policy because success-only reporting can hide errors or timeouts.'),
 ('Specify three workload controls needed to compare A and B.',
  'Match input/output length distributions and requested tasks, arrival/concurrency policy, hardware/model settings, tokenizer, cache warmness and measurement window. Use the same correctness criteria and SLO accounting.',
  'Serving benchmarks need matched workload shapes, arrival patterns and correctness/SLO accounting to support comparisons.')])
w(8,44,'paired-evaluation-regressions',
 'On the same200 evaluation cases, candidate B fixes30 cases missed by A but breaks18 cases A got right. Both models are evaluated once with stochastic decoding.',[
 ('Compute B\'s net accuracy gain in percentage points.',
  'Net additional correct cases=30-18=12. Gain=12/200=0.06, or6 percentage points. This is not a6% relative gain unless the baseline accuracy is specified.',
  'Paired accuracy change equals fixes minus regressions divided by the shared case count; percentage-point and relative changes are distinct.'),
 ('Why do the aggregate gain and one stochastic run not establish reliable superiority for every task category?',
  'Regressions can concentrate in an important subgroup, and sampling variability can affect outcomes. Report category-specific paired results and repeated or otherwise appropriate uncertainty estimates.',
  'Aggregate evaluation gains can hide subgroup regressions and stochastic variation, requiring paired category analysis and uncertainty assessment.'),
 ('Propose a release criterion that makes the tradeoff explicit without repeatedly tuning on the final test.',
  'Predeclare an overall improvement floor, maximum tolerated regressions on critical categories and reliability constraints using a development set. Apply the fixed rule once to a held-out final test and report uncertainty.',
  'Predeclared release criteria and an untouched final test reduce evaluation-set adaptation when balancing overall gains against regressions.')])

# Lecture 9: preference learning, PPO and group-relative optimization.
c(9,49,'rlhf-state-action-contract',
 'In token-level language-model RL, which assignment is most appropriate?',
 'State is the prompt plus generated prefix; action is the next token.',
 ['State is only the optimizer learning rate; action is the benchmark score.','State is the reward-model parameter count; action is the GPU ID.','State must include future generated tokens before the action.'],
 'The policy selects the next token given the available prompt and prefix. Rewards evaluate behavior, often at sequence completion. The state must respect causal information available at the decision, rather than include future target tokens.',
 'In token-level language-model RL, the policy conditions on the prompt and current prefix to choose the next-token action.')
c(9,50,'bradley-terry-shift',
 'A reward model assigns chosen score2.0 and rejected score0.5. With P(chosen)=sigmoid(score_chosen-score_rejected), what happens if7 is added to both scores?',
 'The probability stays sigmoid(1.5), approximately0.818.',
 ['The probability becomes sigmoid(8.5).','The probability becomes exactly1.','The preference reverses.'],
 'Only the score difference enters this Bradley-Terry probability. Adding the same constant preserves2.0-0.5=1.5, so the probability remains1/(1+exp(-1.5)) about0.817574. Absolute reward offsets are not identified by pairwise differences alone.',
 'Bradley-Terry preference probabilities depend on reward-score differences and are invariant to a shared additive score shift.')
c(9,51,'ppo-positive-upper-clip',
 'For PPO use min(rA,clip(r,0.8,1.2)A). Let r=1.5 and A=2. What is the surrogate value, and is it flat with respect to further increases of r in this region?',
 '2.4; yes, for this fixed positive advantage.',
 ['3.0; no.','3.0; yes.','1.6; no.'],
 'Unclipped term=3.0 and clipped term=2.4, so the minimum is2.4. For r>1.2 and fixed positive A, the selected clipped branch is constant. Clipping is an objective construction, not an explicit hard constraint forcing every policy ratio inside the interval.',
 'For positive advantage above the upper PPO clipping threshold, the clipped surrogate selects the constant capped branch rather than enforcing a hard ratio bound.')
c(9,52,'kl-penalty-selection',
 'Use J=reward-beta*KL, beta=0.5. Policy A has reward1.8 and KL0.8; B has reward1.6 and KL0.2. Which policy has higher J?',
 'B:1.5 versus A:1.4.',
 ['A:1.8 versus B:1.6.','A:2.2 versus B:1.7.','They tie at1.4.'],
 'J_A=1.8-0.5 x0.8=1.4. J_B=1.6-0.5 x0.2=1.5. The preferred tradeoff depends on beta and the specific reward/KL definitions; higher raw reward is insufficient under a regularized objective.',
 'A reward-minus-beta-KL objective can prefer a lower raw reward when it incurs sufficiently less divergence.')
c(9,53,'ai-feedback-independent-check',
 'A model generates both training responses and preference labels, and the resulting policy performs well on that same judge. Select all justified concerns.',
 ['Judge-policy shared biases can inflate apparent progress.','Independent evaluation is needed to test intended behavior beyond the training judge.'],
 ['AI-generated labels eliminate all annotation bias.','Agreement with the training judge proves factual correctness on every domain.'],
 'Generated labels can scale feedback but inherit evaluator preferences and mistakes. Hold out prompts and use distinct, grounded evaluations including factual or task checks where applicable. Better judge agreement does not by itself establish broader intended quality.',
 'AI-generated preference feedback can share biases with the policy, so independent grounded evaluation remains necessary.')
c(9,54,'grpo-group-properties',
 'A GRPO group has nonconstant rewards, uses population standard deviation and ignores epsilon. Select all correct statements about standardized advantages.',
 ['Their mean within the group is zero.','Adding the same constant to every reward leaves advantages unchanged.'],
 ['A negative reward must always have a negative advantage.','A zero-variance group can be standardized by dividing by zero without a special rule.'],
 'Advantages(r_i-mean)/std sum to zero. A shared reward shift cancels in numerator and preserves standard deviation. Sign is relative to the group mean, not absolute reward zero; constant rewards require explicit stabilization or handling.',
 'Standardized group advantages have zero mean and are invariant to shared reward shifts; their signs are relative to the group mean.')
w(9,51,'ppo-four-branch-analysis',
 'Use L(r,A)=min(rA,clip(r,0.8,1.2)A). Evaluate each case independently and treat A as fixed.',[
 ('Compute L for(r=0.6,A=2) and(r=1.4,A=2), identifying the selected branch.',
  'At0.6: terms1.2 and1.6, so L=1.2 from the unclipped branch. At1.4: terms2.8 and2.4, so L=2.4 from the clipped branch.',
  'With positive advantage, PPO keeps the unclipped lower-ratio branch and caps improvement above the upper clipping threshold.'),
 ('Compute L for(r=0.6,A=-2) and(r=1.4,A=-2), identifying the selected branch.',
  'At0.6: terms-1.2 and-1.6, so L=-1.6 from the clipped branch. At1.4: terms-2.8 and-2.4, so L=-2.8 from the unclipped branch. Multiplication by negative advantage reverses ordering.',
  'With negative advantage, PPO selects the clipped lower-ratio branch but retains the unclipped upper-ratio penalty.'),
 ('Distinguish the rollout-old policy from a frozen reference policy used in a separate KL penalty.',
  'The old policy generated the rollout and appears in the importance ratio denominator. A reference policy anchors a separate divergence regularizer. Their roles differ even if a particular initialization makes their parameters equal temporarily.',
  'The rollout-old policy defines the PPO likelihood ratio, whereas a reference policy defines a separate divergence anchor.')])
w(9,54,'grpo-standardization-values',
 'Four responses to one prompt receive rewards[-1,1,1,3]. Use population standard deviation and ignore epsilon. A second group receives[2,2,2,2].',[
 ('Compute mean, population variance and standard deviation for the first group.',
  'Mean=1. Squared deviations are4,0,0,4. Population variance=8/4=2 and standard deviation=sqrt2.',
  'Population reward variance divides the sum of squared deviations by group size before taking the standard deviation.'),
 ('Compute the four standardized advantages to three decimals and explain the zero entries.',
  'Advantages=[-sqrt2,0,0,sqrt2], approximately[-1.414,0,0,1.414]. Rewards equal to the group mean have zero relative advantage even though their absolute reward is positive.',
  'A reward equal to its group mean has zero standardized relative advantage regardless of the reward\'s absolute sign.'),
 ('Explain why the second group needs special handling and whether it provides within-group preference ordering.',
  'Its variance is zero, making the unregularized division undefined. A declared implementation can use epsilon, zero advantages or skip the group. Equal rewards provide no within-group ordering signal.',
  'A constant-reward group has no within-group ordering signal and requires an explicit zero-variance handling rule.')])
w(9,50,'preference-pairs-and-split',
 'Five distinct responses to one prompt have a strict ranking. You form every chosen/rejected pair and randomly split the resulting pairs into train and test, allowing shared prompts and responses.',[
 ('Compute the number of preference pairs and explain why it is not5 times4.',
  'There are choose(5,2)=10 pairs. Each unordered response pair yields one oriented chosen/rejected relation, not both directions.',
  'A strict ranking of n distinct responses yields n(n-1)/2 unique oriented preference pairs.'),
 ('Identify the evaluation leakage risk and propose a better split.',
  'Pairs can share responses and the same prompt across train and test, allowing memorization of prompt-specific preferences. Group by prompt and related/near-duplicate prompt families before splitting.',
  'Preference evaluation should hold out prompts and related response groups rather than split overlapping pairs independently.'),
 ('Explain why10 pairs are not10 statistically independent judgments and give an implication.',
  'They are derived from one prompt and one ranking, so labels share content and ordering information. Account for prompt-level grouping when sampling or estimating uncertainty; pair count alone overstates independent evidence.',
  'Preference pairs derived from the same prompt and ranking are dependent observations, so independent evidence should be assessed at an appropriate group level.')])
w(9,52,'reward-hacking-audit',
 'After RL, average learned reward rises by20%, human task success falls by5 percentage points, and responses become much longer. The training reward model favors detailed explanations.',[
 ('Give a reward-hacking hypothesis and an alternative explanation requiring diagnosis.',
  'The policy may exploit length or style cues favored by the reward model without improving task success. Distribution shifts, changed decoding or evaluation noise are alternatives; control them before assigning a mechanism.',
  'A learned-reward gain coupled with declining independent task success is a proxy-misalignment signal that needs controlled diagnosis.'),
 ('Design a test that isolates the contribution of verbosity.',
  'Compare length-matched responses or stratify by length, use blinded task-based judgments, fix prompts and decoding, and audit whether reward still increases after controlling for verbosity. Include concise correct and verbose incorrect counterexamples.',
  'Length-controlled and blinded task evaluation can test whether a reward model is using verbosity as a misleading quality proxy.'),
 ('Would increasing a KL penalty prove the reward is now aligned? Explain.',
  'No. A larger KL penalty can restrict departure from a reference policy, but it does not repair a biased reward model or prove correctness. Evaluate independent task success and retune the objective/data if needed.',
  'A KL penalty limits policy drift but does not by itself correct reward-model bias or establish intended task alignment.')])

# Lecture 10: tool-use correctness, validation and data.
c(10,55,'tool-unit-conversion',
 'A calculator returns2500 for a distance computation in meters. A user requested kilometers. Which final report is correct if the computed distance itself is valid?',
 '2.5 km, with the meter-to-kilometer conversion applied.',
 ['2500 km because tool outputs are already in user units.','0.0025 km because every conversion divides by one million.','The raw number alone proves the full task was satisfied.'],
 'One kilometer is1000 meters, so2500 m=2.5 km. Correct arithmetic inside a tool is insufficient if the application passes incorrect units or misinterprets its result. Validate both the problem-to-call translation and output interpretation.',
 'Tool-assisted arithmetic still requires correct input units, operation selection and conversion of results into the user\'s requested units.')
c(10,56,'pal-program-boundary',
 'A program-of-thought system executes code without errors but uses simple interest for a user who requested annual compound interest. What failed?',
 'The natural-language task was translated into the wrong mathematical program.',
 ['Execution success proves the financial formula is correct.','Only the programming-language parser failed.','The task necessarily has no computable answer.'],
 'A runnable program can faithfully compute the wrong model. PAL-style execution moves arithmetic into code but does not guarantee correct interpretation, assumptions or formula choice. Check task semantics and numerical expectations separately from executability.',
 'Program execution verifies operational behavior, not that the generated program encodes the intended mathematical task.')
c(10,57,'toolformer-usefulness-cost',
 'Candidate calls have future-token loss improvements0.8,0.2,-0.1. A declared selection score subtracts call costs0.3,0.4,0.1 respectively. Keep candidates with strictly positive net score. Which calls remain?',
 'Only the first call.', ['The first and second calls.','All three calls.','Only the second call.'],
 'Net scores are0.5,-0.2,-0.2, so only the first is positive. This is an explicitly defined cost-aware variant of a usefulness filter; it does not claim that predictive utility alone measures semantic or execution validity.',
 'A declared cost-aware tool-selection rule subtracts call cost from usefulness and must still validate execution and task semantics separately.')
c(10,58,'function-execution-ownership',
 'A model returns a syntactically valid function name and JSON arguments. Which statement is correct?',
 'The application must validate and execute the permitted call, then return its result; generation alone does not execute it.',
 ['The JSON text means the external action already occurred.','Schema validity automatically grants any tool permission.','Tool results need not be returned before dependent reasoning.'],
 'Function calling separates call proposal from application execution. The application controls permission, argument validation, dispatch, error handling and result delivery. A well-formed proposal is not an observed external effect.',
 'A generated function call is a proposal; the application validates permissions and arguments, executes it, and supplies the observed result.')
c(10,59,'ast-semantic-boundary',
 'Expected call:convert(value=100,from_unit="cm",to_unit="m"). Select all correct statements under AST comparison that normalizes keyword order only.',
 ['Reordering those same named arguments preserves structural equivalence.','Changing value to1000 changes the call and may change task semantics.'],
 ['Replacing"cm"with"m"is harmless because both are strings.','AST equivalence proves that the user\'s intended entity and units were correct.'],
 'Keyword-order normalization ignores order, not argument names, values or units. Even a structurally identical call can encode an earlier misunderstanding of the user request, so structural and end-to-end semantic checks have different scopes.',
 'AST normalization may ignore keyword order but must preserve argument values and units; structural equivalence does not prove user-intent correctness.')
c(10,60,'apigen-validation-layers',
 'A generated tool trace parses, receives HTTP200 and returns an available hotel in the wrong city. Select all correct conclusions.',
 ['Format and execution checks can pass while semantic validation fails.','The final task check must compare city and other user constraints with the returned entity.'],
 ['HTTP200 proves all user constraints were met.','Keeping only parsable JSON removes all tool-data errors.'],
 'Transport success and valid JSON describe different layers from task satisfaction. Verify entity identity, city, dates, units and other constraints, and ensure intermediate IDs are grounded in actual earlier results. Successful execution is necessary for some tasks but insufficient.',
 'Tool-data validation separates formatting, execution and semantic task satisfaction; successful transport does not prove correct entity or constraint handling.')
w(10,57,'toolformer-baseline-comparison',
 'For a candidate insertion, future-token loss is2.0 without a call,1.7 with call syntax but no returned result, and1.2 with the actual tool result. Define conservative utility as min(no-call loss,call-only loss)-result loss. Threshold is0.4, strictly greater.',[
 ('Compute utility and state whether the candidate passes.',
  'Utility=min(2.0,1.7)-1.2=0.5. Since0.5>0.4, it passes. Comparing only to2.0 would instead give0.8 and ignore the stronger call-only baseline.',
  'A conservative Toolformer-style usefulness comparison measures result-conditioned loss improvement against the stronger of the no-call and call-only baselines.'),
 ('If a second candidate has losses[1.5,1.0,0.7], does it pass the same rule?',
  'Utility=min(1.5,1.0)-0.7=0.3, which fails the strict0.4 threshold despite an apparent0.8 improvement against the no-call baseline.',
  'Tool-call filtering must apply the stated baseline and threshold consistently rather than choose the baseline producing the largest apparent gain.'),
 ('Name two checks not established by this predictive-utility calculation.',
  'It does not prove that the call is executable/permitted, that arguments identify the intended entity and units, or that the result is reliable for the task. Apply execution, permission and semantic checks separately.',
  'Predictive utility does not establish a tool call\'s permission, executability, argument correctness or semantic reliability.')])
w(10,58,'dependent-tool-dataflow',
 'A travel assistant must search flights, choose a user-approved flight, then retrieve baggage rules using the selected flight ID. The search returns IDs F17 and F29. The model later queries baggage for F99, which was never returned.',[
 ('Identify the dataflow defect even if the baggage endpoint accepts F99.',
  'F99 is not grounded in the observed search results or approved selection. Endpoint acceptance does not establish that the ID denotes the intended flight.',
  'Arguments in dependent tool calls must be grounded in prior observed results or another justified source, not fabricated identifiers.'),
 ('Specify the sequence of application checks before the dependent call.',
  'Validate search arguments and result schema, preserve returned IDs with provenance, obtain/verify the intended selection, ensure its ID belongs to the observed candidate set, and validate the baggage-call contract before execution.',
  'A dependent tool workflow should validate result provenance, selection and argument contracts at each dataflow boundary.'),
 ('Describe a test that catches this error and a recovery behavior.',
  'Use a mocked search returning a finite known ID set and assert the next call uses the selected returned ID. If an ID is absent or stale, stop that dependency and refresh/reselect rather than substituting an invented ID.',
  'Dataflow tests should reject downstream IDs absent from validated upstream results and recover by refreshing or reselecting grounded inputs.')])
w(10,59,'tool-retrieval-v-call-quality',
 'An API benchmark has50 tasks. Tool retrieval includes the needed API for40 tasks. On those40, generated arguments are structurally valid for36 and end-to-end tasks succeed for30. Assume successes are a subset of the structurally valid cases.',[
 ('Compute API retrieval recall, conditional structural validity and conditional task success given retrieval.',
  'Recall=40/50=80%. Conditional structural validity=36/40=90%. Conditional success=30/40=75%. State denominators because they answer different questions.',
  'Tool-retrieval recall and conditional call/task metrics use different denominators and should be reported separately.'),
 ('Compute overall task success and success conditional on structurally valid calls.',
  'Overall success=30/50=60%. Success given structural validity=30/36=83.33%. Retrieval and execution/semantic stages each lose cases.',
  'Overall tool-task success includes retrieval failures, while conditional metrics can exclude them and therefore appear higher.'),
 ('Which failure sets would you inspect to decide whether to improve retrieval or call generation?',
  'Inspect10 retrieval misses,4 retrieved-but-structurally-invalid calls, and6 structurally-valid semantic/execution failures separately. Use their causes and intervention costs; changing argument generation cannot directly repair a missing required API.',
  'Separate retrieval misses, invalid calls and valid-but-unsuccessful executions to localize tool-use failures.')])
w(10,60,'tool-data-generalization-split',
 'A synthetic tool dataset has thousands of calls generated from20 API templates. Random train/test splitting preserves near-identical templates, IDs and task wording across both partitions.',[
 ('Explain why a large test count may overstate evidence of unseen-tool generalization.',
  'Near-duplicate templates and interfaces permit pattern memorization. Thousands of overlapping examples do not establish transfer to new APIs or failure modes.',
  'A large near-duplicate tool test set does not establish generalization to unseen interfaces or task families.'),
 ('Propose two held-out evaluations that probe different transfer boundaries.',
  'Hold out API families/interfaces for unseen-tool transfer, and separately hold out task compositions or multistep dependencies for compositional transfer. Deduplicate related templates and preserve versioned API specifications.',
  'Tool generalization can be tested with API-family holdouts and distinct task-composition holdouts after near-duplicate removal.'),
 ('List validation layers and failure cases the generated training traces should include.',
  'Validate schema/format, permitted execution and end-to-end semantics. Include missing/ambiguous arguments, unit errors, timeouts/rate limits, empty or stale results and grounded multistep dataflow; simulation-only success should be checked against real interfaces.',
  'Verified tool training data should cover formatting, execution, semantic constraints and realistic failures, including grounded multistep dependencies.')])

def write():
    counts=collections.Counter(q['lesson'] for q in QUESTIONS)
    assert counts==dict.fromkeys(range(1,11),10),counts
    assert len({q['objective'] for q in QUESTIONS})==100
    def readable(text):
        # Repair tight word/number joins in prose without changing scientific
        # notation, numeric thousands separators or technical names such as BF16.
        text=re.sub(r'\b([A-Za-z]{2,})(?=\d)',
                    lambda m:m[0] if m[0].isupper() else m[0]+' ',text)
        text=re.sub(r',(?=\d{1,2}(?:\D|$))',', ',text)
        text=re.sub(r'(?<=[,;:])(?=[A-Za-z])',' ',text)
        text=re.sub(r'(?<=\d)(?=(?:layers|values|bytes|tokens|workers|GiB|KiB|MiB|GB|MB|hours|ms)\b)',' ',text)
        return text
    for q in QUESTIONS:
        for name in ['prompt','context','rationale']:
            if name in q:q[name]=readable(q[name])
        if 'choices' in q:q['choices']={k:readable(v) for k,v in q['choices'].items()}
        if 'principles' in q:q['principles']=list(map(readable,q['principles']))
        for p in q.get('subparts',[]):
            for name in ['prompt','solution']:p[name]=readable(p[name])
            p['principles']=list(map(readable,p['principles']))
    groups=[dict(id=100+l,lesson=l,origin='independent-advanced',
                 title=f'Lecture {l} · Advanced calculations and reasoning',
                 questions=[q['id'] for q in QUESTIONS if q['lesson']==l]) for l in range(1,11)]
    result=dict(version=1,origin='independent-advanced',drills=groups,questions=QUESTIONS)
    (BASE/'drill-additions.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(f'Compiled {len(QUESTIONS)} advanced drills in {len(groups)} lecture sets.')

if __name__=='__main__':
    write()
