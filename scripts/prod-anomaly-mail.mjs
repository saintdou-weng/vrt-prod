// Deterministic mail classification and conservative anomaly-case import.
// Original mail stays in the existing private inbox. No accounting writes.
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const sha=x=>createHash('sha256').update(x).digest('hex');
const require=createRequire(import.meta.url);
const MAX=15*1024*1024;
const txt=s=>String(s??'').replace(/\0/g,'').replace(/\r\n?/g,'\n').trim();
const CATS={
 surcharge:'Order surcharge / 訂單額外費用',
 material:'Material cost variance / 材料成本異常',
 claim:'Customer chargeback / 客戶扣款與索賠',
 freight:'Extra logistics cost / 額外物流費用',
 spec:'Specification change cost / 規格變更費用',
 quality:'Quality / 品質'
};
const RULES=[
 ['claim',/\b(?:chargeback|charge back|deduct(?:ion|ed)?|claim against|customer debit note)\b|扣款|索賠|客訴費/i],
 ['freight',/\b(?:extra|additional|absorb|pay|charge|cover|bear)\b.{0,70}\b(?:air.?freight|freight cost|courier|shipping cost)\b|空運費|額外運費/i],
 ['surcharge',/\b(?:dye\s?lot (?:cost|charge|fee)|small\s*dye.?lot|surcharge|MOQ.{0,40}(?:fee|charge|cost)|mou?ld fee|extra cost|additional cost)\b|小缸費|最低訂購量|模具費|額外費用|附加費/i],
 ['material',/\b(?:fabric|trim|material|label)\b.{0,65}\b(?:price increase|cost increase|price difference|cost difference|price correction)\b|布價.{0,15}(?:上漲|加價|漲價|更改)|材料價差|輔料加價/i],
 ['spec',/\b(?:packaging|specification|label)\b.{0,65}\b(?:change|revision|new requirement)\b.{0,60}\b(?:cost|price|charge)\b|規格變更費|包裝加價/i],
 ['quality',/\b(?:quality complaint|reject(?:ed|ion)?|defective|SCAR|CAPA|color transfer)\b|品質異常|客訴|退貨/i]
];
const DIRECTION=/\b(?:we|VRT)\s+(?:will|shall|can|to)\s+(?:collect|charge|bill|recover)|\b(?:collect|charge|bill|recover)\b.{0,70}\b(?:from|to)\s+[A-Z][A-Z0-9]{1,19}|向.{0,20}(?:收取|收回|加收)|\b(?:send|issue)\b.{0,35}\bdebit note\b.{0,90}\bto\s+/i;
// Only explicit uppercase counterparties after 'from/to/customer/buyer'; other names stay review-only.
const COUNTER=/\b(?:from|to|FROM|TO|customer[: ]|buyer[: ])\s*([A-Z][A-Z0-9]{1,19})\b/g;
const QUOTE=/^\s*(?:From:|寄件者[：:]|寄件人[：:]|On .{1,200} wrote:|[- ]{2,}Original Message[- ]*|>)/im;
const amounts=s=>[...new Set([...s.matchAll(/(?:US\s*\$|USD\s*\$?\s*|\$)\s*([0-9][0-9,]*(?:\.\d{1,2})?)(?!\d|\.\d)/gi)].map(m=>Number(m[1].replace(/,/g,''))))].filter(x=>Number.isFinite(x)&&x>0);
const poList=s=>[...new Set([...s.matchAll(/\bPO\s*#?\s*([0-9]{3,}(?:-[0-9]{2,})?)/gi)].map(m=>m[1]))];
const customers=s=>[...new Set([...s.matchAll(COUNTER)].map(m=>m[1]).filter(x=>! /^(?:VRT|PO|USD|US|MOQ|BOM|PMS|SMV|QA|QC|IE|PC|ERP|FOB|CIF|EXW|THE|OUR|ALL)$/.test(x)))];
const day=s=>{const n=Date.parse(s);return Number.isFinite(n)?new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(n):''};
function htmlText(s){return s.replace(/<script[\s\S]*?<\/script>/gi,'').replace(/<style[\s\S]*?<\/style>/gi,'').replace(/<\/?(?:br|p|div|tr|blockquote)\b[^>]*>/gi,'\n').replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&#36;|&dollar;/gi,'$');}
function decode(bytes,charset='utf-8'){try{return new TextDecoder(charset).decode(bytes)}catch{return new TextDecoder('utf-8').decode(bytes)}}
function words(s){return String(s||'').replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi,(_,cs,enc,b)=>decode(enc.toLowerCase()==='b'?Buffer.from(b,'base64'):Buffer.from(b.replace(/_/g,' ').replace(/=([A-Fa-f0-9]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16))),'latin1'),cs));}
function eml(bytes){
 const headers=s=>Object.fromEntries(s.replace(/\r?\n[ \t]+/g,' ').split(/\r?\n/).map(l=>{const i=l.indexOf(':');return i>0?[l.slice(0,i).toLowerCase(),l.slice(i+1).trim()]:['','']}).filter(([k])=>k));
 let root={},plain=[],html=[];
 const walk=(raw,depth)=>{if(depth>8)return;const i=raw.search(/\r?\n\r?\n/);if(i<0)return;const h=headers(raw.slice(0,i)),b=raw.slice(i).replace(/^\r?\n\r?\n/,''),ct=h['content-type']||'text/plain';if(!depth)root=h;
  const boundary=ct.match(/boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
  if(/^multipart\//i.test(ct)&&boundary){const delim='--'+(boundary[1]||boundary[2]);for(const part of b.split(delim).slice(1)){if(part.startsWith('--'))break;walk(part.replace(/^\r?\n/,''),depth+1)}return}
  if(/attachment|filename\s*=/i.test(h['content-disposition']||'')||/\bname\s*=/i.test(ct)||!/^text\/(?:plain|html)/i.test(ct))return;
  const enc=h['content-transfer-encoding']||'',cs=ct.match(/charset\s*=\s*"?([^;"\s]+)/i)?.[1]||'utf-8';
  const rawBytes=/base64/i.test(enc)?Buffer.from(b,'base64'):/quoted-printable/i.test(enc)?Buffer.from(b.replace(/=\r?\n/g,'').replace(/=([A-Fa-f0-9]{2})/g,(_,v)=>String.fromCharCode(parseInt(v,16))),'latin1'):Buffer.from(b,'latin1');
  (/^text\/plain/i.test(ct)?plain:html).push(decode(rawBytes,cs));
 };
 walk(Buffer.from(bytes).toString('latin1'),0);
 return {subject:words(root.subject),date:root.date||'',body:txt(plain.join('\n')||htmlText(html.join('\n')))};
}
function msg(bytes){
 const X=require('../vendor/xlsx.full.min.js');const c=X.CFB.read(Uint8Array.from(bytes),{type:'array'});
 const get=p=>{const a=X.CFB.find(c,'/'+p);return a?.content?Buffer.from(a.content):Buffer.alloc(0)};
 const str=(p)=>txt(get(p).toString('utf16le'));
 const ansi=p=>txt(decode(get(p),'windows-1252'));
 const subject=str('__substg1.0_0037001F')||ansi('__substg1.0_0037001E');
 const header=str('__substg1.0_007D001F')||ansi('__substg1.0_007D001E');
 const body=str('__substg1.0_1000001F')||ansi('__substg1.0_1000001E')||htmlText(decode(get('__substg1.0_10130102')));
 let date=header.match(/^Date:\s*(.+)$/im)?.[1]||'';
 if(!date){const props=get('__properties_version1.0');for(let i=32;i+16<=props.length;i+=16){if(props.readUInt32LE(i)===0x00390040){const millis=Number(props.readBigUInt64LE(i+8)/10000n)-11644473600000;const d=new Date(millis);if(Number.isFinite(+d))date=d.toISOString();break}}}
 return {subject,date,body:txt(body)};
}
export function readMail(bytes,name=''){
 if(!bytes?.length||bytes.length>MAX)throw Error('MAIL_SIZE_INVALID');
 const b=Buffer.from(bytes),magic=b.subarray(0,8).toString('hex');
 if(magic==='d0cf11e0a1b11ae1')return msg(b);
 // Extension is merely a hint; the parsed mail needs actual headers and a message body.
 if(/\.eml$/i.test(name))return eml(b);
 throw Error('MAIL_FORMAT_UNRECOGNIZED');
}
export function classifyMail({subject='',date='',body=''}, {receivedAt='',contentHash='',inboxId=''}={}){
 const full=txt(body).slice(0,120000);const q=full.search(QUOTE);const current=txt(q<0?full:full.slice(0,q)),thread=q<0?'':full.slice(q);
 const evidence=txt(current.split(/^\s*(?:Best regards|Kind regards|Thanks and regards|B\.? rgds|Regards)[,\s]*$/im)[0]);
 const main=subject+'\n'+evidence;
 const matches=RULES.filter(([,re])=>re.test(main));
 // A quoted-only occurrence is not a new case, nor is a normal PO confirmation.
 if(!matches.length)return {route:'normal',reason:'NO_NEW_EXCEPTION'};
 const type=matches[0][0],category=CATS[type],po=poList(main),amt=amounts(evidence),cs=customers(main),dateStr=day(date);
 const suggestion={route:'review',category,reason:'EXCEPTION_REVIEW_REQUIRED',po,amounts:amt,customer:cs.length===1?cs[0]:''};
 if(!current||!dateStr||!po.length||po.length!==1||amt.length!==1||!DIRECTION.test(evidence)||!['surcharge','material','spec'].includes(type)||matches.some(([x])=>x==='claim'||x==='freight'||x==='quality'))return suggestion;
 // A clear collection statement can be linked to the previous message only if it names
 // a single customer and repeats the very same amount; do not extract old fee totals.
 let customer=cs.length===1?cs[0]:'';
 if(!customer&&cs.length===0&&thread){const quoted=customers(thread);if(quoted.length===1&&amounts(thread).includes(amt[0])&&DIRECTION.test(thread))customer=quoted[0]}
 if(!customer)return suggestion;
 if(/\b(?:whether|if|might|may|estimate|estimated|pending|not approved|not agreed|proposed|quote only|or above|or more|at least|credit note|refund|CAD|AUD|SGD|HKD)\b|尚未確認|預估|是否/i.test(evidence))return suggestion;
 if(receivedAt&&dateStr>day(receivedAt))return {...suggestion,reason:'MAIL_DATE_CONFLICT'};
 const key=sha([customer,po[0],type].join('|')).slice(0,22),id='MAILAR-'+key;
 const row={id,case:id,date:dateStr,cust:customer,po:po[0],style:'',cat:category,dept:'Purchasing / Sales / Accounting',sev:'Medium / 中',status:'Open',
  title:subject.replace(/^(?:RE:|FW:)\s*/gi,'').slice(0,180)+' — 額外費用待追蹤',
  issue:'EN: '+evidence.slice(0,1500)+'\n中：郵件明確提出額外費用收取，金額 USD '+amt[0].toFixed(2)+'；客戶 '+customer+'，PO '+po[0]+'。尚未確認正式開單或實際收款。',
  root:'待核對供應商實際收費及報價基準 / Verify supplier charge and quotation basis.',
  ca:'確認客戶承諾、供應商發票、Debit Note及實收；不自動列帳。 / Verify billing and settlement; no automatic accounting entry.',
  latest:'郵件擬收 USD '+amt[0].toFixed(2)+'；實際收付待確認。',
  cost:'',remarks:'原始郵件保存在 PROD 收件匣；編號 '+(inboxId||'local preview')+'。不等於實際損失。',sourceHash:contentHash,sourceInboxId:inboxId,plannedRecoveryUSD:amt[0],_smartBucket:'anomaly_'+dateStr.slice(0,4)};
 return {route:'anomaly',category,row};
}
export function isMailFile(name,bytes){return /\.(msg|eml)$/i.test(name||'')&&!!bytes?.length;}
const value=r=>r?._vrtValue||r;
const keyNorm=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const pos=s=>String(s||'').split(/[,;\s、]+/).filter(Boolean).map(keyNorm);
const categoryKey=s=>String(s||'').split('/')[0].trim().toLowerCase();
export function prepareAnomalyMerge(existing,incoming,{historical=false,today}={}){
 const out=existing.slice(),held=[],added=[],duplicates=[];
 for(const raw of incoming){
  if(!raw||typeof raw!=='object'||!raw.id||!raw.case||!raw.cust||!raw.title||!raw.date||!raw.cat||!raw.issue||!/^\d{4}-\d{2}-\d{2}$/.test(raw.date)||!Number.isFinite(Date.parse(raw.date+'T00:00:00Z'))||new Date(raw.date+'T00:00:00Z').toISOString().slice(0,10)!==raw.date||raw.date>today||raw.cost!==''||raw.deleted)throw Error('INVALID_ANOMALY_RECORD');
  if(!historical){const floor=new Date(today+'T00:00:00Z');floor.setUTCDate(floor.getUTCDate()-60);if(raw.date<floor.toISOString().slice(0,10))throw Error('ANOMALY_DATE_REVIEW')}
  const matches=out.map(value).filter(r=>r&&(r.id===raw.id||r.case===raw.case||(keyNorm(r.cust)===keyNorm(raw.cust)&&categoryKey(r.cat)===categoryKey(raw.cat)&&pos(r.po).some(p=>pos(raw.po).includes(p)))));
  if(matches.length){
   const same=matches.some(r=>!r.deleted&&raw.sourceHash&&r.sourceHash===raw.sourceHash&&r.sourceInboxId);
   const sameReviewed=historical&&matches.some(r=>!r.deleted&&r.id===raw.id&&r.case===raw.case&&r.date===raw.date&&r.title===raw.title&&r.issue===raw.issue);
   if(same||sameReviewed)duplicates.push(raw.id);else held.push(raw.id);
   continue;
  }
  const row={...raw,_smartBucket:'anomaly_'+raw.date.slice(0,4),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  out.push(row);added.push(row);
 }
 return {rows:out,added,duplicates,held};
}
export async function importAnomalyRows(call,smart,incoming,{today,dryRun=true,historical=false}={}){
 const tool='anomaly',manifest=await call('smartManifest',{tool});
 if(!manifest.exists&&manifest.legacy)throw Error('ANOMALY_LEGACY_RECONCILE');
 if(manifest.exists&&!manifest.hashes)throw Error('ANOMALY_MANIFEST_INVALID');
 const counts={...manifest.counts},hashes={...manifest.hashes},old=[];
 for(const [k,h] of Object.entries(hashes)){const b=await call('smartBucket',{tool,bucket:k,hash:h});if(!Array.isArray(b.records)||b.records.length!==Number(counts[k]))throw Error('ANOMALY_BUCKET_MISMATCH');old.push(...b.records)}
 if(old.length!==Number(manifest.recordCount||0))throw Error('ANOMALY_MANIFEST_COUNT_MISMATCH');
 const merged=prepareAnomalyMerge(old,incoming,{today,historical});
 if(merged.held.length)return {module:tool,parsed:incoming.length,added:0,overwritten:0,skipped:merged.duplicates.length,held:merged.held,partial:true,verifiedCloud:false,recordCount:old.length};
 const keys=[...new Set(merged.added.map(r=>'p:'+r._smartBucket))],built=await smart.buildBuckets(merged.rows);
 const uploadId=randomUUID(),contentHashes={};
 for(const k of keys){const b=built[k];if(!b||b.count<Number(counts[k]||0))throw Error('ANOMALY_SHRINK_BLOCKED');counts[k]=b.count;hashes[k]=b.hash;contentHashes[k]=await smart.hashText(JSON.stringify(b.records));}
 const recordCount=Object.values(counts).reduce((n,x)=>n+Number(x),0);
 if(recordCount!==old.length+merged.added.length)throw Error('ANOMALY_COUNT_MISMATCH');
 const receipt={module:tool,kind:'anomaly',parsed:incoming.length,added:merged.added.length,overwritten:0,skipped:merged.duplicates.length,recordCount,uploaded:keys.reduce((n,k)=>n+built[k].count,0),latestDate:incoming.map(r=>r.date).sort().pop(),held:[],partial:false};
 if(dryRun)return {...receipt,dryRun:true,uploaded:0};
 for(const k of keys){const b=built[k];await call('smartBucket',{tool,uploadId,bucket:k,hash:b.hash,contentHash:contentHashes[k],count:b.count,records:b.records},true)}
 if(keys.length)await call('smartCommit',{tool,uploadId,baseRevision:manifest.revision||'',hashes,counts,contentHashes,deleted:[],changedBuckets:keys,recordCount,allowShrink:false,meta:manifest.meta||{},summary:manifest.summary||{}},true);
 const after=await call('smartManifest',{tool});
 if(Number(after.recordCount)!==recordCount)throw Error('ANOMALY_READBACK_COUNT_MISMATCH');
 // Also verify unchanged buckets on duplicate retries without trusting cached status.
 for(const [k,h] of Object.entries(hashes)){if(after.hashes?.[k]!==h||Number(after.counts?.[k])!==Number(counts[k]))throw Error('ANOMALY_READBACK_HASH_MISMATCH');const b=await call('smartBucket',{tool,bucket:k,hash:h});if(!Array.isArray(b.records)||smart.stable((await smart.buildBuckets(b.records))[k]?.records||[])!==smart.stable(built[k]?.records||[]))throw Error('ANOMALY_READBACK_CONTENT_MISMATCH')}
 return {...receipt,revision:after.revision,verifiedCloud:true,verification:'cloud-readback-v2'};
}
async function main(){
 const args=process.argv.slice(2),apply=args.includes('--apply-reviewed'),preview=args.includes('--preview-reviewed'),file=args.find(x=>!x.startsWith('--'));
 if(!file)throw Error('USAGE: node scripts/prod-anomaly-mail.mjs file.msg OR --preview-reviewed/--apply-reviewed cases.json');
 const bytes=fs.readFileSync(file);
 if(!apply&&!preview){const result=classifyMail(readMail(bytes,path.basename(file)),{contentHash:sha(bytes)});console.log(JSON.stringify(result,null,2));return;}
 const url=process.env.VRT_GAS_URL,key=process.env.VRT_INBOX_WRITER_KEY;if(!url||apply&&!key)throw Error('PRIVATE_CLOUD_CONFIGURATION_REQUIRED');
 const endpoint=new URL(url);if(endpoint.protocol!=='https:'||endpoint.hostname!=='script.google.com'||!/^\/macros\/s\/[^/]+\/exec$/.test(endpoint.pathname))throw Error('CLOUD_ENDPOINT_INVALID');
 const {makeClient}=await import('./prod-inbox-import.mjs'),{smart}=await import('./prod-parser-adapter.mjs');
 const rows=JSON.parse(bytes);if(!Array.isArray(rows)||!rows.length||rows.length>100)throw Error('REVIEWED_BATCH_INVALID');
 const today=day(new Date().toISOString()),receipt=await importAnomalyRows(makeClient(url,key),smart,rows,{today,historical:true,dryRun:!apply});
 console.log(JSON.stringify(receipt));if(receipt.partial)process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
