// Daily multiple choice and exam-focused free response share original evidence,
// while their question IDs and saved answers remain independent.
export function mergeExamPractice(data,bank){
 if(bank.version!==1||bank.homeworks.length!==5||bank.writtenCollections.length!==5)throw Error('作业考点题库格式错误');
 const ids=new Set(data.questions.map(q=>q.id));
 for(const q of bank.questions){if(ids.has(q.id))throw Error('作业改编题编号冲突');ids.add(q.id);}
 const byId=new Map(data.questions.map(q=>[q.id,q]));
 const archive=[...data.homeworks.map(h=>({...h,id:300+h.id,title:`HW${h.id} · 原作业逐项复盘`,featured:false,archiveMode:'homework',archiveId:h.id})),...data.drills.map(g=>({...g,title:g.origin==='independent-advanced'?`Lecture ${g.lesson} · 综合问答`:`原讲义 · ${g.title}`,questions:g.questions.filter(id=>byId.get(id).kind==='written'),featured:false,archiveMode:'drill',archiveId:g.id})).filter(g=>g.questions.length)];
 const drills=data.drills.map(g=>({...g,title:`Lecture ${g.lesson} · 专项选择题`,questions:g.questions.filter(id=>byId.get(id).kind==='choice')})).filter(g=>g.questions.length);
 return {...data,questions:[...data.questions.map(q=>bank.fieldChoices[q.id]?{...q,fieldChoices:bank.fieldChoices[q.id]}:q),...bank.questions],legacyHomeworks:data.homeworks,legacyDrills:data.drills,homeworks:bank.homeworks,drills,writtenCollections:[...bank.writtenCollections,...archive],practiceCoverage:bank.coverage};
}
export function mergePracticeEvidence(catalog,bank){
 const c=structuredClone(catalog);
 for(const p of bank.principles){
  c.sentences[p.id]={topic:p.topic,text:p.text,origin:'homework-exam-principle'};
  c.translations.sentences[p.id]={source:p.text,text:p.translation};
  c.topics[p.topic].readingBlocks.push({kind:'prose',sentences:[p.id]});
 }
 for(const q of bank.questions)c.questions[q.id]={sentences:q.evidence,...(q.partEvidence?{parts:q.partEvidence}:{})};
 return c;
}
export function preparePracticeState(state,data){
 if(state.practiceVersion===1)return state;
 const byId=new Map(data.questions.map(q=>[q.id,q]));
 for(const g of data.writtenCollections.filter(g=>!g.featured)){
  const originals=g.archiveMode==='homework'?data.legacyHomeworks:data.legacyDrills,source=originals.find(x=>x.id===g.archiveId),oldKey=`${g.archiveMode}-${g.archiveId}`,oldPos=state.positions[oldKey]??0,oldId=source.questions[oldPos],index=g.questions.indexOf(oldId);
  if(index>=0){state.positions[`written-${g.id}`]??=index;if(state.view===g.archiveMode&&state.selected[g.archiveMode]===g.archiveId){state.view='written';state.selected.written=g.id;}}
  if(g.archiveMode==='drill'){
   const active=data.drills.find(x=>x.id===g.archiveId),newIndex=active?.questions.indexOf(oldId)??-1;
   if(newIndex>=0)state.positions[`drill-choice-v1-${g.archiveId}`]??=newIndex;
  }
 }
 state.practiceVersion=1;return state;
}
