/* VRT 輔料收發紀錄 v1（2026-12-13）
   Paul 12/12：輔料也做跟布一樣的收發紀錄，並連動照片。
   ・來源：倉庫每日 Excel「TRIM RECEIPT AND TRACING REPORT」（收料）與「TRIM ISSUANCE AND TRACING REPORT」（發料），每月一個分頁。
   ・獨立帳：雲端 tool fabricstock_trim；不改輔料庫存快照（DB.accessory）。
   ・同一列重複匯入不會重複計算；看不清或空白的數量、日期不猜，列在「待確認」不入帳。
   ・照片：每個料號連到原本的輔料照片（VRTPhotos domain accessory），可直接在料號頁補照片。
   ・紀錄不刪除，只能作廢並保留原值。 */
(function(g){
'use strict';
if(g.VRTTrimMove)return;
const TOOL_T='fabricstock_trim',IDB='vrt_trim_move_v1',ST='kv',KEY='rows';
const E=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const T=v=>String(v==null?'':v).replace(/\s+/g,' ').trim();
const U=v=>T(v).toUpperCase();
const F=n=>n==null||!isFinite(n)?'—':(Math.round(n*100)/100).toLocaleString();
const $=id=>document.getElementById(id);
const MV={receipt:'📥 收料 Receipt',issue:'📤 發料 Issue'};
let R=[],pending=null,ready=null,busy=false,openCode='';

/* ---------- 本機儲存（IndexedDB，資料量約 2 萬筆，不放 localStorage） ---------- */
function idb(){return new Promise((res,rej)=>{const q=indexedDB.open(IDB,1);q.onupgradeneeded=()=>q.result.createObjectStore(ST);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function loadL(){try{const d=await idb();return await new Promise(res=>{const q=d.transaction(ST,'readonly').objectStore(ST).get(KEY);q.onsuccess=()=>{d.close();res(Array.isArray(q.result)?q.result:[])};q.onerror=()=>{d.close();res([])}})}catch(_){return[]}}
async function saveL(){const d=await idb();await new Promise((res,rej)=>{const t=d.transaction(ST,'readwrite');t.objectStore(ST).put(R,KEY);t.oncomplete=()=>{d.close();res()};t.onerror=()=>{d.close();rej(t.error)}})}

/* ---------- 雲端（共用 VRTSmartSync，增量） ---------- */
const gas=()=>{try{return($('gasUrl')||{}).value||localStorage.getItem('vrt_prod_gas_url')||(g.VRTPlatform&&g.VRTPlatform.getGasUrl())||''}catch(_){return''}};
function msg(t,cls){const m=$('tmMsg');if(m){m.textContent=t;m.className='small'+(cls?' '+cls:'')}}
async function push(){const url=gas();if(!url||!g.VRTSmartSync){msg('已存在本機；未設定雲端網址，尚未同步。','warn');return false}
 try{const res=await g.VRTSmartSync.push({url,tool:TOOL_T,records:R,meta:{summary:summary()},onStatus:t=>msg('☁↑ '+t)});
  if(res&&res.needsPull){msg('雲端有較新的收發紀錄，請先按「☁↓ 同步」。','warn');return false}
  msg(`☁ 輔料收發已同步・上傳 ${res&&res.uploaded||0}・未變 ${res&&res.unchanged||0}`);return true}catch(e){msg('雲端同步失敗（資料仍在本機）：'+e.message,'warn');return false}}
async function pull(silent){const url=gas();if(!url||!g.VRTSmartSync)return false;
 try{const res=await g.VRTSmartSync.pull({url,tool:TOOL_T,localRecords:R,onStatus:t=>{if(!silent)msg('☁↓ '+t)},apply:async rows=>{R=rows;await saveL()}});
  if(!silent)msg(res&&res.ok?`☁ 已同步・下載 ${res.downloaded||0}・未變 ${res.unchanged||0}`:'雲端尚無輔料收發紀錄');render();return true}
 catch(e){if(!silent)msg('同步失敗：'+e.message,'warn');return false}}
function summary(){const a=R.filter(r=>!r.voided);return{rows:a.length,receipt:a.filter(r=>r.movement==='receipt').length,issue:a.filter(r=>r.movement==='issue').length,last:a.reduce((m,r)=>r.date>m?r.date:m,'')}}

/* ---------- Excel 解析 ---------- */
const pad=n=>String(n).padStart(2,'0');
function ymd(v){if(v==null||v==='')return'';if(v instanceof Date&&!isNaN(v))return`${v.getFullYear()}-${pad(v.getMonth()+1)}-${pad(v.getDate())}`;
 if(typeof v==='number'&&v>20000&&v<80000){const d=new Date(Math.round((v-25569)*864e5));return`${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`}
 const s=T(v);let m=s.match(/^(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})/);if(m)return`${m[1]}-${pad(m[2])}-${pad(m[3])}`;
 m=s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](20\d{2})$/);if(m)return`${m[3]}-${pad(m[2])}-${pad(m[1])}`;return''}
const qty=v=>{if(v==null||v==='')return null;if(typeof v==='number')return isFinite(v)?v:null;const s=T(v).replace(/,/g,'');return/^-?\d+(\.\d+)?$/.test(s)?Number(s):null};
function hash(s){let h1=0x811c9dc5,h2=0x1234567;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);h1=Math.imul(h1^c,16777619);h2=Math.imul(h2^c,2246822507)}return(h1>>>0).toString(36)+(h2>>>0).toString(36)}
function parseBook(wb,file){
 const out=[],bad=[];let kind='',sheets=0;
 wb.SheetNames.forEach(sn=>{
  const a=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,raw:true,defval:null});
  const h=a.findIndex(r=>r&&r.some(v=>U(v)==='DATE')&&r.some(v=>U(v)==='TRIM ITEMS'));if(h<0)return;
  const top=a.slice(0,h).flat().map(U).join(' ');const hdr=a[h].map(U),sub=(a[h+1]||[]).map(U);
  const names=hdr.map((x,i)=>sub[i]||x);const col=(...n)=>{for(const x of n){const i=names.indexOf(x);if(i>=0)return i}return -1};
  const isIssue=names.includes('QTY ISSUED')||/ISSU/.test(top),k=isIssue?'issue':'receipt';
  if(kind&&kind!==k){bad.push({sheet:sn,row:h+1,why:'同一檔案混有收料和發料格式，略過此分頁'});return}kind=k;sheets++;
  const c={date:col('DATE'),line:col('LINE','FOR'),cust:col('CUSTOMER'),po:col('PO#','PO'),style:col('STYLE NO','STYLE'),item:col('TRIM ITEMS'),desc:col('TRIM DESCRIPTION'),
   color:col('COLOR','COLOUR'),size:col('SIZE'),req:col('QTY REQUESTED'),q:isIssue?col('QTY ISSUED'):col('RECEIPT','QUANTITY'),unit:col('UNIT'),sup:col('SUPPLIER'),doc:col('DOC NO.','DOC NO'),file:col('DOC. FILING LOCATION','FILING LOCATION'),rem:col('REMARKS')};
  const seen=new Map();
  for(let i=h+2;i<a.length;i++){const r=a[i]||[],v=j=>j>=0?r[j]:null;
   const item=U(v(c.item)),desc=T(v(c.desc)),d=ymd(v(c.date)),q=qty(v(c.q));
   if(!item&&!desc&&q==null&&!d)continue;
   if(!item&&!desc)continue;
   const row={sheet:sn,row:i+1,item:item||'',desc};
   if(!d){bad.push({...row,why:'沒有日期，不猜'});continue}
   if(d<'2015-01-01'||d>'2035-12-31'){bad.push({...row,why:'日期看起來不對（'+d+'），不猜'});continue}
   if(q==null){bad.push({...row,why:'數量空白或不是數字（原值：'+T(v(c.q))+'），不猜'});continue}
   if(q<0){bad.push({...row,why:'數量是負數（'+q+'），請確認'});continue}
   const rec={movement:k,date:d,line:T(v(c.line)),customer:T(v(c.cust)),po:T(v(c.po)),style:T(v(c.style)),itemCode:item,description:desc,color:T(v(c.color)),size:T(v(c.size)),
    qtyRequested:isIssue?qty(v(c.req)):null,quantity:q,unit:U(v(c.unit))||'PCS',supplier:T(v(c.sup)),docNo:T(v(c.doc)),filingLocation:T(v(c.file)),remarks:T(v(c.rem)),
    noCode:!item,sourceFile:file,sourceSheet:sn,sourceRow:i+1};
   /* 內容相同的列：用出現次序區分，重複匯入同一份檔案不會多算 */
   const base=[k,d,item,U(desc),U(rec.color),U(rec.size),q,rec.unit,U(rec.po),U(rec.docNo),U(rec.line),U(rec.customer),U(rec.style)].join('|');const n=(seen.get(base)||0)+1;seen.set(base,n);
   rec.id='TM-'+hash(base+'#'+n);out.push(rec)}});
 return{kind,rows:out,bad,sheets}}

/* ---------- 篩選（同類 OR、跨類 AND；選項依其他條件連動） ---------- */
const FILTERS=[['tmMove','movement',r=>MV[r.movement]],['tmMonth','month',r=>r.date.slice(0,7)],['tmCust','customer',r=>r.customer||'（未填客戶）'],['tmSup','supplier',r=>r.supplier||'（未填供應商）'],['tmLine','line',r=>r.line||'（未填組別）']];
const vals=id=>{const el=$(id);return el?[...el.selectedOptions].map(o=>o.value).filter(Boolean):[]};
function pass(r,skip){for(const [id,,fn] of FILTERS){if(id===skip)continue;const v=vals(id);if(v.length&&!v.includes(String(fn(r))))return false}
 const q=U(($('tmSearch')||{}).value);if(q&&![r.itemCode,r.description,r.po,r.style,r.color,r.size,r.docNo,r.customer,r.supplier].join(' ').toUpperCase().includes(q))return false;
 if(($('tmNoPhoto')||{}).checked&&(r.noCode||hasPhoto(r.itemCode)))return false;return true}
function fillOptions(){const live=R.filter(r=>!r.voided);
 for(const [id,,fn] of FILTERS){const el=$(id);if(!el)continue;const keep=new Set(vals(id));const opts=[...new Set(live.filter(r=>pass(r,id)).map(r=>String(fn(r))))].sort();
  if(id==='tmMonth')opts.reverse();keep.forEach(v=>{if(!opts.includes(v))opts.unshift(v)});
  const sig=opts.join('\u0001');if(el.dataset.sig===sig)continue;el.dataset.sig=sig;
  el.innerHTML=opts.map(v=>`<option value="${E(v)}"${keep.has(v)?' selected':''}>${E(v)}</option>`).join('');try{el._vrtMfRepaint&&el._vrtMfRepaint()}catch(_){}}}
const photoOf=code=>{try{return code&&g.VRTPhotos?g.VRTPhotos.summary('accessory',code):null}catch(_){return null}};
const hasPhoto=code=>{const p=photoOf(code);return!!(p&&p.cover)};
function filtered(){return R.filter(r=>!r.voided&&pass(r))}

/* ---------- 畫面 ---------- */
function css(){if($('tmCss'))return;const s=document.createElement('style');s.id='tmCss';s.textContent=`
#sec-trim .tm-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0}
#sec-trim .tm-kpi{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:10px;cursor:pointer;text-align:left}
#sec-trim .tm-kpi b{display:block;font-size:20px}#sec-trim .tm-kpi small{color:#64748b}
#sec-trim .tm-kpi.on{outline:2px solid #2563eb}
#sec-trim .tm-f{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#sec-trim .tm-f>*{min-height:40px}
#sec-trim .tm-tw{overflow:auto;max-height:70vh;border:1px solid #e2e8f0;border-radius:10px}
#sec-trim table{border-collapse:separate;border-spacing:0;width:100%;font-size:13px}
#sec-trim th{position:sticky;top:0;background:#f1f5f9;z-index:2;text-align:left;padding:6px;white-space:nowrap}
#sec-trim td{padding:6px;border-top:1px solid #eef2f7;vertical-align:middle}
#sec-trim td.code,#sec-trim th.code{position:sticky;left:0;background:#fff;z-index:1;white-space:nowrap}#sec-trim th.code{z-index:3;background:#f1f5f9}
#sec-trim td.n{text-align:right;white-space:nowrap}
#sec-trim .tm-ph{width:38px;height:38px;border-radius:8px;object-fit:cover;vertical-align:middle;margin-right:6px;background:#f1f5f9}
#sec-trim .tm-miss{display:inline-block;width:38px;text-align:center;font-size:11px;color:#b45309;margin-right:6px}
#sec-trim tr.click{cursor:pointer}#sec-trim tr.click:hover td{background:#f8fafc}
#sec-trim .rc{color:#059669}#sec-trim .is{color:#dc2626}
.tm-mask{position:fixed;inset:0;z-index:99960;background:rgba(2,6,23,.5);display:flex;padding:8px}
.tm-box{margin:auto;width:min(980px,100%);max-height:100%;overflow:auto;background:#f8fafc;border-radius:16px;padding:12px;font:14px/1.45 system-ui,-apple-system,"Segoe UI","Noto Sans TC","Noto Sans Khmer",sans-serif}
.tm-box h3{margin:4px 0 8px}.tm-box .tm-tw{overflow:auto;max-height:50vh}
@media(max-width:640px){#sec-trim .tm-f>select,#sec-trim .tm-f>input{flex:1 1 100%}}`;document.head.appendChild(s)}
function mount(){
 if($('sec-trim'))return true;const after=$('sec-movements')||$('sec-accessory');const tabAfter=$('movementTab43')||[...document.querySelectorAll('.tab')].find(t=>/輔料庫存|Accessor/.test(t.textContent));
 if(!after||!tabAfter)return false;css();
 tabAfter.insertAdjacentHTML('afterend','<div class="tab" id="trimTab" onclick="goTab(\'trim\',this);VRTTrimMove.open()">🧷 輔料收發</div>');
 after.insertAdjacentHTML('afterend',`<section class="sec" id="sec-trim">
 <div class="card"><div class="ct">🧷 輔料收發紀錄 / Trim Receipt &amp; Issue</div>
  <p class="small">匯入倉庫每日的 Trim Receipt（收料）和 Trim Issuance（發料）Excel，每月分頁都會讀。這是獨立的收發帳，不會改動「輔料庫存」快照。數量或日期空白、看不清的列不猜，列在待確認。點料號可看照片和全部進出。</p>
  <div class="tm-f"><label class="btn btn-y" style="cursor:pointer">📂 匯入收料／發料 Excel<input id="tmFile" type="file" accept=".xlsx,.xls" multiple hidden></label>
   <button class="btn btn-g" id="tmPull">☁↓ 同步</button><button class="btn btn-g" id="tmCsv">↓ CSV</button><button class="btn btn-g" id="tmXlsx">↓ Excel</button><button class="btn btn-g" id="tmPrint">🖨 列印</button></div>
  <div id="tmMsg" class="small"></div><div id="tmPreview"></div></div>
 <div class="card"><div class="tm-f"><input id="tmSearch" class="search" type="search" placeholder="料號 / 品名 / PO / 款號 / 色 / 尺寸 / 單號">
  <select id="tmMove" multiple data-vrt-multi data-vrt-key="trim_move" data-placeholder="收料／發料"></select>
  <select id="tmMonth" multiple data-vrt-multi data-vrt-key="trim_month" data-placeholder="月份"></select>
  <select id="tmCust" multiple data-vrt-multi data-vrt-key="trim_cust" data-placeholder="客戶"></select>
  <select id="tmSup" multiple data-vrt-multi data-vrt-key="trim_sup" data-placeholder="供應商"></select>
  <select id="tmLine" multiple data-vrt-multi data-vrt-key="trim_line" data-placeholder="組別"></select>
  <label class="small"><input type="checkbox" id="tmNoPhoto"> 只看缺照片</label></div>
  <div id="tmKpis" class="tm-kpis"></div>
  <h4>每個料號的收發 Summary by item</h4><div class="tm-tw" id="tmSum"></div>
  <h4>收發明細 Detail（最新在上）</h4><div class="tm-tw" id="tmDet"></div></div></section>`);
 $('tmFile').addEventListener('change',e=>{readFiles(e.target.files);e.target.value=''});
 $('tmPull').onclick=()=>pull(false);$('tmCsv').onclick=()=>exportFile('csv');$('tmXlsx').onclick=()=>exportFile('xlsx');$('tmPrint').onclick=printView;
 ['tmSearch','tmNoPhoto',...FILTERS.map(f=>f[0])].forEach(id=>{const el=$(id);el.addEventListener(id==='tmSearch'?'input':'change',()=>render())});
 try{g.VRTMulti&&g.VRTMulti.auto()}catch(_){}
 return true}
let rt=0;function render(){clearTimeout(rt);rt=setTimeout(draw,60)}
function draw(){if(!$('sec-trim'))return;fillOptions();const a=filtered();
 const rc=a.filter(r=>r.movement==='receipt'),is=a.filter(r=>r.movement==='issue');const codes=new Set(a.filter(r=>!r.noCode).map(r=>r.itemCode));
 const miss=[...codes].filter(c=>!hasPhoto(c)).length,mv=vals('tmMove');
 $('tmKpis').innerHTML=[[MV.receipt,rc.length+' 筆',F(rc.reduce((t,r)=>t+r.quantity,0))+' 數量','receipt'],[MV.issue,is.length+' 筆',F(is.reduce((t,r)=>t+r.quantity,0))+' 數量','issue'],
  ['🏷 料號 Items',codes.size+' 個',a.filter(r=>r.noCode).length+' 筆無料號',''],['📷 缺照片',miss+' 個料號','點我只看缺照片','photo']]
  .map(k=>`<button class="tm-kpi${k[3]&&(k[3]==='photo'?$('tmNoPhoto').checked:mv.includes(MV[k[3]]))?' on':''}" data-k="${k[3]}"><small>${k[0]}</small><b>${k[1]}</b><small>${k[2]}</small></button>`).join('');
 $('tmKpis').querySelectorAll('.tm-kpi').forEach(b=>b.onclick=()=>{const k=b.dataset.k;if(k==='photo'){$('tmNoPhoto').checked=!$('tmNoPhoto').checked}else if(k){const el=$('tmMove');[...el.options].forEach(o=>o.selected=o.value===MV[k]?!o.selected:false);try{el._vrtMfRepaint&&el._vrtMfRepaint()}catch(_){}}render()});
 /* 料號彙總：收、發、淨進出（不是庫存結餘：期初要看盤點／ERP 快照） */
 const m=new Map();a.forEach(r=>{const k=(r.itemCode||'＊'+U(r.description))+'|'+r.unit;let x=m.get(k);if(!x){x={code:r.itemCode,desc:r.description,unit:r.unit,rc:0,is:0,n:0,last:'',noCode:r.noCode};m.set(k,x)}
  if(r.movement==='receipt')x.rc+=r.quantity;else x.is+=r.quantity;x.n++;if(r.date>x.last)x.last=r.date});
 const sum=[...m.values()].sort((x,y)=>y.last.localeCompare(x.last)||String(x.code).localeCompare(String(y.code)));
 const ph=c=>{const p=photoOf(c);return p&&p.cover?`<img class="tm-ph" src="${p.cover}" alt="">`:'<span class="tm-miss">📷缺</span>'};
 $('tmSum').innerHTML=`<table><thead><tr><th class="code">料號 Item</th><th>品名 Description</th><th>收料</th><th>發料</th><th>淨進出 Net</th><th>單位</th><th>筆數</th><th>最後日期</th></tr></thead><tbody>${sum.slice(0,400).map(x=>`<tr class="click" data-code="${E(x.code)}"><td class="code">${x.noCode?'<span class="tm-miss">無料號</span>':ph(x.code)+'<b>'+E(x.code)+'</b>'}</td><td>${E(x.desc)}</td><td class="n rc">${F(x.rc)}</td><td class="n is">${F(x.is)}</td><td class="n"><b>${F(x.rc-x.is)}</b></td><td>${E(x.unit)}</td><td class="n">${x.n}</td><td>${E(x.last)}</td></tr>`).join('')}</tbody></table>${sum.length>400?`<p class="small">只顯示前 400 個料號，共 ${sum.length} 個；請用搜尋或篩選縮小。</p>`:''}`;
 const det=a.slice().sort((x,y)=>y.date.localeCompare(x.date)||(y.sourceRow||0)-(x.sourceRow||0));
 $('tmDet').innerHTML=detTable(det.slice(0,500))+(det.length>500?`<p class="small">明細只顯示最新 500 筆，共 ${det.length} 筆；匯出 Excel／CSV 會含全部符合條件的資料。</p>`:'');
 $('sec-trim').querySelectorAll('tr.click[data-code]').forEach(tr=>tr.onclick=()=>{if(tr.dataset.code)item(tr.dataset.code)})}
function detTable(rows){return`<table><thead><tr><th class="code">料號 Item</th><th>日期</th><th>收／發</th><th>數量</th><th>單位</th><th>品名</th><th>色</th><th>尺寸</th><th>客戶</th><th>PO</th><th>款號</th><th>組別</th><th>申請數</th><th>供應商</th><th>單號</th><th>文件位置</th><th>備註</th></tr></thead><tbody>${rows.map(r=>`<tr class="click" data-code="${E(r.itemCode)}"><td class="code">${r.noCode?'<span class="tm-miss">無料號</span>':'<b>'+E(r.itemCode)+'</b>'}</td><td>${E(r.date)}</td><td class="${r.movement==='receipt'?'rc':'is'}">${r.movement==='receipt'?'收':'發'}</td><td class="n"><b>${F(r.quantity)}</b></td><td>${E(r.unit)}</td><td>${E(r.description)}</td><td>${E(r.color)}</td><td>${E(r.size)}</td><td>${E(r.customer)}</td><td>${E(r.po)}</td><td>${E(r.style)}</td><td>${E(r.line)}</td><td class="n">${r.qtyRequested==null?'':F(r.qtyRequested)}</td><td>${E(r.supplier)}</td><td>${E(r.docNo)}</td><td>${E(r.filingLocation)}</td><td>${E(r.remarks)}</td></tr>`).join('')}</tbody></table>`}

/* 料號頁：照片＋這個料號的所有收發 */
function item(code){openCode=code;const rows=R.filter(r=>!r.voided&&r.itemCode===code).sort((x,y)=>y.date.localeCompare(x.date));
 const rc=rows.filter(r=>r.movement==='receipt').reduce((t,r)=>t+r.quantity,0),is=rows.filter(r=>r.movement==='issue').reduce((t,r)=>t+r.quantity,0);
 const el=document.createElement('div');el.className='tm-mask';el.innerHTML=`<div class="tm-box"><div style="display:flex;justify-content:space-between;align-items:center"><h3>🧷 ${E(code)} ${E(rows[0]&&rows[0].description||'')}</h3><button class="btn btn-g" data-x>✕</button></div>
  <p>收料 <b class="rc">${F(rc)}</b>・發料 <b class="is">${F(is)}</b>・淨進出 <b>${F(rc-is)}</b> ${E(rows[0]&&rows[0].unit||'')}・${rows.length} 筆</p>
  <h4>📷 照片（與輔料庫存共用同一份照片）</h4><div id="tmPhBox"></div><h4>🔄 收發紀錄</h4><div class="tm-tw">${detTable(rows)}</div></div>`;
 document.body.appendChild(el);const close=()=>{el.remove();document.removeEventListener('keydown',key);render()};const key=e=>{if(e.key==='Escape'&&!document.querySelector('.vp-lb'))close()};
 document.addEventListener('keydown',key);el.querySelector('[data-x]').onclick=close;el.addEventListener('click',e=>{if(e.target===el)close()});
 try{if(g.VRTPhotos&&g.VRTPhotos.mount)g.VRTPhotos.mount(el.querySelector('#tmPhBox'),{domain:'accessory',key:code,label:code});else el.querySelector('#tmPhBox').textContent='照片元件未載入'}catch(e){el.querySelector('#tmPhBox').textContent='照片載入失敗：'+e.message}}

/* ---------- 匯入：先預覽，確認才入帳 ---------- */
async function readFiles(files){if(busy)return;files=[...files];if(!files.length)return;if(!g.XLSX){msg('Excel 元件未載入，請重新整理頁面','warn');return}
 busy=true;msg('讀取中…');try{const res=[];for(const f of files){const wb=XLSX.read(await f.arrayBuffer(),{type:'array',cellDates:true});const p=parseBook(wb,f.name);p.file=f.name;res.push(p)}
  const have=new Set(R.map(r=>r.id));let add=[],dup=0;res.forEach(p=>p.rows.forEach(r=>{if(have.has(r.id))dup++;else{have.add(r.id);add.push(r)}}));
  pending={add,res};const unk=res.filter(p=>!p.kind);
  $('tmPreview').innerHTML=`<div class="al al-i"><b>匯入預覽（尚未寫入）</b><br>${res.map(p=>`${E(p.file)}：${p.kind?MV[p.kind]:'❌ 看不出是收料或發料格式'}・${p.sheets} 個分頁・可入帳 ${p.rows.length} 筆・待確認 ${p.bad.length} 筆`).join('<br>')}
   <br>新增 <b>${add.length}</b> 筆・已存在或檔內重複列（同日同料同量同單號，只算一次）<b>${dup}</b> 筆・其中無料號 ${add.filter(r=>r.noCode).length} 筆（以品名入帳，無法連照片）
   ${res.some(p=>p.bad.length)?`<details><summary>待確認 ${res.reduce((t,p)=>t+p.bad.length,0)} 筆（不入帳）</summary><div class="tm-tw"><table><tr><th>檔案</th><th>分頁</th><th>列</th><th>料號</th><th>品名</th><th>原因</th></tr>${res.flatMap(p=>p.bad.map(b=>`<tr><td>${E(p.file)}</td><td>${E(b.sheet)}</td><td>${b.row}</td><td>${E(b.item)}</td><td>${E(b.desc)}</td><td>${E(b.why)}</td></tr>`)).join('')}</table></div></details>`:''}
   <div style="margin-top:8px"><button class="btn btn-y" id="tmSyncOk" title="只寫入輔料收發帳 sync"${add.length?'':' disabled'}>✔ 確認匯入 ${add.length} 筆</button> <button class="btn btn-g" id="tmCancel">取消</button></div></div>`;
  $('tmSyncOk').onclick=commit;$('tmCancel').onclick=()=>{pending=null;$('tmPreview').innerHTML='';msg('已取消，沒有寫入。')};
  msg(unk.length?'有檔案看不出格式，該檔不會匯入。':'請核對預覽後按確認。',unk.length?'warn':'')}
 catch(e){msg('讀取失敗：'+e.message,'warn')}finally{busy=false}}
async function commit(){if(!pending)return;const at=new Date().toISOString();pending.add.forEach(r=>{r.createdAt=at;r.updatedAt=at});
 R=R.concat(pending.add);const n=pending.add.length;pending=null;$('tmPreview').innerHTML='';
 try{await saveL()}catch(e){msg('本機存檔失敗：'+e.message,'warn');return}msg(`已匯入 ${n} 筆，同步雲端中…`);render();await push()}

/* ---------- 匯出／列印（跟目前篩選一致） ---------- */
const COLS=[['date','Date 日期'],['movement','Movement 收發'],['itemCode','Trim Item 料號'],['description','Description 品名'],['color','Color 色'],['size','Size 尺寸'],['quantity','Qty 數量'],['unit','Unit 單位'],['qtyRequested','Qty Requested 申請數'],['customer','Customer 客戶'],['po','PO#'],['style','Style 款號'],['line','Line 組別'],['supplier','Supplier 供應商'],['docNo','Doc No. 單號'],['filingLocation','Filing Location 文件位置'],['remarks','Remarks 備註'],['sourceFile','Source file 來源檔'],['sourceSheet','Sheet 分頁'],['sourceRow','Row 列']];
function exportFile(type){const a=filtered().sort((x,y)=>x.date.localeCompare(y.date));if(!a.length){msg('沒有符合條件的資料','warn');return}
 const rows=a.map(r=>Object.fromEntries(COLS.map(([k,l])=>[l,k==='movement'?(r[k]==='receipt'?'Receipt 收料':'Issue 發料'):(r[k]==null?'':r[k])])));const name='VRT_Trim_Receipt_Issue_'+new Date().toISOString().slice(0,10);
 if(type==='xlsx'&&g.XLSX){const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),'Trim In-Out');XLSX.writeFile(wb,name+'.xlsx');return}
 const t=[COLS.map(c=>c[1]),...rows.map(o=>COLS.map(c=>o[c[1]]))].map(r=>r.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const u=URL.createObjectURL(new Blob(['﻿'+t],{type:'text/csv;charset=utf-8'}));const l=document.createElement('a');l.href=u;l.download=name+'.csv';l.click();setTimeout(()=>URL.revokeObjectURL(u),2000)}
function printView(){const w=g.open('','_blank');if(!w)return;const a=filtered().sort((x,y)=>y.date.localeCompare(x.date)).slice(0,2000);
 w.document.write(`<html><head><meta charset="utf-8"><title>Trim Receipt & Issue</title><style>body{font:12px sans-serif}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:3px}</style></head><body><h3>VRT 輔料收發 Trim Receipt &amp; Issue（${a.length} 筆）</h3>${detTable(a).replace(/ class="[^"]*"/g,'')}</body></html>`);w.document.close();w.print()}

/* 料號頁（VRTFabItem）的「進出」分頁用 */
function rowsFor(code){const K=U(code);return R.filter(r=>!r.voided&&U(r.itemCode)===K).sort((x,y)=>y.date.localeCompare(x.date))}
async function open(){await ready;render();if(!g.__tmPulled){g.__tmPulled=1;pull(true)}}
function init(){if(!mount()){setTimeout(init,500);return}ready=loadL().then(a=>{R=a;render()});
 try{g.VRTPhotos&&g.VRTPhotos.ready&&g.VRTPhotos.ready.then(()=>render())}catch(_){}}
g.VRTTrimMove={open,render,rowsFor,parseBook,item,_rows:()=>R,_push:push};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})(window);
