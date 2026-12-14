# Makes files/code-heavy.pdf and files/typed.pdf, written for Ore.
# code-heavy.pdf: a page of a cookbook that is more code than prose (about six letters in ten), as the Chinese
# Pro Git is once its short Chinese sentences are counted against its long command lines: its code was read as
# prose, as if the whole book were typed in Courier (F-new-pdf-book-code).
# typed.pdf: a paper typed in Courier throughout, under a heading in Times: prose, not one long code block.
# Run: python3 make-code-heavy-pdf.py (needs reportlab).
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
import os

here = os.path.join(os.path.dirname(__file__), "files")
L, GAP = 72, 14


def page(name, parts):
    c = canvas.Canvas(os.path.join(here, name), pagesize=letter, pageCompression=0, invariant=1)
    c.setTitle("")
    y = 700
    for font, size, lines in parts:
        c.setFont(font, size)
        for l in lines:
            c.drawString(L, y, l)
            y -= GAP
        y -= 8
    c.save()


page("code-heavy.pdf", [
    ("Times-Bold", 16, ["Kiln Recipes"]),
    ("Times-Roman", 11, ["Load the schedule, then start the firing:"]),
    ("Courier", 10, ["schedule = load_schedule(\"stoneware.json\")", "for stage in schedule.stages:", "    kiln.climb(rate=stage.rate, target=stage.target)", "    kiln.hold(minutes=stage.soak)"]),
    ("Times-Roman", 11, ["To cool slowly, close the damper first:"]),
    ("Courier", 10, ["kiln.damper.close()", "while kiln.temperature() > 200:", "    log.write(kiln.temperature())", "    time.sleep(600)", "kiln.open()"]),
    ("Times-Roman", 11, ["Each firing is saved under its date."]),
])
page("typed.pdf", [
    ("Times-Bold", 16, ["Notes on Drying"]),
    ("Courier", 10, ["Clay shrinks as it dries, and it shrinks most where it is", "thickest, so a thick foot pulls at a thin wall. A pot that is", "dried slowly, under sacking, shrinks evenly and does not crack."]),
    ("Courier", 10, ["The thick pots are turned every morning. By the end of the", "week they ring when tapped, and they are ready for the kiln."]),
])
