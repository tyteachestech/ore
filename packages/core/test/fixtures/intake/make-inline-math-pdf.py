# Makes files/inline-math.pdf: a paragraph whose formulas are set in a math font (Symbol) between words
# in Times, a word in italic, and a footnote, as a paper sets them. The page reader writes the formulas as
# LaTeX; Ore keeps the PDF's own words and takes only the formulas. Written for Ore; the words are invented.
# Run: python3 make-inline-math-pdf.py (needs reportlab).
from pathlib import Path
from reportlab import rl_config
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

rl_config.useA85 = 0
c = canvas.Canvas(str(Path(__file__).parent / "files/inline-math.pdf"), invariant=1, pageCompression=1, pagesize=letter)
c.setTitle("Pricing a bundle")
c.setAuthor("Maya Reed")

R, I, S = "Times-Roman", "Times-Italic", "Symbol"

def line(y, runs):
    t = c.beginText(72, y)
    for font, text in runs:
        up = font == "up"
        t.setFont(R if up else font, 7 if up else 11)
        t.setRise(4 if up else 0)
        t.textOut(text)
    c.drawText(t)

line(700, [(R, "For each buyer "), (S, "ω ∈ Ω"), (R, ", let "), (I, "v"), (R, "("), (S, "ω"), (R, ") denote the "), (I, "value"), (R, " of one good.")])
line(686, [(R, "Its mean is "), (S, "μ"), (R, " and its spread is "), (S, "σ"), ("up", "2"), (R, ", so a bundle of many goods")])
line(672, [(R, "is worth close to its mean to every buyer.")])
line(640, [(R, "Let "), (S, "α"), (R, ", "), (S, "β"), (R, " and "), (S, "γ"), (R, " be in "), (S, "Σ"), (R, ".")])
line(626, [(R, "Each pair is written as ("), (S, "α"), (R, ", "), (S, "β"), (R, ") in the text.")])
c.save()
