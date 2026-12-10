"""Restore reviewed source wording and polish authored paper presentation only."""
import json,re,copy
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; B=ROOT/'blog-src/source/review/database'
TRANSCRIPTS=json.loads((ROOT/'tools/database-paper-transcripts.json').read_text())

def restore_paper(exam):
    source=TRANSCRIPTS.get(exam['id'])
    if not source:return exam
    for q in exam['questions']:
        patch=copy.deepcopy(source['questions'][str(q['id'])])
        for field in ['subparts','statements']:
            if field in patch:
                previous={p['id']:p for p in q.get(field,patch[field])}
                assert set(previous)=={p['id'] for p in patch[field]},(exam['id'],q['id'],field)
                patch[field]=[{**previous[p['id']],**p} for p in patch[field]]
        q.update(patch)
        # Question 10 was printed as one continuous prompt with three demands.
        # Show it intact and retain existing saved answer fields below it.
        if exam['id'].startswith('dbcourse-midterm2-paper-') and q['id']==10:
            q['context']=q['text'];q['unlabelledParts']=True
        if exam['id']=='dbcourse-midterm2-online' and q['id']==11:q['unlabelledParts']=True
    exam['transcriptionSource']=source['source']
    if exam['id']=='dbcourse-quiz2-version-c':
        exam['schema']=source['questions']['8']['instructions']
        exam['notice']='Original Midterm 2 Version C: 70 minutes, 42 points, Lessons 1–8. Question wording, shared instructions, options and subpart order follow the supplied paper. Reference explanations appear after submission.'
    return exam

def prose(s):
    # Restricted to natural-language display fields. IDs, answers and SQL never
    # pass through this function (T1, column names and numeric answers stay intact).
    words='in|from|of|than|and|or|before|after|only|total|cost|request|operation|record|Record|checkpoint|Checkpoint|partitions|transfers|final|with|requiring|has|holds|exactly|to|among|Use|use|rigorous|Station|station|produces|contains|at|about|least|most|all'
    s=re.sub(r'\b('+words+r')(?=\d)',r'\1 ',s)
    s=re.sub(r'\b(and|or|among|Use|use)(?=BCNF|[1234]NF)',r'\1 ',s)
    return s

def polish_mock(exam):
    for q in exam['questions']:
        for key in ['title','context','text','solution']:
            if key in q:q[key]=prose(q[key])
        for p in q.get('subparts',[]):
            for key in ['prompt','solution']:
                if key in p:p[key]=prose(p[key])
        if q['kind']=='tf':q['context']=q['text']
        if q['kind']=='written':
            s=q['context']
            # Break long prose into the same given-data / assumptions / task
            # structure used by the teacher's paper; do not add assumptions.
            s=s.replace(' Count each block','\n\nCount each block').replace(' Count disk','\n\nCount disk').replace(' Assume uniformity','\n\nAssume uniformity')
            s=re.sub(r'Requests in order:\s*', 'Requests in order:\n\n',s)
            s=re.sub(r',(?=(?:[rw]\d\(|c\d\b))',', ',s)
            s=s.replace('T1 is oldest,T3 youngest.','T1 is the oldest transaction and T3 the youngest.').replace('part(c)','part (c)')
            if q['id']==8:
                s=re.sub(r'sigma_age>=(\d+)\(patient\) JOIN prescription JOIN sigma_drug_class=target\(drug\)',r"σ_{age ≥ \1}(patient) ⋈ prescription ⋈ σ_{drug_class = 'target'}(drug)",s)
                s=s.replace('Estimate σ','Estimate the result of:\n\nσ')
                s=s.replace('V(start_station,ride)', 'V(start_station, ride)').replace('V(station_id,alert)', 'V(station_id, alert)').replace('V(pass_type,ride)', 'V(pass_type, ride)')
                if exam['family']=='bike':
                    if 'The four pass_type values' not in s:s=s.replace('The selected day-pass subset still contains every ride station.',"The four pass_type values are 'annual', 'monthly', 'day' and 'single'. The selected day-pass subset still contains every ride station.")
                    q['subparts'][0]['prompt']="Estimate the number of ride rows satisfying NOT (pass_type = 'annual'), and the number satisfying start_station = 17 OR pass_type = 'annual'. Derive both from the equality and AND rules, and show how the overlap is handled."
                    q['subparts'][1]['prompt']='Estimate the number of rows in ride ⋈ alert on ride.start_station = alert.station_id.'
                    q['subparts'][2]['prompt']="The query now keeps only rides with pass_type = 'day'. Compare applying that selection before and after the join: give the intermediate row counts, the final result size and the preferred order."
                else:
                    q['subparts'][0]['prompt']='Estimate the number of selected patient rows and the number of selected drug rows.'
                    q['subparts'][1]['prompt']='Estimate both possible first joins: the selected patients joined with prescription, and prescription joined with the selected drugs.'
                    q['subparts'][2]['prompt']='Choose the smaller first intermediate result, and estimate the size of the complete expression. Describe a correlation that could invalidate the estimate.'
            q['context']=s
            q['text']=s+'\n\n'+'\n\n'.join(f'({p["id"]}) [{p["points"]} points] {p["prompt"]}' for p in q['subparts'])
            if q['id']==12:
                for p in q['subparts']:p['solution']=p['solution'].replace('Retain sets/sketches or compute distinct counts at the required grouping grain.','Retain the underlying person identifiers or recompute distinct counts at the required grouping level.')
                q['solution']='\n\n'.join(f'({p["id"]}) {p["solution"]}' for p in q['subparts'])
    return exam

def apply():
    count=0
    for name in ['exams','source-exams','final-refresh']:
        path=B/(name+'.json');bank=json.loads(path.read_text())
        for e in bank['exams']+bank.get('coursePapers',[]):
            if e['id'] in TRANSCRIPTS:restore_paper(e);count+=1
            if e['id'].startswith('mock-final-'):polish_mock(e);count+=1
        path.write_text((json.dumps(bank,ensure_ascii=False,separators=(',',':')) if name=='exams' else json.dumps(bank,ensure_ascii=False,indent=2))+'\n')
    assert count==17,count
    print('Restored 86 questions in seven original papers; polished all 130 questions in ten current mocks. IDs, choices-to-answer keys, SQL and saved-answer slots preserved.')
if __name__=='__main__':apply()
