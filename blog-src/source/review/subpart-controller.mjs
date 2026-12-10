import {accessState} from './access-gates.mjs?v=practice-gates-20261209';
import {seedPartPractice,submitPart,retryPart,selfScorePart,partProgress,gradePart} from './subpart-model.mjs?v=subparts-20261210d';
import {subpartMarkup} from './subpart-view.mjs?v=paper-fidelity-20261210';
export class SubpartController{
 constructor({descriptors,state,legacy,mirror,save,render,topics,optionBank,catalog}){Object.assign(this,{descriptors,state,legacy,mirror,save,render,topics,optionBank,catalog});}
 entry(key){
  const d=this.descriptors.get(key),s=this.state();s.partPractice??={};const e=seedPartPractice(s.partPractice,key,d.q,d.parts,this.legacy(d));
  for(const p of d.parts){e.parts[p.id]??={draft:'',submitted:false,score:null,correct:null,wrongCount:0,history:[],legacy:false};const r=e.parts[p.id];if(r.score!==null&&(!Number.isFinite(r.score)||r.score<0||r.score>p.points))r.score=null;if(r.submitted&&p.kind!=='written'){r.correct=gradePart(p,r.draft,d.q);r.score=r.correct?p.points:0;}else if(r.submitted&&r.score!==null)r.correct=r.score===p.points;if(r.legacy&&r.correct===false&&!r.wrongCount)r.wrongCount=1;}
  return e;
 }
 progress(key){const d=this.descriptors.get(key);return partProgress(this.entry(key),d.parts);}
 reopenWrong(key){
  const d=this.descriptors.get(key);if(!d)return;
  const entry=this.entry(key),wrong=d.parts.filter(p=>entry.parts[p.id].wrongCount>0),targets=wrong.length?wrong:d.parts;
  for(const p of targets)if(retryPart(entry,p,this.state().read))this.mirror(d,entry,{p,action:'retry',wrongDelta:0});
 }
 markup(key,options){const d=this.descriptors.get(key);return subpartMarkup(d,this.entry(key),this.state().read,this.topics,this.optionBank,this.catalog,options);}
 handle(event){
  const el=event.type==='click'?event.target.closest('[data-subpart-action]'):event.target;
  const key=el?.dataset.subpartKey;if(!key)return false;
  const d=this.descriptors.get(key),p=d?.parts.find(p=>p.id===el.dataset.subpartId);if(!p)return true;
  if(!accessState(this.state().read,p.required).unlocked)return true;
  const entry=this.entry(key),r=entry.parts[p.id],before=r.wrongCount;let changed=false,redraw=false,action='draft';
  if(el.hasAttribute('data-subpart-draft')&&['input','change'].includes(event.type)&&!r.submitted){r.draft=String(el.value).slice(0,30000);changed=true;}
  else if(el.hasAttribute('data-subpart-score')&&event.type==='change'){action='score';changed=selfScorePart(entry,p,el.value===''?null:Number(el.value),this.state().read);redraw=changed;}
  else if(event.type==='click'){
   event.preventDefault();action=el.dataset.subpartAction;
   changed=action==='submit'?submitPart(entry,p,this.state().read,d.q):action==='retry'?retryPart(entry,p,this.state().read):['master','wrong'].includes(action)?selfScorePart(entry,p,action==='master'?p.points:0,this.state().read):false;redraw=changed;
   if(!changed&&action==='submit'&&!r.draft.trim())el.closest('.subpart-card')?.querySelector('textarea,input')?.focus();
  }
  if(changed){this.mirror(d,entry,{p,action,wrongDelta:r.wrongCount-before});this.save();if(redraw)this.render();}
  return true;
 }
}
