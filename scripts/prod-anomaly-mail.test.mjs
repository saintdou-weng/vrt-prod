import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyMail,readMail,prepareAnomalyMerge,importAnomalyRows} from './prod-anomaly-mail.mjs';
import {smart} from './prod-parser-adapter.mjs';
import {importEntry,Review} from './prod-inbox-import.mjs';
import {createHash} from 'node:crypto';
const day='2026-12-20',stamp='2026-12-20T10:00:00+07:00';
const body='We will collect $35 for dye lot cost from ACME.';
const mail=(b=body,s='RE: PO#987654')=>({subject:s,date:stamp,body:b});
const opts={contentHash:'a'.repeat(64),inboxId:'ib_synthetic',receivedAt:stamp};
const row=()=>classifyMail(mail(),opts).row;
const eml=b=>Buffer.from('Subject: RE: PO#987654\r\nDate: Sun, 20 Dec 2026 10:00:00 +0700\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n'+b);
test('explicit fee becomes open case, not loss',()=>{const x=classifyMail(mail(),opts);assert.equal(x.route,'anomaly');assert.equal(x.row.plannedRecoveryUSD,35);assert.equal(x.row.cost,'');assert.equal(x.row.status,'Open');assert.equal(x.row.cust,'ACME')});
test('quoted matching customer and same amount; latest amount only',()=>{const x=classifyMail(mail('We will collect $35 for dye lot cost\nBest regards\nFrom: Vendor\nVRT will send debit note for $35 to ACME.'),opts);assert.equal(x.route,'anomaly');assert.equal(x.row.plannedRecoveryUSD,35)});
test('old quotes, routine POs, conflicting figures and uncertain fees do not create cases',()=>{
 assert.equal(classifyMail(mail('Thanks.\nFrom: Vendor\nWe will collect $35 for dye lot cost from ACME.'),opts).route,'normal');
 for(const b of ['Please see PO attached.','We may collect $35 for dye lot cost from ACME.','We will collect $35 for dye lot cost from ACME, plus $40.','ACME requests chargeback $35.','We will collect $35 air freight cost from ACME.','We will collect $35 for dye lot cost.\nFrom: Vendor\nVRT will send debit note for $50 to ACME.'])assert.notEqual(classifyMail(mail(b),opts).route,'anomaly',b);
});
test('plain EML and MIME quoted-printable parsed; attachment body ignored',()=>{
 assert.equal(classifyMail(readMail(eml(body),'synthetic.eml'),opts).route,'anomaly');
 const b=Buffer.from('Subject: PO#987654\r\nDate: '+stamp+'\r\nContent-Type: multipart/mixed; boundary="abc"\r\n\r\n--abc\r\nContent-Type: text/plain\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nWe will collect =2435 for dye lot cost from ACME.\r\n--abc\r\nContent-Type: text/plain; name="attachment.txt"\r\nContent-Disposition: attachment; filename="attachment.txt"\r\n\r\nWe will collect $99\r\n--abc--');
 assert.equal(classifyMail(readMail(b,'synthetic.eml'),opts).row.plannedRecoveryUSD,35);
});
test('dedupe by same hash, preserve older manual or conflicting case, never reopen deleted',()=>{
 const old=row();assert.equal(prepareAnomalyMerge([old],[row()],{today:day}).duplicates.length,1);
 let x=prepareAnomalyMerge([{...old,sourceHash:'b'.repeat(64),status:'Closed'}],[row()],{today:day});assert.equal(x.held.length,1);assert.equal(x.rows[0].status,'Closed');
 x=prepareAnomalyMerge([{...old,deleted:true}],[row()],{today:day});assert.equal(x.held.length,1);
 assert.throws(()=>prepareAnomalyMerge([],[{...old,cost:'35'}],{today:day}),/INVALID_ANOMALY_RECORD/);
 assert.throws(()=>prepareAnomalyMerge([],[{...old,date:'2026-01-01'}],{today:day}),/DATE_REVIEW/);
 assert.equal(prepareAnomalyMerge([],[{...old,date:'2026-01-01'}],{today:day,historical:true}).added.length,1);
});
async function cloud(existing=[]){
 let b=await smart.buildBuckets(existing),r=1,staged={},calls=[];
 const manifest=()=>({exists:true,hashes:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.hash])),counts:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.count])),recordCount:Object.values(b).reduce((n,v)=>n+v.count,0),revision:String(r)});
 const call=async(action,p={},write=false)=>{calls.push({action,p,write});if(action==='smartManifest')return manifest();if(action==='smartBucket'){if(write){staged[p.bucket]={hash:p.hash,count:p.count,records:p.records};return {ok:true}}return b[p.bucket]||{records:[]}}if(action==='smartCommit'){assert.equal(p.baseRevision,String(r));assert.equal(p.allowShrink,false);b={...b,...staged};r++;return {ok:true}}throw Error(action)};
 return {call,calls,manifest};
}
test('dry run never writes; append preserves existing; repeated import readbacks without write',async()=>{
 const old={id:'existing',case:'existing',date:day,cust:'OTHER',po:'111111',cat:'Quality / 品質',_smartBucket:'anomaly_2026'};
 const c=await cloud([old]);let x=await importAnomalyRows(c.call,smart,[row()],{today:day,dryRun:true});assert.equal(x.added,1);assert.equal(c.calls.filter(x=>x.write).length,0);
 x=await importAnomalyRows(c.call,smart,[row()],{today:day,dryRun:false});assert.equal(x.verifiedCloud,true);assert.equal(c.manifest().recordCount,2);
 const n=c.calls.filter(x=>x.write).length;x=await importAnomalyRows(c.call,smart,[row()],{today:day,dryRun:false});assert.equal(x.skipped,1);assert.equal(c.calls.filter(x=>x.write).length,n);
});
test('a failed readback is not a successful import',async()=>{
 const c=await cloud();let committed=false;
 await assert.rejects(()=>importAnomalyRows(async(a,p,w)=>{if(a==='smartCommit')committed=true;if(committed&&a==='smartBucket'&&!w)return {records:[]};return c.call(a,p,w)},smart,[row()],{today:day,dryRun:false}),/READBACK_CONTENT/);
});
test('headless entry uses explicit mail route and verifies actual anomaly bucket',async()=>{
 const bytes=eml(body),hash=createHash('sha256').update(bytes).digest('hex'),c=await cloud();
 const call=(a,p,w)=>a==='inboxRoutes'?{routes:[{module:'anomaly'}]}:a==='inboxFile'?{base64:bytes.toString('base64')}:c.call(a,p,w);
 const entry={fileName:'test.eml',id:'ib_synthetic',receivedAt:stamp,contentHash:hash};
 const result=await importEntry(call,entry,[],{today:day,writableModules:new Set(['anomaly'])});assert.equal(result.verifiedCloud,true);assert.equal(result.module,'anomaly');assert.equal(result.added,1);
 await assert.rejects(()=>importEntry(call,entry,[],{today:day,writableModules:new Set(['sewing'])}),e=>e instanceof Review&&e.message==='ANOMALY_WRITE_NOT_ENABLED');
});
