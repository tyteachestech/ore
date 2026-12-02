from pathlib import Path
import json,sys,re
root=Path('codex-out/libs/reader3');out=Path('codex-out/reader3');day=int(sys.argv[1]);date=f'2026-12-{day:02d}'
reviews=[]
for p in (root/'reviews').glob('*.jsonl'):
 for l in p.read_text().splitlines():
  try:r=json.loads(l)
  except:continue
  if r.get('ts','').startswith(date) and not r.get('session','').startswith('01M8T2'): reviews.append({k:r.get(k) for k in ['ts','card','rating','elapsed_ms','state_after']})
items=[]
for p in (root/'items').rglob('doc.md'):
 s=p.read_text()
 if any(x in str(p) for x in ['fieldwork','field-notes','first-20-hours','linked-notes','notes-and-links']):
  ans=[]
  for a in p.parent.glob('annotations*.jsonl'):
   latest={}
   for l in a.read_text().splitlines():
    r=json.loads(l);latest[r['id']]=r
   ans.extend({k:r.get(k) for k in ['id','ts','intent','exact','note','status']} for r in latest.values())
  items.append({'path':str(p),'frontmatter':s.split('---')[1][:1700],'words':len(s.split()),'annotations':ans})
res={'day':day,'reviews':reviews,'credited_ms':sum(min(r.get('elapsed_ms') or 0,180000) for r in reviews),'items':items}
(out/f'audit-d{day}.json').write_text(json.dumps(res,indent=2))
print('day',day,'ratings',len(reviews),'credited_ms',res['credited_ms'],'sources',[(i['path'].split('/')[-2],len(i['annotations'])) for i in items])
