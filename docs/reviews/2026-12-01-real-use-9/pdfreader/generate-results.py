import json
from pathlib import Path
p=(Path(__file__).parent / "inputs")
n=json.loads((p/'river-lab.ipynb').read_text())
n['cells'][0]['source'][0]='# River Results Table\n'
n['cells']=[n['cells'][0],{'cell_type':'code','metadata':{},'execution_count':2,'source':['display(results)'],'outputs':[{'output_type':'display_data','metadata':{},'data':{'text/plain':['  Gauge  Height\n0  West     2.5\n1  East     1.5'], 'text/html':['<table class="dataframe"><thead><tr><th>Gauge</th><th>Height</th></tr></thead><tbody><tr><td>West</td><td>2.5</td></tr><tr><td>East</td><td>1.5</td></tr></tbody></table>']}}]},n['cells'][-1]]
(p/'river-results.ipynb').write_text(json.dumps(n))
