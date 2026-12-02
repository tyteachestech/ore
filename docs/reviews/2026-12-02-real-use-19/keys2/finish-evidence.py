from pathlib import Path
import json,re,collections
p=Path('codex-out/keys2')
rows=[json.loads(x) for x in (p/'timings.jsonl').read_text().splitlines()]
valid=[r for r in rows if r['label']!='Stop pending tutor reply']
lines=['# Felt slow — all measured intervals','', 'Sorted longest first. UI = keyboard action to the observed usable state; service = bridge request to response, recorded from Day 3 onward. These overlap; do not add the columns together. Background enrichment and an already-stopped tutor request are not time blocked at the keyboard. Timers use performance.now(). The 6.5 ms Day 1 stop sample was a no-op after the reply completed and is excluded. Labels called “full reply” stop at the end of the request, not necessarily the last animated character.','', '| Day | Seconds | Layer | Action |','| --- | ---: | --- | --- |']
for r in sorted(valid,key=lambda r:r['ms'],reverse=True):
 label=r['label'].replace('|','\\|')
 lines.append(f"| {r['day']} | {r['ms']/1000:.4f} | {'Service' if r.get('kind')=='service' else 'UI'} | {label} |")
(p/'felt-slow.md').write_text('\n'.join(lines)+'\n')
log=(p/'log.md').read_text().splitlines()
log=[l.replace('Recall and application text were retained in the source note; Finish started exercise drafting.','Recall text was retained in notes.md; Finish started exercise drafting. Application text was entered but its final persistence was not verified, so it is not a pass.') for l in log]
log=[l.replace('Style, transform, linked-node, link/shape dialogs, tidy, help, commands, matrix and close keys exercised without mouse.','Tool choices, map creation and saved reopening worked. Bulk style/transform/link shortcuts were dispatched, but some ran with the wrong selection; those are attempts, not verified passes (see coverage.md).') for l in log]
log.append('- Day 5: Review/wording: repeated the query Review this skill on its skill page; only Ask was offered again (2/2 query results). Did not submit the second time. Expected the same action name as the skill menu, not an AI question.')
log.append('- Day 5: Read/Diagram: preview says click to edit, but Tab skips it. Selecting the diagram node with arrow keys and pressing Enter reopens it. Code supplied the missing instruction; no mouse was used.')
log.append('- Day 5: Review: real Explain feedback took 10.191 s; Ask about an answered exercise took 7.859 s at the service. Deleted a draft with Shift-Command-Backspace and restored it with Undo. Recorded one Again; the same miss returned, and Esc saved the ending.')
log.append('- Day 4: Read/Tutor: new chat reply completed in 14.934 s; the following reply survived closing and reopening the panel. Saved chat Keeping your place has two turns. Old chat Two kinds of retrieval has four turns across Days 1–2.')
for r in valid:
 if r['ms']>=1000:
  layer='service request (may overlap a UI interval)' if r.get('kind')=='service' else 'keyboard-to-state interval'
  log.append(f"- Day {r['day']}: Read/Review wait measurement: {r['label']} — {r['ms']/1000:.3f} s, {layer}. See felt-slow.md for interpretation; timing alone is not a bug.")
log.sort(key=lambda l:int(re.search(r'Day (\d+)',l).group(1)) if re.search(r'Day (\d+)',l) else 0)
(p/'log.md').write_text('# Keyboard-only friction log — keys2\n\nDecember 1–5, 2026, forward-only. These are compressed learning visits; harness time is not learner time. Corrections below distinguish dispatch, observed behavior and saved evidence.\n\n'+'\n'.join(log)+'\n')
stats={}
for d in range(1,6):
 ui=[r for r in valid if r['day']==d and r.get('kind')!='service']
 stats[d]={'measured_ui_seconds':round(sum(r['ms'] for r in ui)/1000,3),'ui_intervals':len(ui)}
(p/'timing-summary.json').write_text(json.dumps(stats,indent=2)+'\n')
print(stats)
