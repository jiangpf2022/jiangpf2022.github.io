// Apply an additive source layer without changing archived question IDs/state.
export function mergeCourseUpdate(data,bank){
 if(bank.version!==1||bank.homeworks?.length!==5||bank.exams?.length!==10)throw Error('最新复习资料格式错误');
 const ids=new Set(data.questions.map(q=>q.id));
 for(const q of bank.questions){if(ids.has(q.id))throw Error('最新题目编号冲突');ids.add(q.id);}
 return {...data,questions:[...data.questions,...bank.questions],retiredExams:data.exams,exams:bank.exams,homeworks:bank.homeworks,guide:bank.guide};
}
export function mergeCourseEvidence(catalog,translations,bank){
 const c=structuredClone(catalog),z=structuredClone(translations);
 const id='06648992155c70e5';
 const text='The latest supplied final study guide specifies 20 multiple-choice questions worth 40 points and 9 free-response questions worth 60 points; it does not state an exam duration or permitted cheat-sheet size.';
 if(c.sentences[id]){c.sentences[id].text=text;z.sentences[id]={source:text,text:'最新期末指南规定 20 道选择题占 40 分、9 道简答题占 60 分；文件未说明考试时长或允许携带的 cheatsheet 页数。'};}
 const additions=new Map();
 for(const p of bank.principles){
  c.sentences[p.id]={topic:p.topic,text:p.text,origin:'current-guide-homework'};
  z.sentences[p.id]={source:p.text,text:p.translation};
  additions.set(p.topic,[...(additions.get(p.topic)??[]),p.id]);
 }
 // Blend into the existing topic prose; do not introduce a separate appendix.
 for(const [topic,ids]of additions){const blocks=c.topics[topic].readingBlocks;for(let i=0;i<ids.length;i+=3)blocks.push({kind:'prose',sentences:ids.slice(i,i+3)});}
 for(const q of bank.questions)c.questions[q.id]={sentences:q.evidence,...(q.partEvidence&&Object.keys(q.partEvidence).length?{parts:q.partEvidence}:{})};
 return {...c,translations:z};
}
export function scoreParts(q){return (q.subparts??['a','b','c','d'].map(id=>({id}))).map(p=>({id:p.id,points:p.points??q.points/(q.subparts?.length||4)}));}
export function examLimits(exam,questions){const qs=exam.questions.map(id=>questions.get(id));return {choices:qs.filter(q=>q.kind==='choice').length,written:qs.filter(q=>q.kind==='written').length,auto:qs.filter(q=>q.kind==='choice').reduce((n,q)=>n+q.points,0),self:qs.filter(q=>q.kind==='written').reduce((n,q)=>n+q.points,0)};}
