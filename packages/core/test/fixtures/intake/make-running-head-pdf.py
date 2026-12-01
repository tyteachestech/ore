# Makes files/running-head.pdf: two pages from two chapters of a two-column book, each with its
# chapter's running head over the left column and the page number over the right, drawn first. The page reader boxes the
# head and the number as a header and a page number, which Ore keeps no region for, so their words are
# in no block (F-new-running-head-leak). Written for Ore; the words are invented.
# Run: python3 make-running-head-pdf.py (needs reportlab).
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
import os

c = canvas.Canvas(os.path.join(os.path.dirname(__file__), "files", "running-head.pdf"), pagesize=letter)
c.setTitle("Movement habits")
pages = [
    (["Each habit starts with a cue that", "you notice before you act on it."], ["A cue that comes at the same time", "each day is easier to keep."]),
    (["Practice beats planning when the", "habit is small enough to start."], ["Track the habit for a week before", "you decide that it has stuck."]),
]
for n, (left, right) in enumerate(pages):
    head = ["CHAPTER 3 Movement Habits of the Upper Body", "CHAPTER 7 Keeping Habits Through a Busy Week"][n]
    c.setFont("Times-Roman", 9)
    c.drawString(150, 740, head)
    c.drawString(370, 740, str([67, 152][n]))
    c.setFont("Times-Roman", 11)
    for k, line in enumerate(left):
        c.drawString(72, 700 - k * 14, line)
    for k, line in enumerate(right):
        c.drawString(330, 700 - k * 14, line)
    c.showPage()
c.save()
