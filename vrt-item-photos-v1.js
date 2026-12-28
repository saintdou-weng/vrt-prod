/* VRT 物品照片 v1.0（2026-11-14）
   Paul 11/14：布料、零件、針、瑕疵、客戶、款式／BOM、出貨、線別／組別…每個「物品頁」都能放參考照片：
   ⭐ 標準照（最正確的那張）＋ ⚠️ 每月不同／異常照（依月份分開、同一張不重複）。另有 📷 照片庫：依類別分頁看全部。
   存放：這台的 IndexedDB（看過就不再下載）＋ 雲端 PROD Smart Sync 的 item_photos（同一個 GAS，不用改後端）。
   雲端只「加」不「刪」：封存＝標記不顯示，雲端筆數不會變少（不會觸發少覆多，也不會沒經同意刪雲端資料）。 */
(function(g){
'use strict';
if(g.VRTPhotos&&g.VRTPhotos.version)return;
const VERSION='1.6.8',TOOL='item_photos',DBN='VRT_ItemPhotos';
const DOMAINS=[
 ['fabric','🧶','布料','Fabric'],['accessory','🧷','輔料','Accessories'],['parts','🔩','零件','Spare parts'],['needle','🪡','針','Needles'],['defect','🔍','瑕疵','Defects'],
 ['customer','👥','客戶','Customers'],['style','📐','款式／BOM','Styles / BOM'],['ship','🚢','成品／出貨','FG / Shipping'],
 ['line','🧵','線別／組別','Lines / Teams'],['machine','⚙️','機台','Machines'],['tool','🧰','器具／工具','Equipment / tools'],['sample','🧪','打樣／馬克','Samples / markers'],['other','📦','其他','Other']];
const DOM=Object.fromEntries(DOMAINS.map(d=>[d[0],d]));
const E=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normKey=k=>String(k==null?'':k).replace(/[​﻿]/g,'').replace(/\s+/g,' ').trim().toUpperCase();
const ymNow=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
const isoLocal=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds())};
const gasUrl=()=>{try{return String((g.VRTPlatform&&g.VRTPlatform.getGasUrl&&g.VRTPlatform.getGasUrl())||(g.VRT_DEPLOY_CONFIG&&g.VRT_DEPLOY_CONFIG.gasUrl)||'').trim()}catch(_){return ''}};

/* ── 與 Smart Sync 相同的雜湊規則（雲端核對 bucket 用）── */
function stable(v){
  if(v===null||v===undefined)return 'null';
  if(typeof v==='number'||typeof v==='boolean')return JSON.stringify(v);
  if(typeof v==='string')return JSON.stringify(v);
  if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
  if(typeof v==='object')return '{'+Object.keys(v).sort().filter(k=>!/^_smart/.test(k)&&!/^(updatedAt|createdAt|savedAt|timestamp|cloudUpdatedAt|lastCloudUpdatedAt|lastSync|lastSyncAt|syncedAt|syncAt|generatedAt|modifiedAt)$/i.test(k)).map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
  return JSON.stringify(String(v));
}
function fnv(str){let h=2166136261>>>0;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)}return ('00000000'+(h>>>0).toString(16)).slice(-8)}
async function hashText(str){
  try{if(g.crypto&&crypto.subtle&&g.TextEncoder){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,24)}}catch(_){}
  return fnv(str)+'_'+str.length.toString(36);
}
const sortRows=rs=>[...rs].sort((a,b)=>{const ka='id:'+a.id,kb='id:'+b.id;return ka<kb?-1:ka>kb?1:0});
const bucketHash=rows=>hashText(stable(sortRows(rows)));
const clean=r=>{const o={};for(const k of Object.keys(r))if(k!=='_pend')o[k]=r[k];return o};

/* ── IndexedDB ── */
let dbp=null;
function db(){return dbp||(dbp=new Promise((res,rej)=>{const q=indexedDB.open(DBN,1);q.onupgradeneeded=()=>{const d=q.result;if(!d.objectStoreNames.contains('idx'))d.createObjectStore('idx',{keyPath:'id'});if(!d.objectStoreNames.contains('img'))d.createObjectStore('img',{keyPath:'hash'});if(!d.objectStoreNames.contains('kv'))d.createObjectStore('kv')};q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)}))}
function tx(store,mode,fn){return db().then(d=>new Promise((res,rej)=>{const t=d.transaction(store,mode),s=t.objectStore(store);let out;const r=fn(s);if(r&&'onsuccess' in r)r.onsuccess=()=>{out=r.result};t.oncomplete=()=>res(out);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)}))}
const idbAll=s=>tx(s,'readonly',st=>st.getAll());
const idbGet=(s,k)=>tx(s,'readonly',st=>st.get(k));
const idbPut=(s,v,k)=>tx(s,'readwrite',st=>k===undefined?st.put(v):st.put(v,k));
const idbPutMany=(s,arr)=>tx(s,'readwrite',st=>{arr.forEach(v=>st.put(v))});

/* ── 記憶體索引 ── */
let IDX=new Map();const listeners=new Set();
function emit(){listeners.forEach(f=>{try{f()}catch(_){}})}
/* v1.2（Paul 11/18 匯入了卻看不到）：同一支手機／電腦的其他分頁、入口頁裡的子頁面也馬上看到新照片 */
let BC=null;try{BC=new BroadcastChannel('vrt-item-photos')}catch(_){}
function tell(){try{BC&&BC.postMessage('changed')}catch(_){}}
// IDB can contain only part of the cloud index when the browser quota is full.
 // A cross-tab notification must not discard verified in-memory cloud entries.
function mergePhotoCache(current,rows){
 for(const r of rows){if(!r?.id)continue;const old=current.get(r.id);
  if(!old||r._pend||old._pend&&stable(clean(old))===stable(clean(r)))current.set(r.id,r);
 }
 return current;
}
async function reloadIdx(){try{mergePhotoCache(IDX,await idbAll('idx'));emit()}catch(_){}}
if(BC)BC.onmessage=()=>{reloadIdx().then(()=>pull()).catch(()=>{})};
const ready=(async()=>{try{(await idbAll('idx')).forEach(r=>IDX.set(r.id,r))}catch(e){console.warn('[VRTPhotos] IDB',e)}})();
/* v1.6.4（Paul 12/24：款式卡變成輔料標籤圖）：12/16 一次照片表匯入把 190 張「#編號 DLBC料號 款號」的輔料標籤照放進了「款式」。
   這些料號在「輔料」都已有自己的照片，所以款式頁、款式卡、照片庫的款式分頁都不顯示它們（只是不顯示，雲端原圖與索引都不動、不刪）。 */
const ACC_CODE=/^#\d+\s+D[A-Z]{3}\d{4}\b/;
const misfiled=r=>r&&r.domain==='style'&&ACC_CODE.test(String(r.caption||''));
function itemRows(domain,key){const K=normKey(key);return [...IDX.values()].filter(r=>r.domain===domain&&r.itemKey===K&&!r.retired&&!misfiled(r))}
function summary(domain,key){const a=itemRows(domain,key),ref=a.filter(r=>r.slot==='ref').sort((x,y)=>String(y.at).localeCompare(String(x.at))),mon=a.filter(r=>r.slot==='month');const cover=(ref.find(r=>r.cover)||ref[0]||mon.slice().sort((x,y)=>String(y.at).localeCompare(String(x.at)))[0]||null);
  const months=[...new Set(mon.map(r=>r.month))].sort();return {ref:ref.length,month:mon.length,total:a.length,cover:cover&&cover.thumb||'',lastMonth:months[months.length-1]||'',thisMonth:mon.filter(r=>r.month===ymNow()).length}}

/* ── 影像壓縮＋指紋 ── */
function loadImg(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{res(im);setTimeout(()=>URL.revokeObjectURL(u),2000)};im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('不是可讀的圖片 Not an image：'+file.name))};im.src=u})}
function draw(im,max,q){const w0=im.naturalWidth||im.width,h0=im.naturalHeight||im.height,s=Math.min(1,max/Math.max(w0,h0)),w=Math.max(1,Math.round(w0*s)),h=Math.max(1,Math.round(h0*s));const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(im,0,0,w,h);return {data:c.toDataURL('image/jpeg',q),w,h,c}}
function aHash(im){const c=document.createElement('canvas');c.width=8;c.height=8;const x=c.getContext('2d');x.drawImage(im,0,0,8,8);const d=x.getImageData(0,0,8,8).data,v=[];for(let i=0;i<64;i++)v.push((d[i*4]*.299+d[i*4+1]*.587+d[i*4+2]*.114));const m=v.reduce((a,b)=>a+b,0)/64;return v.map(x=>x>=m?'1':'0').join('')}
const ham=(a,b)=>{if(!a||!b||a.length!==b.length)return 99;let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;return n};
/* v4.62（Paul 11/29）款式照：原本的 sketch／圖稿在有實物樣品或改款照片進來時，自動退到「以前的標準照」保留，不刪 */
const STAGE={sketch:'🖊 圖稿 Sketch',photo:'📸 實物 Photo',sample:'👕 樣品 Sample',revise:'✂️ 改款 Revision'},STAGES=['sketch','photo','sample','revise'];
const stageTag=r=>r&&r.stage&&STAGE[r.stage]?STAGE[r.stage]:'';
function sketchy(im){try{const c=document.createElement('canvas');c.width=48;c.height=48;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,48,48);x.drawImage(im,0,0,48,48);const d=x.getImageData(0,0,48,48).data;let wh=0,sat=0;
  for(let i=0;i<d.length;i+=4){const r=d[i],g=d[i+1],b=d[i+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b);if(mn>225)wh++;sat+=mx?(mx-mn)/mx:0}const n=d.length/4;return wh/n>.55&&sat/n<.08}catch(e){return false}}
async function prepare(file){const im=await loadImg(file);const full=draw(im,1600,.84),th=draw(im,320,.74);/* 11/29 Paul：照片要清楚——大圖 1600／0.84、小圖 320／0.74；小圖才放在清單裡，開頁速度不受大圖影響 */return {data:full.data,thumb:th.data,w:full.w,h:full.h,bytes:Math.round(full.data.length*.75),hash:await hashText(full.data),ah:aHash(im),sk:sketchy(im)}}

/* ── 新增照片（同一物品同一張不重複；月份照同月不重複；幾乎一樣也略過）── */
async function add(files,ctx){await ready;const out={added:0,dup:0,err:[]};const K=normKey(ctx.key);if(!K||!DOM[ctx.domain])throw new Error('缺少物品 Missing item');
  for(const f of [...files]){try{const p=await prepare(f);const slot=ctx.slot==='month'?'month':'ref',month=slot==='month'?(ctx.month||ymNow()):ymNow();
    const toolSmart=ctx.domain==='tool'&&ctx.toolSmart===true;const same=itemRows(ctx.domain,K).filter(r=>r.slot===slot&&(slot==='ref'||r.month===month));
    if(toolSmart){const match=itemRows(ctx.domain,K).find(r=>r.hash===p.hash);if(match){if(slot==='ref'&&(!match.cover||match.slot!=='ref')){await setCover(match.id);await update(match.id,{photoRole:'standard',caption:String(ctx.caption||match.caption||'').slice(0,200)});out.added++;}else out.dup++;continue;}}
    if(!toolSmart&&same.some(r=>r.hash===p.hash||(ham(r.ah,p.ah)===0&&r.w===p.w&&r.h===p.h&&Math.abs((r.bytes||0)-p.bytes)<p.bytes*.04)||(r.w===p.w&&r.h===p.h&&ham(r.ah,p.ah)<=4))){out.dup++;continue}
    const rec={id:'ix_'+p.hash.slice(0,16)+'_'+fnv(ctx.domain+'|'+K+'|'+slot+'|'+month),kind:'idx',domain:ctx.domain,itemKey:K,itemName:String(ctx.name||ctx.key||'').slice(0,120),slot,month,caption:String(ctx.caption||'').slice(0,200),hash:p.hash,ah:p.ah,thumb:p.thumb,w:p.w,h:p.h,bytes:p.bytes,file:String(f.name||'').slice(0,120),at:isoLocal(),by:String(ctx.by||'web').slice(0,60),retired:false,stage:ctx.stage&&STAGE[ctx.stage]?ctx.stage:(p.sk?'sketch':'photo'),_smartBucket:'idx_'+ctx.domain,_pend:1};
    const imRec={hash:p.hash,id:'im_'+p.hash,kind:'img',data:p.data,_smartBucket:'img_'+p.hash.slice(0,24),_pend:1};
    if(toolSmart)rec.photoRole=ctx.photoRole||'standard';
    try{await idbPut('img',imRec);await idbPut('idx',rec);}
    catch(storageError){
      // Browser storage may be full although Drive can still accept a photograph.
      // Use the existing domain-specific writer, with real readback, without deleting any cache or original.
      if(!['accessory','fabric','style'].includes(ctx.domain)||slot!=='ref'||!(/QuotaExceeded|quota|storage.*full/i.test(String(storageError?.name)+' '+String(storageError?.message))))throw storageError;
      if(pushing||[...IDX.values()].some(r=>r.domain===ctx.domain&&r._pend))await push();
      const cloud=await styleAuditRead(ctx.domain);
      const exact=cloud.rows.find(r=>!r.retired&&r.itemKey===K&&r.hash===p.hash);
      if(exact){const rr=await verifiedPhotoBucket(cloud.m,'img_'+p.hash.slice(0,24));if(!rr.some(x=>x.hash===p.hash&&x.data===p.data))throw Error('既有照片原圖回讀不一致');out.dup++;continue}
      await styleAuditWrite(cloud.m.revision,[{idx:clean(rec),im:clean(imRec)}],[],ctx.domain);
      IDX.set(rec.id,clean(rec));out.added++;continue;
    }
    IDX.set(rec.id,rec);out.added++;if(slot==='ref'){if(toolSmart)await setCover(rec.id);else await stageCover(rec)}}catch(e){out.err.push([f.name,e?.name,e?.message||String(e)].filter(Boolean).join('：'))}}
  emit();tell();if(out.added&&!ctx.deferPush)push().catch(()=>{});return out}
async function update(id,patch){const r=IDX.get(id);if(!r)return;const n=Object.assign({},r,patch,{_pend:1});await idbPut('idx',n);IDX.set(id,n);emit();tell();push().catch(()=>{})}
/* 新的實物／樣品／改款照片 → 當封面，舊的圖稿留在歷史；新進來的是圖稿而已經有實物照 → 封面維持實物照 */
async function stageCover(rec){const ref=itemRows(rec.domain,rec.itemKey).filter(r=>r.slot==='ref'&&r.id!==rec.id).sort((x,y)=>String(y.at).localeCompare(String(x.at)));if(!ref.length)return;
  const shown=ref.find(r=>r.cover)||ref[0];
  if(rec.stage!=='sketch'){if(shown&&shown.stage==='sketch')await setCover(rec.id);return}
  const real=ref.find(r=>r.stage&&r.stage!=='sketch');if(real&&!ref.some(r=>r.cover))await setCover(real.id)}
async function setCover(id){const r=IDX.get(id);if(!r)return;for(const x of itemRows(r.domain,r.itemKey))if(x.cover&&x.id!==id)await update(x.id,{cover:false});await update(id,{slot:'ref',cover:true})}

/* ── 雲端 ── */
let st={text:'',type:'idle'};
function setStatus(text,type){st={text,type};emit()}
async function jget(q){const u=gasUrl();if(!u)throw new Error('這台還沒設定雲端（GAS URL）');const r=await fetch(u+(u.includes('?')?'&':'?')+q+'&t='+Date.now(),{redirect:'follow',cache:'no-store'});const j=await r.json();if(j&&j.ok===false&&j.error)throw new Error(j.error);return j}
async function jpost(body){const u=gasUrl();if(!u)throw new Error('這台還沒設定雲端（GAS URL）');const r=await fetch(u,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body),redirect:'follow'});if(!r.ok)throw new Error('照片雲端 HTTP '+r.status+'（'+body.action+'）');let j;try{j=await r.json()}catch(_){throw new Error('照片雲端回應不是 JSON（'+body.action+'）')}if(!j||j.ok===false||j.data?.ok===false)throw new Error((j&&j.error)||j?.data?.error||'雲端沒有回應');return j}
async function manifest(){const j=await jget('action=smartManifest&tool='+TOOL);const m=j.data||j;return {exists:!!m.exists,hashes:m.hashes||{},counts:m.counts||{},revision:m.revision||m.updatedAt||'',meta:m.meta||{},legacy:!!m.legacy}}
async function bucket(k,h){const j=await jget('action=smartBucket&tool='+TOOL+'&bucket='+encodeURIComponent(k)+'&hash='+encodeURIComponent(h||''));const rows=(j.data&&j.data.records)||j.records||[];return rows.map(r=>r&&r._vrtValue?r._vrtValue:r)}
// Read the style bucket from the server, independently of local image storage.
async function verifiedPhotoBucket(m,k){
 const h=m.hashes[k];if(!h)return [];
 const j=await jget('action=smartBucket&tool='+TOOL+'&bucket='+encodeURIComponent(k)+'&hash='+encodeURIComponent(h));
 const body=j.data||j,rows=body.records;
 if(!Array.isArray(rows)||!Number.isInteger(Number(m.counts[k]))||rows.length!==Number(m.counts[k])||(body.hash&&body.hash!==h))throw new Error('雲端照片桶的筆數或版本不符：'+k);
 if(body.contentHash){const v=await hashText(JSON.stringify(rows));if(v!==body.contentHash&&v!==body.contentHashFallback)throw new Error('雲端照片內容無法驗證：'+k);}
 return rows.map(r=>r._vrtValue||r);
}
async function styleAuditRead(domain='style'){
 if(!['style','accessory','fabric','parts'].includes(domain))throw new Error('不允許的照片類別');const key='idx_'+domain;
 const m=await manifest();if(!m.exists||!m.revision||!m.hashes[key])throw new Error('正式雲端款式照片目錄未就緒');
 const rows=await verifiedPhotoBucket(m,key);
 if(rows.some(r=>r.domain!==domain||!r.id)||new Set(rows.map(r=>r.id)).size!==rows.length)throw new Error('正式照片索引身份不一致');
 return {m,rows};
}
function accIdentity(v,key,hash){
 if(!v||normKey(v.code)!==key||!/^DLBC[0-9]{4}$/.test(key)||!v.name||!v.source||!/^([a-f0-9]{64})$/.test(v.sourceDigest||'')||!hash)throw new Error('輔料基本資料需有原表及完整料號');
 return {code:key,name:String(v.name).trim().slice(0,160),source:String(v.source).trim().slice(0,160),sourceDigest:v.sourceDigest,verifiedAt:isoLocal()};
}
async function styleAuditWrite(rev,additions,repairs,domain='style'){
 if(!['style','accessory','fabric'].includes(domain))throw new Error('不允許的照片寫入範圍');
 const key='idx_'+domain;
 if(pushing||[...IDX.values()].some(r=>r.domain===domain&&r._pend))throw new Error('有其他款式照等待同步；先保留資料，不並行寫入');
 const {m,rows}=await styleAuditRead(domain);
 if(m.revision!==rev)throw new Error('照片索引已變動，請重新比對');
 const map=new Map(rows.map(r=>[r.id,r])),buckets={},ids=new Set();
 for(const x of additions){
  const {idx,im}=x;
  if(!idx.itemKey||idx.domain!==domain||idx.slot!=='ref'||!STAGE[idx.stage]||idx.hash!==im.hash||!im.data||idx._smartBucket!==key||map.has(idx.id))throw new Error('款式照方案不一致，未寫入');
  if(rows.some(r=>!r.retired&&r.itemKey===idx.itemKey&&r.hash===idx.hash))throw new Error('已有同款同圖，請先重新比對');
  const k='img_'+idx.hash.slice(0,24);if(!m.hashes[k])buckets[k]=[clean(im)];
  if(idx.accessoryIdentity&&domain!=='accessory')throw new Error('輔料基本卡不能寫入其他相片區');
  ids.add(idx.id);map.set(idx.id,clean(idx.accessoryIdentity?{...idx,accessoryIdentity:accIdentity(idx.accessoryIdentity,idx.itemKey,idx.hash)}:idx));
 }
 for(const x of repairs){
  const old=map.get(x.id);
  if(!old||old.retired||old.hash!==x.hash||old.itemKey!==x.itemKey)throw new Error('待處理照片已變動');
  if(x.accessoryIdentity){
    if(domain!=='accessory'||old.slot!=='ref'||!m.hashes['img_'+String(old.hash).slice(0,24)])throw new Error('來源與輔料雲端原圖未對上');
    if(old.accessoryIdentity&&old.accessoryIdentity.sourceDigest!==x.accessoryIdentity.sourceDigest)throw new Error('同料號已有不同登記，複核後再處理');
    ids.add(x.id);map.set(x.id,{...old,accessoryIdentity:accIdentity(x.accessoryIdentity,old.itemKey,old.hash)});
  }else if(x.identity){
    const v=x.identity;if(domain!=='style'||normKey(v.style)!==old.itemKey||!v.customer||!v.source||!/approved/i.test(String(v.approval||''))||!Number.isInteger(v.row))throw new Error('只接受可追溯的已核可款式識別');
    ids.add(x.id);map.set(x.id,{...old,verifiedStyleIdentity:{style:old.itemKey,customer:String(v.customer).trim().slice(0,120),name:String(v.name||'').slice(0,100),source:String(v.source).slice(0,160),row:v.row,verifiedAt:isoLocal()}});
  }else{
    if(!STAGE[x.stage])throw new Error('無法辨識照片分類');
    ids.add(x.id);map.set(x.id,{...old,stage:x.stage,caption:String(x.caption).slice(0,200)});
  }
 }
 const hashes={...m.hashes},counts={...m.counts},payload={},contentHashes={};
 if(!ids.size)return {rows,added:0,corrected:0,m};
 buckets[key]=[...map.values()];
 for(const [k,b] of Object.entries(buckets)){const rr=sortRows(b);payload[k]=rr;hashes[k]=await bucketHash(rr);counts[k]=rr.length;contentHashes[k]=await hashText(JSON.stringify(rr));}
 const uploadId=Date.now().toString(36)+'_styleaudit_'+Math.random().toString(36).slice(2,9),changedBuckets=Object.keys(payload);
 for(const k of changedBuckets)await jpost({action:'smartBucket',tool:TOOL,uploadId,bucket:k,hash:hashes[k],contentHash:contentHashes[k],count:counts[k],records:payload[k]});
 await jpost({action:'smartCommit',tool:TOOL,uploadId,baseRevision:m.revision,contentHashes,allowShrink:false,hashes,counts,deleted:[],changedBuckets,recordCount:Object.values(counts).reduce((a,v)=>a+Number(v),0),meta:m.meta,summary:{photos:Object.keys(hashes).filter(k=>/^img_/.test(k)).length}});
 try{
  const next=await styleAuditRead(domain);
  if(next.m.hashes[key]!==hashes[key]||next.rows.length!==counts[key])throw new Error('款式索引版本不同');
  const by=new Map(next.rows.map(r=>[r.id,r]));
  if([...map.values()].some(r=>stable(r)!==stable(by.get(r.id))))throw new Error('索引逐筆讀回不一致');
  for(const x of additions){const k='img_'+x.im.hash.slice(0,24),rr=await verifiedPhotoBucket(next.m,k);if(!rr.some(r=>r.hash===x.im.hash&&r.data===x.im.data))throw new Error('照片原圖讀回失敗：'+x.idx.itemKey);}
  for(const x of repairs.filter(r=>r.accessoryIdentity)){const rr=await verifiedPhotoBucket(next.m,'img_'+x.hash.slice(0,24));if(!rr.some(r=>r.hash===x.hash&&r.data&&(r.data===x.expectedData||!x.expectedData)))throw new Error('既有輔料原圖無法獨立讀回：'+x.itemKey);}
  for(const r of next.rows)if(!IDX.get(r.id)?._pend)IDX.set(r.id,r);
  emit();
  return {rows:next.rows,added:additions.length,corrected:repairs.length,m:next.m};
 }catch(err){throw new Error('已提交雲端，但尚未驗證讀回：'+(err.message||err.name));}
}
/* v1.6.0（Paul 12/10「把舊零件照片對到正式料號，只改登記，不刪照片」）
   只改既有照片索引的 itemKey（舊鍵 → 正式料號），照片原圖、id、hash 都不動；不新增、不刪除、不退役。
   每筆要：舊索引存在且未退役、itemKey 跟提出時一樣、原圖桶存在、目標料號沒有同一張圖。一律寫前比 revision、寫後逐筆讀回。 */
async function photoRekey(rev,moves,domain='parts'){
 if(domain!=='parts')throw new Error('目前只開放零件照片改登記');
 if(!Array.isArray(moves)||!moves.length)throw new Error('沒有要改的照片');
 if(moves.length>200)throw new Error('一次最多 200 筆');
 const key='idx_'+domain;
 if(pushing||[...IDX.values()].some(r=>r.domain===domain&&r._pend))throw new Error('有其他零件照等待同步；先保留資料，不並行寫入');
 const {m,rows}=await styleAuditRead(domain);
 if(m.revision!==rev)throw new Error('照片索引已變動，請重新比對');
 const map=new Map(rows.map(r=>[r.id,r])),ids=new Set();
 for(const x of moves){
  const old=map.get(x.id),to=normKey(x.to);
  if(!old||old.retired||old.itemKey!==x.from||old.hash!==x.hash)throw new Error('待改照片已變動：'+String(x.from).slice(0,40));
  if(!to||to===old.itemKey)throw new Error('目標料號不正確：'+String(x.to).slice(0,40));
  if(!m.hashes['img_'+String(old.hash).slice(0,24)])throw new Error('原圖未見，不改：'+String(x.from).slice(0,40));
  if([...map.values()].some(r=>!r.retired&&r.id!==old.id&&r.itemKey===to&&r.hash===old.hash))throw new Error('目標料號已有同一張圖：'+to.slice(0,40));
  if(ids.has(old.id))throw new Error('同一張照片重複提出');
  ids.add(old.id);map.set(old.id,{...old,itemKey:to,itemName:String(x.name||old.itemName||to).slice(0,200),rekeyedFrom:old.itemKey,rekeyedAt:isoLocal()});
 }
 const rr=sortRows([...map.values()]);
 if(rr.length!==rows.length)throw new Error('筆數不一致，未寫入');
 const hashes={...m.hashes},counts={...m.counts},contentHashes={};
 hashes[key]=await bucketHash(rr);counts[key]=rr.length;contentHashes[key]=await hashText(JSON.stringify(rr));
 const uploadId=Date.now().toString(36)+'_rekey_'+Math.random().toString(36).slice(2,9);
 await jpost({action:'smartBucket',tool:TOOL,uploadId,bucket:key,hash:hashes[key],contentHash:contentHashes[key],count:counts[key],records:rr});
 await jpost({action:'smartCommit',tool:TOOL,uploadId,baseRevision:m.revision,contentHashes,allowShrink:false,hashes,counts,deleted:[],changedBuckets:[key],recordCount:Object.values(counts).reduce((a,v)=>a+Number(v),0),meta:m.meta,summary:{photos:Object.keys(hashes).filter(k=>/^img_/.test(k)).length}});
 try{
  const next=await styleAuditRead(domain);
  if(next.m.hashes[key]!==hashes[key]||next.rows.length!==counts[key])throw new Error('索引版本不同');
  const by=new Map(next.rows.map(r=>[r.id,r]));
  if([...map.values()].some(r=>stable(r)!==stable(by.get(r.id))))throw new Error('索引逐筆讀回不一致');
  for(const r of next.rows)if(!IDX.get(r.id)?._pend)IDX.set(r.id,r);
  try{await idbPutMany('idx',next.rows)}catch(_){}
  emit();
  return {moved:ids.size,m:next.m};
 }catch(err){throw new Error('已提交雲端，但尚未驗證讀回：'+(err.message||err.name));}
}
/* v1.6.5（Paul 12/26「輔料的照片移到輔料那邊」）：款式裡的標籤／輔料照搬到「輔料」同料號。
   原圖、hash 都不動也不刪；輔料已有同一張（或幾乎一樣）就不重複放；款式那筆改成封存（retired，可還原）。
   兩個索引同一次提交，寫前比 revision、寫後逐筆讀回。 */
async function photoToAccessory(rev,moves){
 if(!Array.isArray(moves)||!moves.length||moves.length>300)throw new Error('搬移筆數不正確');
 if(pushing||[...IDX.values()].some(r=>(r.domain==='style'||r.domain==='accessory')&&r._pend))throw new Error('有其他照片等待同步，先不並行寫入');
 const A=await styleAuditRead('style'),B=await styleAuditRead('accessory');
 if(A.m.revision!==rev||B.m.revision!==rev)throw new Error('照片索引已變動，請重新比對');
 const m=B.m,sm=new Map(A.rows.map(r=>[r.id,r])),am=new Map(B.rows.map(r=>[r.id,r])),ids=new Set();let copied=0,same=0;const at=isoLocal();
 for(const x of moves){
  const old=sm.get(x.id),to=normKey(x.to);
  if(!old||old.retired||old.hash!==x.hash||ids.has(x.id))throw new Error('待搬照片已變動：'+x.id);
  if(!/^D[A-Z]{3}\d{4}$/.test(to))throw new Error('輔料料號不正確：'+x.to);
  if(!m.hashes['img_'+String(old.hash).slice(0,24)])throw new Error('雲端找不到原圖，不搬：'+to);
  ids.add(x.id);
  const has=[...am.values()].some(r=>!r.retired&&r.itemKey===to&&(r.hash===old.hash||ham(r.ah,old.ah)<=4));
  if(has)same++;else{
   const id='ix_'+String(old.hash).slice(0,16)+'_'+fnv('accessory|'+to+'|ref|'+(old.month||ymNow()));
   if(am.has(id)&&!am.get(id).retired)throw new Error('輔料已有同一筆：'+to);
   const n=clean({...old,id,domain:'accessory',itemKey:to,itemName:String(x.name||to).slice(0,120),slot:'ref',cover:false,stage:'photo',retired:false,movedFrom:'style|'+old.itemKey,movedAt:at,_smartBucket:'idx_accessory'});
   delete n.verifiedStyleIdentity;am.set(id,n);copied++;
  }
  sm.set(x.id,{...old,retired:true,cover:false,movedTo:'accessory|'+to,movedAt:at});
 }
 const set={idx_style:sortRows([...sm.values()]),idx_accessory:sortRows([...am.values()])},hashes={...m.hashes},counts={...m.counts},contentHashes={},uploadId=Date.now().toString(36)+'_toacc_'+Math.random().toString(36).slice(2,9);
 if(set.idx_style.length!==A.rows.length||set.idx_accessory.length<B.rows.length)throw new Error('筆數不一致，未寫入');
 for(const k in set){hashes[k]=await bucketHash(set[k]);counts[k]=set[k].length;contentHashes[k]=await hashText(JSON.stringify(set[k]));await jpost({action:'smartBucket',tool:TOOL,uploadId,bucket:k,hash:hashes[k],contentHash:contentHashes[k],count:counts[k],records:set[k]})}
 await jpost({action:'smartCommit',tool:TOOL,uploadId,baseRevision:m.revision,contentHashes,allowShrink:false,hashes,counts,deleted:[],changedBuckets:Object.keys(set),recordCount:Object.values(counts).reduce((a,v)=>a+Number(v),0),meta:m.meta,summary:{photos:Object.keys(hashes).filter(k=>/^img_/.test(k)).length}});
 for(const d of ['style','accessory']){const next=await styleAuditRead(d),by=new Map(next.rows.map(r=>[r.id,r]));
  if(set['idx_'+d].some(r=>stable(r)!==stable(by.get(r.id))))throw new Error('已提交雲端，但讀回不一致：'+d);
  for(const r of next.rows)if(!IDX.get(r.id)?._pend)IDX.set(r.id,r);try{await idbPutMany('idx',next.rows)}catch(_){}}
 emit();tell();return {moved:ids.size,copied,same};
}
let pulling=null;const memoryPhotoHashes=new Map();
async function cachedPhotoBucketMatches(k,m,seen){
 if(memoryPhotoHashes.get(k)===m.hashes[k])return true;
 if(seen[k]!==m.hashes[k])return false;
 const rows=[...IDX.values()].filter(r=>r.domain===k.slice(4)&&!r._pend);
 if(rows.length!==Number(m.counts[k])||await bucketHash(rows)!==m.hashes[k])return false;
 memoryPhotoHashes.set(k,m.hashes[k]);return true;
}
function pull(){return pulling||(pulling=(async()=>{await ready;if(!gasUrl())return;setStatus('☁↓ 比對雲端照片…','busy');
  try{const m=await manifest();if(!m.exists){setStatus('☁ 雲端還沒有照片','ok');return}
    let seen={};try{seen=(await idbGet('kv','bh'))||{}}catch(_){}
    let n=0,cacheLimited=false;const failed=[];
    for(const k of Object.keys(m.hashes).filter(k=>/^idx_/.test(k))){
      try{
       if(await cachedPhotoBucketMatches(k,m,seen))continue;
       const rows=await verifiedPhotoBucket(m,k);
       if(rows.some(r=>!r?.id||r.domain!==k.slice(4))||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('雲端照片索引身份不符：'+k);
       const put=[];for(const r of rows){const old=IDX.get(r.id);if(old?._pend)continue;put.push(r);IDX.set(r.id,r);n++}
       memoryPhotoHashes.set(k,m.hashes[k]);
       // Readback is authoritative even if persistence fails; do not mark incomplete IDB as cached.
       try{if(put.length)await idbPutMany('idx',put);if(put.length===rows.length)seen[k]=m.hashes[k];else delete seen[k]}catch(err){delete seen[k];cacheLimited=true;}
       emit();
      }catch(err){failed.push(k+': '+(err.message||err));}
    }
    try{await idbPut('kv',seen,'bh')}catch(_){cacheLimited=true}
    if(failed.length)setStatus('☁↓ 部分照片未能回讀：'+failed.join('；')+'（已讀回 '+n+' 筆）','warn');
    else setStatus((n?'☁↓ 已核對 '+n+' 筆雲端照片':'☁ 照片已是最新')+(cacheLimited?' · 本機容量不足，直接顯示雲端資料':''),'ok');
    emit(); // A read-only pull never broadcasts changes to other tabs; prevents reload loops.
    push().catch(()=>{})
  }catch(e){setStatus('☁↓ 照片雲端暫時讀不到：'+(e.message||e),'warn')}finally{pulling=null}})())}
async function image(hash){const loc=await idbGet('img',hash);if(loc&&loc.data)return loc.data;
  const m=await manifest();const k='img_'+hash.slice(0,24);if(!m.hashes[k])return '';const rows=await bucket(k,m.hashes[k]);const r=rows.find(x=>x.hash===hash);if(r&&r.data){try{await idbPut('img',{hash,id:r.id,kind:'img',data:r.data,_smartBucket:k})}catch(err){if(err?.name!=='QuotaExceededError')throw err;}return r.data}return ''}
let pushing=null,again=false;
function push(){if(pushing){again=true;return pushing}return pushing=(async()=>{try{do{again=false;await pushOnce()}while(again)}finally{pushing=null}})()}
/* 2026-12-16：原本全部待傳照片傳完才一次登記，中途關頁／跳頁／斷線整批作廢 → 永遠「幾百張待上傳」。改成每批 40 張：傳完一批就登記一批、清掉待傳標記，下一批接著傳。 */
const PUSH_BATCH=8;
let photoRetryTimer=null;
// Scope only the existing photo domain/record IDs. Never resurrect stale local copies,
// never publish an index before its original exists, and never shrink any cloud bucket.
async function verifiedPhotoBatch(pend,io){
 const m=await io.manifest();if(!m.exists&&m.legacy)throw Error('雲端格式不符');
 const buckets={},expected=new Map(),domains=[...new Set(pend.map(r=>r.domain))];
 for(const d of domains){
  const k='idx_'+d,old=m.hashes[k]?await io.read(m,k):[];
  if(old.some(r=>!r.id||r.domain!==d)||new Set(old.map(r=>r.id)).size!==old.length)throw Error('相片索引身份不符：'+d);
  const map=new Map(old.map(r=>[r.id,r]));
  for(const r of pend.filter(x=>x.domain===d)){
   const previous=map.get(r.id);
   if(previous&&(previous.hash!==r.hash||previous.itemKey!==r.itemKey))throw Error('照片記錄已在雲端變更：'+r.itemKey);
   map.set(r.id,clean(r));
  }
  buckets[k]=[...map.values()].map(clean);
 }
 for(const h of [...new Set(pend.map(r=>r.hash))]){
  if(!h)throw Error('照片原圖編號缺失');
  const k='img_'+h.slice(0,24),local=await io.local(h);
  if(local?.data&&await hashText(local.data)!==h)throw Error('本機照片內容指紋不符：'+h.slice(0,12));
  if(m.hashes[k]){
   const rows=await io.read(m,k),im=rows.find(r=>r.hash===h&&r.data);
   if(!im||await hashText(im.data)!==h||local?.data&&local.data!==im.data)throw Error('雲端原圖不一致：'+h.slice(0,12));
   expected.set(h,im.data);
  }else{
   if(!local?.data)throw Error('缺少照片原圖，未上傳索引：'+h.slice(0,12));
   buckets[k]=[clean(local)];expected.set(h,local.data);
  }
 }
 const H={...m.hashes},C={...m.counts},contentHashes={},changed=[],payload={};
 for(const [k,v] of Object.entries(buckets)){
  const rows=sortRows(v),hash=await bucketHash(rows);
  if(rows.length<Number(m.counts[k]||0))throw Error('禁止縮減照片索引：'+k);
  if(m.hashes[k]===hash)continue;
  H[k]=hash;C[k]=rows.length;contentHashes[k]=await hashText(JSON.stringify(rows));changed.push(k);payload[k]=rows;
 }
 if(changed.length){
  const uploadId=Date.now().toString(36)+'_photo_'+Math.random().toString(36).slice(2,9);
  // Store originals first; commit index only after every staged image returns successfully.
  changed.sort((x,y)=>Number(x.startsWith('idx_'))-Number(y.startsWith('idx_'))||x.localeCompare(y));
  let i=0;for(const k of changed){io.status?.(++i,changed.length);await io.post({action:'smartBucket',tool:TOOL,uploadId,bucket:k,hash:H[k],contentHash:contentHashes[k],count:C[k],records:payload[k]})}
  await io.post({action:'smartCommit',tool:TOOL,uploadId,baseRevision:m.revision,contentHashes,allowShrink:false,hashes:H,counts:C,deleted:[],changedBuckets:changed,recordCount:Object.values(C).reduce((n,v)=>n+Number(v),0),meta:{...m.meta,kind:'VRT item photos',version:VERSION},summary:{photos:Object.keys(H).filter(k=>/^img_/.test(k)).length}});
 }
 // A response/HTTP timeout can happen after commit. Re-read on next run; matching
 // records become zero-write verification, and pending flags are only cleared here.
 const after=await io.manifest();
 for(const d of domains){
  const k='idx_'+d,rows=await io.read(after,k),by=new Map(rows.map(r=>[r.id,r]));
  if(rows.length<Number(m.counts[k]||0)||buckets[k].some(r=>!by.has(r.id)||stable(clean(r))!==stable(clean(by.get(r.id)))))throw Error('照片索引雲端回讀不一致：'+d);
 }
 for(const [h,data] of expected){
  const k='img_'+h.slice(0,24),rr=await io.read(after,k);
  if(!rr.some(r=>r.hash===h&&r.data===data))throw Error('原圖雲端回讀失敗：'+h.slice(0,12));
 }
 return {after,changed,domains};
}

/* Large, explicitly matched material charts use a cloud-first path. The source
   file stays in the preview until readback; no browser quota or IDB copy needed. */
async function materialCloudBatch(inputs,io){
 const results=inputs.map(()=>({added:0,dup:0,err:[]}));
 for(let start=0;start<inputs.length;start+=PUSH_BATCH){
  const chunk=inputs.slice(start,start+PUSH_BATCH),pending=[],images=new Map(),indexes=[];
  let m,old;
  try{
   m=await io.manifest();const d=chunk[0].ctx.domain,k='idx_'+d;
   if(!m.exists||!m.revision||!m.hashes[k])throw Error('正式照片目錄未就緒');
   if(chunk.some(x=>x.ctx.domain!==d||!['accessory','fabric'].includes(d)||x.ctx.slot!=='ref'))throw Error('照片批次類別不一致');
   old=await io.read(m,k);
   if(old.some(r=>!r.id||r.domain!==d)||new Set(old.map(r=>r.id)).size!==old.length)throw Error('照片索引身份不符');
   for(let j=0;j<chunk.length;j++){
    const {file,ctx}=chunk[j],out=results[start+j];
    try{
     const K=normKey(ctx.key);if(!K)throw Error('沒有正式料號');
     const p=await io.prepare(file),same=old.concat(pending).filter(r=>r.itemKey===K&&r.slot==='ref'&&!r.retired),exact=same.find(r=>r.hash===p.hash);
     if(exact){
      const stored=images.get(p.hash);if(stored){if(stored.data!==p.data)throw Error('照片內容指紋不一致');throw Error('本批同料號同圖重複，保留一張後重核')}
      const rr=await io.read(m,'img_'+p.hash.slice(0,24));if(!rr.some(r=>r.hash===p.hash&&r.data===p.data))throw Error('既有照片原圖未能回讀');out.dup=1;continue;
     }
     if(same.some(r=>r.w===p.w&&r.h===p.h&&ham(r.ah,p.ah)<=4))throw Error('已有相似照片，請核對是否需要保留新版本');
     const month=ymNow(),rec={id:'ix_'+p.hash.slice(0,16)+'_'+fnv(d+'|'+K+'|ref|'+month),kind:'idx',domain:d,itemKey:K,itemName:String(ctx.name||ctx.key||'').slice(0,120),slot:'ref',month,caption:String(ctx.caption||'').slice(0,200),hash:p.hash,ah:p.ah,thumb:p.thumb,w:p.w,h:p.h,bytes:p.bytes,file:String(file.name||'').slice(0,120),at:isoLocal(),by:'web',retired:false,stage:p.sk?'sketch':'photo',_smartBucket:k};
     const im={hash:p.hash,id:'im_'+p.hash,kind:'img',data:p.data,_smartBucket:'img_'+p.hash.slice(0,24)};
     pending.push(rec);images.set(p.hash,im);indexes.push(start+j);
    }catch(e){out.err.push(String(e.message||e))}
   }
   if(pending.length){
    const cloudIO={...io,local:async h=>images.get(h)};
    await verifiedPhotoBatch(pending,cloudIO);
    for(let i=0;i<pending.length;i++){results[indexes[i]].added=1;io.saved?.(pending[i]);}
   }
  }catch(e){
   for(let j=start;j<inputs.length;j++){const out=results[j];if(!out.added&&!out.dup&&!out.err.length)out.err.push('雲端未確認，保留來源：'+(e.message||e));}
   break;
  }
  io.progress?.(Math.min(start+PUSH_BATCH,inputs.length),inputs.length);
 }
 return results;
}
let materialBatchBusy=false;
async function addMaterialBatch(inputs){
 await ready;if(materialBatchBusy||pushing||[...IDX.values()].some(r=>r._pend&&inputs.some(x=>x.ctx.domain===r.domain)))throw Error('照片同步正在進行，保留原件並稍後再試');
 materialBatchBusy=true;
 try{return await materialCloudBatch(inputs,{manifest,read:verifiedPhotoBucket,prepare,post:jpost,saved:r=>IDX.set(r.id,clean(r)),status:(i,n)=>setStatus('☁↑ 雲端分批上傳 '+i+'/'+n+'…','busy'),progress:(i,n)=>setStatus('☁↑ 已處理 '+i+'/'+n+' 張，核對結果見匯入表','busy')});}
 finally{materialBatchBusy=false;emit();}
}

async function pushOnce(){await ready;const allPend=[...IDX.values()].filter(r=>r._pend);if(!allPend.length)return;if(!gasUrl()){setStatus('⚠️ '+allPend.length+' 張只在這台（沒有雲端設定）','warn');throw Error('沒有雲端設定')}
 const pend=allPend.slice(0,PUSH_BATCH);
 setStatus('☁↑ 核對及上傳 '+pend.length+' 張照片…','busy');
 try{
  let result;
  for(let attempt=0;attempt<2;attempt++){try{result=await verifiedPhotoBatch(pend,{manifest,read:verifiedPhotoBucket,local:h=>idbGet('img',h),post:jpost,status:(i,n)=>setStatus('☁↑ 上傳照片 '+i+'/'+n+'…','busy')});break}catch(e){if(attempt===0&&/revision|stale|changed|conflict/i.test(String(e.message)))continue;throw e}}
  const done=[];
  for(const r of pend){const cur=IDX.get(r.id);if(cur?._pend&&stable(clean(cur))===stable(clean(r)))done.push(clean(cur))}
  if(done.length)await idbPutMany('idx',done);
  for(const r of done)IDX.set(r.id,r);
  for(const h of [...new Set(done.map(r=>r.hash))]){const im=await idbGet('img',h);if(im?._pend)await idbPut('img',clean(im))}
  const seen=(await idbGet('kv','bh'))||{};for(const d of result.domains)seen['idx_'+d]=result.after.hashes['idx_'+d];await idbPut('kv',seen,'bh');
  const left=[...IDX.values()].filter(r=>r._pend).length;
  if(left){again=true;setStatus('☁↑ 正式回讀 '+done.length+' 張，尚有 '+left+' 張待同步…','busy');return}
  if(photoRetryTimer){clearTimeout(photoRetryTimer);photoRetryTimer=null}
  setStatus('☁↑ 照片雲端回讀完成（'+done.length+' 筆）','ok');emit();return
 }catch(e){
  again=false;setStatus('⚠️ '+pend.length+' 張尚未確認雲端：'+(e.message||e)+'（保留原件，稍後重試）','warn');
  if(!photoRetryTimer)photoRetryTimer=setTimeout(()=>{photoRetryTimer=null;push().catch(()=>{})},120000);
  throw e
 }
}

/* ── 樣式 ── */
function css(){if(document.getElementById('vrtPhotoCss'))return;const s=document.createElement('style');s.id='vrtPhotoCss';s.textContent=`
.vp{--vp-card:var(--card,#fff);--vp-line:var(--line,#e2e8f0);--vp-acc:var(--acc,#4f46e5);--vp-mut:var(--mut,#64748b);--vp-ink:var(--ink,#0f172a);color:var(--vp-ink);font-size:13px}
.vp-sec{background:var(--vp-card);border:1px solid var(--vp-line);border-radius:14px;padding:12px;margin-bottom:12px}
.vp-h{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}.vp-h b{font-size:14px}.vp-h .vp-n{font-size:11px;color:var(--vp-mut)}.vp-h .vp-sp{flex:1}
.vp-btn{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--vp-acc);background:var(--vp-acc);color:#fff;border-radius:10px;padding:7px 12px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap}
.vp-btn.ghost{background:transparent;color:var(--vp-acc)}.vp-btn input{display:none}
.vp-in{border:1px solid var(--vp-line);background:var(--vp-card);color:var(--vp-ink);border-radius:8px;padding:6px 8px;font:inherit;font-size:12px}
.vp-cover{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:8px}@media(max-width:640px){.vp-cover{grid-template-columns:1fr}}
.vp-big{position:relative;border-radius:12px;overflow:hidden;background:#0b1220;aspect-ratio:4/3;cursor:zoom-in}.vp-big img{width:100%;height:100%;object-fit:contain;display:block}
.vp-big i{position:absolute;left:8px;top:8px;background:#f59e0b;color:#fff;font-style:normal;font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px}
.vp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:6px}
.vp-th{position:relative;border-radius:10px;overflow:hidden;background:#0b1220;aspect-ratio:1/1;cursor:zoom-in;border:2px solid transparent}.vp-th.on{border-color:#f59e0b}
.vp-th img{width:100%;height:100%;object-fit:cover;display:block}.vp-th span{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(transparent,rgba(0,0,0,.75));color:#fff;font-size:10.5px;padding:10px 5px 3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vp-th em{position:absolute;right:4px;top:4px;font-style:normal;font-size:10px;background:rgba(220,38,38,.9);color:#fff;border-radius:6px;padding:0 5px}
.vp-empty{border:2px dashed var(--vp-line);border-radius:12px;padding:22px 12px;text-align:center;color:var(--vp-mut);line-height:1.7}
.vp-mh{display:flex;align-items:center;gap:8px;margin:12px 0 6px;font-weight:800}.vp-mh .vp-bar{flex:1;height:6px;border-radius:99px;background:var(--vp-line);overflow:hidden}.vp-mh .vp-bar i{display:block;height:100%;background:linear-gradient(90deg,#f59e0b,#ef4444)}
.vp-mh.now{color:#dc2626}
.vp-st{font-size:11.5px;padding:6px 10px;border-radius:8px;margin-bottom:10px;background:#eef2ff;color:#3730a3}.vp-st.ok{background:#ecfdf5;color:#047857}.vp-st.warn{background:#fffbeb;color:#b45309}.vp-st.idle{display:none}
.vp-lb{position:fixed;inset:0;z-index:99990;background:rgba(2,6,23,.92);display:flex;flex-direction:column}
.vp-lb-h{display:flex;align-items:center;gap:8px;padding:10px 12px;color:#fff}.vp-lb-h b{flex:1;font-size:14px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vp-lb-h button,.vp-lb-f button{border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.08);color:#fff;border-radius:9px;padding:7px 12px;font:inherit;font-size:13px;cursor:pointer}
.vp-lb-m{flex:1;display:flex;align-items:center;justify-content:center;min-height:0;padding:6px}.vp-lb-m img{max-width:100%;max-height:100%;object-fit:contain;border-radius:8px}
.vp-lb-f{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;padding:10px;color:#cbd5e1;font-size:12px;align-items:center}
.vp-lib{position:fixed;inset:0;z-index:9996;background:rgba(2,6,23,.55);display:flex;padding:10px}
.vp-lib-box{margin:auto;width:min(1180px,100%);height:100%;background:var(--bg,#f4f6fb);border:1px solid var(--vp-line);border-radius:16px;display:flex;flex-direction:column;overflow:hidden}
.vp-lib-hd{display:flex;align-items:center;gap:8px;padding:10px 12px;background:var(--hdr,#fff);border-bottom:1px solid var(--vp-line)}.vp-lib-hd b{flex:1;font-size:17px}
.vp-lib-tabs{display:flex;gap:2px;padding:0 8px;background:var(--hdr,#fff);border-bottom:1px solid var(--vp-line);overflow-x:auto}
.vp-lib-tabs button{border:0;background:none;color:var(--vp-mut);font:inherit;font-size:13px;padding:9px 12px;border-bottom:3px solid transparent;cursor:pointer;white-space:nowrap}.vp-lib-tabs button.on{color:var(--vp-acc);border-bottom-color:var(--vp-acc);font-weight:700}
.vp-lib-tabs button i{font-style:normal;font-size:10.5px;background:var(--chip,#f1f5f9);border-radius:99px;padding:0 6px;margin-left:4px}
.vp-lib-body{flex:1;overflow:auto;padding:12px 14px 30px}
.vp-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}
.vp-card{background:var(--vp-card);border:1px solid var(--vp-line);border-radius:14px;overflow:hidden;cursor:pointer}.vp-card:hover{border-color:var(--vp-acc)}
.vp-card .ph{aspect-ratio:4/3;background:#0b1220 center/cover no-repeat;display:grid;place-items:center;color:#64748b;font-size:28px}
.vp-card .tx{padding:8px 10px}.vp-card .tx b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.vp-card .tx span{font-size:11px;color:var(--vp-mut)}
.vp-hist{margin-top:8px}.vp-hist summary{cursor:pointer;font-size:13px;font-weight:700;color:#475569;padding:6px 0}.vp-hist summary small{font-weight:400;color:#94a3b8;margin-left:6px}
.vp-chip{display:inline-flex;align-items:center;gap:3px;font-size:11px;font-weight:700;border-radius:999px;padding:2px 8px;background:#fef3c7;color:#92400e;margin-left:6px;white-space:nowrap}.vp-chip.ref{background:#e0e7ff;color:#3730a3}
`;document.head.appendChild(s)}

/* ── v1.1 下載：單張（檔名＝料號）、整類匯出 ZIP（檔名＝料號，可直接再用「批次上傳」匯回）── */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=u=>{let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=CRC[(c^u[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0};
function zipStore(files){const te=new TextEncoder(),parts=[],cen=[];let off=0;const d=new Date(),dt=((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1))&0xFFFF,dd=(((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate())&0xFFFF;
  for(const f of files){const nm=te.encode(f.name),b=f.bytes,c=crc32(b);const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(10,dt,true);h.setUint16(12,dd,true);h.setUint32(14,c,true);h.setUint32(18,b.length,true);h.setUint32(22,b.length,true);h.setUint16(26,nm.length,true);
    parts.push(h.buffer,nm,b);const ce=new DataView(new ArrayBuffer(46));ce.setUint32(0,0x02014b50,true);ce.setUint16(4,20,true);ce.setUint16(6,20,true);ce.setUint16(8,0x0800,true);ce.setUint16(12,dt,true);ce.setUint16(14,dd,true);ce.setUint32(16,c,true);ce.setUint32(20,b.length,true);ce.setUint32(24,b.length,true);ce.setUint16(28,nm.length,true);ce.setUint32(42,off,true);cen.push(ce.buffer,nm);off+=30+nm.length+b.length}
  const cs=cen.reduce((s,x)=>s+(x.byteLength||x.length),0);const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
  return new Blob([...parts,...cen,e.buffer],{type:'application/zip'})}
const dataBytes=u=>{const b=atob(String(u).split(',')[1]||'');const a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a};
const safeName=s=>String(s||'photo').replace(/[\\/:*?"<>|\s]+/g,'_').slice(0,80);
function saveBlob(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
async function exportZip(domain,onProg){await ready;const by=new Map();[...IDX.values()].filter(r=>r.domain===domain&&!r.retired&&r.slot==='ref'&&!misfiled(r)).forEach(r=>{if(!by.has(r.itemKey))by.set(r.itemKey,[]);by.get(r.itemKey).push(r)});
  const files=[],rows=[['code / 料號','name / 名稱','file','date','caption']];let n=0,miss=0;
  for(const [k,list] of by){list.sort((a,b)=>(b.cover?1:0)-(a.cover?1:0)||String(b.at).localeCompare(String(a.at)));let j=0;
    for(const r of list){n++;onProg&&onProg(n);let d='';try{d=await image(r.hash)}catch(_){}if(!d){miss++;continue}const fn=safeName(k)+(j?'_'+(j+1):'')+'.jpg';j++;files.push({name:fn,bytes:dataBytes(d)});rows.push([k,r.itemName||'',fn,String(r.at||'').slice(0,10),r.caption||''])}}
  const csv='﻿'+rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');files.push({name:'index_清單.csv',bytes:new TextEncoder().encode(csv)});
  saveBlob(zipStore(files),'VRT_photos_'+domain+'_'+isoLocal().slice(0,10)+'.zip');return {files:files.length-1,miss}}

/* ── 大圖檢視（左右滑／鍵盤左右）── */
function viewer(list,i,opt){css();opt=opt||{};let k=i;const el=document.createElement('div');el.className='vp-lb';document.body.appendChild(el);
  const close=()=>{el.remove();document.removeEventListener('keydown',key)};
  const key=e=>{if(e.key==='Escape')close();if(e.key==='ArrowLeft')go(-1);if(e.key==='ArrowRight')go(1)};document.addEventListener('keydown',key);
  const go=d=>{const n=k+d;if(n<0||n>=list.length)return;k=n;paint()};
  async function paint(){const r=list[k];el.innerHTML=`<div class="vp-lb-h"><button data-a="x">✕</button><b>${E(r.itemName||r.itemKey)} · ${r.slot==='ref'?'⭐ 標準照 Standard':r.domain==='tool'&&r.photoRole==='history'?'🕘 '+E(r.month)+' 歷史照 History':'⚠️ '+E(r.month)+' 異常 Anomaly'}</b><span style="color:#cbd5e1;font-size:12px">${k+1} / ${list.length}</span></div>
    <div class="vp-lb-m"><img src="${r.thumb}" alt=""></div>
    <div class="vp-lb-f"><button data-a="p" ${k?'':'disabled'}>◀</button><span>${E(r.caption||'（沒有說明 no caption）')} · ${E(String(r.at||'').replace('T',' ').slice(0,16))}</span><button data-a="n" ${k<list.length-1?'':'disabled'}>▶</button></div>
    ${opt.edit?`<div class="vp-lb-f">${r.slot==='ref'&&r.cover?'<span>⭐ 目前封面 Cover</span>':`<button data-a="c">⭐ 設為標準照封面 Set as standard</button>`}${r.slot==='ref'?`<button data-a="m">⚠️ 改成本月異常 Move to this month</button>`:''}<button data-a="g">🏷 ${E(stageTag(r)||'標籤 Tag')} → 換</button><button data-a="t">✏️ 說明 Caption</button><button data-a="r">🗄 封存 Archive</button></div>`:''}<div class="vp-lb-f"><button data-a="d">⬇ 下載這張 Download</button></div>`;
    const img=el.querySelector('.vp-lb-m img');try{const full=await image(r.hash);if(full&&list[k]===r)img.src=full}catch(_){}}
  el.addEventListener('click',async e=>{const a=e.target.closest('[data-a]');if(!a){if(e.target===el)close();return}const r=list[k];
    ({x:close,p:()=>go(-1),n:()=>go(1),d:async()=>{let u='';try{u=await image(r.hash)}catch(_){}u=u||r.thumb;saveBlob(new Blob([dataBytes(u)],{type:'image/jpeg'}),safeName(r.itemKey)+(r.slot==='month'?'_'+r.month:'')+'.jpg')},c:async()=>{await setCover(r.id);list[k]=IDX.get(r.id);paint()},g:async()=>{const n=STAGES[(STAGES.indexOf(r.stage)+1)%STAGES.length];await update(r.id,{stage:n});list[k]=IDX.get(r.id);paint()},m:async()=>{await update(r.id,{slot:'month',month:ymNow(),cover:false});close()},
      t:()=>{const f=el.querySelector('.vp-lb-f span');const inp=document.createElement('input');inp.className='vp-in';inp.value=r.caption||'';inp.placeholder='例如：色差、破洞、斷針 e.g. shade, hole';inp.style.minWidth='220px';f.replaceWith(inp);inp.focus();inp.onkeydown=async ev=>{if(ev.key==='Enter'){await update(r.id,{caption:inp.value.trim()});list[k]=IDX.get(r.id);paint()}};inp.onblur=async()=>{await update(r.id,{caption:inp.value.trim()});list[k]=IDX.get(r.id);paint()}},
      r:async()=>{if(a.dataset.sure!=='1'){a.dataset.sure='1';a.textContent='再按一次確定封存 Tap again';return}await update(r.id,{retired:true,cover:false});list.splice(k,1);if(!list.length)return close();k=Math.min(k,list.length-1);paint()}})[a.dataset.a]()});
  let sx=0,sy=0;el.addEventListener('touchstart',e=>{sx=e.touches[0].clientX;sy=e.touches[0].clientY},{passive:true});
  el.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;if(Math.abs(dx)>60&&Math.abs(dy)<60)go(dx<0?1:-1)},{passive:true});
  paint()}

/* ── 物品頁的「📷 照片」分頁 ── */
/* 樣品照片：正面→背面→側面→其他 */
const sideRank=r=>{const c=String(r.caption||'');return /正面|front/i.test(c)?0:/背面|back/i.test(c)?1:/側|side/i.test(c)?2:3};
function mount(host,ctx){css();ready.then(()=>{if(!host.isConnected)return;draw2()});let month=ymNow(),cap='';
  const off=()=>listeners.delete(draw2);listeners.add(draw2);
  function draw2(){if(!host.isConnected){off();return}const ae=document.activeElement;if(ae&&host.contains(ae)&&ae.tagName==='INPUT'&&ae.type!=='file'){const sb=host.querySelector('.vp-st');if(sb){sb.className='vp-st '+st.type;sb.textContent=st.text}return}const a=itemRows(ctx.domain,ctx.key);const ref=a.filter(r=>r.slot==='ref').sort((x,y)=>(y.cover?1:0)-(x.cover?1:0)||String(y.at).localeCompare(String(x.at)));
    const mon=a.filter(r=>r.slot==='month').sort((x,y)=>String(y.at).localeCompare(String(x.at)));const byM=new Map();mon.forEach(r=>{if(!byM.has(r.month))byM.set(r.month,[]);byM.get(r.month).push(r)});const months=[...byM.keys()].sort().reverse();const mx=Math.max(1,...[...byM.values()].map(x=>x.length));
    const d=DOM[ctx.domain]||DOM.other;const tip=ctx.tip||'';
    host.innerHTML=`<div class="vp">
     <div class="vp-st ${st.type}">${E(st.text)}</div>
     <div class="vp-sec"><div class="vp-h"><b>⭐ 標準照（最正確的樣子）<small style="font-weight:400;color:var(--vp-mut)">Standard photo</small></b><span class="vp-n">${ref.length} 張</span><span class="vp-sp"></span>
       <label class="vp-btn">📷 上傳標準照 Upload<input type="file" accept="image/*" multiple data-slot="ref"></label></div>
       ${ref.length>1&&ctx.domain==='sample'?`<div class="vp-grid" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr))">${ref.map((r,i)=>[r,i]).sort((a,b)=>sideRank(a[0])-sideRank(b[0])||a[1]-b[1]).map(([r,i])=>`<div class="vp-th" data-v="ref:${i}"><img src="${r.thumb}" alt="" loading="lazy" style="height:auto;max-height:240px;object-fit:contain"><span>${E(r.caption||'')||(stageTag(r)||'')} · ${E(String(r.at||'').slice(0,10))}</span></div>`).join('')}</div><small style="color:var(--vp-mut)">樣品：正面、背面、細節都並排顯示 Samples show every view</small>`:ref.length?`<div class="vp-cover"><div class="vp-big" data-v="ref:0"><img src="${ref[0].thumb}" alt=""><i>⭐ 標準 Standard${stageTag(ref[0])?' · '+stageTag(ref[0]):''} · ${E(String(ref[0].at||'').slice(0,10))}</i></div>${ref.length>1?`<details class="vp-hist"><summary>🕘 以前的標準照 History（${ref.length-1} 張）<small>點一張可以設回標準</small></summary><div class="vp-grid">${ref.slice(1).map((r,i)=>`<div class="vp-th" data-v="ref:${i+1}"><img src="${r.thumb}" alt="" loading="lazy"><span>${stageTag(r)?stageTag(r)+' · ':''}${E(String(r.at||'').slice(0,10))} ${E(r.caption||'')}</span></div>`).join('')}</div></details>`:''}</div>`
        :`<div class="vp-empty">${d[1]} 這個${E(d[2])}還沒有標準照<br><small>拍一張「正確」的樣子放這裡，大家對照就知道對不對。No standard photo yet.</small>${tip?'<br><small>'+E(tip)+'</small>':''}</div>`}</div>
     <div class="vp-sec"><div class="vp-h"><b>${ctx.domain==='tool'?'🕘 歷史／異常照':'⚠️ 每月不同／異常照'} <small style="font-weight:400;color:var(--vp-mut)">${ctx.domain==='tool'?'History / issue evidence':'Monthly differences'}</small></b><span class="vp-n">${mon.length} 張 · ${months.length} 個月</span><span class="vp-sp"></span>
       <input class="vp-in" type="month" value="${E(month)}" data-k="month" title="哪個月 Month"><input class="vp-in" data-k="cap" value="${E(cap)}" placeholder="說明：色差／破洞／斷針… Caption" style="min-width:150px;flex:1;max-width:260px">
       <label class="vp-btn ghost">📷 上傳 Upload<input type="file" accept="image/*" multiple data-slot="month"></label></div>
       ${months.length?months.map(m=>{const rs=byM.get(m);return `<div class="vp-mh ${m===ymNow()?'now':''}"><span>${E(m)}${m===ymNow()?' 本月':''}</span><span class="vp-n" style="font-weight:400">${rs.length} 張</span><span class="vp-bar"><i style="width:${Math.round(rs.length/mx*100)}%"></i></span></div><div class="vp-grid">${rs.map(r=>`<div class="vp-th" data-v="m:${E(r.id)}"><img src="${r.thumb}" alt="" loading="lazy"><span>${E(r.caption||'')}</span>${r._pend?'<em>未上傳</em>':''}</div>`).join('')}</div>`}).join('')
        :`<div class="vp-empty">這個月收到不一樣的（顏色、規格、瑕疵、供應商換了…）就拍下來放這裡，<br>會依月份分開、同一張不會重複。<br><small>Same photo is never stored twice.</small></div>`}</div>
    </div>`;
    host.querySelectorAll('input[type=file]').forEach(inp=>inp.onchange=async()=>{const files=[...inp.files];if(!files.length)return;setStatus(`⏳ 處理 ${files.length} 張照片…`,'busy');
      try{const r=await add(files,{domain:ctx.domain,key:ctx.key,name:ctx.name,slot:inp.dataset.slot,month,caption:cap});setStatus(`✅ 新增 ${r.added} 張${r.dup?` · 重複略過 ${r.dup} 張`:''}${r.err.length?' · ⚠️ '+r.err[0]:''}`,r.err.length?'warn':'ok')}catch(e){setStatus('⚠️ '+(e.message||e),'warn')}});
    const mi=host.querySelector('[data-k=month]');mi&&(mi.onchange=()=>{month=mi.value||ymNow()});const ci=host.querySelector('[data-k=cap]');ci&&(ci.oninput=()=>{cap=ci.value});
    host.querySelectorAll('[data-v]').forEach(t=>t.onclick=()=>{const v=t.dataset.v;if(v.startsWith('ref:'))viewer(ref,+v.slice(4),{edit:true});else{const i=mon.findIndex(r=>'m:'+r.id===v);viewer(mon,Math.max(0,i),{edit:true})}})}
  pull().catch(()=>{});
}

/* ── 📷 照片庫：依類別分頁；每個物品一張卡（標準照封面＋張數）；最上面「本月異常」；可批次上傳（檔名＝料號）── */
function library(opt){css();opt=opt||{};let dom=opt.domain&&DOM[opt.domain]?opt.domain:'fabric',q='';const el=document.createElement('div');el.className='vp-lib';document.body.appendChild(el);
  el.innerHTML=`<div class="vp-lib-box"><div class="vp-lib-hd"><span style="font-size:20px">📷</span><b>照片庫 Photo library</b><button class="vp-btn ghost" data-a="x">✕</button></div><div class="vp-lib-tabs"></div><div class="vp-lib-body"></div></div>`;
  const close=()=>{listeners.delete(paint);el.remove()};el.addEventListener('click',e=>{if(e.target===el)close();const a=e.target.closest('[data-a=x]');if(a)close()});
  function paint(){if(!el.isConnected)return;const all=[...IDX.values()].filter(r=>!r.retired&&!misfiled(r));const cnt=d=>new Set(all.filter(r=>r.domain===d).map(r=>r.itemKey)).size;
    el.querySelector('.vp-lib-tabs').innerHTML=DOMAINS.map(d=>`<button data-d="${d[0]}" class="${d[0]===dom?'on':''}">${d[1]} ${E(d[2])}<i>${cnt(d[0])}</i></button>`).join('');
    el.querySelectorAll('.vp-lib-tabs button').forEach(b=>b.onclick=()=>{dom=b.dataset.d;paint()});
    const rows=all.filter(r=>r.domain===dom);const items=new Map();rows.forEach(r=>{if(!items.has(r.itemKey))items.set(r.itemKey,{key:r.itemKey,name:r.itemName||r.itemKey});});
    const list=[...items.values()].map(x=>Object.assign(x,summary(dom,x.key))).filter(x=>!q||(x.key+' '+x.name).toUpperCase().includes(q)).sort((a,b)=>b.thisMonth-a.thisMonth||String(b.lastMonth).localeCompare(String(a.lastMonth))||a.key.localeCompare(b.key,'en',{numeric:true}));
    const now=rows.filter(r=>r.slot==='month'&&r.month===ymNow()).sort((a,b)=>String(b.at).localeCompare(String(a.at)));const d=DOM[dom];
    el.querySelector('.vp-lib-body').innerHTML=`<div class="vp"><div class="vp-st ${st.type}">${E(st.text)}</div>
      <div class="vp-h"><input class="vp-in" placeholder="🔍 搜尋料號／名稱 Search" value="${E(q)}" data-k="q" style="flex:1;max-width:320px"><span class="vp-sp"></span>
        <button class="vp-btn" data-imp="1" title="同事做的對照表：Excel／PDF／Word／JPG／ZIP／信件，一列＝編號＋照片＋名稱">📥 匯入對照表 Excel／PDF／Word／JPG／ZIP</button><label class="vp-btn ghost" title="檔名就是料號，例如 TCF0487.jpg、TCF0487_2.jpg">📁 批次上傳（檔名＝料號）Batch<input type="file" accept="image/*" multiple data-b="ref"></label>
        <label class="vp-btn ghost">📁 批次＝本月異常 Batch (this month)<input type="file" accept="image/*" multiple data-b="month"></label><button class="vp-btn ghost" data-exp="1" title="這一類的標準照全部打包，檔名＝料號（可再用批次上傳匯回）">⬇ 匯出 ZIP Export</button></div>
      ${now.length?`<div class="vp-sec"><div class="vp-h"><b>⚠️ ${E(ymNow())} 本月異常／不同</b><span class="vp-n">${now.length} 張</span></div><div class="vp-grid">${now.map((r,i)=>`<div class="vp-th" data-now="${i}"><img src="${r.thumb}" alt="" loading="lazy"><span>${E(r.itemName||r.itemKey)} ${E(r.caption||'')}</span></div>`).join('')}</div></div>`:''}
      ${list.length?`<div class="vp-cards">${list.map(x=>`<div class="vp-card" data-key="${E(x.key)}"><div class="ph" style="${x.cover?`background-image:url('${x.cover}')`:''}">${x.cover?'':d[1]}</div><div class="tx"><b>${E(x.name)}</b><span>${E(x.key!==normKey(x.name)?x.key:'')}</span><div style="margin-top:4px">${x.ref?`<span class="vp-chip ref" style="margin-left:0">⭐ ${x.ref}</span>`:''}${x.month?`<span class="vp-chip">⚠️ ${x.month}${x.lastMonth?' · '+E(x.lastMonth.slice(2)):''}</span>`:''}</div></div></div>`).join('')}</div>`
        :`<div class="vp-empty">${d[1]} ${E(d[2])}還沒有照片。<br>在物品頁的「📷 照片」分頁上傳，或用上面的「批次上傳」：檔名就是料號／瑕疵名稱（例如 TCF0487.jpg）。</div>`}</div>`;
    const qi=el.querySelector('[data-k=q]');let tm;qi.oninput=()=>{clearTimeout(tm);tm=setTimeout(()=>{q=qi.value.trim().toUpperCase();paint();const n=el.querySelector('[data-k=q]');n.focus();n.setSelectionRange(n.value.length,n.value.length)},250)};
    el.querySelectorAll('[data-b]').forEach(inp=>inp.onchange=async()=>{const files=[...inp.files];let add2=0,dup=0,failed=[];setStatus('⏳ 批次處理 '+files.length+' 張…','busy');
      for(const f of files){const key=String(f.name).replace(/\.[^.]+$/,'').replace(/[\s_-]*(\(\d+\)|[_-]\d{1,2})$/,'').trim();if(!key){failed.push(f.name+'：缺少料號');continue}
        try{const r=await add([f],{domain:dom,key,name:key,slot:inp.dataset.b,month:ymNow(),deferPush:true});add2+=r.added;dup+=r.dup;if(r.err?.length)failed.push(...r.err);else if(!r.added&&!r.dup)failed.push(f.name+'：未儲存')}catch(e){failed.push(f.name+'：'+(e.message||e))}
      }
      let syncError='';try{if(add2||[...IDX.values()].some(r=>r._pend))await push()}catch(e){syncError=e.message||String(e)}
      const left=[...IDX.values()].filter(r=>r._pend).length;
      const result='批次新增 '+add2+' 張 · 重複 '+dup+' · 失敗 '+failed.length+(left?' · 尚待同步 '+left:'');
      if(failed.length||syncError||left){setStatus('⚠️ '+result+(syncError?'；'+syncError:'')+(failed.length?'；'+failed.slice(0,3).join('；'):'') ,'warn');}
      else setStatus('✅ '+result+(add2?' · 新增原圖及索引已回讀':' · 無新增；相同照片已略過'),'ok')});
    const xb=el.querySelector('[data-exp]');xb&&(xb.onclick=async()=>{xb.disabled=true;setStatus('⏳ 打包照片…','busy');try{const r=await exportZip(dom,n=>setStatus(`⏳ 打包照片 ${n}…`,'busy'));setStatus(`✅ 已匯出 ${r.files} 張${r.miss?`（${r.miss} 張雲端暫時讀不到）`:''}`,'ok')}catch(e){setStatus('⚠️ 匯出失敗：'+(e.message||e),'warn')}xb.disabled=false});
    const ib=el.querySelector('[data-imp]');ib&&(ib.onclick=()=>{if(g.VRTPhotoImport)g.VRTPhotoImport.open({domain:dom,items:opt.items,onDone:paint});else setStatus('⚠️ 這一頁沒有載入匯入元件','warn')});
    el.querySelectorAll('[data-now]').forEach(t=>t.onclick=()=>viewer(now,+t.dataset.now,{edit:true}));
    el.querySelectorAll('.vp-card').forEach(c=>c.onclick=()=>{const k=c.dataset.key;if(opt.onOpen&&opt.onOpen(dom,k)!==false){close();return}
      const box=document.createElement('div');box.className='vp-lib';box.innerHTML=`<div class="vp-lib-box"><div class="vp-lib-hd"><span style="font-size:20px">${d[1]}</span><b>${E((items.get(k)||{}).name||k)}</b><button class="vp-btn ghost" data-a="x">✕</button></div><div class="vp-lib-body"></div></div>`;document.body.appendChild(box);
      box.addEventListener('click',e=>{if(e.target===box||e.target.closest('[data-a=x]'))box.remove()});mount(box.querySelector('.vp-lib-body'),{domain:dom,key:k,name:(items.get(k)||{}).name||k})})}
  listeners.add(paint);ready.then(paint);pull().catch(()=>{})}

/* ── v1.1（11/17）預先整理好的標準照（倉庫布料照片表等）：先和雲端比完才放；這個物品已經有標準照、或這張已有（含封存）就不放；固定編號，多台同時開也不重複 ── */
const seeding={};
function seed(url){return seeding[url]||(seeding[url]=(async()=>{await ready;if(!gasUrl())return {added:0,skip:'no-cloud'};
  const done=await idbGet('kv','seed:'+url).catch(()=>null);if(done)return {added:0,skip:'done'};
  await pull();if(st.type==='warn'){delete seeding[url];return {added:0,skip:'cloud-unreachable'}}
  const r=await fetch(url,{cache:'no-store'});if(!r.ok){delete seeding[url];return {added:0,skip:'http '+r.status}}const j=await r.json();let added=0;
  for(const x of (j.records||[])){const rec=x.idx,im=x.img;if(!rec||!rec.id||!im||!im.hash||IDX.has(rec.id))continue;
    const K=normKey(rec.itemKey);if(itemRows(rec.domain,K).some(o=>o.slot==='ref'||o.hash===rec.hash))continue;
    const n=Object.assign({},rec,{itemKey:K,_pend:1});
    if(!(await idbGet('img',im.hash)))await idbPut('img',Object.assign({},im,{_pend:1}));await idbPut('idx',n);IDX.set(n.id,n);added++}
  await idbPut('kv',{at:isoLocal(),added},'seed:'+url);if(added){setStatus(`📥 放入標準照 ${added} 張（${j.source||j.name||''}）`,'ok');emit();push().catch(()=>{})}return {added}})().catch(e=>{delete seeding[url];return {added:0,error:e.message||String(e)}}))}

/* v1.2 每一頁打開就比對一次雲端照片索引（只抓有變的類別，縮圖在索引裡），還沒上傳完的照片也會接著上傳 */
ready.then(()=>setTimeout(()=>{if(gasUrl())pull().catch(()=>{})},1200));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reloadIdx().then(()=>pull()).catch(()=>{})});
g.VRTPhotos={retire:id=>update(id,{retired:true,cover:false}),setCaption:(id,c)=>update(id,{caption:String(c||'').slice(0,200)}),rows:(d,k)=>itemRows(d,k).map(r=>({id:r.id,thumb:r.thumb,caption:r.caption||'',slot:r.slot,month:r.month,at:r.at,cover:!!r.cover,stage:r.stage||''})).sort((a,b)=>String(b.at).localeCompare(String(a.at))),version:VERSION,pending:()=>[...IDX.values()].filter(r=>r._pend).length,DOMAINS,ready,mount,library,viewer,summary,add,addMaterialBatch,pull,push,seed,normKey,exportZip,styleAuditRead,styleAuditWrite,photoRekey,photoToAccessory,misfiled:r=>misfiled(r),prepareStylePhoto:prepare,readAuditPhoto:async(m,hash)=>(await verifiedPhotoBucket(m,'img_'+String(hash).slice(0,24))).find(x=>x.hash===hash&&x.data)?.data||'',styleAuditIndexId:(key,hash,month,domain='style')=>'ix_'+hash.slice(0,16)+'_'+fnv(domain+'|'+key+'|ref|'+month),styleIdentities:()=>[...IDX.values()].filter(x=>x.domain==='style'&&!x.retired&&x.verifiedStyleIdentity).map(x=>x.verifiedStyleIdentity),status:()=>st,on:f=>{listeners.add(f);return()=>listeners.delete(f)}};
})(window);
