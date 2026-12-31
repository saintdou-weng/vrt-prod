// Synthetic inputs only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {runQueue,reportFamily} from './prod-inbox-import.mjs';
import {smart,parseClassifiedFile} from './prod-parser-adapter.mjs';
import {patchFilePattern} from './collector-maintenance.mjs';
const require=createRequire(import.meta.url),X=require('../vendor/xlsx.full.min.js'),C=require('../shared/container-loading.js');
const ser=(d,t=0)=>Date.parse(d+'T00:00:00Z')/864e5+25569+t;
const H=['Date\nX','In / Out\nX','Size (ft)\nX','Container No.\nX','People\nX','Employee IDs\nX','Start\nX','End\nX','Cartons\nX',''];
const file=rows=>{const wb=X.utils.book_new();X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet([['VRT Warehouse – Container loading / unloading'],['Fill one row per container'],H,['2026-12-02','Out','40','TCLU1234567',2,'1, 2','08:00','10:30',850,'← example'],...rows]),'Containers');X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet([['Guide']]),'Guide');return Buffer.from(X.write(wb,{type:'buffer',bookType:'xlsx'}))};
const R1=[ser('2026-12-03'),'In',40,'ABCD 1234567',2,'101, 102',7.5/24,15+15.25/24,'FABRIC 10R= 500Y\n3CTN = 80PCS'];
const R2=[ser('2026-12-04'),'Out',20,'ABCD1111111\nABCD2222222',3,'101, 103',8/24,10/24,'FINISHED GOODS= 200 CTN'];
function cloud(recs,files,entries){let staged={},commits=0;const call=async(a,p={},w)=>{
  if(a==='inboxRoutes')return {routes:[]};if(a==='inboxList')return {rows:entries,total:entries.length};if(a==='inboxFile')return {base64:files[p.id].toString('base64')};
  if(a==='inboxDone'){Object.assign(entries.find(e=>e.id===p.id),{status:p.status,note:p.note,importResult:p.importResult});return {ok:true}}
  assert.equal(p.tool,'people');const b=await smart.buildBuckets(recs);
  if(a==='smartManifest')return {exists:true,revision:'r'+commits,recordCount:recs.length,hashes:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.hash])),counts:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.count]))};
  if(a==='smartBucket'){if(w){staged[p.bucket]=p.records;return {ok:true}}return {records:JSON.parse(JSON.stringify(b[p.bucket].records)).map(({_smartBucket,...r})=>r)}}
  if(a==='smartCommit'){assert.equal(p.allowShrink,false);assert.deepEqual(p.deleted,[]);const m=Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.records]));Object.assign(m,staged);staged={};recs=Object.values(m).flat();commits++;return {ok:true}}
  throw Error(a)};return {call,entries,get recs(){return recs},get commits(){return commits}}}
const people=[{id:'S1',kind:'support',emp:'101',date:'2026-12-01',_smartBucket:'people_2026'},{id:'M_X',kind:'map',grp:'X',dept:'fabric',_smartBucket:'people_map'},{id:'O',kind:'support',emp:'9',date:'2025-01-01',_smartBucket:'people_2025'}];
const opt={today:'2026-12-31',writableModules:new Set(['containers'])};
const entry=(id,at)=>({id,fileName:'VRT_Container_Loading_Template_EN_KM.xlsx',status:'pending',receivedAt:at||'2026-12-31T05:00:00Z'});
test('reads the warehouse sheet: skips the example, time-only end, two containers in one row, cargo text',async()=>{
 const r=await parseClassifiedFile(file([R1,R2]),'','x.xlsx');assert.equal(r.module,'containers');assert.deepEqual(r.holds,[]);assert.equal(r.rows.length,2);
 const [a,b]=r.rows;assert.deepEqual([a.date,a.no,a.io,a.size,a.from,a.to,a.crew,a.qty,a.rolls,a.yards,a.pcs,a.flags],['2026-12-03','ABCD1234567','in','40','07:30','15:15','101,102',3,10,500,80,'']);
 assert.deepEqual([b.n,b.io,b.qty,b.flags],[2,'out',200,'people']);
});
test('people counts: share, days and hours; overlapping time counted once',()=>{
 const c=[{date:'2026-12-04',io:'out',n:2,from:'08:00',to:'10:00',qty:200,crew:'101,103'},{date:'2026-12-04',io:'out',from:'09:00',to:'11:00',qty:100,crew:'101'},{date:'2026-12-05',io:'in',from:'08:00',to:'09:30',crew:'0103'}];
 const m=C.months(c,'101')[0];assert.deepEqual([m.all.n,m.all.in,m.all.out,m.me.n,m.me.days,m.me.min],[4,1,3,3,1,180]);assert.equal(C.months(c,'103')[0].me.n,3);assert.equal(C.months(c,'103')[0].me.min,210);
 assert.ok(C.card(c,'101','zh').includes('3 / 4'));assert.equal(C.card(c,'999','zh'),'');
});
test('background import writes only the year bucket, second file changes nothing, other people rows stay',async()=>{
 assert.equal(reportFamily('VRT_Container_Loading_Template_EN_KM.xlsx'),'containers:all');
 const c=cloud(people.slice(),{a:file([R1,R2]),b:file([R1,R2,[ser('2026-12-05'),'Out',40,'ABCD3333333',1,'101',8/24,9/24,50]])},[entry('a')]);
 await runQueue(c.call,opt);assert.equal(c.entries[0].status,'done');assert.equal(c.recs.length,5);assert.deepEqual(people.map(p=>c.recs.some(r=>r.id===p.id)),[true,true,true]);
 c.entries[0].status='pending';await runQueue(c.call,opt);assert.equal(c.commits,1);
 c.entries.push(entry('b','2026-12-31T06:00:00Z'));await runQueue(c.call,opt);assert.equal(c.recs.length,6);assert.equal(c.commits,2);
});
test('manual edits and deletes on the page win; corrected number updates the same row; an older file never wins',()=>{
 const p=rows=>C.parse(X,X.read(file(rows),{type:'buffer'})).rows;let m=C.merge([],p([R1,R2]),{stamp:10}).records;
 const fix=p([[...R1.slice(0,3),'ABCD7654321',...R1.slice(4)],R2]);let u=C.merge(m,fix,{stamp:20});assert.deepEqual([u.added,u.overwritten,u.records.length],[0,1,2]);assert.equal(C.merge(u.records,p([R1]),{stamp:5}).records[0].no,'ABCD7654321');
 const man=m.map((r,i)=>i?{...r,deleted:true}:{...r,src:'manual',crew:'999'});u=C.merge(man,p([R1,R2]),{stamp:30});assert.deepEqual([u.added,u.overwritten],[0,0]);assert.equal(u.records[0].crew,'999');assert.equal(u.records[1].deleted,true);
 u=C.merge([{...m[0],src:'manual'}],p([[...R1.slice(0,3),'ABCD7654321',...R1.slice(4)]]),{stamp:40});assert.deepEqual([u.added,u.overwritten,u.records.length],[0,0,1],'a corrected number never adds a second copy of a hand-edited row');
});
test('unreadable or future rows are held, good rows still imported',async()=>{
 const c=cloud(people.slice(),{a:file([R1,['','Out',20,'ABCD1111111',1,'101'],[ser('2027-02-01'),'Out',20,'ABCD1111111',1,'101',0.3,0.4,5]])},[entry('a')]);
 await runQueue(c.call,opt);assert.equal(c.entries[0].status,'review');assert.match(c.entries[0].note,/已匯入 1 筆.*日期讀不到.*日期在未來/);assert.equal(c.recs.length,4);
 const n=c.commits;await runQueue(c.call,opt);assert.equal(c.commits,n);
});
test('mail collector also accepts container loading files',()=>{const r=patchFilePattern('{"filePattern":"(?i)(sewing)"}');assert.ok(r.changed);assert.ok(new RegExp(JSON.parse(r.text).filePattern.replace('(?i)',''),'i').test('VRT_Container_Loading_Dec.xlsx'))});
