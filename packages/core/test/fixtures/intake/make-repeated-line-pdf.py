# Makes files/repeated-line.pdf: a course handout whose every page is a lesson that ends on the same teaching
# sentence, the lesson's number wrapped onto the next line, so one whole line near each page's foot is the same
# on every page (real-use round 14: taken for a printer's stamp, it was dropped from 15 of 24 pages). The
# sentence is the text's own: it stands in a paragraph, a line's step from its neighbours, where a stamp
# stands apart from the text. Written for Ore. Run: python3 make-repeated-line-pdf.py (needs reportlab).
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
import os

c = canvas.Canvas(os.path.join(os.path.dirname(__file__), "files", "repeated-line.pdf"), pagesize=letter)
c.setTitle("Cooling Trials: A Lab Guide")
c.setAuthor("Mara Lindqvist")
for n in range(1, 7):
    y = 720
    c.setFont("Helvetica-Bold", 16)
    c.drawString(72, y, f"Lesson {n}: {('A cup of tea', 'A metal spoon', 'A covered mug', 'A wide bowl', 'A stirred glass', 'A cup in a draught')[n - 1]}")
    y -= 36
    c.setFont("Times-Roman", 11)
    for line in (
        f"In trial {n} the cup starts at {60 + n * 3} degrees and the room is held at {18 + n} degrees.",
        f"Read the thermometer every {n + 1} minutes and write each value in the table for trial {n}.",
        "Plot the gap between the cup and the room against time, and draw a smooth curve through it.",
    ):
        c.drawString(72, y, line)
        y -= 15
    y -= 15
    c.setFont("Helvetica-Bold", 11)
    c.drawString(72, y, "Check the interpretation")
    y -= 20
    c.setFont("Times-Roman", 11)
    for line in (
        "The temperature drops fastest when the gap is largest. A lower k means slower cooling. Trial",
        f"{n} ends with a final reminder to log the room temperature before the next run begins.",
    ):
        c.drawString(72, y, line)
        y -= 15
    c.showPage()
c.save()
