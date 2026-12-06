/* Exact fabric-code reconciliation; only the existing fabric photo domain can be written. */
(function(g){'use strict';
const E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=s=>String(s??'').normalize('NFKC').trim().toUpperCase();
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
function pixels(u){return new Promise((yes,no)=>{const im=new Image();im.onload=()=>{try{const c=document.createElement('canvas');c.width=c.height=48;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,48,48);x.drawImage(im,0,0,48,48);yes(x.getImageData(0,0,48,48).data);}catch(e){no(e);}};im.onerror=no;im.src=u;});}
function diff(a,b){
 if(!a||!b)return [255,1];let m=0,s=0;for(let i=0;i<a.length;i+=4){const v=(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]))/3;m+=v;s+=v>32;}
 return [m/(a.length/4),s/(a.length/4)];
}
const keycode=k=>/^[A-Z0-9][A-Z0-9._/-]{2,35}$/.test(k);
function saveCsv(summary,rows){
 const t=[['料號','描述','來源','來源圖位置','本次判定','正式照片ID','正式角色','備註'],...rows.map(r=>[r.code,r.desc,r.source,r.primary==null?'':r.primary?'標準照來源':'補充／歷史來源',r.status,r.id,r.role,r.note])];
 const u=URL.createObjectURL(new Blob(['\ufeff'+t.map(r=>r.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='VRT_PROD_布料照片雲端核對清單.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),2500);
}
function open(loadCards){
 const P=g.VRTPhotos,Z=g.VRTPhotoImport;if(!P?.styleAuditWrite||!Z?.unzip)return;
 const el=document.createElement('div');el.className='vp-lib';el.style.zIndex=10002;
 el.innerHTML='<div class="vp-lib-box"><div class="vp-lib-hd"><b>布料照片｜逐料號雲端核對</b><button class="vp-btn" data-close>✕</button></div><div class="vp-lib-body" style="padding:12px;overflow:auto"><p>只更新相符料號的布料照片；不改庫存、數量、儲位。原標準照及歷史照一律保留。</p><label class="vp-btn">選擇布料照片核對 ZIP<input type="file" accept=".zip"></label> <button class="vp-btn" data-write hidden>補匯確定缺圖並逐張讀回</button> <button class="vp-btn ghost" data-csv hidden>下載布料照片核對 CSV</button> <button class="vp-btn ghost" data-samples hidden>下載待核照片樣本 JSON</button><p role="status"></p><div data-dl></div><div data-results></div></div></div>';
 document.body.appendChild(el);const q=s=>el.querySelector(s),status=t=>q('[role=status]').textContent=t;let busy=false,result=null;
 q('[data-close]').onclick=()=>{if(!busy)el.remove();};
 function summarize(){
  const s={};for(const r of result.rows)s[r.status]=(s[r.status]||0)+1;
  result.summary=s;
  q('[data-results]').innerHTML='<p>'+E('照片來源：'+result.sourceCodes+' 料號／'+result.sourcePics+' 個不同圖；另查 '+result.noSource+' 筆無來源照片料號。')+'</p><p>'+Object.entries(s).map(([a,b])=>E(a)+': '+b).join(' · ')+'</p><div style="max-height:55vh;overflow:auto"><table style="width:100%;min-width:830px"><thead><tr><th>料號</th><th>描述</th><th>來源</th><th>判定</th><th>備註</th></tr></thead><tbody>'+result.rows.filter(x=>x.primary!=null||x.status==='無圖且未見布料卡').slice(0,500).map(r=>'<tr data-code="'+E(r.code)+'">'+[r.code,r.desc,r.source,r.status,r.note].map(x=>'<td style="padding:5px">'+E(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  q('[data-write]').hidden=!result.add.length&&!result.repair.length;q('[data-csv]').hidden=false;q('[data-samples]').hidden=!result.samples.length;
 }
 async function prepare(f){
   if(f.size>16000000)throw new Error('照片包超出上限');
   const z=await Z.unzip(await f.arrayBuffer()),data=JSON.parse(await z.text('audit.json')),bare=JSON.parse(await z.text('no_image.json'));
   if(data.version!==1||!Array.isArray(data.rows)||!Array.isArray(bare)||data.rows.length+bare.length!==409)throw new Error('來源清單不符');
   const cloud=await P.styleAuditRead('fabric'),cards=await loadCards(),by=new Map();
   for(const x of cards){const k=N(x.key||x.title);if(!by.has(k))by.set(k,[]);by.get(k).push(x);}
   if(!by.size)throw new Error('正式布料卡暫時讀不到，不寫入');
   const index=new Map();for(const r of cloud.rows.filter(r=>!r.retired)){const k=N(r.itemKey);if(!index.has(k))index.set(k,[]);index.get(k).push(r);}
   const rows=[],add=[],repair=[],samples=[],cache=new Map(),seen=new Set();
   const bitmap=s=>s?(cache.get(s)||((v)=>{cache.set(s,v);return v})(pixels(s).catch(()=>null))):Promise.resolve(null);
   for(const a of data.rows){
    const k=N(a.code);if(!keycode(k)||seen.has(k)||!Array.isArray(a.images)||!a.images.length||a.images.length>5)throw new Error('料號與來源圖片有歧義');seen.add(k);
    const live=index.get(k)||[],prior=live.filter(r=>r.slot==='ref'),matched=new Set(),card=by.get(k)||[];
    for(const file of a.images){
      if(!/^assets\/[a-f0-9]{64}\.(jpg|jpeg|png|webp|bmp|gif)$/i.test(file.path||'')||!file.digest)throw new Error('圖片檔路徑不符');
      const bytes=await z.get(file.path);if(!bytes?.length||bytes.length>5000000||hex(await crypto.subtle.digest('SHA-256',bytes))!==file.digest)throw new Error('來源照片雜湊不符：'+k);
      const ext=file.path.split('.').pop().toLowerCase(),type=ext==='jpg'||ext==='jpeg'?'image/jpeg':'image/'+ext;
      const prepared=await P.prepareStylePhoto(new File([bytes],file.path.split('/').pop(),{type}));
      const p=await bitmap(prepared.thumb),candidates=[];
      
      for(const r of live){
        if(matched.has(r.id))continue;
        
        const [m,s]=diff(p,await bitmap(r.thumb));candidates.push({r,m,s,exact:r.hash===prepared.hash});
      }
      candidates.sort((x,y)=>Number(y.exact)-Number(x.exact)||x.m-y.m);
      const best=candidates[0],same=best&&(best.exact||best.m<5&&best.s<.035);
      const log={code:k,desc:file.description||a.name,source:file.source,primary:!!file.primary,status:'',id:'',role:'',note:String(file.reviewNote||'')};rows.push(log);
      if(file.hold){log.status='來源疑似錯配，暫不補匯';log.note=String(file.hold)+'；既有同碼照片 '+live.length+' 張';samples.push({code:k,description:log.desc,source:file.source,path:file.path,digest:file.digest,primary:file.primary,thumb:prepared.thumb,sourceHold:true,known:live.map(x=>({id:x.id,thumb:x.thumb,caption:x.caption,slot:x.slot,cover:x.cover,hash:x.hash,hasCloud:!!cloud.m.hashes['img_'+String(x.hash||'').slice(0,24)]}))});continue;}
      if(same){
        const r=best.r;matched.add(r.id);log.id=r.id;log.role=r.slot!=='ref'?'異常照':r.cover||prior.length===1?'標準照':'標準照／歷史';
        if(!cloud.m.hashes['img_'+String(r.hash||'').slice(0,24)]){log.status='只有縮圖，原圖未核實';continue;}
        log.status=card.length===1?'雲端已存在同圖':'雲端同圖，正式卡未獨立確認';
        
        continue;
      }
      if(card.length!==1){log.status='無法配對布料卡';log.note=[log.note,card.length?'重複料號卡':'未找到相同完整料號'].filter(Boolean).join('；');continue;}
      if(live.length){
        log.status='既有照片須比對';log.note=[log.note,'不覆蓋或重複補匯'].filter(Boolean).join('；');
        samples.push({code:k,description:log.desc,source:file.source,path:file.path,digest:file.digest,primary:file.primary,thumb:prepared.thumb,known:live.map(x=>({id:x.id,thumb:x.thumb,caption:x.caption,slot:x.slot,cover:x.cover,hash:x.hash,hasCloud:!!cloud.m.hashes['img_'+String(x.hash||'').slice(0,24)]}))});
        continue;
      }
      if(live.some(r=>r.hash===prepared.hash)){log.status='同圖待確認';log.note='已有同雜湊，不重複上傳';continue;}
      const hist=prior.length>0||add.some(a=>a.idx.itemKey===k)||!file.primary,key='idx_fabric',month='2026-12';
      const idx={id:P.styleAuditIndexId(k,prepared.hash,month,'fabric'),kind:'idx',domain:'fabric',itemKey:k,itemName:String(card[0].alt||card[0].name||a.name||k).slice(0,120),slot:'ref',month,caption:(hist?'歷史／補充 · ':'')+String(file.description||a.name||'').slice(0,135)+' · '+String(file.source||'').slice(0,40),stage:'photo',cover:!hist,at:hist?'2026-11-27T00:00:00':'2026-12-06T00:00:00',hash:prepared.hash,ah:prepared.ah,thumb:prepared.thumb,w:prepared.w,h:prepared.h,bytes:prepared.bytes,by:'fabric-audit',retired:false,_smartBucket:key};
      add.push({idx,im:{hash:prepared.hash,id:'im_'+prepared.hash,kind:'img',data:prepared.data,_smartBucket:'img_'+prepared.hash.slice(0,24)}});
      log.id=idx.id;log.status='確定缺圖，待補匯';log.role=hist?'歷史照':'標準照';
    }
   }
   for(const a of bare){
     const k=N(a.code);if(!keycode(k)||seen.has(k))throw new Error('來源無圖清單有重複料號');seen.add(k);
     const live=index.get(k)||[],refs=live.filter(r=>r.slot==='ref'),full=refs.filter(r=>cloud.m.hashes['img_'+String(r.hash||'').slice(0,24)]);
     rows.push({code:k,desc:a.name,source:'Excel 無內嵌圖',status:full.length?'原表無圖，雲端已有':by.has(k)?'原表與雲端皆缺標準照':'無圖且未見布料卡',note:full.length?'既有 '+full.length+' 張，不因原表空白而處理':''});
   }
   return {rows,add,repair,samples,rev:cloud.m.revision,sourceCodes:data.rows.length,sourcePics:data.rows.reduce((n,r)=>n+r.images.length,0),noSource:bare.length};
 }
 q('input').onchange=async e=>{
  if(busy||!e.target.files[0])return;busy=true;
  try{status('比對正式布料卡、標準照和歷史照，不寫入…');result=await prepare(e.target.files[0]);summarize();status('預覽完成，尚未寫入。');}
  catch(err){status(err.message||err.name);}finally{busy=false;}
 };
 q('[data-write]').onclick=async()=>{
  if(!result||busy)return;busy=true;
  try{
   while(result.add.length||result.repair.length){
     const batch=result.add.slice(0,20),fix=result.repair;
     status('逐批同步並讀回：本批 '+batch.length+' 張；待處理 '+result.add.length+' 張');
     const r=await P.styleAuditWrite(result.rev,batch,fix,'fabric');const keys=new Set(batch.map(x=>x.idx.id));
     result.rows.forEach(x=>{if(keys.has(x.id)&&x.status==='確定缺圖，待補匯')x.status='新增且雲端讀回';});
     result.rev=r.m.revision;result.add.splice(0,batch.length);result.repair=[];
     summarize();
   }
   status('☁ 布料相符照片已逐張讀回，未改庫存、儲位或數量。');
  }catch(e){status(e.message||e.name);}finally{busy=false;}
 };
 q('[data-csv]').onclick=()=>{if(result)saveCsv(result.summary,result.rows);};
 q('[data-samples]').onclick=()=>{if(!result)return;const u=URL.createObjectURL(new Blob([JSON.stringify(result.samples)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='VRT_PROD_布料待判圖片對照.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2500);};

}
g.VRTFabricAudit={open};
})(window);
