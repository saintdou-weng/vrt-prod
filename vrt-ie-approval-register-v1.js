/* IE source approval register; only touches ie.importLog, independent of numeric SMV and OBD. */
(function(g){'use strict';
const TYPE='approved_ie_source_v1', tool='smv', prefix='p:ie_importlog_';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s??'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase();
const good=s=>['已簽核 / APPROVED','已簽核','APPROVED','已核可 / APPROVED','已核可'].includes(norm(s));
const sha=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('');
const styleKey=r=>norm(r.customer)+'|'+norm(r.style)+'|'+r.testDate;
function fnv(s){let n=2166136261>>>0;for(let i=0;i<s.length;i++){n^=s.charCodeAt(i);n=Math.imul(n,16777619)}return (n>>>0)%2}
const syncHash=async s=>(await sha(s)).slice(0,24);
function fallbackHash(s){let n=2166136261>>>0;for(let i=0;i<s.length;i++){n^=s.charCodeAt(i);n=Math.imul(n,16777619)}return ('00000000'+(n>>>0).toString(16)).slice(-8)+'_'+s.length.toString(36)}
const regBucket=id=>'ie_importlog_0'+fnv(id);
const text=(v,n)=>String(v??'').trim().slice(0,n);
const ymd=(v)=>{if(typeof v==='number'){const t=g.XLSX?.SSF?.parse_date_code(v);return t?[t.y,String(t.m).padStart(2,'0'),String(t.d).padStart(2,'0')].join('-'):''}const s=text(v,20),m=s.match(/^(20\d\d)[/-](\d{1,2})[/-](\d{1,2})$/);if(!m)return '';const r=[m[1],m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('-');const d=new Date(r+'T00:00:00Z');return isNaN(d)||d.toISOString().slice(0,10)!==r?'':r};
async function parse(file){
 if(!/\.xlsx?$/i.test(file.name)||file.size>12000000||!g.XLSX)throw Error('請選擇 IE 核可原始 Excel。');
 const w=g.XLSX.read(await file.arrayBuffer(),{type:'array',raw:true}),sn=w.SheetNames.find(s=>['IE更新 IE UPDATE','IE UPDATE'].includes(norm(s)));
 if(!sn)throw Error('找不到 IE更新 IE Update 工作表。');
 const a=g.XLSX.utils.sheet_to_json(w.Sheets[sn],{header:1,range:0,defval:'',raw:true,blankrows:true}),tokens={customer:['客戶 CUSTOMER','CUSTOMER','客戶'],style:['款式 STYLE','STYLE','款式'],testDate:['測試日期 TEST DATE','TEST DATE','測試日期'],approval:['簽核狀態 APPROVAL STATUS','APPROVAL STATUS','簽核狀態'],approvalDate:['簽核日期 APPROVAL DATE','APPROVAL DATE','簽核日期']};
 function cols(h){return Object.fromEntries(Object.entries(tokens).map(([k,v])=>[k,h.findIndex(x=>v.includes(norm(x).replace(/\s*\/\s*/g,' ')))]))}
 const pos=a.slice(0,40).findIndex(h=>Object.values(cols(h)).every(i=>i>=0));if(pos<0)throw Error('客戶、完整款號、測試日、核可與簽核日欄位不齊。');
 const c=cols(a[pos]),rows=[];
 for(let i=pos+1;i<a.length;i++){const x=a[i];if(!good(x[c.approval]))continue;const r={row:i+1,customer:text(x[c.customer],120),style:text(x[c.style],120),testDate:ymd(x[c.testDate]),approvalDate:ymd(x[c.approvalDate]),approval:'approved'};
 if(!r.style||!r.customer||!r.testDate||!r.approvalDate)throw Error('原表第 '+r.row+' 列，已核可但客戶、款號或日期缺漏。');rows.push(r);}
 if(!rows.length||rows.length>600||new Set(rows.map(styleKey)).size!==rows.length)throw Error('原表沒有可核實的核可列，或客戶／完整款號／測試日有重複。');
 return {file:text(file.name,160),sheet:sn,rows};
}
async function remote(method,p){
 const u=String(g.VRTPlatform?.getGasUrl()||'').trim();if(!u)throw Error('缺少 PROD 雲端設定。');
 const q=method==='GET'?u+(u.includes('?')?'&':'?')+new URLSearchParams(p)+'&t='+Date.now():u;
 const r=await fetch(q,{method,cache:'no-store',redirect:'follow',...(method==='POST'?{headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(p)}:{})});
 const j=await r.json();if(!r.ok||j.ok===false)throw Error(j.error||'PROD 雲端無法確認');return j.data||j;
}
const manifest=()=>remote('GET',{action:'smartManifest',tool});
async function readBucket(m,k){
 if(!m.hashes?.[k])return [];
 const h=m.hashes[k],d=await remote('GET',{action:'smartBucket',tool,bucket:k,hash:h});
 const rows=d.records;
 if(!Array.isArray(rows)||rows.length!==Number(m.counts[k])||(d.hash&&d.hash!==h))throw Error('原表核可區塊筆數或版本無法核實：'+k);
 if(d.contentHash){const serialized=JSON.stringify(rows),given=[d.contentHash,d.contentHashFallback];if(!given.includes(await syncHash(serialized))&&!given.includes(fallbackHash(serialized)))throw Error('原表核可區塊內容無法核實：'+k);}
 return rows;
}
async function readRegister(m){
 const k=Object.keys(m.hashes||{}).filter(x=>x.startsWith(prefix)),a=(await Promise.all(k.map(x=>readBucket(m,x)))).flat().filter(x=>x._vrtEntity==='ie.importLog'&&x._vrtValue).map(x=>x._vrtValue);
 return a.filter(x=>x.detectedType===TYPE&&Array.isArray(x.approvedRows));
}
async function commit(plan){
 const S=g.VRTSmartSync;if(!S?.buildBuckets||!S?.stable)throw Error('雲端同步工具未就緒。');
 const orig=await manifest();if(!orig.exists||!orig.revision||!orig.hashes||!orig.counts||Object.keys(orig.hashes).some(k=>!Number.isInteger(Number(orig.counts[k]))))throw Error('缺少可驗證的正式雲端版本。');
 const id='IESOURCE-'+(await sha(JSON.stringify({sheet:plan.sheet,rows:plan.rows}))).slice(0,30),b=regBucket(id),k='p:'+b;
 const before=await readBucket(orig,k),prior=before.find(x=>x._vrtValue.id===id);
 if(prior){if(S.stable(prior._vrtValue.approvedRows)!==S.stable(plan.rows))throw Error('相同來源識別的內容不同。');return readRegister(orig)}
 const ts=new Date().toISOString(),row={id:'v39:ie.importLog:'+id,_vrtEntity:'ie.importLog',_vrtValue:{id,timestamp:ts,updatedAt:ts,file:plan.file,sheet:plan.sheet,detectedType:TYPE,result:'原表已核可 '+plan.rows.length+' 款',approvedRows:plan.rows},recordDate:'',updatedAt:ts,_smartBucket:b};
 const next=(await S.buildBuckets(before.concat([row])))[k];if(!next||next.count!==before.length+1)throw Error('僅可追加一份 IE 原表核可收據。');
 const contentHash=await syncHash(JSON.stringify(next.records)),hashes={...orig.hashes,[k]:next.hash},counts={...orig.counts,[k]:next.count},uploadId=Date.now().toString(36)+'_iepapers_'+Math.random().toString(36).slice(2,10);
 await remote('POST',{action:'smartBucket',tool,uploadId,bucket:k,hash:next.hash,contentHash,count:next.count,records:next.records});
 await remote('POST',{action:'smartCommit',tool,uploadId,baseRevision:orig.revision,contentHashes:{[k]:contentHash},allowShrink:false,hashes,counts,deleted:[],changedBuckets:[k],recordCount:Object.values(counts).reduce((n,c)=>n+Number(c),0),meta:orig.meta||{},summary:orig.summary||{}});
 const m=await manifest();if(m.hashes?.[k]!==next.hash||Object.keys(orig.hashes).some(x=>x!==k&&m.hashes?.[x]!==orig.hashes[x]))throw Error('已提交，但雲端版本與預期不一致，請重新讀回。');
 const read=await readBucket(m,k);if(S.stable(read)!==S.stable(next.records))throw Error('已提交，還沒有完整讀回。');return readRegister(m);
}
function pics(rows){return rows.map(r=>{const a=g.VRTPhotos?.rows?.('style',norm(r.style))||[];
 let x=a.find(p=>p.slot==='ref'&&p.stage==='photo'&&p.cover)||a.find(p=>p.slot==='ref'&&p.stage==='photo')||a.find(p=>p.slot==='ref'&&(p.stage==='sketch'||/sketch|線稿/i.test(p.caption)));
 return [r,x]})}
function open(){
 const d=document.createElement('dialog');d.id='ieOriginalApprovals';d.style='max-width:850px;width:94vw;max-height:88vh;border:1px solid #64748b;border-radius:12px;color:#0f172a;background:#fff';
 d.innerHTML='<header style="display:flex;justify-content:space-between;align-items:center"><strong>IE Record｜原表已核可</strong><button type="button" id="ieRClose" aria-label="關閉">✕</button></header><p>原表核可與 OBD 工序完整度分開；不改 SMV 數值、不另建工序。只有 Sketch 時先顯示線稿。</p><label>選擇 IE 核可原始 Excel <input type="file" accept=".xlsx,.xls"></label> <button type="button" id="ieRSave" hidden>依原表登記核可並讀回</button> <button type="button" id="ieRPull">重新讀取雲端</button><p role="status"></p><div id="ieRBody"></div>';
 document.body.appendChild(d);d.showModal();const q=x=>d.querySelector(x),status=s=>q('[role=status]').textContent=s;
 let plan=null,busy=false,approvedList=[];
 const view=(rows,head)=>{q('#ieRBody').innerHTML='<p>'+esc(head)+'</p><div style="overflow:auto;max-height:49vh"><table style="width:100%;text-align:left"><thead><tr><th>原表列</th><th>客戶</th><th>完整款號</th><th>測試日</th><th>核可日期</th><th>核可狀態</th><th>款式參考圖</th></tr></thead><tbody>'+pics(rows).map(([r,p])=>'<tr data-ie-source-row><td>'+r.row+'</td><td>'+esc(r.customer)+'</td><td>'+esc(r.style)+'</td><td>'+esc(r.testDate)+'</td><td>'+esc(r.approvalDate)+'</td><td>已核可</td><td>'+(p&&/^data:image\/(jpeg|png|webp);base64,/i.test(p.thumb)?'<img width="52" height="40" style="object-fit:contain;vertical-align:middle" src="'+esc(p.thumb)+'" alt=""> '+(p.stage==='sketch'||/sketch|線稿/i.test(p.caption)?'Sketch 線稿':'實拍'):'未見參考圖')+'</td></tr>').join('')+'</tbody></table></div>'};
 const renderCloud=arr=>{approvedList=arr.sort((x,y)=>String(y.timestamp).localeCompare(String(x.timestamp)));const all=new Map();for(const entry of approvedList)for(const r of entry.approvedRows)if(!all.has(styleKey(r)))all.set(styleKey(r),r);const a=[...all.values()];view(a,'雲端原表核可：'+a.length+' 款／版本；'+arr.length+' 份原表。');return a.length};
 const pull=async()=>{if(busy)return;busy=true;try{status('正在讀取雲端核可原表…');const a=await readRegister(await manifest());status('已重新讀回 '+renderCloud(a)+' 款／版本。');}catch(e){status(e.message||e.name)}finally{busy=false}};
 d.onclose=()=>d.remove();q('#ieRClose').onclick=()=>{if(!busy)d.close()};
 q('#ieRPull').onclick=pull;q('input').onchange=async e=>{if(busy||!e.target.files[0])return;busy=true;plan=null;q('#ieRSave').hidden=true;try{plan=await parse(e.target.files[0]);view(plan.rows,'原表：'+plan.file+'／'+plan.sheet+'；已核可 '+plan.rows.length+' 款。本預覽尚未寫入。');status('已讀取原表，逐筆確認核可標記。');q('#ieRSave').hidden=false}catch(e){status(e.message||e.name)}finally{busy=false}};
 q('#ieRSave').onclick=async()=>{if(!plan||busy)return;busy=true;q('#ieRSave').disabled=true;try{status('僅登記原表核可，再逐筆讀回…');const a=await commit(plan);renderCloud(a);status('雲端已確認原表核可 '+plan.rows.length+' 款，未更動 SMV、OBD 或生產資料。');plan=null;q('#ieRSave').hidden=true}catch(e){status(e.message||e.name)}finally{busy=false;q('#ieRSave').disabled=false}};
 pull();
}
const btn=document.querySelector('[data-action="applyApprovedWeekly"]');if(btn){btn.removeAttribute('data-action');btn.id='ieApprovalRegisterBtn';btn.textContent='IE Record｜原表已核可';btn.title='依原始 IE 報表匯入、查看原表核可；不改 SMV 值';btn.addEventListener('click',open);}
g.VRTIEApprovalRegister={open};
})(window);
