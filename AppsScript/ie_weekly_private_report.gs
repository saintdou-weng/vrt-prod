/* Read-only IE/SMV weekly report. No AI, no public report data, no production writes.
 * Add as a separate Apps Script file to the existing PROD project. */
const IEWR = (() => {
  const txt = x => String(x == null ? '' : x).trim();
  const esc = x => txt(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date = x => { const s=txt(x).slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?s:''; };
  const add=(x,n)=>new Date(Date.parse(x+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
  const week=t=>{t=date(t);if(!t)throw Error('IE_INVALID_DATE');const d=new Date(t+'T00:00:00Z').getUTCDay();const end=add(t,-((d+6)%7)-1);return {start:add(end,-6),end};};
  const pos=x=>txt(x)!==''&&Number.isFinite(Number(x))&&Number(x)>0?Number(x):null;
  const norm=x=>txt(x).toUpperCase();
  const sources=r=>[...new Set([...(Array.isArray(r.sourceFiles)?r.sourceFiles:[]),r.approvedFrom].map(txt).filter(Boolean))];
  const rowDate=r=>date(r.reportEnd)||date(r.effectiveDate)||date(r.testDate);
  const code=r=>norm(r.style);
  const group=r=>[norm(r.customer),code(r),norm(r.module)||'FULL STYLE'].join('|');
  const fmt=n=>n===null?'待核 / Pending':n.toFixed(3);
  // The previous value is not necessarily the original SMV. Never treat it as such.
  function quantify(r){
    const prev=pos(r.previousSmv), cur=pos(r.currentSmv), adj=pos(r.adjustedSmv), eff=pos(r.effectiveSmv);
    const diff=prev!==null&&cur!==null?100*(cur-prev)/prev:null;
    const conflict=adj!==null&&eff!==null&&Math.abs(adj-eff)>0.001;
    const confirmed=norm(r.approval)==='APPROVED'&&sources(r).length>0;
    // Only display a recorded applied value; do not infer it from a new measurement.
    const applied=confirmed&&!conflict?(eff??adj):null;
    const notes=[];
    if(!confirmed)notes.push('核可證據待核 / Approval evidence pending');
    if(prev===null||cur===null)notes.push('新舊工時缺值 / Missing SMV');
    if(conflict)notes.push('兩個套用值矛盾 / Conflicting applied values');
    if(applied===null)notes.push('正式套用值待核 / Applied value pending');
    if(applied!==null&&cur!==null&&(applied>cur+0.001||applied<cur*0.85-0.001))notes.push('套用值超出新制0–15%核對範圍 / Applied outside 0–15% review range');
    notes.push('原始未扣減SMV、五日實績及扣減資格待核 / Original uncut SMV and five-day actual evidence pending');
    return {prev,cur,diff,applied,confirmed,notes};
  }
  function project(updates,styles,photos,w,selection){
    const exact=new Set((selection||[]).map(txt));
    const eligible=r=>r&&!r.deleted&&code(r)&&(exact.size?sources(r).some(s=>exact.has(s)):sources(r).length>0);
    const all=updates.filter(eligible).filter(r=>rowDate(r)&&rowDate(r)<=w.end);
    const cur=all.filter(r=>rowDate(r)>=w.start);
    const previous=all.filter(r=>rowDate(r)>=add(w.start,-7)&&rowDate(r)<w.start);
    const buckets=new Map();
    all.forEach(r=>{const k=group(r);const a=buckets.get(k)||[];a.push(r);buckets.set(k,a);});
    function mostRecent(rows){
      const max=rows.map(rowDate).sort().pop();
      return rows.filter(r=>rowDate(r)===max);
    }
    const rows=[],pending=[];
    for(const [k,a] of buckets){
      const recent=mostRecent(a), signatures=new Set(recent.map(r=>JSON.stringify([norm(r.approval),pos(r.currentSmv),pos(r.adjustedSmv),pos(r.effectiveSmv),pos(r.previousSmv)])));
      const r=recent[0], q=quantify(r), disputed=signatures.size>1;
      if(disputed){q.confirmed=false;q.applied=null;q.notes.unshift('同款同日版本矛盾 / Conflicting same-date versions');}
      const record={key:k,style:txt(r.style),customer:txt(r.customer),module:txt(r.module),date:rowDate(r),testDate:date(r.testDate),effectiveDate:date(r.effectiveDate),status:txt(r.approval),source:[...new Set(recent.flatMap(sources))].join('; '),q};
      if(recent.some(r=>rowDate(r)>=w.start)||!q.confirmed||q.applied===null)rows.push(record);
      if(!q.confirmed||q.applied===null)pending.push(record);
    }
    // OBD-only pending records are not formal updates, but remain visible.
    for(const r of styles.filter(eligible)){
      const k=group(r), d=rowDate(r);
      if(d&&d<=w.end&&!buckets.has(k)&&norm(r.approval)!=='APPROVED'&&!pending.some(x=>x.key===k)){
        const q=quantify(r);q.notes.unshift('OBD尚未對應更新總表 / OBD not matched to SMV update');
        const rec={key:k,style:txt(r.style),customer:txt(r.customer),module:txt(r.module),date:d,status:txt(r.approval),source:sources(r).join('; '),q};
        pending.push(rec);rows.push(rec);
      }
    }
    const matches=new Map();
    photos.filter(p=>p&&p.kind==='idx'&&p.domain==='style'&&!p.retired&&p.itemKey&&p.thumb).forEach(p=>{
      const k=norm(p.itemKey),a=matches.get(k)||[];a.push(p);matches.set(k,a);
    });
    for(const r of rows){
      const candidates=(matches.get(norm(r.style))||[]).filter(p=>/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(p.thumb)&&p.thumb.length<1500000);
      // No fuzzy style matching; multiple distinct images require an explicit cover.
      const covers=candidates.filter(p=>p.cover===true);
      const distinct=new Set(candidates.map(p=>p.hash||p.thumb));
      const photo=covers.length===1?covers[0]:distinct.size===1?candidates[0]:null;
      const customers=new Set(all.filter(x=>code(x)===norm(r.style)).map(x=>norm(x.customer)).filter(Boolean));
      if(photo&&customers.size<=1){r.photo=photo.thumb;r.photoSource=txt(photo.file);}
    }
    const stats={updates:cur.length,priorUpdates:previous.length,styles:new Set(cur.map(group)).size,
      recordedApproved:rows.filter(r=>r.date>=w.start&&r.q.confirmed).length,pending:pending.length,
      images:rows.filter(r=>r.photo).length,selectedSources:exact.size};
    return {w,rows,pending,stats,undated:updates.filter(eligible).filter(r=>!rowDate(r)).length};
  }
  function render(m,missing){
    const fmtDiff=x=>x===null?'待核 / Pending':(x>0?'+':'')+x.toFixed(2)+'%';
    const cell=x=>'<td>'+esc(x)+'</td>';
    const pic=r=>r.photo?'<img alt="Style reference" src="'+esc(r.photo)+'" style="max-width:100px;max-height:96px"><br>'+esc(r.photoSource):'款式圖待核 / Image pending';
    const rs=m.rows.map(r=>'<tr>'+cell(r.style+' / '+r.customer+' / '+r.module)+cell(r.date)+cell(fmt(r.q.prev))+cell(fmt(r.q.cur))+cell(fmtDiff(r.q.diff))+cell(fmt(r.q.applied))+cell(r.q.confirmed?'已登錄核可 / Approved in register':'待核 / Pending')+cell(r.source)+cell(r.q.notes.join('; '))+'<td>'+pic(r)+'</td></tr>').join('');
    return '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>IE / SMV Weekly</title><style>body{font:15px Arial,"Noto Sans TC",sans-serif;color:#1f3864;padding:24px}h1,h2{color:#1f3864}table{width:100%;border-collapse:collapse;font-size:13px}td,th{border:1px solid #b8cbde;padding:7px;vertical-align:top}th{background:#1f3864;color:#fff}tr:nth-child(even){background:#eef5fa}img{object-fit:contain}@media print{thead{display:table-header-group}tr{break-inside:avoid}}</style><body>'+
      '<h1>VRT IE／SMV 週報 / Weekly implementation review</h1><p>'+esc(m.w.start)+' – '+esc(m.w.end)+'</p>'+
      '<h2>進度摘要 / Progress</h2><p>本週更新 '+m.stats.updates+' 筆 / Updates; 上週 '+m.stats.priorUpdates+' / Previous week; 本週 '+m.stats.styles+' 款 / Styles; 登錄核可 '+m.stats.recordedApproved+' / Recorded approved; 待核 '+m.stats.pending+' / Pending; 款式圖 '+m.stats.images+' / Images.</p>'+
      '<p>來源 / Scope: '+(m.stats.selectedSources?'指定來源清單 / Selected source list':'PROD 已匯入且有來源的 IE 紀錄 / Source-linked records in PROD')+'. 無日期 '+m.undated+' / Undated (excluded). '+esc(missing.join('; '))+'</p>'+
      '<h2>核可及待核總表 / Approval and pending register</h2><table><thead><tr>'+['款式／客戶 Style/customer','報告日期 Date','原表前值 Previous (not original)','本次重測 Retest','差異 Change','登錄套用 Recorded applied','狀態 Status','來源 Source','異常／待核 Review','款式圖 Image'].map(t=>'<th>'+esc(t)+'</th>').join('')+'</tr></thead><tbody>'+rs+'</tbody></table>'+
      '<h2>效率及後續處理 / Efficiency and next actions</h2><p>歷史效率試算不等於新制實績；本報未取得逐款連續五個正式生產日與正確SMV基數的驗證，故不得據此扣減。Historical simulations are not post-implementation actuals. Five-day production evidence and the original SMV base require review; no performance discount is inferred.</p>'+
      '<p>核對原始未扣減工時、核可來源、正式套用值、款式圖及五日實績；責任人與期限待指定。Verify original undiscounted SMV, approval source, applied value, style images and five-day actuals. Owners and deadlines pending assignment. 詳細工序分析另行處理 / Detailed operations reviewed separately.</p><p>2026-09-14 規則 / Rule: 核可新款不另減 (approved new styles 0%); 舊款以未扣減原始SMV下降幅度為準，超過20%扣15%，10–20%扣10%，不足10%不扣；未核可舊款維持原-35%。Old styles: reduction from original over 20% → 15% deduction, 10–20% → 10%, below 10% → 0%; old styles without approval retain legacy 35%. 新制核可後連續五個生產日達50%/60%，扣10%/15%，重疊取高、不累扣。After five evidenced production days at 50%/60%, 10%/15% respectively; highest applicable rate only, no stacking.</p></body></html>';
  }
  return {week,quantify,project,render};
})();
function ieWeeklyRead_(tool,pattern,entity){
  const m=readSmartManifest_(tool);
  if(!m||!m.buckets)throw Error('IE_WEEKLY_MANIFEST_MISSING_'+tool);
  const rows=[], keys=Object.keys(m.buckets).filter(k=>pattern.test(k));
  if(!keys.length)throw Error('IE_WEEKLY_BUCKETS_MISSING_'+tool);
  for(const k of keys){
    const b=m.buckets[k],raw=loadFromDrive(smartBucketName_(tool,b.source,k));
    if(!raw)throw Error('IE_WEEKLY_BUCKET_MISSING_'+tool);
    const a=JSON.parse(raw);
    if(!Array.isArray(a)||(Number.isInteger(b.count)&&a.length!==b.count))throw Error('IE_WEEKLY_BUCKET_SCHEMA');
    for(const x of a){
      if(entity&&!entity.test(x._vrtEntity||''))throw Error('IE_WEEKLY_ENTITY_SCHEMA');
      rows.push(entity?{entity:x._vrtEntity,value:x._vrtValue}:x);
    }
  }
  const end=readSmartManifest_(tool);
  if(!end||JSON.stringify(end.buckets)!==JSON.stringify(m.buckets))throw Error('IE_WEEKLY_SOURCE_CHANGED');
  return rows;
}
function ieWeeklyBuild_(){
  const p=PropertiesService.getScriptProperties(),w=IEWR.week(todayYmd_());
  const selected=JSON.parse(p.getProperty('IE_WEEKLY_SELECTED_SOURCES')||'[]');
  if(!Array.isArray(selected)||selected.some(x=>typeof x!=='string'||!x.trim()))throw Error('IE_WEEKLY_SELECTION_INVALID');
  const missing=[],data=ieWeeklyRead_('smv',/^p:ie_(?:updates|styles)(?:_\d+)?$/,/^ie\.(?:updates|styles)$/);
  const updates=data.filter(x=>x.entity==='ie.updates').map(x=>x.value);
  const styles=data.filter(x=>x.entity==='ie.styles').map(x=>x.value);
  if(!updates.length)missing.push('更新總表無紀錄 / No update records');
  if(!styles.length)missing.push('OBD 款式庫待核 / OBD library unavailable');
  let photos=[];
  try{photos=ieWeeklyRead_('item_photos',/^(?:p:)?idx_style(?:_\d+)?$/,null);}catch(e){missing.push('款式圖待核 / Photo library unavailable');}
  const known=new Set([...updates,...styles].flatMap(r=>[...(Array.isArray(r.sourceFiles)?r.sourceFiles:[]),r.approvedFrom].filter(Boolean).map(x=>String(x).trim())));
  const unlinked=selected.filter(x=>!known.has(x.trim()));
  if(unlinked.length)missing.push('指定來源未找到 / Selected sources not found: '+unlinked.join('; '));
  const model=IEWR.project(updates,styles,photos,w,selected);
  return {model,html:IEWR.render(model,missing),missing};
}
function previewIeWeeklyNoSend(){
  const x=ieWeeklyBuild_();const out={period:x.model.w,stats:x.model.stats,missingCount:x.missing.length};console.log(JSON.stringify(out));return out;
}
function sendIeWeeklyToPaul(){
  const lock=LockService.getScriptLock();if(!lock.tryLock(3000))return 'busy';
  try{
    const p=PropertiesService.getScriptProperties(),chat=p.getProperty('DR_PRIVATE_CHAT_ID');
    if(!/^\d+$/.test(chat||''))throw Error('IE_WEEKLY_PRIVATE_CHAT_REQUIRED');
    const chatInfo=tgApi_('getChat',{chat_id:chat});
    if(!chatInfo||!chatInfo.ok||chatInfo.result.type!=='private'||String(chatInfo.result.id)!==chat)throw Error('IE_WEEKLY_PRIVATE_CHAT_UNVERIFIED');
    const x=ieWeeklyBuild_(),key='IE_WEEKLY_DELIVERY_'+x.model.w.end;
    const prior=p.getProperty(key);if(prior==='sent'||prior==='sending')return prior;
    // Save before sending so an ambiguous network result cannot cause a duplicate.
    const name='VRT_IE_SMV_'+x.model.w.start+'_'+x.model.w.end+'.html';
    const blob=Utilities.newBlob(x.html,'text/html',name);
    p.setProperty(key,'sending');
    const response=UrlFetchApp.fetch(TG()+'/sendDocument',{method:'post',muteHttpExceptions:true,payload:{chat_id:chat,document:blob,caption:'VRT IE/SMV 中英文週報 / Weekly review '+x.model.w.start+' – '+x.model.w.end}});
    let result;try{result=JSON.parse(response.getContentText());}catch(e){throw Error('IE_WEEKLY_DELIVERY_UNKNOWN');}
    if(!result.ok){p.setProperty(key,'rejected');throw Error('IE_WEEKLY_TELEGRAM_REJECTED');}
    p.setProperty(key,'sent');return 'sent';
  }finally{lock.releaseLock();}
}
function installIeWeeklyTrigger(){
  const p=PropertiesService.getScriptProperties(),chat=p.getProperty('DR_PRIVATE_CHAT_ID');
  if(!/^\d+$/.test(chat||''))throw Error('IE_WEEKLY_PRIVATE_CHAT_REQUIRED');
  const r=tgApi_('getChat',{chat_id:chat});if(!r||!r.ok||r.result.type!=='private'||String(r.result.id)!==chat)throw Error('IE_WEEKLY_PRIVATE_CHAT_UNVERIFIED');
  const handlers=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='sendIeWeeklyToPaul');
  if(handlers.length>1)throw Error('IE_WEEKLY_DUPLICATE_TRIGGER');
  if(!handlers.length)ScriptApp.newTrigger('sendIeWeeklyToPaul').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(15).nearMinute(30).inTimezone(CFG.TZ).create();
  return {installed:true,existing:!!handlers.length};
}
