/* Source-confirmed catalog-only accessory cards. Never writes fabricstock or inventory. */
(function(g){'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=x=>String(x??'').normalize('NFKC').trim().toUpperCase();
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const uri=s=>/^data:image\/(?:jpeg|png|webp);base64,/i.test(s||'');
function pixel(s){return new Promise((res,rej)=>{const im=new Image();im.onload=()=>{try{const c=document.createElement('canvas');c.width=c.height=56;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='white';x.fillRect(0,0,56,56);x.drawImage(im,0,0,56,56);res(x.getImageData(0,0,56,56).data);}catch(e){rej(e)}};im.onerror=rej;im.src=s})}
async function similar(a,b){if(!uri(a)||!uri(b))return false;const [x,y]=await Promise.all([pixel(a),pixel(b)]);let t=0;for(let i=0;i<x.length;i+=4){t+=Math.abs(x[i]-y[i])+Math.abs(x[i+1]-y[i+1])+Math.abs(x[i+2]-y[i+2]);}return t/(3*56*56)<3.5}
function open(cards,after){
 const P=g.VRTPhotos,Z=g.VRTPhotoImport;if(!P?.readAuditPhoto||!Z?.unzip)return;
 const el=document.createElement('div');el.className='vp-lib';el.style.zIndex=10002;
 el.innerHTML='<div class="vp-lib-box"><div class="vp-lib-hd"><b>依原表補輔料基本卡</b><button class="vp-btn" data-close>✕</button></div><div class="vp-lib-body" style="padding:12px;overflow:auto"><p>只登記料號、原表品名和照片。庫存、數量、儲位留空，不建立盤點或進出帳。</p><label class="vp-btn">選擇已核對來源 ZIP<input type="file" accept=".zip"></label> <button class="vp-btn" data-save hidden>登記輔料基本卡並讀回</button><p role="status"></p><div data-review></div></div></div>';
 document.body.append(el);const q=s=>el.querySelector(s),status=t=>q('[role=status]').textContent=t;let busy=false,plan=null;
 q('[data-close]').onclick=()=>{if(!busy)el.remove()};
 q('input').onchange=async e=>{if(busy||!e.target.files[0])return;busy=true;q('[data-save]').hidden=true;plan=null;
  try{
   const f=e.target.files[0];if(f.size>5000000)throw Error('匯入包過大');
   status('唯讀核對現有輔料卡及雲端原圖…');
   const z=await Z.unzip(await f.arrayBuffer()),d=JSON.parse(await z.text('cards.json'));
   if(d.version!==1||!Array.isArray(d.rows)||d.rows.length<1||d.rows.length>20||new Set(d.rows.map(x=>N(x.code))).size!==d.rows.length)throw Error('來源料號重複或資料格式不符');
   const a=await cards(),by=new Map(a.map(x=>[N(x.key||x.title),x]));
   const remote=await P.styleAuditRead('accessory'),all=[],seen=new Set();
   for(const x of d.rows){
    const k=N(x.code);if(!/^DLBC[0-9]{4}$/.test(k)||!x.name||!x.source||!/^assets\/[a-f0-9]{64}\.(jpeg|jpg|png|webp)$/i.test(x.path||''))throw Error('料號、品名或來源缺失');
    const b=await z.get(x.path);if(!b?.length||hex(await crypto.subtle.digest('SHA-256',b))!==x.digest)throw Error('原圖校驗碼不符：'+k);
    const f=new File([b],x.path.split('/').pop(),{type:'image/'+(x.path.endsWith('.jpg')?'jpeg':x.path.split('.').pop())});
    const prep=await P.prepareStylePhoto(f),matches=remote.rows.filter(y=>!y.retired&&y.itemKey===k&&y.slot==='ref'),idn={code:k,name:String(x.name).trim(),source:String(x.source).trim(),sourceDigest:x.digest};
    const already=matches.find(y=>y.accessoryIdentity?.sourceDigest===x.digest);
    if(already){const data=await P.readAuditPhoto(remote.m,already.hash);if(!data||!by.has(k))throw Error('已有輔料識別但還未讀到基本卡或原圖：'+k);all.push({k,x,prep,already:true,matches});continue;}
    if(by.has(k))throw Error('已有同料號正式卡，未另建：'+k);
    let same=null,orig='';
    for(const y of matches){if(y.hash===prep.hash||await similar(prep.thumb,y.thumb)){const data=await P.readAuditPhoto(remote.m,y.hash);if(data){if(same)throw Error('同一料號有多張相似既有圖，未寫入：'+k);same=y;orig=data;}}}
    const month=new Date().toISOString().slice(0,7),ikey='idx_accessory',idx={id:P.styleAuditIndexId(k,prep.hash,month,'accessory'),kind:'idx',domain:'accessory',itemKey:k,itemName:idn.name,slot:'ref',month,caption:idn.name+' · '+idn.source,stage:'photo',cover:matches.length===0,at:new Date().toISOString(),hash:prep.hash,ah:prep.ah,thumb:prep.thumb,w:prep.w,h:prep.h,bytes:prep.bytes,by:'accessory-source-catalog',retired:false,_smartBucket:ikey,accessoryIdentity:idn};
    const im={hash:prep.hash,id:'im_'+prep.hash,kind:'img',data:prep.data,_smartBucket:'img_'+prep.hash.slice(0,24)};
    all.push({k,x,prep,matches,idn,idx,im,same,orig});
   }
   plan={rev:remote.m.revision,all};
   q('[data-review]').innerHTML=all.map(p=>'<section data-card="'+esc(p.k)+'" style="padding:8px;border-bottom:1px solid #999"><b>'+esc(p.k)+' '+esc(p.x.name)+'</b><p>'+esc(p.x.source)+'</p><img width="100" src="'+esc(p.prep.thumb)+'" alt="原表照片">'+p.matches.filter(m=>uri(m.thumb)).map(m=>'<img width="100" src="'+esc(m.thumb)+'" alt="現有雲端照片">').join('')+(p.already?'<p>已登記並讀回</p>':p.same?'<p>同圖可沿用，不另匯</p>':p.matches.length?'<label><input type="checkbox" data-use="'+esc(p.k)+'">目視確認原表與同料號雲端照片是同圖，沿用舊圖</label><br><label><input type="checkbox" data-add="'+esc(p.k)+'">目視確認為不同照片，新圖另存，保留既有圖</label>':'<p>未見同料號照片，補進原表照片。</p>')+'</section>').join('');
   q('[data-save]').hidden=all.every(p=>p.already);if(all.every(p=>p.already))status('已讀回 '+all.length+' 筆輔料基本卡及原圖。');else status('預覽完成，尚未新增任何卡。');
  }catch(e){status(e.message||e.name)}finally{busy=false}
 };
 q('[data-save]').onclick=async()=>{
  if(!plan||busy)return;busy=true;
  try{
   const add=[],fix=[];
   for(const p of plan.all.filter(x=>!x.already)){
    if(p.same){fix.push({id:p.same.id,itemKey:p.k,hash:p.same.hash,accessoryIdentity:p.idn,expectedData:p.orig});continue;}
    if(p.matches.length){const use=q('[data-use="'+p.k+'"]').checked,addOne=q('[data-add="'+p.k+'"]').checked;if(use===addOne)throw Error('請逐筆核對既有照片：'+p.k);
     if(use){if(p.matches.length!==1)throw Error('現有同碼多張照片，無法唯一沿用：'+p.k);const y=p.matches[0];fix.push({id:y.id,itemKey:p.k,hash:y.hash,accessoryIdentity:p.idn});continue;}}
    add.push({idx:p.idx,im:p.im});
   }
   status('正在提交基本卡與原圖，逐筆雲端讀回…');
   const r=await P.styleAuditWrite(plan.rev,add,fix,'accessory');
   const yes=plan.all.filter(p=>r.rows.some(x=>x.itemKey===p.k&&x.accessoryIdentity?.sourceDigest===p.x.digest));
   if(yes.length!==plan.all.length)throw Error('雲端尚未讀回全部輔料識別');
   after?.();const now=await cards();if(yes.some(p=>!now.find(y=>N(y.key||y.title)===p.k)))throw Error('已寫入照片索引，但主畫面尚未確認卡片。');
   q('[data-save]').hidden=true;
   status('已讀回 '+yes.length+' 筆輔料基本卡；新增原圖 '+add.length+' 張、沿用雲端原圖 '+fix.length+' 張。未記入庫存、數量或儲位。');
  }catch(e){status(e.message||e.name)}finally{busy=false}
 };
}
g.VRTAccessoryBasic={open};
})(window);
