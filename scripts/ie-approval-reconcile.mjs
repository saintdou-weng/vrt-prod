/* IE-only scheduled writer. Uses the existing PROD writer credential and revision checks.
 * No write is made to photos, inventory, operations or source-document buckets. */
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import R from '../vrt-ie-reconcile-v1.js';
const tool='smv',sha=b=>createHash('sha256').update(b).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function read(call){
 const m=await call('smartManifest',{tool});
 if(!m.exists||!m.revision||!m.hashes||!m.counts)throw Error('IE_MANIFEST_UNAVAILABLE');
 const buckets={},state={updates:[],styles:[]};
 for(const k of Object.keys(m.hashes).filter(k=>/^p:ie_(styles|updates)(?:_[0-9]+)?$/.test(k))){
  const b=await call('smartBucket',{tool,bucket:k,hash:m.hashes[k]});
  if(!Array.isArray(b.records)||b.records.length!==Number(m.counts[k]))throw Error('IE_BUCKET_COUNT_MISMATCH');
  const entity=k.includes('styles')?'styles':'updates';
  buckets[k]=b.records.map(row=>{
   if(row._vrtEntity!=='ie.'+entity||!row._vrtValue?.id||row.id!=='v39:ie.'+entity+':'+row._vrtValue.id)throw Error('IE_BUCKET_SCHEMA_MISMATCH');
   state[entity].push(row._vrtValue);return {...row,_smartBucket:row._smartBucket||k.slice(2)};
  });
 }
 if(!state.styles.length||!state.updates.length)throw Error('IE_BASELINE_EMPTY');
 const ids=[...state.styles,...state.updates].map(x=>x.id);if(new Set(ids).size!==ids.length)throw Error('IE_DUPLICATE_ID');
 const check=await call('smartManifest',{tool});if(check.revision!==m.revision)throw Error('IE_BASELINE_CHANGED');
 return {m,buckets,state};
}
async function list(call){const q=await call('inboxList',{status:'all',includeUnrouted:true,limit:2000});if(!Array.isArray(q.rows)||Number(q.total)>q.rows.length)throw Error('IE_QUEUE_TRUNCATED');return q.rows}
export async function reconcileCloud(call,smart,{dryRun=true}={}){
 const queue=await list(call),before=await read(call),plan=R.makePlan(before.state,queue);
 // A file name is not evidence. Require the original bytes to match the recorded SHA.
 const valid=[];
 for(const a of plan.attachments){
  // Already verified/linked receipts do not need to download their PDFs every cycle.
  if(a.receipts.every(r=>queue.find(q=>q.id===r.id)?.status==='done')&&R.verifyPlan(before.state,{changes:[],attachments:[a]}))continue;
  const verified=[];
  for(const r of a.receipts){
   const q=queue.find(x=>x.id===r.id);if(!q)continue;
   const f=await call('inboxFile',{id:r.id});const bytes=Buffer.from(f.base64||'','base64');
   if(bytes.length&&bytes.subarray(0,5).toString()==='%PDF-'&&sha(bytes)===a.hash)verified.push(r);
  }
  if(verified.some(r=>r.id===a.primaryReceiptId))valid.push({...a,receipts:verified});
 }
 plan.attachments=valid;
 const applied=R.applyPlan(before.state,plan),targets=new Map([...applied.state.styles,...applied.state.updates].map(r=>[r.id,r]));
 const changed=new Set(applied.changedIds),built={};
 for(const [k,rows] of Object.entries(before.buckets)){
  if(!rows.some(r=>changed.has(r._vrtValue.id)))continue;
  const next=rows.map(r=>changed.has(r._vrtValue.id)?{...r,_vrtValue:targets.get(r._vrtValue.id),updatedAt:targets.get(r._vrtValue.id).updatedAt}:r);
  const b=(await smart.buildBuckets(next))[k];if(!b||b.count!==rows.length)throw Error('IE_BUCKET_COUNT_CHANGED');built[k]=b;
 }
 const receipts=[...new Map(plan.attachments.flatMap(a=>a.receipts.map(r=>[r.id,{...r,hash:a.hash}]))).values()].filter(r=>['pending','review'].includes(queue.find(q=>q.id===r.id)?.status));
 const result={weeklyLinks:applied.linked,pdfLinks:applied.attached,receiptCount:receipts.length,changedBuckets:Object.keys(built).length,blocked:plan.blocked.length,dryRun};
 if(dryRun||(!Object.keys(built).length&&!receipts.length))return result;
 const m=before.m,counts={...m.counts},hashes={...m.hashes},contentHashes={},uploadId=randomUUID();
 if((await call('smartManifest',{tool})).revision!==m.revision)throw Error('IE_BASELINE_CHANGED');
 for(const [k,b] of Object.entries(built)){counts[k]=b.count;hashes[k]=b.hash;contentHashes[k]=await smart.hashText(JSON.stringify(b.records));await call('smartBucket',{tool,uploadId,bucket:k,hash:b.hash,contentHash:contentHashes[k],count:b.count,records:b.records},true)}
 if(Object.keys(built).length)await call('smartCommit',{tool,uploadId,baseRevision:m.revision,hashes,counts,contentHashes,deleted:[],changedBuckets:Object.keys(built),recordCount:Number(m.recordCount),allowShrink:false,meta:m.meta||{},summary:m.summary||{}},true);
 const after=await read(call);if(Number(after.m.recordCount)!==Number(m.recordCount)||!R.verifyPlan(after.state,plan))throw Error('IE_READBACK_MISMATCH');
 for(const k of Object.keys(built))if((await smart.buildBuckets(after.buckets[k]))[k]?.hash!==built[k].hash)throw Error('IE_READBACK_CONTENT_MISMATCH');
 for(const k of Object.keys(m.hashes))if(!built[k]&&m.hashes[k]!==after.m.hashes[k])throw Error('IE_UNRELATED_BUCKET_CHANGED');
 const fresh=await list(call);
 for(const r of receipts){const q=fresh.find(v=>v.id===r.id);if(!q||!['pending','review','done'].includes(q.status)||String(q.contentHash||q.importResult?.contentHash||'').toLowerCase()!==r.hash)throw Error('IE_RECEIPT_CHANGED');}
 for(const r of receipts){if(fresh.find(v=>v.id===r.id).status==='done')continue;
  await call('inboxDone',{id:r.id,status:'done',module:'ie',by:'headless-v1',note:'Approved PDF attached to existing OBD; no added SMV or OBD',importResult:{module:'smv',kind:'ie-approval-attachment',contentHash:r.hash,added:0,overwritten:0,recordCount:Number(after.m.recordCount),revision:after.m.revision,verifiedCloud:true,verification:'cloud-readback-v2',verificationDetail:'ie-approval-link-readback-v1'}},true);
 }
 const end=await list(call);if(!receipts.every(r=>end.some(q=>q.id===r.id&&q.status==='done')))throw Error('IE_QUEUE_READBACK_MISMATCH');
 return {...result,verifiedCloud:true,completedReceipts:receipts.length};
}
async function main(){
 const {makeClient}=await import('./prod-inbox-import.mjs'),{smart}=await import('./prod-parser-adapter.mjs');
 const dryRun=!process.argv.includes('--apply'),url=process.env.VRT_GAS_URL,key=process.env.VRT_INBOX_WRITER_KEY;
 if(!url||(!dryRun&&!key))throw Error('IE_AUTHORIZED_WRITER_REQUIRED');
 const result=await reconcileCloud(makeClient(url,key),smart,{dryRun});console.log(JSON.stringify(result));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
