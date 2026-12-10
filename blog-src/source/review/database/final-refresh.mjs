export function mergeFinalEvidence(catalog,bank){
 const c=structuredClone(catalog);
 for(const p of bank.principles){c.sentences[p.id]={topic:p.topic,text:p.text,origin:'final-refresh'};c.translations.sentences[p.id]={source:p.text,text:p.translation};c.topics[p.topic].readingBlocks.push({kind:'prose',sentences:[p.id]});}
 Object.assign(c.questions,bank.evidence);return c;
}
