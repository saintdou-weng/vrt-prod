"""Private, bounded photo conversion helper. No cloud/network access."""
import base64, io, json, re, sys, warnings, zipfile
from PIL import Image
from openpyxl import load_workbook
Image.MAX_IMAGE_PIXELS = 40_000_000
warnings.simplefilter("error", Image.DecompressionBombWarning)
def norm(v):
    return str(v or "").replace("\u200b","").replace("\ufeff","").strip().upper()
def head(row):
    cols = [norm(v) for v in row]
    code = [i for i,v in enumerate(cols) if re.search(r"ITEM\s*CODE|MATERIAL\s*CODE|料號|物料編碼", v)]
    style = [i for i,v in enumerate(cols) if re.search(r"STYLE\s*(?:#|NO\.?|NUMBER|CODE)|款號|款式編號",v)]
    if code and style:return None
    schema="style" if style else "material"
    code=style if style else code
    photo = [i for i,v in enumerate(cols) if re.search(r"PHOTO|PICTURE|IMAGE|照片|圖片", v)]
    names = [i for i,v in enumerate(cols) if re.search(r"DESCRIPTION|ITEM\s*NAME|品名|名稱", v)]
    return (code[0], photo[0], names[0] if names else -1, schema) if len(code)==len(photo)==1 and code[0]!=photo[0] else None
def prepare(raw):
    with Image.open(io.BytesIO(raw)) as src:
        src.load()
        if src.width * src.height > Image.MAX_IMAGE_PIXELS: raise ValueError("IMAGE_LIMIT")
        rgb = Image.new("RGB",src.size,"white")
        rgba = src.convert("RGBA")
        rgb.paste(rgba,mask=rgba.getchannel("A"))
        def encode(limit,quality):
            im = rgb.copy()
            im.thumbnail((limit,limit),Image.Resampling.LANCZOS)
            b=io.BytesIO();im.save(b,format="JPEG",quality=quality)
            return "data:image/jpeg;base64,"+base64.b64encode(b.getvalue()).decode(),im.size
        data,(w,h)=encode(1600,84);thumb,_=encode(320,74)
        lum=list(rgb.resize((8,8),Image.Resampling.BILINEAR).convert("L").getdata())
        avg=sum(lum)/64
        ah="".join("1" if a>=avg else "0" for a in lum)
        sample=list(rgb.resize((48,48),Image.Resampling.BILINEAR).getdata())
        white=sum(min(c)>225 for c in sample)/len(sample)
        sat=sum((max(c)-min(c))/max(c) if max(c) else 0 for c in sample)/len(sample)
        return dict(data=data,thumb=thumb,w=w,h=h,ah=ah,bytes=round(len(data)*.75),sk=white>.55 and sat<.08)
def xlsx(file):
    # The drawing count is independently checked so an unsupported group or
    # rich-cell picture cannot be silently treated as a successful import.
    import xml.etree.ElementTree as ET
    with zipfile.ZipFile(file) as z:
        if sum(x.file_size for x in z.infolist())>180*1024*1024: raise ValueError("WORKBOOK_EXPANSION_LIMIT")
        expected=0
        for n in z.namelist():
            if re.fullmatch(r"xl/drawings/drawing\d+\.xml",n):
                expected+=sum(e.tag.rsplit("}",1)[-1]=="blip" for e in ET.fromstring(z.read(n)).iter())
        if any("richData/" in n or "cellimages" in n.lower() for n in z.namelist()):
            raise ValueError("RICH_CELL_IMAGES_REVIEW")
    with warnings.catch_warnings(record=True) as w:
        warnings.simplefilter("always")
        wb=load_workbook(file,read_only=False,data_only=True)
    parsed=[];held=[];count=0;mixed=False;table=False;schemas=set()
    for ws in wb.worksheets:
        if ws.max_row>50000 or ws.max_column>500: raise ValueError("WORKSHEET_LIMIT")
        headers=[(r,head([c.value for c in ws[r]])) for r in range(1,min(ws.max_row,25)+1)]
        headers=[(r,h) for r,h in headers if h]
        if not ws._images:
            if ws.max_row>3 and ws.max_column>2: mixed=True
            continue
        for im in ws._images:
            count+=1
            if not headers: held.append("NO_EXPLICIT_PHOTO_HEADER");continue
            a=im.anchor
            if not hasattr(a,"_from"): held.append("UNSUPPORTED_ANCHOR");continue
            fr=a._from;to=getattr(a,"to",None)
            # Convert offsets to a row center, as on the existing photo page.
            def height(r):
                d=ws.row_dimensions[r+1]
                return 0 if d.hidden else (d.height or ws.sheet_format.defaultRowHeight or 15)*12700
            def y(r,offset): return sum(height(k) for k in range(r))+offset
            y0=y(fr.row,fr.rowOff)
            y1=y(to.row,to.rowOff) if to else y0+getattr(getattr(a,"ext",None),"cy",0)
            center=(y0+y1)/2;row=fr.row+1;pos=0
            for k in range(min(ws.max_row+1,50001)):
                pos+=height(k)
                if center<pos:row=k+1;break
            possible=[(r,h) for r,h in headers if r<row]
            if not possible: held.append("ANCHOR_ABOVE_HEADER");continue
            hr,(c,p,n,schema)=possible[-1];table=True;schemas.add(schema)
            # The picture must actually start in the declared photo column.
            if fr.col!=p: held.append("AMBIGUOUS_PHOTO_COLUMN");continue
            key=norm(ws.cell(row,c+1).value)
            if not key: held.append("MISSING_ITEM_CODE");continue
            parsed.append(dict(key=key,name=str(ws.cell(row,n+1).value or key) if n>=0 else key,row=row,**prepare(im._data())))
    wb.close()
    if count!=expected:held.append("UNSUPPORTED_DRAWINGS")
    return dict(items=parsed,held=held,mixed=mixed,table=table,extracted=count,schema=next(iter(schemas)) if len(schemas)==1 else "ambiguous")
def main():
    mode=sys.argv[1]
    if mode=="xlsx": out=xlsx(sys.argv[2])
    elif mode=="images":
        request=json.load(sys.stdin)
        out=dict(items=[{**{k:v for k,v in x.items() if k!="path"},**prepare(open(x["path"],"rb").read())} for x in request])
    elif mode=="compare":
        # Compare decoded image content, not its JPEG encoder or filename.
        # A near hash alone is never sufficient to mark a duplicate.
        req=json.load(sys.stdin)
        def pixels(data):
            with Image.open(io.BytesIO(base64.b64decode(data.split(",",1)[1],validate=True))) as im:
                return list(im.convert("RGB").resize((64,64),Image.Resampling.LANCZOS).getdata()),im.size
        a,sa=pixels(req["a"]);b,sb=pixels(req["b"])
        differences=sorted(abs(x-y) for pa,pb in zip(a,b) for x,y in zip(pa,pb))
        geometry=(abs((sa[0]/sa[1])/(sb[0]/sb[1])-1)<=.015) if req.get("style") else (abs(sa[0]-sb[0])<=1 and abs(sa[1]-sb[1])<=1)
        out={"match":geometry and sum(differences)/len(differences)<=2.5 and differences[int(len(differences)*.95)]<=9}
    else: raise ValueError("INVALID_MODE")
    print(json.dumps(out,ensure_ascii=True,separators=(",",":")))
if __name__=="__main__":main()
