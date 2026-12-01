import fitz
from pathlib import Path
out=Path(__file__).parent / "inputs"
out.mkdir(exist_ok=True)
D=fitz.open()
for n in range(1,25):
 p=D.new_page(width=612,height=792)
 p.insert_text((54,40),'Cooling field guide',fontsize=9)
 p.insert_text((54,84),f'Lesson {n}: Cooling trial {n}',fontsize=20)
 p.insert_textbox(fitz.Rect(54,110,558,240),f'Trial {n} studies how a warm cup approaches room temperature. The starting temperature is {80+n} degrees Celsius. Record the temperature at equal intervals. Compare the change with the temperature gap, not just elapsed time. This trial has checkpoint marker THERMAL{n:02d}.',fontsize=12)
 p.insert_text((54,265),'The model',fontsize=16)
 p.insert_text((54,295),'T(t) = T_room + (T_start - T_room) exp(-k t)',fontsize=13)
 p.insert_text((54,320),'k = 0.05 min^-1; T_room = 20 C',fontsize=12)
 p.insert_text((54,355),'Measured temperatures',fontsize=16)
 rows=[['Time (min)','Measured (C)','Predicted (C)'],['0',str(80+n),str(80+n)],['5',str(66+n),str(67+n)],['10',str(54+n),str(56+n)]]
 xs=[54,214,374,558]
 for r,row in enumerate(rows):
  y=377+r*30
  for c,s in enumerate(row): p.insert_text((xs[c]+8,y+20),s,fontsize=12)
  p.draw_line((54,y),(558,y))
 p.draw_line((54,497),(558,497))
 for x in xs:p.draw_line((x,377),(x,497))
 p.insert_text((54,530),'Check the interpretation',fontsize=16)
 p.insert_textbox(fitz.Rect(54,550,558,660),f'The temperature drops fastest when the gap is largest. A lower k means slower cooling. Trial {n} ends with a final reminder: units must agree before comparing rates. ENDTHERMAL{n:02d}.',fontsize=12)
 p.insert_text((300,760),str(n),fontsize=10)
D.set_metadata({'title':'Cooling field guide: 24 trials','author':'Ore Importer2','creationDate':'D:20261101080000-08\'00\''})
D.set_toc([[1,f'Lesson {n}: Cooling trial {n}',n] for n in range(1,25)])
D.save(out/'cooling-guide.pdf')
for n in [0,11,23]:D[n].get_pixmap(matrix=fitz.Matrix(1.5,1.5)).save(out/f'pdf-original-{n+1}.png')
print('24 pages generated')
