/* E45: BIFF8 .xls embedded pictures map to the row of their own drawing anchor (synthetic file made by
   tests/fixtures/legacy-accessory-photos-synthetic.make.py + LibreOffice "MS Excel 97"; NOT the real ACESSORY PIC file). */
const assert=require('assert'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.join(__dirname,'..'),src=fs.readFileSync(path.join(root,'vrt-photo-import-v1.js'),'utf8');
const s=src.indexOf('function legacyPictures('),e=src.indexOf('async function readLegacyXls(');
const legacyPictures=new Function(src.slice(s,e)+';return legacyPictures;')();
const g={};new Function('window','self','global','module','exports',fs.readFileSync(path.join(root,'vendor','xlsx.full.min.js'),'utf8'))(g,g,g,undefined,undefined);
const X=g.XLSX||globalThis.XLSX;assert(X&&X.CFB,'SheetJS loaded');
const buf=fs.readFileSync(path.join(__dirname,'fixtures','legacy-accessory-photos-synthetic.xls'));
const ent=X.CFB.find(X.CFB.read(buf,{type:'buffer'}),'Workbook');assert(ent,'Workbook stream');
const scan=legacyPictures(new Uint8Array(ent.content)),wb=X.read(buf,{type:'buffer'});
assert.strictEqual(scan.unsupported,0);assert.strictEqual(scan.pictures.length,8);
const got=scan.pictures.map(p=>{const rows=X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[p.sheet]],{header:1,defval:'',raw:false,blankrows:true});return [wb.SheetNames[p.sheet],p.row+1,(rows[p.row]||[])[0]||'',crypto.createHash('md5').update(Buffer.from(p.bytes)).digest('hex').slice(0,8)]});
assert.deepStrictEqual(got.map(x=>x.slice(0,3)),[['ACC',4,'ACC-001'],['ACC',5,'ACC-002'],['ACC',6,'BTN-17'],['ACC',7,'ZIP-5A'],['ACC',8,'LBL-900'],['ACC',9,'ACC-001'],['ACC',11,''],['Sheet2',2,'SEC-01']]);
assert.strictEqual(got[0][3],got[5][3],'same photo on same code is an identical image (dedupe key)');
assert.notStrictEqual(got[0][3],got[2][3],'different rows keep their own photo');
/* v1.12: every drawing comes back from readLegacyXls; a picture on a row with no data is kept (unmatched), never dropped */
(async()=>{const s2=src.indexOf('function legacyPictures('),e2=src.indexOf('\n',src.indexOf("log(file.name+'\uff1aBIFF8"))+3;
  const read=new Function('g','script',src.slice(s2,e2)+';return readLegacyXls;')({XLSX:X},async()=>{});const logs=[];
  const out=await read({name:'t.xls',arrayBuffer:async()=>buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length)},m=>logs.push(m));
  assert.strictEqual(out.length,scan.pictures.length,'no picture dropped');
  assert(out.every(o=>o.blob&&o.src&&Array.isArray(o.texts)),'each entry has blob, src, texts');
  assert(/drawings 8 \//.test(logs[logs.length-1]),'summary log');
  console.log('photo-import-legacy-xls: ok');})().catch(e=>{console.error(e);process.exit(1)});

