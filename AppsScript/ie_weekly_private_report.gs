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
  // IE cumulative worksheets often retain a months-old Start/End header.
  // Use row-level test, approval and effective dates independently; never use reportEnd.
  const rowDate=r=>date(r.testDate);
  const code=r=>norm(r.style);
  const group=r=>[norm(r.customer),code(r),norm(r.module)||'FULL STYLE'].join('|');
  const version=r=>group(r)+'|'+rowDate(r);
  const fmt=n=>n===null?'待核 / Pending':n.toFixed(3);
  const inWeek=(d,w)=>!!d&&d>=w.start&&d<=w.end;
  const active=r=>r&&!r.deleted&&!r.approvalDuplicateOf&&code(r);
  function weeklyFile(name){
    const n=txt(name),m=n.match(/^(.*(?:IE.*WEEKLY|WEEKLY.*IE).*?)[ _-]+(UPDATED|PENDING|APPROVED)[ _-]*(20\d{6})(?:\s*\(\d+\))?\.xlsx?$/i);
    if(!m)return null;
    const d=date(m[3].slice(0,4)+'-'+m[3].slice(4,6)+'-'+m[3].slice(6,8));
    return d?{name:n,date:d,status:norm(m[2]),family:norm(m[1]).replace(/[ _-]+/g,'_')}:null;
  }
  function chooseSnapshot(records,end,selection){
    const exact=new Set((selection||[]).map(txt)), by=new Map();
    for(const r of records.filter(active))for(const s of sources(r)){
      if(exact.size&&!exact.has(s))continue;
      const f=weeklyFile(s);if(!f||f.date>end)continue;
      const k=[f.family,f.date,f.status].join('|');
      if(!by.has(k))by.set(k,{...f,names:new Set(),rows:new Map()});
      const b=by.get(k);b.names.add(s);b.rows.set(r.id||version(r)+'|'+JSON.stringify([r.currentSmv,r.approval]),r);
    }
    const ordered=[...by.values()].sort((a,b)=>b.date.localeCompare(a.date)||Number(b.status==='APPROVED')-Number(a.status==='APPROVED')||a.family.localeCompare(b.family));
    const first=ordered[0];if(!first)return null;
    const ambiguous=ordered.some(x=>x!==first&&x.date===first.date&&x.status===first.status&&x.family!==first.family);
    return {...first,names:[...first.names].sort(),rows:[...first.rows.values()],ambiguous};
  }
  function quantify(r,end){
    const prev=pos(r.previousSmv),cur=pos(r.currentSmv),recorded=pos(r.adjustedSmv),effective=pos(r.effectiveSmv);
    const diff=prev!==null&&cur!==null?100*(cur-prev)/prev:null;
    const approvalDate=date(r.approvalDate),effectiveDate=date(r.effectiveDate);
    const approved=(norm(r.approval)==='APPROVED'||/已(?:簽核|核可)/.test(txt(r.approval)))&&!!approvalDate&&approvalDate<=end;
    const conflict=recorded!==null&&effective!==null&&Math.abs(recorded-effective)>0.001;
    const adjusted=conflict?null:recorded??effective;
    const rate=adjusted!==null&&cur!==null?100*(1-adjusted/cur):null;
    const stated=txt(r.adjustmentRate)!==''&&Number.isFinite(Number(r.adjustmentRate))?Math.abs(Number(r.adjustmentRate))*100:null;
    const official=pos(r.officialSmv),officialDate=date(r.officialSmvDate),notes=[];
    if(!approved)notes.push('待簽核或簽核日期待核 / Approval pending or undated');
    if(cur===null)notes.push('重測值缺漏 / Retest missing');
    if(conflict)notes.push('兩個套用值矛盾 / Conflicting adjusted values');
    if(adjusted===null)notes.push('原表調整值待核 / Adjusted value missing');
    if((rate!==null&&Math.abs(rate-5)<0.11)||(stated!==null&&Math.abs(stated-5)<0.11))notes.push('原表扣5%不符合現行正式級距，需核對修正 / 5% deduction outside formal tiers');
    if(rate!==null&&![0,10,15].some(x=>Math.abs(x-rate)<0.11)&&Math.abs(rate-5)>=0.11)notes.push('原表扣減非現行級距 / Adjusted rate differs from formal tiers');
    if(stated!==null&&rate!==null&&Math.abs(stated-rate)>0.11)notes.push('扣減比例與套用值不一致 / Rate and value inconsistent');
    if(r.baselineMismatch||r.dataStatus==='needs_confirmation')notes.push('PROD 原已標記基準／資料待核 / Existing PROD baseline/data review');
    if(official!==null&&adjusted!==null&&Math.abs(official-adjusted)>0.01)notes.push('登錄參考工時與本次調整值不同（比較日期／版本） / Existing reference differs from adjustment');
    if(official!==null&&officialDate&&rowDate(r)&&officialDate<rowDate(r))notes.push('參考工時早於本次重測，不能視為新制正式值 / Reference predates retest');
    if(norm(r.styleType)==='NEW'&&rate!==null&&rate>0.11)notes.push('新款初次核准不另減，核對是否有後續五日實績 / New-style deduction needs verified later actuals');
    return {prev,cur,diff,adjusted,rate,stated,official,officialDate,approvalDate,effectiveDate,approved,notes,applied:adjusted,confirmed:approved};
  }
  function snapshotRows(s,end){
    if(!s)return [];
    const a=new Map();
    for(const r of s.rows.filter(active)){
      const k=version(r),rs=a.get(k)||[];rs.push(r);a.set(k,rs);
    }
    return [...a.values()].map(rs=>{
      const ordered=rs.slice().sort((a,b)=>Number(quantify(b,end).approved)-Number(quantify(a,end).approved));
      const r=ordered[0],q=quantify(r,end);
      const values=new Set(rs.map(x=>JSON.stringify([pos(x.previousSmv),pos(x.currentSmv),pos(x.adjustedSmv),pos(x.effectiveSmv)])));
      if(values.size>1){q.notes.unshift('同客戶、同款、同次重測版本數值矛盾 / Conflicting duplicate version');q.approved=false;q.confirmed=false;}
      return {key:version(r),style:txt(r.style),customer:txt(r.customer),module:txt(r.module),category:txt(r.category),styleType:txt(r.styleType),testDate:rowDate(r),approvalDate:q.approvalDate,effectiveDate:q.effectiveDate,source:s.names.join('; '),q,raw:r};
    }).filter(r=>!r.testDate||r.testDate<=end);
  }
  function project(updates,styles,photos,w,selection){
    const snap=chooseSnapshot(updates,w.end,selection),prevEnd=add(w.start,-1),prev=chooseSnapshot(updates,prevEnd,selection);
    const current=snapshotRows(snap,w.end),prior=snapshotRows(prev,prevEnd);
    const curTest=current.filter(r=>inWeek(r.testDate,w)),curAp=current.filter(r=>r.q.approved&&inWeek(r.approvalDate,w)),pending=current.filter(r=>!r.q.approved);
    const priorTest=prior.filter(r=>inWeek(r.testDate,{start:add(w.start,-7),end:prevEnd}));
    const priorAp=prior.filter(r=>r.q.approved&&inWeek(r.approvalDate,{start:add(w.start,-7),end:prevEnd}));
    const rows=current.filter(r=>inWeek(r.testDate,w)||inWeek(r.approvalDate,w)||inWeek(r.effectiveDate,w)||!r.q.approved);
    // Standalone OBDs are separately reviewed, never inflate the source workbook totals.
    const sourceCode=new Set(current.map(r=>norm(r.style))),obdOnly=[];
    for(const r of (updates||[]).concat(styles||[]).filter(active)){
      if(!inWeek(rowDate(r),w)||current.some(x=>x.key===version(r)))continue;
      if(!sources(r).some(s=>/\bOBD\b/i.test(s)))continue;
      const k=version(r);if(obdOnly.some(x=>x.key===k))continue;
      obdOnly.push({key:k,style:txt(r.style),customer:txt(r.customer),date:rowDate(r),source:sources(r).join('; '),reason:sourceCode.has(code(r))?'同款號已在週報，客戶別名或版本待核 / Possible alias or version; not counted twice':'未對應本期總表 / Not in current register'});
    }
    const matches=new Map();
    photos.filter(p=>p&&p.kind==='idx'&&p.domain==='style'&&!p.retired&&p.itemKey&&p.thumb).forEach(p=>{const k=norm(p.itemKey),a=matches.get(k)||[];a.push(p);matches.set(k,a);});
    for(const r of rows){
      const candidates=(matches.get(norm(r.style))||[]).filter(p=>/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(p.thumb)&&p.thumb.length<1500000&&(!p.verifiedStyleIdentity?.customer||norm(p.verifiedStyleIdentity.customer)===norm(r.customer)));
      const covers=candidates.filter(p=>p.cover===true);
      const distinct=new Set(candidates.map(p=>p.hash||p.thumb));
      const photo=covers.length===1?covers[0]:distinct.size===1?candidates[0]:null;
      const customers=new Set(current.filter(x=>norm(x.style)===norm(r.style)).map(x=>norm(x.customer)).filter(Boolean));
      if(photo&&customers.size<=1){r.photo=photo.thumb;r.photoSource=txt(photo.file);}
    }
    const fresh=!!snap&&snap.date>=w.start&&!snap.ambiguous,priorFresh=!!prev&&prev.date>=add(w.start,-7)&&!prev.ambiguous;
    const stats={updates:fresh?curTest.length:null,priorUpdates:priorFresh?priorTest.length:null,styles:fresh?new Set(curTest.map(r=>r.key)).size:null,
      recordedApproved:fresh?curAp.length:null,priorApproved:priorFresh?priorAp.length:null,total:current.length,cumulativeApproved:current.length-pending.length,pending:pending.length,
      fivePercent:rows.filter(r=>r.q.notes.some(n=>n.includes('原表扣5%'))).length,images:rows.filter(r=>r.photo).length,selectedSources:(selection||[]).length,odOnly:obdOnly.length,explicitEffective:rows.filter(r=>r.q.approved&&inWeek(r.effectiveDate,w)).length,
      sourceDate:snap?.date||'',sourceFresh:fresh,priorSourceDate:prev?.date||''};
    return {w,rows,pending,stats,obdOnly,source:snap?.names||[],priorSource:prev?.names||[],ambiguous:!!snap?.ambiguous,undated:current.filter(r=>!r.testDate).length};
  }
  function render(m,missing){
    const n=x=>x===null?'待核 / Not verified':String(x),fmtPct=x=>x===null?'待核 / Pending':x.toFixed(2)+'%';
    const cell=x=>'<td>'+esc(x)+'</td>';
    const pic=r=>r.photo?'<img alt="Style reference" src="'+esc(r.photo)+'" style="max-width:100px;max-height:96px"><br>'+esc(r.photoSource):'款式圖待核 / Image pending';
    const rs=m.rows.map(r=>'<tr>'+cell(r.style+' / '+r.customer+' / '+r.category)+cell(r.testDate||'待核')+cell(r.approvalDate||'待核')+cell(fmt(r.q.prev))+cell(fmt(r.q.cur))+cell(fmtPct(r.q.diff))+cell(fmtPct(r.q.rate))+cell(fmt(r.q.adjusted))+cell(r.q.official===null?'待核 / Pending':fmt(r.q.official)+' ('+(r.q.officialDate||'日期待核')+')')+cell(r.q.approved?'原表登錄核可 / Recorded approved':'待簽核 / Pending')+cell(r.q.notes.join('; ')||'未見明顯異常 / No flagged discrepancy')+'<td>'+pic(r)+'</td></tr>').join('');
    const obd=m.obdOnly.map(r=>'<li>'+esc(r.style+' / '+r.customer+' / '+r.date+' / '+r.reason+' / '+r.source)+'</li>').join('');
    return '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>IE/SMV Weekly v2</title><style>body{font:15px Arial,"Noto Sans TC",sans-serif;color:#1f3864;padding:24px}h1,h2{color:#1f3864}table{width:100%;border-collapse:collapse;font-size:13px}td,th{border:1px solid #b8cbde;padding:7px;vertical-align:top}th{background:#1f3864;color:#fff}tr:nth-child(even){background:#eef5fa}img{object-fit:contain}.warn{color:#9c3d00;font-weight:bold}@media print{thead{display:table-header-group}tr{break-inside:avoid}}</style><body>'+
      '<h1>VRT IE／SMV 週報 v2 / Weekly implementation review</h1><p>'+esc(m.w.start)+' – '+esc(m.w.end)+'</p>'+
      '<h2>本週進度 / Weekly progress</h2><p>重測 '+n(m.stats.updates)+' 款 / Retested (上週 / prior '+n(m.stats.priorUpdates)+'); 本週原表核可 '+n(m.stats.recordedApproved)+' 款 / Recorded approvals (上週 / prior '+n(m.stats.priorApproved)+'); 異常5% '+m.stats.fivePercent+' 筆 / 5% flags.</p>'+
      '<h2>截至本期來源累計 / Cumulative source snapshot</h2><p>累計 '+m.stats.total+' 筆 / Total; 已登錄核可 '+m.stats.cumulativeApproved+' / Recorded approved; 待簽核 '+m.stats.pending+' / Pending approval. 本週表內附圖 '+m.stats.images+' / Images.</p>'+
      '<p>本期來源 / Source: '+esc(m.source.join('; ')||'無 / None')+'<br>上期來源 / Previous: '+esc(m.priorSource.join('; ')||'無 / None')+'. 無測試日期 / Undated: '+m.undated+'.</p>'+
      (!m.stats.sourceFresh?'<p class="warn">本週無唯一當期原表，週數據待核，不能判定為零。 / No unique current-week source; do not interpret missing as zero.</p>':'')+
      '<p class="warn">'+esc(missing.join('; '))+'</p><p>口徑：用每列測試／簽核／生效日期，不用累計 Excel 的表頭日期；來源版本由已匯入檔名日期決定，不把全歷史待辦當本週待簽。 / Row event dates, not stale report headers; snapshot from source-linked imported weekly file. Counts refer to source versions, not independently signed OBDs.</p>'+
      '<h2>本週核可與待簽總表 / Current-week and pending register</h2><table><thead><tr>'+['款式／客戶 Style/customer','測試 Test','簽核 Approval','前值 Previous (not necessarily original)','重測 Retest','差異 Change','原表扣減 Rate','原表調整值 Adjusted','PROD參考值（非本次正式值） Reference','簽核狀態 Approval','異常／處理 Review','款式圖 Image'].map(t=>'<th>'+esc(t)+'</th>').join('')+'</tr></thead><tbody>'+rs+'</tbody></table>'+
      (obd?'<h2>OBD 另行核對（不重複計數） / Separate OBD review (not counted)</h2><ul>'+obd+'</ul>':'')+
      '<h2>導入與效率證據 / Implementation & efficiency evidence</h2><p>本週有明確生效日期且核可 '+m.stats.explicitEffective+' 筆（不等於產線已用）。本報未驗證逐日產線實績與適用SMV版本，歷史換算試算不得視為新制導入實績，也不得據此扣減。 / Explicit effective-date records '+m.stats.explicitEffective+' (not proof of line use). Historical simulations are not actual post-implementation results; five-day evidence and original uncut base remain to be verified.</p>'+
      '<h2>後續處理 / Follow-up</h2><p>IE 先核對原表5%異常、未核可款式及原始未扣減SMV；管理端再核對正式適用值及連續五日實績。建議主責 IE／生產主管；實際人員及期限待確認。 / IE to reconcile 5% discrepancies, unsigned styles and original base; production management checks applied values and five-day evidence. Suggested owners IE/production; actual assignments and due dates pending. 詳細工序分析另行處理 / Detailed operations reviewed separately.</p><p>2026-09-14 規則 / Rule: 核可新款不另減 (approved new styles 0%); 舊款以未扣減原始SMV下降幅度為準，超過20%扣15%，10–20%扣10%，不足10%不扣；未核可舊款維持原-35%。Old styles: reduction from original over 20% → 15% deduction, 10–20% → 10%, below 10% → 0%; old styles without approval retain legacy 35%. 新制核可後連續五個生產日達50%/60%，扣10%/15%，重疊取高、不累扣。After five evidenced production days at 50%/60%, 10%/15% respectively; highest applicable rate only, no stacking.</p></body></html>';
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
  if(model.stats.cumulativeApproved+model.stats.pending!==model.stats.total)throw Error('IE_WEEKLY_TOTAL_RECONCILIATION');
  if(model.stats.sourceFresh&&(!model.source.length||model.stats.updates>model.stats.total||model.stats.recordedApproved>model.stats.total))throw Error('IE_WEEKLY_PERIOD_RECONCILIATION');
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
    const x=ieWeeklyBuild_(),key='IE_WEEKLY_DELIVERY_V2_'+x.model.w.end;
    const prior=p.getProperty(key);if(prior==='sent'||prior==='sending')return prior;
    // Save before sending so an ambiguous network result cannot cause a duplicate.
    const name='VRT_IE_SMV_v2_'+x.model.w.start+'_'+x.model.w.end+'.html';
    const blob=Utilities.newBlob(x.html,'text/html',name);
    p.setProperty(key,'sending');
    const response=UrlFetchApp.fetch(TG()+'/sendDocument',{method:'post',muteHttpExceptions:true,payload:{chat_id:chat,document:blob,caption:'VRT IE/SMV 更正版中英文週報 / Corrected weekly review '+x.model.w.start+' – '+x.model.w.end}});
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
