import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseFile,parseClassifiedFile} from './prod-parser-adapter.mjs';
const c=vm.createContext({});c.window=c;c.self=c;vm.runInContext(fs.readFileSync(new URL('../vendor/xlsx.full.min.js',import.meta.url),'utf8'),c);const X=c.XLSX;
const hdr=['Fabric Item','ERP Code','ERP Selfkey#','PO','Style','ERP Color#','Size','Qty','Plan to Use','Acutal Qty','Loss %','Yds/Unit','Pcs/Layer','Length','Marker Eff','Cutting Table #','Cutter ID','Total Yds','','Type of Product','KG/Roll','Shortage','Fabric Damage','Remark'];
const detail=(q,table)=>['TCF0001','ERP1','SELF1','PO1','S1','White','M',q,33,34,0,1,'1-M',4,0.81,table,'100',34,'','GARMENT'];
const dated=(dt,rows,total,headers=hdr)=>[['VRT DAILY CUTTING REPORT'],['Date:',dt],headers,...rows,['TOTAL','','','','','','',total]];
const fabric=[['Fabric Summary'],['No','Item','ERP Code','Description','Type','Customer','Quantity','Roll','Unit','Quality','Comment'],[1,'TCF0001','ERP1','sample','A','X',1,1,'YARD']];
function book(sheets){const b=X.utils.book_new();for(const [n,a] of Object.entries(sheets))X.utils.book_append_sheet(b,X.utils.aoa_to_sheet(a),n);return X.write(b,{type:'buffer',bookType:'xlsx'});}
test('recognizes exact date tabs and reconciles independent lay totals, excludes verified ancillary',async()=>{
 const result=await parseClassifiedFile(book({'6-24 (2)':dated(46197,[detail(7,'A0')],7),'12-17':dated(46373,[detail(24,'A1'),detail(26,'A2')],50),Sheet6:fabric}),'2026-12-18T09:00:00+07:00');
 assert.equal(result.module,'cutting');assert.equal(result.rows.length,2);assert.deepEqual(result.rows.map(r=>[r.date,r.pieces]),[['2026-12-17',24],['2026-12-17',26]]);
 assert.equal(result.sourceAccounting.included[0].sourceTotal,50);
 assert.deepEqual(result.sourceAccounting.ancillary.map(x=>x.kind),['FABRIC_SUMMARY_NOT_CUTTING','OLDER_COPY_OUTSIDE_CURRENT_REPORT_MONTH']);
});
test('fractional pieces, repeated lay identities and false footer totals block whole file',async()=>{
 const bytes=book({'12-17':dated(46373,[detail(24,'A1'),detail(26.3,'A1')],98)});
 const p=await parseFile('cutting',bytes,'misleading.xlsx');
 assert.deepEqual(p.held.map(r=>r.reason),['CUTTING_FRACTIONAL_PIECE_QUANTITY','CUTTING_AMBIGUOUS_LAY_IDENTITY','CUTTING_FOOTER_TOTAL_MISMATCH']);
 await assert.rejects(parseClassifiedFile(bytes,'2026-12-18T09:00:00+07:00'),/CUTTING_DATE_TABS_REQUIRES_REVIEW/);
});
test('embedded date must equal tab, filenames never recover drifted dates or headers',async()=>{
 const good=dated(46373,[detail(24,'A1')],24);
 const wrong=dated(46373,[detail(26,'A2')],26,hdr.map(h=>h==='Qty'?'Forecast Qty':h));
 const r=await parseFile('cutting',book({'12-17':good,'12-16':wrong,Worksheet1:[['Unknown data',29]]}),'12-16.xlsx');
 assert.ok(r.held.some(x=>x.reason==='CUTTING_TITLE_HEADERS_OR_DATE_MISMATCH')); assert.ok(r.held.some(x=>x.reason==='CUTTING_UNRECOGNIZED_NONEMPTY_TAB'));
});
test('a clean date tab is held rather than double-counting legacy rows on the same date',async()=>{
 const {importEntry}=await import('./prod-inbox-import.mjs');
 const bytes=book({'12-17':dated(46373,[detail(24,'A1')],24)});
 const calls=[];
 const call=async(action,p,write)=>{calls.push({action,write});switch(action){
 case 'inboxRoutes':return {routes:[{module:'cutting'}]};
 case 'inboxFile':return {base64:Buffer.from(bytes).toString('base64')};
 case 'smartManifest':return {exists:true,hashes:{'m:2026-12':'old'},counts:{'m:2026-12':1},recordCount:1};
 case 'smartBucket':return {records:[{date:'2026-12-17',lineNo:'C1',styleNo:'S1',pieces:24}]};
 default:throw new Error('unexpected '+action);
 }};
 await assert.rejects(importEntry(call,{id:'fixture'},[],{today:'2026-12-18',dryRun:true}),/CUTTING_CLOUD_IDENTITY_REVIEW/);
 assert.equal(calls.some(c=>c.write),false);
});

test('monthly lay detail never writes to the cutting production-piece route',async()=>{
 const {importEntry}=await import('./prod-inbox-import.mjs');
 const bytes=book({'12-17':dated(46373,[detail(24,'A1')],24)});
 const calls=[];
 const call=async(action,p,write)=>{calls.push({action,write});if(action==='inboxRoutes')return {routes:[{module:'cutting'}]};if(action==='inboxFile')return {base64:Buffer.from(bytes).toString('base64')};throw Error('unexpected '+action);};
 await assert.rejects(importEntry(call,{id:'fixture'},[],{today:'2026-12-18'}),/CUTDETAIL_NATIVE_ROUTE_PENDING/);
 assert.deepEqual(calls.map(c=>c.action),['inboxRoutes','inboxFile']);
 assert.equal(calls.some(c=>c.write),false);
});
