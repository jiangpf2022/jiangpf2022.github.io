// Append independent practice without renumbering source groups or questions.
export function mergeAdvancedDrills(content, bank) {
  if (bank.version!==1 || !Array.isArray(bank.drills) || !Array.isArray(bank.questions)) throw new Error('进阶专项题库格式错误');
  const ids=new Set(content.questions.map(q=>q.id)),groups=new Set(content.drills.map(g=>g.id));
  for(const q of bank.questions){
    if(ids.has(q.id)||q.group!=='drill'||q.origin!=='independent-advanced')throw new Error('进阶专项题目编号冲突');
    ids.add(q.id);
  }
  for(const g of bank.drills){
    if(groups.has(g.id)||!g.questions.every(id=>bank.questions.some(q=>q.id===id)))throw new Error('进阶专项分组错误');
    groups.add(g.id);
  }
  return {...content,questions:[...content.questions,...bank.questions],drills:[...content.drills,...bank.drills]};
}
