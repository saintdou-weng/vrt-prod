import fs from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {mergeFile,smart,businessDate} from './prod-parser-adapter.mjs';
import {parseBounded} from './prod-bounded-parser.mjs';
export class Review extends Error{}
export function collectionDay(date,calendar=fs.readFileSync(new URL('./Cambodia-public-holidays.txt',import.meta.url),'utf8')){
 const from=calendar.match(/^# coverageFrom=(\d{4}-\d{2}-\d{2})$/m)?.[1],through=calendar.match(/^# coverageThrough=(\d{4}-\d{2}-\d{2})$/m)?.[1];
 if(!from||!through||date<from||date>through)throw Error('HOLIDAY_CALENDAR_OUT_OF_COVERAGE');
 if(new Date(date+'T00:00:00Z').getUTCDay()===0)return false;
 return !calendar.split(/\r?\n/).some(line=>line.startsWith(date+' |'));
}
export function guardRows(rows,today){
 const floor=new Date(today+'T00:00:00Z');floor.setUTCDate(floor.getUTCDate()-60);const min=floor.toISOString().slice(0,10);
 for(const r of rows){const d=businessDate(r);if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d+'T00:00:00Z'))||new Date(d+'T00:00:00Z').toISOString().slice(0,10)!==d)throw new Review('INVALID_BUSINESS_DATE');if(d>today||d<min)throw new Review('DATE_OUTSIDE_60_DAY_WINDOW');}
}
export function makeClient(url,key,fetcher=fetch){
 return async function call(action,p={},write=false){
  let response;
  try{const payload={action,...p};if(write){if(!key)throw Error('WRITE_KEY_MISSING');payload.inboxWriterKey=key;payload.inboxWriter='headless-v1';}if(write||action.startsWith('inbox')){response=await fetcher(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(payload),signal:AbortSignal.timeout(90000),redirect:'follow'})}else{const u=new URL(url);for(const [k,v]of Object.entries(payload))u.searchParams.set(k,String(v));response=await fetcher(u,{signal:AbortSignal.timeout(90000),redirect:'follow'})}
   if(!response.ok)throw Error('HTTP_'+response.status);const j=await response.json();if(j.ok===false||(j.data&&j.data.ok===false))throw Error(String(j.error||j.data?.error||'CLOUD_ERROR'));return j.data||j;
  }catch(e){if(e.message==='WRITE_KEY_MISSING')throw e;const transient=/busy|timeout|timed out|abort|fetch failed|HTTP_(408|429|5\d\d)|revision|conflict|non-JSON|Unexpected token/i.test(e.message+' '+e.name);const error=Error(transient?'CLOUD_TRANSIENT':'CLOUD_REQUEST_FAILED');error.retryable=transient;throw error;}
 };
}
const hash=b=>createHash('sha256').update(b).digest('hex');
const clean=x=>JSON.parse(JSON.stringify(x));
const latest=rows=>rows.map(businessDate).filter(Boolean).sort().pop()||'';
export async function importEntry(call,entry,all,{today,dryRun=false}={}){
 const routes=await call('inboxRoutes');const name=String(entry.fileName||'');const ext=name.split('.').pop().toLowerCase(),normal=name.replace(/\.[a-z0-9]{1,5}$/i,'').replace(/[_\-]+/g,' ');
 if(!Array.isArray(routes.routes))throw Error('INBOX_ROUTES_SCHEMA_MISMATCH');
 const route=routes.routes.find(r=>new RegExp(r.re,'i').test(normal));const module=route?.ext?.[ext]||route?.module;
 if(!['sewing','cutting','qc','orders'].includes(module))throw new Review('UNSUPPORTED_ROUTE');
 if(!/^(xlsx|xls|xlsb|csv)$/.test(ext))throw new Review('UNSUPPORTED_ATTACHMENT_FORMAT');
 const f=await call('inboxFile',{id:entry.id});const bytes=Buffer.from(f.base64||'','base64');if(!bytes.length)throw new Review('EMPTY_ATTACHMENT');const contentHash=hash(bytes);
 if(entry.contentHash&&entry.contentHash.toLowerCase()!==contentHash)throw new Review('CONTENT_HASH_MISMATCH');
 if(all.some(e=>e.id!==entry.id&&e.fileName===name&&e.contentHash&&e.contentHash.toLowerCase()!==contentHash))throw new Review('SAME_FILENAME_DIFFERENT_CONTENT');
 const prior=all.find(e=>e.id!==entry.id&&e.status==='done'&&(e.contentHash===contentHash||e.contentHashes?.includes(contentHash)));
 if(prior)return {module,uploaded:0,duplicate:true,contentHash};
 let incoming;try{incoming=await parseBounded(module,bytes,name)}catch(e){throw new Review(e.message==='PARSE_TIMEOUT'?'PARSE_TIMEOUT':'PARSE_FAILED')}
 guardRows(incoming,today);
 const manifest=await call('smartManifest',{tool:module});if(!manifest.exists&&manifest.legacy)throw new Review('LEGACY_BASELINE_NEEDS_RECONCILIATION');
 const initial=await smart.buildBuckets(incoming),keys=Object.keys(initial),oldBuckets={},cloud=[];
 for(const key of keys){if(!manifest.hashes?.[key])continue;const b=await call('smartBucket',{tool:module,bucket:key,hash:manifest.hashes[key]});const rows=b.records;if(!Array.isArray(rows)||rows.length!==Number(manifest.counts[key]))throw new Review('CLOUD_BUCKET_COUNT_MISMATCH');oldBuckets[key]=rows;cloud.push(...rows)}
 let merged;try{merged=clean(mergeFile(module,cloud,incoming))}catch{throw new Review('MERGE_VALIDATION_FAILED')}const built=await smart.buildBuckets(merged),changed=[];
 // Protect each business date as well as the whole month from a partial report.
 const dayCounts=rs=>{const m={};for(const r of rs){const d=businessDate(r);m[d]=(m[d]||0)+1}return m};
 const oldDays=dayCounts(cloud),newDays=dayCounts(merged);
 for(const d of Object.keys(oldDays))if((newDays[d]||0)<oldDays[d])throw new Review('SHRINK_BLOCKED');
 for(const k of Object.keys(built)){
  if(built[k].count<Number(manifest.counts?.[k]||0))throw new Review('SHRINK_BLOCKED');
  // Compare normalized content, since old manifests may use a different hash implementation.
  const old=oldBuckets[k]||[];
  if(smart.stable(await smart.buildBuckets(old))===smart.stable(await smart.buildBuckets(built[k].records)))continue;
  changed.push(k);
 }
 const counts={...manifest.counts},hashes={...manifest.hashes},contentHashes={},uploadId=randomUUID();
 for(const k of changed){counts[k]=built[k].count;hashes[k]=built[k].hash;contentHashes[k]=await smart.hashText(JSON.stringify(built[k].records));}
 const recordCount=Object.values(counts).reduce((a,b)=>a+Number(b),0);
 if(recordCount<Number(manifest.recordCount||0))throw new Review('SHRINK_BLOCKED');
 if(dryRun)return {module,parsed:incoming.length,changedBuckets:changed.length,recordCount,latestDate:latest(incoming),dryRun:true,uploaded:0};
 for(const k of changed){const b=built[k];await call('smartBucket',{tool:module,uploadId,bucket:k,hash:b.hash,contentHash:contentHashes[k],count:b.count,records:b.records},true)}
 if(changed.length)await call('smartCommit',{tool:module,uploadId,baseRevision:manifest.revision||'',hashes,counts,contentHashes,deleted:[],changedBuckets:changed,recordCount,allowShrink:false,meta:manifest.meta||{},summary:manifest.summary||{}},true);
 const after=await call('smartManifest',{tool:module});
 if(Number(after.recordCount)!==recordCount)throw new Review('POST_COMMIT_COUNT_MISMATCH');
 for(const k of keys){if(Number(after.counts?.[k]||0)!==Number(counts[k]||0))throw new Review('POST_COMMIT_BUCKET_COUNT_MISMATCH');if(changed.includes(k)&&after.hashes?.[k]!==hashes[k])throw new Review('POST_COMMIT_HASH_MISMATCH');const read=await call('smartBucket',{tool:module,bucket:k,hash:after.hashes[k]});if(latest(read.records||[])!==latest(built[k]?.records||oldBuckets[k]||[]))throw new Review('POST_COMMIT_DATE_MISMATCH');}
 return {module,parsed:incoming.length,uploaded:changed.reduce((n,k)=>n+built[k].count,0),recordCount,latestDate:latest(incoming),revision:after.revision,contentHash};
}
export async function runQueue(call,{today,dryRun=false,delay=ms=>new Promise(r=>setTimeout(r,ms)),notify=async()=>{throw Error('NOTIFIER_MISSING')},record=()=>{}}={}){
 const response=await call('inboxList',{status:'all',limit:2000});if(!Array.isArray(response.rows))throw Error('INBOX_LIST_SCHEMA_MISMATCH');const all=response.rows;
 // Never silently miss entries if the backend truncates the queue.
 if(Number(response.total)>all.length)throw Error('QUEUE_TRUNCATED');
 const results=[];
 for(const entry of all.filter(e=>e.status==='pending')){
  let result;for(let attempt=1;attempt<=3;attempt++){
   try{result=await importEntry(call,entry,all,{today,dryRun});if(!dryRun){await call('inboxDone',{id:entry.id,status:'done',by:'headless-v1',note:JSON.stringify(result),importResult:result},true);entry.status='done';entry.contentHash=result.contentHash;}record({status:dryRun?'preview':'done',attempt,...result});break}
   catch(e){if(e instanceof Review){if(!dryRun)await call('inboxDone',{id:entry.id,status:'review',by:'headless-v1',note:'待人工:'+e.message},true);record({status:'review',reason:e.message});result={status:'review'};break}
    record({status:'retry',attempt,retryable:!!e.retryable});if(!e.retryable)throw e;if(attempt<3){await delay(600000);continue}
    if(!dryRun){await call('inboxDone',{id:entry.id,status:'error',by:'headless-v1',note:'HEADLESS_FAILED_'+attempt},true);await notify({attempts:attempt,reason:e.message});}record({status:'failed',attempts:attempt});result={status:'failed'};break;
   }
  }results.push(result);
 }return results;
}
async function main(){
 const dryRun=process.argv.includes('--dry-run'),url=process.env.VRT_GAS_URL,key=process.env.VRT_INBOX_WRITER_KEY;if(!url)throw Error('VRT_GAS_URL_MISSING');if(!dryRun&&!key)throw Error('WRITE_KEY_MISSING');
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());
 if(!collectionDay(today)){console.log('SKIP_NON_WORKING_DAY');return;}
 const call=makeClient(url,key),logs=[];const record=e=>{logs.push({at:new Date().toISOString(),...e});console.log(JSON.stringify(e));};
 if(!dryRun){const setup=await call('inboxHeadlessStatus',{},true);if(setup.status?.version!==1||setup.status.gmailTriggers!==1||setup.status.telegramTriggers!==1||!setup.status.writerKeyConfigured||!setup.status.notifyConfigured)throw Error('HEADLESS_INTAKE_SETUP_INCOMPLETE');}
 const notify=async e=>call('inboxHeadlessNotify',{attempts:e.attempts,reason:e.reason},true);
 const results=await runQueue(call,{today,dryRun,record,notify});
 if(process.env.VRT_HEADLESS_RECEIPT)fs.writeFileSync(process.env.VRT_HEADLESS_RECEIPT,JSON.stringify({checkedAt:new Date().toISOString(),logs},null,2));
 if(results.some(r=>r?.status==='failed'))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
