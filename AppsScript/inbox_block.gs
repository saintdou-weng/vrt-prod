/* ═══════════════════════════════════════════════════════════════
   v4.6 Telegram 群組檔案自動進 PROD（修改指令 C）— PROD_Inbox + import_queue
   - 收件方式：沿用 pollTelegram 的 getUpdates 輪詢（規格書 11.2：PROD 機器人保持 polling，不加 webhook、不改 ERP 機器人）。
     handleMsg 收到 document 訊息就呼叫 inboxIntake_()；文字指令完全不變。
   - 檔案 ≤ 20 MB（Bot API getFile 上限）→ 下載 → Drive：VRT_Production_Data/PROD_Inbox/<群組>/<yyyy-MM-dd>/<檔名>
   - 佇列：inbox_queue.json（網頁讀這份）＋ Google Sheet「import_queue」工作表（給人看：群組、傳送者、時間、檔名、Drive ID、模組、狀態）
   - 檔名分流表 INBOX_ROUTES（可用指令碼屬性 INBOX_ROUTES_JSON 追加／覆蓋：[{"re":"regex","module":"..."}]）
   - 同一檔（file_unique_id）只收一次；不按表情、不發收件確認訊息。
   - 網頁 action：inboxList / inboxFile（base64 下載給該頁原本的解析器）/ inboxDone / inboxRoutes / inboxRetry
   - Email 附件（C.5）：inboxGmailPoll() 每 15 分鐘讀 Gmail 標籤 PROD_Inbox（Outlook 規則自動轉寄到這個信箱）；installInboxGmailTrigger() 安裝
   - 前提：收件的機器人要在群組裡（管理員或關閉 privacy mode：BotFather /setprivacy → Disable），否則群組裡的檔案訊息不會送到機器人
   - 多機器人（2026-10-10）：生產群組裡已經是 @ga_po_adminpw_bot（GA Purchase Order bot），不必再把 PROD 機器人加進每個群組。
     CFG.INBOX_BOTS（只在貼進 Apps Script 的那份 GS 裡，repo 沒有 token）或指令碼屬性 INBOX_BOTS_JSON 列出其他收件機器人；
     inboxPollBots()（installInboxBotsTrigger() 每 30 分鐘，Paul 10-10 指示；之前的 Telegram 收檔排程也是半小時）用各自的 token 輪詢 getUpdates，只取 document 訊息，其餘略過。
     ★ 同一支機器人不能有兩個接收者：若 getWebhookInfo 顯示它有 webhook（別的系統在用），這裡會跳過並記錄，不會 deleteWebhook；
       若舊的 GA 採購 GAS 仍在輪詢同一支機器人，兩邊會互搶更新 — 請先確認那份 GAS 已停用（checkInboxBots() 會列出狀態）。
═══════════════════════════════════════════════════════════════ */
const INBOX_QUEUE_ = 'inbox_queue.json';
const INBOX_SHEET_ = 'import_queue';
const INBOX_MAX_BYTES_ = 20 * 1024 * 1024;
/* v4.9: same order and patterns as the web 智慧匯入 (vrt-smart-import-v1.js ROUTES) — cutting reports are checked BEFORE the generic
   'daily output' (a 'Daily Output & Eff% Cutting Report' used to land in sewing); ext = module by file type (customer PO PDFs → orders). */
const INBOX_ROUTES = [
  { re:/anomaly|abnormal|exception\s*message|chargeback|dye.?lot|surcharge|debit.?note/i, module:'anomaly', page:'vrt_anomaly_v1.html', zh:'Order exceptions' },
  { re:/daily\s*needles?|needles?\s*change|換針/i,                       module:'spareparts',    page:'vrt_spare_parts_v2.html',                       zh:'機修零件（換針）' },
  { re:/spare\s*parts?|part\s*change|換件|machine\s*parts?\s*stock/i,    module:'spareparts',    page:'vrt_spare_parts_v2.html',                       zh:'機修零件（換件）' },
  { re:/final\s*qc|end-?line|top\s*\d?\s*defect|qc\s*inspection/i,     module:'qc',            page:'vrt_final_qc_v1.html',                          zh:'Final QC' },
  { re:/weekly\s*open\s*order/i,                                        module:'orders',        page:'orders_v3.html',                                zh:'訂單週報' },
  { re:/monthly\s*shipping\s*schedule/i,                                module:'monthship',     page:'vrt_monthly_shipping_control_center_v1.html',   zh:'月出貨' },
  { re:/all\s*customer\s*statistics/i,                                  module:'custstats',     page:'vrt_customer_statistics_control_center_v1.html',zh:'客戶統計' },
  { re:/shipping\s*schedule/i,                                           module:'shipping',      page:'shipping_v2.html',                              zh:'出貨排程' },
  { re:/fabric\s*stock|stock\s*accessor|fabric\s*warehouse/i,            module:'fabricstock',   page:'vrt_fabric_stock_control_v1.html',              zh:'布料庫存' },
  { re:/greige/i,                                                       module:'fabricdelivery',page:'vrt_fabric_delivery_greige_center_v1.html',     zh:'胚布中心' },
  { re:/cutting\s*plan/i,                                                module:'cuttingplan',   page:'cutting_plan_v2.html',                          zh:'裁剪計劃' },
  { re:/production\s*plan/i,                                             module:'prodplan',      page:'production_plan_capacity_v1.html',              zh:'排單產能' },
  { re:/month(?:l)?y?\s*fg\s*stock|fg\s*stock|fg\s*inventory/i,         module:'fg',            page:'VRT_FG_Inventory_Management_v1.html',           zh:'FG 成品（快照）' },
  { re:/cutting\s*(?:output|report|daily|eff)|daily\s*cutting/i,         module:'cutting',       page:'cutting_v3.html',                               zh:'裁剪' },
  { re:/daily\s*(?:production\s*)?(?:sewing\s*)?output|garment|apron|sewing\s*output/i, module:'sewing', page:'sewing_v5.html',                       zh:'車縫' },
  { re:/obd|smv\s*update|approved|time\s*study|line\s*balanc/i,         module:'ie',            page:'ie_smv_report_v2_1.html',                       zh:'IE／SMV' },
  { re:/\bsmv\b|\bsam\b|工時/i,                                          module:'smv',           page:'smv_manager_v5_final.html',                     zh:'SMV 管理（新款估算）' },
  { re:/\bbom\b|bill\s*of\s*materials?|用料/i,                          module:'bom',           page:'VRT_BOM_Management_v2_AI.html',                 zh:'BOM' },
  { re:/\bpo\s*#?\s*\d{5,}|purchase\s*orders?/i,                        module:'podelivery',    page:'VRT_PO_Delivery_Control_Center.html',           zh:'PO 交期（採購單）', ext:{pdf:'orders',msg:'orders',eml:'orders'} },
  { re:/statement|invoice|對帳|receipt|收據/i,                            module:'spareparts',    page:'vrt_spare_parts_v2.html',                       zh:'機修零件（對帳單）' },
];
const INBOX_PAGES_={anomaly:['vrt_anomaly_v1.html','Order exceptions'],spareparts:['vrt_spare_parts_v2.html','機修零件'],qc:['vrt_final_qc_v1.html','Final QC'],orders:['orders_v3.html','訂單週報／客戶 PO'],monthship:['vrt_monthly_shipping_control_center_v1.html','月出貨'],custstats:['vrt_customer_statistics_control_center_v1.html','客戶統計'],shipping:['shipping_v2.html','出貨排程'],fabricstock:['vrt_fabric_stock_control_v1.html','布料庫存'],fabricdelivery:['vrt_fabric_delivery_greige_center_v1.html','胚布中心'],cuttingplan:['cutting_plan_v2.html','裁剪計劃'],prodplan:['production_plan_capacity_v1.html','排單產能'],fg:['VRT_FG_Inventory_Management_v1.html','FG 成品'],cutting:['cutting_v3.html','裁剪'],sewing:['sewing_v5.html','車縫'],ie:['ie_smv_report_v2_1.html','IE／SMV'],smv:['smv_manager_v5_final.html','SMV 管理'],bom:['VRT_BOM_Management_v2_AI.html','BOM'],podelivery:['VRT_PO_Delivery_Control_Center.html','PO 交期'],erplink:['vrt_erp_link_v1.html','ERP 對照']};
function inboxRoutes_(){
  let extra=[]; try{ const raw=PropertiesService.getScriptProperties().getProperty('INBOX_ROUTES_JSON'); if(raw) extra=JSON.parse(raw).map(x=>({re:new RegExp(x.re,'i'),module:x.module,page:x.page||'',zh:x.zh||x.module,custom:true})); }catch(e){ console.warn('INBOX_ROUTES_JSON invalid: '+e); }
  return extra.concat(INBOX_ROUTES);
}
function inboxRoute_(fileName){ const n=String(fileName||'').replace(/\.[a-z0-9]{1,5}$/i,'').replace(/[_\-]+/g,' '); const ext=(String(fileName||'').toLowerCase().match(/\.([a-z0-9]{1,5})$/)||[])[1]||'';
  for(const r of inboxRoutes_()){ if(r.re.test(n)){ const m=(r.ext&&r.ext[ext])||r.module; const pg=INBOX_PAGES_[m]; return {module:m,page:m===r.module?r.page:(pg?pg[0]:''),zh:m===r.module?r.zh:(pg?pg[1]:m)}; } } return {module:'unrouted',page:'',zh:'未分類（請在頁面指定）'}; }
/* v4.9 content fingerprint (SHA-256 hex): the same file from Telegram, e-mail or the web 智慧匯入 is recognised as one */
function inboxHash_(bytes){ const d=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes); return d.map(b=>((b<0?b+256:b).toString(16)).padStart(2,'0')).join(''); }
function inboxFindHash_(q,h){ if(!h) return null; let best=null; q.forEach(e=>{ if(e.contentHash===h||(Array.isArray(e.contentHashes)&&e.contentHashes.indexOf(h)>=0)){ if(!best||(best.status!=='done'&&e.status==='done')) best=e; } }); return best; }
/* a duplicate is recorded (so the sheet shows it) but not stored again and not offered for import again */
function inboxDupNote_(e,prev){ if(!prev||!prev.driveId)return false; e.duplicateOf=prev.id; e.driveId=prev.driveId; e.status='pending'; e.note='同檔原件共用；待核對匯入 / shared original; verification pending'; return true; }
/* ── queue storage ── */
function inboxLoad_(){ const raw=loadFromDrive(INBOX_QUEUE_); const q=raw?JSON.parse(raw):[]; if(!Array.isArray(q))throw Error('INBOX_QUEUE_CORRUPT'); return q; }
function inboxSave_(q){ saveToDrive(INBOX_QUEUE_, JSON.stringify(q)); return q; }
function inboxSheet_(){ const ss=getOrCreateSpreadsheet(); let sh=ss.getSheetByName(INBOX_SHEET_); if(!sh){ sh=ss.insertSheet(INBOX_SHEET_); sh.appendRow(['id','received_at','group','sender','file_name','size','drive_id','module','page','status','done_at','done_by','note','chat_id','message_id','file_unique_id','mime','source']); sh.setFrozenRows(1); } return sh; }
function inboxSheetAppend_(e){ try{ inboxSheet_().appendRow([e.id,e.receivedAt,e.group,e.sender,e.fileName,e.size,e.driveId,e.module,e.page,e.status,e.doneAt||'',e.doneBy||'',e.note||'',e.chatId,e.messageId,e.fileUniqueId||'',e.mime||'',e.source||'telegram']); }catch(err){ console.warn('import_queue sheet append failed: '+err); } }
function inboxSheetUpdate_(e){ try{ const sh=inboxSheet_(); const rows=sh.getDataRange().getValues(); for(let i=1;i<rows.length;i++){ if(String(rows[i][0])===String(e.id)){ sh.getRange(i+1,10,1,4).setValues([[e.status,e.doneAt||'',e.doneBy||'',e.note||'']]); return true; } } }catch(err){ console.warn('import_queue sheet update failed: '+err); } return false; }
/* ── Drive folders: PROD_Inbox/<group>/<date>/ under the data folder ── */
function inboxSub_(parent,name){ const it=parent.getFoldersByName(name); return it.hasNext()?it.next():parent.createFolder(name); }
function inboxFolder_(group,date){ const root=inboxSub_(getOrCreateFolder(),'PROD_Inbox'); const g=inboxSub_(root,String(group||'unknown').replace(/[\\/:*?"<>|]/g,'_').slice(0,80)||'unknown'); return inboxSub_(g,date); }
/* ── intake bots: PROD bot (CFG.BOT_TOKEN, via pollTelegram) + extra bots polled by inboxPollBots() ── */
function inboxBots_(){
  const out=[{id:'prod',name:'PROD bot',token:CFG.BOT_TOKEN,main:true}];
  const add=list=>{ (list||[]).forEach((b,i)=>{ if(!b||!b.token) return; const id=String(b.id||String(b.token).split(':')[0]||('bot'+i)); if(out.some(x=>x.id===id||x.token===b.token)) return; out.push({id,name:String(b.name||id),token:String(b.token),main:false}); }); };
  try{ add(CFG.INBOX_BOTS); }catch(_){}
  try{ const raw=PropertiesService.getScriptProperties().getProperty('INBOX_BOTS_JSON'); if(raw) add(JSON.parse(raw)); }catch(e){ console.warn('INBOX_BOTS_JSON invalid: '+e); }
  return out;
}
function tgBot_(token,method,payload){ const res=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'post',contentType:'application/json',muteHttpExceptions:true,payload:JSON.stringify(payload||{})}); let body={}; try{ body=JSON.parse(res.getContentText()||'{}'); }catch(_){} return body; }
function inboxMaxAgeDays_(){ return Number(PropertiesService.getScriptProperties().getProperty('INBOX_MAX_AGE_DAYS')||3); }
// 每 30 分鐘：其他收件機器人各自輪詢（不動 PROD 機器人的 pollTelegram）
function inboxPollBotsCore_(){
  const bots=inboxBots_().filter(b=>!b.main); if(!bots.length) return {bots:0};
  let lock=null; try{ lock=LockService.getScriptLock(); if(!lock.tryLock(3000)) return {locked:true};
    const props=PropertiesService.getScriptProperties(); const report={};
    for(const bot of bots){ const key='inbox_tg_offset_'+bot.id; const r={files:0,skipped:0,updates:0};
      try{
        const expected=JSON.parse(props.getProperty('INBOX_EXPECTED_BOTS_JSON')||'[{"id":"8685420985","username":"ga_po_adminpw_bot"}]');
        const me=tgBot_(bot.token,'getMe',{});if(!me.ok||!expected.some(x=>String(x.id)===String(me.result&&me.result.id)&&x.username===(me.result&&me.result.username))){r.error='BOT_IDENTITY_MISMATCH';report[bot.id]=r;return report;}
        const wh=tgBot_(bot.token,'getWebhookInfo',{}); if(wh.ok&&wh.result&&wh.result.url){ r.webhook=true; r.note='webhook owned by another system — not polled (no deleteWebhook)'; report[bot.id]=r; return report; }
        let offset=parseInt(props.getProperty(key)||'0',10)||0; const data=tgBot_(bot.token,'getUpdates',{offset:offset,timeout:0,limit:100});
        if(!data.ok||!Array.isArray(data.result)){ r.error=data.error_code===409?'TG_HTTP_409':(data.description||'getUpdates failed'); report[bot.id]=r; return report; }
        const minTs=Math.max(Date.now()/1000-inboxMaxAgeDays_()*86400,Date.parse(props.getProperty('INBOX_COLLECTION_START')||'2026-12-15T00:00:00+07:00')/1000);
        for(const upd of data.result){ offset=upd.update_id+1; r.updates++; const m=upd.message||upd.channel_post||upd.edited_message||upd.edited_channel_post; if(!m||!m.document) continue; if(Math.max(Number(m.date||0),Number(m.edit_date||0))<minTs){ r.skipped++; continue; }
          try{ const e=inboxIntake_(m,bot); if(e&&!e.skipped) r.files++; }catch(err){ console.warn('inbox intake ('+bot.name+') failed: '+err); } }
        props.setProperty(key,String(offset)); r.offset=offset;
      }catch(err){ r.error=String(err&&err.message||err); }
      report[bot.id]=r; }
    return report;
  }catch(e){ console.warn('inboxPollBots temporary failure: '+e); return {error:String(e)}; }
  finally{ try{ if(lock) lock.releaseLock(); }catch(_){} }
}
function installInboxBotsTrigger(){ const has=ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='inboxPollBots'); if(has) return 'already installed'; ScriptApp.newTrigger('inboxPollBots').timeBased().everyMinutes(30).create(); return 'installed: inboxPollBots every 30 min ('+inboxBots_().filter(b=>!b.main).map(b=>b.name).join(', ')+')'; }
// 診斷：每支收件機器人的名稱、webhook、待處理更新數（不收檔、不改設定）
function checkInboxBots(){ const out=inboxBots_().map(b=>{ const me=tgBot_(b.token,'getMe',{}); const wh=tgBot_(b.token,'getWebhookInfo',{}); return {id:b.id,name:b.name,main:b.main,username:me.result&&me.result.username,webhook:wh.result&&wh.result.url||'',pending:wh.result&&wh.result.pending_update_count,offset:PropertiesService.getScriptProperties().getProperty(b.main?'tg_offset':'inbox_tg_offset_'+b.id)||''}; }); console.log(JSON.stringify(out,null,2)); return out; }
/* ── Telegram intake (called from handleMsg for the PROD bot, from inboxPollBots for the other bots) ── */
function inboxIntake_(msg,bot){
  bot=bot||inboxBots_()[0];
  const doc=msg.document; if(!doc) return null;
  const allowed=JSON.parse(PropertiesService.getScriptProperties().getProperty('INBOX_ALLOWED_CHAT_IDS')||'["-5085666675","-5349210462","-5561581636","-5419501013","-5437119163","-5487337519"]');
  if(CFG.CHAT_ID)allowed.push(String(CFG.CHAT_ID));
  if(!allowed.includes(String(msg.chat&&msg.chat.id||'')))return {skipped:'outside authorized groups'};
  const chatId=String(msg.chat&&msg.chat.id||''), group=String((msg.chat&&(msg.chat.title||msg.chat.username))||chatId), sender=String(msg.from&&((msg.from.first_name||'')+' '+(msg.from.last_name||'')).trim()||msg.from&&msg.from.username||'');
  const fileName=String(doc.file_name||('file_'+doc.file_unique_id)), size=Number(doc.file_size||0), when=new Date((Number(msg.date)||Date.now()/1000)*1000), date=Utilities.formatDate(when,CFG.TZ,'yyyy-MM-dd');
  const q=inboxLoad_();
  if(doc.file_unique_id && q.some(e=>e.fileUniqueId===doc.file_unique_id)) return {skipped:'duplicate'};
  const route=inboxRoute_(fileName);
  const e={id:'ib_'+Utilities.formatDate(when,CFG.TZ,'yyyyMMddHHmmss')+'_'+String(msg.message_id||'')+'_'+String(doc.file_unique_id||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(-12),receivedAt:Utilities.formatDate(when,CFG.TZ,"yyyy-MM-dd'T'HH:mm:ss"),group,chatId,messageId:msg.message_id,sender,fileName,size,mime:String(doc.mime_type||''),fileUniqueId:doc.file_unique_id||'',module:route.module,moduleZh:route.zh,page:route.page,status:'pending',driveId:'',note:'',source:'telegram',bot:bot.name,caption:String(msg.caption||'').slice(0,300)};
  if(size>INBOX_MAX_BYTES_){ e.status='skipped'; e.note='超過 20 MB（Bot API 上限），請用網頁手動匯入 / over 20 MB'; }
  else{
    try{
      const gf=tgBot_(bot.token,'getFile',{file_id:doc.file_id}); if(!gf.ok||!gf.result||!gf.result.file_path) throw new Error('getFile: '+(gf.description||'no file_path'));
      const res=UrlFetchApp.fetch('https://api.telegram.org/file/bot'+bot.token+'/'+gf.result.file_path,{muteHttpExceptions:true}); if(res.getResponseCode()>=300) throw new Error('download HTTP '+res.getResponseCode());
      const blob=res.getBlob().setName(fileName); e.contentHash=inboxHash_(blob.getBytes()); const prev=inboxFindHash_(q,e.contentHash);
      if(!inboxDupNote_(e,prev)) { const folder=inboxFolder_(group,date); const f=folder.createFile(blob); e.driveId=f.getId(); e.driveName=f.getName(); }
    }catch(err){ e.status='error'; e.note=String(err&&err.message||err); }
  }
  q.push(e); inboxSave_(q); inboxSheetAppend_(e);
  // Paul: no reactions or receipt messages, including newly collected files.

  return e;
}
/* ── Gmail intake (C.5): Outlook rule forwards to this Gmail; label PROD_Inbox (or Script Property INBOX_GMAIL_QUERY) ── */
function inboxGmailPollCore_(){
  const props=PropertiesService.getScriptProperties(); const query=props.getProperty('INBOX_GMAIL_QUERY')||'label:PROD_Inbox has:attachment newer_than:3d';
  const q=inboxLoad_(); const seen=new Set(q.map(e=>e.fileUniqueId)); let added=0;
  const threads=GmailApp.search(query,0,30);
  threads.forEach(t=>{ t.getMessages().forEach(m=>{ const mid=m.getId(); m.getAttachments({includeInlineImages:false}).forEach(att=>{
    const uid='gm_'+mid+'_'+att.getName(); if(seen.has(uid)) return; const fileName=att.getName(); const route=inboxRoute_(fileName); const when=m.getDate(); const date=Utilities.formatDate(when,CFG.TZ,'yyyy-MM-dd');
    const subj=m.getSubject()||''; const subjDate=(TGS&&TGS.anyDate&&(subj.match(/\d{4}-\d{2}-\d{2}/)||[])[0])||'';
    const e={id:'ib_'+Utilities.formatDate(when,CFG.TZ,'yyyyMMddHHmmss')+'_'+mid.slice(-6)+'_'+added,receivedAt:Utilities.formatDate(when,CFG.TZ,"yyyy-MM-dd'T'HH:mm:ss"),group:'Email',chatId:'',messageId:mid,sender:m.getFrom(),fileName,size:att.getSize(),mime:att.getContentType(),fileUniqueId:uid,module:route.module,moduleZh:route.zh,page:route.page,status:'pending',driveId:'',note:'',source:'email',subject:subj.slice(0,200),subjectDate:subjDate};
    if(att.getSize()>INBOX_MAX_BYTES_){ e.status='skipped'; e.note='over 20 MB'; } else { try{ const blob=att.copyBlob().setName(fileName); e.contentHash=inboxHash_(blob.getBytes()); const prev=inboxFindHash_(q,e.contentHash); if(!inboxDupNote_(e,prev)) { const f=inboxFolder_('Email',date).createFile(blob); e.driveId=f.getId(); } }catch(err){ e.status='error'; e.note=String(err&&err.message||err); } }
    q.push(e); seen.add(uid); added++; inboxSheetAppend_(e); });
    // Capture the original message once, not just its attachments, within the
    // already authorized Gmail query. Latest content only; no mailbox changes.
    const uid='gmmsg_'+mid; if(seen.has(uid))return;
    const subj=m.getSubject()||'', latest=String(m.getPlainBody()||'').split(/^\s*(?:From:|On .{1,200} wrote:|[- ]{2,}Original Message[- ]*|>)/im)[0];
    if(!/chargeback|dye\s?lot\s*(?:cost|charge|fee)|small\s*dye.?lot|surcharge|debit note|extra cost|additional cost|mou?ld fee|quality complaint|customer complaint|SCAR|CAPA|MOQ.{0,40}(?:fee|charge|cost)/i.test(subj+'\n'+latest))return;
    const when=m.getDate(), date=Utilities.formatDate(when,CFG.TZ,'yyyy-MM-dd'), name='exception-message-'+mid+'.eml';
    const entry={id:'ib_'+Utilities.formatDate(when,CFG.TZ,'yyyyMMddHHmmss')+'_m'+mid,receivedAt:when.toISOString(),sourceReceivedAt:when.toISOString(),group:'Email',chatId:'',messageId:mid,sender:m.getFrom(),fileName:name,mime:'message/rfc822',fileUniqueId:uid,module:'anomaly',moduleZh:'Order exceptions',page:'vrt_anomaly_v1.html',status:'pending',driveId:'',note:'',source:'email'};
    try{const raw=m.getRawContent(),blob=Utilities.newBlob(raw,'message/rfc822',name),bytes=blob.getBytes();entry.size=bytes.length;if(bytes.length>15*1024*1024){entry.status='review';entry.note='MAIL_OVER_15_MB';}else{entry.contentHash=inboxHash_(bytes);const prev=inboxFindHash_(q,entry.contentHash);if(!inboxDupNote_(entry,prev))entry.driveId=inboxFolder_('Email',date).createFile(blob).getId();}}catch(err){entry.status='error';entry.note='MAIL_CAPTURE_FAILED';}
    q.push(entry);seen.add(uid);added++;inboxSheetAppend_(entry);
  }); });
  if(added) inboxSave_(q); return added;
}
function installInboxGmailTrigger(){ const has=ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='inboxGmailPoll'); if(has) return 'already installed'; ScriptApp.newTrigger('inboxGmailPoll').timeBased().everyMinutes(15).create(); return 'installed: inboxGmailPoll every 15 min'; }
/* ── web actions ── */
function inboxPublic_(e){ const o=Object.assign({},e); return o; }
function handleInboxCore_(p){
  const a=String(p.action||'');
  if(p.inboxWriter) inboxHeadlessAuth_(p);
  if(a==='inboxHeadlessStatus'){ inboxHeadlessAuth_(p); return okCors({ok:true,status:inboxHeadlessStatus_()}); }
  if(a==='inboxHeadlessNotify'){ inboxHeadlessAuth_(p); return okCors(inboxHeadlessNotify_(p)); }
  if(a==='inboxList'){ const q=inboxLoad_(); const module=p.module?String(p.module):''; const status=p.status?String(p.status):'pending'; let rows=q.filter(e=>(!module||e.module===module||(module!=='unrouted'&&p.includeUnrouted&&e.module==='unrouted'))&&(status==='all'||e.status===status)); rows=rows.slice(-Number(p.limit||200)).reverse(); const counts={}; q.forEach(e=>{ if(e.status==='pending'){ counts[e.module]=(counts[e.module]||0)+1; } }); return okCors({ok:true,rows:rows.map(inboxPublic_),counts,total:q.length}); }
  if(a==='inboxFile'){ const q=inboxLoad_(); const e=q.find(x=>x.id===p.id); if(!e) return okCors({ok:false,error:'not found'}); if(!e.driveId) return okCors({ok:false,error:'no Drive file ('+(e.note||e.status)+')'}); try{ const f=DriveApp.getFileById(e.driveId); const blob=f.getBlob(); return okCors({ok:true,id:e.id,fileName:e.fileName,mime:blob.getContentType()||e.mime,size:blob.getBytes().length,base64:Utilities.base64Encode(blob.getBytes())}); }catch(err){ return okCors({ok:false,error:String(err&&err.message||err)}); } }
  if(a==='inboxDone'){ const q=inboxLoad_(); const e=q.find(x=>x.id===p.id); if(!e) return okCors({ok:false,error:'not found'}); const st=String(p.status||'done'); if(!/^(done|skipped|pending|error|review)$/.test(st)) return okCors({ok:false,error:'bad status'}); if(p.inboxWriter&&st==='done'&&!inboxVerifiedReceipt_(q,e,p.importResult))return okCors({ok:false,error:'verified readback required'}); e.status=st; e.lastAttemptAt=new Date().toISOString(); e.doneAt=st==='done'?e.lastAttemptAt:''; e.doneBy=String(p.by||'').slice(0,80); e.note=String(p.note||'').slice(0,300); if(p.inboxWriter){e.importResult=p.importResult||null;inboxHeadlessLedger_({id:e.id,status:st,result:e.importResult,reason:e.note});} if(p.module){ const r=inboxRoutes_().find(x=>x.module===p.module); e.module=String(p.module); e.page=r?r.page:''; e.moduleZh=r?r.zh:e.module; } inboxSave_(q); inboxSheetUpdate_(e); return okCors({ok:true,row:inboxPublic_(e)}); }
  if(a==='inboxRoutes') return okCors({ok:true,routes:inboxRoutes_().map(r=>({re:r.re.source,module:r.module,page:r.page,zh:r.zh,ext:r.ext||null,custom:!!r.custom}))});
  /* v4.9 智慧匯入: which of these fingerprints are already known (imported / waiting), and a web upload into the same queue */
  if(a==='inboxLedger'){ const q=inboxLoad_(); const found={}; (Array.isArray(p.hashes)?p.hashes:[]).slice(0,500).forEach(h=>{ const e=inboxFindHash_(q,String(h)); if(e) found[h]={id:e.id,status:e.status,module:e.module,fileName:e.fileName,doneAt:e.doneAt||'',receivedAt:e.receivedAt||'',source:e.source||'',group:e.group||''}; }); return okCors({ok:true,found}); }
  if(a==='inboxUpload'){ const source=String(p.source||'web').toLowerCase();
    if(!/^(web|email|telegram)$/.test(source))return okCors({ok:false,error:'bad source'});
    if(source!=='web')return okCors(inboxCollectorUpload_(p,source));
    const name=String(p.fileName||'file').slice(0,180); let bytes; try{ bytes=Utilities.base64Decode(String(p.base64||'')); }catch(err){ return okCors({ok:false,error:'bad base64'}); }
    if(!bytes.length) return okCors({ok:false,error:'empty file'}); if(bytes.length>15*1024*1024) return okCors({ok:false,error:'over 15 MB'});
    const h=inboxHash_(bytes); if(p.contentHash&&String(p.contentHash)!==h) return okCors({ok:false,error:'hash mismatch'});
    const q=inboxLoad_(); const st=/^(done|pending)$/.test(String(p.status||''))?String(p.status):'pending'; const prev=inboxFindHash_(q,h);
    if(prev){ if(st==='done'&&prev.status!=='done'){ prev.status='done'; prev.doneAt=new Date().toISOString(); prev.doneBy=String(p.by||'web').slice(0,80); prev.note=String(p.note||'智慧匯入 smart import').slice(0,300); inboxSave_(q); inboxSheetUpdate_(prev); } return okCors({ok:true,dup:true,row:inboxPublic_(prev)}); }
    const now=new Date(); const date=Utilities.formatDate(now,CFG.TZ,'yyyy-MM-dd'); const route=p.module&&INBOX_PAGES_[p.module]?{module:String(p.module),page:INBOX_PAGES_[p.module][0],zh:INBOX_PAGES_[p.module][1]}:inboxRoute_(name);
    const e={id:'ib_'+Utilities.formatDate(now,CFG.TZ,'yyyyMMddHHmmss')+'_w'+h.slice(0,6),receivedAt:Utilities.formatDate(now,CFG.TZ,"yyyy-MM-dd'T'HH:mm:ss"),group:'Web 智慧匯入',chatId:'',messageId:'',sender:String(p.by||'web').slice(0,80),fileName:name,size:bytes.length,mime:String(p.mime||''),fileUniqueId:'web_'+h,contentHash:h,contentHashes:(Array.isArray(p.alsoHashes)?p.alsoHashes:[]).map(String).filter(x=>/^[0-9a-f]{64}$/.test(x)).slice(0,50),module:route.module,moduleZh:route.zh,page:route.page,status:st,driveId:'',note:String(p.note||'').slice(0,300),source:'web'};
    if(st==='done'){ e.doneAt=now.toISOString(); e.doneBy=e.sender; }
    try{ const f=inboxFolder_('Web',date).createFile(Utilities.newBlob(bytes,e.mime||'application/octet-stream',name)); e.driveId=f.getId(); }catch(err){ e.note=(e.note?e.note+' · ':'')+'Drive: '+String(err&&err.message||err); }
    q.push(e); inboxSave_(q); inboxSheetAppend_(e); return okCors({ok:true,row:inboxPublic_(e)}); }
  if(a==='inboxRetry'){ return okCors({ok:false,error:'retry: re-send the file in the group (Telegram file ids expire)'}); }
  return okCors({ok:false,error:'unknown inbox action '+a});
}
function checkInboxSetup(){ const me=tgApi_('getMe',{}); const q=inboxLoad_(); const r={bot:me.result&&me.result.username,intakeBots:inboxBots_().map(b=>b.name),queue:q.length,pending:q.filter(e=>e.status==='pending').length,byModule:{},gmailTrigger:ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='inboxGmailPoll'),botsTrigger:ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='inboxPollBots'),note:'群組裡要把機器人設為管理員或關閉 privacy mode（BotFather /setprivacy Disable），否則收不到檔案訊息。'}; q.forEach(e=>{ r.byModule[e.module]=(r.byModule[e.module]||0)+1; }); console.log(JSON.stringify(r,null,2)); return r; }

/* Headless transport support. The existing smartBucket/smartCommit handlers remain the only writers. */
/* Scoped collector authentication: this credential cannot authorize smart writes. */
function inboxCollectorSourceTime_(value,now){
 const s=String(value||'');
 const a=/^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(?:\.[0-9]{1,7})?(Z|([+-])([0-9]{2}):([0-9]{2}))$/.exec(s);
 if(!a||a[7]==='-00:00')return '';
 const y=+a[1],m=+a[2],d=+a[3],hh=+a[4],mm=+a[5],ss=+a[6],oh=+(a[9]||0),om=+(a[10]||0);
 const days=[0,31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];
 if(y<1||m<1||m>12||d<1||d>days[m]||hh>23||mm>59||ss>59||oh>14||om>59||(oh===14&&om>0))return '';
 const parsed=new Date(s);const t=parsed.getTime();
 return Number.isFinite(t)&&t<=now.getTime()+300000?parsed.toISOString():'';
}
function inboxCollectorUpload_(p,source){
 const props=PropertiesService.getScriptProperties(),key=props.getProperty('INBOX_UPLOAD_KEY');
 if(!key||String(p.inboxUploadKey||'')!==key)return {ok:false,error:'COLLECTOR_UNAUTHORIZED'};
 const name=String(p.fileName||''),ref=String(p.sourceRef||'').trim().slice(0,512);
 if(!name.trim()||name.length>180||/[\u0000-\u001f/\\]/.test(name)||!ref)return {ok:false,error:'COLLECTOR_METADATA_REQUIRED'};
 const now=new Date(),sourceReceivedAt=inboxCollectorSourceTime_(p.sourceReceivedAt,now);
 if(!sourceReceivedAt)return {ok:false,error:'COLLECTOR_SOURCE_TIMESTAMP_INVALID'};
 let bytes;try{bytes=Utilities.base64Decode(String(p.base64||''))}catch(e){return {ok:false,error:'bad base64'}}
 if(!bytes.length||bytes.length>15*1024*1024)return {ok:false,error:'bad file size'};
 const contentHash=inboxHash_(bytes);if(String(p.contentHash||'').toLowerCase()!==contentHash)return {ok:false,error:'hash mismatch'};
 const q=inboxLoad_(),fileUniqueId=source+'_'+inboxHash_(Utilities.newBlob(ref+'|'+contentHash).getBytes());
 const same=q.find(e=>e.fileUniqueId===fileUniqueId);
 if(same&&(same.fileName!==name||same.sourceReceivedAt!==sourceReceivedAt))return {ok:false,error:'COLLECTOR_PROVENANCE_CONFLICT'};
 if(same&&same.driveId)return {ok:true,duplicate:true,row:inboxPublic_(same)};
 const date=Utilities.formatDate(now,CFG.TZ,'yyyy-MM-dd'),route=inboxRoute_(name);
 const e=same||{id:'ib_'+Utilities.formatDate(now,CFG.TZ,'yyyyMMddHHmmss')+'_'+fileUniqueId.slice(-20),receivedAt:sourceReceivedAt,sourceReceivedAt,ingestedAt:now.toISOString(),group:source==='email'?'Email':'Telegram',chatId:'',messageId:'',sender:'collector',fileName:name,size:bytes.length,mime:String(p.mime||''),fileUniqueId,contentHash,contentHashes:[],module:route.module,moduleZh:route.zh,page:route.page,source,driveId:'',note:''};
 e.status='pending';e.doneAt='';e.doneBy='';
 const prev=q.find(x=>x.id!==e.id&&x.contentHash===contentHash&&x.driveId);
 try{if(!inboxDupNote_(e,prev)){const f=inboxFolder_(e.group,date).createFile(Utilities.newBlob(bytes,e.mime||'application/octet-stream',name));e.driveId=f.getId();}if(!e.driveId)throw Error('DRIVE_FILE_MISSING')}
 catch(err){return {ok:false,error:'COLLECTOR_DRIVE_WRITE_FAILED'}}
 if(!same)q.push(e);inboxSave_(q);if(same)inboxSheetUpdate_(e);else inboxSheetAppend_(e);
 return {ok:true,duplicate:!!prev,row:inboxPublic_(e)};
}
function inboxReplayIds_(props){
 const raw=props.getProperty('INBOX_REPLAY_IDS')||'[]';let ids;try{ids=JSON.parse(raw)}catch(e){throw Error('REPLAY_CONFIG_INVALID')}
 if(!Array.isArray(ids)||ids.length>100||ids.some(x=>typeof x!=='string'||!/^ib_[A-Za-z0-9_-]{1,100}$/.test(x)))throw Error('REPLAY_CONFIG_INVALID');
 return [...new Set(ids)];
}
function inboxHeadlessAuth_(p){
 const key=PropertiesService.getScriptProperties().getProperty('INBOX_WRITER_KEY');
 if(!key||!p||String(p.inboxWriterKey||'')!==key)throw new Error('HEADLESS_UNAUTHORIZED');
 if(p.allowShrink)throw new Error('HEADLESS_SHRINK_FORBIDDEN');
 return true;
}
function handleInbox_(p){
 const mutating=/^(inboxDone|inboxUpload|inboxHeadlessNotify)$/.test(String(p.action||''));
 if(!mutating)return handleInboxCore_(p);
 const lock=LockService.getScriptLock();if(!lock.tryLock(3000))throw new Error('CLOUD_BUSY');
 try{return handleInboxCore_(p)}finally{lock.releaseLock()}
}
function inboxHeadlessLedger_(event){
 const filename='inbox_headless_ledger.json';let rows=[];
 try{rows=JSON.parse(loadFromDrive(filename)||'[]')}catch(_){}
 rows.push(Object.assign({at:new Date().toISOString()},event));saveToDrive(filename,JSON.stringify(rows.slice(-3000)));
}
function inboxHeadlessNotify_(p){
 const props=PropertiesService.getScriptProperties(),to=props.getProperty('INBOX_HEADLESS_NOTIFY_EMAIL');
 if(!to)throw new Error('HEADLESS_NOTIFY_EMAIL_MISSING');
 const reason=String(p.reason||'CLOUD_FAILED').replace(/[^A-Z0-9_]/g,'').slice(0,80),attempts=Number(p.attempts)||3;
 if(attempts<3)throw new Error('HEADLESS_NOTIFY_BEFORE_RETRY_EXHAUSTION');
 inboxHeadlessLedger_({status:'failed',attempts:attempts,reason:reason});
 GmailApp.sendEmail(to,'PROD 自動匯入失敗（已重試 3 次）','PROD 自動匯入已停止處理該檔。原因：'+reason+'。請查看 PROD_Inbox 待人工及 inbox_headless_ledger.json。');
 return {ok:true,notified:true};
}
function inboxHeadlessCollect_(name,collect){
 const props=PropertiesService.getScriptProperties(),at=new Date().toISOString();
 try{const result=collect();props.setProperty('HEADLESS_LAST_'+name,JSON.stringify({at:at,result:result}));return result}
 catch(e){props.setProperty('HEADLESS_LAST_'+name,JSON.stringify({at:at,error:String(e.message||e)}));throw e}
}
function inboxPollBots(){return inboxHeadlessCollect_('telegram',inboxPollBotsCore_);}
function inboxGmailPoll(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(3000))return {locked:true};
 try{return inboxHeadlessCollect_('gmail',inboxGmailPollCore_)}finally{lock.releaseLock()}
}
function inboxHeadlessStatus_(){
 const props=PropertiesService.getScriptProperties(),handlers=ScriptApp.getProjectTriggers().map(t=>t.getHandlerFunction());
 return {version:1,gmailTriggers:handlers.filter(x=>x==='inboxGmailPoll').length,telegramTriggers:handlers.filter(x=>x==='inboxPollBots').length,lastGmail:props.getProperty('HEADLESS_LAST_gmail'),lastTelegram:props.getProperty('HEADLESS_LAST_telegram'),writerKeyConfigured:!!props.getProperty('INBOX_WRITER_KEY'),notifyConfigured:!!props.getProperty('INBOX_HEADLESS_NOTIFY_EMAIL'),uploadKeyConfigured:!!props.getProperty('INBOX_UPLOAD_KEY'),replayIds:inboxReplayIds_(props)};
}
function checkInboxHeadless(){const r=inboxHeadlessStatus_();console.log(JSON.stringify(r));return r;}

function inboxVerifiedReceipt_(q,e,r){if(!r||r.partial)return false;if(r.verification==='cloud-readback-v2')return true;if(r.verification!=='cloud-hash-duplicate-v1'||!r.duplicateOf)return false;const prior=q.find(x=>x.id===r.duplicateOf);return !!(prior&&prior.status==='done'&&prior.contentHash&&prior.contentHash===e.contentHash&&prior.contentHash===r.contentHash&&prior.importResult&&prior.importResult.verification==='cloud-readback-v2'&&prior.importResult.verifiedCloud===true&&!prior.importResult.partial&&prior.importResult.module===r.module);}
