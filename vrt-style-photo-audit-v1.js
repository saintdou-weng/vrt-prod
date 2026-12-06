/* Read and reconcile only style photos. The prepared bundle is private, local to the browser. */
(function(g){'use strict';
const E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s??'').normalize('NFKC').replace(/[\u200b\ufeff]/g,'').trim().toUpperCase().replace(/\s+/g,' ');
const code=s=>norm(s).replace(/\.0+$/,'');
const client=s=>{
 const n=norm(s).replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
 if(/^(ADI|AMERICAN DAWN)\b/.test(n))return 'ADI';
 if(/^(ALSCO (?:PTE|SINGAPORE)|ALSCO|ALSCOL)$/.test(n)||/^ALSCO PTE\b/.test(n))return 'ALSCO';
 if(/^(ALS|ASL|AUSTRALIAN LINEN|AUSTRALIA LINEN)\b/.test(n))return 'ALS';
 if(/^(WPL|WHITE PLAINS LINEN)\b/.test(n))return 'WPL';
 if(/^(NU|NORTHERN UNIFORM|NORTERN UNIFORM)\b/.test(n))return 'NU';
 if(/^(MAGNUS|MAGNUS TEXTILE)\b/.test(n))return 'MAGNUS';
 if(/^DICKSON\b/.test(n))return 'DICKSON';
 if(/^(RED KAP|REDKAP)\b/.test(n))return 'REDKAP';
 return n;
};
const verifiedStage=r=>r.stage==='sketch'||/\bSKETCH\b|線稿|图稿|款式圖/i.test(r.caption||'')?'sketch':/^(photo|sample|revise)$/.test(r.stage||'')?'photo':'unknown';
function raster(u){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>{try{const c=document.createElement('canvas');c.width=c.height=48;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,48,48);x.drawImage(im,0,0,48,48);ok(x.getImageData(0,0,48,48).data)}catch(e){no(e)}};im.onerror=no;im.src=u});}
const distance=(a,b)=>{
 if(!a||!b)return {mean:255,strong:1};
 let t=0,large=0;
 for(let i=0;i<a.length;i+=4){const v=(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]))/3;t+=v;if(v>38)large++;}
 return {mean:t/(a.length/4),strong:large/(a.length/4)};
};
const hex=buf=>Array.from(new Uint8Array(buf)).map(x=>x.toString(16).padStart(2,'0')).join('');
const rowType=r=>r&&['photo','sketch'].includes(r.stage);
function safeGetPath(p){return /^assets\/[0-9]{3}_[0-9]+\.(?:png|jpg|jpeg|webp|gif|bmp)$/i.test(p||'');}
function safeCsv(name,rows){
 const s='\uFEFF'+rows.map(r=>r.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const u=URL.createObjectURL(new Blob([s],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);
}
function open(loadCards){
 const P=g.VRTPhotos,Z=g.VRTPhotoImport;if(!P||!Z?.unzip)throw new Error('照片模組未就緒');
 const el=document.createElement('div');el.className='vp-lib';el.style.zIndex=10000;
 el.innerHTML='<div class="vp-lib-box"><div class="vp-lib-hd"><b>款式照片｜逐款雲端核對</b><button class="vp-btn ghost" data-x>✕</button></div><div class="vp-lib-body" style="overflow:auto;padding:15px"><p>只核對與補入正確款式的照片，不寫入 SMV、BOM 或生產資料。原有照片一律保留。</p><label class="vp-btn">選擇已核對的照片 ZIP<input type="file" accept=".zip"></label> <button class="vp-btn" data-write hidden>只補確定的款式照並讀回</button> <button class="vp-btn ghost" data-export hidden>下載逐款結果 CSV</button><p data-status role="status"></p><div data-result></div></div></div>';
 document.body.appendChild(el);const q=s=>el.querySelector(s);let busy=false,result=null;
 q('[data-x]').onclick=()=>{if(!busy)el.remove();};
 const status=s=>q('[data-status]').textContent=s;
 const head=['列號','客戶','完整款號','PROD款號','新版圖片','舊版','標準實物','Sketch','歷史照','批次判定','備註'];
 const outRows=entries=>entries.map(x=>[x.row,x.customer,x.style,x.key||'',x.images.length,({'same-content':'與新版同圖','same-content-different-resize':'同圖，不同比例','old-source-no-image':'原表未附圖','no-old-style':'舊版未列'})[x.oldNote]||x.oldNote,x.real,x.sketch,x.hist,x.state,x.notes.join('；')]);
 const draw=()=>{
  const rows=outRows(result.entries);q('[data-result]').innerHTML='<p>'+E(result.summary)+'</p><div style="overflow:auto"><table style="min-width:950px;width:100%;text-align:left"><thead><tr>'+head.map(x=>'<th>'+E(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr data-source-row="'+r[0]+'" style="border-top:1px solid #7774">'+r.map(v=>'<td style="padding:6px">'+E(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const comparisons=result.entries.flatMap(x=>x.pairs.map((p,i)=>({x,p,i})));
  const safe=u=>/^data:image\/(png|jpeg|webp);base64,[A-Z0-9+/=]+$/i.test(u||'')?E(u):'';
  if(comparisons.length)q('[data-result]').insertAdjacentHTML('afterbegin','<details open><summary>待確認照片並排對照（左新版／右雲端）</summary>'+comparisons.map(({x,p,i})=>'<figure data-compare="'+x.row+'-'+i+'" style="display:inline-block;margin:4px"><figcaption>'+E(x.style+' · '+p.note)+'</figcaption><img alt="'+E(x.style)+' 新版" style="height:145px;max-width:180px;object-fit:contain" src="'+safe(p.source)+'"><img alt="'+E(x.style)+' 雲端" style="height:145px;max-width:180px;object-fit:contain" src="'+safe(p.cloud)+'"></figure>').join('')+'</details>');
  q('[data-export]').hidden=false;q('[data-write]').hidden=!result.additions.length&&!result.repairs.length;
 };
 async function audit(f){
  if(f.size>24000000)throw new Error('ZIP 太大');
  const z=await Z.unzip(await f.arrayBuffer());const input=JSON.parse(await z.text('audit.json'));const list=input.styles;
  if(input.version!==1||!Array.isArray(list)||list.length<1||list.length>220||new Set(list.map(x=>client(x.customer)+'|'+code(x.style))).size!==list.length)throw new Error('款式清單筆數或鍵值無法驗證');
  status('同步讀取正式款式索引與雲端照片，先不寫入…');
  const cloud=await P.styleAuditRead(),cards=await loadCards();const by=new Map();
  for(const x of cards){const k=code(x.key);if(!by.has(k))by.set(k,[]);by.get(k).push(x);}
  const isActive=r=>!r.retired&&r.slot==='ref',photos=new Map(),memo=new Map();
  for(const r of cloud.rows){const k=code(r.itemKey);if(!photos.has(k))photos.set(k,[]);photos.get(k).push(r);}
  const px=u=>u?(memo.get(u)||((v)=>{memo.set(u,v);return v})(raster(u).catch(()=>null))):Promise.resolve(null);
  const additions=[],repairs=new Map(),entries=[];
  for(const r of list){
   if(!Number.isInteger(r.row)||!r.customer||!r.style||!Array.isArray(r.images)||r.images.length>5)throw new Error('照片來源列不完整');
   const e={...r,notes:[],pairs:[],real:0,sketch:0,hist:0,state:'待核對'};entries.push(e);
   const avail=by.get(code(r.style))||[],exact=avail.filter(c=>client(c.cust)===client(r.customer));const sameKey=photos.get(code(r.style))||[];
   const emptyBuyer=avail.length===1&&!norm(avail[0].cust)&&r.buyerCorroborated===true;
   const canWrite=exact.length===1||emptyBuyer;
   const initial=!avail.length?'正式款式卡尚未讀到':!exact.length?'客戶未對上':'款式卡不唯一';
   if(!canWrite)e.notes.push(avail.map(c=>c.cust).filter(Boolean).join('／')||'不建立新款式卡');
   else if(emptyBuyer)e.notes.push('款式卡客戶空白，已與獨立 IE 原表核對客戶；未改買主');
   const card=exact[0]||avail[0]||{key:r.style,cust:r.customer};e.key=code(card.key);
   if(!r.images.length)e.notes.push('新舊來源皆未附圖');
   const refs=sameKey.filter(isActive),live=sameKey.filter(x=>!x.retired);
   e.hist=Math.max(0,refs.length-1);e.real=refs.filter(x=>verifiedStage(x)==='photo').length;e.sketch=refs.filter(x=>verifiedStage(x)==='sketch').length;
   const fullMissing=live.filter(x=>!x.hash||!cloud.m.hashes['img_'+x.hash.slice(0,24)]);
   const duplicateIds=new Map();for(const x of live)if(x.hash)duplicateIds.set(x.hash,(duplicateIds.get(x.hash)||0)+1);
   const duplicates=[...duplicateIds.values()].reduce((a,n)=>a+Math.max(0,n-1),0);
   if(duplicates)e.notes.push('已有完全相同圖 '+duplicates+' 筆，保留未刪');
   if(fullMissing.length)e.notes.push('雲端原圖索引缺 '+fullMissing.length+' 筆');
   const cover=refs.find(x=>x.cover)||refs.slice().sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0];
   const staged=[];let found=0,amb=0,add=0;
   for(const a of r.images){
    if(!rowType(a)||!safeGetPath(a.path))throw new Error('照片類型或檔名不安全');
    const bytes=await z.get(a.path);if(!bytes?.length||bytes.length>6000000||hex(await crypto.subtle.digest('SHA-256',bytes))!==a.digest)throw new Error('照片檔內容核對失敗：'+r.style);
    const mime=a.path.endsWith('.png')?'image/png':a.path.endsWith('.webp')?'image/webp':a.path.endsWith('.gif')?'image/gif':a.path.endsWith('.bmp')?'image/bmp':'image/jpeg';
    const prepared=await P.prepareStylePhoto(new File([bytes],a.path.split('/').pop(),{type:mime}));
    const point=await px(prepared.thumb),comparisons=[];
    for(const x of live.concat(staged.map(s=>s.idx))){
      const d=distance(point,await px(x.thumb));comparisons.push({x,...d,equal:x.hash===prepared.hash});
    }
    comparisons.sort((a,b)=>Number(b.equal)-Number(a.equal)||a.mean-b.mean);
    const same=comparisons.filter(c=>c.equal||(c.mean<5.4&&c.strong<.034));
    if(same.length){
      found++;const ref=same.find(c=>isActive(c.x))||same[0];
      if(!cloud.m.hashes['img_'+String(ref.x.hash||'').slice(0,24)]&&!staged.some(y=>y.idx.id===ref.x.id)){amb++;e.notes.push('同圖已有縮圖，但未核到雲端原圖');}
      if(canWrite&&same.length===1&&isActive(ref.x)&&verifiedStage(ref.x)!==a.stage&&!staged.some(y=>y.idx.id===ref.x.id)){
        let cap=String(ref.x.caption||'');
        if(a.stage==='photo')cap=cap.replace(/\bSKETCH\b|線稿|图稿|款式圖/gi,'').trim();
        if(a.stage==='sketch'&&!/sketch|線稿|款式圖/i.test(cap))cap=('Sketch · '+cap).trim();
        repairs.set(ref.x.id,{id:ref.x.id,itemKey:ref.x.itemKey,hash:ref.x.hash,stage:a.stage,caption:cap});
      }
      continue;
    }
    if(comparisons[0]?.mean<15.5){amb++;e.notes.push('有近似圖片，先不重複補匯');e.pairs.push({source:prepared.thumb,cloud:comparisons[0].x.thumb,note:a.stage==='sketch'?'線稿':'實物'});continue;}
    if(!canWrite){amb++;e.notes.push('此款號下未核到新版同圖，不寫入');if(comparisons[0]?.x.thumb)e.pairs.push({source:prepared.thumb,cloud:comparisons[0].x.thumb,note:'客戶或款式卡待核'});continue;}
    // Never guess whether an unrelated current cover is the right variant.
    if(a.primary&&refs.some(x=>verifiedStage(x)===a.stage||verifiedStage(x)==='unknown')){amb++;e.notes.push('同類舊照與新版不同，保留等人工核對');continue;}
    if(fullMissing.length){amb++;e.notes.push('既有照片原圖缺失，需先確認');continue;}
    const month='2026-12',hist=!!cover||!a.primary;
    const idx={id:P.styleAuditIndexId(e.key,prepared.hash,month),kind:'idx',domain:'style',itemKey:e.key,itemName:[card.key,card.cust,card.name].filter(Boolean).join(' · ').slice(0,120),slot:'ref',month,caption:(a.stage==='sketch'?'Sketch 線稿':'實物照')+(hist?' · 歷史 / 補充角度':'')+' · IE 新版列 '+r.row,stage:a.stage,cover:!hist&&a.stage==='photo',at:hist&&cover?'2026-11-27T00:00:00':'2026-12-05T00:00:00',hash:prepared.hash,ah:prepared.ah,thumb:prepared.thumb,w:prepared.w,h:prepared.h,bytes:prepared.bytes,by:'style-audit',retired:false,_smartBucket:'idx_style'};
    const im={hash:prepared.hash,id:'im_'+prepared.hash,kind:'img',data:prepared.data,_smartBucket:'img_'+prepared.hash.slice(0,24)};
    staged.push({idx,im});additions.push({idx,im});add++;
   }
   e.state=!canWrite?initial:amb?'待人工確認':add?'可補照片':r.images.length?'新版照片已對到':'無來源圖片';
   if(!canWrite&&found)e.notes.push('照片庫同款號已有同圖，因款式卡或客戶未核實，沒有變更');
   e.notes.push('新版 '+found+' 張已對到'+(add?'；可補 '+add+' 張':'')+(amb?'；待確認 '+amb+' 張':''));
  }
  const summary='新版 '+entries.length+' 款；正式照片索引 '+cloud.rows.length+' 筆；可補 '+additions.length+' 張；可校正分類 '+repairs.size+' 張。';
  return {entries,summary,additions,repairs:[...repairs.values()],rev:cloud.m.revision};
 }
 q('input[type=file]').onchange=async ev=>{
  if(busy||!ev.target.files[0])return;
  busy=true;try{result=await audit(ev.target.files[0]);draw();status('比較完成，確認後才會補入。');}catch(e){status(e.message||e.name);}finally{busy=false;}
 };
 q('[data-write]').onclick=async()=>{
  if(busy||!result)return;busy=true;q('[data-write]').disabled=true;
  try{
   status('提交確定的照片，並讀回雲端索引與原圖…');
   const verified=await P.styleAuditWrite(result.rev,result.additions,result.repairs);
   for(const e of result.entries){
    if(!e.key)continue;
    const refs=verified.rows.filter(x=>!x.retired&&x.slot==='ref'&&x.itemKey===e.key);
    e.hist=Math.max(0,refs.length-1);
    e.real=refs.filter(x=>verifiedStage(x)==='photo').length;
    e.sketch=refs.filter(x=>verifiedStage(x)==='sketch').length;
    if(e.state==='可補照片')e.state='已補入並雲端讀回';
   }
   result.summary+=' 已補 '+verified.added+' 張、分類校正 '+verified.corrected+' 張，均經雲端讀回。';
   result.additions=[];result.repairs=[];draw();status('☁ 雲端讀回已驗證。');
  }catch(e){status(e.message||e.name);}finally{busy=false;q('[data-write]').disabled=false;}
 };
 q('[data-export]').onclick=()=>{if(result)safeCsv('VRT_PROD_160款式照片逐款驗收.csv',[head,...outRows(result.entries)]);};
}
g.VRTStylePhotoAudit={open};
})(window);
