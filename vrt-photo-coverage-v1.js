/* VRT PROD 照片覆蓋總表 v1.0（2026-12-09）
   Paul 12/09：「以後可以幫加哪些有照片哪些沒有有多少，可匯出或發個摘要底下有連接跟 dashboard 可回」
   範圍：款式（分實拍／只有線稿）、布料、輔料、QC 瑕疵、機台、機台零件、機針。
   唯讀：只讀正式卡片清單（hub REF）與雲端照片索引（VRTPhotos），不寫任何資料。
   打開方式：hub「📷 照片覆蓋」按鈕，或網址 vrt_hub_v1.html#photocov（Telegram 摘要的按鈕就是這個網址）。 */
(function(g){'use strict';
if(g.VRTPhotoCoverage)return;
const DOMS=[
 {kind:'style',dom:'style',icon:'📐',zh:'款式',en:'Styles',unit:'款'},
 {kind:'fabric',dom:'fabric',icon:'🧶',zh:'布料',en:'Fabric',unit:'項'},
 {kind:'accessory',dom:'accessory',icon:'🧷',zh:'輔料',en:'Accessories',unit:'料號'},
 {kind:'defect',dom:'defect',icon:'🔍',zh:'QC 瑕疵',en:'QC defects',unit:'種'},
 {kind:'machine',dom:'machine',icon:'⚙️',zh:'機台',en:'Machines',unit:'台'},
 {kind:'parts',dom:'parts',icon:'🔩',zh:'機台零件',en:'Spare parts',unit:'項'},
 {kind:'needle',dom:'needle',icon:'🪡',zh:'機針',en:'Needles',unit:'種'}];
const PER=[['day','日'],['week','週'],['month','月'],['year','年']];
const E=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=(a,b)=>b?Math.round(a*100/b):0;
const ymd=d=>{const z=new Date(d.getTime()-d.getTimezoneOffset()*6e4);return z.toISOString().slice(0,10)};
function periodStart(p){const t=new Date();t.setHours(0,0,0,0);
 if(p==='week'){const w=(t.getDay()+6)%7;t.setDate(t.getDate()-w)}else if(p==='month')t.setDate(1);else if(p==='year'){t.setMonth(0,1)}return ymd(t)}
const PAGE=()=>String(location.href).replace(/[#?].*$/,'');
const LINK=()=>PAGE().replace(/[^\/]*$/,'')+'vrt_hub_v1.html#photocov';
let cache=null;
async function collect(REF,onStep){
 const P=g.VRTPhotos;if(!P)throw new Error('照片模組未載入');
 try{await P.ready}catch(_){}
 try{await P.pull()}catch(_){}
 const allIdx=await new Promise(res=>{try{const r=indexedDB.open('VRT_ItemPhotos');r.onsuccess=()=>{try{const db=r.result,t=db.transaction('idx').objectStore('idx').getAll();t.onsuccess=()=>{res(t.result||[]);db.close()};t.onerror=()=>res([])}catch(_){res([])}};r.onerror=()=>res([])}catch(_){res([])}});
 const TO=150000,out=await Promise.all(DOMS.map(async d=>{
  let cards=[],err='';
  try{cards=REF[d.kind]?await Promise.race([REF[d.kind](),new Promise((_,no)=>setTimeout(()=>no(new Error('讀取逾時')),TO))]):[];if(d.kind==='style')cards=cards.filter(c=>!c.masterOnly);/* 12/26：只在正式 SMV 總表、近期沒做的舊款，不算進「缺照片」 */}catch(e){err=String(e.message||e);console.warn('[photocov]',d.kind,e)}
  const seen=new Set(),items=[];
  for(const c of cards){
   const dom=(c.photo&&c.photo.domain)||d.dom,key=(c.photo&&c.photo.key)||c.key;if(!key)continue;
   const nk=dom+'|'+P.normKey(key);if(seen.has(nk))continue;seen.add(nk);
   const rows=P.rows(dom,key)||[];
   const real=rows.filter(r=>r.stage!=='sketch'),sk=rows.filter(r=>r.stage==='sketch');
   const last=rows.reduce((m,r)=>String(r.at||'')>m?String(r.at||''):m,'');
   items.push({kind:d.kind,key,title:String(c.alt||c.title||key).replace(/^[^A-Za-z0-9\u3400-\u9fff]+/,''),n:rows.length,real:real.length,sk:sk.length,thumb:(rows.find(r=>r.cover)||real[0]||rows[0]||{}).thumb||'',last,ats:rows.map(r=>String(r.at||''))});
  }
  const orphan=[];if(!err){const om=new Map();for(const r of allIdx){if(!r||r.retired||r.kind!=='idx'||r.domain!==d.dom)continue;if(seen.has(d.dom+'|'+r.itemKey))continue;if(!om.has(r.itemKey))om.set(r.itemKey,{key:r.itemKey,title:r.itemName||r.itemKey,n:0,thumb:r.thumb||'',last:''});const o=om.get(r.itemKey);o.n++;if(String(r.at||'')>o.last)o.last=String(r.at||'')}orphan.push(...om.values())}
  const x={d,items,err,orphan};onStep&&onStep(d,x);return x;
 }));
 cache={at:new Date(),data:out};return cache;
}
function stats(x,p){
 const it=x.items,has=it.filter(i=>i.n>0),from=periodStart(p);
 return {total:it.length,has:has.length,none:it.length-has.length,real:it.filter(i=>i.real>0).length,skOnly:it.filter(i=>i.real===0&&i.sk>0).length,
  photos:it.reduce((s,i)=>s+i.n,0),orphan:(x.orphan||[]).length,added:it.reduce((s,i)=>s+i.ats.filter(a=>a.slice(0,10)>=from).length,0),newItems:it.filter(i=>i.n>0&&i.ats.every(a=>a.slice(0,10)>=from)).length};
}
function summaryText(c,p){
 const pl=(PER.find(x=>x[0]===p)||PER[2])[1],from=periodStart(p);
 const L=['📷 <b>PROD 照片覆蓋 Photo coverage</b>','🗓 '+ymd(c.at)+'（本'+pl+'新增從 '+from+' 起）',''];
 let T=0,H=0;
 for(const x of c.data){if(x.err){L.push(x.d.icon+' <b>'+x.d.zh+'</b> ⚠️ 這次沒讀到（'+x.err+'）');continue}const s=stats(x,p);T+=s.total;H+=s.has;
  const bar='🟩'.repeat(Math.round(pct(s.has,s.total)/10))+'⬜'.repeat(10-Math.round(pct(s.has,s.total)/10));
  L.push(x.d.icon+' <b>'+x.d.zh+'</b> '+s.has+'/'+s.total+' 有照片（'+pct(s.has,s.total)+'%）· 缺 '+s.none);
  L.push('   '+bar+(x.d.kind==='style'?'\n   📸 實拍 '+s.real+' · ✏️ 只有線稿 '+s.skOnly+' · ⬜ 沒圖 '+s.none:'')+(s.added?'\n   ➕ 本'+pl+'新增 '+s.added+' 張':'')+(s.orphan?'\n   ⚠️ 有照片但對不上料號 '+s.orphan:''));
 }
 L.push('','📊 合計 '+H+'/'+T+' 有照片（'+pct(H,T)+'%）','👉 按下方「📷 照片覆蓋」看清單、匯出缺照片名單');
 return L.join('\n');
}
function loadJs(src){return new Promise(r=>{const x=document.createElement('script');x.src=src;x.onload=x.onerror=()=>r();document.head.appendChild(x)})}
async function sendTg(text){
 if(!g.VRTTgSummary)await loadJs('vrt-tg-summary-v1.js?v=20261209');
 if(!g.VRTTelegram)await loadJs('vrt-telegram-v1.js?v=20261209.pc');
 if(!g.VRTTelegram||!g.VRTTelegram.send)throw new Error('Telegram 模組未載入');
 return g.VRTTelegram.send(text,'',[{text:'📷 照片覆蓋 Dashboard',url:LINK()}]);
}
function csv(c){
 const t=[['類別','料號／款號','名稱','有照片','照片張數','實拍','線稿','最近照片']];
 for(const x of c.data){for(const i of x.items)t.push([x.d.zh,i.key,i.title,i.n?'有':'沒有',i.n,i.real,i.sk,i.last.slice(0,10)]);for(const o of (x.orphan||[]))t.push([x.d.zh,o.key,o.title,'照片對不上料號',o.n,'','',o.last.slice(0,10)])}
 const u=URL.createObjectURL(new Blob(['﻿'+t.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=u;a.download='VRT_PROD_照片覆蓋_'+ymd(c.at)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);
}
const CSS=`.pc-wrap{position:fixed;inset:0;z-index:10003;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center}
.pc-box{background:var(--card,#fff);color:var(--ink,#0f172a);width:min(1100px,96vw);max-height:92vh;border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.3)}
.pc-hd{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid #e2e8f0}
.pc-hd b{font-size:16px;margin-right:auto}.pc-b{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 10px;cursor:pointer;font:600 13px system-ui}
.pc-b.on{background:#1565C0;color:#fff;border-color:#1565C0}.pc-body{overflow:auto;padding:12px 14px}
.pc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}
.pc-card{border:1px solid #e2e8f0;border-radius:12px;padding:10px;cursor:pointer}.pc-card.sel{outline:2px solid #1565C0}
.pc-big{font-size:24px;font-weight:800}.pc-bar{height:8px;background:#e2e8f0;border-radius:6px;overflow:hidden;margin:6px 0}.pc-bar i{display:block;height:100%;background:#2E7D32}
.pc-sm{font-size:12px;color:#475569}.pc-list{margin-top:12px}.pc-list table{width:100%;border-collapse:collapse;font-size:13px}
.pc-list td,.pc-list th{padding:5px 6px;border-bottom:1px solid #f1f5f9;text-align:left}.pc-list img{width:44px;height:44px;object-fit:cover;border-radius:6px}
.pc-tag{display:inline-block;border-radius:6px;padding:1px 6px;font-size:11px;font-weight:700}
@media (max-width:640px){.pc-grid{grid-template-columns:repeat(2,1fr)}.pc-big{font-size:20px}}`;
function open(REF){
 if(!document.getElementById('pcCss')){const s=document.createElement('style');s.id='pcCss';s.textContent=CSS;document.head.appendChild(s)}
 const el=document.createElement('div');el.className='pc-wrap';
 el.innerHTML='<div class="pc-box"><div class="pc-hd"><b>📷 照片覆蓋 Photo coverage</b><span data-per></span><button class="pc-b" data-csv>⬇ 匯出清單</button><button class="pc-b" data-tg>✈️ 發 Telegram 摘要</button><button class="pc-b" data-close>✕</button></div><div class="pc-body"><p class="pc-sm" data-st>讀取正式卡片與雲端照片…</p><div class="pc-grid" data-grid></div><div class="pc-list" data-list></div></div></div>';
 document.body.appendChild(el);const q=s=>el.querySelector(s);let per='month',sel='style',filt='none',c=null,qtxt='';
 const close=()=>{el.remove();if(location.hash==='#photocov')history.replaceState(null,'',location.pathname+location.search)};
 q('[data-close]').onclick=close;el.onclick=e=>{if(e.target===el)close()};
 q('[data-per]').innerHTML=PER.map(([k,v])=>'<button class="pc-b'+(k===per?' on':'')+'" data-p="'+k+'">'+v+'</button>').join(' ');
 q('[data-per]').onclick=e=>{const p=e.target.dataset.p;if(!p)return;per=p;q('[data-per]').querySelectorAll('[data-p]').forEach(b=>b.classList.toggle('on',b.dataset.p===per));draw()};
 function draw(){
  if(!c)return;const pl=(PER.find(x=>x[0]===per)||[])[1];
  q('[data-st]').textContent='資料時間 '+c.at.toLocaleString()+' · 本'+pl+'從 '+periodStart(per)+' 起算 · 點卡片看清單';
  q('[data-grid]').innerHTML=c.data.map(x=>{if(x.err)return '<div class="pc-card" data-k="'+x.d.kind+'"><div>'+x.d.icon+' <b>'+E(x.d.zh)+'</b></div><div class="pc-sm">⚠️ 這次沒讀到：'+E(x.err)+'<br>關掉再開會重讀</div></div>';const s=stats(x,per),p=pct(s.has,s.total);
   return '<div class="pc-card'+(x.d.kind===sel?' sel':'')+'" data-k="'+x.d.kind+'"><div>'+x.d.icon+' <b>'+E(x.d.zh)+'</b> <span class="pc-sm">'+E(x.d.en)+'</span></div><div class="pc-big">'+s.has+' <span class="pc-sm">/ '+s.total+' '+x.d.unit+'</span></div><div class="pc-bar"><i style="width:'+p+'%;background:'+(p>=80?'#2E7D32':p>=40?'#F9A825':'#C62828')+'"></i></div><div class="pc-sm">有照片 '+p+'% · 缺 <b>'+s.none+'</b>'+(x.d.kind==='style'?'<br>📸 實拍 '+s.real+' · ✏️ 只有線稿 '+s.skOnly:'')+'<br>照片 '+s.photos+' 張 · 本'+pl+'新增 '+s.added+(s.orphan?'<br><span style="color:#C62828">⚠️ 有照片但對不上料號 '+s.orphan+'</span>':'')+'</div></div>'}).join('');
  const x=c.data.find(v=>v.d.kind===sel);if(!x){q('[data-list]').innerHTML='';return}
  const F={none:['沒照片',i=>!i.n],has:['有照片',i=>i.n>0],all:['全部',()=>true]};if(sel==='style')Object.assign(F,{real:['📸 實拍',i=>i.real>0],sk:['✏️ 只有線稿',i=>!i.real&&i.sk>0]});
  const from=periodStart(per);F.added=['本'+pl+'新增',i=>i.ats.some(a=>a.slice(0,10)>=from)];if((x.orphan||[]).length)F.orphan=['⚠️ 對不上料號',()=>false];
  const fn=(F[filt]||F.none)[1],t=qtxt.trim().toUpperCase(),mt=i=>!t||(i.key+' '+i.title).toUpperCase().includes(t),rows=filt==='orphan'?x.orphan.filter(mt):x.items.filter(i=>fn(i)&&mt(i));
  q('[data-list]').innerHTML='<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">'+x.d.icon+' <b>'+E(x.d.zh)+'</b> '+Object.entries(F).map(([k,[lab,f]])=>'<button class="pc-b'+(k===filt?' on':'')+'" data-f="'+k+'">'+lab+' '+(k==='orphan'?x.orphan.length:x.items.filter(f).length)+'</button>').join('')+'<input data-q placeholder="搜尋料號／名稱" value="'+E(qtxt)+'" style="padding:6px;border:1px solid #cbd5e1;border-radius:8px;min-width:140px"></div>'
   +'<table><thead><tr><th></th><th>料號／款號</th><th>名稱</th><th>照片</th><th>最近</th></tr></thead><tbody>'+rows.slice(0,400).map(i=>'<tr data-open="'+E(x.d.kind)+'|'+E(i.key)+'" style="cursor:pointer"><td>'+(i.thumb?'<img loading="lazy" src="'+E(i.thumb)+'">':'<span class="pc-tag" style="background:#fee2e2;color:#991b1b">沒圖</span>')+'</td><td><b>'+E(i.key)+'</b></td><td>'+E(i.title)+'</td><td>'+(i.n?i.n+' 張'+(x.d.kind==='style'?' <span class="pc-sm">（實拍 '+i.real+'／線稿 '+i.sk+'）</span>':''):'—')+'</td><td class="pc-sm">'+E(i.last.slice(0,10))+'</td></tr>').join('')+'</tbody></table>'+(rows.length>400?'<p class="pc-sm">只列前 400 筆，完整請按「匯出清單」（共 '+rows.length+' 筆）</p>':'');
  const inp=q('[data-q]');inp.oninput=()=>{qtxt=inp.value;const pos=inp.selectionStart;draw();const n=q('[data-q]');n.focus();try{n.setSelectionRange(pos,pos)}catch(_){}};
 }
 q('[data-grid]').onclick=e=>{const k=e.target.closest('[data-k]');if(!k)return;sel=k.dataset.k;filt='none';qtxt='';draw()};
 q('[data-list]').onclick=e=>{const f=e.target.closest('[data-f]');if(f){filt=f.dataset.f;draw();return}const o=e.target.closest('[data-open]');if(o&&g.VRTHubOpen){const [k,key]=o.dataset.open.split('|');g.VRTHubOpen(k,key)}};
 q('[data-csv]').onclick=()=>{if(c)csv(c)};
 q('[data-tg]').onclick=async()=>{if(!c)return;const b=q('[data-tg]');b.disabled=true;b.textContent='傳送中…';try{await sendTg(summaryText(c,per));b.textContent='✅ 已發送'}catch(e){b.textContent='❌ '+String(e.message||e).slice(0,40)}finally{setTimeout(()=>{b.disabled=false;b.textContent='✈️ 發 Telegram 摘要'},6000)}};
 (cache&&Date.now()-cache.at<5*60e3&&!cache.data.some(x=>x.err)?Promise.resolve(cache):collect(REF,(()=>{let n=0;return d=>{n++;q('[data-st]').textContent='已讀 '+n+'/'+DOMS.length+'（剛完成 '+d.icon+' '+d.zh+'）…款式清單最慢，約 1–2 分鐘'}})())).then(r=>{c=r;draw()}).catch(e=>{q('[data-st]').textContent='❌ '+(e.message||e)});
}
/* v1.1（Paul 12/10「要直覺化視覺化，像 PSJHR 員工照片」）頁面內直接顯示，不用再按按鈕：
   每類 4 格（有照片 幾/幾、沒照片、照片總數、本月新增）＋有照片的直接看縮圖（點開卡片）＋沒照片的列名字（點開可補照片）。 */
const PCSS=`.pp{border:1px solid rgba(148,163,184,.35);border-radius:14px;padding:12px;margin:0 0 12px;background:var(--card,rgba(255,255,255,.04))}
.pp h3{margin:0 0 8px;font-size:16px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}.pp h3 small{font-weight:400;opacity:.7;font-size:12px}
.pp-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.pp-k div{border-radius:12px;padding:8px 10px;background:rgba(148,163,184,.12)}
.pp-k b{display:block;font-size:24px;line-height:1.15}.pp-k span{font-size:12px;opacity:.8}.pp-k .r b{color:#C62828}.pp-k .g b{color:#2E7D32}
.pp-l{font-size:12px;opacity:.8;margin:10px 0 6px}.pp-th{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}
.pp-th button{border:1px solid rgba(148,163,184,.35);border-radius:10px;padding:4px;background:transparent;color:inherit;cursor:pointer;text-align:center;font-size:11px;line-height:1.25}
.pp-th img{width:100%;height:76px;object-fit:cover;border-radius:8px;display:block;margin-bottom:3px;background:#fff}
.pp-ch{display:flex;gap:6px;flex-wrap:wrap;max-height:150px;overflow:auto}.pp-ch button{border:1px solid rgba(148,163,184,.4);border-radius:999px;padding:4px 10px;background:transparent;color:inherit;cursor:pointer;font-size:12px}
.pp-more{border:0;background:transparent;color:#1565C0;cursor:pointer;font-weight:700;padding:6px 0}
.pp-bar{height:8px;border-radius:6px;background:rgba(148,163,184,.25);overflow:hidden;margin:8px 0 0}.pp-bar i{display:block;height:100%}
@media(max-width:640px){.pp-k{grid-template-columns:repeat(2,minmax(0,1fr))}.pp-th{grid-template-columns:repeat(3,minmax(0,1fr))}}`;
const css2=()=>{if(!document.getElementById('ppCss')){const s=document.createElement('style');s.id='ppCss';s.textContent=PCSS;document.head.appendChild(s)}};
async function collectSome(REF,kinds){const sub=DOMS.filter(d=>kinds.includes(d.kind));const keep=DOMS.slice(),old=cache;DOMS.length=0;DOMS.push(...sub);try{return await collect(REF)}finally{DOMS.length=0;DOMS.push(...keep);cache=old}}
const openCard=(k,key)=>{if(g.VRTHubOpen)g.VRTHubOpen(k,key)};
function panelHTML(x,max){const s=stats(x,'month'),p=pct(s.has,s.total),d=x.d;
 if(x.err)return '<div class="pp"><h3>'+d.icon+' '+E(d.zh)+'照片</h3><p>⚠️ 這次沒讀到：'+E(x.err)+'</p></div>';
 const has=x.items.filter(i=>i.n>0).sort((a,b)=>String(b.last).localeCompare(String(a.last))),miss=x.items.filter(i=>!i.n);
 const th=i=>'<button data-o="'+E(d.kind)+'|'+E(i.key)+'" title="'+E(i.title)+'">'+(i.thumb?'<img loading="lazy" src="'+E(i.thumb)+'" alt="">':'')+'<b>'+E(String(i.key).slice(0,22))+'</b><br>'+(d.kind==='style'?(i.real?'📸 '+i.real:'✏️ 線稿 '+i.sk):i.n+' 張')+'</button>';
 const ch=i=>'<button data-o="'+E(d.kind)+'|'+E(i.key)+'" title="'+E(i.title)+'">'+E(String(i.key===i.title?i.key:(i.key+' '+i.title)).slice(0,40))+'</button>';
 return '<div class="pp" data-pk="'+E(d.kind)+'"><h3>'+d.icon+' '+E(d.zh)+'照片 <small>'+E(d.en)+' photos</small></h3>'
  +'<div class="pp-k"><div class="'+(p>=80?'g':'')+'"><b>'+s.has+' / '+s.total+'</b><span>有照片 '+p+'%</span></div><div class="'+(s.none?'r':'g')+'"><b>'+s.none+'</b><span>沒照片</span></div>'
  +(d.kind==='style'?'<div><b>📸 '+s.real+' · ✏️ '+s.skOnly+'</b><span>實拍 · 只有線稿</span></div>':'<div><b>'+s.photos+'</b><span>照片總數</span></div>')+'<div><b>'+s.added+'</b><span>本月新增照片</span></div></div>'
  +'<div class="pp-bar"><i style="width:'+p+'%;background:'+(p>=80?'#2E7D32':p>=40?'#F9A825':'#C62828')+'"></i></div>'
  +(has.length?'<p class="pp-l">有照片的（點開看）：最新 '+Math.min(max,has.length)+' / '+has.length+'</p><div class="pp-th">'+has.slice(0,max).map(th).join('')+'</div>':'')
  +(miss.length?'<p class="pp-l">沒照片的（點開可補照片）：'+miss.length+'</p><div class="pp-ch">'+miss.slice(0,300).map(ch).join('')+(miss.length>300?'<span class="pp-l">…還有 '+(miss.length-300)+'</span>':'')+'</div>':'<p class="pp-l">✅ 全部都有照片</p>')
  +((x.orphan||[]).length?'<p class="pp-l" style="color:#C62828">⚠️ 有照片但對不上料號：'+x.orphan.length+'（照片還在，等對號）</p>':'')
  +'<button class="pp-more" data-all="'+E(d.kind)+'">看全部清單、匯出、發 Telegram ▸</button></div>';}
async function mountPanel(el,REF,kinds,opt){css2();opt=opt||{};el.innerHTML='<div class="pp"><p>📷 讀取'+kinds.map(k=>(DOMS.find(d=>d.kind===k)||{}).zh).join('、')+'照片…</p></div>';
 try{const c=cache&&Date.now()-cache.at<5*60e3&&kinds.every(k=>cache.data.some(x=>x.d.kind===k&&!x.err))&&cache.data.length===DOMS.length?{at:cache.at,data:cache.data.filter(x=>kinds.includes(x.d.kind))}:await collectSome(REF,kinds);
  const ord=kinds.map(k=>c.data.find(x=>x.d.kind===k)).filter(Boolean);el.innerHTML=ord.map(x=>panelHTML(x,opt.max||12)).join('');
  el.onclick=e=>{const o=e.target.closest('[data-o]');if(o){const i=o.dataset.o.indexOf('|');openCard(o.dataset.o.slice(0,i),o.dataset.o.slice(i+1));return}const a=e.target.closest('[data-all]');if(a)open(REF)};
 }catch(e){el.innerHTML='<div class="pp">⚠️ '+E(e.message||e)+'</div>'}}
/* SMV／OBD：近期款（近 60 天有車縫或還在排單）有沒有 OBD 工序、IE 核可 SMV；缺的直接列出 */
async function mountSmv(el,REF){css2();el.innerHTML='<div class="pp"><p>📐 讀取款式、IE、OBD…</p></div>';
 try{const all=(await REF.style()).filter(c=>!c.masterOnly);const t=new Date();const ymd2=d=>{const z=new Date(d.getTime()-d.getTimezoneOffset()*6e4);return z.toISOString().slice(0,10)};const today=ymd2(t),d60=ymd2(new Date(t.getTime()-60*864e5));
  const keys=all.map(x=>x.key).sort((a,b)=>b.length-a.length);const byK=new Map(all.map(x=>[x.key,x]));
  const base=gk=>keys.find(k=>k!==gk&&k.length>=3&&gk.startsWith(k)&&/^[A-Z ]{1,6}$/.test(gk.slice(k.length)));
  const st=x=>{let ops=(x.opsVers||[]).length?x.opsVers[0][1].length:0,ap=(x.ie||[]).some(r=>/approved|已簽核/i.test(r.approval||'')),ie=(x.ie||[]).length,via='';
   if(!ops||!ap){const b=base(x.key),y=b&&byK.get(b);if(y){const o2=(y.opsVers||[]).length?y.opsVers[0][1].length:0,a2=(y.ie||[]).some(r=>/approved|已簽核/i.test(r.approval||''));if(!ops&&o2){ops=o2;via=b}if(!ap&&a2){ap=true;via=b}if(!ie)ie=(y.ie||[]).length}}
   return {ops,ap,ie,via}};
  const act=all.filter(x=>(x.lastSew&&x.lastSew>=d60)||(x.plan||[]).some(p=>String(p.endDate||p.finishDate||p.startDate||'')>=today)).map(x=>Object.assign({x},st(x)));
  const nOps=act.filter(a=>a.ops).length,nAp=act.filter(a=>a.ap).length,noOps=act.filter(a=>!a.ops),noAp=act.filter(a=>!a.ap);
  const run=a=>(a.x.plan||[]).some(p=>String(p.startDate||'')<=today&&String(p.endDate||p.finishDate||'9')>=today)||(a.x.lastSew&&a.x.lastSew>=ymd2(new Date(t.getTime()-7*864e5)));
  const ch=a=>'<button data-o="style|'+E(a.x.key)+'" title="'+E(a.x.cust||'')+'">'+(run(a)?'🔴 ':'')+E(a.x.key)+(a.x.cust?' <small>'+E(String(a.x.cust).slice(0,10))+'</small>':'')+'</button>';
  const sort=l=>l.slice().sort((a,b)=>(run(b)-run(a))||String(a.x.key).localeCompare(String(b.x.key)));
  const allOps=all.filter(x=>(x.opsVers||[]).length).length,allAp=all.filter(x=>(x.ie||[]).some(r=>/approved|已簽核/i.test(r.approval||''))).length;
  el.innerHTML='<div class="pp"><h3>📐 SMV／OBD 完成狀況 <small>近 60 天有車縫或還在排單的款</small></h3>'
   +'<div class="pp-k"><div><b>'+act.length+'</b><span>近期款</span></div><div class="'+(nOps===act.length?'g':'')+'"><b>'+nOps+' / '+act.length+'</b><span>有 OBD 工序</span></div><div class="'+(nAp===act.length?'g':'')+'"><b>'+nAp+' / '+act.length+'</b><span>IE 已核可 SMV</span></div><div class="'+(noOps.length?'r':'g')+'"><b>'+noOps.length+'</b><span>缺 OBD 工序</span></div></div>'
   +'<div class="pp-bar"><i style="width:'+pct(nOps,act.length)+'%;background:'+(pct(nOps,act.length)>=80?'#2E7D32':pct(nOps,act.length)>=40?'#F9A825':'#C62828')+'"></i></div>'
   +(noOps.length?'<p class="pp-l">缺 OBD 工序的款（🔴＝現在正在做）：'+noOps.length+'</p><div class="pp-ch">'+sort(noOps).map(ch).join('')+'</div>':'<p class="pp-l">✅ 近期款都有 OBD 工序</p>')
   +(noAp.length?'<p class="pp-l">還沒有 IE 核可 SMV 的款：'+noAp.length+'</p><div class="pp-ch">'+sort(noAp).map(ch).join('')+'</div>':'')
   +'<p class="pp-l">全部 '+all.length+' 款（含舊款、顏色款）：有 OBD 工序 '+allOps+'、IE 核可 '+allAp+'、有 BOM '+all.filter(x=>(x.items||[]).length).length+'。顏色款（例：RES1200BK）沿用本款（RES1200）的工序／SMV。</p></div>';
  el.onclick=e=>{const o=e.target.closest('[data-o]');if(o){const i=o.dataset.o.indexOf('|');openCard(o.dataset.o.slice(0,i),o.dataset.o.slice(i+1))}};
 }catch(e){el.innerHTML='<div class="pp">⚠️ '+E(e.message||e)+'</div>'}}
g.VRTPhotoCoverage={version:'1.1',open,collect,summaryText,stats,DOMS,mountPanel,mountSmv};
})(window);
