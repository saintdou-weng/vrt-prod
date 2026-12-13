/* VRT 布料＋輔料 年底動態抽盤：盤點計劃與盤點報告 v1（2026-12-13）
   依《2026 年底布倉動態抽盤計畫》的做法，把輔料放進同一次抽盤：
   ・盤點計劃：從 ERP／倉庫系統庫存快照做等距抽樣（起點由 Paul 抽籤）＋加抽，產生布料＋輔料抽樣清單，
     列印「盲盤」現場單（不印帳上數量），辦公室用清單（含帳上數量）匯出 CSV。計劃存成獨立紀錄（雲端 tool fabricstock_countplan）。
   ・盤點報告：用盤點表辨識存下的盤點紀錄，跟快照逐項比對，布料、輔料分開算差異率，照計畫 2%／5% 規則給建議。
   ・只讀快照，不改動 DB.current／DB.accessory，也不改盤點紀錄。沒盤到的列「未盤」，不當成 0。 */
(function(g){
'use strict';
if(g.VRTCountPlan)return;
const TOOL_P='fabricstock_countplan',LSP='vrt_fabric_countplan_v1';
const E=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
const fmt=v=>v==null||!isFinite(v)?'—':(Math.round(v*100)/100).toLocaleString();
const pct=(a,b)=>b?(Math.round(a/b*1000)/10)+'%':'—';
const nItem=v=>String(v||'').toUpperCase().replace(/\s+/g,'').trim();
const nLoc=v=>String(v||'').toUpperCase().replace(/^\s*RACK\s*/,'').replace(/[^A-Z0-9]/g,'');
const nTxt=v=>String(v||'').toUpperCase().replace(/\s+/g,' ').trim();
const rackRow=loc=>{const s=nLoc(loc);const m=s.match(/^([A-Z]+)/);return m?m[1]:(s?s.slice(0,2):'')};
const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const KIND={fabric:'布料',accessory:'輔料'};
const PICK={random:'等距抽樣',noloc:'加抽・無庫位',old:'加抽・舊布 2014–2021',remnant:'加抽・開卷／零碼',neg:'加抽・負數結存',odd:'加抽・小數尾差',top:'加抽・大數量',manual:'加抽'};

let P={rows:[]},pulled=false,cur=null; // cur = 尚未存檔的預覽計劃
function loadP(){try{const j=JSON.parse(localStorage.getItem(LSP)||'{}');P={rows:Array.isArray(j.rows)?j.rows:[]}}catch(_){P={rows:[]}}}
function saveP(){try{localStorage.setItem(LSP,JSON.stringify({rows:P.rows,savedAt:new Date().toISOString()}));return true}catch(e){alert('盤點計劃存檔失敗：'+e.message);return false}}
const gas=()=>{try{return($('gasUrl')||{}).value||localStorage.getItem('vrt_prod_gas_url')||(g.VRTPlatform&&g.VRTPlatform.getGasUrl())||''}catch(_){return''}};
function msg(t,cls){const m=$('cpMsg');if(m){m.textContent=t;m.className='small'+(cls?' '+cls:'')}}
async function push(){const url=gas();if(!url||!g.VRTSmartSync){msg('計劃已存在本機；未設定雲端網址，尚未同步。');return false}
 try{const res=await g.VRTSmartSync.push({url,tool:TOOL_P,records:P.rows,meta:{summary:{rows:P.rows.length,plans:plans().length}},onStatus:t=>msg('☁↑ '+t)});
  if(res&&res.needsPull){msg('雲端有較新的盤點計劃，請先按「☁↓ 同步」。','warn');return false}msg(`☁ 盤點計劃已同步・上傳 ${res&&res.uploaded||0}・未變 ${res&&res.unchanged||0}`);return true}
 catch(e){msg('雲端同步失敗（計劃仍在本機）：'+e.message,'warn');return false}}
async function pull(silent){const url=gas();if(!url||!g.VRTSmartSync)return false;
 try{const res=await g.VRTSmartSync.pull({url,tool:TOOL_P,localRecords:P.rows,onStatus:t=>{if(!silent)msg('☁↓ '+t)},apply:async rows=>{P.rows=rows;saveP()}});
  if(!silent)msg(res&&res.ok?`☁ 已同步・下載 ${res.downloaded||0}・未變 ${res.unchanged||0}`:'雲端尚無盤點計劃');pulled=true;return true}
 catch(e){if(!silent)msg('同步失敗：'+e.message,'warn');return false}}

function pageDB(){if(g.DB)return g.DB;try{return(0,eval)('typeof DB!=="undefined"?DB:null')}catch(_){return null}}
function snapDates(kind){const D=pageDB();const src=kind==='fabric'?(D&&D.current||[]):(D&&D.accessory||[]);return[...new Set(src.map(r=>r.snapshotDate).filter(Boolean))].sort().reverse()}
function snap(kind,date){const D=pageDB();const src=kind==='fabric'?(D&&D.current||[]):(D&&D.accessory||[]);return src.filter(r=>r.snapshotDate===date)}
function plans(){const m=new Map();P.rows.forEach(r=>{let p=m.get(r.planId);if(!p){p={id:r.planId,name:r.planName,createdAt:r.createdAt,params:r.params||{},voided:!!r.voided,rows:[]};m.set(r.planId,p)}p.rows.push(r);if(r.voided)p.voided=true});return[...m.values()].sort((a,b)=>String(b.createdAt).localeCompare(a.createdAt))}

// 可重現的亂數：同樣的起點、快照、比例 → 同一份清單
function rng(seed){let s=(seed>>>0)||1;return()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}}
function shuffle(a,r){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}

function lineOf(kind,s,pick){return kind==='fabric'
 ?{kind,pick,itemCode:s.itemCode||'',description:s.description||'',lot:s.lotNumber||'',loc:s.location||'',bookQty:Number(s.quantity)||0,unit:s.unit||'',erpCode:s.erpCode||'',year:s.stockYear||'',rack:rackRow(s.location)}
 :{kind,pick,itemCode:s.itemCode||'',description:s.description||'',lot:s.colorCode||'',loc:s.size||'',bookQty:Number(s.balance!=null?s.balance:s.quantity)||0,unit:s.unit||'',category:s.category||'',rack:nItem(s.itemCode).slice(0,4)}}

function build(o){
 const out={params:o,lines:[],stats:{}};
 ['fabric','accessory'].forEach(kind=>{
  const date=o[kind+'Date'];if(!date||!o['use_'+kind])return;
  let pop=snap(kind,date);
  if(kind==='accessory')pop=pop.filter(s=>Math.abs(Number(s.balance!=null?s.balance:s.quantity)||0)>0.0005);
  pop=pop.slice().sort(kind==='fabric'
   ?(a,b)=>nLoc(a.location).localeCompare(nLoc(b.location))||nItem(a.itemCode).localeCompare(nItem(b.itemCode))||nTxt(a.lotNumber).localeCompare(nTxt(b.lotNumber))
   :(a,b)=>nItem(a.itemCode).localeCompare(nItem(b.itemCode))||nTxt(a.colorCode).localeCompare(nTxt(b.colorCode))||nTxt(a.size).localeCompare(nTxt(b.size)));
  const k=Math.max(1,Math.round(100/Math.max(0.1,o.randPct))),start=Math.min(k,Math.max(1,o.start|0)),picked=new Set(),lines=[];
  for(let i=start-1;i<pop.length;i+=k){picked.add(i);lines.push(lineOf(kind,pop[i],'random'))}
  const nExtra=Math.round(pop.length*o.extraPct/100),r=rng(o.start*7919+pop.length+(kind==='fabric'?1:2));
  const groups=kind==='fabric'
   ?[['noloc',i=>!nLoc(pop[i].location)],['old',i=>{const y=Number(pop[i].stockYear)||Number(String(pop[i].lotNumber||'').slice(0,4));return y>=2014&&y<=2021}],['remnant',i=>(Number(pop[i].quantity)||0)>0&&(Number(pop[i].quantity)||0)<20]]
   :[['neg',i=>(Number(pop[i].balance!=null?pop[i].balance:pop[i].quantity)||0)<0],['odd',i=>{const q=Math.abs(Number(pop[i].balance!=null?pop[i].balance:pop[i].quantity)||0);return Math.abs(q-Math.round(q))>0.0005}],['top',null]];
  let extra=0;const ix=[...pop.keys()];
  // 無庫位／負數全部加抽；其餘類別在名額內隨機分配
  groups.forEach(([pk,fn],gi)=>{if(extra>=nExtra&&gi>0)return;
   let cand=fn?ix.filter(i=>!picked.has(i)&&fn(i)):ix.filter(i=>!picked.has(i)).sort((a,b)=>(Number(pop[b].balance!=null?pop[b].balance:pop[b].quantity)||0)-(Number(pop[a].balance!=null?pop[a].balance:pop[a].quantity)||0)).slice(0,60);
   if(fn)cand=shuffle(cand,r);
   const take=(pk==='noloc'||pk==='neg')?cand.length:Math.max(0,Math.min(cand.length,Math.ceil((nExtra-extra)/(groups.length-gi))));
   cand.slice(0,take).forEach(i=>{picked.add(i);lines.push(lineOf(kind,pop[i],pk));extra++})});
  out.lines.push(...lines);
  const qty=pop.reduce((t,s)=>t+(Number(kind==='fabric'?s.quantity:(s.balance!=null?s.balance:s.quantity))||0),0);
  out.stats[kind]={date,pop:pop.length,interval:k,start,random:lines.filter(l=>l.pick==='random').length,extra,total:lines.length,
   racks:kind==='fabric'?new Set(pop.map(s=>rackRow(s.location)).filter(Boolean)).size:new Set(pop.map(s=>nItem(s.itemCode))).size,
   items:new Set(lines.map(l=>nItem(l.itemCode))).size,popQty:qty};
 });
 return out;
}

function params(){const n=id=>Number(($(id)||{}).value);return{name:($('cpName').value||'').trim()||`${today().slice(0,4)} 年底動態抽盤（布料＋輔料）`,
 fabricDate:$('cpFabDate').value,accessoryDate:$('cpAccDate').value,use_fabric:$('cpUseFab').checked,use_accessory:$('cpUseAcc').checked,
 randPct:n('cpRand')||7,extraPct:isFinite(n('cpExtra'))?n('cpExtra'):3,start:n('cpStart')|0,floorPicks:n('cpFloor')||5}}

function planCard(pl,stats,saved){
 const s=k=>stats[k];const row=(k,lab)=>s(k)?`<tr><td><b>${KIND[k]}</b></td><td>${E(s(k).date)}</td><td class="qtycell">${s(k).pop.toLocaleString()}</td><td class="qtycell">每 ${s(k).interval} 筆抽 1・起點 ${s(k).start}</td><td class="qtycell">${s(k).random}</td><td class="qtycell">${s(k).extra}</td><td class="qtycell"><b>${s(k).total}</b>（${pct(s(k).total,s(k).pop)}）</td><td class="qtycell">${s(k).items}</td></tr>`:'';
 const old=k=>{const d=s(k)&&s(k).date;if(!d)return'';const days=Math.round((Date.parse(today())-Date.parse(d))/864e5);return days>20?`<div class="al al-w">${KIND[k]}快照是 ${E(d)}（${days} 天前）。正式抽盤前，請在截點把最新的${k==='fabric'?'倉庫系統 FABRIC STOCK UPDATE':'ERP 輔料庫存 Stock Accessory'}匯入「智慧匯入」，再重新產生計劃。</div>`:''};
 return`${old('fabric')}${old('accessory')}<div class="tw"><table class="listtbl"><thead><tr><th>類別</th><th>快照（截點）</th><th>母體筆數</th><th>抽樣方式</th><th>等距抽樣</th><th>加抽</th><th>合計</th><th>料號數</th></tr></thead><tbody>${row('fabric')}${row('accessory')}</tbody></table></div>
 <div class="list-note">布料母體＝倉庫系統逐卷清單，按庫位排序；輔料母體＝ERP 輔料結存（料號＋色號＋尺寸，結存不為 0），按料號排序。${s('fabric')?`布料另於現場每排布架從架上抽 ${pl.floorPicks} 卷做「由物到帳」，共 ${s('fabric').racks} 排。`:''}${s('accessory')?`輔料每個料號群組由現場另抽 ${pl.floorPicks} 箱／包查帳。`:''}抽到差異超過 2%：該排布架或該料號全盤；超過 5%：抽樣擴大到 20%。</div>
 ${saved?'':'<div class="frow"><button class="btn btn-b" id="cpSave">💾 存成本次盤點計劃</button><span class="small">存檔前只是預覽，可改起點或比例重新產生。</span></div>'}`}

function render(){
 const box=$('cpWrap');if(!box)return;loadP();
 [['cpFabDate','fabric'],['cpAccDate','accessory']].forEach(([id,k])=>{const el=$(id),v=el.value,ds=snapDates(k);el.innerHTML=ds.length?ds.map(d=>`<option${d===v?' selected':''}>${d}</option>`).join(''):'<option value="">無快照</option>'});
 const ps=plans();
 $('cpList').innerHTML=ps.length?`<div class="tw"><table class="listtbl"><thead><tr><th>計劃</th><th>建立</th><th>布料</th><th>輔料</th><th>起點</th><th></th></tr></thead><tbody>${ps.map(p=>{const c=k=>p.rows.filter(r=>r.kind===k).length;return`<tr style="${p.voided?'opacity:.5;text-decoration:line-through':''}"><td><b>${E(p.name)}</b></td><td class="small">${E(String(p.createdAt).slice(0,16).replace('T',' '))}</td><td class="qtycell">${c('fabric')||'—'}${p.params.fabricDate?`<div class="small">快照 ${E(p.params.fabricDate)}</div>`:''}</td><td class="qtycell">${c('accessory')||'—'}${p.params.accessoryDate?`<div class="small">快照 ${E(p.params.accessoryDate)}</div>`:''}</td><td class="qtycell">${E(p.params.start)}</td><td>${p.voided?'已作廢':`<button class="btn btn-g btn-xs" data-cpsheet="${E(p.id)}">🖨 現場單</button> <button class="btn btn-g btn-xs" data-cpcsv="${E(p.id)}">清單 CSV</button> <button class="btn btn-g btn-xs" data-cpvoid="${E(p.id)}">作廢</button>`}</td></tr>`}).join('')}</tbody></table></div>`:'<div class="small">尚無存檔的盤點計劃。</div>';
 const sel=$('cpRepPlan'),v=sel.value;sel.innerHTML='<option value="">不對照計劃（只看盤點紀錄）</option>'+ps.filter(p=>!p.voided).map(p=>`<option value="${E(p.id)}"${p.id===v?' selected':''}>${E(p.name)}・${E(String(p.createdAt).slice(0,10))}</option>`).join('');
 [['cpRepFab','fabric'],['cpRepAcc','accessory']].forEach(([id,k])=>{const el=$(id),vv=el.value,ds=snapDates(k);el.innerHTML=ds.length?ds.map(d=>`<option${d===vv?' selected':''}>${d}</option>`).join(''):'<option value="">無快照</option>'});
}

function preview(){const o=params();
 if(!o.start){const k1=Math.max(1,Math.round(100/Math.max(0.1,o.randPct)));msg(`請先填抽籤起點（1–${k1}），起點由 Paul 當天抽籤決定。`,'warn');$('cpStart').focus();return}
 if(!o.use_fabric&&!o.use_accessory){msg('請至少勾選布料或輔料','warn');return}
 cur=build(o);$('cpPreview').innerHTML=planCard(o,cur.stats,false)+sampleTable(cur.lines,true);
 const b=$('cpSave');if(b)b.onclick=savePlan;msg(`已產生預覽：布料 ${cur.stats.fabric?cur.stats.fabric.total:0} 卷、輔料 ${cur.stats.accessory?cur.stats.accessory.total:0} 項。`)}
function sampleTable(lines,showBook){const n=lines.length;return`<div class="card table-card"><div class="tw"><table class="listtbl"><thead><tr><th>#</th><th>類別</th><th>抽樣</th><th>料號／品名</th><th>缸號・色號</th><th>庫位・尺寸</th>${showBook?'<th>帳上</th><th>單位</th>':''}</tr></thead><tbody>${lines.slice(0,300).map((l,i)=>`<tr><td class="small">${i+1}</td><td>${KIND[l.kind]}</td><td><span class="b ${l.pick==='random'?'bin':'bwn'}">${PICK[l.pick]||l.pick}</span></td><td><div class="compound"><div class="p mono">${E(l.itemCode)}</div><div class="s">${E(l.description)}</div></div></td><td>${E(l.lot||'—')}</td><td>${E(l.loc||'—')}</td>${showBook?`<td class="qtycell">${fmt(l.bookQty)}</td><td>${E(l.unit)}</td>`:''}</tr>`).join('')}</tbody></table></div>${n>300?`<div class="small">預覽只列前 300 項，共 ${n} 項；完整清單請存檔後匯出或列印。</div>`:''}</div>`}

async function savePlan(){if(!cur)return;const o=cur.params,id='plan'+Date.now().toString(36),at=new Date().toISOString();
 const rows=cur.lines.map((l,i)=>({id:id+'_'+(i+1),planId:id,planName:o.name,createdAt:at,seq:i+1,params:{...o,stats:cur.stats},...l}));
 P.rows.push(...rows);if(!saveP())return;cur=null;$('cpPreview').innerHTML='';render();msg(`計劃「${o.name}」已存檔（${rows.length} 項），正在同步…`);await push();render()}
async function voidPlan(id){const p=plans().find(x=>x.id===id);if(!p)return;if(!confirm(`作廢盤點計劃「${p.name}」？紀錄保留不刪除。`))return;const at=new Date().toISOString();P.rows.forEach(r=>{if(r.planId===id){r.voided=true;r.voidedAt=at}});saveP();render();await push()}

function csvPlan(id){const p=plans().find(x=>x.id===id);if(!p)return;const q=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
 const head=['序','類別','抽樣方式','料號','品名','缸號/色號','庫位/尺寸','帳上數量','單位','快照日','實盤數量','實際庫位','卷/箱數','核對時間','發料單號','備註'];
 const csv='﻿'+[head,...p.rows.sort((a,b)=>a.seq-b.seq).map(r=>[r.seq,KIND[r.kind],PICK[r.pick]||r.pick,r.itemCode,r.description,r.lot,r.loc,r.bookQty,r.unit,r.kind==='fabric'?p.params.fabricDate:p.params.accessoryDate,'','','','','',''])].map(a=>a.map(q).join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download=`盤點計劃清單_${p.name}_${today()}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}

// 盲盤現場單：不印帳上數量；布料按布架排、輔料按料號群組；每組後面留「由物到帳」空白列
function printSheets(id){const p=plans().find(x=>x.id===id);if(!p)return;const w=window.open('','_blank');if(!w){alert('瀏覽器擋住了新視窗，請允許彈出視窗後再按一次。');return}
 const groups=new Map();p.rows.sort((a,b)=>a.seq-b.seq).forEach(r=>{const k=r.kind+'|'+(r.rack||'—');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)});
 const H={fabric:['布號<br>Item<br><i>លេខកូដ</i>','缸號<br>Lot','系統庫位<br>System loc.<br><i>ទីតាំង</i>','實際庫位<br>Actual loc.','卷數<br>Rolls<br><i>ចំនួនរ៉ូល</i>','實盤碼數<br>Counted qty<br><i>បរិមាណរាប់</i>','時間<br>Time<br><i>ម៉ោង</i>','發料單號<br>Issue no.','備註<br>Remark<br><i>កំណត់សម្គាល់</i>'],
  accessory:['料號<br>Item<br><i>លេខកូដ</i>','色號<br>Colour','尺寸<br>Size','實際位置<br>Location<br><i>ទីតាំង</i>','箱/包數<br>Boxes<br><i>ចំនួនប្រអប់</i>','實盤數量<br>Counted qty<br><i>បរិមាណរាប់</i>','單位<br>Unit<br><i>ឯកតា</i>','時間<br>Time<br><i>ម៉ោង</i>','備註<br>Remark<br><i>កំណត់សម្គាល់</i>']};
 const sheet=([k,rows],si)=>{const kind=k.split('|')[0],grp=k.split('|')[1],fp=p.params.floorPicks||5;
  const body=rows.map(r=>kind==='fabric'?`<tr><td>${r.seq}</td><td><b>${E(r.itemCode)}</b><div class="d">${E(String(r.description).slice(0,42))}</div></td><td>${E(r.lot)}</td><td>${E(r.loc)}</td><td></td><td></td><td></td><td></td><td></td><td>${r.pick==='random'?'':'＊'}</td></tr>`
   :`<tr><td>${r.seq}</td><td><b>${E(r.itemCode)}</b><div class="d">${E(String(r.description).slice(0,42))}</div></td><td>${E(r.lot)}</td><td>${E(r.loc)}</td><td></td><td></td><td></td><td>${E(r.unit)}</td><td></td><td>${r.pick==='random'?'':'＊'}</td></tr>`).join('');
  const blank=Array.from({length:fp},(_,i)=>`<tr class="fb"><td>F${i+1}</td>${'<td></td>'.repeat(9)}</tr>`).join('');
  return`<section><div class="hd"><div><b>${E(p.name)}</b><br>${kind==='fabric'?'布料現場單 Fabric floor sheet <i>សន្លឹករាប់ក្រណាត់</i>':'輔料現場單 Accessory floor sheet <i>សន្លឹករាប់គ្រឿងបន្សំ</i>'}・${kind==='fabric'?'布架 Rack':'料號群組 Group'} <b>${E(grp)}</b></div><div class="r">表號 Sheet ${si+1}/${groups.size}<br>截點快照 ${E(kind==='fabric'?p.params.fabricDate:p.params.accessoryDate)}・起點 ${E(p.params.start)}</div></div>
  <table><thead><tr><th>#</th>${H[kind].map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${body}<tr><td colspan="10" class="sub">由物到帳：從${kind==='fabric'?'這排布架':'這個群組的貨架'}隨機另抽 ${fp} ${kind==='fabric'?'卷':'箱／包'}，寫下料號、缸號／色號、數量，回辦公室查系統 Floor-to-book: pick ${fp} more on the floor and record them</td></tr>${blank}</tbody></table>
  <div class="sg"><span>核對人 Checker <i>អ្នករាប់</i>：__________</span><span>協助 Support：__________</span><span>日期 Date：__________</span><span>簽名 Signature <i>ហត្ថលេខា</i>：__________</span></div></section>`};
 w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${E(p.name)} 現場單</title><style>
 @page{size:A4 landscape;margin:9mm}body{font:11px Arial,"Microsoft JhengHei","Khmer UI",sans-serif;color:#000;margin:0}section{page-break-after:always}section:last-child{page-break-after:auto}
 .hd{display:flex;justify-content:space-between;border-bottom:2px solid #000;padding-bottom:4px;margin-bottom:5px;font-size:12px}.r{text-align:right}
 table{width:100%;border-collapse:collapse}th,td{border:1px solid #000;padding:3px 4px;vertical-align:top}th{font-size:10px;background:#eee}td{height:22px}.d{font-size:9px;color:#333}.sub{background:#f4f4f4;font-size:10px}.fb td{height:24px}
 .sg{display:flex;justify-content:space-between;margin-top:8px;font-size:11px}.nt{font-size:10px;margin:0 0 6px}i{font-style:normal;color:#444}
 </style></head><body><p class="nt">盲盤：本單不印帳上數量，請寫下實際看到的庫位、卷／箱數和數量；看不清的空著，不要填 0。整卷／整箱看標籤，開卷、開箱現場量或點數。＊＝加抽項目。Blind count: no book quantity is printed. Leave unclear figures blank, never 0.</p>${[...groups].map(sheet).join('')}<script>setTimeout(()=>print(),400)<\/script></body></html>`);w.document.close()}

// ───── 盤點報告：布料、輔料各自比對後合併呈現
function report(){
 const FC=g.VRTFabricCount;if(!FC||!FC.compareFor){$('cpReport').innerHTML='<div class="al al-w">盤點表元件未載入。</div>';return}
 const bs=FC.batches().filter(b=>!b.voided),planId=$('cpRepPlan').value,p=planId?plans().find(x=>x.id===planId):null;
 const res={};['fabric','accessory'].forEach(kind=>{const kb=bs.filter(b=>b.kind===kind);const date=$(kind==='fabric'?'cpRepFab':'cpRepAcc').value;
  if(!kb.length&&!(p&&p.rows.some(r=>r.kind===kind)))return;
  const c=kb.length&&date?FC.compareFor({kind,batches:kb,date,full:false}):{rows:[],date};
  const lines=p?p.rows.filter(r=>r.kind===kind):[];
  const cnt=kb.flatMap(b=>b.rows);const hit=l=>cnt.some(r=>nItem(r.itemCode)===nItem(l.itemCode)&&(kind==='fabric'?((!r.lotNumber||nTxt(r.lotNumber)===nTxt(l.lot))&&(!r.location||nLoc(r.location)===nLoc(l.loc))):((!r.colorCode||nTxt(r.colorCode)===nTxt(l.lot))&&(!r.size||nTxt(r.size)===nTxt(l.loc)))));
  const notDone=lines.filter(l=>!hit(l));
  // 差異門檻：布料 1% 或 20 碼取較小；輔料 1%（最少 1 個單位）
  const tol=r=>kind==='fabric'?Math.min(Math.abs(r.sq||0)*0.01,20):Math.max(1,Math.abs(r.sq||0)*0.01);
  const checked=c.rows.filter(r=>r.st!=='not_counted');
  const real=checked.filter(r=>r.st==='not_in_book'||r.st==='unit_mismatch'||(r.st==='diff'&&Math.abs(r.diff)>tol(r))||(kind==='fabric'&&r.st!=='not_in_book'&&r.cRolls&&r.sRolls&&r.cRolls!==r.sRolls));
  const valid=checked.filter(r=>r.st!=='qty_missing');
  res[kind]={date:c.date||date,batches:kb.length,checked:checked.length,valid:valid.length,ok:checked.filter(r=>r.st==='ok'||(r.st==='diff'&&Math.abs(r.diff)<=tol(r))).length,
   real,missing:checked.filter(r=>r.st==='qty_missing').length,notInBook:checked.filter(r=>r.st==='not_in_book').length,notCounted:c.rows.filter(r=>r.st==='not_counted').length,
   planLines:lines.length,notDone,rows:c.rows,rate:valid.length?real.length/valid.length:null}});
 const ks=Object.keys(res);if(!ks.length){$('cpReport').innerHTML='<div class="small">還沒有盤點紀錄。到現場盤完後，把現場單拍照在上方「盤點表辨識」核對存檔，這裡就會產生報告。</div>';g.__cpRep=null;return}
 const adv=r=>r.rate==null?['—','還沒有可比對的數量','bwn']:r.rate>0.05?['擴大到 20%','差異率超過 5%：抽樣擴大到 20%，必要時另排時間全盤','bbd']:r.rate>0.02?['該排／該料號全盤','差異率超過 2%：有差異的布架或料號全部盤','bwn']:['不需擴大','差異率在 2% 以內','bok'];
 const card=k=>{const r=res[k],a=adv(r);return`<div class="card"><div class="ct">${KIND[k]}・快照 ${E(r.date||'—')}・${r.batches} 份盤點表</div><div class="kpi-strip">
  ${p?`<div class="kpi blue"><div class="small">計劃抽樣</div><b style="font-size:20px">${r.planLines}</b><div class="small">已盤 ${r.planLines-r.notDone.length}（${pct(r.planLines-r.notDone.length,r.planLines)}）</div></div>`:''}
  <div class="kpi blue"><div class="small">已核對項</div><b style="font-size:20px">${r.checked}</b></div><div class="kpi green"><div class="small">相符（含容許差）</div><b style="font-size:20px">${r.ok}</b></div>
  <div class="kpi amber"><div class="small">有差異</div><b style="font-size:20px">${r.real.length}</b></div><div class="kpi amber"><div class="small">數量待確認</div><b style="font-size:20px">${r.missing}</b></div>
  <div class="kpi violet"><div class="small">盤點有・帳上無</div><b style="font-size:20px">${r.notInBook}</b></div><div class="kpi ${a[2]==='bok'?'green':a[2]==='bbd'?'red':'amber'}"><div class="small">差異率</div><b style="font-size:20px">${r.rate==null?'—':pct(r.real.length,r.valid)}</b><div class="small"><span class="b ${a[2]}">${a[0]}</span></div></div></div>
  <div class="list-note">${E(a[1])}。差異門檻：${k==='fabric'?'卷數不同一律算；碼數差超過 1% 或 20 碼（取較小者）':'數量差超過 1%（最少 1 個單位）'}。數量待確認的不算進差異率，也不當成 0。${p&&r.notDone.length?`計劃中還有 ${r.notDone.length} 項沒盤到。`:''}</div></div>`};
 const lines=[];ks.forEach(k=>{res[k].real.forEach(r=>lines.push({kind:k,...r,why:r.st==='not_in_book'?'盤點有・帳上無':r.st==='unit_mismatch'?'單位不同':(k==='fabric'&&r.cRolls&&r.sRolls&&r.cRolls!==r.sRolls?'卷數不同':'數量差異')}))});
 lines.sort((a,b)=>a.kind.localeCompare(b.kind)||Math.abs(b.diff||0)-Math.abs(a.diff||0));
 const nd=ks.flatMap(k=>res[k].notDone.map(l=>({kind:k,...l})));
 $('cpReport').innerHTML=ks.map(card).join('')+`<div class="card"><div class="ct">差異明細（格式同 2023 盤點報告：料號、帳上、實盤、差異、說明）</div>${lines.length?`<div class="tw"><table class="listtbl"><thead><tr><th>類別</th><th>料號／品名</th><th>缸號・色號／庫位・尺寸</th><th>帳上</th><th>實盤</th><th>差異</th><th>單位</th><th>差異類型</th><th>原因說明</th></tr></thead><tbody>${lines.slice(0,500).map(r=>`<tr><td>${KIND[r.kind]}</td><td><div class="compound"><div class="p mono">${E(r.item)}</div><div class="s">${E(r.desc)}</div></div></td><td>${E([r.lot,r.loc].filter(Boolean).join(' / ')||'—')}</td><td class="qtycell">${fmt(r.sq)}${r.sRolls&&r.kind==='fabric'?`<div class="small">${r.sRolls} 卷</div>`:''}</td><td class="qtycell">${fmt(r.cq)}${r.cRolls?`<div class="small">${r.cRolls} 卷</div>`:''}</td><td class="qtycell" style="color:${(r.diff||0)<0?'#dc2626':'#2563eb'}">${r.diff==null?'—':(r.diff>0?'+':'')+fmt(r.diff)}</td><td>${E(r.unit)}</td><td><span class="b bwn">${E(r.why)}</span></td><td class="small">待查（漏掃／發料未扣帳／退料未入帳／ERP 漏輸／庫位或標籤錯／下腳料未銷帳／單位不同）</td></tr>`).join('')}</tbody></table></div>`:'<div class="small">目前沒有超過門檻的差異。</div>'}</div>`
 +(nd.length?`<div class="card"><div class="ct">計劃中還沒盤到的項目（${nd.length}）</div><div class="small">${nd.slice(0,60).map(l=>`${KIND[l.kind]} ${E(l.itemCode)} ${E(l.lot)} ${E(l.loc)}`).join('・')}${nd.length>60?' …':''}</div></div>`:'');
 g.__cpRep={res,lines,nd,plan:p};}

function csvReport(){const R=g.__cpRep;if(!R){msg('請先按「產生報告」','warn');return}const q=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
 const rows=[['類別','狀態','料號','品名','缸號/色號','庫位/尺寸','帳上數量','帳上卷數','實盤數量','實盤卷數','差異','單位','快照日','說明']];
 Object.entries(R.res).forEach(([k,r])=>r.rows.forEach(x=>rows.push([KIND[k],x.st,x.item,x.desc,x.lot,x.loc,x.sq==null?'':x.sq,x.sRolls||'',x.cq==null?'':x.cq,x.cRolls||'',x.diff==null?'':x.diff,x.unit,r.date,''])));
 R.nd.forEach(l=>rows.push([KIND[l.kind],'計劃未盤',l.itemCode,l.description,l.lot,l.loc,l.bookQty,'','','','',l.unit,'','未盤，不當成 0']));
 const csv='﻿'+rows.map(a=>a.map(q).join(',')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download=`盤點報告_布料輔料_${today()}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
function printReport(){const R=g.__cpRep;if(!R){msg('請先按「產生報告」','warn');return}const w=window.open('','_blank');if(!w){alert('瀏覽器擋住了新視窗，請允許彈出視窗。');return}
 w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>盤點報告 布料＋輔料</title><style>@page{size:A4;margin:12mm}body{font:12px Arial,"Microsoft JhengHei",sans-serif;color:#111}h1{font-size:17px;color:#1F3A5F;margin:0 0 2px}.s{color:#555;font-size:11px;margin-bottom:8px}table{width:100%;border-collapse:collapse;margin:6px 0 12px}th,td{border:1px solid #9AA7B4;padding:3px 5px;font-size:11px}th{background:#1F3A5F;color:#fff}.n{text-align:right}</style></head><body>
 <h1>${E(R.plan?R.plan.name:'年底動態抽盤')}・盤點報告 Count report</h1><div class="s">布料＋輔料・產生於 ${today()}・工廠內部作業（供台北參考）</div>
 <table><thead><tr><th>類別</th><th>快照</th>${R.plan?'<th>計劃抽樣</th><th>已盤</th>':''}<th>已核對</th><th>相符</th><th>有差異</th><th>待確認</th><th>差異率</th></tr></thead><tbody>${Object.entries(R.res).map(([k,r])=>`<tr><td>${KIND[k]}</td><td>${E(r.date||'')}</td>${R.plan?`<td class="n">${r.planLines}</td><td class="n">${r.planLines-r.notDone.length}</td>`:''}<td class="n">${r.checked}</td><td class="n">${r.ok}</td><td class="n">${r.real.length}</td><td class="n">${r.missing}</td><td class="n">${r.rate==null?'—':pct(r.real.length,r.valid)}</td></tr>`).join('')}</tbody></table>
 <table><thead><tr><th>類別</th><th>料號</th><th>品名</th><th>缸號/色號・庫位/尺寸</th><th>帳上</th><th>實盤</th><th>差異</th><th>單位</th><th>說明</th></tr></thead><tbody>${R.lines.map(r=>`<tr><td>${KIND[r.kind]}</td><td>${E(r.item)}</td><td>${E(String(r.desc).slice(0,40))}</td><td>${E([r.lot,r.loc].filter(Boolean).join(' / '))}</td><td class="n">${fmt(r.sq)}</td><td class="n">${fmt(r.cq)}</td><td class="n">${r.diff==null?'—':fmt(r.diff)}</td><td>${E(r.unit)}</td><td>${E(r.why)}</td></tr>`).join('')||'<tr><td colspan="9">沒有超過門檻的差異</td></tr>'}</tbody></table>
 <div class="s">差異原因待查清後填寫；查清前不調帳，所有調整經廠協理核准後由生管輸入。數量待確認與未盤項目不當成 0。</div><script>setTimeout(()=>print(),400)<\/script></body></html>`);w.document.close()}

function mount(){
 if($('cpWrap'))return;const sec=$('sec-count');if(!sec)return;
 const d=document.createElement('div');d.id='cpWrap';
 d.innerHTML=`<div class="card"><div class="ct">📋 盤點計劃：布料＋輔料一起抽盤 Count plan</div>
  <div class="al al-i">照《2026 年底布倉動態抽盤計畫》的做法：從截點的庫存快照<b>等距抽樣</b>（起點由 Paul 當天抽籤），再<b>加抽</b>高風險項目，布料和輔料放在同一份計劃、同一次盤點。現場單<b>不印帳上數量</b>（盲盤）。只讀快照，不改任何庫存資料。</div>
  <div class="frow"><input id="cpName" class="search" type="text" placeholder="計劃名稱，例如 2026 年底動態抽盤（布料＋輔料）" style="min-width:260px"></div>
  <div class="frow"><label class="small"><input type="checkbox" id="cpUseFab" checked> 布料快照</label><select id="cpFabDate"></select>
   <label class="small"><input type="checkbox" id="cpUseAcc" checked> 輔料快照</label><select id="cpAccDate"></select></div>
  <div class="frow"><label class="small">等距抽樣 % <input id="cpRand" type="number" min="1" max="50" value="7" style="width:60px"></label>
   <label class="small">加抽 % <input id="cpExtra" type="number" min="0" max="30" value="3" style="width:60px"></label>
   <label class="small">抽籤起點 <input id="cpStart" type="number" min="1" placeholder="1–14" style="width:70px"></label>
   <label class="small">由物到帳每組 <input id="cpFloor" type="number" min="0" max="20" value="5" style="width:55px"> 項</label>
   <button class="btn btn-y" id="cpGen">產生抽樣清單</button><button class="btn btn-b" id="cpSync">☁↓ 同步</button><span id="cpMsg" class="small"></span></div>
  <div id="cpPreview"></div><div class="ct" style="margin-top:10px">已存檔的盤點計劃</div><div id="cpList"></div></div>
  <div class="card"><div class="ct">📊 盤點報告：布料＋輔料 Count report</div>
  <div class="small">用上方「盤點紀錄」中所有未作廢的盤點表，布料、輔料分開跟各自的快照比對，再合併成一份報告。</div>
  <div class="frow"><select id="cpRepPlan"></select><label class="small">布料快照 <select id="cpRepFab"></select></label><label class="small">輔料快照 <select id="cpRepAcc"></select></label>
  <button class="btn btn-y" id="cpRep">產生報告</button><button class="btn btn-g" id="cpRepPrint">🖨 列印報告</button><button class="btn btn-g" id="cpRepCsv">CSV</button></div><div id="cpReport"></div></div>`;
 const first=sec.querySelector('.card');first?first.after(d):sec.prepend(d);
 $('cpGen').onclick=preview;$('cpSync').onclick=async()=>{await pull(false);render()};$('cpRep').onclick=report;$('cpRepPrint').onclick=printReport;$('cpRepCsv').onclick=csvReport;
 $('cpRand').oninput=()=>{$('cpStart').placeholder='1–'+Math.max(1,Math.round(100/Math.max(0.1,Number($('cpRand').value)||7)))};
 d.addEventListener('click',e=>{const a=e.target.getAttribute&&(k=>e.target.getAttribute(k));if(!a)return;let id;
  if((id=a('data-cpsheet')))printSheets(id);else if((id=a('data-cpcsv')))csvPlan(id);else if((id=a('data-cpvoid')))voidPlan(id)});
 render();
}
async function open(){mount();render();if(!pulled){await pull(true);render()}}
g.VRTCountPlan={mount,render,build,open,report,_rows:()=>P.rows};
function boot(){mount();const t=$('fcTab');if(t&&!t.__cp){t.__cp=1;t.addEventListener('click',()=>open())}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,0));else setTimeout(boot,0);
})(window);
