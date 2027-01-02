// 每週未交訂單、月出貨、客戶統計、OBD、供應商文件的自動匯入（只用假資料，不含真實公司資料）
import {test} from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {importEntry,runQueue,reportFamily,Review} from './prod-inbox-import.mjs';
import {smart} from './prod-parser-adapter.mjs';
import {pdfLayoutText} from './pdf-layout-text.mjs';
const X=createRequire(import.meta.url)('../vendor/xlsx.full.min.js');
const today='2030-02-20',at='2030-02-19T03:00:00Z';
const book=sheets=>{const wb=X.utils.book_new();for(const [n,rows]of Object.entries(sheets))X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(rows),n);return X.write(wb,{type:'buffer',bookType:'xlsx'})};
const serial=d=>Date.parse(d+'T00:00:00Z')/864e5+25569;
/* 假雲端：每個 tool 一份 buckets；lost＝清單上有、檔案不見的區塊 */
function cloud(files,init={},meta={}){
 const S={};let staged={},commits=0;const done=[],lost=new Set();
 const ready=(async()=>{for(const [t,rs]of Object.entries(init)){const b=await smart.buildBuckets(rs);S[t]={b:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,{hash:v.hash,records:v.records}])),meta:meta[t]||{},rev:'r0'}}})();
 const call=async(a,p={},w=false)=>{await ready;
  if(a==='inboxRoutes')return {routes:[]};
  if(a==='inboxFile')return {base64:Buffer.from(files[p.id]).toString('base64')};
  if(a==='inboxList')return {rows:queue,total:queue.length};
  if(a==='inboxDone'){done.push(p);return {ok:true}}
  const s=S[p.tool];
  if(a==='smartManifest')return s?{exists:true,revision:s.rev,meta:s.meta,recordCount:Object.values(s.b).reduce((n,x)=>n+x.records.length,0),hashes:Object.fromEntries(Object.entries(s.b).map(([k,v])=>[k,v.hash])),counts:Object.fromEntries(Object.entries(s.b).map(([k,v])=>[k,v.records.length]))}:{exists:false};
  if(a==='smartBucket'){if(w){staged[p.bucket]={hash:p.hash,records:p.records};return {ok:true}}if(lost.has(p.bucket))throw Error('CLOUD_REQUEST_FAILED');return {records:s.b[p.bucket].records}}
  if(a==='smartCommit'){assert.equal(w,true);assert.equal(p.baseRevision,s.rev);assert.equal(p.allowShrink,false);for(const [k,v]of Object.entries(staged)){s.b[k]=v;lost.delete(k)}for(const k of p.deleted)delete s.b[k];staged={};s.meta=p.meta;s.rev='r'+(++commits);return {ok:true}}
  throw Error('unexpected '+a)};
 let queue=[];
 return {call,done,lost,rows:t=>Object.values(S[t].b).flatMap(x=>x.records),meta:t=>S[t].meta,get commits(){return commits},set queue(q){queue=q}};
}
const entry=(id,fileName,o={})=>({id,fileName,receivedAt:at,status:'pending',driveId:'d-'+id,...o});
const fails=(p,re)=>assert.rejects(p,e=>e instanceof Review&&re.test(e.message));

/* ── 每週未交訂單 ── */
const weekly=(asOf,rows,total)=>book({'Weekly Backlog Summary':[[null,'TEST CO'],[null,'WEEKLY OPEN ORDER SUMMARY'],[null,'AS OF '+asOf],[null,'CUSTOMER',null,'OPEN QUANTITY BY TYPE'],[null,null,null,'GARMENT'],
 ...rows.map(([c,n])=>[null,c,null,n,0,0,0,n,1,n-1,10,n*2,null]),[null,'Total Order Backlog by Type',null,0,0,0,0,total??rows.reduce((a,r)=>a+r[1],0),rows.length,0,0,rows.reduce((a,r)=>a+r[1]*2,0)]]});
const WN='TEST Weekly Open Order Summary as of.xlsx';
test('每週未交訂單：新的一週加進去，重跑不再寫，舊週不被改',async()=>{
 const c=cloud({a:weekly('02-04-2030',[['TEST ALPHA',10],['TEST BETA',20]]),b:weekly('02-18-2030',[['TEST ALPHA',5],['TEST BETA',6]]),old:weekly('02-04-2030',[['TEST ALPHA',99],['TEST BETA',20],['TEST GAMMA',3]])},{orders:[{id:'po-1',po:'X',date:'2030-01-01'}]});
 const a=await importEntry(c.call,entry('a',WN),[],{today});assert.equal(a.module,'orders');assert.equal(a.added,2);assert.equal(a.latestDate,'2030-02-04');
 assert.equal((await importEntry(c.call,entry('b',WN),[],{today})).added,2);
 assert.equal((await importEntry(c.call,entry('b',WN),[],{today})).uploaded,0);assert.equal(c.commits,2);
 const r=await importEntry(c.call,entry('old',WN),[],{today});
 assert.equal(r.added,1);assert.equal(r.overwritten,0);assert.equal(r.partial,true);assert.equal(r.held[0].style,'TEST ALPHA');
 const wk=c.rows('orders').filter(x=>x._vrtValue?.as_of_date==='2030-02-04').map(x=>x._vrtValue);
 assert.equal(wk.find(x=>x.customer==='TEST ALPHA').garment,10);assert.equal(c.rows('orders').length,6);
});
test('每週未交訂單：同一週重寄會更新並保留原編號；合計不符就不寫',async()=>{
 const c=cloud({a:weekly('02-18-2030',[['TEST ALPHA',10]]),b:weekly('02-18-2030',[['TEST ALPHA',12]]),bad:weekly('02-18-2030',[['TEST ALPHA',12]],500)},{orders:[{id:'po-1',date:'2030-01-01'}]});
 await importEntry(c.call,entry('a',WN),[],{today});const id=c.rows('orders').find(x=>x._vrtValue).id;
 const r=await importEntry(c.call,entry('b',WN),[],{today});assert.equal(r.overwritten,1);
 const now=c.rows('orders').find(x=>x._vrtValue);assert.equal(now.id,id);assert.equal(now._vrtValue.garment,12);
 await fails(importEntry(c.call,entry('bad',WN),[],{today}),/WEEKLY_TOTAL_MISMATCH/);assert.equal(c.commits,2);
});

/* ── 月出貨 ── */
const ship=rows=>book({SUMMARY:[['MONTH','SHIPPING DATE','CUSTOMER','SIZE','MODE','TOTAL PIECES','TOTAL CARTON','REMARK'],...rows.map(([d,c,p,n])=>['FEB 2030',serial(d),c,'40HQ','SEA',p,n,''])]});
const SN='1-TEST MONTHLY SHIPPING SCHEDULE.xlsx';
test('月出貨：只新增／更新，檔案沒有的排程保留，舊排程存進版本；新版已匯入時舊檔不寫',async()=>{
 const c=cloud({a:ship([['2030-02-10','TEST A',100,10],['2030-02-12','TEST B',50,5]]),b:ship([['2030-02-10','TEST A',120,12],['2030-02-25','TEST C',30,3]])},{monthship:[{id:'seed',date:'2030-01-05',month:'2030-01',customer:'TEST OLD',size:'20',mode:'SEA',pieces:1,cartons:1,remark:'',status:'PLAN'}]},{monthship:{source:'seed.xlsx'}});
 const a=await importEntry(c.call,entry('a',SN),[],{today});assert.equal(a.module,'monthship');assert.equal(a.added,2);
 // 收到 b 之後，雲端又存過（savedAt 比收件時間晚）→ 停下來
 await fails(importEntry(c.call,entry('b',SN,{receivedAt:'2026-01-01T05:00:00Z'}),[],{today}),/CLOUD_NEWER_THAN_FILE/);
 assert.equal(c.rows('monthship').length,3);assert.equal(c.meta('monthship').versions[0].records.length,1);assert.equal(c.meta('monthship').source,SN);
 const s=await importEntry(c.call,entry('b',SN),[entry('n',SN,{status:'done',receivedAt:'2030-02-20T01:00:00Z'})],{today});assert.equal(s.superseded,true);assert.equal(c.commits,1);
});
test('月出貨：雲端缺一塊時，版本紀錄有指紋相同的才補回，否則停下來',async()=>{
 const row=(d,c)=>({id:c,date:d,month:d.slice(0,7),customer:c,size:'40HQ',mode:'SEA',pieces:1,cartons:1,remark:'',status:'PLAN'});
 const jan=row('2030-01-05','TEST OLD'),feb=row('2030-02-01','TEST F'),file={a:ship([['2030-02-10','TEST A',100,10]])};
 const c=cloud(file,{monthship:[jan,feb]},{monthship:{versions:[{records:[jan]}]}});c.lost.add('m:2030-01');
 const r=await importEntry(c.call,entry('a',SN),[],{today});assert.deepEqual(r.repairedBuckets,['m:2030-01']);assert.equal(c.lost.size,0);assert.equal(c.rows('monthship').length,3);
 const d=cloud(file,{monthship:[jan,feb]},{monthship:{versions:[{records:[{...jan,pieces:9}]}]}});d.lost.add('m:2030-01');
 await fails(importEntry(d.call,entry('a',SN),[],{today}),/CLOUD_BUCKET_MISSING/);assert.equal(d.commits,0);
});

/* ── 客戶統計：表頭多插一欄也要讀對 ── */
const stats=(day,rows,shift=0)=>{
 const w=(o)=>{const r=Array(62+shift).fill(null);for(const [k,v]of Object.entries(o))r[+k+(+k>30?shift:0)]=v;return r};
 const sum=i=>rows.reduce((n,r)=>n+r[i],0),line=(n,r)=>[n,1,r[0],r[0]-r[1],r[1],0.5,1,'OK',r[2],r[3],1,r[4],0];
 return book({DASHBOARD:[['TEST'],['Updated:',serial(day)],['Total Order Qty',null,'Delayed PO Count',null,'Total Balance Qty'],[sum(1),null,null,null,sum(2)],['CHAPTER 1'],['Customer','PO Count','Order Qty','Completed Qty','Balance Qty','%','Rank','Status','CUTTING WIP','FG PCS','FG CTNS','NOT SEWING','NO FABRIC'],
   ...rows.map(r=>line(r[0],r.slice(1))),line('TOTAL',[sum(1),sum(2),sum(3),sum(4),sum(5)])],
  'ALL CUSTOMER':[['VRT'],[],[],w({0:'Customer',10:'Open Qty',49:'Cutting WIP',53:'Total Shipped',54:'Stock FG In WH (Pcs)',55:'Stock FG In WH (Ctn)',56:'Actual Not Sewing',57:'Open Order (Pcs)'}),
   ...rows.map((r,i)=>w({0:r[0],2:serial('2030-02-0'+(i+1)),5:'PO'+i,10:r[1],49:r[3],53:r[1]-r[2],54:r[4],55:1,56:r[5],57:r[2]}))]});
};
const CN='TEST - ALL CUSTOMER STATISTICS REPORT.xlsx',R1=[['TEST A',100,60,5,30,25],['TEST B',200,90,10,40,40]],R2=[['TEST A',100,40,5,20,15],['TEST B',200,90,10,40,40],['TEST C',50,50,0,0,50]];
test('客戶統計：依欄名讀欄位、整份快照取代、舊總表留歷史、筆數變少或較舊的快照不寫',async()=>{
 const c=cloud({a:stats('2030-02-10',R1),b:stats('2030-02-17',R2,1),few:stats('2030-02-18',R1.slice(0,1))},{custstats:[{id:5,customer:'SEED',etd:'2030-01-01',po:'S'}]},{custstats:{}});
 await importEntry(c.call,entry('a',CN),[],{today});
 const r=await importEntry(c.call,entry('b',CN),[],{today});assert.equal(r.module,'custstats');assert.equal(c.rows('custstats').length,3);
 const x=c.rows('custstats').find(v=>v.customer==='TEST A');assert.deepEqual([x.balanceQty,x.fgPcs,x.actualNotSewn,x.cuttingWip,x.completedQty],[40,20,15,5,60]);
 const m=c.meta('custstats');assert.equal(m.summaryData.snapshotDate,'2030-02-17');assert.equal(m.history[0].snapshotDate,'2030-02-10');assert.deepEqual(m.summaryData.customers.map(v=>v.customer),['TEST A','TEST B','TEST C']);
 assert.equal((await importEntry(c.call,entry('a',CN),[],{today})).superseded,true);
 await fails(importEntry(c.call,entry('few',CN),[],{today}),/SHRINK_BLOCKED/);assert.equal(c.commits,2);
});

/* ── OBD ── */
const obd=smv=>book({OBD:[['STYLE:','TEST-9'],['CUSTOMER:','TEST BUYER'],['DATE:','2030-02-15'],['N.O','COMPONENT','OPERATION DESCRIPTION','MACHINE','SMV'],[1,'COLLAR','TEST SEW COLLAR','SN',smv],[2,'SLEEVE','TEST SET SLEEVE','5OVL',1],[null,null,'GRAND TOTAL',null,smv+1]]});
const seed=[{id:'v39:ie.tombstones:t',_vrtEntity:'ie.tombstones',_vrtValue:{id:'t'},_smartBucket:'ie_tombstones'},{id:'SNAP',date:'2030-01-01'}];
test('OBD：新款存成待核，SMV 改了另開新版本、舊版保留，同內容不重複；其他資料不動',async()=>{
 const c=cloud({a:obd(2),b:obd(3)},{smv:seed}),N='Pending-OBD-TEST-9.xls';
 const a=await importEntry(c.call,entry('a',N),[],{today});assert.equal(a.module,'ie');assert.equal(a.added,1);assert.equal(a.operations,2);
 assert.equal((await importEntry(c.call,entry('a',N),[],{today})).uploaded,0);
 const b=await importEntry(c.call,entry('b',N),[],{today});assert.equal(b.versions,1);
 const st=c.rows('smv').filter(r=>r._vrtEntity==='ie.styles').map(r=>r._vrtValue);assert.deepEqual(st.map(s=>s.currentSmv).sort(),[3,4]);assert.ok(st.every(s=>s.approval==='pending'));
 assert.ok(c.rows('smv').some(r=>r.id==='SNAP'));assert.equal(c.commits,2);
});

/* ── 供應商文件 ── */
function pdf(lines){
 const text='/F1 10 Tf\n'+lines.flatMap(([y,runs])=>runs.map(([x,s])=>`BT /F1 10 Tf 1 0 0 1 ${x} ${y} Tm <${Buffer.from(s,'latin1').toString('hex')}> Tj ET`)).join('\n');
 const cmap='begincmap\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n1 beginbfrange\n<20> <7E> <0020>\nendbfrange\nendcmap';
 const st=s=>{const z=zlib.deflateSync(Buffer.from(s,'latin1'));return Buffer.concat([Buffer.from(`<< /Length ${z.length} /Filter /FlateDecode >>\nstream\n`),z,Buffer.from('\nendstream')])};
 const o=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',st(text),`<< /Type /Font /Subtype /TrueType /BaseFont /T /FirstChar 32 /LastChar 126 /Widths [${Array(95).fill(500).join(' ')}] /ToUnicode 6 0 R >>`,st(cmap)];
 return Buffer.concat([Buffer.from('%PDF-1.4\n'),...o.flatMap((b,i)=>[Buffer.from(`${i+1} 0 obj\n`),Buffer.from(b),Buffer.from('\nendobj\n')]),Buffer.from('trailer << /Root 1 0 R >>\n%%EOF')]);
}
const inv=total=>pdf([[700,[[20,'INVOICE No: F990000001']]],[680,[[20,'DATE : 2030-02-05']]],[660,[[20,'SAILING ON/ABT : 2030-02-05']]],[640,[[20,'ORDER NO. 999001']]],
 [620,[[20,'99AB01-0001'],[120,'10,000'],[143,'1000'],[220,'12.50'],[300,'125.00']]], // 10,000 和 1000 兩欄的字疊在一起
 [600,[[20,'99AB01-0002'],[120,'2,000'],[200,'1000'],[260,'10.00'],[330,'20.00']]],[580,[[20,'TOTAL'],[100,'12,000 PCS.'],[200,'USD 145.00'.replace('145.00',total)]]]]);
const MN='ETD Feb. 5  MORITO PO NO.1 INVOICE.pdf';
test('PDF 欄位互相壓到時數字不會交錯',()=>{const t=pdfLayoutText(inv('145.00'));assert.match(t,/99AB01-0001\s+10,000\s+1000\s+12\.50\s+125\.00/)});
test('供應商發票：讀品項進參考區、同批文件合併、重跑不重寫；合計不符只連原件並列待核',async()=>{
 const other={id:'SD-TCVRT-990001',docKeys:['TCVRT-990001'],month:'2030-01',lines:[{code:'A',qty:1}],erp:{status:'matched'},docs:[]};
 const c=cloud({a:inv('145.00'),bl:Buffer.from('%PDF-1.4 scan'),bad:inv('999.00')},{podelivery_supdocs:[other]});
 const a=await importEntry(c.call,entry('a',MN),[],{today});assert.equal(a.module,'supdocs');assert.equal(a.lines,2);assert.equal(a.batch,'MORITO-ETD-2030-02-05');
 assert.equal((await importEntry(c.call,entry('a',MN),[],{today})).uploaded,0);
 await importEntry(c.call,entry('bl','ETD Feb. 5  MORITO PO NO.1 BL.pdf'),[],{today});
 const r=c.rows('podelivery_supdocs');assert.equal(r.length,2);const m=r.find(x=>x.id.includes('MORITO'));assert.equal(m.totalQty,12000);assert.equal(m.docs.length,2);assert.equal(m.lines.length,2);
 assert.deepEqual(r.find(x=>x.id===other.id),JSON.parse(JSON.stringify(other)));
 const d=cloud({bad:inv('999.00')},{podelivery_supdocs:[other]}),b=await importEntry(d.call,entry('bad',MN),[],{today});assert.equal(b.partial,true);assert.equal(b.lines,0);
 const k=d.rows('podelivery_supdocs').find(x=>x.id.includes('MORITO'));assert.equal(k.docs.length,1);assert.equal(k.totalQty,undefined);
});
test('以前卡在待確認的檔會自動補匯；沒開放的模組不寫；已核對結論不重跑',async()=>{
 const c=cloud({s:inv('145.00'),o:obd(2)},{podelivery_supdocs:[{id:'SD-X',month:'2030-01',docs:[]}],smv:seed});
 c.queue=[entry('s',MN,{status:'review',note:'待人工:PARSE_FAILED'}),entry('o','Pending-OBD-TEST-9.xls',{status:'review',note:'新格式・待人工:NEW_FORMAT_REQUIRES_APPROVAL'}),entry('z',MN,{status:'review',note:'已匯入 1 筆；待核對：x'})];
 await runQueue(c.call,{today,writableModules:new Set(['supdocs','ie'])});assert.deepEqual(c.done.map(d=>[d.id,d.status]).sort(),[['o','done'],['s','done']]);
 const d=cloud({o:obd(2)},{smv:seed});d.queue=[entry('o','Pending-OBD-TEST-9.xls')];await runQueue(d.call,{today,writableModules:new Set(['sewing'])});assert.equal(d.done[0].status,'review');assert.equal(d.commits,0);
});
test('檔名分類與開放名單',()=>{
 assert.equal(reportFamily(WN),'orders:weekly');assert.equal(reportFamily(SN),'monthship:all');assert.equal(reportFamily(CN),'custstats:all');assert.equal(reportFamily('Pending - OBD-T 1.xls'),'ie:obd');assert.equal(reportFamily('photo SMV_OBD list.xlsx'),'');
 const p=JSON.parse(fs.readFileSync(new URL('./inbox-content-policy.json',import.meta.url)));assert.deepEqual(p.approvedReports.modules,['orders','monthship','custstats','ie','supdocs']);
});
test('收信摘要加「這輪匯入」：要先有來信摘要、插入點不對就不改、重跑不重複',async()=>{
 const {patchImportSummary}=await import('./collector-mail-digest.mjs');
 const src=["  if ($pendingReport.Count -gt 0) {","    # Paul 12/25 x","    $byMod = ($done | Group-Object module | ForEach-Object { $_.Name + ' ' + $_.Count }) -join '、'","  }","  $worth = ($otherMail.Count -gt 0) -or $x","      Set-State 'lastNotifyError' ''","# mail-digest v1",""].join('\r\n');
 const r=patchImportSummary(src);assert.equal(r.changed,true);assert.match(r.text,/每週未交訂單/);assert.match(r.text,/\$worth = \(\$impText -ne ''\) -or \(\$otherMail/);assert.equal(r.text.replace(/\r\n/g,'').includes('\n'),false);
 assert.equal(patchImportSummary(r.text).reason,'UP_TO_DATE');assert.equal(patchImportSummary(src.replace('# mail-digest v1','')).reason,'MAIL_DIGEST_FIRST');assert.match(patchImportSummary(src.replace('$worth = ','$w = ')).reason,/^ANCHOR_/);
});
