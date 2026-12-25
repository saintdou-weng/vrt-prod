/* Paul 12/24: a photo sheet whose rows carry accessory codes (DLBC0489…) must not land in "style" because the file name says Style.
   Style photos captioned "#n DLBC#### STYLE" are hidden from style views (they already exist under accessory). */
const assert=require('assert'),fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','vrt-photo-import-v1.js'),'utf8');
const g={document:{currentScript:null}};new Function('window','document','self',src)(g,g.document,g);
const f=g.VRTPhotoImport.codeDomainOf;assert(f,'codeDomainOf exported');
assert.strictEqual(f(['DLBC0489','DLBC0504','DLBC0200','']).domain,'accessory');
assert.strictEqual(f(['DLBC0489','DTAT0025','RES1100CB']).domain,'accessory','2 of 3 accessory codes');
assert.strictEqual(f(['RES1100CB','1505WHT','4426WHT']),null,'style numbers alone decide nothing');
assert.strictEqual(f(['DLBC0489']),null,'one row is not enough');
assert.strictEqual(f(['TCF0012','TCF0451','X']).domain,'fabric');
assert.strictEqual(f(['VRT-AMCH-001','VRT-AMCH-002']).domain,'machine');
assert.strictEqual(f(['DLBC0489','A','B','C']),null,'below 60% stays undecided');
const ps=fs.readFileSync(path.join(__dirname,'..','vrt-item-photos-v1.js'),'utf8');
const re=new RegExp(ps.match(/const ACC_CODE=\/(.+?)\/;/)[1]);
assert(re.test('#344 DLBC0489 RES1100CB'));assert(re.test('#12 DTAT0025 1072Z'));
assert(!re.test('#146 AP154P-CHP AUSTRALIAN LINEN S. · 圍裙 / Apron'));assert(!re.test('Sketch · OBD'));assert(!re.test('#59 1072Z ADI · 襯衫'));
console.log('photo-import-code-domain: ok');
