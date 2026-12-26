# Makes files/charts.xlsx: a potter's two sheets written for Ore, with a bar, a pie, a scatter and a radar chart (the last a
# kind Ore names but does not draw) and a small picture. Run: python3 make-sheet-charts.py (needs openpyxl, Pillow and
# LibreOffice, which resaves it the way Excel writes one: each chart with the values it draws).
import os, shutil, subprocess, tempfile
from openpyxl import Workbook
from openpyxl.chart import BarChart, LineChart, PieChart, ScatterChart, RadarChart, Reference, Series
from openpyxl.drawing.image import Image
from PIL import Image as Picture, ImageDraw
tmp = tempfile.mkdtemp()
wb=Workbook(); ws=wb.active; ws.title="Firings"
for r in [["Month","Pots fired","Pots cracked"],["May",40,6],["June",52,5],["July",61,3],["August",58,2]]: ws.append(r)
def add(c,title,at,x=None,y=None):
    c.title=title
    if x: c.x_axis.title=x; c.y_axis.title=y
    ws.add_chart(c,at)
b=BarChart(); b.add_data(Reference(ws,min_col=2,max_col=3,min_row=1,max_row=5),titles_from_data=True); b.set_categories(Reference(ws,min_col=1,min_row=2,max_row=5)); add(b,"Pots by month","E2","Month","Pots")
p=PieChart(); p.add_data(Reference(ws,min_col=2,min_row=1,max_row=5),titles_from_data=True); p.set_categories(Reference(ws,min_col=1,min_row=2,max_row=5)); add(p,"Share of the summer","E18")
r=RadarChart(); r.add_data(Reference(ws,min_col=2,max_col=3,min_row=1,max_row=5),titles_from_data=True); r.set_categories(Reference(ws,min_col=1,min_row=2,max_row=5)); add(r,"Kilns compared","E52")
s2=wb.create_sheet("Cooling")
for r in [["Hour","Degrees"],[0,1240],[2,980],[4,760],[8,410],[12,190]]: s2.append(r)
sc=ScatterChart(); sc.series.append(Series(Reference(s2,min_col=2,min_row=1,max_row=6),Reference(s2,min_col=1,min_row=2,max_row=6),title_from_data=True)); sc.title="Cooling curve"; sc.x_axis.title="Hour"; sc.y_axis.title="Degrees"; s2.add_chart(sc,"D2")
pic=Picture.new("RGB",(240,180),"#f4ead8"); ImageDraw.Draw(pic).ellipse((60,40,180,160),fill="#a5532a")
pic.save(os.path.join(tmp,"pot.png")); img=Image(os.path.join(tmp,"pot.png")); ws.add_image(img,"E35")
wb.properties.title="A summer of firings"; wb.properties.creator="Ore Sample"
wb.save(os.path.join(tmp, "charts.xlsx"))
subprocess.run(["soffice", "--headless", "--convert-to", "xlsx:Calc MS Excel 2007 XML", "--outdir", os.path.join(tmp, "out"), os.path.join(tmp, "charts.xlsx")], check=True)
shutil.copy(os.path.join(tmp, "out", "charts.xlsx"), os.path.join(os.path.dirname(os.path.abspath(__file__)), "files", "charts.xlsx"))
