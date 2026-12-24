import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
export const contentPolicy=createRequire(import.meta.url)('../shared/inbox-content-contract.js');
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
export async function parseFile(module,bytes,name){
 const c=context(module);c.input=Uint8Array.from(bytes);c.filename=name;
 let result,held=[];
 if(module==='orders')result=vm.runInContext("parseWeekly(input.buffer,'',filename)",c);
 else{
  vm.runInContext("globalThis.workbook=XLSX.read(input,{type:'array',raw:true,cellDates:false})",c);
  if(module==='qc'){
   // For genuine daily line workbooks, validate one source sheet at a time.
   // Preserve the untouched sheets, and never downgrade a failed line's validation.
   const parts=vm.runInContext("workbook.SheetNames.filter(n=>/Final QC Inspection Report By Line/i.test(String(workbook.Sheets[n]?.A1?.v||'')))",c);
   if(parts.length){
    const records=[];
    const summaryDate=vm.runInContext("VRTImport40.reportDate(workbook.Sheets[workbook.SheetNames.find(n=>/^summary$/i.test(n))]?.B5?.v)",c);
    for(const sheet of parts){
     c.sheet=sheet;
     try{
      const batch=vm.runInContext("VRTImport40.qc({SheetNames:[sheet],Sheets:{[sheet]:workbook.Sheets[sheet]}},filename)",c);
      for(const row of batch.records){if(summaryDate&&row.date!==summaryDate){held.push({sheet,reason:'QC_DATE_CONFLICT'});continue}records.push(row)}
     }catch(e){held.push({sheet,reason:'QC_SHEET_VALIDATION'})}
    }
    result={records,kpi:[]};
   }else result=vm.runInContext('VRTImport40.qc(workbook,filename)',c);
  }else if(module==='cutting'){result=vm.runInContext('parseCuttingDateTabs(workbook)',c)||await vm.runInContext('parseWorkbook(workbook,filename)',c);held=result?.held||[];if(result?.summary?._hold)held.push({reason:'CUTTING_SUBTOTAL_OR_DATE_MISMATCH',note:result.summary._note});}else result=await vm.runInContext('parseWorkbook(workbook,filename)',c);
 }
 if(!result)throw Error('PARSE_UNRECOGNIZED');
 let rows;
 if(module==='orders')rows=(result.snapshots||[]).map(r=>{c.row={...r,as_of_date:result.asOf,source_file:name};return vm.runInContext("ordEnvelope('weekly_snapshots',row)",c)});
 else if(module==='qc')rows=(result.records||[]).concat((result.kpi||[]).map(r=>({...r,_vrtEntity:'qc.kpi',_smartBucket:'kpi_'+r.date.slice(0,7)})));
 else rows=result.recs;
 if(!rows?.length&&!held.length)throw Error('PARSE_ZERO_ROWS');
 if(result.sourceAccounting)for(const row of rows){row.sourceFormat=result.sourceAccounting.format;row.id='CUT-DT-'+await smart.hashText(contentPolicy.rowKey('cutting',row));}
 return JSON.parse(JSON.stringify({rows,held,sourceAccounting:result.sourceAccounting}));
}
export function businessDate(r){return smart.recordDate(r._vrtValue||r)}
export async function parseClassifiedFile(bytes,receivedAt){
 const c=context('sewing');c.contentBytes=Uint8Array.from(bytes);
 const wb=vm.runInContext("XLSX.read(contentBytes,{type:'array',raw:true,cellDates:false})",c);
 const classification=contentPolicy.classifyWorkbook(wb,c.XLSX);
 if(!classification.module)throw Error(classification.reason);
 if(classification.kind==='snapshot')throw Error('SNAPSHOT_HISTORY_ADAPTER_PENDING');
 // A neutral name prevents all existing filename-date fallbacks and filename routing.
 const {rows,held,sourceAccounting}=await parseFile(classification.module,bytes,'content.xlsx');
 if(held.length)throw Error(sourceAccounting?'CUTTING_DATE_TABS_REQUIRES_REVIEW':'SOURCE_SHEETS_HELD');
 const receipt=contentPolicy.dateFromReceived(receivedAt);let usedReceipt=false;
 for(const row of rows)if(!businessDate(row)||businessDate(row).startsWith('1900-')){if(!receipt)throw Error('BUSINESS_DATE_MISSING');row.date=receipt;usedReceipt=true;}
 return {...classification,rows,sourceAccounting,dateSource:usedReceipt?'receivedAt':'content'};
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
