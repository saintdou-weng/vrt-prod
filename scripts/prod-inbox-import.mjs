import fs from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {containerCore,planSnapshot,planSame,mergeFile,mergePlan,smart,businessDate,contentPolicy,docText} from './prod-parser-adapter.mjs';
import {onBreak} from './collector-mail-digest.mjs';
import {maintainCollector} from './collector-maintenance.mjs';
import {parseBounded} from './prod-bounded-parser.mjs';
import {SNAPSHOT_MODULES,bucketsNeeded,mergeSnapshot,latestOf} from './prod-snapshot-modules.mjs';
import {REPORT_MODULES,toolOf,reportBuckets,mergeReport,reportDateOf} from './prod-report-modules.mjs';
import {SupDocs,supplierKey,readSupplierDoc} from './prod-supplier-docs.mjs';
export class Review extends Error{}
// Paul 2026-12-26: files that are only archived, never imported or compared (Drive original stays).
// The matching words are NOT in this public code: they live in the private cloud routes (Apps Script property
// INBOX_ROUTES_JSON) as routes with module "archive". The intake already files a matching name there; here the same
// patterns are also checked against the mail subject and the document's own text, so a renamed file is caught too.
export class Skip extends Error{constructor(m,label){super(m);this.label=label||''}}
export const ARCHIVE_MODULE='archive';
const plainText=v=>String(v||'').replace(/[\u200b-\u200d\u2060\ufeff]/g,'').replace(/[_\-]+/g,' ').replace(/\s+/g,' ');
export function archiveRules(routes){return (routes||[]).filter(r=>r&&r.module===ARCHIVE_MODULE&&r.re).map(r=>{try{return {re:new RegExp(r.re,'i'),label:String(r.zh||'')}}catch{return null}}).filter(Boolean)}
export function archiveHit(rules,...texts){for(const t of texts){if(!t)continue;const s=plainText(t);const hit=rules.find(r=>r.re.test(s));if(hit)return hit}return null}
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
/* ── 裁剪計畫、樣品（Paul 2026-12-26 同意開放）──
   只新增／更新，不刪；寫入前後都讀雲端核對；比這份更新的同一份報表已經進去時，舊檔不會蓋掉新資料。 */
export const PLAN_MODULES=new Set(['cuttingplan','sample','prodplan','containers']);
const MONTH_RE=/JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER/;
export function reportFamily(name){
 const n=String(name||'').toUpperCase().replace(/\.[A-Z0-9]{1,5}$/,'').replace(/[_\-]+/g,' ');
 if(/CUTTING\s*PLAN/.test(n))return 'cuttingplan:'+((n.match(MONTH_RE)||[''])[0]);
 const month=(n.match(MONTH_RE)||[''])[0];
 if(/PACKING\s*OUTPUT/.test(n))return 'packing:'+month;
 if(/DAILY\s*CUTTING\s*REPORT\s*FOR/.test(n))return 'cutdetail:'+month;
 if(/GREIGE\s*INVENTORY/.test(n))return 'fabricdelivery:greige';
 if(/DAILY\s*NEEDLES?\s*CHANGE/.test(n))return 'spareparts:'+month;
 if(/CONTAINER\s*(?:UN)?LOADING/.test(n))return 'containers:all';
 if(/PRODUCTION\s*PLAN/.test(n))return 'prodplan:all';
 if(/SAMPLE\s*LOADING\s*PLAN/.test(n))return 'sample:loading';
 if(/PRODUCTION\s*INPUT\s*TO\s*SAMPLE/.test(n))return 'sample:input';
 if(/WEEKLY\s*OPEN\s*ORDER/.test(n))return 'orders:weekly';
 if(/MONTHLY\s*SHIPPING\s*SCHEDULE/.test(n))return 'monthship:all';
 if(/ALL\s*CUSTOMER\s*STATISTICS/.test(n))return 'custstats:all';
 if(/^PENDING\s*OBD\b/.test(n))return 'ie:obd';
 return '';
}
export const planEntry=e=>!!reportFamily(e.fileName);
async function readAll(call,tool,m,only){
 const out={};for(const k of Object.keys(m.hashes||{})){if(only&&!only.has(k))continue;const b=await call('smartBucket',{tool,bucket:k,hash:m.hashes[k]});if(!Array.isArray(b.records)||b.records.length!==Number(m.counts[k]))throw new Review('CLOUD_BUCKET_COUNT_MISMATCH');out[k]=b.records.map(r=>k.startsWith('p:')&&!r._smartBucket?{...r,_smartBucket:k.slice(2)}:r);}
 return out;
}
async function importPlan(call,entry,all,{module,kind,incoming,holds,notes,contentHash,name,today,dryRun}){
 const shift=n=>{const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
 const min=shift(-130),max=shift(75);
 for(const r of incoming){const d=String(r.date||'');if(module==='cuttingplan'&&(!/^\d{4}-\d{2}-\d{2}$/.test(d)||d<min||d>max))throw new Review('DATE_OUTSIDE_PLAN_WINDOW');if(module==='sample'&&d>max)throw new Review('DATE_OUTSIDE_PLAN_WINDOW');}
 const family=reportFamily(name),stamp=contentPolicy.receivedTimestamp(entry.receivedAt)||0;
 const cumulative=family&&family!=='sample:input'&&family!=='cuttingplan:';
 const newer=cumulative?all.find(e=>e.id!==entry.id&&e.status==='done'&&reportFamily(e.fileName)===family&&(contentPolicy.receivedTimestamp(e.receivedAt)||0)>stamp):null;
 const manifest=await call('smartManifest',{tool:module});if(!manifest.exists)throw new Review('CLOUD_BASELINE_MISSING');
 const months=module==='cuttingplan'?new Set(Object.keys(await smart.buildBuckets(incoming))):null;
 const old=await readAll(call,module,manifest,months),cloud=Object.values(old).flat();
 const base={fileName:name,module,kind,dateSource:'content',parsed:incoming.length,contentHash,version:contentHash,notes:notes.slice(0,8)};
 if(newer)return {...base,added:0,overwritten:0,skipped:incoming.length,uploaded:0,recordCount:Number(manifest.recordCount),latestDate:latest(incoming),revision:manifest.revision,superseded:true,supersededBy:newer.id,verifiedCloud:true,verification:'cloud-readback-v2',held:[],partial:false};
 const {records,added,overwritten,held}=mergePlan(module,cloud,incoming);
 const heldAll=holds.map(h=>({reason:h})).concat(held);
 if(records.length<cloud.length)throw new Review('SHRINK_BLOCKED');
 const built=await smart.buildBuckets(records),changed=[];
 for(const k of Object.keys(old))if((built[k]?.count||0)<old[k].length)throw new Review('SHRINK_BLOCKED');
 for(const k of Object.keys(built))if(!old[k]||(await smart.buildBuckets(old[k]))[k]?.hash!==built[k].hash)changed.push(k);
 const counts={...manifest.counts},hashes={...manifest.hashes},contentHashes={},uploadId=randomUUID();
 for(const k of changed){counts[k]=built[k].count;hashes[k]=built[k].hash;contentHashes[k]=await smart.hashText(JSON.stringify(built[k].records));}
 const recordCount=Object.values(counts).reduce((a,b)=>a+Number(b),0);if(recordCount<Number(manifest.recordCount||0))throw new Review('SHRINK_BLOCKED');
 const result={...base,added,overwritten,skipped:Math.max(0,incoming.length-added-overwritten-held.length),uploaded:changed.reduce((n,k)=>n+built[k].count,0),recordCount,latestDate:latest(incoming),held:heldAll.slice(0,20),partial:heldAll.length>0};
 if(dryRun)return {...result,dryRun:true,changedBuckets:changed.length};
 for(const k of changed)await call('smartBucket',{tool:module,uploadId,bucket:k,hash:built[k].hash,contentHash:contentHashes[k],count:built[k].count,records:built[k].records},true);
 if(changed.length)await call('smartCommit',{tool:module,uploadId,baseRevision:manifest.revision||'',hashes,counts,contentHashes,deleted:[],changedBuckets:changed,recordCount,allowShrink:false,meta:manifest.meta||{},summary:manifest.summary||{}},true);
 const after=await call('smartManifest',{tool:module});if(Number(after.recordCount)!==recordCount)throw new Review('POST_COMMIT_COUNT_MISMATCH');
 const back=await readAll(call,module,after,new Set(changed.length?changed:Object.keys(old)));
 for(const k of Object.keys(back))if((await smart.buildBuckets(back[k]))[k]?.hash!==(built[k]||{}).hash)throw new Review('POST_COMMIT_READBACK_CONTENT_MISMATCH');
 return {...result,revision:after.revision,verifiedCloud:true,verification:'cloud-readback-v2'};
}
/* ── 排單（Paul 2026-12-31 同意開放）── 每份檔都是整個計畫：檔裡有的月份換成新檔，檔裡沒有的月份保留；換之前把舊排單存進版本紀錄。
   件數和原表不同、總筆數比現在少、或雲端在這份檔之後又更新過 → 不寫，停下來通知。 */
async function importProdPlan(call,entry,all,{incoming,notes,contentHash,name,today,dryRun}){
 const module='prodplan',at=e=>contentPolicy.receivedTimestamp(e.receivedAt)||0,stamp=at(entry);
 const lim=n=>{const d=new Date(today.slice(0,7)+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7)};
 for(const r of incoming)if(r.month<lim(-14)||r.month>lim(8))throw new Review('DATE_OUTSIDE_PLAN_WINDOW');
 const manifest=await call('smartManifest',{tool:module});if(!manifest.exists)throw new Review('CLOUD_BASELINE_MISSING');
 const total=Number(manifest.recordCount||0),meta=manifest.meta||{},pieces=incoming.reduce((n,r)=>n+r.sewingQty,0),lastDay=incoming.map(r=>r.endDate||r.startDate||'').sort().pop();
 const base={fileName:name,module,kind:'snapshot',dateSource:'content',parsed:incoming.length,contentHash,version:contentHash,pieces,latestDate:lastDay,notes:notes.slice(0,8)};
 // 同一批裡有更新的一份（不管輪到沒有）→ 這份是舊計畫，不寫
 const newer=all.find(e=>e.id!==entry.id&&reportFamily(e.fileName)==='prodplan:all'&&at(e)>stamp&&(e.status==='pending'||e.status==='review'&&/MODULE_NOT_ENABLED_YET|SNAPSHOT_HISTORY_ADAPTER_PENDING|NEW_FORMAT/.test(e.note||'')||e.status==='done'));
 if(newer)return {...base,added:0,overwritten:0,skipped:incoming.length,uploaded:0,recordCount:total,revision:manifest.revision,superseded:true,supersededBy:newer.id,verifiedCloud:true,verification:'cloud-readback-v2',held:[],partial:false};
 const old=await readAll(call,module,manifest),cloud=Object.values(old).flat(),months=new Set(incoming.map(r=>r.month));
 if(cloud.length!==total)throw new Review('CLOUD_BUCKET_COUNT_MISMATCH');
 const records=cloud.filter(r=>!months.has(r.month)).concat(incoming),was=new Map(cloud.map(r=>[r.id,r])),ids=new Set(records.map(r=>r.id));
 if(ids.size!==records.length)throw new Review('MERGE_VALIDATION_FAILED');
 const same=planSame(cloud,records);
 if(!same&&stamp&&(Date.parse(meta.savedAt)||0)>stamp){
  // 這份檔已經在網頁匯入過（來源同名、每一筆都已在雲端）→ 不重寫，只結案；其他情況一律停下來
  if(meta.source===name&&planSame(incoming.map(r=>was.get(r.id)).filter(Boolean),incoming))return {...base,added:0,overwritten:0,skipped:incoming.length,uploaded:0,recordCount:total,revision:manifest.revision,verifiedCloud:true,verification:'cloud-readback-v2',held:[],partial:false};
  throw new Review('CLOUD_NEWER_THAN_FILE');
 }
 if(records.length<total)throw new Review('SHRINK_BLOCKED');
 const added=records.filter(r=>!was.has(r.id)).length,overwritten=records.filter(r=>was.has(r.id)&&smart.stable(was.get(r.id))!==smart.stable(r)).length,removed=cloud.filter(r=>!ids.has(r.id)).length;
 const built=same?await smart.buildBuckets(cloud):await smart.buildBuckets(records),changed=[],deleted=[];
 if(!same){for(const k of Object.keys(built))if(!old[k]||(await smart.buildBuckets(old[k]))[k]?.hash!==built[k].hash)changed.push(k);for(const k of Object.keys(old))if(!built[k])deleted.push(k);}
 const result={...base,added:same?0:added,overwritten:same?0:overwritten,removed:same?0:removed,skipped:same?incoming.length:Math.max(0,incoming.length-added-overwritten),uploaded:changed.reduce((n,k)=>n+built[k].count,0),recordCount:records.length,held:[],partial:false};
 if(dryRun)return {...result,dryRun:true,changedBuckets:changed.length,deletedBuckets:deleted.length};
 if(changed.length||deleted.length){
  const counts={},hashes={},contentHashes={},uploadId=randomUUID();for(const k of Object.keys(built)){const w=changed.includes(k);counts[k]=built[k].count;hashes[k]=w?built[k].hash:manifest.hashes[k];if(w)contentHashes[k]=await smart.hashText(JSON.stringify(built[k].records));}
  const summary={months:[...new Set(records.map(r=>r.month))].sort(),pieces:records.reduce((n,r)=>n+(Number(r.sewingQty)||0),0)};
  const versions=[planSnapshot(cloud,meta.source||'Cloud')].concat(Array.isArray(meta.planVersions)?meta.planVersions:[]).slice(0,12);
  for(const k of changed)await call('smartBucket',{tool:module,uploadId,bucket:k,hash:built[k].hash,contentHash:contentHashes[k],count:built[k].count,records:built[k].records},true);
  await call('smartCommit',{tool:module,uploadId,baseRevision:manifest.revision||'',hashes,counts,contentHashes,deleted,changedBuckets:changed,recordCount:records.length,allowShrink:false,meta:{...meta,source:name,savedAt:new Date().toISOString(),planVersions:versions,summary},summary},true);
 }
 const after=await call('smartManifest',{tool:module});if(Number(after.recordCount)!==records.length)throw new Review('POST_COMMIT_COUNT_MISMATCH');
 const back=Object.values(await readAll(call,module,after)).flat();if(!planSame(back,records))throw new Review('POST_COMMIT_READBACK_CONTENT_MISMATCH');
 return {...result,revision:after.revision,verifiedCloud:true,verification:'cloud-readback-v2'};
}
/* ── 上下櫃（Paul 2026-12-31「telegram 下載後直接匯入」）── 存在 people 雲端，依年份一塊；只動檔案裡那幾年的那一塊。
   只新增／更新；頁面上手動改過、刪掉的不蓋回去；讀不到日期、櫃號、工號的列不寫，列待核對。 */
async function importContainers(call,entry,{incoming,holds,contentHash,name,today,dryRun}){
 const tool='people',module='containers',floor=new Date(today+'T00:00:00Z');floor.setUTCDate(floor.getUTCDate()-400);const min=floor.toISOString().slice(0,10);
 const ok=incoming.filter(r=>r.date<=today&&r.date>=min),held=holds.map(h=>({style:h.style,date:h.date,reason:h.reason})).concat(incoming.filter(r=>!ok.includes(r)).map(r=>({style:r.no,date:r.date,reason:r.date>today?'日期在未來':'日期太舊'})));
 const manifest=await call('smartManifest',{tool});if(!manifest.exists)throw new Review('CLOUD_BASELINE_MISSING');
 const want=new Set(ok.map(r=>'p:people_'+r.date.slice(0,4))),old=await readAll(call,tool,manifest,want),cloud=Object.values(old).flat();
 const m=containerCore.merge(cloud,ok,{stamp:contentPolicy.receivedTimestamp(entry.receivedAt)||0}),records=clean(m.records);if(records.length<cloud.length)throw new Review('SHRINK_BLOCKED');
 const built=await smart.buildBuckets(records),changed=[];
 for(const k of Object.keys(old))if((built[k]?.count||0)<old[k].length)throw new Review('SHRINK_BLOCKED');
 for(const k of Object.keys(built)){if(!want.has(k)||(!old[k]&&manifest.hashes?.[k]))throw new Review('CLOUD_BUCKET_NOT_READ');if(!old[k]||(await smart.buildBuckets(old[k]))[k]?.hash!==built[k].hash)changed.push(k)}
 const counts={...manifest.counts},hashes={...manifest.hashes},contentHashes={},uploadId=randomUUID();
 for(const k of changed){counts[k]=built[k].count;hashes[k]=built[k].hash;contentHashes[k]=await smart.hashText(JSON.stringify(built[k].records));}
 const recordCount=Object.values(counts).reduce((a,b)=>a+Number(b),0);if(recordCount<Number(manifest.recordCount||0))throw new Review('SHRINK_BLOCKED');
 const result={fileName:name,module,kind:'snapshot',dateSource:'content',parsed:incoming.length+holds.length,contentHash,version:contentHash,notes:ok.filter(r=>r.flags).slice(0,8).map(r=>r.date+' '+containerCore.flags(r,'zh').join('、')),added:m.added,overwritten:m.overwritten,skipped:m.skipped,containers:ok.reduce((n,r)=>n+containerCore.count(r),0),uploaded:changed.reduce((n,k)=>n+built[k].count,0),recordCount,latestDate:latest(ok),held:held.slice(0,20),partial:held.length>0};
 if(dryRun)return {...result,dryRun:true,changedBuckets:changed.length};
 for(const k of changed)await call('smartBucket',{tool,uploadId,bucket:k,hash:built[k].hash,contentHash:contentHashes[k],count:built[k].count,records:built[k].records},true);
 if(changed.length)await call('smartCommit',{tool,uploadId,baseRevision:manifest.revision||'',hashes,counts,contentHashes,deleted:[],changedBuckets:changed,recordCount,allowShrink:false,meta:manifest.meta||{},summary:manifest.summary||{}},true);
 const after=await call('smartManifest',{tool});if(Number(after.recordCount)!==recordCount)throw new Review('POST_COMMIT_COUNT_MISMATCH');
 const back=await readAll(call,tool,after,new Set(changed));
 for(const k of changed)if(!back[k]||(await smart.buildBuckets(back[k]))[k]?.hash!==built[k].hash)throw new Review('POST_COMMIT_READBACK_CONTENT_MISMATCH');
 return {...result,revision:after.revision,verifiedCloud:true,verification:'cloud-readback-v2'};
}
const isSnapshotEntry=e=>SNAPSHOT_MODULES.has(reportFamily(e.fileName).split(':')[0]);
/* 裝箱、裁剪用布、胚布、換針：讀雲端 → 合併 → 只傳有變的區塊 → 讀回核對。同一種報表已存好更新的一份時，舊檔不寫。 */
async function importSnapshot(call,entry,all,{module,incoming,extra,contentHash,name,today,dryRun}){
 const shift=n=>{const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)},min=shift(-130);
 const last=latestOf(module,incoming,extra),days=module==='fabricdelivery'?[extra.asOf]:incoming.map(r=>r.date);
 for(const d of days)if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||d>today||d<min)throw new Review('DATE_OUTSIDE_SNAPSHOT_WINDOW');
 const family=reportFamily(name),at=e=>contentPolicy.receivedTimestamp(e.receivedAt)||0,stamp=at(entry);
 const newer=family&&!family.endsWith(':')?all.find(e=>{const r=e.importResult;return e.id!==entry.id&&r&&reportFamily(e.fileName)===family&&r.module===module&&r.verification==='cloud-readback-v2'&&!r.superseded&&at(e)>stamp&&(r.latestDate||'')>=last}):null;
 const manifest=await call('smartManifest',{tool:module});if(!manifest.exists)throw new Review('CLOUD_BASELINE_MISSING');
 const base={fileName:name,module,kind:'snapshot',dateSource:'content',parsed:incoming.length,contentHash,version:contentHash,latestDate:last};
 if(newer)return {...base,added:0,overwritten:0,skipped:incoming.length,uploaded:0,recordCount:Number(manifest.recordCount),revision:manifest.revision,superseded:true,supersededBy:newer.id,verifiedCloud:true,verification:'cloud-readback-v2',held:[],partial:false};
 const old=await readAll(call,module,manifest,new Set(bucketsNeeded(module,Object.keys(manifest.hashes||{}),incoming))),cloud=Object.values(old).flat();
 let m;try{m=mergeSnapshot(module,cloud,incoming,extra,manifest.meta||{},smart)}catch{throw new Review('MERGE_VALIDATION_FAILED')}
 const {records,added,overwritten,held,meta}=m;if(records.length<cloud.length)throw new Review('SHRINK_BLOCKED');
 const built=await smart.buildBuckets(records),was=await smart.buildBuckets(cloud),changed=[];
 for(const k of Object.keys(built)){if(!old[k]&&manifest.hashes?.[k])throw new Review('CLOUD_BUCKET_NOT_READ');if(!was[k]||was[k].hash!==built[k].hash)changed.push(k)}
 for(const k of Object.keys(old))if(old[k].length&&!built[k])throw new Review('SHRINK_BLOCKED');
 // 收到這份檔之後，雲端的胚布已經更新過（例如有人在頁面匯入更新的一份）→ 不用舊檔蓋掉
 if(changed.length&&module==='fabricdelivery'&&stamp&&cloud.some(r=>r.syncType==='greige'&&(Date.parse(r.updatedAt)||0)>stamp))throw new Review('CLOUD_NEWER_THAN_FILE');
 const counts={...manifest.counts},hashes={...manifest.hashes},contentHashes={},uploadId=randomUUID();
 for(const k of changed){counts[k]=built[k].count;hashes[k]=built[k].hash;contentHashes[k]=await smart.hashText(JSON.stringify(built[k].records));}
 const recordCount=Object.values(counts).reduce((a,b)=>a+Number(b),0);if(recordCount<Number(manifest.recordCount||0))throw new Review('SHRINK_BLOCKED');
 const result={...base,added,overwritten,skipped:Math.max(0,incoming.length-added-overwritten),uploaded:changed.reduce((n,k)=>n+built[k].count,0),recordCount,held:held.slice(0,20),partial:held.length>0};
 if(dryRun)return {...result,dryRun:true,changedBuckets:changed.length};
 for(const k of changed)await call('smartBucket',{tool:module,uploadId,bucket:k,hash:built[k].hash,contentHash:contentHashes[k],count:built[k].count,records:built[k].records},true);
 if(changed.length)await call('smartCommit',{tool:module,uploadId,baseRevision:manifest.revision||'',hashes,counts,contentHashes,deleted:[],changedBuckets:changed,recordCount,allowShrink:false,meta,summary:manifest.summary||{}},true);
 const after=await call('smartManifest',{tool:module});if(Number(after.recordCount)!==recordCount)throw new Review('POST_COMMIT_COUNT_MISMATCH');
 const back=await readAll(call,module,after,new Set(changed));
 for(const k of changed)if(!back[k]||(await smart.buildBuckets(back[k]))[k]?.hash!==built[k].hash)throw new Review('POST_COMMIT_READBACK_CONTENT_MISMATCH');
 return {...result,revision:after.revision,verifiedCloud:true,verification:'cloud-readback-v2'};
}
/* 讀雲端 → 合併 → 只傳有變的區塊 → 讀回核對。old＝讀過的區塊；records＝這些區塊合併後的全部資料列。 */
async function writeMerged(call,{tool,manifest,old,records,meta,deleted=[],rewrite=new Set(),dryRun}){
 const was=await smart.buildBuckets(Object.values(old).flat()),built=await smart.buildBuckets(records),changed=[];
 for(const k of Object.keys(built)){if(!old[k]&&manifest.hashes?.[k])throw new Review('CLOUD_BUCKET_NOT_READ');if(rewrite.has(k)||!was[k]||was[k].hash!==built[k].hash)changed.push(k)}
 for(const k of Object.keys(old))if(old[k].length&&!built[k]&&!deleted.includes(k))throw new Review('SHRINK_BLOCKED');
 const counts={...manifest.counts},hashes={...manifest.hashes},contentHashes={},uploadId=randomUUID();
 for(const k of deleted){delete counts[k];delete hashes[k]}
 for(const k of changed){counts[k]=built[k].count;hashes[k]=built[k].hash;contentHashes[k]=await smart.hashText(JSON.stringify(built[k].records));}
 const recordCount=Object.values(counts).reduce((a,b)=>a+Number(b),0);if(recordCount<Number(manifest.recordCount||0))throw new Review('SHRINK_BLOCKED');
 const out={recordCount,uploaded:changed.reduce((n,k)=>n+built[k].count,0)};
 if(dryRun)return {...out,dryRun:true,changedBuckets:changed.length};
 for(const k of changed)await call('smartBucket',{tool,uploadId,bucket:k,hash:built[k].hash,contentHash:contentHashes[k],count:built[k].count,records:built[k].records},true);
 if(changed.length||deleted.length)await call('smartCommit',{tool,uploadId,baseRevision:manifest.revision||'',hashes,counts,contentHashes,deleted,changedBuckets:changed,recordCount,allowShrink:false,meta,summary:meta.summary||manifest.summary||{}},true);
 const after=await call('smartManifest',{tool});if(Number(after.recordCount)!==recordCount)throw new Review('POST_COMMIT_COUNT_MISMATCH');
 const back=await readAll(call,tool,after,new Set(changed));
 for(const k of changed)if(!back[k]||(await smart.buildBuckets(back[k]))[k]?.hash!==built[k].hash)throw new Review('POST_COMMIT_READBACK_CONTENT_MISMATCH');
 return {...out,revision:after.revision,verifiedCloud:true,verification:'cloud-readback-v2'};
}
/* 雲端某一塊的檔不見了：版本紀錄裡有指紋完全相同的那一塊才補回，否則停下來 */
async function readWithVersions(call,tool,m,only){
 const out={},repaired=new Set();
 const todo=Object.keys(m.hashes||{}).filter(k=>only.has(k));let i=0;
 const next=async()=>{while(i<todo.length){const k=todo[i++];
  try{out[k]=(await readAll(call,tool,m,new Set([k])))[k]}
  catch(e){if(e.retryable)throw e;let hit=null;
   for(const v of m.meta?.versions||[]){const b=(await smart.buildBuckets(v.records||[]))[k];if(b&&b.hash===m.hashes[k]&&b.count===Number(m.counts[k])){hit=b.records;break}}
   if(!hit)throw new Review('CLOUD_BUCKET_MISSING');out[k]=hit;repaired.add(k)}
 }};
 await Promise.all([next(),next(),next(),next()]);
 return {old:out,repaired};
}
/* 每週未交訂單、月出貨、客戶統計、OBD（Paul 2027-01-02 同意全部自動匯入）。 */
async function importReport(call,entry,all,{module,incoming,extra,bytes,contentHash,name,today,dryRun}){
 const tool=toolOf(module),last=reportDateOf(module,incoming,extra),at=e=>contentPolicy.receivedTimestamp(e.receivedAt)||0,stamp=at(entry);
 if((module==='orders'||module==='custstats')&&(last>today||Date.parse(today)-Date.parse(last)>400*864e5))throw new Review('DATE_OUTSIDE_SNAPSHOT_WINDOW');
 const manifest=await call('smartManifest',{tool});if(!manifest.exists)throw new Review('CLOUD_BASELINE_MISSING');
 const meta0=manifest.meta||{},base={fileName:name,module,kind:'snapshot',dateSource:'content',parsed:incoming.length,contentHash,version:contentHash,latestDate:last};
 const family=reportFamily(name),whole=module==='monthship'||module==='custstats';
 const newer=whole&&((family&&all.find(e=>e.id!==entry.id&&e.status==='done'&&reportFamily(e.fileName)===family&&at(e)>stamp))||(module==='custstats'&&String(meta0.summaryData?.snapshotDate||'')>last?{id:'cloud:'+meta0.summaryData.snapshotDate}:null));
 if(newer)return {...base,added:0,overwritten:0,skipped:incoming.length,uploaded:0,recordCount:Number(manifest.recordCount),revision:manifest.revision,superseded:true,supersededBy:newer.id,verifiedCloud:true,verification:'cloud-readback-v2',held:[],partial:false};
 const keys=Object.keys(manifest.hashes||{}),{old,repaired}=await readWithVersions(call,tool,manifest,new Set(reportBuckets(module,keys,extra))),cloud=Object.values(old).flat();
 let m;try{m=mergeReport(module,cloud,incoming,extra,meta0,smart,{name,hash:contentHash,keys,bytes,received:entry.receivedAt})}catch(e){throw new Review(/^[A-Z_]+$/.test(e.message)?e.message:'MERGE_VALIDATION_FAILED')}
 if(m.records.length<cloud.length)throw new Review('SHRINK_BLOCKED');
 // 收到這份檔之後，有人在頁面匯入過更新的排程 → 不用舊檔蓋掉
 if(module==='monthship'&&(m.added||m.overwritten)&&stamp&&(Date.parse(meta0.savedAt)||0)>stamp)throw new Review('CLOUD_NEWER_THAN_FILE');
 const built=m.replace?await smart.buildBuckets(m.records):null,deleted=built?Object.keys(old).filter(k=>!built[k]):[];
 const w=await writeMerged(call,{tool,manifest,old,records:m.records,meta:m.meta,deleted,rewrite:repaired,dryRun});
 return {...base,added:m.added,overwritten:m.overwritten,skipped:Math.max(0,incoming.length-m.added-m.overwritten),...(m.stats||{}),...(repaired.size?{repairedBuckets:[...repaired]}:{}),...w,held:m.held.slice(0,20),partial:m.held.length>0};
}
/* 供應商發票、提單、裝箱單、色差表、驗貨報告：只收進參考區，不碰正式採購／入庫／庫存／QC。 */
async function importSupplierDoc(call,entry,{bytes,contentHash,name,dryRun}){
 const tool=toolOf('supdocs'),d=readSupplierDoc(entry,bytes,contentHash),manifest=await call('smartManifest',{tool});if(!manifest.exists)throw new Review('CLOUD_BASELINE_MISSING');
 const old=await readAll(call,tool,manifest),cloud=Object.values(old).flat(),r=SupDocs.applyDoc(cloud,d.key,clean(d.add),new Date().toISOString()),records=r?clean(r.records):cloud;
 // 發票讀到日期後，那一批會搬到正確月份；原區塊空了才移除，總筆數不會變少
 const built=await smart.buildBuckets(records),deleted=Object.keys(old).filter(k=>!built[k]);
 const w=await writeMerged(call,{tool,manifest,old,records,meta:manifest.meta||{},deleted,dryRun});
 const held=d.type==='invoice'&&!d.lines?[{style:d.key,date:'',reason:d.warn[0]||'發票品項待核'}]:[];
 return {fileName:name,module:'supdocs',kind:'supplier-'+d.type,dateSource:'content',parsed:1,contentHash,version:contentHash,latestDate:'',batch:d.key,lines:d.lines,added:r&&!r.old?1:0,overwritten:r&&r.old?1:0,skipped:r?0:1,...w,held,partial:held.length>0};
}
export async function importEntry(call,entry,all,{today,dryRun=false,writableModules=null}={}){
 const routes=await call('inboxRoutes');const name=String(entry.fileName||'');
 if(!Array.isArray(routes.routes))throw Error('INBOX_ROUTES_SCHEMA_MISMATCH');
 const archive=archiveRules(routes.routes),byName=archiveHit(archive,name,entry.subject);
 if(entry.module===ARCHIVE_MODULE||byName)throw new Skip('ARCHIVE_ONLY',byName?.label);
 const f=await call('inboxFile',{id:entry.id});const bytes=Buffer.from(f.base64||'','base64');if(!bytes.length)throw new Review('EMPTY_ATTACHMENT');const contentHash=hash(bytes);
 if(entry.contentHash&&entry.contentHash.toLowerCase()!==contentHash)throw new Review('CONTENT_HASH_MISMATCH');
 if(archive.length){const byContent=archiveHit(archive,docText(bytes));if(byContent)throw new Skip('ARCHIVE_ONLY',byContent.label);}
 const verified=all.find(e=>e.id!==entry.id&&e.status==='done'&&e.contentHash===contentHash&&e.importResult?.verification==='cloud-readback-v2'&&e.importResult?.verifiedCloud===true);
 if(verified){const previous=verified.importResult,m=await call('smartManifest',{tool:toolOf(previous.module)});if(!m.exists||Number(m.recordCount)<Number(previous.recordCount))throw new Review('VERIFIED_CLOUD_BASELINE_MISSING');return {fileName:name,module:previous.module,kind:previous.kind,contentHash,version:contentHash,revision:m.revision,verifiedCloud:true,verification:'cloud-hash-duplicate-v1',duplicateOf:verified.id,partial:false,added:0,overwritten:0,skipped:previous.parsed||0,parsed:previous.parsed||0,recordCount:m.recordCount,uploaded:0,duplicate:true};}
 if(supplierKey(entry)&&(dryRun||!writableModules||writableModules.has('supdocs')))return importSupplierDoc(call,entry,{bytes,contentHash,name,dryRun});
 // An old queue status is not proof of cloud import. Even known hashes are parsed
 // and compared with the actual cloud buckets before completion or zero-upload.
 let parsed;try{parsed=await parseBounded('auto',bytes,'content.xlsx',{receivedAt:entry.receivedAt,sourceName:name,detailed:true})}catch(e){throw new Review(/^[A-Z_]+$/.test(e.message)?e.message:'PARSE_FAILED')}
 const {module,kind,dateSource,sourceAccounting,rows:incoming}=parsed;
 // A monthly lay-detail workbook is only a preview until it can use native cutdetail identities.
 // Never publish its Qty to the cutting production-piece module.
 if(!dryRun&&sourceAccounting?.format==='vrt-cutting-date-tabs-v1')throw new Review('CUTDETAIL_NATIVE_ROUTE_PENDING');
 if(!PLAN_MODULES.has(module)&&!SNAPSHOT_MODULES.has(module)&&!REPORT_MODULES.has(module)&&!routes.routes.some(r=>r.module===module))throw new Review('CONTENT_ROUTE_NOT_REGISTERED');
 // Paul 2026-12-21: only the daily modules (sewing, cutting, QC) are opened for production writes; others stay review-only.
 if(!dryRun&&writableModules&&!writableModules.has(module))throw new Review('MODULE_NOT_ENABLED_YET');
 if(module==='prodplan')return importProdPlan(call,entry,all,{incoming,notes:parsed.notes||[],contentHash,name,today,dryRun});
 if(module==='containers')return importContainers(call,entry,{incoming,holds:parsed.holds||[],contentHash,name,today,dryRun});
 if(PLAN_MODULES.has(module))return importPlan(call,entry,all,{module,kind,incoming,holds:parsed.holds||[],notes:parsed.notes||[],contentHash,name,today,dryRun});
 if(SNAPSHOT_MODULES.has(module))return importSnapshot(call,entry,all,{module,incoming,extra:parsed.extra||{},contentHash,name,today,dryRun});
 if(REPORT_MODULES.has(module))return importReport(call,entry,all,{module,incoming,extra:parsed.extra||{},bytes,contentHash,name,today,dryRun});
 guardRows(incoming,today);
 const manifest=await call('smartManifest',{tool:module});if(!manifest.exists&&manifest.legacy)throw new Review('LEGACY_BASELINE_NEEDS_RECONCILIATION');
 const initial=await smart.buildBuckets(incoming),keys=Object.keys(initial),oldBuckets={},cloud=[];
 for(const key of keys){if(!manifest.hashes?.[key])continue;const b=await call('smartBucket',{tool:module,bucket:key,hash:manifest.hashes[key]});const rows=b.records;if(!Array.isArray(rows)||rows.length!==Number(manifest.counts[key]))throw new Review('CLOUD_BUCKET_COUNT_MISMATCH');oldBuckets[key]=rows;cloud.push(...rows)}
 if(sourceAccounting?.format==='vrt-cutting-date-tabs-v1'){
  const incomingDays=new Set(incoming.map(businessDate));
  if(cloud.some(r=>incomingDays.has(businessDate(r))&&r.sourceFormat!==sourceAccounting.format))throw new Review('CUTTING_CLOUD_IDENTITY_REVIEW');
 }
 let merged;try{merged=clean(mergeFile(module,cloud,incoming))}catch{throw new Review('MERGE_VALIDATION_FAILED')}const built=await smart.buildBuckets(merged),changed=[];
 const oldMap=new Map(cloud.map(r=>[contentPolicy.rowKey(module,r),r]));let added=0,overwritten=0,skipped=0;
 for(const r of merged){const old=oldMap.get(contentPolicy.rowKey(module,r));if(!old)added++;else if(contentPolicy.comparable(old)!==contentPolicy.comparable(r))overwritten++;}
 skipped=Math.max(0,incoming.length-added-overwritten);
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
 if(dryRun)return {module,sourceAccounting,parsed:incoming.length,added,overwritten,skipped,changedBuckets:changed.length,recordCount,latestDate:latest(incoming),dryRun:true,uploaded:0,held:[],partial:false};
 for(const k of changed){const b=built[k];await call('smartBucket',{tool:module,uploadId,bucket:k,hash:b.hash,contentHash:contentHashes[k],count:b.count,records:b.records},true)}
 if(changed.length)await call('smartCommit',{tool:module,uploadId,baseRevision:manifest.revision||'',hashes,counts,contentHashes,deleted:[],changedBuckets:changed,recordCount,allowShrink:false,meta:manifest.meta||{},summary:manifest.summary||{}},true);
 const after=await call('smartManifest',{tool:module});
 if(Number(after.recordCount)!==recordCount)throw new Review('POST_COMMIT_COUNT_MISMATCH');
 for(const k of keys){if(Number(after.counts?.[k]||0)!==Number(counts[k]||0))throw new Review('POST_COMMIT_BUCKET_COUNT_MISMATCH');if(changed.includes(k)&&after.hashes?.[k]!==hashes[k])throw new Review('POST_COMMIT_HASH_MISMATCH');const read=await call('smartBucket',{tool:module,bucket:k,hash:after.hashes[k]});const expected=built[k]?.records||oldBuckets[k]||[];if(!Array.isArray(read.records)||read.records.length!==expected.length)throw new Review('POST_COMMIT_READBACK_COUNT_MISMATCH');if(smart.stable(await smart.buildBuckets(read.records))!==smart.stable(await smart.buildBuckets(expected)))throw new Review('POST_COMMIT_READBACK_CONTENT_MISMATCH');if(latest(read.records)!==latest(expected))throw new Review('POST_COMMIT_DATE_MISMATCH');}
 return {fileName:name,module,kind,dateSource,sourceAccounting,parsed:incoming.length,added,overwritten,skipped,uploaded:changed.reduce((n,k)=>n+built[k].count,0),recordCount,latestDate:latest(incoming),revision:after.revision,version:contentHash,contentHash,verifiedCloud:true,verification:'cloud-readback-v2',held:[],partial:false};
}
export async function runQueue(call,{today,dryRun=false,writableModules=null,delay=ms=>new Promise(r=>setTimeout(r,ms)),notify=async()=>{throw Error('NOTIFIER_MISSING')},record=()=>{},replayIds=[]}={}){
 const response=await call('inboxList',{status:'all',limit:2000});if(!Array.isArray(response.rows))throw Error('INBOX_LIST_SCHEMA_MISMATCH');const all=response.rows;
 // Never silently miss entries if the backend truncates the queue.
 if(Number(response.total)>all.length)throw Error('QUEUE_TRUNCATED');
 const results=[];
 // 12/26：以前「格式還沒開放」而停在待確認的裁剪計畫／樣品檔，開放後自動補匯一次（處理後備註會變，不會重複）
 const opened=m=>!writableModules||writableModules.has(m);
 // 供應商文件、客戶統計以前被當成別種表而讀不到，也補匯一次
 const misread=e=>supplierKey(e)?opened('supdocs')&&/待人工:(NEW_FORMAT_REQUIRES_APPROVAL|CONTENT_ROUTE_NOT_REGISTERED|PARSE_FAILED|PARSE_ZERO_ROWS|PARSE_UNRECOGNIZED|MODULE_NOT_ENABLED_YET)$/.test(e.note||''):reportFamily(e.fileName)==='custstats:all'&&opened('custstats')&&/待人工:PARSE_ZERO_ROWS$/.test(e.note||'');
 const reopen=e=>e.status==='review'&&e.driveId&&misread(e)||e.status==='review'&&e.driveId&&planEntry(e)&&(!writableModules||writableModules.has(reportFamily(e.fileName).split(':')[0]))&&/SNAPSHOT_HISTORY_ADAPTER_PENDING|MODULE_NOT_ENABLED_YET|NEW_FORMAT_REQUIRES_APPROVAL|CONTENT_ROUTE_NOT_REGISTERED|CUTTING_DATE_TABS_REQUIRES_REVIEW|CUTDETAIL_NATIVE_ROUTE_PENDING/.test(e.note||'');
 const wanted=new Set(replayIds);if([...wanted].some(id=>!all.some(e=>e.id===id)))throw Error('REPLAY_ID_NOT_FOUND');
 const pending=all.slice().reverse().filter(e=>e.status==='pending'||reopen(e)||(wanted.has(e.id)&&e.status==='done'&&e.importResult?.verification!=='cloud-readback-v2'&&!e.importResult?.verifiedCloud)).sort((a,b)=>(contentPolicy.receivedTimestamp(a.receivedAt)||0)-(contentPolicy.receivedTimestamp(b.receivedAt)||0));
 // 每天寄的是整個月的累計檔：從最新一份開始，存好後舊的算已包含，不重複寫
 const at=e=>contentPolicy.receivedTimestamp(e.receivedAt)||0,queue=pending.filter(e=>!isSnapshotEntry(e)).concat(pending.filter(isSnapshotEntry).sort((a,b)=>at(b)-at(a)));
 for(const entry of queue){
  if(wanted.has(entry.id)&&!dryRun&&entry.status==='done')await call('inboxDone',{id:entry.id,status:'pending',by:'headless-v1',note:'REPLAY_REQUIRES_CLOUD_VERIFICATION'},true);
  let result;for(let attempt=1;attempt<=3;attempt++){
   try{result=await importEntry(call,entry,all,{today,dryRun,writableModules});
    if(result.partial&&(PLAN_MODULES.has(result.module)||SNAPSHOT_MODULES.has(result.module)||REPORT_MODULES.has(result.module)||result.module==='supdocs')){if(!dryRun&&SNAPSHOT_MODULES.has(result.module))entry.importResult=result;if(!dryRun)await call('inboxDone',{id:entry.id,status:'review',module:result.module,by:'headless-v1',note:('已匯入 '+(!PLAN_MODULES.has(result.module)?result.added+result.overwritten:result.parsed-result.held.length)+' 筆；待核對：'+result.held.map(h=>[h.style,h.date,h.reason].filter(Boolean).join(' ')).join('、')).slice(0,290),importResult:result},true);record({status:dryRun?'preview':'partial',attempt,...result});break}
    if(!dryRun){await call('inboxDone',{id:entry.id,status:'done',module:result.module,by:'headless-v1',note:JSON.stringify(result),importResult:result},true);entry.status='done';entry.contentHash=result.contentHash;entry.importResult=result;}record({status:dryRun?'preview':'done',attempt,...result});break}
   catch(e){if(e instanceof Skip){const receipt={fileName:entry.fileName,contentHash:entry.contentHash||null,classification:ARCHIVE_MODULE,added:0,overwritten:0,skipped:0,version:entry.contentHash||null,status:'skipped',reason:e.message};if(!dryRun)await call('inboxDone',{id:entry.id,status:'skipped',module:ARCHIVE_MODULE,by:'headless-v1',note:'只存檔不匯入 archived only'+(e.label?'：'+e.label.slice(0,200):''),importResult:receipt},true);record(receipt);result={status:'skipped'};break}
    if(e instanceof Review){const receipt={fileName:entry.fileName,contentHash:entry.contentHash||null,classification:null,added:0,overwritten:0,skipped:0,version:entry.contentHash||null,status:'review',reason:e.message};if(!dryRun)await call('inboxDone',{id:entry.id,status:'review',by:'headless-v1',note:(e.message.startsWith('NEW_FORMAT')?'新格式・待人工:':'待人工:')+e.message,importResult:receipt},true);record(receipt);result={status:'review'};break}
    record({status:'retry',attempt,retryable:!!e.retryable});if(!e.retryable)throw e;if(attempt<3){await delay(600000);continue}
    if(!dryRun){await call('inboxDone',{id:entry.id,status:'error',by:'headless-v1',note:'HEADLESS_FAILED_'+attempt},true);await notify({attempts:attempt,reason:e.message});}record({status:'failed',attempts:attempt});result={status:'failed'};break;
   }
  }results.push(result);
 }return results;
}
export function summarizeReceipts(logs,{dryRun=false}={}){
 const summary={dryRun,completedFiles:0,previewFiles:0,reviewFiles:0,skippedFiles:0,failedFiles:0,latestImportedDates:{},modules:{}};
 for(const row of logs){
  if(row.status==='review'){summary.reviewFiles++;continue}
  if(row.status==='skipped'){summary.skippedFiles++;continue}
  if(row.status==='failed'){summary.failedFiles++;continue}
  if(row.status!=='done'&&row.status!=='preview'&&row.status!=='partial')continue;
  if(row.status==='partial')summary.reviewFiles++;
  if(row.status==='done')summary.completedFiles++;else if(row.status==='preview')summary.previewFiles++;
  const m=summary.modules[row.module]??={added:0,overwritten:0,skipped:0,bucketRowsRewritten:0,latestSourceDate:null};
  m.added+=Number(row.added)||0;m.overwritten+=Number(row.overwritten)||0;m.skipped+=Number(row.skipped)||0;m.bucketRowsRewritten+=Number(row.uploaded)||0;
  if(row.latestDate&&(!m.latestSourceDate||row.latestDate>m.latestSourceDate))m.latestSourceDate=row.latestDate;
  if(row.status==='done'&&row.verifiedCloud===true&&row.latestDate&&(!summary.latestImportedDates[row.module]||row.latestDate>summary.latestImportedDates[row.module]))summary.latestImportedDates[row.module]=row.latestDate;
 }
 return summary;
}
async function main(){
 const dryRun=process.argv.includes('--dry-run'),url=process.env.VRT_GAS_URL,key=process.env.VRT_INBOX_WRITER_KEY;if(!url)throw Error('VRT_GAS_URL_MISSING');if(!dryRun&&!key)throw Error('WRITE_KEY_MISSING');
 const policy=JSON.parse(fs.readFileSync(new URL('./inbox-content-policy.json',import.meta.url),'utf8'));
 // accepted = all routed modules; daily-modules-only = policy.daily.modules only (others become review MODULE_NOT_ENABLED_YET)
 const writableModules=policy.status==='accepted'?null:policy.status==='daily-modules-only'&&Array.isArray(policy.daily?.modules)&&policy.daily.modules.length?new Set(policy.daily.modules.concat(policy.approvedPlans?.modules||[],policy.approvedSnapshots?.modules||[],policy.approvedReports?.modules||[])):undefined;
 if(!dryRun&&writableModules===undefined)throw Error('CONTENT_POLICY_ADAPTERS_INCOMPLETE');
 if(onBreak()){console.log('SKIP_FACTORY_BREAK');return;}
 if(!dryRun)await maintainCollector();
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());
 if(!collectionDay(today)){console.log('SKIP_NON_WORKING_DAY');return;}
 const call=makeClient(url,key),logs=[];const record=e=>{logs.push({at:new Date().toISOString(),...e});console.log(JSON.stringify({status:e.status,module:e.module,attempt:e.attempt,reason:e.reason}));};
 let replayIds=[];if(!dryRun){const setup=await call('inboxHeadlessStatus',{},true);if(setup.status?.version!==1||setup.status.gmailTriggers!==1||setup.status.telegramTriggers!==1||!setup.status.writerKeyConfigured||!setup.status.notifyConfigured)throw Error('HEADLESS_INTAKE_SETUP_INCOMPLETE');replayIds=setup.status.replayIds||[];}
 const notify=async e=>call('inboxHeadlessNotify',{attempts:e.attempts,reason:e.reason},true);
 const previewDelay=ms=>new Promise(resolve=>setTimeout(resolve,Math.min(ms,3000)));
 const results=await runQueue(call,{today,dryRun,writableModules:writableModules||null,record,notify,replayIds,...(dryRun?{delay:previewDelay}:{})});
 const summary=summarizeReceipts(logs,{dryRun});console.log(JSON.stringify({summary}));
 if(process.env.VRT_HEADLESS_RECEIPT)fs.writeFileSync(process.env.VRT_HEADLESS_RECEIPT,JSON.stringify({checkedAt:new Date().toISOString(),summary,logs},null,2));
 if(results.some(r=>r?.status==='failed'))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
