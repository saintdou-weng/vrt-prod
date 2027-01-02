/* 每週未交訂單、月出貨排程、客戶統計、OBD 工序檔的讀檔與合併（Paul 2027-01-02「有什麼缺口都補上…100%自動化匯入…別覆蓋歷史資料」）。
   讀檔用的就是網頁上那一份解析程式（直接從頁面取出，不另寫一份）。規則：
   - 每週未交訂單：一週一客戶一筆；新的一週加進去，舊的週不動。同一週重寄、數字不同時才更新那一週，較早的週只列待核對。
   - 月出貨排程：跟頁面一樣只新增／更新，檔案裡沒有的排程保留；更新前把舊排程存進版本紀錄。
   - 客戶統計：整份快照（Paul 2026-12-25 同意整份取代）；換之前把舊總表留進歷史。筆數比雲端少就停下來，不取代。
   - OBD 工序：跟 IE 頁自動匯入同一套（Paul 2026-12-25「為什麼 IE 要等我」）：另存新版本、舊版保留、同內容略過；Pending 檔一律待核，不會自動核准。 */
import fs from 'node:fs';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),read=p=>fs.readFileSync(root+p,'utf8');
export const REPORT_MODULES=new Set(['orders','monthship','custstats','ie']);
export const REPORT_ERRORS=/^(WEEKLY_TOTAL_MISMATCH|CUSTSTATS_TOTAL_MISMATCH|IE_REPORT_NEEDS_PAGE|IE_NO_OPERATIONS|IE_STYLE_MISSING)$/;
export const toolOf=m=>({containers:'people',ie:'smv',supdocs:'podelivery_supdocs'}[m]||m);
const plain=x=>JSON.parse(JSON.stringify(x));
function between(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);if(i<0||j<0)throw Error('PAGE_PARSER_MOVED:'+a);return s.slice(i,j)}
let ctx=null;
function context(){
 if(ctx)return ctx;
 const c=vm.createContext({console:{log(){},warn(){},error(){}},Date,Uint8Array,ArrayBuffer,TextDecoder,TextEncoder});c.window=c;c.globalThis=c;c.self=c;
 vm.runInContext(read('vendor/xlsx.full.min.js'),c);
 const ms=read('vrt_monthly_shipping_control_center_v1.html');
 vm.runInContext('var MS=(function(){let IMPORT_QA=[];'+between(ms,'const $=id=>','function toast(').replace(/^const \$=id=>document\.getElementById\(id\),/,'const ')
  +between(ms,'function ymd(d)','async function save()')+between(ms,'function hash(s)','async function importFile(')
  +'function sum(rs,k){return rs.reduce((s,r)=>s+num(r[k]),0)}return{parse:(wb,n)=>{const rows=parseWorkbook(wb,n);return{rows,qa:IMPORT_QA}},dedupeRows,rowIdentity}})()',c);
 const cs=read('vrt_customer_statistics_control_center_v1.html');
 vm.runInContext('var CS=(function(){const num=v=>{let n=Number(String(v??"").replace(/,/g,""));return Number.isFinite(n)?n:0};'
  +between(ms,'function ymd(d)','async function save()')+"const CS_SHEETS=['DASHBOARD','ALL CUSTOMER'];"
  +between(cs,'function csTrimRef(','function csParseInWorker(')+between(cs,'function parseDashboard(','async function importFile(')
  +'return{parse(input){const s=csRowsFromWorkbook(XLSX.read(input,{type:"array",cellDates:false,raw:true,sheets:CS_SHEETS}),XLSX);if(!s.DASHBOARD||!s["ALL CUSTOMER"])throw new Error("PARSE_UNRECOGNIZED");return{...parseDashboard(s.DASHBOARD),details:parseDetails(s["ALL CUSTOMER"])}}}})()',c);
 vm.runInContext(read('shared/orders-parsers.js'),c);
 for(const f of ['vrt-data-core-v39.js','vrt-domain-sync-v39.js'])vm.runInContext(read(f),c);
 const ie=read('ie_smv_report_v2_1.html');
 vm.runInContext('var IE=(function(){var lang="zh",state=VRTData39.initIE({});'+between(ie,'var I18N={','var DB_NAME=')+between(ie,'function clone(v)','function changeOf(')+between(ie,'function unionList(','function operationNote(')
  +between(ie,'function normalize(v)','function exportCSV39(')+';return{use(s){state=VRTData39.initIE(s)},detect:detectOperationWorkbook,other:(wb,f)=>!!ownExport39(wb,f)||detectIEMasterWorkbook(wb,f).length>0||detectComplexWorkbook(wb,f).length>0||detectUpdateWorkbook(wb,f).length>0}})()',c);
 return ctx=c;
}
/* 只看內容判斷是哪一種；不是這三種就回 null */
export function reportKind(wb,X){
 const names=(wb.SheetNames||[]).map(n=>String(n).trim().toUpperCase());
 if(names.includes('DASHBOARD')&&names.includes('ALL CUSTOMER'))return 'custstats';
 const rows=(wb.SheetNames||[]).map(n=>X.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:false,defval:'',range:0}).slice(0,16).map(r=>r.slice(0,24).map(v=>String(v??'').replace(/\s+/g,' ').trim().toUpperCase()).join('|')));
 if(rows.some(s=>s.some(r=>r.includes('CUSTOMER')&&r.includes('TOTAL PIECES')&&r.includes('TOTAL CARTON'))))return 'monthship';
 if(rows.some(s=>s.some(r=>/OPERATION (DESCRIPTION|NAME)|工序說明|工序名稱/.test(r)&&r.includes('SMV'))))return 'ie';
 return null;
}
const ISO=/^\d{4}-\d{2}-\d{2}$/;
export function parseReport(kind,bytes,name){
 const c=context();c.input=Uint8Array.from(bytes);c.filename=String(name||'');
 if(kind==='monthship'){
  const r=plain(vm.runInContext("MS.parse(XLSX.read(input,{type:'array',cellDates:false,raw:true}),filename)",c));
  if(!r.rows.length)throw Error('PARSE_ZERO_ROWS');
  if(r.rows.some(x=>!/^20\d{2}-(0[1-9]|1[0-2])$/.test(x.month)||(x.date&&!ISO.test(x.date))))throw Error('BUSINESS_DATE_MISSING');
  return {rows:r.rows,extra:{qa:r.qa}};
 }
 if(kind==='custstats'){
  const d=plain(vm.runInContext('CS.parse(input)',c)),rows=d.details;delete d.details;
  if(!rows.length||!d.customers.length)throw Error('PARSE_ZERO_ROWS');
  if(!ISO.test(d.snapshotDate||''))throw Error('BUSINESS_DATE_MISSING');
  // 總表和明細要對得上（同一份檔的兩個地方）；差超過 0.5% 就不匯
  const sum=k=>rows.reduce((n,r)=>n+(Number(r[k])||0),0);
  if(d.overall)for(const k of ['orderQty','completedQty','balanceQty','cuttingWip','fgPcs','actualNotSewn'])if(Math.abs(sum(k)-d.overall[k])>Math.max(5,d.overall[k]*0.005))throw Error('CUSTSTATS_TOTAL_MISMATCH');
  return {rows,extra:{summaryData:d}};
 }
 if(kind==='ie')return {rows:ieCandidates(bytes,c.filename,{},'').map(x=>({style:x.style.style,operations:x.operations.length})),extra:{}};
 if(kind!=='orders')throw Error('NEW_FORMAT_REQUIRES_APPROVAL');
 const r=plain(vm.runInContext("parseWeekly(input.buffer,'',filename)",c)||{});
 if(!(r.snapshots||[]).length)throw Error('PARSE_ZERO_ROWS');
 if(!ISO.test(r.asOf||''))throw Error('BUSINESS_DATE_MISSING');
 // 客戶加總要等於原表的 Total Order Backlog by Type
 const t=plain(vm.runInContext("(()=>{const wb=XLSX.read(new Uint8Array(input),{type:'array'});for(const n of wb.SheetNames)for(const r of XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:null}))if(/^total order backlog by type/i.test(String(r[1]||'').trim()))return r.slice(0,12).map(x=>typeof x==='number'?x:null);return []})()",c));
 for(const [k,i]of [['totalOpenCtns',7],['producedCtns',8],['openAmount',11]])if(t[i]!=null&&Math.abs(r.snapshots.reduce((n,x)=>n+x[k],0)-t[i])>Math.max(1,Math.abs(t[i])*0.001))throw Error('WEEKLY_TOTAL_MISMATCH');
 return {rows:r.snapshots,extra:{asOf:r.asOf}};
}
/* OBD 要對照平台現有的款式才知道之前的 SMV 和客戶，所以合併時再用雲端資料讀一次 */
function ieCandidates(bytes,name,ie,received){
 const c=context();c.input=Uint8Array.from(bytes);c.ieState=plain(ie);c.ieFile={name,lastModified:Date.parse(received)||0};
 vm.runInContext("IE.use(ieState);ieWb=XLSX.read(input,{type:'array',raw:true,cellDates:true,cellNF:false,cellText:false})",c);
 if(vm.runInContext('IE.other(ieWb,ieFile)',c))throw Error('IE_REPORT_NEEDS_PAGE');
 const found=plain(vm.runInContext('IE.detect(ieWb,ieFile)',c));
 if(!found.length)throw Error('IE_NO_OPERATIONS');
 if(found.some(x=>!x.style?.style||x.style.style==='TO-CONFIRM'))throw Error('IE_STYLE_MISSING');
 return found;
}
const WEEK_FIELDS=['garment','apron','topNapkin','fabric','totalOpenCtns','producedCtns','unproducedCtns','openSmv','openAmount','remark'];
export const reportDateOf=(kind,rows,extra)=>kind==='ie'?'':kind==='orders'?extra.asOf:kind==='custstats'?extra.summaryData.snapshotDate:rows.map(r=>r.date||r.month+'-01').sort().pop()||'';
/* 要從雲端讀哪些區塊 */
export const reportBuckets=(kind,keys,extra)=>kind==='orders'?keys.filter(k=>k==='p:weekly_'+extra.asOf.slice(0,7)):kind==='ie'?keys.filter(k=>/^p:ie_(updates|styles|operations|importlog|tombstones)/.test(k)):keys;
/* cloud＝讀回來的雲端區塊；回傳 records＝這些區塊合併後的全部資料列（不寫雲端） */
export function mergeReport(kind,cloud,incoming,extra,meta,smart,{name,hash,keys=[],bytes,received='',now=new Date().toISOString()}={}){
 const c=context(),held=[];let added=0,overwritten=0;
 if(kind==='orders'){
  c.wk=plain(incoming);c.src={file:name};
  const rows=plain(vm.runInContext("wk.map(s=>ordEnvelope('weekly_snapshots',{...s,source_file:src.file}))",c)),seen=new Set(),old=new Map(cloud.map(r=>[r.id,r])),out=new Map(old);
  // 雲端已有更晚的一週：這一週已是歷史，只補缺的客戶，不改原有數字
  const later=keys.some(k=>/^p:weekly_\d{4}-\d{2}$/.test(k)&&k.slice(9)>extra.asOf.slice(0,7))||cloud.some(r=>String(r._vrtValue?.as_of_date||'')>extra.asOf);
  for(const r of rows){
   // 同一家客戶的第二列（例如 CMT）跟網頁一樣以第一列為準；有數字才列待核對
   if(seen.has(r.id)){if(WEEK_FIELDS.some(k=>typeof r._vrtValue[k]==='number'&&r._vrtValue[k]))held.push({style:r._vrtValue.customer,date:extra.asOf,reason:'同一家客戶有兩列'});continue}seen.add(r.id);
   const o=old.get(r.id),v=r._vrtValue;
   if(!o){added++;out.set(r.id,{...r,updatedAt:now,_vrtValue:{...v,source_hash:hash,imported_at:now}});continue}
   if(!WEEK_FIELDS.some(k=>String(o._vrtValue[k]??'')!==String(v[k]??'')))continue;
   if(later){held.push({style:v.customer,date:extra.asOf,reason:'歷史週數字不同，保留雲端'});continue}
   overwritten++;out.set(r.id,{...o,updatedAt:now,_vrtValue:{...o._vrtValue,...v,source_hash:hash,imported_at:o._vrtValue.imported_at||now,updated_at:now}});
  }
  return {records:[...out.values()],added,overwritten,held,meta};
 }
 if(kind==='monthship'){
  c.a=plain(cloud);c.b=plain(incoming);
  const before=new Map(plain(vm.runInContext('MS.dedupeRows(a)',c)).map(r=>[r.id,r])),records=plain(vm.runInContext('MS.dedupeRows([...a,...b])',c));
  for(const r of records){const o=before.get(r.id);if(!o)added++;else if(smart.stable(o)!==smart.stable(r))overwritten++}
  if(!added&&!overwritten)return {records:cloud,added,overwritten,held,meta};
  const sum=k=>records.reduce((n,r)=>n+(Number(r[k])||0),0);
  const versions=[{savedAt:meta.savedAt||'',source:meta.source||'Cloud',records:plain(cloud)}].concat(Array.isArray(meta.versions)?meta.versions:[]).slice(0,12);
  return {records,added,overwritten,held,meta:{...meta,source:name,savedAt:now,qa:extra.qa||[],versions,summary:{months:[...new Set(records.map(r=>r.month))].sort(),pieces:sum('pieces'),cartons:sum('cartons')}}};
 }
 if(kind==='ie'){
  if(cloud.some(r=>!/^ie\./.test(r._vrtEntity||'')))throw Error('IE_BUCKET_SCHEMA_MISMATCH');
  const ie0={};for(const r of cloud)(ie0[r._vrtEntity.slice(3)]??=[]).push(r._vrtValue);
  const found=ieCandidates(bytes,name,ie0,received);let versions=0,operations=0;
  c.ieS=plain(ie0);vm.runInContext('VRTData39.initIE(ieS)',c);
  for(const x of found){
   if(/pending/i.test(x.fileStatus||'')&&x.style.approval==='approved')x.style.approval='pending';
   c.cand=x;const t=vm.runInContext('VRTData39.insertIE(ieS,cand)',c);added+=t.added;versions+=t.versions;operations+=t.operations;
  }
  if(!added)return {records:cloud,added,overwritten,held,meta,stats:{versions,operations}};
  const before=new Map(cloud.map(r=>[r.id,r])),rows=plain(vm.runInContext("VRTDomain39.pack('smv',{snaps:[],ie:ieS})",c));
  const records=rows.map(r=>{const o=before.get(r.id);if(!o)return r;if(smart.stable(o._vrtValue)===smart.stable(r._vrtValue))return o;overwritten++;return {...r,_smartBucket:o._smartBucket||r._smartBucket}});
  return {records,added,overwritten,held,meta,stats:{versions,operations}};
 }
 // 客戶統計：整份快照
 const body=rs=>rs.map(r=>smart.stable(r)).sort().join('\n');
 if(body(cloud)===body(incoming))return {records:cloud,added,overwritten,held,meta};
 const old=new Map(cloud.map(r=>[String(r.id),r]));for(const r of incoming){const o=old.get(String(r.id));if(!o)added++;else if(smart.stable(o)!==smart.stable(r))overwritten++}
 const s=extra.summaryData,o=s.overall||{},was=meta.summaryData||{};
 const history=(was.snapshotDate?[{snapshotDate:was.snapshotDate,source:was.source||'',overall:was.overall||null,customers:was.customers||[]}]:[]).concat((meta.history||[]).filter(h=>h.snapshotDate!==was.snapshotDate)).slice(0,52);
 const summary={orderQty:o.orderQty||0,completedQty:o.completedQty||0,balanceQty:o.balanceQty||0,cuttingWip:o.cuttingWip||0,fgPcs:o.fgPcs||0,noFabric:o.noFabric||0,snapshotDate:s.snapshotDate};
 return {records:incoming,added,overwritten,held,replace:true,meta:{...meta,summaryData:{...s,details:[],source:name,savedAt:now},summary,history}};
}
