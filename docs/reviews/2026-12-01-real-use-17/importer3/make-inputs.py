from pathlib import Path
from zipfile import ZipFile
import xml.etree.ElementTree as ET
import posixpath
out=Path('codex-out/importer3/inputs');out.mkdir(exist_ok=True)
(out/'field-notes.md').write_text('''---
title: Learning field notes
author: Importer Three
published: 2026-11-20
---
# Learning field notes

## Retrieval
Try recalling before looking. A cup cools as $T=T_0e^{-kt}$. The book costs $5.

| Method | Delay |
| --- | --- |
| Recall | 1 day |
| Reread | 7 days |

```python
for day in [1, 7]:
    print(day)
```

## Closing thought
The last line: check what you recalled against the original.
''')
# Re-express the Ore-authored deck fixture as three landscape PDF slides, preserving each slide's words and notes.
ns={'a':'http://schemas.openxmlformats.org/drawingml/2006/main'}
slides=[]
with ZipFile('packages/core/test/fixtures/intake/files/deck.pptx') as z:
 for i in range(1,4):
  root=ET.fromstring(z.read(f'ppt/slides/slide{i}.xml'))
  texts=[n.text for n in root.findall('.//a:t',ns) if n.text]
  rel=ET.fromstring(z.read(f'ppt/slides/_rels/slide{i}.xml.rels'))
  targets=[r.attrib['Target'] for r in rel if r.attrib.get('Type','').endswith('/notesSlide')]
  note=posixpath.normpath('ppt/slides/'+targets[0]) if targets else ''
  if note in z.namelist(): texts += ['Speaker notes:']+[n.text for n in ET.fromstring(z.read(note)).findall('.//a:t',ns) if n.text]
  slides.append(texts)
objects=[b'<< /Type /Catalog /Pages 2 0 R >>',b'<< /Type /Pages /Kids [4 0 R 6 0 R 8 0 R] /Count 3 >>',b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
for i,lines in enumerate(slides):
 page_id=4+2*i; stream=[]
 for j,line in enumerate(lines):
  line=line.replace('\\','\\\\').replace('(','\\(').replace(')','\\)')
  stream.append(f'BT /F1 {26 if j==0 else 16} Tf 48 {550-j*55} Td ({line}) Tj ET')
 data='\n'.join(stream).encode('latin-1')
 objects += [f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Resources << /Font << /F1 3 0 R >> >> /Contents {page_id+1} 0 R >>'.encode(), b'<< /Length '+str(len(data)).encode()+b' >>\nstream\n'+data+b'\nendstream']
b=bytearray(b'%PDF-1.4\n');offsets=[0]
for i,o in enumerate(objects,1): offsets.append(len(b));b+=str(i).encode()+b' 0 obj\n'+o+b'\nendobj\n'
xref=len(b);b+=f'xref\n0 {len(objects)+1}\n0000000000 65535 f \n'.encode()
for off in offsets[1:]:b+=f'{off:010} 00000 n \n'.encode()
b+=f'trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode();(out/'memory-slides.pdf').write_bytes(b)
print('slides:',slides)
