"""Public metadata only: source-deck coverage and official navigation, no bank scraping."""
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
rows='''0|l00-course-orientation|how-this-course-works,getting-stuck,honesty-and-ai
1|l01-intro-data-models|what-is-a-dbms,data-categories-models,design-phases,relational-model,first-sql,keys
2|l02-er-and-relational-algebra|er-basics,notations,keys-in-practice,ra-core-operators,ra-join,relationship-sets,weak-entities-roles
3|l03-cardinality-setops-sql-ddl|cardinality-participation,sql-ddl-constraints,complex-attributes,specialization,ra-set-operations,sql-basics,aggregation
4|l04-joins-reduction-advanced-sql|outer-joins,reduction-to-schemas,division,window-functions,patterns-dates-with,recursion,modifying-data,views,functions-procedures-triggers
5|l05-security-rest-normalization|a-database-of-your-own,sql-from-code-and-injection,authorization,rest-resources,functional-dependencies,closure-and-keys,first-to-third-normal-form,bcnf,beyond-bcnf,decomposition
6|l06-storage-and-indexing|dbms-architecture,storage-hierarchy,raid,file-organization,buffer-management,index-basics,btrees,hashing-composite
7|l07-query-processing-optimization|query-compilation,selection-algorithms,join-algorithms,materialization-pipelining
8|l08-transactions-concurrency|equivalence-rules,join-ordering-cost,acid,transaction-states,schedules,conflict-serializability,locking-deadlock,isolation-levels
9|l09-recovery-warehouse|wal-recovery,warehouse-vs-lake,star-schema,olap-cubes
10|l10-semistructured-document|flexible-schema,json-model,querying-json,when-to-denormalize
11|l11-bigdata-graph-streaming|big-data-motivation,sharding-keyvalue,mapreduce,streaming,graph
12|l12-vector-llm-agents|embeddings-similarity,vector-indexes,rag,agents
13|l13-engines-semantic|taken-apart,duckdb,presto-lakehouse,spark,velox,flink-kafka,semantic-operators,semantic-optimization,same-query-different-answer'''
ids={1:[[1],[2],[3],[4],[5,6],[7,8]],2:[[9],[10],[11],[12],[13],[14],[14]],3:[[15],[16],[17],[18,19],[20],[21,22],[23]],4:[[24,25,26],[27],[28],[29,30],[31],[32,33],[34],[35],[36]],5:[[37],[38],[39],[40,41],[42],[43,44],[46],[47],[48],[45,49,50,51]],6:[[52],[53,54],[55,56],[57],[58],[59,60],[61],[62,63,64]],7:[[65],[66,67],[68,69,70,72],[71]],8:[[73,74],[75,76,77],[78],[79],[80],[81,82],[84,85],[83,86,87,88]],9:[[89,90,91,92],[93,94],[95,96],[97,98]],10:[[99],[100],[101,102,103],[104]]}
db=json.loads((B/'database/content.json').read_text());titles={l['id']:l['title'] for l in db['lessons']};titles.update({0:'Course orientation',11:'Big data, graph & streaming',12:'Vectors, LLMs & agents',13:'Engines & semantic operators（选修）'})
counts=[15,17,26,37,28,20,12,29,20,14,17]
lessons=[]
for line in rows.splitlines():
 n,slug,units=line.split('|');n=int(n);units=units.split(',');items=[]
 for i,name in enumerate(units,1):
  uslug=f'l{n:02}-u{i}-{name}';items.append({'slug':uslug,'title':name.replace('-',' ').replace('sql','SQL').replace('dbms','DBMS').replace('rag','RAG').replace('bcnf','BCNF').replace('json','JSON').replace('llm','LLM').title(),'url':'https://dbcourse.app/lesson/'+uslug,'topicIds':[f'{t:03}' for t in ids.get(n,[[] for _ in units])[i-1]]})
 lessons.append({'lesson':n,'slug':slug,'title':titles[n],'units':items,**({'checkpointUrl':'https://dbcourse.app/checkpoint/'+slug} if n<=12 else {}),**({'practiceUrl':'https://dbcourse.app/practice/'+slug+'/all','availableCount':counts[n-1]} if 1<=n<=11 else {})})
assert sum(len(l['units']) for l in lessons)==88
assert {t for l in lessons for u in l['units'] for t in u['topicIds']}=={t['id'] for t in db['topics']}
(B/'database/official-practice.json').write_text(json.dumps({'checkedAt':'2026-12-08','lessons':lessons},ensure_ascii=False,indent=2)+'\n')
print('LLM: 10 decks,',coverage['totalPages'],'pages/slides; DB: 14 lessons, 88 units, all 104 local topics linked')
