'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const root=path.join(__dirname,'..');
const XLSX=require('../vendor/xlsx.full.min.js');
const C=require('../vrt-data-core-v39.js');
const ctx={XLSX,VRTData39:C,Date}; ctx.window=ctx;
vm.runInNewContext(fs.readFileSync(path.join(root,'vrt-import-core-v40.js'),'utf8'),ctx);
const I=ctx.VRTImport40;
function parse(headers, lines, options={}){
  const wb=XLSX.utils.book_new();
  const sheet=XLSX.utils.aoa_to_sheet([['Daily '+(options.part?'Spare Part':'Needles')+' Change 11/30/2026'],headers,...lines]);
  XLSX.utils.book_append_sheet(wb,sheet,'11-30');
  return I.dailyChanges(wb,'November 2026.xlsx');
}
test('moves with Photo column and prefers Reason over unrelated Remark',()=>{
  const p=parse(['No.','Photo','Needle Type','SIZE','Opening Balance','Received','Issued','Closing Balance','Remarks','Reason','Line # 1','Line # 2'],[
    [1,'','DBX1','90/14',12,0,3,9,'training note','Damage',2,1],
    [2,'','DBX1','100/16',8,0,1,7,'extra note','Change Style',1,0],
    [3,'','DCX27','90/14',8,0,1,7,'a free-form note','',0,1],
  ]);
  assert.deepEqual(Array.from(p.needleChanges,r=>r.reasonClass),['damage','damage','changeover','unknown']);
  assert.equal(p.needleChanges[0].remark,'training note');
  assert.equal(p.needleChanges.reduce((s,r)=>s+r.qty,0),5);
  assert.equal(p.stockReports[0].items[0].closingQty,9);
  assert.ok(p.warnings.some(w=>w.includes('no source reason')));
});
test('legacy needle Remark and old part path keep their original behavior',()=>{
  const headers=['No.','Needle Type','SIZE','Opening Balance','Received','Issued','Closing Balance','Remarks','Line # 1'];
  assert.equal(parse(headers,[[1,'DBX1','90/14',2,0,1,1,'Broken',1]]).needleChanges[0].reasonClass,'broken');
  headers[1]='Spare Part Type';
  assert.equal(parse(headers,[[1,'Part A','S',2,0,1,1,'Damage',1]],{part:true}).partChanges[0].reason,'Damage');
});
test('plan fills only unambiguous blank matches and preserves data on repeat',()=>{
  const a={id:'a',date:'2026-11-30',needleType:'DBX1',size:'90／14',line:'Line 1',qty:2,reason:''};
  const b={...a,id:'b',line:'Line 2',reason:'Broken'};
  const inc=[{...a,id:'new-a',size:'90/14',reason:'Damage'},{...b,id:'new-b',reason:'Damage'},{...a,line:'Line 3',reason:'Damage'}];
  const plan=I.needleReasonPlan([a,b],inc);
  assert.equal(plan.updates.length,1);
  assert.equal(plan.updates[0].id,'a');
  assert.equal(plan.updates[0].qty,2);
  assert.equal(a.reason,'');
  assert.equal(plan.review.length,2);
  assert.equal(I.needleReasonPlan([a,{...a,id:'different'}],[inc[0]]).updates.length,0);
  assert.equal(I.needleReasonPlan([{...a,reason:'Damage'},b],inc).updates.length,0);
});
test('preflight blocks inconsistent lines and separates unassigned counts',()=>{
  const h=['No.','Needle Type','SIZE','Opening Balance','Received','Issued','Closing Balance','Reason','Line # 1'];
  const wrong=parse(h,[[1,'DBX1','90/14',8,0,3,5,'Damage',5]]);
  const correct=parse(h,[[1,'DBX1','90/14',8,0,3,5,'Damage',2]]);
  assert.ok(wrong.needleChecks[0].errors.some(e=>e.includes('exceeds issued')));
  assert.equal(wrong.needleChecks[0].issued,3);
  assert.equal(wrong.needleChecks[0].total,5);
  assert.equal(correct.needleChecks[0].errors.length,0);
  assert.equal(correct.needleChecks[0].unassigned,1);
  assert.equal(correct.needleChecks[0].total,3);
});
