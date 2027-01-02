import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import zlib from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {snapshotKind,parseSnapshot} from './prod-snapshot-modules.mjs';
import {reportKind,parseReport} from './prod-report-modules.mjs';
export const contentPolicy=createRequire(import.meta.url)('../shared/inbox-content-contract.js');
export const containerCore=createRequire(import.meta.url)('../shared/container-loading.js');
const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>fs.readFileSync(root+p,'utf8');
const contexts=new Map();
function context(module){
 if(contexts.has(module))return contexts.get(module);
 const c=vm.createContext({console:{log(){},warn(){},error(){}},Date,Uint8Array,ArrayBuffer,TextDecoder,TextEncoder,crypto:webcrypto});
 c.window=c;c.globalThis=c;c.self=c;c.VRTInboxContent=contentPolicy;
 vm.runInContext(read('vendor/xlsx.full.min.js'),c);
 if(module==='qc')for(const f of ['vrt-data-core-v39.js','vrt-import-core-v40.js','vrt-qc-core-v42.js','shared/qc-cloud.js'])vm.runInContext(read(f),c);
 else {
  // The original cutting fallback TODAY must never silently date an undated import as new.
  if(module==='cutting')c.Date=class extends Date{constructor(...args){super(...(args.length?args:['1900-01-01T00:00:00Z']))}};
  vm.runInContext(read(`shared/${module}-parsers.js`),c);c.Date=Date;
 }
 contexts.set(module,c);return c;
}
// These are the actual functions in the web sync file, not a second implementation.
const source=read('vrt-smart-sync-v3.js');
const core=source.slice(source.indexOf('  function stable('),source.indexOf('  function hashMap('));
const sync=vm.createContext({crypto:webcrypto,TextEncoder,g:{crypto:webcrypto,TextEncoder}});
vm.runInContext(core+'\n globalThis.api={stable,hashText,recordDate,semanticKey,bucketKey,mergeRecords,buildBuckets};',sync);
export const smart=sync.api;
export async function parseFile(module,bytes,name,sourceName=''){
 const c=context(module);c.input=Uint8Array.from(bytes);c.filename=name;c.sourceName=String(sourceName||'');
 let result,held=[];
 if(module==='orders')result=vm.runInContext("parseWeekly(input.buffer,'',filename)",c);
 else{
  vm.runInContext("globalThis.workbook=XLSX.read(input,{type:'array',raw:true,cellDates:false})",c);
  if(module==='qc'){
   // For genuine daily line workbooks, validate one source sheet at a time.
   // Preserve the untouched sheets, and never downgrade a failed line's validation.
   const parts=vm.runInContext("workbook.SheetNames.filter(n=>/Final QC Inspection Report By Line/i.test(String(workbook.Sheets[n]?.A1?.v||'')))",c);
   const summaryDate=vm.runInContext("VRTImport40.reportDate(workbook.Sheets[workbook.SheetNames.find(n=>/^summary$/i.test(n))]?.B5?.v)",c);
   if(parts.length&&summaryDate){
    // Same whole-workbook reader as the QC page: a line sheet with a stale date cell is skipped when empty,
    // re-dated when its numbers equal the Summary, and otherwise the whole file is refused.
    try{
     result=vm.runInContext('VRTImport40.qc(workbook,filename)',c);
     for(const r of result.records)if(r.date!==summaryDate)held.push({sheet:r.sourceSheet,reason:'QC_DATE_CONFLICT'});
     for(const w of result.warnings||[])if(/^Line .*\u8207 Summary .*\u4e0d\u7b26|^SAMPLELINE.*\u8207 Summary .*\u4e0d\u7b26/.test(w))held.push({reason:'QC_SUMMARY_MISMATCH',note:w});
    }catch(e){result={records:[],kpi:[]};held.push({reason:'QC_WORKBOOK_VALIDATION',note:String(e.message||e)})}
   }else if(parts.length){
    const records=[];
    for(const sheet of parts){
     c.sheet=sheet;
     try{
      const batch=vm.runInContext("VRTImport40.qc({SheetNames:[sheet],Sheets:{[sheet]:workbook.Sheets[sheet]}},filename)",c);
      for(const row of batch.records){if(summaryDate&&row.date!==summaryDate){held.push({sheet,reason:'QC_DATE_CONFLICT'});continue}records.push(row)}
     }catch(e){held.push({sheet,reason:'QC_SHEET_VALIDATION'})}
    }
    result={records,kpi:[]};
   }else result=vm.runInContext('VRTImport40.qc(workbook,filename)',c);
  }else if(module==='cutting'){result=vm.runInContext('parseCuttingDateTabs(workbook)',c)||vm.runInContext('parseCuttingDayShift(workbook,filename,sourceName)',c)||await vm.runInContext('parseWorkbook(workbook,filename)',c);held=result?.held||[];if(result?.summary?._hold)held.push({reason:'CUTTING_SUBTOTAL_OR_DATE_MISMATCH',note:result.summary._note});}else result=await vm.runInContext('parseWorkbook(workbook,filename)',c);
 }
 if(!result)throw Error('PARSE_UNRECOGNIZED');
 let rows;
 if(module==='orders')rows=(result.snapshots||[]).map(r=>{c.row={...r,as_of_date:result.asOf,source_file:name};return vm.runInContext("ordEnvelope('weekly_snapshots',row)",c)});
 else if(module==='qc')rows=(result.records||[]).concat((result.kpi||[]).map(r=>({...r,_vrtEntity:'qc.kpi',_smartBucket:'kpi_'+r.date.slice(0,7)})));
 else rows=result.recs;
 if(!rows?.length&&!held.length)throw Error('PARSE_ZERO_ROWS');
 if(result.sourceAccounting)for(const row of rows){row.sourceFormat=result.sourceAccounting.format;row.id='CUT-DT-'+await smart.hashText(contentPolicy.rowKey('cutting',row));}
 return JSON.parse(JSON.stringify({rows,held,sourceAccounting:result.sourceAccounting,dateFromName:/採檔名日期/.test(result.summary?._note||'')}));
}
// Text drawn on a PDF's pages (FlateDecode streams, (..) Tj / [..] TJ strings), bounded. Used only to recognise a document, never to read figures.
export function pdfText(bytes,{maxStreams=40,maxBytes=4*1048576}={}){
 const b=Buffer.from(bytes);if(b.subarray(0,5).toString('latin1')!=='%PDF-')return '';
 const src=b.toString('latin1');let out='',n=0,at=0;
 while(n<maxStreams&&out.length<200000){const i=src.indexOf('stream',at);if(i<0)break;let s=i+6;if(src[s]==='\r')s++;if(src[s]==='\n')s++;const e=src.indexOf('endstream',s);if(e<0)break;at=e+9;
  if(src.slice(Math.max(0,i-300),i).indexOf('/FlateDecode')<0)continue;n++;
  let d;try{d=zlib.inflateSync(b.subarray(s,e),{maxOutputLength:maxBytes}).toString('latin1')}catch{continue}
  for(const m of d.matchAll(/\(((?:\\.|[^\\)])*)\)\s*(?:Tj|'|")|\[((?:[^\]])*)\]\s*TJ/g)){if(m[1]!=null)out+=m[1];else for(const p of m[2].matchAll(/\(((?:\\.|[^\\)])*)\)/g))out+=p[1];}
  out+=' ';
 }
 return out.replace(/\\([()\\])/g,'$1');
}
// The first rows of every sheet (workbooks) or the page text (PDFs) — to recognise a document only.
export function docText(bytes){
 const t=pdfText(bytes);if(t)return t;
 try{const c=context('sewing');c.peekBytes=Uint8Array.from(bytes);return String(vm.runInContext("(()=>{const wb=XLSX.read(peekBytes,{type:'array',sheetRows:20,raw:true,cellDates:false});return wb.SheetNames.map(n=>n+'\\n'+XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:false,defval:''}).map(r=>r.slice(0,32).join(' ')).join('\\n')).join('\\n')})()",c)||'')}catch{return ''}
}
export const isPeriodRow=r=>r.src==='ref'||r.reportKind==='weekly';
export function businessDate(r){return smart.recordDate(r._vrtValue||r)}
export async function parseClassifiedFile(bytes,receivedAt,sourceName=''){
 const c=context('sewing');c.contentBytes=Uint8Array.from(bytes);
 const wb=vm.runInContext("XLSX.read(contentBytes,{type:'array',raw:true,cellDates:false})",c);
 // 客戶統計、月出貨的表裡也有 cutting／sewing 字樣，要先認出來
 const report=reportKind(wb,c.XLSX),asReport=kind=>({module:kind,kind:'snapshot',...parseReport(kind,bytes,sourceName),dateSource:'content'});
 if(report==='custstats'||report==='monthship')return asReport(report);
 const classification=contentPolicy.classifyWorkbook(wb,c.XLSX);
 if(classification.module==='orders')return asReport('orders');
 // 裁剪用布明細（一天一頁）、裝箱、胚布、換針：用各自頁面的讀法，不進裁剪產量
 let dateTabs=null;if(classification.module==='cutting'){const k=context('cutting');k.tabsInput=Uint8Array.from(bytes);dateTabs=vm.runInContext("parseCuttingDateTabs(XLSX.read(tabsInput,{type:'array',raw:true,cellDates:false}))",k);}
 const snap=dateTabs||!classification.module?snapshotKind(wb,c.XLSX,!!dateTabs):null;
 if(snap){const {rows,extra}=parseSnapshot(snap,bytes,sourceName,dateTabs?{held:JSON.parse(JSON.stringify(dateTabs.held||[]))}:null);return {module:snap,kind:'snapshot',rows,extra,dateSource:'content'};}
 if(!classification.module&&report==='ie')return asReport('ie');
 if(!classification.module)throw Error(classification.reason);
 if(classification.module==='cuttingplan'||classification.module==='sample')return {...classification,...parsePlanFile(classification.module,bytes,sourceName),dateSource:'content'};
 if(classification.module==='prodplan')return {...classification,...parseProdPlan(bytes),dateSource:'content'};
 if(classification.module==='containers'){const {rows,held}=containerCore.parse(c.XLSX,wb,{});if(!rows.length&&!held.length)throw Error('PARSE_ZERO_ROWS');return {...classification,rows,holds:held,notes:[],dateSource:'content'};}
 if(classification.kind==='snapshot')throw Error('SNAPSHOT_HISTORY_ADAPTER_PENDING');
 // A neutral name prevents all existing filename-date fallbacks and filename routing.
 // One exception (Paul 2026-12-24): the cutting day-shift reader also gets the attachment name, because its
 // header is sometimes left on the previous day. It accepts a name date 1-7 days later and holds any other conflict.
 const {rows,held,sourceAccounting,dateFromName}=await parseFile(classification.module,bytes,'content.xlsx',classification.module==='cutting'?sourceName:'');
 if(held.length)throw Error(sourceAccounting?'CUTTING_DATE_TABS_REQUIRES_REVIEW':'SOURCE_SHEETS_HELD');
 // Weekly and monthly reports repeat the daily quantities. They are for checking only and never replace daily rows.
 // A KPI workbook covers one week; a day far from the others is a mistyped date cell (e.g. 11/19 for 12/19).
 const kpiDays=rows.filter(r=>r._vrtEntity==='qc.kpi').map(r=>Date.parse(r.date));
 if(kpiDays.length&&Math.max(...kpiDays)-Math.min(...kpiDays)>7*864e5)throw Error('QC_KPI_DATE_OUTLIER');
 if(rows.some(isPeriodRow))throw Error('PERIOD_REPORT_REFERENCE_ONLY');
 const receipt=contentPolicy.dateFromReceived(receivedAt);let usedReceipt=false;
 for(const row of rows)if(!businessDate(row)||businessDate(row).startsWith('1900-')){if(!receipt)throw Error('BUSINESS_DATE_MISSING');row.date=receipt;usedReceipt=true;}
 return {...classification,rows,sourceAccounting,dateSource:usedReceipt?'receivedAt':dateFromName?'attachmentName':'content'};
}
export function mergeFile(module,cloud,incoming){
 const c=context(module);
 if(module==='sewing'){c.incoming=incoming;const normalized=vm.runInContext('dedupAndNorm(incoming)',c);return JSON.parse(JSON.stringify(contentPolicy.mergeDaily(module,cloud,normalized).records));}
 if(module==='qc'){
  const ordinary=cloud.filter(r=>!r._vrtEntity),other=cloud.filter(r=>r._vrtEntity&&r._vrtEntity!=='qc.kpi'),inc=incoming.filter(r=>!r._vrtEntity);
  c.existing=ordinary;c.incoming=inc;
  const checked=vm.runInContext('qcHeld=[];incoming.map(qcCloudReady)',c);
  if(checked.some(r=>!r))throw Error('QC_CLOUD_VALIDATION_FAILED');c.incoming=checked;
  const merged=vm.runInContext('VRTImport40.qcMerge(existing,incoming).records',c);
  const unwrap=r=>{const x={...r};delete x._vrtEntity;delete x._smartBucket;return x};
  c.existing=cloud.filter(r=>r._vrtEntity==='qc.kpi').map(unwrap);c.incoming=incoming.filter(r=>r._vrtEntity==='qc.kpi').map(unwrap);
  const kpi=vm.runInContext('VRTImport40.qcKpiMerge(existing,incoming).records',c).map(r=>({...r,_vrtEntity:'qc.kpi',_smartBucket:'kpi_'+r.date.slice(0,7)}));
  return JSON.parse(JSON.stringify(merged.concat(other,kpi)));
 }
 if(module==='cutting'){
  // Same four fields as confirmImport in cutting_v3.html. Preserve cloud IDs on reruns.
  return JSON.parse(JSON.stringify(contentPolicy.mergeDaily(module,cloud,incoming).records));
 }
 return smart.mergeRecords(cloud,incoming);
}

/* 12/26 Paul「開放裁剪計畫、樣品檔自動匯入」：跟網頁同一套解析與合併，只新增／更新，不刪雲端任何一筆。 */
function planContext(module){
 const id='plan:'+module;if(contexts.has(id))return contexts.get(id);
 const c=vm.createContext({console:{log(){},warn(){},error(){}},Date,Uint8Array,ArrayBuffer,TextDecoder,TextEncoder,crypto:webcrypto});
 c.window=c;c.globalThis=c;c.self=c;
 vm.runInContext(read('vendor/xlsx.full.min.js'),c);
 if(module==='prodplan')vm.runInContext("const num=v=>{const n=Number(String(v??'').replace(/,/g,''));return Number.isFinite(n)?n:0}",c);/* 同排單頁 */
 vm.runInContext(read({sample:'vrt-sample-workflow-v2.js',prodplan:'shared/prodplan-parsers.js'}[module]||'shared/cuttingplan-parsers.js'),c);
 contexts.set(id,c);return c;
}
const plain=x=>JSON.parse(JSON.stringify(x));
/* 排單：整份計畫。每個月「原表合計＝讀進來的＋原表自己資料不全／Line 12 略過的」才算讀對，否則整份停下來。 */
export function parseProdPlan(bytes){
 const c=planContext('prodplan');c.input=Uint8Array.from(bytes);
 const r=plain(vm.runInContext("(()=>{const raw=parseWorkbook(XLSX.read(input,{type:'array',cellDates:false,raw:true}),'');const x=sanitizePlanRecords(sumSplitRows(raw));return {rows:x.records,dropped:x.dropped,skipped:raw._skippedRows||[],totals:raw._sourceMonthTotals||{}}})()",c));
 if(!r.rows.length)throw Error('PARSE_ZERO_ROWS');
 const got={};for(const x of r.rows)got[x.month]=(got[x.month]||0)+x.sewingQty;for(const x of r.skipped)got[x.month]=(got[x.month]||0)+(Number(x.qty)||0);
 for(const m of new Set([...Object.keys(r.totals),...Object.keys(got)]))if(!/^\d{4}-\d{2}$/.test(m)||Math.abs((got[m]||0)-(r.totals[m]||0))>0.5)throw Error('PLAN_TOTAL_MISMATCH');
 return {rows:r.rows,holds:[],notes:r.skipped.filter(x=>x.qty>0&&!/Line 12/.test(x.reason)).map(x=>x.sheet+' 第 '+x.row+' 列 '+x.qty+' 件：'+x.reason),extra:{totals:r.totals}};
}
export function planSnapshot(records,source){const c=planContext('prodplan');c.rs=plain(records);c.src=source;return plain(vm.runInContext('snapshot(rs,src)',c));}
export function planSame(a,b){const c=planContext('prodplan');const s=rs=>{c.rs=plain(rs).sort((x,y)=>x.id<y.id?-1:x.id>y.id?1:0);return vm.runInContext('sig(rs)',c)};return s(a)===s(b);}
export function parsePlanFile(module,bytes,name){
 const c=planContext(module);c.input=Uint8Array.from(bytes);c.filename=String(name||'');
 if(module==='cuttingplan'){
  const r=vm.runInContext("parseCuttingWorkbook(XLSX.read(input,{type:'array',cellDates:false,raw:true}),filename)",c);
  if(!r||!r.recs.length)throw Error('PARSE_ZERO_ROWS');
  c.recs=r.recs;return {rows:plain(vm.runInContext('dedupAndNorm(recs)',c)),holds:plain(r.held||[]),notes:plain(r.notes||[])};
 }
 // 整份檔（不只最新月份）都跟雲端比對，舊單補上的完成日也會更新
 const rows=plain(vm.runInContext("VRTSampleWorkflow.workbook(XLSX.read(input,{type:'array'}),filename,XLSX)",c));
 return {rows,holds:[],notes:[]};
}
export function mergePlan(module,cloud,incoming){
 const c=planContext(module);c.cloud=plain(cloud);c.incoming=plain(incoming);
 if(module==='cuttingplan'){
  // 雲端原有的列保留原本的編號，不因為重算而換掉
  c.cloudKeys=vm.runInContext('cloud.map(recKey)',c);const before=new Map(cloud.map((r,i)=>[c.cloudKeys[i],r]));
  const records=plain(vm.runInContext('updateCutPlanRows(cloud,incoming).map(r=>({k:recKey(r),r}))',c)).map(({k,r})=>{const o=before.get(k);return o?{...r,id:o.id,date:o.date}:r;});
  const byId=new Map(cloud.map(r=>[r.id,r]));
  let added=0,overwritten=0;for(const r of records){const o=byId.get(r.id);if(!o)added++;else if(smart.stable(o)!==smart.stable(r))overwritten++;}
  return {records,added,overwritten,held:[]};
 }
 const byKey=new Map();for(const r of cloud)if(r.importKey)byKey.set(r.importKey,(byKey.get(r.importKey)||0)+1);
 const styleOf=r=>smart.stable([String(r.workflow||''),String(r.style||'').trim().toUpperCase(),String(r.date||''),String(r.po||'').trim().toUpperCase()]);
 const manual=new Set(cloud.filter(r=>!r.importKey&&!r.deleted&&r.style).map(styleOf));
 const good=[],held=[],seen=new Set(),D=vm.runInContext('VRTSampleWorkflow.date',c);
 for(const r of incoming){
  if(!r.importKey||seen.has(r.importKey)||byKey.get(r.importKey)>1){held.push({style:r.style,reason:'同一筆重複，無法判斷'});continue;}
  seen.add(r.importKey);
  if(!byKey.has(r.importKey)){
   const bad=!r.style?'沒有款號':!D(r.date)?'沒有日期':r.workflow==='sample'&&!r.cust?'沒有客戶':r.workflow==='sample'&&!Number.isInteger(r.qty)?'沒有件數':r.workflow!=='sample'&&!r.po?'沒有 PO':r.workflow==='support'&&!Number.isInteger(r.completedQty)&&!r.remarks?'沒有件數':r.workflow==='supportOrder'&&!Number.isInteger(r.orderedQty)?'沒有訂單數':manual.has(styleOf(r))?'可能和手動輸入的重複':'';
   if(bad){held.push({style:r.style||'',date:r.date||'',reason:bad});continue;}
  }
  good.push(r);
 }
 c.good=plain(good);
 const m=vm.runInContext("VRTSampleWorkflow.merge(cloud,good,r=>'SP2-'+(r.date||'UNDATED').replace(/-/g,'')+'-'+crypto.randomUUID())",c);
 const before=new Map(cloud.map(r=>[r.id,r]));let added=0,overwritten=0;
 const records=plain(m.out).map(r=>{
  const o=before.get(r.id);if(!o){added++;return {...r,_smartBucket:'sample_'+(String(r.date||'').slice(0,4)||'x')};}
  // 只有「種類」這個自動判斷欄位不同就不改舊資料
  if(smart.stable({...o,kind:''})===smart.stable({...r,kind:''}))return o;
  overwritten++;return {...r,_smartBucket:o._smartBucket};
 });
 return {records,added,overwritten,held};
}
