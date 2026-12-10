import {questionParts,unitAccess} from './subpart-model.mjs?v=subparts-20261210d';
import {accessState,requiredTopics} from './access-gates.mjs?v=practice-gates-20261209';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function target({key,label,kind,mode,group,keys,fallback=[],questions=[],course,support={}},catalog){
 const questionTopics=keys.flatMap((k,i)=>questions[i]?questionParts(questions[i],course,catalog,k,support).map(p=>p.required):[requiredTopics(catalog,[k],fallback[i]??[])]);
 return {key,label,kind,mode,group,questionTopics,required:[...new Set(questionTopics.flat())]};
}
export function llmReadingCollections(data,catalog,support={}){
 const questions=new Map(data.questions.map(q=>[q.id,q]));
 const groups=[
  ...data.checkpoints.map(g=>({g,mode:'checkpoint',kind:'Checkpoint',label:`Lecture ${String(g.id).padStart(2,'0')} · Checkpoint Quiz`})),
  ...data.quizzes.map(g=>({g,mode:'quiz',kind:'Quiz',label:`Quiz ${g.id}`})),
  ...data.homeworks.map(g=>({g,mode:'homework',kind:'作业练习',label:`HW${g.id} · 作业改编题`})),
  ...data.drills.map(g=>({g,mode:'drill',kind:'专项练习',label:g.title})),
  ...data.exams.map((g,i)=>({g,mode:'exam',kind:'模拟卷',label:`模拟卷 ${String(i+1).padStart(2,'0')}`}))
 ];
 return groups.map(({g,mode,kind,label})=>target({key:`${mode}:${g.id}`,label,kind,mode,group:g.id,keys:g.questions,course:'llm',support,questions:g.questions.map(id=>questions.get(id)),fallback:g.questions.map(id=>{const q=questions.get(id);return q?.topicIds??(q?.topic?[q.topic]:[]);})},catalog));
}
export function databaseReadingCollections(courses,exams,catalog,support={}){
 return [
  ...courses.map(c=>target({key:`checkpoint:${c.lesson}`,label:`L${String(c.lesson).padStart(2,'0')} · Checkpoint Quiz`,kind:'Checkpoint',mode:'checkpoint',group:c.lesson,course:'database',support,questions:c.questions,keys:c.questions.map(q=>`cp:${c.lesson}:${q.id}`),fallback:c.questions.map(q=>q.relatedTopics??[])},catalog)),
  ...exams.map(e=>target({key:`exam:${e.id}`,label:e.title,kind:e.id.startsWith('mock-')?'模拟卷':'试卷',mode:'exam',group:e.id,course:'database',support,questions:e.questions,keys:e.questions.map(q=>`exam:${e.id}:${q.id}`),fallback:e.questions.map(q=>q.topicIds??[])},catalog))
 ];
}
export function readingImpact(read,topic,collections){
 const id=String(topic),without={...read,[id]:false},withTopic={...read,[id]:true};
 return collections.filter(c=>c.required.map(String).includes(id)).map(c=>{
  const before=unitAccess(without,c.questionTopics),after=unitAccess(withTopic,c.questionTopics);
  const newlyUnlocked=c.questionTopics.filter(ids=>!accessState(without,ids).unlocked&&accessState(withTopic,ids).unlocked).length;
  return {...c,before,after,delta:Math.round(10*(after.percent-before.percent))/10,newlyUnlocked,alreadyRead:read[id]===true};
 });
}
export function readingImpactMarkup(rows,{topic,alreadyRead=false,limit=4}={}){
 const row=r=>`<div class="reading-impact-row"><div><span class="reading-impact-kind">${esc(r.kind)}</span><button class="reading-impact-target" data-impact-target="${esc(r.key)}">${esc(r.label)}</button></div><div class="reading-impact-numbers"><strong>${r.alreadyRead?'已计入 ':''}+${r.delta} 个百分点</strong><span>${r.before.percent}% → ${r.after.percent}% · 可做 ${r.after.count}/${r.after.total} 小题</span><small>${r.newlyUnlocked?`${r.alreadyRead?'已帮助解锁':'阅读后可新增作答'} ${r.newlyUnlocked} 题`:'相关题目还需要其他知识点'}</small></div></div>`;
 return `<section class="reading-impact" aria-label="本节阅读对测验解锁的影响"><div class="reading-impact-heading"><h3>${alreadyRead?'本节已计入的测验解锁进度':'读完本节，会推进哪些测验？'}</h3>${alreadyRead?'<span class="reading-impact-status">✓ 本节已读</span>':`<button class="small-button" data-impact-read="${esc(topic)}">标记本节已读</button>`}</div><p class="help">${alreadyRead?'下列为本节已经贡献的解锁进度。':'完成阅读并标记已读后，以下解锁进度会增加。'}这里显示知识点解锁进度；答题完成进度在提交题目后增加。</p>${rows.length?`${rows.slice(0,limit).map(row).join('')}${rows.length>limit?`<details class="reading-impact-more"><summary>再看 ${rows.length-limit} 个关联题集</summary>${rows.slice(limit).map(row).join('')}</details>`:''}`:'<p class="help">本节目前没有关联的测验题集。</p>'}</section>`;
}
