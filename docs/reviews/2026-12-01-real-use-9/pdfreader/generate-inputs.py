from pathlib import Path
import json,zipfile
from openpyxl import Workbook
out=(Path(__file__).parent / "inputs")
# An original study notebook: cell output has both plain fallback and HTML scientific notation.
nb={'nbformat':4,'nbformat_minor':5,'metadata':{'language_info':{'name':'python'},'authors':[{'name':'Maya Reader'}]},'cells':[
{'cell_type':'markdown','metadata':{},'source':['# River Recall Lab\n','Author: Maya Reader\n\n2026-11-20\n\n## Sampling\n','Compare the two river sensors after calibration. The west gauge reads 2.5 metres and the east gauge reads 1.5 metres.\n\nThe mean is $\\bar{x}=(2.5+1.5)/2=2.0$ metres.']},
{'cell_type':'code','metadata':{},'execution_count':1,'source':['readings = [2.5, 1.5]\n','sum(readings) / len(readings)'],'outputs':[{'output_type':'execute_result','execution_count':1,'metadata':{},'data':{'text/plain':['2.0']}}]},
{'cell_type':'markdown','metadata':{},'source':['## Results\n\n| Gauge | Height (m) |\n| --- | --- |\n| West | 2.5 |\n| East | 1.5 |\n\nThe mean supports comparing both gauges, but does not measure river discharge.\n\n## Interpretation\n\nRepeat calibration before treating a rising gauge as a flood warning. A single reading cannot establish a trend.']}]}
(out/'river-lab.ipynb').write_text(json.dumps(nb))
w=Workbook();w.properties.title='River Calibration Log';w.properties.creator='Maya Reader';s=w.active;s.title='Measurements';s.append(['Gauge','Height (m)','Share','Measured']);s.append(['West',2.5,.625,'2026-11-20']);s.append(['East',1.5,.375,'2026-11-20']);s['C2'].number_format='0.0%';s['C3'].number_format='0.0%';s.append(['Mean','=AVERAGE(B2:B3)',None,None]);s2=w.create_sheet('Meaning');s2.append(['Term','Meaning']);s2.append(['Gauge height','Water surface elevation relative to a datum']);s2.append(['Discharge','Water volume passing a point per unit time']);w.save(out/'river-log.xlsx')
# Modified original EPUB fixture: longer real reading journey, author/date and numbered footnote preserved.
src=Path('packages/core/test/fixtures/intake/files/book.epub')
with zipfile.ZipFile(src) as z:
 files={n:z.read(n) for n in z.namelist()}
print('EPUB entries:',list(files))
# Preserve the authored fixture structure and add a study appendix before closing the final chapter.
chapters=[n for n in files if n.endswith('.xhtml') and b'The last line of the book' in files[n]]
for n in chapters:
 text=files[n].decode();addition='<h2>Field notebook</h2>'+''.join(f'<p>Observation {i:02d}: After reading a chapter, close the book and explain one idea from memory. Write down the uncertainty before reopening the original, then compare the explanation with the source. This separates a familiar sentence from an idea that can be used without the page.</p>' for i in range(1,31))
 files[n]=text.replace('</body>',addition+'</body>').encode()
for n,b in files.items():
 if n.endswith('.opf'):files[n]=b.replace(b'A Small Book of Remembering',b'A Field Book of Remembering')
with zipfile.ZipFile(out/'field-book.epub','w') as z:
 for n,b in files.items():z.writestr(n,b)
