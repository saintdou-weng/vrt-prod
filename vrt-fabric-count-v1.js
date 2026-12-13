/* VRT 布料／輔料盤點表辨識 v1（2026-12-12，A48）
   盤點表照片／PDF → 共用 Smart Scan（金鑰只在伺服器）→ 逐欄核對 → 存成獨立盤點紀錄（雲端 tool: fabricstock_count）。
   ・只跟 ERP 庫存快照比對差異，絕不改動快照（DB.current／DB.accessory）。
   ・看不清的數量留空＝「數量待確認」；帳上有、盤點表沒列＝「未盤到」。兩者都不當成 0。
   ・紀錄不刪除，只能「作廢」，保留歷史。 */
(function(g){
'use strict';
if(g.VRTFabricCount)return;
const TOOL_C='fabricstock_count',LSC='vrt_fabric_count_v1';
const E=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{if(v===''||v==null)return null;const n=Number(String(v).replace(/,/g,'').trim());return Number.isFinite(n)?n:null};
const fmt=v=>v==null?'—':(Math.round(v*100)/100).toLocaleString();
const nItem=v=>String(v||'').toUpperCase().replace(/\s+/g,'').trim();
const nLoc=v=>String(v||'').toUpperCase().replace(/^\s*RACK\s*/,'').replace(/[^A-Z0-9]/g,'');
const nTxt=v=>String(v||'').toUpperCase().replace(/\s+/g,' ').trim();
const nUnit=v=>{const u=String(v||'').toUpperCase().replace(/[^A-Z]/g,'');if(/^(YD|YDS|YARD|YARDS)$/.test(u))return'YD';if(/^(M|MTR|MTRS|METER|METERS|METRE|METRES)$/.test(u))return'M';if(/^(PC|PCS|PIECE|PIECES)$/.test(u))return'PCS';if(/^(KG|KGS)$/.test(u))return'KG';return u};
const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const uid=()=>'cnt'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);

const FIELDS={
 fabric:[{key:'count_date',label:'Count date written on the sheet',type:'date'},{key:'sheet_location',label:'Warehouse area / rack written in the sheet header'},
  {key:'counter',label:'Counted by (name written on the sheet)'},{key:'sheet_no',label:'Sheet number'},
  {key:'itemCode',label:'Fabric item code / fabric number of this line'},{key:'description',label:'Fabric description'},
  {key:'lotNumber',label:'Lot / dye lot / batch number'},{key:'location',label:'Location / rack of this line'},
  {key:'rolls',label:'Number of rolls counted',type:'number'},{key:'quantity',label:'Counted quantity (actual count written by hand)',type:'number'},
  {key:'unit',label:'Unit (YD, M, KG, ROLL)'},{key:'remark',label:'Remark'}],
 accessory:[{key:'count_date',label:'Count date written on the sheet',type:'date'},{key:'sheet_location',label:'Warehouse area written in the sheet header'},
  {key:'counter',label:'Counted by (name written on the sheet)'},{key:'sheet_no',label:'Sheet number'},
  {key:'itemCode',label:'Accessory item code of this line'},{key:'description',label:'Accessory description'},
  {key:'colorCode',label:'Color code'},{key:'size',label:'Size'},{key:'location',label:'Location of this line'},
  {key:'quantity',label:'Counted quantity (actual count written by hand)',type:'number'},{key:'unit',label:'Unit (PCS, CONE, YD, SET)'},{key:'remark',label:'Remark'}]};
const HK=['count_date','sheet_location','counter','sheet_no'];
const LINE={fabric:[{key:'itemCode',label:'布號 Item',w:110},{key:'description',label:'布種 Description',w:150},{key:'lotNumber',label:'缸號 Lot',w:90},{key:'location',label:'庫位 Location',w:90},{key:'rolls',label:'疋數 Rolls',type:'number',w:60},{key:'quantity',label:'實盤數量 Qty',type:'number',w:80},{key:'unit',label:'單位',w:55},{key:'remark',label:'備註',w:100}],
 accessory:[{key:'itemCode',label:'料號 Item',w:110},{key:'description',label:'料名 Description',w:150},{key:'colorCode',label:'色號',w:80},{key:'size',label:'尺寸',w:60},{key:'location',label:'庫位',w:80},{key:'quantity',label:'實盤數量 Qty',type:'number',w:80},{key:'unit',label:'單位',w:55},{key:'remark',label:'備註',w:100}]};
const ST={ok:['一致','bok'],diff:['數量差異','bbd'],qty_missing:['數量待確認','bwn'],unit_mismatch:['單位不同','bwn'],not_in_book:['盤點有・帳上無','bin'],not_counted:['帳上有・盤點表未列','bwn']};

let C={rows:[]},sel=new Set(),pulled=false,busy=false;
function loadC(){try{const j=JSON.parse(localStorage.getItem(LSC)||'{}');C={rows:Array.isArray(j.rows)?j.rows:[]}}catch(_){C={rows:[]}}}
function saveC(){try{localStorage.setItem(LSC,JSON.stringify({rows:C.rows,savedAt:new Date().toISOString()}));return true}catch(e){alert('盤點紀錄存檔失敗：'+e.message);return false}}
function batches(){const m=new Map();C.rows.forEach(r=>{let b=m.get(r.batchId);if(!b){b={id:r.batchId,countDate:r.countDate,kind:r.kind,sheetNo:r.sheetNo,sheetLocation:r.sheetLocation,counter:r.counter,files:r.files,createdAt:r.createdAt,voided:!!r.voided,rows:[]};m.set(r.batchId,b)}b.rows.push(r);if(r.voided)b.voided=true});return[...m.values()].sort((a,b)=>String(b.countDate+b.createdAt).localeCompare(a.countDate+a.createdAt))}
const gas=()=>{try{return(document.getElementById('gasUrl')||{}).value||localStorage.getItem('vrt_prod_gas_url')||(g.VRTPlatform&&g.VRTPlatform.getGasUrl())||''}catch(_){return''}};
const $=id=>document.getElementById(id);
function msg(t,cls){const m=$('fcMsg');if(m){m.textContent=t;m.className='small'+(cls?' '+cls:'')}}

async function push(){const url=gas();if(!url||!g.VRTSmartSync){msg('已存在本機；未設定雲端網址，尚未同步。');return false}
 try{const res=await g.VRTSmartSync.push({url,tool:TOOL_C,records:C.rows,meta:{summary:{rows:C.rows.length,batches:batches().length}},onStatus:t=>msg('☁↑ '+t)});
  if(res&&res.needsPull){msg('雲端有較新的盤點紀錄，請先按「☁↓ 同步」再上傳。','warn');return false}msg(`☁ 盤點紀錄已同步・上傳 ${res&&res.uploaded||0}・未變 ${res&&res.unchanged||0}`);return true}
 catch(e){msg('雲端同步失敗（資料仍在本機）：'+e.message,'warn');return false}}
async function pull(silent){const url=gas();if(!url||!g.VRTSmartSync)return false;
 try{const res=await g.VRTSmartSync.pull({url,tool:TOOL_C,localRecords:C.rows,onStatus:t=>{if(!silent)msg('☁↓ '+t)},apply:async rows=>{C.rows=rows;saveC()}});
  if(!silent)msg(res&&res.ok?`☁ 已同步・下載 ${res.downloaded||0}・未變 ${res.unchanged||0}`:'雲端尚無盤點紀錄');pulled=true;return true}
 catch(e){if(!silent)msg('同步失敗：'+e.message,'warn');return false}}

function loadReview(){if(g.VRTAiReview)return Promise.resolve();return new Promise((res,rej)=>{const s=document.createElement('script');s.src='vrt-ai-review-v1.js?v=20261212.a48';s.onload=()=>res();s.onerror=()=>rej(Error('AI 核對元件載入失敗'));document.head.appendChild(s)})}

async function scanFiles(files){
 if(busy)return;const kind=$('fcKind').value;files=[...files].filter(f=>/^image\//.test(f.type)||/\.(jpe?g|png|webp|heic|pdf)$/i.test(f.name));
 if(!files.length){msg('請選擇盤點表照片或 PDF','warn');return}
 if(files.length>10){msg('一次最多 10 個檔案，請分批','warn');return}
 busy=true;try{await loadReview();
  const all=[],previews=[];let mock=false,note='';
  for(let i=0;i<files.length;i++){const f=files[i];
   const sc=await g.VRTAiReview.scan(f,{module:kind==='fabric'?'prod-fabric':'prod-accessory',title:(kind==='fabric'?'Fabric':'Accessory')+' warehouse physical stock count sheet (stocktake)',
    hint:'One row per counted line. The counted quantity is usually handwritten; if a number is unclear or crossed out, leave it empty and mark it uncertain. Header fields repeat on every row when the page shows them.',
    fields:FIELDS[kind],maxPages:3,onProgress:(p,n)=>msg(`AI 辨識 ${f.name}（檔 ${i+1}/${files.length}・頁 ${p}/${n}）…`)});
   mock=mock||sc.mock;note=sc.note||note;sc.rows.forEach(r=>{r._file=f.name;all.push(r)});previews.push(...sc.previews)}
  const header={},hu=new Set(HK);
  all.forEach(r=>HK.forEach(k=>{if(!header[k]&&r[k]&&!r._u.includes(k)){header[k]=String(r[k]);hu.delete(k)}}));
  HK.forEach(k=>{if(!header[k])header[k]=all.map(r=>r[k]).find(Boolean)||''});
  const lines=all.filter(r=>r.itemCode||r.quantity!==''||mock).map(r=>({...r,_u:r._u.filter(k=>!HK.includes(k))}));
  msg(`AI 讀到 ${lines.length} 列，請逐欄核對。`);
  const out=await g.VRTAiReview.review({title:`AI 辨識盤點表核對（${kind==='fabric'?'布料':'輔料'}）・${files.map(f=>f.name).join('、').slice(0,80)}`,mock,note,previews,
   headerFields:[{key:'count_date',label:'盤點日期',type:'date'},{key:'sheet_location',label:'盤點區域／庫位'},{key:'counter',label:'盤點人'},{key:'sheet_no',label:'表單編號'}],
   header,headerUnsure:[...hu],lineFields:LINE[kind],lines,
   validate:(h,ls)=>!h.count_date?'請填盤點日期（看不清請對照原表，不可猜）':!ls.length?'沒有明細列':ls.some(l=>!String(l.itemCode||'').trim())?'料號空白的列請補上或刪除':ls.some(l=>String(l.quantity||'').trim()!==''&&num(l.quantity)==null)?'數量欄只能填數字；看不清請留空（會標示「數量待確認」）':''});
  if(!out){msg('已取消，沒有存任何資料。');return}
  const h=out.header,batchId=uid(),createdAt=new Date().toISOString(),names=files.map(f=>f.name).join(' | ');
  const rows=out.lines.map((l,i)=>({id:batchId+'_'+(i+1),batchId,kind,countDate:h.count_date,sheetLocation:h.sheet_location||'',counter:h.counter||'',sheetNo:h.sheet_no||'',files:names,createdAt,
   line:i+1,itemCode:String(l.itemCode||'').trim(),description:l.description||'',lotNumber:l.lotNumber||'',colorCode:l.colorCode||'',size:l.size||'',location:l.location||h.sheet_location||'',
   rolls:num(l.rolls),quantity:num(l.quantity),unit:l.unit||'',remark:l.remark||'',source:mock?'manual':'ai-scan',voided:false}));
  C.rows=C.rows.concat(rows);if(!saveC())return;sel=new Set([batchId]);
  const miss=rows.filter(r=>r.quantity==null).length;
  msg(`已存成盤點紀錄：${rows.length} 列${miss?`（${miss} 列數量待確認）`:''}。ERP 庫存快照未改動。`);
  render();await push();render();
 }catch(e){msg('辨識失敗：'+e.message,'warn')}finally{busy=false;const fi=$('fcFile');if(fi)fi.value=''}}

/* 頁面的 DB 是最上層 let，不在 window 上，用全域間接取值 */
function pageDB(){if(g.DB)return g.DB;try{return(0,eval)('typeof DB!=="undefined"?DB:null')}catch(_){return null}}
function snapSource(kind,date){const D=pageDB();const src=kind==='fabric'?(D&&D.current||[]):(D&&D.accessory||[]);return src.filter(r=>r.snapshotDate===date)}
function snapDates(kind){const D=pageDB();const src=kind==='fabric'?(D&&D.current||[]):(D&&D.accessory||[]);return[...new Set(src.map(r=>r.snapshotDate).filter(Boolean))].sort().reverse()}

function compare(){
 const bs=batches().filter(b=>sel.has(b.id)&&!b.voided);if(!bs.length)return null;
 const kind=bs[0].kind;if(bs.some(b=>b.kind!==kind))return{error:'布料和輔料的盤點紀錄請分開比對'};
 const date=$('fcSnap').value||snapDates(kind)[0];if(!date)return{error:'沒有 ERP 庫存快照可比對，請先在「智慧匯入」匯入庫存 Excel'};
 return compareFor({kind,batches:bs,date,full:$('fcFull').checked});
}
function compareFor({kind,batches:bs,date,full}){
 const snap=snapSource(kind,date);
 const cnt=bs.flatMap(b=>b.rows);
 // 比對粒度：盤點列有寫的欄位才當比對條件（布號必填；缸號、庫位、色號、尺寸有寫才比）
 const keyOf=r=>kind==='fabric'?[nItem(r.itemCode),nTxt(r.lotNumber),nLoc(r.location)]:[nItem(r.itemCode),nTxt(r.colorCode),nTxt(r.size)];
 const groups=new Map();
 cnt.forEach(r=>{const k=keyOf(r).join('|');let gr=groups.get(k);if(!gr){gr={key:keyOf(r),rows:[]};groups.set(k,gr)}gr.rows.push(r)});
 const byItem=new Map();snap.forEach(s=>{const k=nItem(s.itemCode);if(!byItem.has(k))byItem.set(k,[]);byItem.get(k).push(s)});
 const used=new Set(),out=[];
 groups.forEach(gr=>{const[it,a,b]=gr.key,cand=(byItem.get(it)||[]).filter(s=>kind==='fabric'?((!a||nTxt(s.lotNumber)===a)&&(!b||nLoc(s.location)===b)):((!a||nTxt(s.colorCode)===a)&&(!b||nTxt(s.size)===b)));
  cand.forEach(s=>used.add(s));
  const r0=gr.rows[0],cq=gr.rows.some(r=>r.quantity==null)?null:gr.rows.reduce((t,r)=>t+r.quantity,0);
  const cu=[...new Set(gr.rows.map(r=>nUnit(r.unit)).filter(Boolean))],su=[...new Set(cand.map(s=>nUnit(s.unit)).filter(Boolean))];
  const sq=cand.length?cand.reduce((t,s)=>t+(Number(s.quantity)||0),0):null;
  let st;if(!cand.length)st='not_in_book';else if(cq==null)st='qty_missing';else if(cu.length&&su.length&&(cu.length>1||su.length>1||cu[0]!==su[0]))st='unit_mismatch';else st=Math.abs(cq-sq)<=Math.max(0.01,Math.abs(sq)*0.005)?'ok':'diff';
  out.push({st,item:r0.itemCode,desc:r0.description||(cand[0]&&cand[0].description)||'',lot:kind==='fabric'?r0.lotNumber:r0.colorCode,loc:kind==='fabric'?r0.location:r0.size,
   cq,cRolls:gr.rows.reduce((t,r)=>t+(r.rolls||0),0)||null,sq,sRolls:cand.length||null,unit:(cu[0]||'')+(su.length&&su[0]!==cu[0]?' / 帳 '+su[0]:''),diff:st==='ok'||st==='diff'?cq-sq:null,lines:gr.rows.length})});
 // 帳上有、盤點表未列：只看本次盤點涵蓋的庫位（布料），或勾選「全面盤點」
 const cover=new Set(cnt.map(r=>nLoc(r.location)).filter(Boolean)),rest=snap.filter(s=>!used.has(s));
 const scope=full?rest:(kind==='fabric'&&cover.size?rest.filter(s=>cover.has(nLoc(s.location))):[]);
 const agg=new Map();scope.forEach(s=>{const k=kind==='fabric'?nItem(s.itemCode)+'|'+nLoc(s.location):nItem(s.itemCode)+'|'+nTxt(s.colorCode)+'|'+nTxt(s.size);let a=agg.get(k);if(!a){a={st:'not_counted',item:s.itemCode,desc:s.description||'',lot:kind==='fabric'?'':s.colorCode,loc:kind==='fabric'?s.location:s.size,cq:null,cRolls:null,sq:0,sRolls:0,unit:nUnit(s.unit),diff:null,lines:0};agg.set(k,a)}a.sq+=Number(s.quantity)||0;a.sRolls++});
 out.push(...agg.values());
 return{kind,date,rows:out,outside:rest.length-scope.length,cover:cover.size,full,batchCount:bs.length};
}

function render(){
 const box=$('sec-count');if(!box)return;loadC();
 const bs=batches();[...sel].forEach(id=>{if(!bs.some(b=>b.id===id))sel.delete(id)});
 if(!sel.size){const f=bs.find(b=>!b.voided);if(f)sel.add(f.id)}
 $('fcBatches').innerHTML=bs.length?`<div class="tw"><table class="listtbl"><thead><tr><th></th><th>盤點日</th><th>類別</th><th>區域／表號</th><th>列數</th><th>待確認</th><th>來源檔</th><th></th></tr></thead><tbody>${bs.map(b=>{const miss=b.rows.filter(r=>r.quantity==null).length;return`<tr style="${b.voided?'opacity:.5;text-decoration:line-through':''}"><td><input type="checkbox" data-fcsel="${E(b.id)}" ${sel.has(b.id)?'checked':''} ${b.voided?'disabled':''}></td><td>${E(b.countDate)}</td><td>${b.kind==='fabric'?'布料':'輔料'}</td><td>${E([b.sheetLocation,b.sheetNo].filter(Boolean).join('・')||'—')}</td><td class="qtycell">${b.rows.length}</td><td>${miss?`<span class="b bwn">${miss}</span>`:'0'}</td><td class="small">${E(b.files||'')}${b.counter?'<br>盤點人：'+E(b.counter):''}</td><td>${b.voided?'已作廢':`<button class="btn btn-g btn-xs" data-fcvoid="${E(b.id)}">作廢</button>`}</td></tr>`}).join('')}</tbody></table></div>`:'<div class="small">尚無盤點紀錄。上傳盤點表照片後，核對確認才會存在這裡。</div>';
 const kind=(bs.find(b=>sel.has(b.id))||{}).kind||$('fcKind').value,ds=snapDates(kind),cur=$('fcSnap').value;
 $('fcSnap').innerHTML=ds.length?ds.map(d=>`<option value="${d}"${d===cur?' selected':''}>${kind==='fabric'?'布料':'輔料'}快照 ${d}</option>`).join(''):'<option value="">無庫存快照</option>';
 const res=compare(),wrap=$('fcResult');
 if(!res){wrap.innerHTML='<div class="small">勾選上方盤點紀錄即可與 ERP 庫存快照比對。</div>';return}
 if(res.error){wrap.innerHTML=`<div class="al al-w">${E(res.error)}</div>`;return}
 const f=$('fcStatus').value,q=nTxt($('fcSearch').value),cnt=k=>res.rows.filter(r=>r.st===k).length;
 let rows=res.rows.filter(r=>(!f||r.st===f)&&(!q||nTxt([r.item,r.desc,r.lot,r.loc].join(' ')).includes(q)));
 const order={diff:0,qty_missing:1,unit_mismatch:2,not_in_book:3,not_counted:4,ok:5};rows.sort((a,b)=>order[a.st]-order[b.st]||Math.abs(b.diff||0)-Math.abs(a.diff||0)||String(a.item).localeCompare(b.item));
 const kpi=[['盤點比對項',res.rows.filter(r=>r.st!=='not_counted').length,'blue'],['一致',cnt('ok'),'green'],['數量差異',cnt('diff'),'amber'],['數量待確認',cnt('qty_missing'),'amber'],['單位不同',cnt('unit_mismatch'),'amber'],['盤點有・帳上無',cnt('not_in_book'),'violet'],['帳上有・未列',cnt('not_counted'),'amber']];
 const lotH=res.kind==='fabric'?'缸號':'色號',locH=res.kind==='fabric'?'庫位':'尺寸';
 wrap.innerHTML=`<div class="kpi-strip">${kpi.map(([l,v,c])=>`<div class="kpi ${c}"><div class="small">${l}</div><b style="font-size:20px">${v}</b></div>`).join('')}</div>
  <div class="list-note">快照 ${E(res.date)}・${res.batchCount} 份盤點表。${res.full?'全面盤點：帳上沒列到的項目都列為「未列」。':res.cover?`只檢查本次盤點涵蓋的 ${res.cover} 個庫位；其他庫位 ${res.outside} 筆帳上資料不在本次範圍，未比對。`:`盤點表沒寫庫位，帳上另有 ${res.outside} 筆不在本次範圍，未比對（如為全面盤點請勾選）。`}「—」表示沒有數字，不當成 0。</div>
  <div class="card table-card"><div class="tw"><table class="listtbl"><thead><tr><th>狀態</th><th>料號／品名</th><th>${lotH}／${locH}</th><th>實盤</th><th>帳上</th><th>差異</th><th>單位</th></tr></thead><tbody>${rows.slice(0,800).map(r=>`<tr><td><span class="b ${ST[r.st][1]}">${ST[r.st][0]}</span></td><td><div class="compound"><div class="p mono">${E(r.item)}</div><div class="s">${E(r.desc)}</div></div></td><td>${E([r.lot,r.loc].filter(Boolean).join(' / ')||'—')}</td><td class="qtycell">${fmt(r.cq)}${r.cRolls?`<div class="small">${r.cRolls} 疋</div>`:''}</td><td class="qtycell">${fmt(r.sq)}${r.sRolls&&res.kind==='fabric'?`<div class="small">${r.sRolls} 筆</div>`:''}</td><td class="qtycell" style="color:${(r.diff||0)<0?'#dc2626':(r.diff||0)>0?'#2563eb':'inherit'}">${r.diff==null?'—':(r.diff>0?'+':'')+fmt(r.diff)}</td><td>${E(r.unit)}</td></tr>`).join('')||'<tr><td colspan="7" class="small">沒有符合的項目</td></tr>'}</tbody></table></div>${rows.length>800?`<div class="small">只顯示前 800 項，完整清單請匯出 CSV。</div>`:''}</div>`;
 g.__fcLast=rows.map(r=>({...r}));g.__fcLastMeta=res;
}
function exportCsv(){const rows=g.__fcLast,res=g.__fcLastMeta;if(!rows||!rows.length){msg('沒有可匯出的比對結果','warn');return}
 const head=['狀態','料號','品名',res.kind==='fabric'?'缸號':'色號',res.kind==='fabric'?'庫位':'尺寸','實盤數量','實盤疋數','帳上數量','差異','單位','快照日'];
 const q=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
 const csv='﻿'+[head,...rows.map(r=>[ST[r.st][0],r.item,r.desc,r.lot,r.loc,r.cq==null?'':r.cq,r.cRolls||'',r.sq==null?'':r.sq,r.diff==null?'':r.diff,r.unit,res.date])].map(a=>a.map(q).join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download=`盤點差異_${res.date}_${today()}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
async function voidBatch(id){const b=batches().find(x=>x.id===id);if(!b)return;
 if(!confirm(`作廢 ${b.countDate} 這份盤點表（${b.rows.length} 列）？\n作廢後不列入比對，紀錄保留不刪除。`))return;
 const at=new Date().toISOString();C.rows.forEach(r=>{if(r.batchId===id){r.voided=true;r.voidedAt=at}});sel.delete(id);saveC();render();await push()}

function mount(){
 if($('sec-count'))return;const tabs=document.querySelector('.tabs'),anchor=$('sec-compare');if(!tabs||!anchor)return;
 const t=document.createElement('div');t.className='tab';t.id='fcTab';t.textContent='📋 盤點表';t.onclick=function(){g.goTab('count',this);open()};tabs.appendChild(t);
 const s=document.createElement('section');s.className='sec';s.id='sec-count';
 s.innerHTML=`<div class="card"><div class="ct">盤點表辨識 Stock count sheet</div>
  <div class="al al-i">拍盤點表照片或掃描 PDF，AI 讀出後逐欄核對；確認後才存成<b>獨立盤點紀錄</b>，<b>不會改動 ERP 庫存快照</b>。看不清的數字會留空並標示「數量待確認」，不當成 0。</div>
  <div class="frow"><select id="fcKind"><option value="fabric">布料盤點表</option><option value="accessory">輔料盤點表</option></select>
  <label class="btn btn-y" style="position:relative;overflow:hidden">📷 選擇照片／PDF<input id="fcFile" type="file" multiple accept="image/*,.pdf" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>
  <button class="btn btn-b" id="fcSync">☁↓ 同步</button><span id="fcMsg" class="small"></span></div>
  <div class="small">一次最多 10 個檔案；PDF 每檔讀前 3 頁。</div></div>
  <div class="card"><div class="ct">盤點紀錄 Count records</div><div id="fcBatches"></div></div>
  <div class="card"><div class="ct">與 ERP 庫存快照比對 Variance</div>
  <div class="frow"><select id="fcSnap"></select><select id="fcStatus"><option value="">全部狀態</option>${Object.entries(ST).map(([k,[l]])=>`<option value="${k}">${l}</option>`).join('')}</select>
  <label class="small"><input type="checkbox" id="fcFull"> 全面盤點（帳上沒列到的都標示）</label><input id="fcSearch" class="search" type="text" placeholder="料號 / 品名 / 缸號 / 庫位"><button class="btn btn-g" id="fcCsv">CSV</button></div>
  <div id="fcResult"></div></div>`;
 anchor.after(s);
 $('fcFile').onchange=e=>scanFiles(e.target.files);
 $('fcSync').onclick=async()=>{await pull(false);render()};
 ['fcSnap','fcStatus','fcFull'].forEach(id=>$(id).onchange=render);$('fcSearch').oninput=render;$('fcCsv').onclick=exportCsv;$('fcKind').onchange=render;
 s.addEventListener('change',e=>{const id=e.target.getAttribute&&e.target.getAttribute('data-fcsel');if(id==null)return;e.target.checked?sel.add(id):sel.delete(id);render()});
 s.addEventListener('click',e=>{const id=e.target.getAttribute&&e.target.getAttribute('data-fcvoid');if(id)voidBatch(id)});
}
async function open(){render();if(!pulled){await pull(true);render()}}
g.VRTFabricCount={mount,render,compare,compareFor,batches:()=>{loadC();return batches()},open,_rows:()=>C.rows};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})(window);
