import {readFileSync} from 'node:fs';
import {mergeAdvancedDrills} from '../blog-src/source/review/llm/advanced-drills.mjs';
import {mergeCourseUpdate,mergeCourseEvidence} from '../blog-src/source/review/llm/course-update.mjs';
import {mergeExamPractice,mergePracticeEvidence} from '../blog-src/source/review/llm/exam-practice.mjs';
import {mergeWrittenGuide,mergeWrittenEvidence} from '../blog-src/source/review/llm/written-guide.mjs';
import {mergeFinalEvidence} from '../blog-src/source/review/database/final-refresh.mjs';
import {withTranslations} from '../blog-src/source/review/sentence-attention.mjs';
import {requiredContent,requiredEvidence} from '../blog-src/source/review/database/review-scope.mjs';
import {withSubpartSupport} from '../blog-src/source/review/subpart-model.mjs';
const root=new URL('../blog-src/source/review/',import.meta.url);
export const readReview=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
export async function reviewFixtures(){
 const read=readReview,cp=read('llm/checkpoints.json'),c=read('llm/course-update.json'),p=read('llm/exam-practice.json'),w=read('llm/written-guide.json');
 let llm=mergeAdvancedDrills(read('llm/content.json'),read('llm/drill-additions.json'));llm.questions.push(...cp.questions);llm.checkpoints=cp.checkpoints;llm=mergeWrittenGuide(mergeExamPractice(mergeCourseUpdate(llm,c),p),w);
 const llmSupport=read('llm/subpart-support.json'),llmCatalog=withSubpartSupport(mergeWrittenEvidence(mergePracticeEvidence(mergeCourseEvidence(read('llm/sentence-evidence.json'),read('llm/knowledge-zh.json'),c),p),w),llmSupport,'llm');
 const previous=globalThis.fetch;globalThis.fetch=async url=>({ok:true,json:async()=>read('database/'+String(url).replace(/^\.\//,'').split('?')[0])});
 const dbModule=await import('../blog-src/source/review/database/exam.mjs'),checkpointModule=await import('../blog-src/source/review/database/checkpoint.mjs');await dbModule.initialise();
 const db=requiredContent(read('database/content.json'));await checkpointModule.initialise(db);globalThis.fetch=previous;
 const dbSupport=read('database/subpart-support.json'),dbCatalog=withSubpartSupport(mergeFinalEvidence(withTranslations(requiredEvidence(read('database/sentence-evidence.json'),db),read('database/knowledge-zh.json')),read('database/final-refresh.json')),dbSupport,'database');
 return {llm,llmCatalog,llmSupport,llmOptions:read('llm/option-analysis.json'),db,dbCatalog,dbSupport,dbModule,checkpointModule,dbCourses:checkpointModule.list(),dbExams:dbModule.all(),dbOptions:read('database/option-analysis.json')};
}
