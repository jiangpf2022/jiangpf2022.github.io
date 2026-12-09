export const REQUIRED_SCOPE=1;
const optionalTitle=title=>/\(\s*optional\s*\)/i.test(title);
export function requiredContent(content){return {...content,topics:content.topics.filter(t=>!optionalTitle(t.title))};}
export function requiredCourses(courses,content){
 const topics=new Set(content.topics.map(t=>t.id));
 return courses.map(c=>({...c,questions:c.questions.filter(q=>!(q.lesson===4&&q.page>=141&&q.page<=144)).map(q=>({...q,relatedTopics:q.relatedTopics.filter(id=>topics.has(id))}))}));
}
export function requiredEvidence(catalog,content){
 const topicIds=new Set(content.topics.map(t=>t.id)),sentences=Object.fromEntries(Object.entries(catalog.sentences).filter(([,s])=>topicIds.has(s.topic)));
 const keep=ids=>ids.filter(id=>Object.hasOwn(sentences,id));
 return {...catalog,topics:Object.fromEntries(Object.entries(catalog.topics).filter(([id])=>topicIds.has(id))),sentences,questions:Object.fromEntries(Object.entries(catalog.questions).filter(([,q])=>keep(q.sentences).length).map(([id,q])=>[id,{...q,sentences:keep(q.sentences),...(q.parts?{parts:Object.fromEntries(Object.entries(q.parts).map(([p,ids])=>[p,keep(ids)]).filter(([,ids])=>ids.length))}:{})}]))};
}
export function reviewTotals(content,state){
 const questions=content.topics.flatMap(t=>t.questions);
 return {topics:content.topics.length,questions:questions.length,read:content.topics.filter(t=>state.read[t.id]).length,answered:questions.filter(q=>state.answers[q.id]?.history.length).length};
}
export function checkpointPosition(active,source,saved){
 const current=Number.isInteger(saved.current)?saved.current:0;
 if(saved.requiredScope===REQUIRED_SCOPE)return Math.max(0,Math.min(active.questions.length-1,current));
 const ids=new Set(active.questions.map(q=>q.id)),next=source.questions.slice(Math.max(0,current)).find(q=>ids.has(q.id));
 return next?active.questions.findIndex(q=>q.id===next.id):active.questions.length-1;
}
