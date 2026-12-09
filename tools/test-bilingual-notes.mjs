import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withTranslations,translatedText,notesMarkup,sentenceCounts} from '../blog-src/source/review/sentence-attention.mjs';
const root=new URL('../blog-src/source/review/',import.meta.url),read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
let pairs=0,sentences=0,captions=0;
for(const course of ['database','llm']){
 const catalog=read(course+'/sentence-evidence.json'),translations=read(course+'/knowledge-zh.json'),snapshot=JSON.stringify(catalog),bilingual=withTranslations(catalog,translations);
 assert.equal(translations.language,'zh-CN');assert.equal(Object.keys(translations.sentences).length,Object.keys(catalog.sentences).length);
 for(const [id,s] of Object.entries(catalog.sentences)){
  const zh=translatedText(bilingual,'sentences',id,s.text);assert.ok(zh,id);assert.equal(translations.sentences[id].source,s.text);assert.doesNotMatch(zh,/ZXQ\d|⟦\d{6}⟧|(?:\b[A-Za-z][A-Za-z-]*[ ,;]+){7}/,`${course}:${id}`);sentences++;
 }
 for(const [tid,t] of Object.entries(catalog.topics)){
  const blocks=t.readingBlocks??t.blocks,html=notesMarkup(bilingual,tid,[]),expected=blocks.length+Number(Boolean(t.introduction));
  assert.equal((html.match(/class="bilingual-paragraph"/g)??[]).length,expected,`${course} ${tid}: one pair per source paragraph`);
  assert.equal((html.match(/class="note-translation" lang="zh-CN"/g)??[]).length,blocks.length+(t.figures??[]).length);
  for(const b of blocks){for(const id of b.sentences){assert.equal(html.split(`id="sentence-${id}"`).length-1,1);assert.equal(html.split(`id="translation-${id}"`).length-1,1);assert.ok(html.indexOf(`id="sentence-${id}"`)<html.indexOf(`id="translation-${id}"`));}}
  if(t.introduction)assert.ok(translatedText(bilingual,'introductions',tid,t.introduction));
  for(const f of t.figures??[]){assert.ok(translatedText(bilingual,'captions',f.path,f.caption));captions++;}
  pairs+=expected;
 }
 // Both languages reflect the same historical mistake, without doubling its count.
 const [qid,mapping]=Object.entries(catalog.questions)[0],sid=mapping.sentences[0],topic=catalog.sentences[sid].topic,rows=[{id:qid,wrongCount:4}];
 assert.equal(sentenceCounts(bilingual,rows).get(sid).count,4);assert.deepEqual([...sentenceCounts(bilingual,rows)],[...sentenceCounts(catalog,rows)]);
 const html=notesMarkup(bilingual,topic,rows);assert.match(html,new RegExp(`id="sentence-${sid}"[^>]*attention-red`));assert.match(html,new RegExp(`id="translation-${sid}"[^>]*attention-red`));
 assert.equal(JSON.stringify(catalog),snapshot,'Original English, question mappings and sentence IDs must not change');
}
assert.equal(pairs,664);assert.equal(sentences,2717);assert.equal(captions,152);
const llmZh=Object.values(read('llm/knowledge-zh.json').sentences),dbZh=Object.values(read('database/knowledge-zh.json').sentences);
assert.match(llmZh.find(e=>e.source.startsWith('1 PFLOP/s-day')).text,/10¹⁵.*10¹⁹/,'Scientific exponents retain their meaning');
assert.match(llmZh.find(e=>e.source.startsWith('Scaled scores [0,ln 3]')).text,/\(V₁\+3V₂\)\/4/);
assert.match(llmZh.find(e=>e.source.startsWith('Input drift alone')).text,/不能据此断定/,'A lack of evidence is not a claim that accuracy cannot change');
assert.match(dbZh.find(e=>e.source.startsWith('A smaller outer one-pass')).text,/抵消.*内层/,'Compare the saved outer cost with the additional inner reads');
for(const e of dbZh.filter(e=>e.source.includes('determinant')))assert.doesNotMatch(e.text,/行列式/,'FD determinants are attribute sets, not matrix determinants');
const small={sentences:{a:{topic:1,text:'A precise principle.'}},topics:{1:{blocks:[{kind:'prose',sentences:['a']}]}},questions:{}};
const unsafe=withTranslations(small,{sentences:{a:{source:'A precise principle.',text:'中文 <script>alert(1)</script>'}}});assert.match(notesMarkup(unsafe,1,[]),/中文 &lt;script&gt;/);assert.doesNotMatch(notesMarkup(unsafe,1,[]),/<script>/);
const stale=withTranslations(small,{sentences:{a:{source:'An outdated sentence.',text:'过期译文'}}});assert.ok(!notesMarkup(stale,1,[]).includes('过期译文'));assert.match(notesMarkup(stale,1,[]),/A precise principle/);
console.log('Bilingual knowledge notes passed: 165 topics, 664 English/Chinese paragraph pairs, 2,717 sentence translations, 152 figure captions, unchanged originals, precise shared mistake counts, stale-translation fallback and HTML escaping.');
