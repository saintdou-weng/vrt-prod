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
test('targeted cloud correction keeps stock buckets and verifies server readback when local quota is full',async()=>{
  const tool='spareparts',key='p:maint_needle_2026-11',untouched='p:maint_stock_2026-W48', id='needle1';
  const needle={id,date:'2026-11-30',needleType:'DBX1',size:'100/16',line:'Line 1',qty:2,reason:'',reasonClass:'unknown'};
  const src={...needle,reason:'Damage',sourceFile:'test.xlsx',sourceSheet:'11-30',sourceRow:5};
  let existing=[{id:'v39:maintenance.needleChanges:'+id,_vrtEntity:'maintenance.needleChanges',_smartBucket:'maint_needle_2026-11',_vrtValue:needle,recordDate:needle.date}];
  let manifest={exists:true,revision:'rev0',hashes:{[key]:'initial',[untouched]:'stock-unchanged'},counts:{[key]:1,[untouched]:40},meta:{domainVersion:39}};
  let staged,commits=0,reads=[];
  const fetch=async(url,init)=>{
    const wants=new URL(url),p=init?.body&&JSON.parse(init.body),action=p?.action||wants.searchParams.get('action');
    assert.equal(p?.tool||wants.searchParams.get('tool'),tool);
    let data={};
    if(action==='smartManifest')data=manifest;
    else if(action==='smartBucket'&&!p){
      assert.equal(wants.searchParams.get('bucket'),key);reads.push(wants.searchParams.get('hash'));data={records:existing,hash:manifest.hashes[key]};
    }else if(action==='smartBucket'){assert.equal(p.bucket,key);assert.equal(p.count,1);staged=p;}
    else if(action==='smartCommit'){
      assert.equal(p.baseRevision,manifest.revision);assert.equal(p.counts[untouched],40);assert.equal(p.hashes[untouched],'stock-unchanged');assert.equal(p.deleted.length,0);
      assert.equal(p.recordCount,41);assert.equal(p.changedBuckets.join(','),key);assert.equal(p.allowShrink,false);
      existing=staged.records; manifest={...manifest,revision:'rev1',hashes:p.hashes};commits++;
    }else throw new Error('Unexpected cloud action '+action);
    return {ok:true,status:200,text:async()=>JSON.stringify({ok:true,data})};
  };
  const quota=()=>{const e=new Error('no space');e.name='QuotaExceededError';throw e;};
  const bc={document:{readyState:'loading',addEventListener(){},querySelectorAll(){return[]}},location:{pathname:'/test',href:'https://example.test/test'},URL,fetch,Date,setTimeout,clearTimeout,indexedDB:{open:quota},localStorage:{getItem:quota,setItem:quota},VRTImport40:I};bc.window=bc;
  vm.runInNewContext(fs.readFileSync(path.join(root,'vrt-smart-sync-v3.js'),'utf8'),bc);
  const args={url:'https://example.test/sync',source:[src],approved:I.needleReasonPlan([needle],[src]).updates};
  const res=await bc.VRTSmartSync.fillNeedleReasons(args);
  assert.equal(res.updated[0].reason,'Damage'); assert.equal(res.updated[0].qty,2);assert.equal(res.updated[0].reasonBackfill.previousReason,'');
  assert.equal(commits,1); assert.equal(reads.length,2);
  assert.equal((await bc.VRTSmartSync.fillNeedleReasons(args)).already,1);assert.equal(commits,1);
  await assert.rejects(bc.VRTSmartSync.fillNeedleReasons({...args,approved:[{...args.approved[0],qty:3}]}),/已與預覽不同/);
  assert.equal(commits,1);
});
test('spare duplicate review retains the source snapshot and rejects ambiguous stock movements',()=>{
 const date='2026-10-07',primary={id:'new-gauge',no:71,name:'Sewing Gauge',size:'S',openingQty:58,receivedQty:0,issuedQty:0,closingQty:58};
 const extra={...primary,id:'old-gauge',openingQty:38,closingQty:38},blade={id:'blade',no:11,name:'Knife',size:'S',openingQty:10,receivedQty:0,issuedQty:0,closingQty:10};
 const current={id:'PARTS-'+date+'_'+date,start:date,end:date,kind:'machine',items:[blade,primary,extra,{...blade,id:'old-blade'}]};
 const source={...current,items:[blade,primary]};
 const plan=I.spareDuplicatePlan([current],[source]);
 assert.equal(plan.changes.length,1);
 assert.equal(plan.changes[0].removed.map(r=>r.id).sort().join(','),'old-blade,old-gauge');
 assert.equal(plan.changes[0].before[3]-plan.changes[0].after[3],48);
 assert.equal(plan.changes[0].kept.find(r=>r.no===71).closingQty,58);
 assert.equal(current.items.length,4);
 const bad={...current,items:[blade,primary,{...extra,receivedQty:1},current.items[3]]};
 assert.equal(I.spareDuplicatePlan([bad],[source]).review[0].why,'value-or-movement-mismatch');
});
