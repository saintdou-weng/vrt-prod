// Synthetic inputs only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {parseSnapshot,mergeSnapshot} from './prod-snapshot-modules.mjs';
import {smart} from './prod-parser-adapter.mjs';
const X=createRequire(import.meta.url)('../vendor/xlsx.full.min.js');
const write=sheets=>{const wb=X.utils.book_new();for(const [n,a]of sheets)X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(a),n);return Buffer.from(X.write(wb,{type:'buffer',bookType:'xlsx'}))};
const PH=['Sewing Line #','SelfKey','Customer P.O','Style','Color','Size','Unit','Quantity','Total Ctns','Type'];
const pk=(n,rows)=>[n,[['Packing'],PH,...rows]],line=(l,q)=>['Line '+l,'K','P','S','WHITE','M',25,q,1,'GARMENT'];
const NAME='Daily Packing Output Report December 2026.xlsx';
test('packing: new days added, same file again changes nothing, a day with fewer rows keeps the cloud',()=>{
 const a=parseSnapshot('packing',write([pk('12-1',[line(1,10),line(2,20)]),pk('12-2',[line(1,5)])]),NAME);
 assert.deepEqual(a.rows.map(r=>[r.date,r.qty]),[['2026-12-01',10],['2026-12-01',20],['2026-12-02',5]]);
 const m=mergeSnapshot('packing',[],a.rows,a.extra,{},smart);assert.equal(m.added,3);
 const again=mergeSnapshot('packing',m.records,a.rows,a.extra,m.meta,smart);assert.deepEqual([again.added,again.overwritten],[0,0]);
 const b=parseSnapshot('packing',write([pk('12-1',[line(1,10)]),pk('12-2',[line(1,9)])]),NAME),n=mergeSnapshot('packing',m.records,b.rows,b.extra,{},smart);
 assert.equal(n.held[0].date,'2026-12-01');assert.equal(n.records.filter(r=>r.date==='2026-12-01').length,2);assert.equal(n.records.find(r=>r.date==='2026-12-02').qty,9);
 assert.throws(()=>parseSnapshot('packing',write([pk('12-1',[line(1,10)])]),'packing.xlsx'),/FILE_YEAR_MISSING/);
});
const GH=['SPEC.','Finished width','YARN','WEIGHT','STOCK','VRT SAFETY STOCK','MIN.INVENTORY'],g=(s,q)=>[s,'60"','Y1','5OZ',q,null,null];
test('greige: validated latest snapshot replaces, preserves old bucket and prior history, rejects old and inconsistent reports',async()=>{
 const p=(date,rows,total=rows.reduce((n,r)=>n+r[4],0))=>parseSnapshot('fabricdelivery',write([['VRT',[['X',null,date],GH,...rows,[null,null,'SUBTOTAL',null,total]]]]),'greige inventory.xlsx');
 const a=p(46377,[g('10*20*30"',100),g('11*21*31"',200),g('12*22*32"',5)]);
 assert.equal(a.extra.asOf,'2026-12-21');assert.equal(a.extra.totalStock,305);
 const other={id:'o1',syncType:'order',qty:1},m=mergeSnapshot('fabricdelivery',[other],a.rows,a.extra,{},smart,'2026-12-21T00:00:00Z');
 assert.equal(m.records.length,4);assert.equal(m.meta.greigeSnapshot.rowCount,3);
 const b=p(46384,[g('10*20*30"',150),g('11*21*31"',200)]),n=mergeSnapshot('fabricdelivery',m.records,b.rows,b.extra,m.meta,smart,'2026-12-28T00:00:00Z');
 const id=s=>m.records.find(r=>r.spec===s).id,now=n.records.find(r=>r.spec==='10*20*30"');
 assert.equal(now.stockQty,150);assert.equal(now.id,id('10*20*30"'));
 const retired=n.records.find(r=>r.syncType==='tombstone'&&r.id===id('12*22*32"'));assert.ok(retired);
 assert.equal(smart.bucketKey(retired),smart.bucketKey(m.records.find(r=>r.id===retired.id)));
 assert.ok(n.records.length>=m.records.length);assert.deepEqual(n.records.find(r=>r.id==='o1'),other);
 assert.equal(n.meta.greigeSnapshot.totalStock,350);assert.equal(n.meta.versionHistory.length,2);
 const bucketsBefore=await smart.buildBuckets(m.records),bucketsAfter=await smart.buildBuckets(n.records);
 assert.ok(Object.keys(bucketsBefore).every(k=>bucketsAfter[k]));
 const old=mergeSnapshot('fabricdelivery',n.records,a.rows,a.extra,n.meta,smart);assert.match(old.held[0].reason,/OLDER_REPORT/);assert.equal(old.records,n.records);
 const again=mergeSnapshot('fabricdelivery',n.records,b.rows,b.extra,n.meta,smart);assert.deepEqual([again.added,again.overwritten,again.held.length],[0,0,0]);
 const changed=p(46384,[g('10*20*30"',200),g('11*21*31"',200)]);assert.match(mergeSnapshot('fabricdelivery',n.records,changed.rows,changed.extra,n.meta,smart).held[0].reason,/SAME_DATE/);
 const few=mergeSnapshot('fabricdelivery',m.records,b.rows.slice(0,1),b.extra,m.meta,smart);assert.equal(few.held.length,1);assert.equal(few.records,m.records);
 assert.throws(()=>p(46384,[g('10*20*30"',150)],149),/GREIGE_ROWS_UNREADABLE/);
 assert.throws(()=>p(null,[g('10*20*30"',150)]),/GREIGE_(ROWS_UNREADABLE|DATE_MISSING)/);
});
test('queue: newest cumulative file is written once, older one counts as included, second run writes nothing, closed module never writes',async()=>{
 const {runQueue}=await import('./prod-inbox-import.mjs');
 const files={n:write([pk('12-1',[line(1,10)]),pk('12-2',[line(1,5)])]),o:write([pk('12-1',[line(1,10)])])};
 let recs=[{id:'old',date:'2026-12-01',line:'Line 1',qty:1}],staged={},writes=0,tools=new Set();
 const entries=[['n','2026-12-03T08:00'],['o','2026-12-02T08:00']].map(([id,receivedAt])=>({id,receivedAt,fileName:NAME,status:'review',driveId:'d',note:'新格式・待人工:NEW_FORMAT_REQUIRES_APPROVAL'}));
 const call=async(a,p={},w)=>{if(p.tool)tools.add(p.tool);if(a==='inboxRoutes')return {routes:[]};if(a==='inboxList')return {rows:entries,total:2};if(a==='inboxFile')return {base64:files[p.id].toString('base64')};
  if(a==='inboxDone'){Object.assign(entries.find(e=>e.id===p.id),{status:p.status,note:p.note});return {}}
  const b=await smart.buildBuckets(recs);if(a==='smartManifest')return {exists:true,revision:'r',recordCount:recs.length,hashes:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.hash])),counts:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.count])),meta:{}};
  if(a==='smartBucket'){if(w){writes++;staged[p.bucket]=p.records;return {}}return {records:JSON.parse(JSON.stringify(b[p.bucket].records))}}
  if(a==='smartCommit'){assert.equal(p.allowShrink,false);recs=Object.values({...Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.records])),...staged}).flat();staged={};return {}}throw Error(a)};
 const o=mods=>({today:'2026-12-04',writableModules:new Set(mods)});
 await runQueue(call,o(['sewing']));assert.equal(writes,0);
 await runQueue(call,o(['packing']));assert.equal(writes,1);assert.deepEqual(recs.map(r=>r.qty).sort(),[10,5]);assert.deepEqual(entries.map(e=>e.status),['done','done']);assert.deepEqual([...tools],['packing']);
 entries.forEach(e=>{e.status='pending';delete e.importResult});await runQueue(call,o(['packing']));assert.equal(writes,1);
});
