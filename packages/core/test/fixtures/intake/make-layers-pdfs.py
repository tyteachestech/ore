# Makes files/draft-figure.pdf and files/scan-table.pdf (needs reportlab and Pillow): python3 make-layers-pdfs.py
# draft-figure: a paper whose figure is a page of its draft, placed and cut to the figure's box, so the draft's heading
#   and running head are in the file and never drawn; its outline names the page before the one "Sources" is on.
# scan-table: two scanned pages under recognized words, a table's numbers loose among them.
# Written for Ore; the words are invented.
from pathlib import Path

from PIL import Image
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

files = Path(__file__).resolve().parent / "files"
LINE = "The keeper counts the boats at dusk and writes the number on the board by the door."


def text(c, y, lines, size=10, font="Helvetica"):
    c.setFont(font, size)
    for line in lines:
        c.drawString(72, y, line)
        y -= size * 1.3
    return y


c = canvas.Canvas(str(files / "draft-figure.pdf"), pagesize=(612, 792), invariant=1)
c.setTitle("Counting boats at dusk")
c.beginForm("draft", 72, 400, 540, 500)
c.setFont("Times-Bold", 12)
c.drawString(72, 700, "2. Results")
c.setFont("Times-Roman", 9)
c.drawString(72, 740, "Harbours 2022, 4, FOR PEER REVIEW 3")
c.drawString(80, 450, "Boats in the basin")
c.endForm()
y = text(c, 720, ["1. Results"], 13, "Helvetica-Bold")
text(c, y - 8, [LINE] * 8)
c.doForm("draft")
text(c, 380, ["Figure 1. Boats in the basin at dusk, over one year of counts."], 9)
text(c, 350, [LINE] * 8)
for key, title in (("a", "1. Results"), ("b", "2. Endings"), ("c", "3. Sources")):
    c.bookmarkPage(key)
    c.addOutlineEntry(title, key, 0)
c.showPage()
y = text(c, 720, [LINE] * 3)
y = text(c, y - 14, ["2. Endings"], 13, "Helvetica-Bold")
y = text(c, y - 8, [LINE] * 3)
y = text(c, y - 14, ["3. Sources"], 13, "Helvetica-Bold")
text(c, y - 8, [LINE] * 3)
c.showPage()
c.save()

c = canvas.Canvas(str(files / "scan-table.pdf"), pagesize=(396, 612), invariant=1)
c.setTitle("Learning the ropes")
paper = ImageReader(Image.new("L", (396, 612), 250))
rows = ["With a rest I. II.", "13(Bu) 5(T) II(Q) 4(Wi)", "4(Su) 5(Wa) 13(Ro) 5(E)", "Av. 7.6 Av. 7.6", "Without I. II.", "8(R) 8(B) 4(C) 7(P)", "I7(S) 6(Th) 7(A) 12(Sa)", "Av. 9.2 Av. 8", "6(Mc) 9(Ba)"]
for page in (["The crews were timed at the knots in the table below."], ["A rest between two tries was worth more than a third try."]):
    c.drawImage(paper, 0, 0, 396, 612)
    y = text(c, 560, page + ["The crew sweeps the deck at dusk and hangs each rope on its peg."] * 5, 9)
    for row in rows if page[0].startswith("The crews") else []:
        y -= 24
        text(c, y, [row], 9)
    c.showPage()
c.save()
