from pathlib import Path
import zipfile
p=Path('codex-out/finder/inputs');p.mkdir(exist_ok=True)
paragraphs=['Recall starts with a question. Close the source before answering so that the answer has to come from memory.','Feedback compares a remembered answer with evidence. Keep the correct parts and change the specific mistake, then try again later.','Spacing separates practice across time. A difficult retrieval can still strengthen learning when feedback follows it.','Transfer asks whether the idea works in a different setting. A new example reveals knowledge that a repeated sentence can hide.']
chapters=[]
for i in range(1,41):
 topic=['Recall','Feedback','Spacing','Transfer'][(i-1)%4]
 text=f'<h1 id="chapter-{i}">Chapter {i}: {topic}</h1>'
 for j in range(1,26):text+=f'<p>Field observation {i:02}-{j:02}. {paragraphs[(i+j)%4]} Compare the attempt with yesterday\'s explanation and write the missing link in your own words.</p>'
 if i==1:text+='<p>The final synthesis is in <a href="c40.xhtml#chapter-40">Chapter 40</a>.</p>'
 chapters.append(text)
with zipfile.ZipFile(p/'field-guide.epub','w',compression=zipfile.ZIP_DEFLATED) as z:
 z.writestr('mimetype','application/epub+zip');z.writestr('META-INF/container.xml','<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
 manifest=''.join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in range(1,41));spine=''.join(f'<itemref idref="c{i}"/>' for i in range(1,41))
 z.writestr('content.opf',f'<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="id" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">finder-original</dc:identifier><dc:title>Finder Field Guide to Learning</dc:title><dc:creator>Finder</dc:creator><dc:language>en</dc:language><dc:date>2026-12-01</dc:date></metadata><manifest>{manifest}</manifest><spine>{spine}</spine></package>')
 for i,text in enumerate(chapters,1):z.writestr(f'c{i}.xhtml',f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter {i}</title></head><body>{text}</body></html>')
print((p/'field-guide.epub').stat().st_size)
