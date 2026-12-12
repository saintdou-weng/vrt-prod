import openpyxl
from openpyxl.drawing.image import Image as XI
from PIL import Image
wb=openpyxl.Workbook();ws=wb.active;ws.title='ACC'
ws.append(['ACCESSORY PHOTO LIST']);ws.append([])
ws.append(['Item Code','Description','Picture','Rack'])
cols=[(220,40,40),(40,180,60),(40,60,220),(230,200,30),(140,40,160)]
codes=['ACC-001','ACC-002','BTN-17','ZIP-5A','LBL-900']
for i,(c,col) in enumerate(zip(codes,cols)):
    r=4+i; ws.append([c,'Desc '+c,'', 'R'+str(i)]); ws.row_dimensions[r].height=60
    im=Image.new('RGB',(80,70),col); fn=f'p{i}.'+('jpg' if i%2==0 else 'png'); im.save(fn)
    x=XI(fn); x.width=70;x.height=60; ws.add_image(x,f'C{r}')
# duplicate photo for ACC-001 again on row 9 (same code, same image)
ws.append(['ACC-001','dup','','R9']);ws.row_dimensions[9].height=60
x=XI('p0.jpg');x.width=70;x.height=60;ws.add_image(x,'C9')
# a picture with no item text (row 11)
ws.row_dimensions[11].height=60;x=XI('p1.png');x.width=70;x.height=60;ws.add_image(x,'C11')
ws2=wb.create_sheet('Sheet2');ws2.append(['Item Code','Picture']);ws2.append(['SEC-01','']);ws2.row_dimensions[2].height=60
x=XI('p2.jpg');x.width=70;x.height=60;ws2.add_image(x,'B2')
wb.save('acc_test.xlsx')
