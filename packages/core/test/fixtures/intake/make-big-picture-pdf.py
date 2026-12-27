# Run: python3 make-big-picture-pdf.py (needs ReportLab and Pillow).
# A page of text, then one holding a figure as a journal prints it: one JPEG at 600 dpi.
import io
from pathlib import Path

from PIL import Image, ImageDraw
from reportlab import rl_config
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

files = Path(__file__).resolve().parent / "files"
rl_config.useA85 = 0
pdf = canvas.Canvas(str(files / "big-picture.pdf"), pagesize=(540, 720), invariant=True)
pdf.setTitle("Sleep loss and pain")
pdf.setAuthor("Ada Lovelace")
pdf.setFont("Helvetica-Bold", 24)
pdf.drawString(36, 640, "What sleep loss does")
pdf.setFont("Helvetica", 12)
for i, line in enumerate(["One night of short sleep lowers the heat a person can bear.", "The effect builds over several short nights in a row.", "The figure on the next page shows the steps in order."]):
    pdf.drawString(36, 600 - i * 18, line)
pdf.showPage()
pdf.setFont("Helvetica", 12)
pdf.drawString(36, 680, "The steps from a short night to more pain, in order.")
figure = Image.new("RGB", (3780, 4230), "white")
ImageDraw.Draw(figure).rectangle((600, 600, 3100, 3600), fill=(30, 60, 120))
jpeg = io.BytesIO()
figure.save(jpeg, "JPEG", quality=30)
jpeg.seek(0)
pdf.drawImage(ImageReader(jpeg), 36, 60, 468, 524)
pdf.save()
