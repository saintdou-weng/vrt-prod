import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {parseBounded} from './prod-bounded-parser.mjs';
const X=createRequire(import.meta.url)('../vendor/xlsx.full.min.js');
const auto=(wb,sourceName)=>parseBounded('auto',Buffer.from(X.write(wb,{type:'buffer',bookType:'xlsx'})),'content.xlsx',{receivedAt:'2026-12-22T13:28:00+07:00',sourceName,detailed:true});
function cuttingBook(){
 const a=Array.from({length:22},()=>[]);
 a[0]=['VANTAGE RIVER TEXTILES CO., LTD'];a[1]=['Daily Cutting Output Report'];a[2][13]='As of December 19, 2026';
 a[3]=['Cutting-Day Shift (A+B)','Table Number','Item','Type of Fabric','Actual Yd/Pcs','Total Actual Yards/Day','PO','Style','SMV','Color','Color Code','Size','Actual Qty Cut (Pcs)'];
 a[5]=['Garment','B812-1','TCF0821','twill',1.5,72,'204400','HA1072',0.4,'NAVY','K153','MD',48];
 a[20][2]='Type of Product';a[20][9]='Napkin (Pcs)';a[20][10]='Apron (Pcs)';a[20][11]='Garment (Pcs)';a[20][12]='Grand Total Output / Eff%';
 a[21][6]='Sub-Total Daily Output/Pcs';a[21][9]=0;a[21][10]=0;a[21][11]=48;a[21][12]=48;
 const wb=X.utils.book_new();X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(a),'Daily Output (Day Shift-A&B)');return wb;
}
test('headless cutting: stale header takes the later attachment date',async()=>{
 const r=await auto(cuttingBook(),'Daily_Output__Eff%_Cutting_Report_as_of_December_21_2026.xlsx');
 assert.equal(r.module,'cutting');assert.equal(r.dateSource,'attachmentName');assert.ok(r.rows.length&&r.rows.every(x=>x.date==='2026-12-21'));
 const same=await auto(cuttingBook(),'Cutting_Report_as_of_December_19_2026.xlsx');assert.equal(same.dateSource,'content');assert.equal(same.rows[0].date,'2026-12-19');
});
test('headless cutting: any other name/header conflict is held',async()=>{
 await assert.rejects(()=>auto(cuttingBook(),'Cutting_Report_as_of_December_02_2026.xlsx'),/SOURCE_SHEETS_HELD/);
});
function qcBook(sheets,summary){
 const wb=X.utils.book_new(),s=[['Daily Inspection Defect Summary Report'],[],[],[],['Date','2026-12-18'],['LINE#',...summary.map(x=>x[0]),'Total'],['Inspect Qty',...summary.map(x=>x[1])],['Actual Output Qty',...summary.map(x=>x[1])],['Reject Qty',...summary.map(()=>0)]];
 X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(s),'Summary');
 for(const [n,date,qty] of sheets){
  const r=Array.from({length:12},()=>Array(20).fill(null));r[0][0]='Final QC Inspection Report By Line';r[1][1]='A'+n;r[2][1]=date;
  r[4][0]='Inspection Quantity';r[4][12]=qty;r[5][12]=0;r[7][1]='STYLE';r[7][2]='SMV';r[8][1]='TEST';r[8][2]=1;r[8][3]=qty;
  X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(r),'Line '+n);
 }return wb;
}
test('headless QC: stale line dates follow the Summary; a real conflict holds the file',async()=>{
 const r=await auto(qcBook([[1,'2026-12-18',10],[5,'2026-12-17',7]],[['A1',10],['A5',7]]),'Final Qc.xlsx');
 assert.deepEqual(r.rows.map(x=>[x.line,x.date,x.inspected]),[['Line 1','2026-12-18',10],['Line 5','2026-12-18',7]]);
 await assert.rejects(()=>auto(qcBook([[1,'2026-12-18',10],[5,'2026-12-17',9]],[['A1',10],['A5',7]]),'Final Qc.xlsx'),/SOURCE_SHEETS_HELD/);
 await assert.rejects(()=>auto(qcBook([[1,'2026-12-18',9]],[['A1',10]]),'Final Qc.xlsx'),/SOURCE_SHEETS_HELD/);
});
function kpiBook(dates){
 const wb=X.utils.book_new();dates.forEach((d,i)=>X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet([['TOP 3 DEFECT KPI'],['DATE'],[d],['LINE','Broken stitch','Total Defect','Sewing Output','Percentage'],['L1',2,2,100,0.02]]),'DAY'+(i+1)));return wb;
}
test('headless QC KPI: a mistyped month holds the file',async()=>{
 const ok=await auto(kpiBook(['2026-12-18','2026-12-19']),'kpi.xlsx');assert.equal(ok.rows.length,2);
 await assert.rejects(()=>auto(kpiBook(['2026-12-18','2026-11-19']),'kpi.xlsx'),/QC_KPI_DATE_OUTLIER/);
});