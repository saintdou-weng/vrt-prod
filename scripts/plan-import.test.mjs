// Synthetic inputs only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {createRequire} from 'node:module';import {createHash} from 'node:crypto';
import {runQueue,reportFamily,importEntry} from './prod-inbox-import.mjs';
import {smart,parsePlanFile,parseProdPlan,contentPolicy} from './prod-parser-adapter.mjs';
import {patchFilePattern,retryUploads,maintainCollector} from './collector-maintenance.mjs';
const X=createRequire(import.meta.url)('../vendor/xlsx.full.min.js');
const write=sheets=>{const wb=X.utils.book_new();for(const [n,a]of sheets)X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(a),n);return Buffer.from(X.write(wb,{type:'buffer',bookType:'xlsx'}))};
const H=['ERP FAB','FABRIC TYPE','PO','SELF KEY','STYLE','COLOR','COLOR CODE','SIZE','ORDER QTY'];
const day=(d,rows)=>[['CUTTING PLAN '+d],H,...rows];
const row=(style,size,q,po='P1')=>['F1','T',po,po+'-1',style,'WHITE','#1',size,q];
const plan=q=>write([['10',day('10/12/2026',[row('AA','M',5)])],['12',day('10/12/2026',[row('BB','M',7)])],['14',day('14/12/2026',[row('CC','L',q),row('CC','L',50)])],['BIAS',[['CUTTING PLAN'],H,row('DD','M',9)]]]);
const SH=['DATE','CUSTOMER','STYLE','SELF KEY','FABRIC','COLOR','SIZE','SAMPLE CATEGORY','QTY','RETAIN','MAKER CONS','CUT DATE','SEWING DATE','FINISHED DATE','SENT TO','REMARK'];
const sample=fin=>write([['Sample',[SH,['1/12/2026','ACME','S1','K','F','RED','M','PP SAMPLE',2,'','','','',fin,'',''],['2/12/2026','','S2','K','F','RED','M','PP SAMPLE',2,'','','','','','','']]]]);
function cloud(records,files,entries){
 let recs=records.slice(),rev='r0',staged={},commits=0;const done=[];
 const call=async(a,p={},w=false)=>{
  if(a==='inboxRoutes')return {routes:[{re:'x',module:'sewing'}]};
  if(a==='inboxList')return {rows:entries,total:entries.length};
  if(a==='inboxFile')return {base64:files[p.id].toString('base64')};
  if(a==='inboxDone'){done.push(p);const e=entries.find(x=>x.id===p.id);Object.assign(e,{status:p.status,note:p.note});return {ok:true}}
  const b=await smart.buildBuckets(recs);
  if(a==='smartManifest')return {exists:true,revision:rev,recordCount:recs.length,hashes:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.hash])),counts:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.count])),meta:{keep:1}};
  if(a==='smartBucket'){if(w){staged[p.bucket]=p.records;return {ok:true}}return {records:JSON.parse(JSON.stringify(b[p.bucket]?.records||[]))}}
  if(a==='smartCommit'){assert.equal(p.allowShrink,false);assert.deepEqual(p.deleted,[]);assert.deepEqual(p.meta,{keep:1});const m=Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.records]));Object.assign(m,staged);recs=Object.values(m).flat();staged={};rev='r'+(++commits);return {ok:true}}
  throw Error(a);};
 return {call,done,entries,get recs(){return recs},get commits(){return commits}};
}
const opt={today:'2026-12-18',writableModules:new Set(['sewing','cutting','qc','cuttingplan','sample'])};
const base=[{id:'keep',date:'2026-12-01',po:'OLD',style:'OLD',orderQty:1}];
test('cutting plan: stale copied header uses the tab day, split rows are summed, undated tabs do not block',()=>{
 const r=parsePlanFile('cuttingplan',plan(100),'12-CUTTING PLAN DECEMBER.xlsx');
 assert.deepEqual(r.holds,[]);assert.equal(r.notes.length,2);
 assert.deepEqual(r.rows.map(x=>[x.style,x.date,x.orderQty]),[['AA','2026-12-10',5],['BB','2026-12-12',7],['CC','2026-12-14',150]]);
});
test('cutting plan: an unexplained date conflict is still held, other days are imported and the file is not marked done',async()=>{
 const f=write([['10',day('10/12/2026',[row('AA','M',5)])],['20',day('3/12/2026',[row('BB','M',7)])]]);
 const c=cloud(base,{a:f},[{id:'a',fileName:'12-CUTTING PLAN DECEMBER.xlsx',status:'pending',receivedAt:'2026-12-17T10:00:00Z'}]);
 await runQueue(c.call,opt);assert.equal(c.recs.length,2);assert.equal(c.done.at(-1).status,'review');assert.match(c.done.at(-1).note,/已匯入 .*待核對/);
 const n=c.done.length;await runQueue(c.call,opt);assert.equal(c.done.length,n,'not retried forever');
});
test('cutting plan: imports, keeps every old row and manual actuals, second run writes nothing',async()=>{
 const f=plan(100),seed=base.concat(parsePlanFile('cuttingplan',plan(80),'12-CUTTING PLAN DECEMBER.xlsx').rows.map(r=>r.style==='CC'?{...r,actualQty:33}:r));
 const c=cloud(seed,{a:f},[{id:'a',fileName:'12-CUTTING PLAN DECEMBER.xlsx',status:'pending',receivedAt:'2026-12-17T10:00:00Z'}]);
 await runQueue(c.call,opt);const cc=c.recs.find(r=>r.style==='CC');assert.equal(cc.orderQty,150);assert.equal(cc.actualQty,33);assert.equal(c.recs.length,seed.length);assert.ok(c.recs.some(r=>r.id==='keep'));assert.equal(c.done.at(-1).status,'done');assert.equal(c.done.at(-1).importResult.verification,'cloud-readback-v2');
 c.entries[0].status='pending';await runQueue(c.call,opt);assert.equal(c.commits,1);
});
test('cutting plan: a rescheduled row moves to its new day and is not counted twice; a day outside the file is untouched',async()=>{
 const f=write([['10',day('10/12/2026',[row('AA','M',5)])],['12',day('12/12/2026',[row('BB','M',7)])]]);
 const seed=[...parsePlanFile('cuttingplan',write([['10',day('10/12/2026',[row('AA','M',5),row('BB','M',7)])],['9',day('9/12/2026',[row('BB','M',7)])]]),'12-CUTTING PLAN DECEMBER.xlsx').rows].map(r=>r.style==='BB'?{...r,actualQty:4}:r);
 const c=cloud(seed,{a:f},[{id:'a',fileName:'12-CUTTING PLAN DECEMBER.xlsx',status:'pending',receivedAt:'2026-12-17T10:00:00Z'}]);
 await runQueue(c.call,opt);assert.deepEqual(c.recs.map(r=>r.style+r.date.slice(8)+':'+r.actualQty).sort(),['AA10:0','BB09:4','BB12:4']);assert.equal(c.done.at(-1).status,'done');
});
test('an older cutting plan never overwrites the newer one, whatever order it arrives in',async()=>{
 const c=cloud(base.concat(parsePlanFile('cuttingplan',plan(100),'12-CUTTING PLAN DECEMBER.xlsx').rows),{a:plan(1)},[{id:'a',fileName:'12-CUTTING PLAN DECEMBER.xlsx',status:'review',driveId:'d',note:'待人工:SNAPSHOT_HISTORY_ADAPTER_PENDING',receivedAt:'2026-12-14T02:00:00Z'},{id:'b',fileName:'12-CUTTING PLAN DECEMBER.xlsx',status:'done',receivedAt:'2026-12-17T20:33:00'}]);
 await runQueue(c.call,opt);assert.equal(c.commits,0);assert.equal(c.done.at(-1).status,'done');assert.equal(c.done.at(-1).importResult.supersededBy,'b');assert.equal(c.recs.find(r=>r.style==='CC').orderQty,150);
});
test('sample file: complete rows imported, incomplete row held by name, finish date later updates the same record',async()=>{
 const seed=[{id:'S0',importKey:'z#1',workflow:'sample',date:'2025-01-01',style:'Z',cust:'Z',qty:1,_smartBucket:'sample_2025'}];
 const c=cloud(seed,{a:sample(''),b:sample('5/12/2026')},[{id:'b',fileName:'Sample loading Plan.xlsx',status:'pending',receivedAt:'2026-12-16T10:00:00Z'},{id:'a',fileName:'Sample loading Plan.xlsx',status:'pending',receivedAt:'2026-12-15T10:00:00Z'}]);
 await runQueue(c.call,opt);assert.equal(c.recs.length,2);const s=c.recs.find(r=>r.style==='S1');assert.equal(s.finishedDate,'2026-12-05');assert.equal(s._smartBucket,'sample_2026');assert.match(c.done.at(-1).note,/S2.*沒有客戶/);assert.ok(c.recs.some(r=>r.id==='S0'));
});
test('modules Paul has not opened stay review-only, sample/cutting plan closed means no write',async()=>{
 const c=cloud(base,{a:plan(3)},[{id:'a',fileName:'12-CUTTING PLAN DECEMBER.xlsx',status:'pending',receivedAt:'2026-12-17T10:00:00Z'}]);
 await runQueue(c.call,{...opt,writableModules:new Set(['sewing'])});assert.equal(c.commits,0);assert.match(c.done[0].note,/MODULE_NOT_ENABLED_YET/);
 const policy=JSON.parse(fs.readFileSync(new URL('./inbox-content-policy.json',import.meta.url),'utf8'));assert.deepEqual(policy.approvedPlans.modules,['cuttingplan','sample','prodplan','containers']);assert.deepEqual(policy.daily.modules,['sewing','cutting','qc']);
});
test('a lost cloud read-back is never reported as done',async()=>{
 const c=cloud(base,{a:plan(3)},[{id:'a',fileName:'12-CUTTING PLAN DECEMBER.xlsx',status:'pending',receivedAt:'2026-12-17T10:00:00Z'}]);
 const call=async(a,p,w)=>a==='smartCommit'?{ok:true}:c.call(a,p,w);await runQueue(call,opt);assert.equal(c.done.at(-1).status,'review');
});
test('report families',()=>{assert.equal(reportFamily('11-CUTTING PLAN NOVEMBER_26-11-26.xlsx'),'cuttingplan:NOVEMBER');assert.equal(reportFamily('Sample_loading_Plan.xlsx'),'sample:loading');assert.equal(reportFamily('Daily Output.xlsx'),'')});
test('collector rules: additive, idempotent, backed up; failed uploads are re-sent once from the verified original',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'col-'));fs.mkdirSync(path.join(dir,'data','attachments'),{recursive:true});
 const cfg='\uFEFF{\n  "dataDir": "C:\\\\x",\n  "filePattern": "(?i)(sewing|cutting|production plan)",\n  "telegram": {"react": false}\n}';
 fs.writeFileSync(path.join(dir,'vrtpc-config.json'),cfg);fs.writeFileSync(path.join(dir,'vrtpc-prod-mail.ps1'),'');
 const f=path.join(dir,'data','attachments','a.xlsx');fs.writeFileSync(f,'abc');const sha=createHash('sha256').update('abc').digest('hex');
 const e={status:'failed',localPath:f,sha256:sha,fileName:'a.xlsx',messageId:'m',receivedAt:'2026-12-19T10:00:00+07:00'};
 const ledger=JSON.stringify([e,{...e,sha256:'0'.repeat(64)},{...e,localPath:path.join(dir,'vrtpc-config.json'),sha256:'1'.repeat(64)},{...e,status:'uploaded',sha256:'2'.repeat(64)}]);fs.writeFileSync(path.join(dir,'data','ledger.json'),ledger);
 const r=await maintainCollector({dir,env:{},log(){}});assert.equal(r.rules,'ADDED');
 const now=fs.readFileSync(path.join(dir,'vrtpc-config.json'),'utf8');assert.equal(now,cfg.replace('production plan)','production plan|sample ?loading|container[ _-]?(un)?loading|input ?to ?sample)'));assert.equal(fs.readFileSync(path.join(dir,'vrtpc-config.json.bak-20261226'),'utf8'),cfg);
 assert.equal((await maintainCollector({dir,env:{},log(){}})).rules,'UP_TO_DATE');
 let n=0;const fetcher=async(u,o)=>{n++;const p=JSON.parse(o.body);assert.equal(p.status,'pending');return {json:async()=>({ok:true,data:{ok:true,row:{id:'x',contentHash:p.contentHash}}})}};
 assert.deepEqual(await retryUploads(dir,{url:'u',key:'k',fetcher}),{tried:3,uploaded:1});assert.equal(n,1);await retryUploads(dir,{url:'u',key:'k',fetcher});assert.equal(n,1);
 assert.equal(fs.readFileSync(path.join(dir,'data','ledger.json'),'utf8'),ledger);
 assert.deepEqual(await maintainCollector({dir:os.tmpdir()+'/none',log(){}}),{skipped:true});
 assert.equal(patchFilePattern('{"filePattern":"weird"}').changed,false);
});


test('mail digest patch: every insertion point must match once, idempotent, reverted when PowerShell rejects it',async()=>{
 const {patchMailDigest,installMailDigest}=await import('./collector-mail-digest.mjs');
 const src='\uFEFF'+["  foreach ($f in $folders) {","    $isProd = Is-ProductionFolder $f.FolderPath","        if ($it.ReceivedTime -lt $sinceLocal) { break }","  Write-Json $LedgerPath $Ledger","  if (-not $DryRun) { Set-State 'lastScanUtc' 1 }","  if ($big.Count -gt 0) { [void]$lines.Add('x') }","  $worth = $collectMissed -or $x","      foreach ($e in $failed) { $e.reported = $true }",""].join('\r\n');
 const r=patchMailDigest(src);assert.equal(r.changed,true);assert.ok(r.text.startsWith('\uFEFF'));assert.equal(r.text.replace(/\r\n/g,'').includes('\n'),false);assert.equal(patchMailDigest(r.text).reason,'UP_TO_DATE');
 assert.match(patchMailDigest(src.replace('$collectMissed','$other')).reason,/^ANCHOR_/);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'md-')),f=path.join(dir,'vrtpc-prod-mail.ps1');fs.writeFileSync(f,src);
 assert.equal(installMailDigest(dir,()=>false),'SYNTAX');assert.equal(fs.readFileSync(f,'utf8'),src);
 assert.equal(installMailDigest(dir,()=>true),'ADDED');assert.equal(fs.readFileSync(f+'.bak-20261230','utf8'),src);assert.equal(installMailDigest(dir,()=>true),'UP_TO_DATE');
});

test('factory break: starts and ends at the exact Cambodia time, pause file written for the PC, patch idempotent',async()=>{
 const {onBreak,writePause,patchBreak,installBreak}=await import('./collector-mail-digest.mjs');
 const at=s=>onBreak(new Date(s+':00+07:00'));
 assert.equal(at('2026-12-31T10:30'),false);assert.equal(at('2026-12-31T12:59'),false);assert.equal(at('2026-12-31T13:00'),true);assert.equal(at('2027-01-01T10:30'),true);assert.equal(at('2027-01-03T23:59'),true);assert.equal(at('2027-01-04T00:00'),false);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'br-'));fs.mkdirSync(dir+'/data');writePause(dir);assert.deepEqual(JSON.parse(fs.readFileSync(dir+'/data/pause.json','utf8')).breaks[0],{from:'202612311300',to:'202701040000'});
 fs.writeFileSync(dir+'/vrtpc-prod-mail.ps1','\uFEFFa\r\n$Holidays = @()\r\nb');assert.equal(installBreak(dir,()=>true),'ADDED');assert.equal(installBreak(dir,()=>true),'UP_TO_DATE');assert.equal(patchBreak('x').reason,'ANCHOR_BREAK');
});

/* ── 排單（synthetic）── */
const PH=['Products Tyle','x','Customer','Shipment Date','Order#','Style/Article','Color','Size','PIECES','LINE#','PIECES','ACTUAL CUT','Daily Output','SMV','Manpower','Working Hours','Start Date','Finished Cut Pcs','Finish Date','Remark'];
const pr=(style,q,start,line='1',po='P1')=>['SHIRT','','ACME','',po,style,'WHITE','M',q,line,q,0,0,5,20,8,start,start,start,''];
const pplan=o=>write(Object.entries(o).map(([m,rows])=>['PRODUCTION PLAN '+m,[PH,...rows]]));
function planCloud(recs,files,entries,savedAt='2026-12-20T00:00:00Z'){
 let meta={source:'old.xlsx',savedAt,planVersions:[]},rev='r0',staged={},commits=0;const done=[];
 const call=async(a,p={},w=false)=>{
  if(a==='inboxRoutes')return {routes:[{re:'x',module:'sewing'}]};if(a==='inboxList')return {rows:entries,total:entries.length};
  if(a==='inboxFile')return {base64:files[p.id].toString('base64')};
  if(a==='inboxDone'){done.push(p);Object.assign(entries.find(x=>x.id===p.id),{status:p.status,note:p.note});return {ok:true}}
  const b=await smart.buildBuckets(recs);
  if(a==='smartManifest')return {exists:true,revision:rev,recordCount:recs.length,hashes:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.hash])),counts:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.count])),meta};
  if(a==='smartBucket'){if(w){staged[p.bucket]=p.records;return {ok:true}}return {records:JSON.parse(JSON.stringify(b[p.bucket]?.records||[]))}}
  if(a==='smartCommit'){assert.equal(p.allowShrink,false);const m=Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.records]));Object.assign(m,staged);for(const k of p.deleted)delete m[k];recs=Object.values(m).flat();assert.equal(recs.length,p.recordCount);meta=p.meta;staged={};rev='r'+(++commits);return {ok:true}}
  throw Error(a);};
 return {call,done,get recs(){return recs},get meta(){return meta},get commits(){return commits}};
}
const popt={today:'2026-12-31',writableModules:new Set(['prodplan'])},ent=(id,at,status='pending',note='')=>({id,fileName:'Production  Plan From July_2026 Until_2027.xlsx',status,receivedAt:at,driveId:'d',note});
const seedPlan=()=>parseProdPlan(pplan({'NOV-2026':[pr('N1',10,'2026-11-05')],'DEC-2026':[pr('A',5,'2026-12-10'),pr('B',7,'2026-12-11')]})).rows;
test('production plan: months in the file are replaced, other months kept, previous plan saved as a version, rerun writes nothing',async()=>{
 const f=pplan({'DEC-2026':[pr('A',5,'2026-12-10'),pr('C',9,'2026-12-12'),pr('C',1,'2026-12-12'),pr('D',4,'2018-12-15')],'JAN-2027':[pr('E',3,'2026-01-05')]});
 const e=ent('n','2026-12-30T03:00:00Z','review','待人工:MODULE_NOT_ENABLED_YET'),c=planCloud(seedPlan(),{n:f,o:pplan({'DEC-2026':[pr('Z',1,'2026-12-01')]})},[e,ent('o','2026-12-23T03:00:00Z','review','待人工:MODULE_NOT_ENABLED_YET')]);
 await runQueue(c.call,popt);assert.deepEqual(c.recs.map(r=>r.style+':'+r.sewingQty+':'+r.startDate).sort(),['A:5:2026-12-10','C:10:2026-12-12','D:4:2026-12-15','E:3:2027-01-05','N1:10:2026-11-05']);
 assert.equal(c.commits,1);assert.ok(c.done.every(d=>d.status==='done'));assert.equal(c.done.find(d=>d.id==='o').importResult.supersededBy,'n');
 assert.equal(c.meta.planVersions[0].source,'old.xlsx');assert.equal(c.meta.planVersions[0].records.length,3);assert.equal(c.meta.source,e.fileName);
 e.status='pending';await runQueue(c.call,popt);assert.equal(c.commits,1);assert.equal(c.done.at(-1).status,'done');
});
test('production plan: fewer rows, a newer cloud plan, or a quantity without a line stop for review and never write',async()=>{
 const run=async(f,saved)=>{const c=planCloud(seedPlan(),{n:f},[ent('n','2026-12-30T03:00:00Z')],saved);await runQueue(c.call,popt);assert.equal(c.commits,0);assert.equal(c.done.at(-1).status,'review');return c.done.at(-1).note};
 assert.match(await run(pplan({'DEC-2026':[pr('A',5,'2026-12-10')]})),/SHRINK_BLOCKED/);
 assert.match(await run(pplan({'DEC-2026':[pr('A',5,'2026-12-10'),pr('B',7,'2026-12-11'),pr('Q',7,'2026-12-11')]}),'2026-12-30T09:00:00Z'),/CLOUD_NEWER_THAN_FILE/);
 assert.match(await run(pplan({'DEC-2027':[pr('A',5,'2027-12-10')]})),/DATE_OUTSIDE_PLAN_WINDOW/);
 const closed=planCloud(seedPlan(),{n:pplan({'DEC-2026':[pr('A',5,'2026-12-10')]})},[ent('n','2026-12-30T03:00:00Z')]);await runQueue(closed.call,{...popt,writableModules:new Set(['sewing'])});assert.equal(closed.commits,0);assert.match(closed.done[0].note,/MODULE_NOT_ENABLED_YET/);
});
test('production plan: a file already imported on the page is closed without writing',async()=>{
 const f=pplan({'DEC-2026':[pr('A',5,'2026-12-10'),pr('C',9,'2026-12-12')]}),e=ent('n','2026-12-30T03:00:00Z');
 const c=planCloud([...parseProdPlan(f).rows,...seedPlan().filter(r=>r.style==='B')],{n:f},[e],'2026-12-31T01:55:00Z');c.meta.source=e.fileName;
 await runQueue(c.call,popt);assert.equal(c.commits,0);assert.equal(c.done.at(-1).status,'done');
});
