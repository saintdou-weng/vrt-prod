/* E47: import results split into saved / duplicate / failed / held, and pending sync is not reported as done. */
const assert=require('assert'),fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','vrt-photo-import-v1.js'),'utf8');
const g={document:{currentScript:null}};
new Function('window','document','self',src)(g,g.document,g);
const I=g.VRTPhotoImport;assert(I&&I.importReviewed,'importer loaded');
const row=(code,on=true)=>({on,match:{key:code},p:{code},src:code});
(async()=>{
  const rows=[row('A1'),row('A2'),row('A3'),row('A4',false),{on:true,match:null,newName:'',p:{code:'X'}}];
  let pushed=0;
  const r=await I.importReviewed(rows,{domain:'accessory',push:async()=>{pushed++},pending:()=>2,add:async x=>x.p.code==='A1'?{added:1}:x.p.code==='A2'?{dup:1}:{err:['disk full']}});
  assert.deepStrictEqual([r.added,r.duplicate,r.failed,r.held],[1,1,1,2]);
  assert.deepStrictEqual(r.done.map(x=>x.p.code),['A1']);assert.deepStrictEqual(r.dups.map(x=>x.p.code),['A2']);
  assert.deepStrictEqual(r.keep.map(x=>x.status),['failed','held','held']);
  assert.strictEqual(r.keep[0].error,'disk full');assert.strictEqual(pushed,1);
  assert.strictEqual(r.pending,2);assert.strictEqual(r.done[0].synced,false,'pending sync is not done');
  const ok=await I.importReviewed([row('B1')],{domain:'accessory',push:async()=>{},pending:()=>0,add:async()=>({added:1})});
  assert.strictEqual(ok.done[0].synced,true);
  const se=await I.importReviewed([row('C1')],{domain:'accessory',push:async()=>{throw Error('offline')},pending:()=>0,add:async()=>({added:1})});
  assert.strictEqual(se.syncError,'offline');assert.strictEqual(se.done[0].synced,false);
  const none=await I.importReviewed([row('D1')],{domain:'accessory',push:async()=>{throw Error('should not push')},pending:()=>9,add:async()=>({dup:1})});
  assert.strictEqual(none.pending,0);assert.strictEqual(none.syncError,'');
  console.log('photo-import-results: ok');
})().catch(e=>{console.error(e);process.exit(1)});
