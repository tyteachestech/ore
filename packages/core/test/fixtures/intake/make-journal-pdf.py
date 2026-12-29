# Makes files/journal.pdf: a journal article as publishers set one, with what broke the ones a learner added (month
# rehearsal: PLOS ONE, eLife, Frontiers, American Educator): "Abstract" on the abstract's own first line, a drop cap,
# paragraphs told apart by a small indent alone, two columns with a sentence and a word broken between them, a picture's
# space inside a sentence, a pull quote and a caption drawn after the text they interrupt, a sentence over the page, and
# a running head and a list's items drawn where the file names no line's end. Written for Ore; the words are invented.
# Run: python3 make-journal-pdf.py (needs reportlab).
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
import os

c = canvas.Canvas(os.path.join(os.path.dirname(__file__), "files", "journal.pdf"), pagesize=letter, invariant=1)
c.setTitle("What a Tide Table Leaves Out")
c.setAuthor("Ines Okafor, Tomas Reyes")
LEAD = 12


def put(x, y, words, size=10, font="Times-Roman"):
    c.setFont(font, size)
    c.drawString(x, y, words)


def unbroken(name, draw):
    """Drawn as a form of its own, which pdf.js reads on from the words before it with no line's end."""
    c.beginForm(name)
    draw()
    c.endForm()
    c.doForm(name)


def column(x, y, lines):
    """Lines a step apart; one that starts with ">" opens a paragraph, set in by a letter's height."""
    for line in lines:
        put(x + (9 if line[0] == ">" else 0), y, line.lstrip(">"))
        y -= LEAD
    return y


put(72, 720, "What a Tide Table Leaves Out", 18, "Times-Bold")
put(72, 700, "Ines Okafor, Tomas Reyes", 11, "Times-Bold")
put(72, 670, "Abstract", 13, "Times-Bold")
put(126, 670, "A tide table gives the hour of high water and says nothing of the wind that holds it")
column(72, 658, ["back. We kept a second table for a year, with the hour the water really came, and set the two", "side by side. On one day in six they were more than a quarter of an hour apart."])
put(72, 590, "T", 34, "Times-Roman")
column(98, 604, ["he harbour of Ness has kept a tide table since", "the first stone of its wall was laid, and"])
y = column(72, 580, ["nobody had asked whether it was right. Boats that", "came in on the hour sometimes sat on the mud, and", "the table was not blamed for it.", ">We began with a painted staff and a lamp. Every", "tide was read by two people who did not speak to", "each other until both had written the hour down.", ">The first month gave us nothing. The second gave", "us three gales, and with each of them the water stood"])
y = column(72, y - 150, ["in the harbour long after the table had sent it out.", "This is what the pilots had told us, and what the", "printed page had no room to say. A table is a prom-"])
y = column(320, 604, ["ise made a year ahead, and the wind makes none.", ">What follows is a list of what we would add:"])
put(320, y - 6, "\u2022 The wind of the day before.", 10)
unbroken("second", lambda: put(320, y - 18, "\u2022 The height of the river after rain.", 10))
unbroken("third", lambda: put(320, y - 30, "\u2022 The name of whoever read the staff.", 10))
column(320, y - 54, ["None of these is new. Each was known to somebody at", "the harbour, and each of them had been left out of the", "table because no two people agreed on how it should", "be written down. The clerk who printed it wanted one", "number for each tide, and one number is what he was"])
put(320, 330, "A table is a promise made", 16, "Times-Italic")
put(320, 311, "a year ahead, and the wind", 16, "Times-Italic")
put(320, 292, "makes no promises at all.", 16, "Times-Italic")
unbroken("head1", lambda: put(470, 752, "HARBOUR STUDIES", 13, "Helvetica-Bold"))
c.showPage()
y = column(72, 700, ["given for forty years by people who knew better.", ">We do not propose a new table. We propose a margin,", "wide enough for a pencil, beside the old one. A pilot", "who knows the wind can write it there, and the next", "one to come in on that tide will have read it."])
unbroken("head2", lambda: put(470, 752, "HARBOUR STUDIES", 13, "Helvetica-Bold"))
c.showPage()
column(72, 700, ["The harbour master has kept such a margin since the", "spring, and has lent it to us for this page.", ">We thank the two readers of the staff, who did not", "speak to each other for a year and are friends."])
unbroken("head3", lambda: put(470, 752, "HARBOUR STUDIES", 13, "Helvetica-Bold"))
c.save()
