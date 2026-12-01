# Makes files/symbol-bullets.pdf: a page whose list bullets are set in a symbol font, as Word writes them:
# each reads as U+F0B7 (a private-use letter), not "•", so the list came in as one paragraph with a square
# before each item (real-use round 9). One item runs onto a second line. Written for Ore; the words are invented.
# Run: python3 make-symbol-bullets-pdf.py (needs reportlab, fontTools and the DejaVu Sans font).
from reportlab.lib.pagesizes import letter
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from fontTools.ttLib import TTFont as Font
import os, tempfile

out = os.path.join(os.path.dirname(__file__), "files", "symbol-bullets.pdf")
# A symbol font keeps its bullet at U+F0B7: DejaVu's own bullet, given that code too.
font = Font("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
for table in font["cmap"].tables:
    if table.isUnicode():
        table.cmap[0xF0B7] = table.cmap[0x2022]
symbol = os.path.join(tempfile.mkdtemp(), "symbol.ttf")
font.save(symbol)
pdfmetrics.registerFont(TTFont("Body", symbol))
c = canvas.Canvas(out, pagesize=letter, invariant=1)
c.setTitle("Three Habits of a Tidy Workshop")
c.setAuthor("Ines Okafor")
c.setCreator("Ore test fixture")
X, LEAD = 72, 15
y = 720
c.setFont("Body", 18)
c.drawString(X, y, "Three Habits of a Tidy Workshop")
y -= 30
c.setFont("Body", 11)
for text in ["Carpenters who never lose a chisel tend to share a few plain habits, and none of", "them needs special gear. The three below are the ones most shops agree on."]:
    c.drawString(X, y, text)
    y -= LEAD
y -= 8
BULLET = chr(0xF0B7)
items = [
    ["They put each tool back before picking up the next."],
    ["They sweep the floor at the end of every job, so the next one starts on a clean bench", "and nothing small goes missing in the dust."],
    ["They label every drawer on its front."],
]
for lines in items:
    c.drawString(X + 18, y, BULLET)
    for text in lines:
        c.drawString(X + 36, y, text)
        y -= LEAD
y -= 8
for text in ["None of the three takes long, which is why they are easy to put off."]:
    c.drawString(X, y, text)
    y -= LEAD
c.save()
