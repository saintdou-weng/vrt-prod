/* 裝箱日報、裁剪用布明細、胚布庫存、換針日報的讀檔與合併（Paul 2026-12-27 在對話中回「同意」開放這四種）。
   讀檔用的就是網頁上那一份解析程式（直接從頁面取出，不另寫一份）。規則：
   - 裝箱、裁剪用布：同一天用新檔取代；新檔那天筆數變少就保留雲端、列待核對，其他天照匯。
   - 胚布：最新一份庫存取代上一份；同一布種沿用原編號，檔案裡沒有的布種留墓碑紀錄。
   - 換針：跟頁面同一套合併（含歷史、墓碑）；任何一天發出數和明細不符就整份不匯。 */
import fs from 'node:fs';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),read=p=>fs.readFileSync(root+p,'utf8');
export const SNAPSHOT_MODULES=new Set(['packing','cutdetail','fabricdelivery','spareparts']);
export const SNAPSHOT_ERRORS=/^(GREIGE_DATE_MISSING|GREIGE_ROWS_UNREADABLE|NEEDLE_QUANTITY_MISMATCH|NEEDLE_FILE_HAS_OTHER_DATA|FILE_YEAR_MISSING)$/;
const plain=x=>JSON.parse(JSON.stringify(x));
function between(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);if(i<0||j<0)throw Error('PAGE_PARSER_MOVED:'+a);return s.slice(i,j)}
function fnSource(s,name){
 const i=s.indexOf('function '+name+'(');if(i<0)throw Error('PAGE_PARSER_MOVED:'+name);
 const one=s.slice(i,s.indexOf('\n',i));try{new vm.Script(one);return one}catch{}
 return s.slice(i,s.indexOf('\n}',i)+2);
}
let ctx=null;
function context(){
 if(ctx)return ctx;
 const c=vm.createContext({console:{log(){},warn(){},error(){}},Date,Uint8Array,ArrayBuffer,TextDecoder,TextEncoder});c.window=c;c.globalThis=c;c.self=c;
 vm.runInContext(read('vendor/xlsx.full.min.js'),c);
 const cp=read('vrt_cut_pack_v1.html');
 vm.runInContext('var CP=(function(){'+between(cp,'const ymd=d=>','let PACK=[]')+between(cp,'function cellDate(','function parseMsgAtts(')+';return{parsePacking,parseCutting}})()',c);
 const fd=read('vrt_fabric_delivery_greige_center_v1.html');
 vm.runInContext('var GR=(function(){'+['uid','widthNum','parseGreigeWB'].map(n=>fnSource(fd,n)).join('\n')+';return{parseGreigeWB}})()',c);
 for(const f of ['vrt-data-core-v39.js','vrt-import-core-v40.js','vrt-domain-sync-v39.js'])vm.runInContext(read(f),c);
 const mt=read('vrt-maintenance-v39.js');
 vm.runInContext('var ND=(function(g){const C=g.VRTData39,D=g.VRTDomain39,L=(z,e)=>z;let PARTS=[],TXNS=[],M;const ensurePurchasePartMaster=()=>{};'+between(mt,'  const txKey=x=>','\n  const b64=buf=>')+fnSource(mt,'validateChange')
  +';return{run(p,m){PARTS=[];TXNS=[];M={...D.emptyMaintenance(),...m};const stats=mergeImport(p);return{stats,M,other:PARTS.length+TXNS.length}}}})(window)',c);
 return ctx=c;
}
const norm=v=>String(v??'').trim().replace(/\s+/g,' ');
/* 只看內容判斷是哪一種；不是這四種就回 null，走原本的流程 */
export function snapshotKind(wb,X,cuttingDateTabs){
 if(cuttingDateTabs)return 'cutdetail';
 const heads=(wb.SheetNames||[]).map(n=>X.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:false,defval:'',range:0}).slice(0,12).map(r=>r.slice(0,24).map(norm).join('|')));
 if(heads.some(h=>h.some(r=>/sewing\s*line/i.test(r)&&/ctns|carton/i.test(r)&&/self\s*key/i.test(r))))return 'packing';
 if(heads.some(h=>h.some(r=>/(?:規格|spec)/i.test(r)&&/(?:紗種|yarn)/i.test(r)&&/stock/i.test(r)&&/inventory|safety|建議/i.test(r))))return 'fabricdelivery';
 if(heads.some(h=>h.some(r=>/needles?/i.test(r))&&h.some(r=>/change|issue/i.test(r))))return 'spareparts';
 return null;
}
export const latestOf=(kind,rows,extra)=>kind==='fabricdelivery'?extra.asOf:rows.map(r=>r.date).sort().pop()||'';
/* 要從雲端讀哪些區塊：只讀會動到的 */
export function bucketsNeeded(kind,keys,rows){
 if(kind==='packing'||kind==='cutdetail'){const m=new Set(rows.map(r=>'m:'+r.date.slice(0,7)));return keys.filter(k=>m.has(k))}
 if(kind==='fabricdelivery')return keys;
 return keys.filter(k=>/^p:(maint_needle_|maint_stock_|maint_history_|maintenance_tombstones)/.test(k));
}
const iso=n=>new Date(Date.UTC(1899,11,30)+Math.round(n)*864e5).toISOString().slice(0,10);
/* 裁剪用布：沿用裁剪頁的逐日核對。件數有小數、同一張裁床重複編號不影響用布明細；
   其他（明細列有錯、合計不符、日期或表頭不符）那一天就不匯，留給人核對。 */
const TAB_OK=/^(CUTTING_FRACTIONAL_PIECE_QUANTITY|CUTTING_AMBIGUOUS_LAY_IDENTITY)$/;
export function parseSnapshot(kind,bytes,name,check=null){
 const c=context();c.input=Uint8Array.from(bytes);c.filename=String(name||'');
 if(kind==='packing'||kind==='cutdetail'){
  if(kind==='packing'&&!/20\d{2}/.test(c.filename))throw Error('FILE_YEAR_MISSING'); // 分頁只寫月日，年份要從檔名來
  const r=plain(vm.runInContext(`CP.${kind==='packing'?'parsePacking':'parseCutting'}(XLSX,XLSX.read(input,{type:'array',cellDates:true}),filename)`,c));
  if(!r.rows.length)throw Error('PARSE_ZERO_ROWS');
  if(kind==='packing')return {rows:r.rows,extra:{targets:r.targets||{}}};
  const bad=new Map();for(const h of check?.held||[]){if(TAB_OK.test(h.reason))continue;const m=/^(\d{1,2})-(\d{1,2})$/.exec(h.sheet||'');
   if(!m){if(h.reason==='CUTTING_UNRECOGNIZED_NONEMPTY_TAB')continue;throw Error('CUTTING_DATE_TABS_REQUIRES_REVIEW')}bad.set(m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0'),h.reason)}
  const isBad=d=>bad.get(d.slice(5)),heldDays=[...new Set(r.rows.map(x=>x.date).filter(isBad))].map(d=>({date:d,reason:'原表明細和合計不符'}));
  const rows=r.rows.filter(x=>!isBad(x.date));if(!rows.length)throw Error('CUTTING_DATE_TABS_REQUIRES_REVIEW');
  return {rows,extra:{heldDays}};
 }
 if(kind==='fabricdelivery'){
  c.wb=vm.runInContext("XLSX.read(input,{type:'array',cellDates:false,raw:true})",c);
  const r=plain(vm.runInContext('GR.parseGreigeWB(wb)',c));if(!r.rows.length)throw Error('PARSE_ZERO_ROWS');
  if(r.errs.length||r.rows.some(x=>!x.spec||!x.yarn||!(x.stockQty>=0)))throw Error('GREIGE_ROWS_UNREADABLE');
  const cells=c.wb.SheetNames.flatMap(n=>(vm.runInContext('XLSX.utils.sheet_to_json(wb.Sheets['+JSON.stringify(n)+'],{header:1,raw:true,defval:null})',c)[0]||[])).filter(v=>typeof v==='number'&&v>45000&&v<60000);
  const f=c.filename.match(/(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})/),dates=[...new Set(cells.map(iso))];
  const asOf=dates.length===1?dates[0]:f?f[1]+'-'+f[2]+'-'+f[3]:'';if(!asOf)throw Error('GREIGE_DATE_MISSING');
  return {rows:r.rows,extra:{asOf}};
 }
 if(kind!=='spareparts')throw Error('NEW_FORMAT_REQUIRES_APPROVAL');
 const p=plain(vm.runInContext("VRTImport40.dailyChanges(XLSX.read(input,{type:'array',raw:true,cellDates:false}),filename)||{}",c));
 if(!(p.needleChanges||[]).length)throw Error('NEW_FORMAT_REQUIRES_APPROVAL');
 if((p.needleChecks||[]).some(q=>q.errors.length))throw Error('NEEDLE_QUANTITY_MISMATCH');
 if(['parts','txns','partChanges','invoiceSummaries'].some(k=>(p[k]||[]).length))throw Error('NEEDLE_FILE_HAS_OTHER_DATA');
 return {rows:p.needleChanges,extra:{payload:p}};
}
const strip=(r,ks)=>{const o={...r};for(const k of ks)delete o[k];return o};
/* cloud＝會動到的雲端區塊；回傳 records＝合併後的全部資料列（不寫雲端） */
export function mergeSnapshot(kind,cloud,incoming,extra,meta,smart,now=new Date().toISOString()){
 const held=[...(extra.heldDays||[])];let added=0,overwritten=0;
 if(kind==='packing'||kind==='cutdetail'){
  const by=rs=>{const m=new Map();for(const r of rs){if(!m.has(r.date))m.set(r.date,[]);m.get(r.date).push(r)}return m};
  const old=by(cloud),inc=by(incoming),out=[],body=rs=>rs.map(r=>smart.stable(strip(r,['id','src','_smartBucket']))).sort().join('\n'),okDays=new Set();
  for(const [d,rs]of old)if(!inc.has(d))out.push(...rs);
  for(const [d,rs]of inc){const o=old.get(d)||[];
   if(rs.length<o.length){held.push({date:d,reason:'新檔 '+rs.length+' 筆，雲端 '+o.length+' 筆，保留雲端'});out.push(...o);continue}
   okDays.add(d);if(o.length&&body(o)===body(rs)){out.push(...o);continue}
   out.push(...rs);if(!o.length)added+=rs.length;else{overwritten+=o.length;added+=rs.length-o.length}}
  let m2=meta;if(kind==='packing'){const t={...(meta.targets||{})};for(const [d,v]of Object.entries(extra.targets||{}))if(okDays.has(d))t[d]=v;if(smart.stable(t)!==smart.stable(meta.targets||{}))m2={...meta,targets:t}}
  return {records:out,added,overwritten,held,meta:m2};
 }
 if(kind==='fabricdelivery'){
  const key=(r,seen)=>{const k=[r.sourceSheet,r.spec,r.finishedWidth,r.yarn,r.weightOz].map(v=>norm(v).toUpperCase()).join('|'),n=(seen.get(k)||0)+1;seen.set(k,n);return k+'#'+n};
  const dead=new Map(cloud.filter(r=>r.syncType==='tombstone').map(r=>[r.id,String(r.deletedAt||'')])),alive=r=>!(dead.has(r.id)&&dead.get(r.id)>=String(r.updatedAt||''));
  const live=cloud.filter(r=>r.syncType==='greige'&&alive(r)),rest=cloud.filter(r=>r.syncType!=='greige'||!alive(r));
  if(live.length&&incoming.length<live.length*0.5)return {records:cloud,added:0,overwritten:0,held:[{reason:'新檔只有 '+incoming.length+' 種布，雲端 '+live.length+' 種，少一半以上'}],meta};
  const s1=new Map(),byKey=new Map(live.map(r=>[key(r,s1),r])),s2=new Map(),out=[...rest];
  for(const r of incoming){const k=key(r,s2),o=byKey.get(k);byKey.delete(k);
   if(!o){added++;out.push({...r,syncType:'greige',updatedAt:now});continue}
   const next={...o,...strip(r,['id'])};if(smart.stable(next)===smart.stable(o)){out.push(o);continue}
   overwritten++;out.push({...next,updatedAt:now})}
  for(const o of byKey.values())out.push({id:o.id,deletedAt:now,updatedAt:now,deletedBy:'headless-v1',syncType:'tombstone',entityType:'greige',deleted:true,_smartBucket:'00-tombstones'});
  return {records:out,added,overwritten,held,meta};
 }
 const c=context(),kinds=['stockReports','needleChanges','tombstones','editHistory'],ent=new Set(kinds.map(k=>'maintenance.'+k));
 if(cloud.some(r=>!ent.has(r._vrtEntity)))throw Error('NEEDLE_CLOUD_LAYOUT');
 const m={};for(const k of kinds)m[k]=cloud.filter(r=>r._vrtEntity==='maintenance.'+k).map(r=>r._vrtValue);
 c.p=plain(extra.payload);c.m=plain(m);const r=vm.runInContext('ND.run(p,m)',c);if(r.other)throw Error('NEEDLE_FILE_HAS_OTHER_DATA');
 c.M2=r.M;const rows=plain(vm.runInContext("VRTDomain39.pack('spareparts',{maintenance:M2})",c)).filter(x=>ent.has(x._vrtEntity));
 const before=new Map(cloud.map(x=>[x.id,x]));
 const records=rows.map(x=>{const o=before.get(x.id);if(!o){if(x._vrtEntity==='maintenance.needleChanges')added++;return x}
  if(smart.stable(o._vrtValue)===smart.stable(x._vrtValue))return o;if(x._vrtEntity==='maintenance.needleChanges')overwritten++;return x});
 return {records,added,overwritten,held,meta};
}
