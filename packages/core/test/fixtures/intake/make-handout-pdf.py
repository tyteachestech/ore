# Makes files/handout.pdf: a two-page handout as a word processor exports one: a working file name in the title field,
# steps set over smaller questions, a numbered list whose numbers are set a point larger than its words, hyphens and
# small arrows under a bullet, italic labels over their text, and more room between points than between lines (month
# rehearsal: a speaker guide lost its lists and its steps). Written for Ore; the words are invented.
# Run: python3 make-handout-pdf.py (needs reportlab and the DejaVu Sans font).
from reportlab.lib.pagesizes import letter
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
import os

pdfmetrics.registerFont(TTFont("Body", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
c = canvas.Canvas(os.path.join(os.path.dirname(__file__), "files", "handout.pdf"), pagesize=letter, invariant=1)
c.setTitle("how to run a reading group final copy_em")
c.setCreator("Ore test fixture")
X, SIZE, LEAD = 72, 11, 14
y = 730


def line(text, x=X, font="Body", size=SIZE, after=LEAD):
    global y
    c.setFont(font, size)
    c.drawString(x, y, text)
    y -= after


def item(mark, lines, x, size=SIZE):
    """A list item: its mark, its first line beside it, the rest set in under the words."""
    global y
    c.setFont("Body", size)
    c.drawString(x, y, mark)
    for n, text in enumerate(lines):
        line(text, x + 18, after=LEAD if n + 1 < len(lines) else 24)


line("Reading Group Guide", size=26, after=34)
line("You have offered to run a reading group. Over the years we have learned a few things that help,")
line("and this guide goes through them in the order you will need them.", after=36)
line("1) Pick the book", font="Helvetica-Bold", size=17, after=28)
line("What makes a good book for a group?", size=13, after=24)
line("One that two people can read in two ways. Before you settle on it, ask yourself two questions:", after=26)
line("Is it short enough?", font="Helvetica-Oblique", after=26)
line("A group reads as fast as its slowest reader, and nobody finishes a long book by Tuesday.", after=26)
line("Is it still in print?", font="Helvetica-Oblique", after=26)
line("Everyone needs a copy, so check the shops and the library first.", after=36)
line("2) Lead the evening", font="Helvetica-Bold", size=17, after=28)
line("How should the evening go?", size=13, after=24)
line("There are many ways to do it. This order has worked for most of the groups we know:", after=22)
item("1.", ["Start with one question everybody can answer, whether or not they finished."], X + 18, SIZE + 1)
item("2.", ["Read one page aloud."], X + 18, SIZE + 1)
item("3.", ["Ask who disagrees, and give the quietest person in the room the first chance to answer", "it."], X + 18, SIZE + 1)
line("Whatever order you choose, keep two things in mind:", after=18)
item("1.", ["The point of the evening is to understand the book together, not to show who has read", "the most. A quiz has no place in it."], X + 18, SIZE + 1)
c.showPage()
y = 730
item("2.", ["The leader speaks least."], X + 18, SIZE + 1)
line("Snacks", font="Helvetica-Oblique")
line("Food helps more than you would think.", after=20)
item("•", ["Ask what people can eat, and write the answers down."], X)
item("-", ["If somebody has an allergy, leave that food out for the whole evening, and not only at", "one end of the table."], X + 18)
item("-", ["If you are not sure, bring fruit."], X + 18)
item("‣", ["Wash it first."], X + 36)
item("•", ["Put the plates away before the reading starts."], X)
y -= 10
line("3) Send a note", font="Helvetica-Bold", size=17, after=28)
line("Write to everyone the next day, while the talk is fresh, and name the next book.")
c.save()
