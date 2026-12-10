import {accessState} from './access-gates.mjs?v=practice-gates-20261209';
import {unpackWritten} from './written-parts.mjs?v=checkpoint-20261207';
const canon=v=>String(v??'').normalize('NFKC').trim().toLowerCase().replace(/[\s_,%]/g,'').replace(/[–−—]/g,'-');
export function withSubpartSupport(catalog,support,course){
 const questions={...catalog.questions};
 for(const [key,item] of Object.entries(support))if(item.parts){
  const entries=Object.entries(item.parts),parts=Object.fromEntries(entries.map(([id,p],i)=>[course==='llm'?String(i):id,p.sentences]));
  questions[key]={...questions[key],parts,sentences:[...new Set(entries.flatMap(([,p])=>p.sentences))]};
 }
 return {...catalog,questions};
}
export function hasSubparts(q){return q.kind==='tf'||q.kind==='fields'&&q.answer?.length>1||q.subparts?.length>1;}
export function subpartMistakeEvidence(catalog,key,counts){
 const parts=catalog.questions[key]?.parts;if(!parts||!counts)return null;
 const sentenceWrongCounts={},topicWrongCounts={},wrongPartIds=[];
 for(const [id,n] of Object.entries(counts))if(Number.isFinite(n)&&n>0){
  const ids=[...new Set(parts[id]??[])];if(!ids.length)continue;wrongPartIds.push(id);
  for(const sid of ids)sentenceWrongCounts[sid]=(sentenceWrongCounts[sid]??0)+n;
  for(const topic of new Set(ids.map(sid=>catalog.sentences[sid]?.topic).filter(t=>t!==undefined)))topicWrongCounts[topic]=(topicWrongCounts[topic]??0)+n;
 }
 return wrongPartIds.length?{sentenceWrongCounts,topicWrongCounts,wrongPartIds,topicIds:Object.keys(topicWrongCounts)}:null;
}
export function questionParts(q,course,catalog,key,overrides={}){
 const map=overrides[key]??{},source=catalog?.questions?.[key]??{},ids=source.parts??{};
 let parts;
 if(q.kind==='tf')parts=q.statements.map(p=>({...p,prompt:p.text,kind:'choice',choices:{True:'True',False:'False'},answer:q.answers[p.id]?'True':'False'}));
 else if(q.kind==='fields')parts=q.answer.map((a,i)=>({id:String(i+1),prompt:map.prompts?.[i]??`Answer (${i+1})`,kind:'choice',choices:Object.fromEntries((q.fieldChoices?.[i]??(/^(true|false)$/i.test(String(a))?['True','False']:[])).map(v=>[String(v),String(v)])),answer:String(a)}));
 else if(q.subparts?.length)parts=q.subparts.map(p=>({...p,kind:q.kind==='composite'?(p.choices?'choice':'number'):'written'}));
 else parts=[{id:'answer',prompt:q.prompt??q.text??'',kind:q.kind}];
 return parts.map((p,i)=>{
  const sentenceIds=map.parts?.[p.id]?.sentences??(parts.length===1?source.sentences:(Object.hasOwn(ids,'0')?ids[String(i)]:ids[p.id]))??source.sentences??[];
  const required=[...new Set(sentenceIds.map(s=>catalog?.sentences?.[s]?.topic).filter(t=>t!==undefined).map(String))];
  const explicitPoints=p.points??(q.points?Number(q.points)/parts.length:1);
  return {...p,index:i,points:explicitPoints,solution:map.parts?.[p.id]?.solution??p.solution??'',sentenceIds,required:required.length?required:(q.topicIds??q.relatedTopics??(q.topic?[q.topic]:[])).map(String),analysisId:q.kind==='fields'?String(i+1):p.id};
 });
}
export function unitAccess(read,units){
 const knowledge=accessState(read,units.flatMap(u=>Array.isArray(u)?u:u.required)),count=units.filter(u=>accessState(read,Array.isArray(u)?u:u.required).unlocked).length,total=units.length;
 return {...knowledge,count,total,percent:total?Math.floor(1000*count/total)/10:100,unit:'小题',knowledge,unlocked:count===total,available:count>0};
}
export function restorePartPractice(raw){
 const out={};if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;
 for(const [key,entry] of Object.entries(raw).slice(0,3000)){
  if(!/^[\w:.-]{1,180}$/.test(key)||['__proto__','constructor','prototype'].includes(key)||!entry||typeof entry!=='object')continue;
  const parts={};for(const [id,p] of Object.entries(entry.parts??{}).slice(0,30)){
   if(!/^[\w-]{1,30}$/.test(id)||['__proto__','constructor','prototype'].includes(id)||!p||typeof p!=='object')continue;
   const history=Array.isArray(p.history)?p.history.slice(-100).filter(h=>h&&typeof h.at==='string').map(h=>({at:h.at.slice(0,40),draft:String(h.draft??'').slice(0,30000),correct:typeof h.correct==='boolean'?h.correct:null,score:Number.isFinite(h.score)?Math.max(0,h.score):null,wasWrong:h.wasWrong===true})):[];
   parts[id]={draft:String(p.draft??'').slice(0,30000),submitted:p.submitted===true,correct:typeof p.correct==='boolean'?p.correct:null,score:Number.isFinite(p.score)?Math.max(0,p.score):null,history,wrongCount:Number.isSafeInteger(p.wrongCount)?Math.max(0,p.wrongCount):0,legacy:p.legacy===true};
  }
  out[key]={parts,legacyText:String(entry.legacyText??'').slice(0,60000)};
 }
 return out;
}
export function seedPartPractice(store,key,q,parts,{raw,submitted=false,scores=[],correct=[],wrongCounts={}}={}){
 if(store[key])return store[key];
 const values=q.kind==='tf'?parts.map(p=>typeof raw?.[p.id]==='boolean'?raw[p.id]?'True':'False':''):q.kind==='fields'?Array.isArray(raw)?raw:[]:unpackWritten(q,raw).values;
 const legacyText=q.kind==='written'?unpackWritten(q,raw).legacy:'';
 const entry={parts:{},legacyText};
 for(const p of parts){const value=String(values[p.index]??''),done=Boolean(submitted);entry.parts[p.id]={draft:value,submitted:done,correct:done?(typeof correct[p.index]==='boolean'?correct[p.index]:p.kind==='written'?null:gradePart(p,value,q)):null,score:done?(Number.isFinite(scores[p.index])?scores[p.index]:p.kind==='written'?null:gradePart(p,value,q)?p.points:0):null,history:[],wrongCount:wrongCounts[p.id]??wrongCounts[p.index]??0,legacy:true};}
 store[key]=entry;return entry;
}
export function gradePart(p,value,q={}){
 if(p.kind==='written')return null;
 if(canon(value)===canon(p.answer))return true;
 const actual=canon(value),expected=canon(p.answer);
 if(/^[-+]?\d*\.?\d+$/.test(actual)&&/^[-+]?\d*\.?\d+$/.test(expected))return Math.abs(Number(actual)-Number(expected))<(q.kind==='fields'?(q.quiz===4?.000500001:.005000001):1e-12);
 return false;
}
export function submitPart(entry,p,read,q={},at=new Date().toISOString()){
 const record=entry.parts[p.id];if(!record||!accessState(read,p.required).unlocked||record.submitted||!record.draft.trim())return false;
 record.correct=gradePart(p,record.draft,q);record.score=record.correct===null?null:record.correct?p.points:0;record.submitted=true;record.legacy=false;
 record.history.push({at,draft:record.draft,correct:record.correct,score:record.score,wasWrong:record.correct===false});record.history=record.history.slice(-100);if(record.correct===false)record.wrongCount++;return true;
}
export function retryPart(entry,p,read){if(!accessState(read,p.required).unlocked||!entry.parts[p.id]?.submitted)return false;const r=entry.parts[p.id];r.submitted=false;r.score=null;r.correct=null;r.draft='';r.legacy=false;return true;}
export function selfScorePart(entry,p,value,read){
 const r=entry.parts[p.id];if(p.kind!=='written'||!r?.submitted||!accessState(read,p.required).unlocked||value===null||!Number.isFinite(value)||value<0||value>p.points)return false;
 const old=r.correct;r.score=value;r.correct=value===p.points;
 if(r.history.length){const h=r.history.at(-1);if(value<p.points&&!h.wasWrong){r.wrongCount++;h.wasWrong=true;}h.correct=r.correct;h.score=value;}
 else if(value<p.points&&old!==false)r.wrongCount++;
 return true;
}
export function partProgress(entry,parts){const done=parts.filter(p=>entry?.parts[p.id]?.submitted).length;return {done,total:parts.length,complete:done===parts.length,score:parts.reduce((n,p)=>n+(entry?.parts[p.id]?.submitted?entry.parts[p.id].score??0:0),0),graded:parts.filter(p=>entry?.parts[p.id]?.submitted&&entry.parts[p.id].score!==null).length};}
