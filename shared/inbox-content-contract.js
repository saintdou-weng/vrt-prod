/* Shared deterministic intake policy. Filenames are display metadata only. */
(function(g){
 'use strict';
 const norm=v=>String(v??'').trim().replace(/\s+/g,' ');
 function classifyWorkbook(wb,X){
  const headings=[];
  for(const name of wb.SheetNames||[]){headings.push(norm(name));const rows=X.utils.sheet_to_json(wb.Sheets[name],{header:1,raw:false,defval:'',range:0});for(const row of rows.slice(0,16))headings.push(row.slice(0,32).map(norm).join(' '));}
  const text=headings.join('\n');
  if(/pre[\s-]*final/i.test(text))return {module:null,kind:'unknown',reason:'NEW_FORMAT_REQUIRES_APPROVAL'};
  // 12/26 樣品組兩份報表（Sample loading Plan、Production Input to sample line）：表頭很明確，放最前面判斷
  if(/production\s*input\s*to\s*sample\s*line/i.test(text)||/sample\s*category[\s\S]{0,200}finished\s*date/i.test(text))return {module:'sample',kind:'snapshot'};
  // 12/31 上下櫃（倉庫搬櫃）：表頭同時有櫃號和員工工號
  if(/container\s*no/i.test(text)&&/employee\s*ids?/i.test(text))return {module:'containers',kind:'snapshot'};
  const candidates=[
   ['qc','daily',/final\s*qc\s*inspection\s*report\s*by\s*line|weekly.*inspection report|top\s*3.*defect/i],
   ['cuttingplan','snapshot',/cutting\s*plan/i],
   ['prodplan','snapshot',/production\s*plan/i],
   ['orders','snapshot',/weekly\s*open\s*order|order\s*backlog/i],
   ['fabricstock','snapshot',/fabric\s*stock|fabric\s*warehouse/i],
   ['fg','snapshot',/\bfg\s*(?:stock|inventory)|finished\s*goods\s*(?:stock|inventory)/i],
   ['cutting','daily',/cutting.*(?:output|eff|report)|(?:output|eff).*cutting/i],
   ['sewing','daily',/sewing\s*(?:standard|report)|daily\s*production\s*output|vrt.production.daily|weekly\s*output\s*report|daily\s*output.*(?:apron|garment)|(?:apron|garment).*daily\s*output/i]
  ];
  for(const [module,kind,re]of candidates)if(re.test(text))return {module,kind};
  return {module:null,kind:'unknown',reason:'NEW_FORMAT_REQUIRES_APPROVAL'};
 }
 function rowKey(module,r){
  const date=norm(r.date||r.reportDate),line=norm(r.lineNo||r.line).toUpperCase();
  if(!date||!line)throw Error('BUSINESS_KEY_MISSING');
  return [date,line,module==='qc'?'':norm(r.section),norm(r.styleNo||r.style),norm(r.po||r.po_number),norm(r.selfKey),norm(r.color),norm(r.size),norm(r.operation||r.process||r.stage)].join('|');
 }
 function comparable(r){const v={};for(const k of Object.keys(r).sort())if(!/^(id|updatedAt|createdAt|history|sourceFile|sourceSheet|sourceHash|sourceVersion)$/.test(k))v[k]=r[k];return JSON.stringify(v);}
 function mergeDaily(module,existing,incoming){
  const map=new Map(),stats={added:0,overwritten:0,skipped:0};
  // 12/24: older double imports (e.g. cutting 8/19–8/20) left identical rows under one key. They are kept
  // untouched; only an incoming row for such a key is refused, so other dates can still be imported.
  const collided=new Set(),legacy=[];
  for(const r of existing){const key=rowKey(module,r);if(map.has(key)){collided.add(key);legacy.push(r);continue;}map.set(key,r);}
  const batch=new Map();for(const r of incoming)batch.set(rowKey(module,r),r);
  for(const key of batch.keys())if(collided.has(key))throw Error('LEGACY_BUSINESS_KEY_COLLISION');
  for(const [key,r]of batch){const old=map.get(key);if(old?.deleted||(old&&comparable(old)===comparable(r))){stats.skipped++;continue;}
   if(old){stats.overwritten++;map.set(key,{...old,...r,id:old.id||r.id});}else{stats.added++;map.set(key,r);}
  }
  return {records:[...map.values(),...legacy],...stats};
 }
 function receivedTimestamp(value){if(!value)return NaN;let s=String(value);if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(s))s+='+07:00';return +new Date(s);}
 function dateFromReceived(value){const stamp=receivedTimestamp(value);if(!Number.isFinite(stamp))return '';return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date(stamp));}
 const api={classifyWorkbook,rowKey,mergeDaily,comparable,dateFromReceived,receivedTimestamp};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.VRTInboxContent=api;
})(typeof globalThis!=='undefined'?globalThis:this);
