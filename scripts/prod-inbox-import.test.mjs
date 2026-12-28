import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {importEntry,runQueue,guardRows,Review,makeClient,collectionDay,summarizeReceipts} from './prod-inbox-import.mjs';
import {smart,mergeFile,contentPolicy} from './prod-parser-adapter.mjs';
import {parseBounded} from './prod-bounded-parser.mjs';
const XLSX=createRequire(import.meta.url)('../vendor/xlsx.full.min.js');
function book(qty=7,date='2026-12-17') {const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['date','line','style','pieces','section'],[date,'Line 1','TEST',qty,'Garment']]),'Sewing Standard');return Buffer.from(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}));}
const entry={id:'test',fileName:'Daily Output.xlsx',status:'pending'};
function cloud(bytes=book()){
 let records=[],revision='initial',staged={},done=[],commits=0;const calls=[];
 const call=async(action,p={},write=false)=>{calls.push({action,p,write});
  if(action==='inboxRoutes')return {routes:[{re:'daily.*output',module:'sewing'}]};
  if(action==='inboxList')return {rows:[{...entry}],total:1};
  if(action==='inboxFile')return {base64:bytes.toString('base64')};
  if(action==='inboxDone'){done.push(p);return {ok:true}}
  const b=await smart.buildBuckets(records);
  if(action==='smartManifest')return {exists:true,revision,recordCount:records.length,hashes:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.hash])),counts:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.count])),meta:{preserve:{setting:1}}};
  if(action==='smartBucket'){if(write){staged[p.bucket]=p.records;return {ok:true}}return {records:b[p.bucket]?.records||[]}}
  if(action==='smartCommit'){assert.equal(p.baseRevision,revision);assert.equal(p.allowShrink,false);assert.deepEqual(p.deleted,[]);assert.deepEqual(p.meta,{preserve:{setting:1}});records=Object.values(staged).flat();staged={};revision='r'+(++commits);return {ok:true}}
  throw Error('unexpected action');
 };return {call,calls,done,get records(){return records},get commits(){return commits}};
}
test('shared sewing parser + cloud commit + same file repeated uploads zero',async()=>{const c=cloud();const a=await importEntry(c.call,entry,[entry],{today:'2026-12-18'});assert.equal(a.parsed,1);assert.equal(a.uploaded,1);assert.equal(c.records[0].pieces,7);const b=await importEntry(c.call,entry,[entry],{today:'2026-12-18'});assert.equal(b.uploaded,0);assert.equal(c.commits,1)});
test('an old done/hash ledger cannot hide missing cloud records',async()=>{const bytes=book(),c=cloud(bytes),prior={id:'old',status:'done',contentHash:createHash('sha256').update(bytes).digest('hex')};const r=await importEntry(c.call,entry,[entry,prior],{today:'2026-12-18'});assert.equal(r.uploaded,1);assert.equal(c.commits,1)});
test('resending a verified old file cannot roll back a newer version',async()=>{const c=cloud();let bytes=book(7);const call=(a,p,w)=>a==='inboxFile'?Promise.resolve({base64:bytes.toString('base64')}):c.call(a,p,w);const first=await importEntry(call,{...entry,id:'v1'},[],{today:'2026-12-18'});bytes=book(9);await importEntry(call,{...entry,id:'v2'},[],{today:'2026-12-18'});bytes=book(7);const r=await importEntry(call,{...entry,id:'v3'},[{id:'v1',status:'done',contentHash:first.contentHash,importResult:first}],{today:'2026-12-18'});assert.equal(r.uploaded,0);assert.equal(c.records[0].pieces,9);assert.equal(c.commits,2)});
test('changed sewing quantity replaces its business identity without addition',async()=>{const old=[{date:'2026-12-17',section:'Garment',lineNo:'Line 1',styleNo:'TEST',pieces:7}],inc=[{...old[0],pieces:9}];const r=mergeFile('sewing',old,inc);assert.equal(r.length,1);assert.equal(r[0].pieces,9)});
test('daily update preserves other styles of the same day and distinguishes operations',()=>{const a={date:'2026-12-17',section:'Garment',lineNo:'Line 1',styleNo:'A',operation:'sew',pieces:7},b={...a,styleNo:'B',pieces:4},pack={...a,operation:'pack',pieces:2};const r=mergeFile('sewing',[a,b,pack],[{...a,pieces:9}]);assert.equal(r.length,3);assert.equal(r.reduce((s,x)=>s+x.pieces,0),15)});
test('misleading filename and filename date cannot choose the module or report date',async()=>{const c=cloud();const r=await importEntry(c.call,{...entry,fileName:'Final QC 2099-01-01.pdf'},[entry],{today:'2026-12-18'});assert.equal(r.module,'sewing');assert.equal(r.latestDate,'2026-12-17');assert.equal(r.dateSource,'content')});
test('receipt date is a documented fallback and missing receipt is not guessed',()=>{assert.equal(contentPolicy.dateFromReceived('2026-12-17T20:00:00Z'),'2026-12-18');assert.equal(contentPolicy.dateFromReceived(undefined),'')});
test('Pre-Final content is new-format review even when the filename says sewing',()=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Pre-Final new table']]),'Sheet1');assert.equal(contentPolicy.classifyWorkbook(wb,XLSX).reason,'NEW_FORMAT_REQUIRES_APPROVAL')});
test('shared cutting key preserves ID on rerun',()=>{const a={id:'original',date:'2026-12-17',section:'Garment',lineNo:'Line 1',styleNo:'TEST',pieces:7};const r=mergeFile('cutting',[a],[{...a,id:'random'}]);assert.equal(r.length,1);assert.equal(r[0].id,'original')});
test('future and older than 60 days are review only',()=>{for(const date of ['2026-12-19','2026-10-18','2026-02-31',''])assert.throws(()=>guardRows([{date}],'2026-12-18'),Review);guardRows([{date:'2026-10-19'}],'2026-12-18')});
test('same filename different content is accepted as a new version',async()=>{const c=cloud();const r=await importEntry(c.call,entry,[entry,{id:'old',fileName:entry.fileName,contentHash:'different'}],{today:'2026-12-18'});assert.equal(r.added,1);assert.equal(c.commits,1)});
test('parse failure becomes review and never a smart write',async()=>{const c=cloud(Buffer.from('broken'));await runQueue(c.call,{today:'2026-12-18'});assert.equal(c.done[0].status,'review');assert.equal(c.commits,0)});
test('one transient failure waits exactly ten minutes and then succeeds',async()=>{const c=cloud(),waits=[];let fail=true;const call=async(a,p,w)=>{if(a==='inboxFile'&&fail){fail=false;throw Object.assign(Error('CLOUD_TRANSIENT'),{retryable:true})}return c.call(a,p,w)};let notices=0;await runQueue(call,{today:'2026-12-18',delay:async ms=>waits.push(ms),notify:async()=>notices++});assert.deepEqual(waits,[600000]);assert.equal(notices,0);assert.equal(c.done.at(-1).status,'done')});
test('three transient failures notify once, write error, and never commit',async()=>{const c=cloud(),waits=[],notices=[];const call=async(a,p,w)=>{if(a==='inboxFile')throw Object.assign(Error('CLOUD_TRANSIENT'),{retryable:true});return c.call(a,p,w)};await runQueue(call,{today:'2026-12-18',delay:async ms=>waits.push(ms),notify:async e=>notices.push(e)});assert.deepEqual(waits,[600000,600000]);assert.equal(notices.length,1);assert.equal(notices[0].attempts,3);assert.equal(c.done.at(-1).status,'error');assert.equal(c.commits,0)});
test('unknown queue response cannot pretend to be an empty healthy queue',async()=>{await assert.rejects(()=>runQueue(async()=>({message:'old API'}),{today:'2026-12-18'}),/SCHEMA/)});
test('inbox read uses the same POST transport as the webpage',async()=>{let request;const call=makeClient('https://example.test','',async(u,o)=>{request=o;return {ok:true,json:async()=>({ok:true,data:{rows:[]}})}});await call('inboxList');assert.equal(request.method,'POST');assert.equal(JSON.parse(request.body).action,'inboxList');assert.equal(JSON.parse(request.body).inboxWriterKey,undefined)});
test('missing write secret fails before any network request',async()=>{const call=makeClient('https://example.test','',async()=>{throw Error('network must not run')});await assert.rejects(()=>call('smartCommit',{},true),/WRITE_KEY_MISSING/)});
test('a hung or slow workbook parser is terminated with a review reason',async()=>{await assert.rejects(()=>parseBounded('sewing',book(),'Daily Output.xlsx',{timeoutMs:1}),/PARSE_TIMEOUT/)});
test('existing holiday text is authoritative: Sunday and holidays skip, Saturday runs, expired calendar blocks',()=>{assert.equal(collectionDay('2026-12-20'),false);assert.equal(collectionDay('2026-12-19'),true);assert.equal(collectionDay('2027-01-01'),false);assert.equal(collectionDay('2026-12-29'),true);assert.equal(collectionDay('2027-01-02'),false);assert.throws(()=>collectionDay('2028-01-01'),/OUT_OF_COVERAGE/)});
test('Apps Script headless writes require configured matching key and prohibit shrink',()=>{
 const props={INBOX_WRITER_KEY:'test-only-not-a-real-key'};
 const c=vm.createContext({PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]})}});
 vm.runInContext(fs.readFileSync(new URL('../AppsScript/inbox_block.gs',import.meta.url),'utf8'),c);
 assert.throws(()=>c.inboxHeadlessAuth_({}),/UNAUTHORIZED/);
 assert.throws(()=>c.inboxHeadlessAuth_({inboxWriterKey:'wrong'}),/UNAUTHORIZED/);
 assert.equal(c.inboxHeadlessAuth_({inboxWriterKey:props.INBOX_WRITER_KEY}),true);
 assert.throws(()=>c.inboxHeadlessAuth_({inboxWriterKey:props.INBOX_WRITER_KEY,allowShrink:true}),/SHRINK/);
});
test('Apps Script collection never reacts or sends receipt messages',()=>{
 const source=fs.readFileSync(new URL('../AppsScript/inbox_block.gs',import.meta.url),'utf8');
 assert.doesNotMatch(source,/tgBot_\([^\n]*['"](?:setMessageReaction|sendMessage)['"]/);
 assert.match(source,/2026-12-15T00:00:00\+07:00/);
});

test('allowlisted older done entry is first reopened and is only done after verified readback',async()=>{
 const c=cloud(),old={...entry,status:'done'};
 const call=async(a,p,w)=>a==='inboxList'?{rows:[old],total:1}:c.call(a,p,w);
 const result=await runQueue(call,{today:'2026-12-18',replayIds:[entry.id]});
 assert.equal(c.done[0].status,'pending');assert.equal(c.done[1].status,'done');
 assert.equal(c.done[1].importResult.verification,'cloud-readback-v2');assert.equal(result.length,1);
});
test('same count/date with altered stored content never reports done',async()=>{
 const c=cloud();const call=async(a,p,w)=>{
 const result=await c.call(a,p,w);
 if(a==='smartBucket'&&!w&&c.commits)return {records:result.records.map(r=>({...r,pieces:r.pieces+1}))};
 return result;
 };
 await runQueue(call,{today:'2026-12-18'});assert.equal(c.done.at(-1).status,'review');assert.notEqual(c.done.at(-1).status,'done');
});
test('cutting partial day cannot remove a different style even if totals are equal',()=>{
 const a={id:'one',date:'2026-12-17',section:'Garment',lineNo:'Line 1',styleNo:'TEST',pieces:7},b={...a,id:'two',styleNo:'OTHER'};
 const r=mergeFile('cutting',[a,b],[{...a,pieces:9}]);assert.equal(r.length,2);assert.equal(r.find(x=>x.id==='two').pieces,7);
});
test('scoped email and telegram uploads preserve provenance, force pending and share bytes',()=>{
 const rows=[],files=[],props={INBOX_UPLOAD_KEY:'synthetic-key'};
 const c=vm.createContext({PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]})},Utilities:{
  base64Decode:s=>Array.from(Buffer.from(s,'base64')),
  newBlob:(b)=>({getBytes:()=>typeof b==='string'?Array.from(Buffer.from(b)):b}),
  computeDigest:(_a,b)=>Array.from(createHash('sha256').update(Buffer.from(b)).digest()),DigestAlgorithm:{SHA_256:'sha'},
  formatDate:(_d,_z,f)=>f.includes('T')?'2000-01-01T00:00:00':'20000101'
 },CFG:{TZ:'UTC'}});
 vm.runInContext(fs.readFileSync(new URL('../AppsScript/inbox_block.gs',import.meta.url),'utf8'),c);
 c.inboxLoad_=()=>rows;c.inboxSave_=()=>{};c.inboxSheetAppend_=()=>{};c.inboxSheetUpdate_=()=>{};c.inboxRoute_=()=>({module:'sewing',zh:'',page:''});c.inboxFolder_=()=>({createFile:()=>{files.push('file');return {getId:()=>String(files.length)}}});
 const bytes=Buffer.from('synthetic'),payload={fileName:'test.xlsx',sourceRef:'message-one',sourceReceivedAt:'2025-12-17T23:59:00.1234567+07:00',base64:bytes.toString('base64'),contentHash:createHash('sha256').update(bytes).digest('hex'),inboxUploadKey:props.INBOX_UPLOAD_KEY,status:'done'};
 assert.equal(c.inboxCollectorUpload_({...payload,inboxUploadKey:'wrong'},'email').ok,false);
 for(const bad of [undefined,'2025-12-17T23:59:00','2025-02-29T12:00:00Z','2025-12-17T23:59:00-00:00','2025-12-17T23:59:00+14:01','2099-01-01T00:00:00Z'])assert.equal(c.inboxCollectorUpload_({...payload,sourceReceivedAt:bad},'email').error,'COLLECTOR_SOURCE_TIMESTAMP_INVALID');
 assert.equal(rows.length,0); assert.equal(files.length,0);
 const mail=c.inboxCollectorUpload_(payload,'email');assert.equal(mail.row.status,'pending');assert.equal(mail.row.source,'email');assert.equal(mail.row.fileName,'test.xlsx');assert.equal(mail.row.receivedAt,'2025-12-17T16:59:00.123Z');assert.equal(mail.row.sourceReceivedAt,mail.row.receivedAt);assert.ok(Date.parse(mail.row.ingestedAt)>Date.parse(mail.row.receivedAt));
 const tg=c.inboxCollectorUpload_({...payload,sourceRef:'message-two'},'telegram');assert.equal(tg.row.source,'telegram');assert.equal(tg.row.status,'pending');assert.equal(tg.row.driveId,mail.row.driveId);assert.equal(files.length,1);
 const retry=c.inboxCollectorUpload_({...payload,sourceReceivedAt:'2025-12-17T16:59:00.123Z'},'email');assert.equal(retry.row.id,mail.row.id);assert.equal(retry.row.ingestedAt,mail.row.ingestedAt);
 for(const change of [{sourceReceivedAt:'2025-12-18T00:00:00+07:00'},{fileName:'renamed.xlsx'}])assert.equal(c.inboxCollectorUpload_({...payload,...change},'email').error,'COLLECTOR_PROVENANCE_CONFLICT');
 assert.equal(rows.length,2);assert.equal(files.length,1);
});
test('QC daily workbook holds a conflicting or invalid sheet without accepting it',async()=>{
 const wb=XLSX.utils.book_new();
 function line(n,output){
  const r=Array.from({length:12},()=>Array(20).fill(null));
  r[0][0]='Final QC Inspection Report By Line';r[1][1]='A'+n;r[2][1]='2026-12-17';
  r[4][0]='Inspection Quantity';r[4][12]=10;r[5][12]=2;
  r[7][1]='STYLE';r[7][2]='SMV';r[8][1]='TEST';r[8][2]=1;r[8][3]=output;
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(r),'Line '+n);
 }
 line(1,8);line(2,9);
 const out=await parseBounded('qc',Buffer.from(XLSX.write(wb,{type:'buffer',bookType:'xlsx'})),'Final QC.xlsx',{detailed:true});
 assert.equal(out.rows.length,1);assert.equal(out.rows[0].output,8);assert.equal(out.held.length,1);
});
test('a duplicate completion receipt must point to an actual verified hash in the cloud ledger',()=>{
 const c=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../AppsScript/inbox_block.gs',import.meta.url),'utf8'),c);
 const prior={id:'proof',status:'done',contentHash:'hash-one',importResult:{verification:'cloud-readback-v2',verifiedCloud:true,module:'sewing'}};
 const entry={contentHash:'hash-one'},receipt={verification:'cloud-hash-duplicate-v1',duplicateOf:'proof',contentHash:'hash-one',module:'sewing'};
 assert.equal(c.inboxVerifiedReceipt_([prior],entry,receipt),true);assert.equal(c.inboxVerifiedReceipt_([] ,entry,receipt),false);
 assert.equal(c.inboxVerifiedReceipt_([prior],entry,{...receipt,contentHash:'other'}),false);
 assert.equal(c.inboxVerifiedReceipt_([prior],entry,{...receipt,partial:true}),false);
});

test('dry-run returns planned row changes without writing or marking inbox',async()=>{const c=cloud();const [r]=await runQueue(c.call,{today:'2026-12-18',dryRun:true});assert.equal(r.added,1);assert.equal(r.uploaded,0);assert.equal(r.latestDate,'2026-12-17');assert.deepEqual(r.held,[]);assert.equal(c.calls.some(x=>x.write),false);assert.equal(c.done.length,0);});

test('run totals separate row changes from complete bucket rewrites, previews and holds',()=>{const base={module:'sewing',added:2,overwritten:1,skipped:4,uploaded:300,latestDate:'2026-12-17'};const dry=summarizeReceipts([{...base,status:'preview',uploaded:0},{status:'review'}],{dryRun:true});assert.equal(dry.previewFiles,1);assert.equal(dry.completedFiles,0);assert.deepEqual(dry.latestImportedDates,{});assert.equal(dry.modules.sewing.bucketRowsRewritten,0);const live=summarizeReceipts([{...base,status:'done',verifiedCloud:true},{status:'failed'}]);assert.equal(live.failedFiles,1);assert.equal(live.modules.sewing.added,2);assert.equal(live.modules.sewing.bucketRowsRewritten,300);assert.equal(live.latestImportedDates.sewing,'2026-12-17');});
test('daily-modules-only: a module that is not opened becomes review and never commits',async()=>{const c=cloud();await runQueue(c.call,{today:'2026-12-18',writableModules:new Set(['qc'])});assert.equal(c.done.at(-1).status,'review');assert.match(String(c.done.at(-1).note||''),/MODULE_NOT_ENABLED_YET/);assert.equal(c.commits,0)});
test('daily-modules-only: sewing, cutting and QC are written and verified',async()=>{const c=cloud();await runQueue(c.call,{today:'2026-12-18',writableModules:new Set(['sewing','cutting','qc'])});assert.equal(c.done.at(-1).status,'done');assert.equal(c.commits,1)});
test('policy file opens exactly the three daily modules',()=>{const p=JSON.parse(fs.readFileSync(new URL('./inbox-content-policy.json',import.meta.url),'utf8'));assert.equal(p.status,'daily-modules-only');assert.deepEqual(p.daily.modules,['sewing','cutting','qc'])});
// 12/26: "archive only" files — patterns come from the private cloud routes (module archive), never from this code.
const archiveCloud=(c,e,re)=>async(a,p,w)=>a==='inboxList'?{rows:[{...e}],total:1}:a==='inboxRoutes'?{routes:[{re,module:'archive',zh:'test archive'},{re:'daily.*output',module:'sewing'}]}:c.call(a,p,w);
function synthPdf(text){const z=createRequire(import.meta.url)('node:zlib');const body=z.deflateSync(Buffer.from(text.split(' ').map(w=>'BT ('+w+' ) Tj ET').join('\n'),'latin1'));return Buffer.concat([Buffer.from('%PDF-1.7\n1 0 obj <</Length '+body.length+' /Filter /FlateDecode>>\nstream\n','latin1'),body,Buffer.from('\nendstream\nendobj\n%%EOF','latin1')]);}
test('archive route: intake module archive is skipped without download',async()=>{const c=cloud();await runQueue(archiveCloud(c,{id:'a1',status:'pending',module:'archive',fileName:'x.pdf'},'zzqq sample'),{today:'2026-12-18'});assert.equal(c.done[0].status,'skipped');assert.equal(c.done[0].module,'archive');assert.equal(c.commits,0);assert.ok(!c.calls.some(x=>x.action==='inboxFile'))});
test('archive route: mail subject words skip it (zero-width spaces ignored)',async()=>{const c=cloud();await runQueue(archiveCloud(c,{id:'a2',status:'pending',fileName:'report.pdf',subject:'Zzqq\u200b Sample monthly'},'zzqq\\s*sample'),{today:'2026-12-18'});assert.equal(c.done[0].status,'skipped');assert.equal(c.commits,0)});
test('archive route: a renamed PDF is recognised by its own page text',async()=>{const c=cloud(synthPdf('Report for Zzqq Sample office'));await runQueue(archiveCloud(c,{id:'a3',status:'pending',fileName:'scan.pdf'},'zzqq\\s*sample'),{today:'2026-12-18'});assert.equal(c.done[0].status,'skipped');assert.equal(c.commits,0)});
test('archive route: a workbook whose title matches never reaches sewing, even named like a daily output',async()=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Zzqq Sample report'],['Daily Production Output'],['Item','Qty']]),'Sheet1');const c=cloud(Buffer.from(XLSX.write(wb,{type:'buffer',bookType:'xlsx'})));await runQueue(archiveCloud(c,{id:'a4',status:'pending',fileName:'Daily Output.xlsx'},'zzqq\\s*sample'),{today:'2026-12-18'});assert.equal(c.done[0].status,'skipped');assert.equal(c.commits,0)});
test('archive route: ordinary daily output still imports when an archive route exists',async()=>{const c=cloud();await runQueue(archiveCloud(c,{...entry},'zzqq\\s*sample'),{today:'2026-12-18'});assert.equal(c.done.at(-1).status,'done');assert.equal(c.commits,1)});
