import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {importEntry,runQueue,guardRows,Review,makeClient,collectionDay} from './prod-inbox-import.mjs';
import {smart,mergeFile} from './prod-parser-adapter.mjs';
import {parseBounded} from './prod-bounded-parser.mjs';
const XLSX=createRequire(import.meta.url)('../vendor/xlsx.full.min.js');
function book(qty=7,date='2026-12-17') {const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['date','line','style','pieces','section'],[date,'Line 1','TEST',qty,'Garment']]),'records');return Buffer.from(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}));}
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
test('changed sewing quantity replaces its business identity without addition',async()=>{const old=[{date:'2026-12-17',section:'Garment',lineNo:'Line 1',styleNo:'TEST',pieces:7}],inc=[{...old[0],pieces:9}];const r=mergeFile('sewing',old,inc);assert.equal(r.length,1);assert.equal(r[0].pieces,9)});
test('shared cutting key preserves ID on rerun',()=>{const a={id:'original',date:'2026-12-17',section:'Garment',lineNo:'Line 1',styleNo:'TEST',pieces:7};const r=mergeFile('cutting',[a],[{...a,id:'random'}]);assert.equal(r.length,1);assert.equal(r[0].id,'original')});
test('future and older than 60 days are review only',()=>{for(const date of ['2026-12-19','2026-10-18','2026-02-31',''])assert.throws(()=>guardRows([{date}],'2026-12-18'),Review);guardRows([{date:'2026-10-19'}],'2026-12-18')});
test('filename content conflict prevents any bucket write',async()=>{const c=cloud();await assert.rejects(()=>importEntry(c.call,entry,[entry,{id:'old',fileName:entry.fileName,contentHash:'different'}],{today:'2026-12-18'}),/SAME_FILENAME/);assert.equal(c.calls.filter(x=>x.write).length,0)});
test('parse failure becomes review and never a smart write',async()=>{const c=cloud(Buffer.from('broken'));await runQueue(c.call,{today:'2026-12-18'});assert.equal(c.done[0].status,'review');assert.equal(c.commits,0)});
test('one transient failure waits exactly ten minutes and then succeeds',async()=>{const c=cloud(),waits=[];let fail=true;const call=async(a,p,w)=>{if(a==='inboxFile'&&fail){fail=false;throw Object.assign(Error('CLOUD_TRANSIENT'),{retryable:true})}return c.call(a,p,w)};let notices=0;await runQueue(call,{today:'2026-12-18',delay:async ms=>waits.push(ms),notify:async()=>notices++});assert.deepEqual(waits,[600000]);assert.equal(notices,0);assert.equal(c.done.at(-1).status,'done')});
test('three transient failures notify once, write error, and never commit',async()=>{const c=cloud(),waits=[],notices=[];const call=async(a,p,w)=>{if(a==='inboxFile')throw Object.assign(Error('CLOUD_TRANSIENT'),{retryable:true});return c.call(a,p,w)};await runQueue(call,{today:'2026-12-18',delay:async ms=>waits.push(ms),notify:async e=>notices.push(e)});assert.deepEqual(waits,[600000,600000]);assert.equal(notices.length,1);assert.equal(notices[0].attempts,3);assert.equal(c.done.at(-1).status,'error');assert.equal(c.commits,0)});
test('unknown queue response cannot pretend to be an empty healthy queue',async()=>{await assert.rejects(()=>runQueue(async()=>({message:'old API'}),{today:'2026-12-18'}),/SCHEMA/)});
test('inbox read uses the same POST transport as the webpage',async()=>{let request;const call=makeClient('https://example.test','',async(u,o)=>{request=o;return {ok:true,json:async()=>({ok:true,data:{rows:[]}})}});await call('inboxList');assert.equal(request.method,'POST');assert.equal(JSON.parse(request.body).action,'inboxList');assert.equal(JSON.parse(request.body).inboxWriterKey,undefined)});
test('missing write secret fails before any network request',async()=>{const call=makeClient('https://example.test','',async()=>{throw Error('network must not run')});await assert.rejects(()=>call('smartCommit',{},true),/WRITE_KEY_MISSING/)});
test('a hung or slow workbook parser is terminated with a review reason',async()=>{await assert.rejects(()=>parseBounded('sewing',book(),'Daily Output.xlsx',{timeoutMs:1}),/PARSE_TIMEOUT/)});
test('existing holiday text is authoritative: Sunday and holidays skip, Saturday runs, expired calendar blocks',()=>{assert.equal(collectionDay('2026-12-20'),false);assert.equal(collectionDay('2026-12-19'),true);assert.equal(collectionDay('2027-01-01'),false);assert.throws(()=>collectionDay('2028-01-01'),/OUT_OF_COVERAGE/)});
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

