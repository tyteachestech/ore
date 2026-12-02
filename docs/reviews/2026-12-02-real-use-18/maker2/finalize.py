import json
from pathlib import Path
out=Path('codex-out/maker2'); lib=Path('codex-out/libs/maker2')
a=json.loads((out/'audit.json').read_text());v=json.loads((out/'verification.json').read_text())
ids=['01M8S5H1DQZWZF3FBP5RMVKCBR','01M93F9V0V1YB4AYBQH54JBE5N','01M93FC13GNH3P9SEB64APGE3A','01M93FCMQAP2YMV8F04N5SZBKB']
(out/'duplicates.json').write_text(json.dumps([{'id':c['meta']['id'],'file':c['file'],'kind':c['meta']['kind'],'state':c['meta']['state'],'created':c['meta']['created'],'question':c['question'],'answer':c['answer']} for c in a['made'] if c['meta']['id'] in ids],indent=2))
(out/'digs.json').write_text((lib/'skills/learning/digs.json').read_text())
rows=[json.loads(l) for l in (out/'timings.jsonl').read_text().splitlines()]
valid=[r for r in rows if not (r['label']=='Explain check' or r['ms']==4047)]
notes={1:'Source reading, goal and first Forge reflection; unmetered',2:'Dig and second Forge use; unmetered',3:'Third Forge use and exercise; unmetered',4:'Source revisit and highlighted try; unmetered',5:'Exercise maintenance and recovery; unmetered'}
t=['| Day | Review credit / ratings | Reading / applying | Adding | Measured waiting | Lost / extra work |','|---|---:|---|---|---:|---|']
for d,x in v['byDay'].items():
 n=int(d[-2:]);s=x['credit']/1000;wait=sum(r['ms'] for r in valid if r['day']==n)/1000
 add='One 124-word source; table + Forge exercises' if n==1 else 'No source imports'
 loss={1:'Had to interpret blank Dig result',2:'No lost writing observed',3:'Goal test used 320 s simulated thinking',4:'Quick goal test used 320 s simulated thinking',5:'Two duplicate exercises; 3 extra cell creations to demonstrate both pairs'}[n]
 t.append(f"| Dec {n} | {int(s//60)}:{s%60:06.3f} / {x['ratings']} | {notes[n]} | {add} | {wait:.3f} s | {loss} |")
p=out/'report.md';p.write_text(p.read_text().replace('<!-- DAY_TABLE -->','\n'.join(t)))
f=['# Felt slow','', 'These are action-to-observed-result intervals measured with performance.now(). They are not all first-feedback measurements. Artificial clock advances are excluded.','', '| Day | Milliseconds | Action | Meaning |','|---|---:|---|---|']
for r in sorted(rows,key=lambda r:r['ms'],reverse=True):
 note='Completed action or observed control; includes Playwright overhead'
 if r['label']=='Explain check':note='EXCLUDE as completed AI latency: rating buttons appeared while grading continued'
 if r['ms']==4047:note='EXCLUDE as app latency: confirmation guard required a deliberate second press'
 if r['label']=='Import workshop guide':note='Source heading visible; reader body was still opening'
 if r['label'].startswith('Save highlighted'):note='Click returned; not the background AI completion'
 if 'grading' in r['label']:note='Real AI response received'
 f.append(f"| {r['day']} | {r['ms']:,} | {r['label']} | {note} |")
f+=['','Dig Day 1: the result was observed within 15,947 ms, but the observer was not attached for exact completion. It had one eligible idea and did not run the normal AI check. Day-2 Dig feedback was already available when its observer attached (23 ms); no trustworthy completed-feedback latency was retained. These are not added to the waiting totals.']
(out/'felt-slow.md').write_text('\n'.join(f)+'\n')
log=out/'log.md';s=log.read_text().replace('Sent explanation; waiting on real AI with visible activity.','Sent explanation; waiting for its result. The later file audit showed only one idea, so no normal AI check ran.')
s+='- Day 5 | New exercise | The cell notification only says Exercise made, as on Day 1; I read study.ts to confirm when new exercises enter review. Suggested UX: say starts tomorrow in that transient message.\n'
s+='- Day 5 | Close/audit | 15 effective ratings matched independent FSRS transitions; final Home showed 7 of 5 minutes. No lost canonical exercise text.\n'
log.write_text(s)
print('Artifacts bytes excluding screenshots:',sum(p.stat().st_size for p in out.rglob('*') if p.is_file() and p.suffix!='.png'))
print('Verified ratings:',v['checked'],'errors:',v['errors']);print('Duplicate evidence records:',len(json.loads((out/'duplicates.json').read_text())))
