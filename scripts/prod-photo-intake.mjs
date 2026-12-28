/* Photo-only intake for the existing single authorized Windows writer.
 * Inventory is read-only. Every source byte hash and exact current item code
 * must match; staged originals precede index commit, no shrink or deletion.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {createHash,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const sha=b=>createHash('sha256').update(b).digest('hex'), hash=b=>sha(b).slice(0,24);
const norm=x=>String(x??'').replace(/[\u200b\ufeff]/g,'').replace(/\s+/g,' ').trim().toUpperCase();
const here=fileURLToPath(new URL('.',import.meta.url));
const title=n=>String(n||'');
export function photoCandidate(name){
 const n=title(name);if(!/\.xlsx?$/i.test(n)||/missing|need.?photo|待補|缺照片/i.test(n))return '';
 if(!/pic(?:ture)?s?|photo|照片|圖片/i.test(n))return '';
 if(/access?ory|accessor|acessory|acc[ _-]?pic|\btrim\b|輔料|副料/i.test(n))return 'accessory';
 if(/fabric|布料/i.test(n))return 'fabric';
 if(/style|款式|款號/i.test(n))return 'style';
 return '';
}
const PY=['python','python3','py'];
function python(mode,args=[],input){
 for(const exe of PY){
  const r=spawnSync(exe,[...(exe==='py'?['-3']:[]),path.join(here,'prod-photo-prepare.py'),mode,...args],{input,encoding:'utf8',timeout:180000,maxBuffer:128*1024*1024,windowsHide:true});
  if(r.error?.code==='ENOENT')continue;
  if(r.error||r.status!==0)throw Error('PHOTO_DECODER_REVIEW');
  try{return JSON.parse(r.stdout)}catch{throw Error('PHOTO_DECODER_RESULT_INVALID')}
 }
 throw Error('PHOTO_DECODER_UNAVAILABLE');
}
export function parsePhoto(bytes,name){
 if(bytes.length===0||bytes.length>25*1048576)throw Error('PHOTO_SOURCE_SIZE_LIMIT');
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'vrt-photo-'));
 try{
  if(bytes[0]===0x50&&bytes[1]===0x4b){
   const f=path.join(temp,'source.xlsx');fs.writeFileSync(f,bytes);return python('xlsx',[f]);
  }
  if(bytes.subarray(0,8).toString('hex')!=='d0cf11e0a1b11ae1')throw Error('PHOTO_WORKBOOK_FORMAT');
  const ctx=vm.createContext({Uint8Array,ArrayBuffer,TextDecoder,TextEncoder,DataView,console:{log(){},warn(){},error(){}}});
  ctx.window=ctx;ctx.globalThis=ctx;ctx.self=ctx;
  vm.runInContext(fs.readFileSync(path.join(here,'../vendor/xlsx.full.min.js'),'utf8'),ctx);
  const code=fs.readFileSync(path.join(here,'../vrt-photo-import-v1.js'),'utf8');
  // Reuse the same BIFF anchor parser proven on the photo page.
  const legacy=code.slice(code.indexOf('function legacyPictures('),code.indexOf('async function readLegacyXls('));
  if(!legacy.startsWith('function legacyPictures('))throw Error('PHOTO_LEGACY_ADAPTER_MISSING');
  vm.runInContext(legacy,ctx);
  ctx.input=Uint8Array.from(bytes);
  const raw=vm.runInContext(`(()=>{const c=XLSX.CFB.read(input,{type:'array'}),e=XLSX.CFB.find(c,'Workbook')||XLSX.CFB.find(c,'Book');if(!e?.content)throw Error('BIFF_FORMAT');const wb=XLSX.read(input,{type:'array'});return {scan:legacyPictures(new Uint8Array(e.content)),sheets:wb.SheetNames.map(n=>XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:'',raw:false,range:0,blankrows:true}))}})()`,ctx,{timeout:120000});
  const held=raw.scan.unsupported?['UNSUPPORTED_DRAWINGS']:[],items=[],included=new Set(),schemas=new Set();let table=false;
  for(const im of raw.scan.pictures){
   const rows=raw.sheets[im.sheet];if(!rows){held.push('UNMATCHED_SHEET');continue}
   const headers=[];
   for(let r=0;r<Math.min(25,im.row);r++){
    const a=(rows[r]||[]).map(norm),c=[],p=[],n=[],st=[];
    a.forEach((x,i)=>{if(/ITEM\s*CODE|MATERIAL\s*CODE|料號|物料編碼/.test(x))c.push(i);if(/STYLE\s*(?:#|NO\.?|NUMBER|CODE)|款號|款式編號/.test(x))st.push(i);if(/PHOTO|PICTURE|IMAGE|照片|圖片/.test(x))p.push(i);if(/DESCRIPTION|ITEM\s*NAME|品名|名稱/.test(x))n.push(i)});
    if(c.length+st.length===1&&p.length===1&&(c[0]??st[0])!==p[0])headers.push({c:c[0]??st[0],p:p[0],n:n[0],schema:st.length?'style':'material'});
   }
   const h=headers.at(-1);if(!h){held.push('NO_EXPLICIT_PHOTO_HEADER');continue}
   table=true;included.add(im.sheet);schemas.add(h.schema);
   if(im.col!==h.p){held.push('AMBIGUOUS_PHOTO_COLUMN');continue}
   const row=rows[im.row]||[],key=norm(row[h.c]);if(!key){held.push('MISSING_ITEM_CODE');continue}
   const f=path.join(temp,items.length+'.img');fs.writeFileSync(f,Buffer.from(im.bytes));items.push({key,name:String(row[h.n]||key),row:im.row+1,path:f});
  }
  const mixed=raw.sheets.some((s,i)=>!included.has(i)&&s.length>3&&s.some(r=>r.length>2));
  const prepared=python('images',[],JSON.stringify(items));
  return {...prepared,held,mixed,table,extracted:raw.scan.pictures.length,schema:schemas.size===1?[...schemas][0]:'ambiguous'};
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
}
function localSource(dir,e){
 const cacheRoot=path.join(dir,'data','photo-source-cache');
 for(const ext of ['.xlsx','.xls']){try{if(!fs.existsSync(cacheRoot))break;const f=path.join(cacheRoot,e.contentHash+ext);if(!fs.existsSync(f))continue;const safe=fs.realpathSync(f),base=fs.realpathSync(cacheRoot)+path.sep;if(!safe.startsWith(base)||fs.statSync(safe).size>25*1048576)continue;const b=fs.readFileSync(safe);if(sha(b)===e.contentHash)return b;}catch{}}
 const ledger=path.join(dir,'data','ledger.json'),root=path.join(dir,'data','attachments');
 if(!fs.existsSync(ledger)||!fs.existsSync(root))return null;
 try{const base=fs.realpathSync(root)+path.sep,rows=JSON.parse(fs.readFileSync(ledger,'utf8').replace(/^\uFEFF/,''));
  for(const r of [].concat(rows)){if(!r?.localPath||String(r.sha256).toLowerCase()!==e.contentHash)continue;
   const f=fs.realpathSync(r.localPath);if(!f.startsWith(base)||fs.statSync(f).size>25*1048576)continue;
   const b=fs.readFileSync(f);if(sha(b)===e.contentHash)return b;}
 }catch{}return null;
}
async function bucket(call,tool,m,k){
 if(!m.hashes[k])throw Error('PHOTO_BUCKET_MISSING');
 const b=await call('smartBucket',{tool,bucket:k,hash:m.hashes[k]});
 if(!Array.isArray(b.records)||b.records.length!==Number(m.counts[k]))throw Error('PHOTO_BUCKET_READBACK_FAILED');
 return b.records;
}
async function manifest(call,tool){
 const m=await call('smartManifest',{tool});if(!m.exists||!m.revision||!m.hashes||!m.counts)throw Error('PHOTO_MANIFEST_UNAVAILABLE');return m
}
const keyFor=(domain,k)=>domain==='style'?norm(k).replace(/\.0+$/,''):norm(k);
const masterTool=domain=>domain==='style'?'smv':'fabricstock';
async function masters(call,domain){
 if(domain==='style'){
  const t='smv',m=await manifest(call,t),keys=new Set();
  for(const k of Object.keys(m.hashes).filter(k=>/^p:ie_(styles|updates)(?:_[0-9]+)?$/.test(k))){
   for(const r of await bucket(call,t,m,k)){const v=r._vrtValue;if(!r.deleted&&!v?.deleted&&v?.style)keys.add(keyFor(domain,v.style));}
  }
  if((await manifest(call,t)).revision!==m.revision)throw Error('PHOTO_MASTER_CHANGED');
  return {revision:m.revision,keys,tool:t};
 }
 const t='fabricstock',m=await manifest(call,t),rows=[];
 // The latest applicable snapshot may be older than the latest fabric
 // month. Read newest month first and stop at a verified matching month;
 // fallback to all buckets if an unfamiliar storage layout is detected.
 const keys=Object.keys(m.hashes),monthly=keys.every(k=>/^m:\d{4}-\d{2}$/.test(k));
 const ordered=[...keys].sort().reverse();
 for(const k of ordered){
  const b=await bucket(call,t,m,k);
  for(const r of b){const v=r._vrtValue||r;if(!r.deleted&&!v.deleted&&v.stockType===(domain==='accessory'?'accessory':'current')&&v.itemCode&&v.snapshotDate)rows.push(v)}
  if(monthly&&rows.some(v=>String(v.snapshotDate).startsWith(k.slice(2))))break;
 }
 if((await manifest(call,t)).revision!==m.revision)throw Error('PHOTO_MASTER_CHANGED');
 const last=rows.map(r=>r.snapshotDate).sort().at(-1);if(!last)throw Error('PHOTO_MASTER_EMPTY');
 return {revision:m.revision,keys:new Set(rows.filter(r=>r.snapshotDate===last).map(r=>norm(r.itemCode))),tool:t};
}
function stable(v){if(v==null)return 'null';if(typeof v==='object'){if(Array.isArray(v))return '['+v.map(stable).join(',')+']';return '{'+Object.keys(v).sort().filter(k=>!/^_smart/.test(k)&&!/^(updatedAt|createdAt|savedAt|timestamp|cloudUpdatedAt|lastCloudUpdatedAt|lastSync|lastSyncAt|syncedAt|syncAt|generatedAt|modifiedAt)$/i.test(k)).map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}'}return JSON.stringify(v)}
const sort=rs=>[...rs].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
function fnv(s){let h=2166136261>>>0;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return ('00000000'+(h>>>0).toString(16)).slice(-8)}
const distance=(a,b)=>/^[01]{64}$/.test(a.ah||'')&&/^[01]{64}$/.test(b.ah||'')?[...a.ah].filter((c,i)=>c!==b.ah[i]).length:65;
const tool='item_photos';
async function original(call,m,h){
 const rows=await bucket(call,tool,m,'img_'+h);
 const r=rows.find(r=>r.hash===h&&r.kind==='img'&&r.data);if(!r||hash(r.data)!==h)throw Error('PHOTO_ORIGINAL_UNVERIFIED');return r.data;
}
export async function importPhoto(call,{domain,parsed,master,name,today,dryRun=false}){
 const out={added:0,skipped:0,held:[...parsed.held],parsed:parsed.extracted,mixed:parsed.mixed};
 const idx='idx_'+domain;if(!parsed.table||!parsed.items.length)throw Error('PHOTO_TABLE_UNVERIFIED');
 if(parsed.schema&&parsed.schema!==(domain==='style'?'style':'material'))throw Error('PHOTO_SCHEMA_DOMAIN_MISMATCH');
 if(parsed.extracted!==parsed.items.length&&!out.held.length)throw Error('PHOTO_EXTRACTION_COUNT_MISMATCH');
 let m=await manifest(call,tool),old=await bucket(call,tool,m,idx);
 for(let i=0;i<parsed.items.length;i+=6){
  const fresh=await manifest(call,tool);if(fresh.revision!==m.revision)throw Error('PHOTO_BASELINE_CHANGED');
  const next=[...old],images=new Map(),verify=[];
  if(old.some(r=>r.domain!==domain||!r.id)||new Set(old.map(r=>r.id)).size!==old.length)throw Error('PHOTO_INDEX_SCHEMA');
  for(const p of parsed.items.slice(i,i+6)){
   const k=keyFor(domain,p.key),h=hash(p.data);
   if(domain!=='style'&&!master.keys.has(k)){out.held.push({key:k,row:p.row,reason:'NO_CURRENT_MASTER'});continue}
   const same=next.filter(r=>keyFor(domain,r.itemKey)===k&&r.slot==='ref'&&!r.retired);
   const exact=same.find(r=>r.hash===h);
   if(exact){if(images.has(h)||await original(call,m,h)===p.data){out.skipped++;continue}throw Error('PHOTO_EXACT_MISMATCH')}
   // Different JPEG encoders can produce different hashes even for
   // identical pixels. Compare verified originals for every same-code
   // image of matching size; a perceptual hash is only a priority hint.
   const possible=same.filter(r=>domain==='style'?r.w>0&&r.h>0&&Math.abs((r.w/r.h)/(p.w/p.h)-1)<=.015:Math.abs(r.w-p.w)<=1&&Math.abs(r.h-p.h)<=1).sort((a,b)=>distance(a,p)-distance(b,p));
   let sameImage=false;
   for(const candidate of possible){
    const oldData=images.get(candidate.hash)?.data||await original(call,m,candidate.hash);
    if(python('compare',[],JSON.stringify({a:p.data,b:oldData,style:domain==='style'})).match){sameImage=true;break}
   }
   if(sameImage){out.skipped++;continue}
   // Existing code with genuinely different/uncertain photo stays review;
   // no duplicate, replacement, or retirement without explicit review.
   if(same.length){out.held.push({key:k,row:p.row,reason:'EXISTING_PHOTO_DIFFERENT_REVIEW'});continue}
   // An existing verified style image is duplicate evidence even for an old
   // style without an IE master. New photos still need an exact IE style.
   if(!master.keys.has(k)){out.held.push({key:k,row:p.row,reason:'NO_CURRENT_MASTER'});continue}
   const rec={id:'ix_'+h.slice(0,16)+'_'+fnv(domain+'|'+k+'|ref|'+today.slice(0,7)),kind:'idx',domain,itemKey:k,itemName:String(p.name||k).slice(0,120),slot:'ref',month:today.slice(0,7),caption:'',hash:h,ah:p.ah,thumb:p.thumb,w:p.w,h:p.h,bytes:p.bytes,file:name.slice(0,120),at:new Date().toISOString(),by:'headless-v1',retired:false,stage:domain==='style'&&p.sk?'sketch':'photo',_smartBucket:idx};
   if(next.some(r=>r.id===rec.id))throw Error('PHOTO_ID_COLLISION');
   if(m.hashes['img_'+h]){if(await original(call,m,h)!==p.data)throw Error('PHOTO_HASH_COLLISION')}
   else images.set(h,{hash:h,id:'im_'+h,kind:'img',data:p.data,_smartBucket:'img_'+h});
   next.push(rec);verify.push(rec);
  }
  if(!verify.length)continue;
  if(dryRun){out.added+=verify.length;continue}
  if((await manifest(call,master.tool||masterTool(domain))).revision!==master.revision)throw Error('PHOTO_MASTER_CHANGED');
  const payload=Object.fromEntries([...images].map(([h,r])=>['img_'+h,[r]]));payload[idx]=sort(next);
  const hashes={...m.hashes},counts={...m.counts},contentHashes={},changedBuckets=Object.keys(payload),uploadId=randomUUID();
  for(const [k,rows] of Object.entries(payload)){
   if(rows.length<Number(m.counts[k]||0))throw Error('PHOTO_SHRINK_BLOCKED');
   hashes[k]=hash(stable(sort(rows)));counts[k]=rows.length;contentHashes[k]=hash(JSON.stringify(rows));
   await call('smartBucket',{tool,uploadId,bucket:k,hash:hashes[k],contentHash:contentHashes[k],count:counts[k],records:rows},true);
  }
  await call('smartCommit',{tool,uploadId,baseRevision:m.revision,hashes,counts,contentHashes,deleted:[],changedBuckets,recordCount:Object.values(counts).reduce((a,b)=>a+Number(b),0),allowShrink:false,meta:m.meta||{},summary:{...m.summary,photos:Object.keys(hashes).filter(k=>/^img_/.test(k)).length}},true);
  const after=await manifest(call,tool),back=await bucket(call,tool,after,idx),map=new Map(back.map(r=>[r.id,r]));
  if(next.some(r=>stable(r)!==stable(map.get(r.id))))throw Error('PHOTO_INDEX_READBACK_FAILED');
  for(const r of verify){await original(call,after,r.hash);out.added++}
  m=after;old=back;
 }
 if((await manifest(call,tool)).revision!==m.revision)throw Error('PHOTO_BASELINE_CHANGED');
 return out;
}
export async function runPhotoQueue(call,{dir,today,log=()=>{},dryRun=false}){
 const q=await call('inboxList',{status:'all',includeUnrouted:true,limit:2000});
 if(!Array.isArray(q.rows)||Number(q.total)>q.rows.length)throw Error('PHOTO_QUEUE_TRUNCATED');
 const entries=q.rows.filter(e=>photoCandidate(e.fileName)&&['pending','error','review'].includes(e.status));
 const stats={done:0,review:0,added:0,skipped:0,bypassed:0};let attempted=0;const cache=new Map();
 for(const e of entries.sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending'))){
  if(attempted>=3)break;
  const domain=photoCandidate(e.fileName);let result;
  // Review source once per unchanged master revision. A new master revision
  // or explicit pending retry reopens it; failed transport can be retried.
  try{
   if(!/^[0-9a-f]{64}$/.test(e.contentHash||''))throw Error('PHOTO_SOURCE_HASH_MISSING');
   const masterRevision=(await manifest(call,masterTool(domain))).revision,photoRevision=(await manifest(call,tool)).revision;
   if(e.status==='review'&&e.importResult?.photoIntakeVersion===2&&e.importResult?.masterRevision===masterRevision&&e.importResult?.photoRevision===photoRevision){stats.bypassed++;continue}
   attempted++;
   if(!cache.has(domain)||cache.get(domain).revision!==masterRevision)cache.set(domain,await masters(call,domain));
   const master=cache.get(domain);
   const bytes=localSource(dir,e)||Buffer.from((await call('inboxFile',{id:e.id})).base64||'','base64');
   if(sha(bytes)!==e.contentHash)throw Error('PHOTO_SOURCE_HASH_MISMATCH');
   const parsed=parsePhoto(bytes,e.fileName);
   const r=await importPhoto(call,{domain,parsed,master,name:e.fileName,today,dryRun});
   const partial=r.held.length>0||r.mixed||r.added+r.skipped!==r.parsed;
   result={...r,module:tool,kind:'material-photo',photoIntakeVersion:2,contentHash:e.contentHash,masterRevision:master.revision,photoRevision:(await manifest(call,tool)).revision,partial,verifiedCloud:!dryRun&&!partial,verification:'cloud-readback-v2'};
   stats.added+=r.added;stats.skipped+=r.skipped;
   if(!dryRun){const r=await call('inboxDone',{id:e.id,status:partial?'review':'done',module:tool,by:'headless-v1',note:partial?'PHOTO_PARTIAL_REVIEW':'PHOTO_READBACK_COMPLETE',importResult:result},true);if(r.row?.status!==(partial?'review':'done')||r.row?.contentHash!==e.contentHash)throw Error('PHOTO_RECEIPT_UNCONFIRMED');}
   stats[partial?'review':'done']++;
  }catch(err){
   // Preserve source. Don't permit generic stock parser to consume a likely photo file.
   if(!dryRun&&['pending','error'].includes(e.status))await call('inboxDone',{id:e.id,status:'review',module:tool,by:'headless-v1',note:'PHOTO_SPECIAL_INTAKE_REVIEW',importResult:{partial:true,reason:/^[A-Z_]+$/.test(err.message)?err.message:'PHOTO_PROCESS_FAILED'}},true);
   stats.review++;
  }
 }
 log(JSON.stringify({photoIntake:stats}));return stats;
}
