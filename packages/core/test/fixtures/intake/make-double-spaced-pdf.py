# Makes files/double-spaced.pdf: a report set double-spaced, as a speech or a working paper is, with long notes in small
# type set close at each page's foot, and references set close with their later lines indented (import review: every line
# of a Federal Reserve speech came in as its own paragraph), a section's name in bold a step below the text, and page
# numbers set "- 2 -". Written for Ore; the words are invented.
# Run: python3 make-double-spaced-pdf.py (needs reportlab).
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
import os
import textwrap

c = canvas.Canvas(os.path.join(os.path.dirname(__file__), "files", "double-spaced.pdf"), pagesize=letter, invariant=1)
c.setTitle("The Price of a Late Ferry")
c.setAuthor("Marit Oduya")


def text(y, words, size, lead, width, indent=0, hang=0):
    c.setFont("Times-Roman", size)
    for n, line in enumerate(textwrap.wrap(words, width, initial_indent=" " * (6 if indent else 0))):
        c.drawString(72 + (indent if n == 0 else hang), y, line.strip())
        y -= lead
    return y


BODY = [
    "Every crossing that leaves late costs somebody a morning. We asked the harbour office for ten years of its logs, and it gave us all of them, in boxes that had not been opened since the clerk who filled them retired. The logs name the hour each boat was due, the hour it left, and the reason the captain gave.",
    "Most of the reasons are the weather, and most of the weather was fair. When we set the logs beside the records of the lighthouse, two captains out of three had written down a fog that nobody else on the coast had seen that day.",
    "The boats that left on time had one thing in common. Their crews were paid for the crossing and not for the hour, and a crew paid that way has a reason of its own to cast off when the bell rings.",
    "We do not say that pay is all of it. The harbour was dredged halfway through our ten years, and the deeper channel let the larger boats leave at low water. Even so the change in pay came first, and the logs improve in the month it came.",
]
NOTES = [
    "1 The logs are kept in the old customs house, and anybody may read them there on a weekday. We thank the harbour master for the use of a warm room and a long table, without which the winter of our reading would have been a good deal harder, and for the tea that came with it every day at four. A copy of the pages we used is with the town library, which will lend it to anybody who asks. The pages for the last three winters are damp, and some of the hours on them are our best guess at what the clerk wrote.",
    "2 The lighthouse keeps its own book, written at noon and at midnight by whoever has the watch. It has no entry for eleven days in the ten years, and we left those days out of our count. Counting them as fog changes no result by more than one crossing in a hundred, which is less than the clerk's own slips of the pen. The keeper's book also has the wind, which we did not use, since no captain in the ten years gave the wind as his reason for leaving late, though several wrote that they had been glad of it afterwards.",
]
REFERENCES = [
    "Abara, Chidi, and Lise Holm, 2009, Crews and clocks: How harbours pay for time, Journal of Small Ports 14, 201-233.",
    "Brandt, Oskar, 2014, The fog that was not there: Weather in the logs of coastal captains, Lighthouse Studies 3, 1-28.",
    "Dahl, Ingrid, Piet Maas, and Rosa Quint, 2017, Dredging and the timetable: Evidence from nine northern harbours, Review of Coastal Affairs 41, 77-102.",
]
y = 720
c.setFont("Times-Bold", 18)
c.drawString(72, y, "The Price of a Late Ferry")
y -= 40
for n, para in enumerate(BODY):
    if n == 3:
        c.setFont("Times-Bold", 12)
        c.drawString(72, y, "What the Pay Does Not Explain")
        y -= 24
    y = text(y, para, 12, 24, 84, indent=36)
    if n % 2:
        y = text(y - 12, NOTES[n // 2], 10, 12, 104)
        c.showPage()
        c.setFont("Times-Roman", 12)
        c.drawString(296, 756, f"- {n // 2 + 2} -")
        y = 720
c.setFont("Times-Bold", 14)
c.drawString(72, y, "References")
y -= 28
for entry in REFERENCES:
    y = text(y, entry, 12, 14, 84, hang=12) - 10
c.save()
