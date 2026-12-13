/* VRT AI 辨識核對 v1（2026-12-12，A48）
   照片或掃描 PDF → 共用 Smart Scan（Gemini 在伺服器端，金鑰不進瀏覽器）→ 可編輯核對表。
   ・看不清的欄位一律留空並以紅框標示，不猜。紅框沒改過要再按一次確認才放行。
   ・只回傳核對後的資料；寫入由各頁原本的流程負責（例如訂單仍走原本的 PO 預覽再確認匯入）。 */
(function(g){
'use strict';
if(g.VRTAiReview)return;
const E=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SCAN_SRC='../ac-ga-exp/shared/vrt-log-scan.js?v=20261213.t180';
const PDF_SRC='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const loaded={};
function script(u,ok){if(ok())return Promise.resolve();return loaded[u]||(loaded[u]=new Promise((res,rej)=>{const s=document.createElement('script');s.src=u;s.onload=()=>res();s.onerror=()=>{delete loaded[u];rej(Error('元件下載失敗，請檢查網路'))};document.head.appendChild(s)}))}
const isImage=f=>/^image\//.test(f.type)||/\.(jpe?g|png|webp|heic)$/i.test(f.name);
const isPdf=f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name);
function imageCanvas(file){return new Promise((res,rej)=>{const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);res({canvas:c,preview:url})};
  img.onerror=()=>rej(Error('圖片無法開啟'));img.src=url})}
async function pdfCanvases(file,max){
  await script(PDF_SRC,()=>!!g.pdfjsLib);
  if(!g.pdfjsLib.GlobalWorkerOptions.workerSrc)g.pdfjsLib.GlobalWorkerOptions.workerSrc=PDF_SRC.replace('pdf.min.js','pdf.worker.min.js');
  const doc=await g.pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise,out=[];
  for(let p=1;p<=Math.min(doc.numPages,max||3);p++){const page=await doc.getPage(p),vp=page.getViewport({scale:2}),c=document.createElement('canvas');
    c.width=vp.width;c.height=vp.height;await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;out.push({canvas:c,preview:c.toDataURL('image/jpeg',0.7)})}
  return out;
}
/* scan(file, {module,title,hint,fields}) → {rows:[{...values,_u:[keys]}], mock, note, previews} */
async function scan(file,o){
  await script(SCAN_SRC,()=>!!(g.VRTLogScan&&g.VRTLogScan.smart&&g.VRTLogScan.smart.readCanvas));
  const pages=isPdf(file)?await pdfCanvases(file,o.maxPages):isImage(file)?[await imageCanvas(file)]:null;
  if(!pages)throw Error('只支援照片或 PDF');
  const rows=[];let mock=false,note='';
  for(let i=0;i<pages.length;i++){
    if(o.onProgress)o.onProgress(i+1,pages.length);
    let res;try{res=await g.VRTLogScan.smart.readCanvas(pages[i].canvas,{smartModule:o.module,title:o.title,smartHint:o.hint,fields:o.fields});}
    catch(e){throw Error(e.message==='smart_not_ready'?'智慧辨識暫時無法使用，請稍後再試或手動輸入':e.message)}
    mock=mock||res.mock;note=res.note||note;
    res.rows.forEach(r=>{const row={};o.fields.forEach(f=>row[f.key]=r[f.key]??'');row._u=(r._uncertain||[]).slice();row._page=i+1;rows.push(row)});
  }
  return {rows,mock,note,previews:pages.map(p=>p.preview)};
}
/* review({title, note, mock, previews, headerFields, header, headerUnsure, lineFields, lines}) → Promise<{header,lines}|null> */
function review(o){return new Promise(resolve=>{
  const d=document.createElement('dialog');
  d.style.cssText='width:min(96vw,1100px);max-height:92vh;border:1px solid #94a3b8;border-radius:14px;padding:12px;background:Canvas;color:CanvasText;box-sizing:border-box;z-index:2147483647';
  const red='outline:2px solid #dc2626;outline-offset:1px';
  const inp=(f,v,unsure,attr)=>{const st='width:100%;box-sizing:border-box;font:inherit;padding:4px'+(unsure?';'+red:'');
    if(f.options)return `<select ${attr} style="${st}"${unsure?' data-u="1"':''}>${[['','—'],...f.options].map(([k,l])=>`<option value="${E(k)}"${String(k)===String(v)?' selected':''}>${E(l)}</option>`).join('')}</select>`;
    return `<input ${attr} type="${f.type==='number'?'text':f.type==='date'?'date':'text'}"${f.type==='number'?' inputmode="decimal"':''} value="${E(v)}" style="${st}"${unsure?' data-u="1"':''}>`};
  const hu=o.headerUnsure||[];
  const lineRow=(ln,i)=>`<tr data-i="${i}">${o.lineFields.map(f=>`<td>${inp(f,ln[f.key],(ln._u||[]).includes(f.key),'data-k="'+E(f.key)+'"')}</td>`).join('')}<td><button type="button" data-del title="刪除此列">✕</button></td></tr>`;
  d.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>${E(o.title)}</b><button type="button" data-x aria-label="關閉">✕</button></div>
   <p style="margin:8px 0;color:${o.mock?'#b45309':'#b91c1c'}">${o.mock?'測試模式：沒有呼叫 AI，請逐欄填寫。':'AI 辨識完成。紅框欄位請逐一核對；看不清的欄位已留空，不會自動猜。'}${o.note?' （'+E(o.note)+'）':''}</p>
   ${(o.previews||[]).length?`<details><summary>檢視原始文件（${o.previews.length} 頁）</summary>${o.previews.map(p=>`<img alt="" src="${p}" style="max-width:100%;display:block;margin:6px 0">`).join('')}</details>`:''}
   <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0">${o.headerFields.map(f=>`<label style="font-size:12px">${E(f.label)}${inp(f,(o.header||{})[f.key],hu.includes(f.key),'data-h="'+E(f.key)+'"')}</label>`).join('')}</div>
   <div style="overflow:auto;max-height:46vh"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>${o.lineFields.map(f=>`<th style="text-align:left;padding:4px;min-width:${f.w||90}px">${E(f.label)}</th>`).join('')}<th></th></tr></thead><tbody data-body>${(o.lines||[]).map(lineRow).join('')}</tbody></table></div>
   <div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap"><button type="button" data-add>＋ 加一列</button><span data-msg style="flex:1;font-size:12px;color:#b45309"></span><button type="button" data-x>取消</button><button type="button" data-ok style="font-weight:700">核對完成，下一步</button></div>`;
  document.body.append(d);d.showModal();
  const body=d.querySelector('[data-body]'),msg=d.querySelector('[data-msg]');let lines=(o.lines||[]).map(x=>({...x})),acked=false;
  const done=v=>{d.close();d.remove();resolve(v)};
  d.addEventListener('cancel',e=>{e.preventDefault();done(null)});
  d.addEventListener('input',e=>{const el=e.target;if(el.dataset.u){el.style.outline='';delete el.dataset.u}});
  d.addEventListener('change',e=>{const el=e.target;if(el.dataset.u){el.style.outline='';delete el.dataset.u}});
  d.addEventListener('click',e=>{const t=e.target;
    if(t.closest('[data-x]'))return done(null);
    if(t.closest('[data-del]'))return t.closest('tr').remove();
    if(t.closest('[data-add]')){body.insertAdjacentHTML('beforeend',lineRow({},body.children.length+1000));return}
    if(t.closest('[data-ok]')){
      const pending=[...d.querySelectorAll('[data-u]')].filter(el=>String(el.value).trim()||el.closest('[data-h]')||el.dataset.h);
      if(pending.length&&!acked){acked=true;pending[0].scrollIntoView({block:'center'});msg.textContent=`還有 ${pending.length} 個紅框欄位沒改過，請再核對；確定無誤再按一次。`;return}
      const header={};d.querySelectorAll('[data-h]').forEach(el=>header[el.dataset.h]=String(el.value).trim());
      const out=[...body.querySelectorAll('tr')].map(tr=>{const r={};tr.querySelectorAll('[data-k]').forEach(el=>r[el.dataset.k]=String(el.value).trim());return r})
        .filter(r=>Object.values(r).some(Boolean));
      const bad=o.validate?o.validate(header,out):'';
      if(bad){msg.textContent=bad;return}
      done({header,lines:out});
    }
  });
})}
g.VRTAiReview={scan,review,isImage,isPdf};
})(window);
