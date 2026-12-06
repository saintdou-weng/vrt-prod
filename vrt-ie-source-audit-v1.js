/* IE approval completeness and explicit photo/card identity correction. No SMV, BOM or order writes. */
(function(g){'use strict';
const E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=s=>String(s??'').normalize('NFKC').replace(/[\u200B\uFEFF]/g,'').trim().replace(/\s+/g,' ').toUpperCase();
const style=s=>N(s).replace(/\.0+$/,'');
const buyer=s=>{
 const k=N(s).replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
 if(/^(ADI|AMERICAN DAWN)\b/.test(k))return 'ADI';
 if(/^(ALSCO|ALSCOL)\b/.test(k))return 'ALSCO';
 if(/^(ASL|ALS|AUSTRALIAN LINEN|AUSTRALIA LINEN)\b/.test(k))return 'ALS';
 if(/^(WPL|WHITE PLAINS LINEN)\b/.test(k))return 'WPL';
 if(/^(NU|NORTHERN UNIFORM|NORTERN UNIFORM)\b/.test(k))return 'NU';
 if(/^MAGNUS\b/.test(k))return 'MAGNUS';if(/^DICKSON\b/.test(k))return 'DICKSON';
 if(/^(RED KAP|REDKAP)\b/.test(k))return 'REDKAP';return k;
};
const key=x=>buyer(x?.customer)+'|'+style(x?.style);
const pos=x=>x!=null&&String(x).trim()!==''&&Number.isFinite(+x)&&+x>0;
const approved=x=>/approved|已簽核|已核可/i.test(String(x||''))&&!/not approved|未簽核|未核可/i.test(String(x||''));
const approx=(a,b)=>pos(a)&&pos(b)&&Math.abs(+a-+b)<0.005;
const iso=x=>String(x||'').slice(0,10);
async function cloudRead(gas){
 const u=String(gas()||'').trim();if(!u)throw new Error('缺少正式雲端連線');
 const get=async p=>{const r=await fetch(u+(u.includes('?')?'&':'?')+new URLSearchParams(p)+'&t='+Date.now(),{redirect:'follow',cache:'no-store'});const j=await r.json();if(!r.ok||j.ok===false)throw new Error(j.error||'Cloud read failed');return j.data||j};
 const m=await get({action:'smartManifest',tool:'smv'}),H=m.hashes||{},C=m.counts||{};
 const groups={styles:[],updates:[],operations:[]}, missing=[], requested={styles:0,updates:0,operations:0};
 const wanted=Object.keys(H).map(k=>[k,k.match(/^p:ie_(styles|updates|operations)_/)?.[1]]).filter(x=>x[1]);
 await Promise.all(Object.keys(groups).map(async group=>{
   const list=wanted.filter(x=>x[1]===group);requested[group]=list.length;
   for(let i=0;i<list.length;i+=3)await Promise.all(list.slice(i,i+3).map(async ([k])=>{
      try{
       const d=await get({action:'smartBucket',tool:'smv',bucket:k,hash:H[k]});
       if(!Array.isArray(d.records)||(d.hash&&d.hash!==H[k])||(C[k]!=null&&d.records.length!==Number(C[k])))throw new Error('筆數或版本不符');
       groups[group].push(...d.records.map(r=>r._vrtValue||r).filter(r=>r&&!r.deleted&&!r._deleted));
      }catch(_){missing.push(k);}
   }));
 }));
 return {groups,missing,requested};
}
function derive(input,remote){
 const {styles,updates,operations}=remote.groups;
 const known={};for(const k of Object.keys(remote.requested))known[k]=remote.requested[k]>0&&!remote.missing.some(x=>x.startsWith('p:ie_'+k+'_'));
 const opIndex=new Map();
 for(const o of operations){const id=String(o.detailId||'');if(!id)continue;if(!opIndex.has(id))opIndex.set(id,[]);opIndex.get(id).push(o);}
 const by=(arr)=>{const m=new Map();for(const x of arr){const k=key(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x);}return m;};
 const su=by(updates),ss=by(styles);
 return input.rows.map(r=>{
  const cur=(su.get(key(r))||[]).filter(x=>approved(x.approval)&&iso(x.testDate)===r.testDate);
  const official=cur.filter(x=>approx(x.currentSmv,r.base)||approx(x.adjustedSmv,r.applied)||approx(x.effectiveSmv,r.applied));
  const cloudSmv=official.length?'有本次可比對核可值':!known.updates?'雲端核可區讀取不全，未判定':cur.length?'本次核可記錄有值差異或空值':'未見同日期核可記錄';
  const linked=new Set(official.map(x=>x.detailId).filter(Boolean));
  const same=(ss.get(key(r))||[]).filter(x=>linked.has(x.id)||(iso(x.testDate)===r.testDate&&(approx(x.currentSmv,r.base)||approx(x.adjustedSmv,r.applied))));
  const withOps=same.map(x=>({x,ops:opIndex.get(String(x.id))||[]})).filter(x=>x.ops.length>0).sort((a,b)=>Number(linked.has(b.x.id))-Number(linked.has(a.x.id))||Number(approved(b.x.approval))-Number(approved(a.x.approval)));
  const best=withOps[0], earlier=(ss.get(key(r))||[]).filter(x=>opIndex.get(String(x.id))?.length);
  let obd=!known.styles||!known.operations?'OBD 雲端讀取不全，未判定':best?'有本版可連結工序':earlier.length?'有其他版本工序，本版未對上':'未見此客戶完整款號的工序';
  if(best&&Number(best.x.operationCount)>best.ops.length)obd+='；登記 '+best.x.operationCount+' 道，實讀 '+best.ops.length+' 道';
  const missing=best?.ops.filter(x=>!pos(x.smv)).map(x=>[x.no,x.descriptionZh||x.description].filter(Boolean).join(' '))||[];
  return {...r,cloudSmv,obd,count:best?.ops.length??'',missing,other:earlier.length};
 });
}
function csv(rows){
 const h=['原表列','客戶','完整款號','測試日','核可','附件重測 SMV','附件生產套用 SMV','雲端本版SMV','本版OBD','已讀到工序','工序SMV空白','可讀其他工序版本數'];
 const all=[h,...rows.map(x=>[x.row,x.customer,x.style,x.testDate,x.approval,x.base,x.applied,x.cloudSmv,x.obd,x.count,x.missing.join('；'),x.other])];
 const u=URL.createObjectURL(new Blob(['\ufeff'+all.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=u;a.download='VRT_PROD_160款核可SMV與工序缺項.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);
}
function open(opt){
 const P=g.VRTPhotos;
 const el=document.createElement('div');el.className='vp-lib';el.style.zIndex=10002;
 el.innerHTML='<div class="vp-lib-box"><div class="vp-lib-hd"><b>IE 核可來源｜款式連結與工序核對</b><button class="vp-btn" data-close>✕</button></div><div class="vp-lib-body" style="padding:14px;overflow:auto"><p>只可按原表修正指定款式照連結，其餘為唯讀核對，不寫入 SMV、訂單或 BOM。</p><label class="vp-btn">選擇 IE 核可來源<input type="file" accept=".json"></label> <button class="vp-btn" data-save hidden>只修正列出的款式連結</button> <button class="vp-btn" data-audit hidden>獨立讀回雲端工序與核可值</button> <button class="vp-btn ghost" data-download hidden>下載 IE 缺項 CSV</button><p role="status"></p><div data-info></div><div data-result></div></div></div>';
 document.body.appendChild(el);const q=s=>el.querySelector(s),notify=s=>q('[role=status]').textContent=s;let input,busy=false,links,report;
 q('[data-close]').onclick=()=>{if(!busy)el.remove();};
 q('input').onchange=async e=>{
   if(busy||!e.target.files[0])return;busy=true;
   try{
     const body=JSON.parse(await e.target.files[0].text());
     if(body.schema!==1||!Array.isArray(body.rows)||body.rows.length<1||body.rows.length>300||!Array.isArray(body.links)||body.links.length>8||new Set(body.rows.map(key)).size!==body.rows.length||body.rows.some(r=>!r.style||!r.customer||!Number.isInteger(r.row)||!approved(r.approval)))throw new Error('來源核可、款號或筆數無法驗證');
     input=body;links=null;q('[data-audit]').hidden=false;
     const cloud=await P.styleAuditRead(),repairs=[];
     for(const k of body.links){
       const affected=body.rows.filter(r=>style(r.style)===style(k));if(affected.length!==1)throw new Error('此款式的客戶不唯一，未改動：'+k);
       const r=affected[0],options=cloud.rows.filter(x=>!x.retired&&x.itemKey===style(r.style)&&x.slot==='ref'&&cloud.m.hashes['img_'+String(x.hash||'').slice(0,24)]);
       if(!options.length)throw new Error('正式照片庫未見同款號可保留的照片，未改動：'+k);
       if(options.some(x=>x.verifiedStyleIdentity&&buyer(x.verifiedStyleIdentity.customer)!==buyer(r.customer)))throw new Error('已有不同的核可款式識別，先核對：'+k);
       if(options.some(x=>buyer(x.verifiedStyleIdentity?.customer)===buyer(r.customer)))continue;
       const old=options.find(r=>r.cover)||options[0];repairs.push({id:old.id,hash:old.hash,itemKey:old.itemKey,identity:{...r,source:body.source}});
     }
     links={repairs,rev:cloud.m.revision};q('[data-save]').hidden=!repairs.length;
     q('[data-info]').innerHTML='<p>來源：'+E(body.source)+'；核可 '+body.rows.length+' 款。附件未有本次 SMV '+body.rows.filter(r=>!pos(r.base)).length+' 款，未有套用 SMV '+body.rows.filter(r=>!pos(r.applied)).length+' 款。</p><ul>'+repairs.map(x=>'<li>'+E(x.itemKey)+' → '+E(x.identity.customer)+'（原表第 '+x.identity.row+' 列，保留同款既有圖）</li>').join('')+'</ul>';
     notify('已完成來源核對，未寫入。');
   }catch(err){notify(err.message||err.name);}finally{busy=false;}
 };
 q('[data-save]').onclick=async()=>{
  if(!links?.repairs.length||busy)return;busy=true;q('[data-save]').disabled=true;
  try{
   notify('僅提交款式照連結，再逐筆從雲端讀回…');const a=await P.styleAuditWrite(links.rev,[],links.repairs);
   const ok=links.repairs.filter(x=>a.rows.find(r=>r.id===x.id&&buyer(r.verifiedStyleIdentity?.customer)===buyer(x.identity.customer)&&r.verifiedStyleIdentity?.source===x.identity.source)).length;
   if(ok!==links.repairs.length)throw new Error('讀回的款式連結未完全一致');
   q('[data-save]').hidden=true;links.repairs=[];opt.reset?.();notify('雲端已核實 '+ok+' 款連結；未更動 SMV、BOM 或訂單。');
  }catch(err){notify(err.message||err.name);}finally{busy=false;q('[data-save]').disabled=false;}
 };
 q('[data-audit]').onclick=async()=>{
   if(!input||busy)return;busy=true;q('[data-audit]').disabled=true;
   try{
    notify('正在唯讀下載 IE 核可、款式及工序區塊…');
    const remote=await cloudRead(opt.gas);report=derive(input,remote);q('[data-download]').hidden=false;
    const labels=['款號','客戶','本版SMV','工序狀態','道數','工序SMV空白'];
    const values=report.map(r=>[r.style,r.customer,r.cloudSmv,r.obd,r.count,r.missing.join('；')]);
    q('[data-result]').innerHTML='<p>本次雲端區塊：'+E(JSON.stringify(remote.requested))+'；未讀到 '+remote.missing.length+' 區。</p><div style="overflow:auto"><table style="min-width:850px;width:100%;text-align:left"><thead><tr>'+labels.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+values.map((r,i)=>'<tr data-ie-row="'+i+'">'+r.map(x=>'<td style="padding:5px">'+E(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
    notify(remote.missing.length?'雲端有缺區，相關項目不作缺漏定論。':'正式雲端核對完成；沒有寫入 SMV。');
   }catch(err){notify(err.message||err.name);}finally{busy=false;q('[data-audit]').disabled=false;}
 };
 q('[data-download]').onclick=()=>{if(report)csv(report);};
}
g.VRTIESourceAudit={open};
})(window);
