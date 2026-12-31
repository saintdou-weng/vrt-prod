/* VRT PROD 智慧匯入 v1.0 (2026-10-22, Paul 10/21) — one 「⇧ 智慧匯入」 for the whole platform.
   · A fixed button at the top of every page (and a big card on the portal). Drop / choose / photograph any file: Excel / CSV, Outlook
     .msg / .eml, PDF, photos, zip. Mails and zips are opened here; every file is fingerprinted (SHA-256) and routed to its module by
     file name → mail subject → the sheet headers → the choice remembered from last time; anything still unclear is asked once (pick the module).
   · Already imported = skipped by default (local ledger + the GAS inbox ledger, which also knows the files the bots collected from the
     Telegram groups / e-mail), the same file twice in one drop is taken once — like the cloud sync: only what is new is moved.
   · Files for THIS page go straight to the page's own importer (same parser, preview and questions as a manual upload). Files for other
     modules are handed over through this browser's IndexedDB (VRT_SmartImport) and imported as soon as that page opens (one tap per
     module, chained). Nothing is written into any module's data by this file — the module's own importer does that.
   · The 「☁ 群組／Email 已收到」 list shows what the bots collected and is not imported yet; one tap adds them to the same flow.
   · After a module has its files: ✈️ 發摘要 (the page's own Telegram summary) and ✅ 核可 where a page registers an approval step.
   Pure helpers (route / sniff / msg / eml / zip) are exported for the tests (Node: require this file, pass XLSX). */
(function(g){'use strict';
  if(g.VRTSmartImport&&g.VRTSmartImport.version)return;
  const VERSION='1.5.2';
  /* ── modules: page + file types each page's own importer takes; msgWhole = the page reads .msg/.eml itself (keeps the mail name / date) ── */
  const MODULES={
    fabricarrival:{zh:'🚢 布料到廠行程／周報來源',en:'Fabric delivery detail / report source',page:'vrt_fabric_arrival_source.html',ext:'xlsx xls xlsb xlsm'},
    yearlyorder:{zh:'📅 客戶年度／月接單量',en:'Customer yearly/monthly order volume',page:'vrt_yearly_order_source.html',ext:'xlsx xls xlsb xlsm'},
    reportref:{zh:'📘 生產周／雙周／月報參考',en:'Production report reference',page:'vrt_report_reference.html',ext:'docx pdf md txt msg eml'},
    sample:{zh:'🧪 樣品組／支援車縫',en:'🧪 Sample room / production support',page:'vrt_sample_v1.html',ext:'xlsx xls xlsm xlsb csv msg eml json pdf',msgWhole:false},
    sewing:{zh:'🧵 車縫',en:'🧵 Sewing',page:'sewing_v5.html',ext:'xlsx xls csv eml msg',msgWhole:true},
    cutting:{zh:'✂️ 裁剪',en:'✂️ Cutting',page:'cutting_v3.html',ext:'xlsx xls csv eml msg json',msgWhole:true},
    cuttingplan:{zh:'📅 裁剪計劃',en:'📅 Cutting plan',page:'cutting_plan_v2.html',ext:'xlsx xls csv'},
    cutpack:{zh:'✂️📦 裁剪用布＋裝箱',en:'✂️📦 Cutting fabric + packing',page:'vrt_cut_pack_v1.html',ext:'xlsx xls msg'},
    prodplan:{zh:'🗓 排單產能',en:'🗓 Production plan',page:'production_plan_capacity_v1.html',ext:'xlsx xls csv json'},
    orders:{zh:'📦 訂單週報／客戶 PO',en:'📦 Orders / customer POs',page:'orders_v3.html',ext:'xlsx xls pdf msg',msgWhole:true},
    containers:{zh:'🚛 上下櫃（倉庫人員）',en:'🚛 Container loading',page:'vrt_containers_v1.html',ext:'xlsx xls xlsm csv'},
    shipping:{zh:'🚚 出貨排程',en:'🚚 Shipping schedule',page:'shipping_v2.html',ext:'xlsx xlsb xls'},
    monthship:{zh:'🚢 月出貨',en:'🚢 Monthly shipping',page:'vrt_monthly_shipping_control_center_v1.html',ext:'xlsx xls csv'},
    custstats:{zh:'📊 客戶統計',en:'📊 Customer statistics',page:'vrt_customer_statistics_control_center_v1.html',ext:'xlsx xls'},
    qc:{zh:'✅ Final QC',en:'✅ Final QC',page:'vrt_final_qc_v1.html',ext:'xlsx xls csv msg eml',msgWhole:true},
    spareparts:{zh:'🔧 機修零件',en:'🔧 Spare parts',page:'vrt_spare_parts_v2.html',ext:'xlsx xls csv jpg jpeg png heic heif webp pdf'},
    ie:{zh:'📐 IE／SMV 週報',en:'📐 IE / SMV weekly',page:'ie_smv_report_v2_1.html',ext:'xlsx xls csv json'},
    smv:{zh:'⏱ SMV 管理（新款估算）',en:'⏱ SMV manager (new styles)',page:'smv_manager_v5_final.html',ext:'msg eml xlsx xls csv',msgWhole:true},
    fabricstock:{zh:'🧶 布料庫存',en:'🧶 Fabric stock',page:'vrt_fabric_stock_control_v1.html',ext:'xlsx xls xlsm xlsb csv'},
    fabricdelivery:{zh:'🧶 胚布中心',en:'🧶 Greige / fabric delivery',page:'vrt_fabric_delivery_greige_center_v1.html',ext:'pdf xlsx xls csv txt'},
    fg:{zh:'📦 FG 成品',en:'📦 FG stock',page:'VRT_FG_Inventory_Management_v1.html',ext:'xlsx xls csv eml msg',msgWhole:true},
    podelivery:{zh:'🚚 採購單交期',en:'🚚 PO delivery',page:'VRT_PO_Delivery_Control_Center.html',ext:'xlsx xls csv'},
    bom:{zh:'🧵 BOM',en:'🧵 BOM',page:'VRT_BOM_Management_v2_AI.html',ext:'pdf xlsx xls csv'},
    erplink:{zh:'🔗 ERP 對照（手動 ERP 檔）',en:'🔗 ERP link (manual ERP file)',page:'vrt_erp_link_v1.html',ext:'csv txt tsv xlsx xls json'},
    photos:{zh:'📷 照片對照表（布料／零件／針／瑕疵／款式／機台的照片）',en:'📷 Photo chart (fabric / parts / defects / styles / machines)',page:'vrt_hub_v1.html',ext:'xlsx xls xlsm pdf jpg jpeg png webp heic heif gif bmp'},   /* v4.37 Paul 11/18：瑕疵／零件／針／輔料／布料的「編號＋照片＋名稱」Excel → 直接變成各物品的標準照，在哪一頁丟都可以 */
    /* 2026-12-16（總規格 B2）紙本表單：照片／PDF 先在這裡逐列核對 → 轉成該頁原本讀得懂的 Excel → 交給該頁自己的匯入（預覽、重複檢查、確認） */
    paper:{zh:'📝 紙本表單（拍照→逐列核對→交給該頁）',en:'📝 Paper form (photo → check rows → that page)',page:'',ext:'jpg jpeg png webp heic heif pdf'},
  };
  /* ── file-name routes (same order and patterns as the GAS inbox INBOX_ROUTES, v4.9; cutting is checked BEFORE the generic 'daily output') ── */
  const ROUTES=[
    {re:/customer\s*(?:yearly|annual|monthly)\s*order\s*volume|customer\s*order\s*volume|客戶.*(?:年|月).*接單量|客戶.*(?:年|月).*訂單量/i,module:'yearlyorder'},
    {re:/fabric\s*delivery\s*detail|fabric\s*arrival\s*(?:schedule|detail)|布料.*(?:到廠|到達|到貨).*(?:行程|明細|排程)/i,module:'fabricarrival'},
    {re:/產能效率.*排單.*(?:雙週|雙周|週報|周報|月報)|生產.*(?:雙週報|雙周報|週報|周報|月報)|capacity.*efficiency.*loading|production.*(?:fortnightly|weekly|monthly).*report/i,module:'reportref'},
    /* 12/17 Paul：產能效率報告、排單現況與縮組方案、停工方案…的 Word／信件 → 報告參考（只限 docx／md／txt／msg／eml，Excel 不走這條；日報類排除） */
    {re:/(?:排單|縮組|停工|產能|效率|出貨|生產|loading|consolidation|shutdown|capacity|efficiency|production).*(?:報告|方案|週報|周報|月報|雙週|雙周|report|review|status|options|proposal|update)|(?:報告|方案).*(?:排單|縮組|停工|產能|效率)/i,module:'reportref',onlyExt:['docx','md','txt','msg','eml'],not:/daily|日報|output|cutting|packing|final\s*qc|needle|spare|sample|樣品|smv|fg\b|inventory|stock|attendance/i},
    {re:/container\s*(?:un)?loading|上下櫃/i,module:'containers'},
    {re:/sample\s*(?:loading\s*plan|room|development)|production\s*input\s*to\s*sample\s*line|樣品組|樣品打樣|樣品支援車縫/i,module:'sample'},
    {re:/fabric\s*(?:in\s*(?:and|&|\/)\s*out|movement)|布料進出庫|布倉進出庫/i,module:'fabricstock'},
    {re:/(?:fabric|accessor(?:y|ies)|acessor(?:y|ies)|accessary|acessory|style|part|needle|machine|defect|布料|輔料|款式|零件|機台).*(?:photo|picture|\bpics?\b|照片|圖片)|(?:photo|picture|\bpics?\b|照片|圖片).*(?:fabric|accessor(?:y|ies)|acessor(?:y|ies)|acessory|style|part|needle|machine|defect|布料|輔料|款式|零件|機台)/i,module:'photos'},
    {re:/packing\s*(?:output|report)|daily\s*packing|cutting\s*(?:&|and)\s*packing/i,module:'cutpack'},   /* v4.23: Och Chanmalen 的 Cutting & Packing Report（裁剪用布明細＋裝箱） */
    {re:/daily\s*cutting\s*report\s*for/i,module:'cutpack'},
    {re:/asset\s*register|machine\s*register|idle\s*machine|machine\s*list|機台清冊|閒置機台|资产登记|資產登記/i,module:'spareparts'},   /* 2026-11-26 機台清冊（閒置機台及資產登記表）→ 機修零件的機台清冊 */
    {re:/daily\s*needles?|needles?\s*change|換針/i,module:'spareparts'},
    {re:/spare\s*parts?|part\s*change|換件|machine\s*parts?\s*stock/i,module:'spareparts'},
    {re:/final\s*qc|end-?line|top\s*\d?\s*defect|qc\s*inspection/i,module:'qc'},
    {re:/weekly\s*open\s*order/i,module:'orders'},
    {re:/monthly\s*shipping\s*schedule/i,module:'monthship'},
    {re:/all\s*customer\s*statistics/i,module:'custstats'},
    {re:/shipping\s*schedule/i,module:'shipping'},
    {re:/fabric\s*stock|stock\s*accessor|fabric\s*warehouse/i,module:'fabricstock'},
    {re:/greige/i,module:'fabricdelivery'},
    {re:/cutting\s*plan/i,module:'cuttingplan'},
    {re:/production\s*plan/i,module:'prodplan'},
    {re:/month(?:l)?y?\s*fg\s*stock|fg\s*stock|fg\s*inventory/i,module:'fg'},
    {re:/cutting\s*(?:output|report|daily|eff)|daily\s*cutting/i,module:'cutting'},
    /* 12/26：IE 重測標示版的 Garment／Apron 檔（SMV 總表）→ SMV 管理 */
    {re:/(?:garment|apron).*\bie\s*highlight/i,module:'smv'},
    {re:/daily\s*(?:production\s*)?(?:sewing\s*)?output|garment|apron|sewing\s*output/i,module:'sewing'},
    {re:/obd|smv\s*update|ie\s*weekly|approved|time\s*study|line\s*balanc/i,module:'ie'},
    {re:/\bsmv\b|\bsam\b|工時/i,module:'smv'},
    {re:/\bbom\b|bill\s*of\s*materials?|用料/i,module:'bom'},
    {re:/\bpo\s*#?\s*\d{5,}|purchase\s*orders?/i,module:'podelivery',ext:{pdf:'orders',msg:'orders',eml:'orders'}},
    {re:/statement|invoice|對帳|receipt|收據/i,module:'spareparts'},
  ];
  const extOf=n=>{const m=String(n||'').toLowerCase().match(/\.([a-z0-9]{1,5})$/);return m?m[1]:''};
  const normName=n=>String(n||'').replace(/\.[a-z0-9]{1,5}$/i,'').replace(/[_\-]+/g,' ').replace(/%20/g,' ');
  function routeName(name,extra){const n=normName(name),e=extOf(name);for(const r of (extra||[]).concat(ROUTES)){if(r.onlyExt&&r.onlyExt.indexOf(e)<0)continue;if(r.not&&r.not.test(n))continue;if(r.re.test(n)){const m=r.ext&&r.ext[e]||r.module;return m}}return ''}
  /* a remembered choice: the file name without dates / numbers / copies, e.g. 'vrt daily needles # oct# revised' */
  const MONTHS='january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec';
  function learnKey(name){return normName(name).toLowerCase().replace(/\(\d+\)/g,' ').replace(new RegExp('\\b('+MONTHS+')\\b','g'),' ').replace(/\d+/g,'#').replace(/[^a-z\u0080-￿#]+/g,' ').replace(/(#\s*)+/g,'# ').replace(/\s+/g,' ').trim()+'.'+extOf(name)}
  /* ── header sniffing for spreadsheets whose names say nothing ── */
  const SNIFF={
    spareparts:[['NEEDLE',2],['SPARE PART',3],['PART NO',2],['MACHINE NO',2],['CHANGE REASON',3],['BROKEN',1]],
    qc:[['FINAL QC',4],['INSPECTED',2],['DEFECT',2],['REJECT',1],['AQL',2]],
    orders:[['OPEN ORDER',4],['CANCEL DATE',3],['ORDER QTY',1],['PO#',1]],
    monthship:[['MONTHLY SHIPPING',5]],
    containers:[['CONTAINER NO',4],['EMPLOYEE IDS',6]],
    shipping:[['SHIPPING SCHEDULE',4],['ETD',2],['VESSEL',2],['CONTAINER',1]],
    yearlyorder:[['CUSTOMER ORDER VOLUME',12],['CUSTOMER YEARLY ORDER VOLUME',12]],
    fabricarrival:[['FABRIC DELIVERY DETAIL',12],['FABRIC ITEM',2],['OVER / SHORT',2]],
    custstats:[['CUSTOMER STATISTICS',5],['COMPLETION',2],['CHAPTER',1]],
    fabricstock:[['FABRIC DETAILS',4],['ITEM CODE',2],['WAREHOUSE',2],['ROLL',1]],
    fabricdelivery:[['GREIGE',5]],
    cuttingplan:[['CUTTING PLAN',5],['MARKER',1]],
    prodplan:[['PRODUCTION PLAN',5],['SEWING QTY',2],['DAILY OUTPUT',1]],
    fg:[['FINISHED GOOD',4],['FG STOCK',4],['CARTON',1],['CTN',1]],
    cutpack:[['MARKER EFF',5],['FABRIC ITEM',3],['TOTAL CTNS',5],['PACKING OUTPUT',5]],
    cutting:[['CUTTING',3],['CUT QTY',2],['YDS',1],['LAY',1]],
    sewing:[['SEWING',3],['DAILY PRODUCTION OUTPUT',4],['OPERATOR',1],['SEWER',2],['OUTPUT',1]],
    ie:[['SMV',3],['OBD',3],['OPERATION',1],['SAM',1]],
    podelivery:[['PURCHASE ORDER',3],['SUPPLIER',2],['DELIVERY DATE',1]],
    bom:[['BILL OF MATERIAL',5],['CONSUMPTION',2],['TRIM',1]],
  };
  function sniffText(text){const T=String(text||'').toUpperCase();const sc={};Object.keys(SNIFF).forEach(m=>{let s=0;SNIFF[m].forEach(([k,w])=>{if(T.indexOf(k)>=0)s+=w});if(s)sc[m]=s});
    const best=Object.entries(sc).sort((a,b)=>b[1]-a[1]);if(!best.length||best[0][1]<3)return {module:'',scores:sc};if(best[1]&&best[1][1]*1.5>best[0][1])return {module:'',scores:sc,close:[best[0][0],best[1][0]]};return {module:best[0][0],scores:sc}}
  function workbookKind(XLSX,u8){try{const wb=XLSX.read(u8,{type:'array',sheetRows:50,cellDates:false,raw:true,bookVBA:false});let support=false,samples=false,movement=false;
    for(const sn of wb.SheetNames){const a=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:'',raw:true});const text=a.slice(0,45).map(r=>r.join(' ')).join('\n').toUpperCase();
      if(/PRODUCTION\s+INPUT\s+TO\s+SAMPLE\s+LINE/.test(text))support=true;
      if(a.slice(0,30).some(r=>{const q=r.map(v=>String(v).toUpperCase().replace(/[^A-Z0-9]/g,''));return q.some(v=>/^CUSTO?M?E?R$|^CUSTORMER$|^CUSTOMERNAME$|^CUST$/.test(v))&&q.some(v=>/^STYLE(?:NO|NUMBER)?$/.test(v))&&q.some(v=>/SAMPLECATEGORY|SAMPLETYPE/.test(v))&&q.some(v=>/FINISHEDDATE|FINISHDATE|COMPLETIONDATE/.test(v));}))samples=true;
      if(/FABRIC/.test(sn.toUpperCase()+' '+text)&&/INCOMING|RECEIVED|IN\s*QTY|QTY\s*IN|IN\s*AND\s*OUT|IN\s*&\s*OUT/.test(text)&&/OUTGOING|ISSUED|OUT\s*QTY|QTY\s*OUT|IN\s*AND\s*OUT|IN\s*&\s*OUT/.test(text))movement=true;
    }return support||samples?'sample':movement?'fabricstock':'';
  }catch(_){return ''}}
  function sniffWorkbook(XLSX,u8){try{const wb=XLSX.read(u8,{type:'array',sheetRows:40,cellDates:false,raw:true,bookVBA:false});let t=wb.SheetNames.join(' | ')+'\n';wb.SheetNames.slice(0,6).forEach(sn=>{const a=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:'',raw:true});t+=a.slice(0,40).map(r=>r.join(' ')).join('\n')+'\n'});return sniffText(t)}catch(e){return {module:'',error:String(e.message||e)}}}
  /* ── Outlook .msg (a CFB container; SheetJS reads it) → subject, sender, date, attachments (inline signature images left out) ── */
  const u16=b=>{if(!b||!b.length)return '';let s='';for(let i=0;i+1<b.length;i+=2)s+=String.fromCharCode(b[i]|(b[i+1]<<8));return s.replace(/\0+$/,'')};
  const rd32=(b,o)=>(b[o]|(b[o+1]<<8)|(b[o+2]<<16)|(b[o+3]<<24))>>>0;
  function parseMsg(XLSX,u8){const c=XLSX.CFB.read(u8,{type:'array'});const get=p=>{const e=XLSX.CFB.find(c,p);return e&&e.content&&e.content.length?new Uint8Array(e.content):null};
    const out={subject:u16(get('/__substg1.0_0037001F')),from:u16(get('/__substg1.0_0C1A001F'))||u16(get('/__substg1.0_0042001F')),date:'',attachments:[],text:''};
    /* 2026-12-16 信件內文（客戶開發郵件要存「客戶要求、往來內容」） */try{out.text=u16(get('/__substg1.0_1000001F'))||(()=>{const b=get('/__substg1.0_1000001E');return b?new TextDecoder('windows-1252').decode(b).replace(/\0+$/,''):''})()}catch(_){}
    const rawBody=get('/__substg1.0_1000001F');
    if(rawBody&&rawBody[0]===60&&rawBody[1]!==0)out.text=mailText(new TextDecoder().decode(rawBody)).slice(0,120000);
    else if(/^\s*</.test(out.text))out.text=mailText(out.text);
    if(!out.text){const h=get('/__substg1.0_10130102');if(h)out.text=mailText(new TextDecoder().decode(h)).slice(0,120000);}
    const props=get('/__properties_version1.0');if(props)for(let o=32;o+16<=props.length;o+=16){const tag=rd32(props,o);if(tag===0x00390040||tag===0x0E060040){const ft=rd32(props,o+12)*4294967296+rd32(props,o+8);const d=new Date(ft/1e4-11644473600000);if(!isNaN(d)&&(!out.date||tag===0x00390040))out.date=d.toISOString()}}
    const dirs=[...new Set(c.FullPaths.map(p=>{const m=p.match(/^(?:Root Entry\/)?(__attach_version1\.0_#[0-9A-Fa-f]{8})\//);return m?m[1]:''}).filter(Boolean))].sort();
    dirs.forEach(dn=>{const r='/'+dn+'/';const name=u16(get(r+'__substg1.0_3707001F'))||u16(get(r+'__substg1.0_3704001F'))||u16(get(r+'__substg1.0_3001001F'));const data=get(r+'__substg1.0_37010102');
      const mime=u16(get(r+'__substg1.0_370E001F')),cid=u16(get(r+'__substg1.0_3712001F'));if(!data||!name)return;   // embedded messages (method 5) carry no 37010102 → not offered
      const inline=!!cid&&/^image\//i.test(mime||'')&&/^image\d{3}\./i.test(name);out.attachments.push({name,data,mime,inline})});
    return out}
  /* ── .eml (MIME) → subject, from, date, attachments ── */
  const latin1=u8=>{let s='';for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));return s};
  const utf8=u8=>{try{return new TextDecoder('utf-8').decode(u8)}catch(_){return latin1(u8)}};
  const b64bytes=s=>{const bin=(typeof atob==='function'?atob:(x=>Buffer.from(x,'base64').toString('latin1')))(String(s).replace(/[^A-Za-z0-9+/=]/g,''));const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u};
  const qpbytes=s=>{s=String(s).replace(/=\r?\n/g,'');const out=[];for(let i=0;i<s.length;i++){if(s[i]==='='&&/^[0-9A-F]{2}$/i.test(s.substr(i+1,2))){out.push(parseInt(s.substr(i+1,2),16));i+=2}else out.push(s.charCodeAt(i)&255)}return new Uint8Array(out)};
  function decodeWords(v){return String(v||'').replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=\s*/g,(m,cs,enc,txt)=>{const by=/b/i.test(enc)?b64bytes(txt):qpbytes(txt.replace(/_/g,' '));try{return new TextDecoder(cs).decode(by)}catch(_){return latin1(by)}})}
  function headers(block){const H={};String(block).replace(/\r?\n[ \t]+/g,' ').split(/\r?\n/).forEach(l=>{const i=l.indexOf(':');if(i>0){const k=l.slice(0,i).trim().toLowerCase();if(!(k in H))H[k]=l.slice(i+1).trim()}});return H}
  const param=(h,p)=>{const m=String(h||'').match(new RegExp(p+'\\*=([^;]+)','i'));if(m){const v=m[1].trim().replace(/^"|"$/g,'');const mm=v.match(/^([^']*)'[^']*'(.*)$/);if(mm){try{return decodeURIComponent(mm[2])}catch(_){return mm[2]}}return v}
    const m2=String(h||'').match(new RegExp(p+'="([^"]*)"','i'))||String(h||'').match(new RegExp(p+'=([^;\\s]+)','i'));return m2?decodeWords(m2[1]):''};
  function parseEml(u8){const raw=latin1(u8);const out={subject:'',from:'',date:'',attachments:[],text:''};
    const walk=(part,depth)=>{const i=part.search(/\r?\n\r?\n/);const H=headers(i<0?part:part.slice(0,i));const body=i<0?'':part.slice(i).replace(/^\r?\n\r?\n/,'');if(depth===0){out.subject=decodeWords(H.subject||'');out.from=decodeWords(H.from||'');const d=Date.parse(H.date||'');if(!isNaN(d))out.date=new Date(d).toISOString()}
      const ct=H['content-type']||'text/plain';const bd=param(ct,'boundary');
      if(/^multipart\//i.test(ct)&&bd&&depth<6){body.split('--'+bd).slice(1).forEach(p=>{if(/^--/.test(p))return;walk(p.replace(/^\r?\n/,'').replace(/\r?\n$/,''),depth+1)});return}
      const cd=H['content-disposition']||'';const name=param(cd,'filename')||param(ct,'name');if(!name){if(/^text\/plain/i.test(ct)&&!out.text){const enc0=(H['content-transfer-encoding']||'').toLowerCase();const by=enc0==='base64'?b64bytes(body):enc0==='quoted-printable'?qpbytes(body):Uint8Array.from(body,c=>c.charCodeAt(0)&255);try{out.text=new TextDecoder(param(ct,'charset')||'utf-8').decode(by)}catch(_){out.text=latin1(by)}}return}
      const enc=(H['content-transfer-encoding']||'').toLowerCase();const data=enc==='base64'?b64bytes(body):enc==='quoted-printable'?qpbytes(body):Uint8Array.from(body,c=>c.charCodeAt(0)&255);
      const inline=/^inline/i.test(cd)&&!!H['content-id']&&/^image\//i.test(ct);out.attachments.push({name,data,mime:ct.split(';')[0].trim(),inline})};
    walk(raw,0);return out}
  /* ── zip → entries (folders, __MACOSX, desktop junk dropped) ── */
  /* zip names arrive as the raw bytes; UTF-8 names (Windows / macOS zips with Chinese or Khmer names) are decoded, others kept as they are */
  const zipName=s=>{if(!/[\u0080-\u00ff]/.test(s)||/[^\u0000-\u00ff]/.test(s))return s;try{return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(s,ch=>ch.charCodeAt(0)))}catch(_){return s}};
  function parseZip(XLSX,u8){const c=XLSX.CFB.read(u8,{type:'array'});const out=[];c.FileIndex.forEach((f,i)=>{const p=zipName(String(c.FullPaths[i]||'').replace(/^Root Entry\//,''));if(f.type!==2||!f.content||!f.content.length)return;if(/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)|\u0001Sh33tJ5/i.test(p))return;out.push({name:p.split('/').pop(),path:p,data:new Uint8Array(f.content)})});return out}
  async function sha256(u8){const s=g.crypto&&g.crypto.subtle;if(!s)throw new Error('no WebCrypto');const h=await s.digest('SHA-256',u8);return Array.from(new Uint8Array(h)).map(b=>b.toString(16).padStart(2,'0')).join('')}
  const DEV_MAIL=/new\s*opportunit|new\s*develop|development|\bproto\b|proto\s*sample|new\s*style|sample\s*request|counter\s*sample|開發|打樣/i;
  function mailText(s){return String(s||'').replace(/<head\b[\s\S]*?<\/head>/gi,' ').replace(/<(?:style|script)\b[^>]*>[\s\S]*?<\/(?:style|script)>/gi,' ').replace(/<!--[^]*?-->/g,' ').replace(/<\/?(?:br|p|div|tr)\b[^>]*>/gi,'\n').replace(/<[^>]{0,700}>/g,' ').replace(/&(?:nbsp|#160|#xA0);/gi,' ').replace(/&amp;/gi,'&').replace(/\0/g,'').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();}
  function isDevelopmentMail(m){
    const subject=String(m?.subject||'').replace(/^\s*(?:(?:re|fw|fwd)\s*:\s*)+/i,''), body=String(m?.text||'').slice(0,6000);
    if(/\b(?:work activities|activity report|weekly update|status update|progress report)\b/i.test(subject)&&/department|sample|marker|development/i.test(subject))return false;
    if(/\b(?:no\s+(?:new\s+)?(?:styles? development|development|styles?)|(?:not|haven.t|have not|has not)\s+(?:yet\s+)?received\s+(?:any\s+)?new\s+(?:style|develop))/i.test(body))return false;
    return /new\s*(?:opportunit|develop|style)|\bproto\b|sample\s*request|counter\s*sample|新款開發|開發樣|打樣需求/i.test(subject)||(/\bdevelopment\b/i.test(subject)&&/\b(?:working on a new|request(?:ing)? a new|please develop|please make a sample|new development for)\b/i.test(body));
  }
  function sampleSpecMeta(pages,name){
    const stem=String(name||'').replace(/\.pdf$/i,'').trim().toUpperCase();if(!/^(?=[A-Z0-9-]*[A-Z])(?=[A-Z0-9-]*\d)[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(stem)||stem.length>48)return null;
    const text=(pages||[]).join(' ').replace(/\s+/g,' ').trim();
    if(!/\bConstruction Details\b/i.test(text)||!(/(?:Yards per dozen|Qty\s*\/\s*Unit|Size Range)/i.test(text)))return null;
    const re=new RegExp('(?:^|[^A-Z0-9-])('+stem+'(?:-LOGO)?)(?![A-Z0-9-])\\s+Construction Details','i');
    const match=text.slice(0,700).match(re);if(!match)return null;
    const date=text.match(/Date Folder Modified\s*:?\s*(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})/i);
    const month=date?['january','february','march','april','may','june','july','august','september','october','november','december'].indexOf(date[2].toLowerCase())+1:0;
    const mm=x=>String(x).padStart(2,'0');let dt=date&&month?date[3]+'-'+mm(month)+'-'+mm(date[1]):'';
    if(dt&&new Date(dt+'T00:00:00Z').toJSON()?.slice(0,10)!==dt)dt='';
    return {style:match[1].toUpperCase(),date:dt};
  }
  function inboxReviewKind(name){
    const n=normName(name);
    if(!/^(xlsx|xlsm|xls|xlsb|csv|pdf)$/.test(extOf(name)))return '';
    if(/(?:\b(?:purchase\s+orders?|purchase|po)\b.*\bmedicine\b|\bmedicine\b.*\b(?:purchase|orders?)\b|藥品.*採購|採購.*藥品)/i.test(n))return 'medicine';
    if(/(?:追蹤表|追踪表|核對表|(?:tracking|reconciliation)\s*(?:sheet|report)).*(?:照片|圖片|SMV|OBD)|(?:照片|圖片|SMV|OBD|photos?).*(?:追蹤表|追踪表|核對表|(?:tracking|reconciliation)\s*(?:sheet|report))/i.test(n))return 'audit';
    return '';
  }
  function routineSpecCandidate(name,u8,subject){
    return !!(u8?.length>=5&&u8.length<=768*1024&&String.fromCharCode(...u8.subarray(0,5))==='%PDF-'&&/^(?=[A-Z0-9-]*[A-Z])(?=[A-Z0-9-]*\d)[A-Z0-9]+(?:-[A-Z0-9]+)*\.pdf$/i.test(name)&&/work activities.{0,120}product development.{0,100}sample line/i.test(String(subject||'')));
  }
  const pure={inboxReviewKind,routineSpecCandidate,isDevelopmentMail,sampleSpecMeta,DEV_MAIL,MODULES,ROUTES,routeName,learnKey,sniffText,sniffWorkbook,workbookKind,parseMsg,parseEml,parseZip,sha256,extOf,normName};
  if(typeof document==='undefined'){g.VRTSmartImport=Object.assign({version:VERSION},pure);if(typeof module!=='undefined')module.exports=g.VRTSmartImport;return}

  /* ═════════════════════════════════════════ browser part ═════════════════════════════════════════ */
  const L=(zh,en)=>{const I=g.VRTI18n,l=I&&I.lang;if(!l||l==='zh')return zh;if(l==='en')return en;const k=I.translate?I.translate(zh):'';return k?String(k).trim():en};
  const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const kb=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':n>=1024?Math.round(n/1024)+' KB':n+' B';
  const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(_){return null}};
  const mz=m=>{const x=MODULES[m];return x?L(x.zh,x.en):m||'—'};
  const VQ=(()=>{const s=document.querySelector('script[src*="vrt-smart-import-v1.js"]');const m=s&&s.src.match(/[?&]v=([\w.]+)/);return m?'?v='+m[1]:''})();
  const gasUrl=()=>{try{return (g.VRTPlatform&&g.VRTPlatform.getGasUrl&&g.VRTPlatform.getGasUrl())||ls('vrt_portal_gas_url')||''}catch(_){return ''}};
  const who=()=>ls('vrt_user_name')||ls('vrt_operator')||'web';
  async function gas(body,signal){const url=gasUrl();if(!url)throw new Error(L('尚未設定 GAS 網址','GAS URL not set'));const r=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body),redirect:'follow',signal});let d=null;try{d=await r.json()}catch(_){}if(!d)throw new Error('GAS no JSON');if(d.ok===false)throw new Error(d.error||'GAS error');const x=d.data||{};if(x.ok===false)throw new Error(x.error||'error');return x}
  /* ── IndexedDB VRT_SmartImport: handoff (files waiting for their page) + ledger (sha256 → imported where / when) ── */
  const DBN='VRT_SmartImport';let dbp=null;
  function db(){if(dbp)return dbp;dbp=new Promise((res,rej)=>{const q=indexedDB.open(DBN,2);q.onupgradeneeded=()=>{const d=q.result;if(!d.objectStoreNames.contains('handoff'))d.createObjectStore('handoff',{keyPath:'id'});if(!d.objectStoreNames.contains('ledger'))d.createObjectStore('ledger',{keyPath:'hash'});if(!d.objectStoreNames.contains('dirs'))d.createObjectStore('dirs',{keyPath:'id'})};q.onsuccess=()=>{q.result.onversionchange=()=>{try{q.result.close()}catch(_){}dbp=null};res(q.result)};q.onerror=()=>{dbp=null;rej(q.error)}});return dbp}
  /* an IDBRequest from this or another realm (test shims) → its result */
  const isReq=o=>!!o&&typeof o==='object'&&((typeof IDBRequest!=='undefined'&&o instanceof IDBRequest)||('readyState' in o&&'result' in o&&'onsuccess' in o));
  async function tx(store,mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction(store,mode),s=t.objectStore(store);let out;try{out=fn(s)}catch(e){rej(e);return}t.oncomplete=()=>res(isReq(out)?out.result:out);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})}
  const idb={all:store=>tx(store,'readonly',s=>s.getAll()),get:(store,k)=>tx(store,'readonly',s=>s.get(k)),put:(store,v)=>tx(store,'readwrite',s=>s.put(v)),del:(store,k)=>tx(store,'readwrite',s=>s.delete(k))};
  /* ── this page: VRTSmartImport.init({module, feed, input, inputs, commit}) or the page's VRTInbox config ── */
  let REG=null;const HOOKS={};
  function reg(){if(REG)return REG;const I=g.VRTInbox&&g.VRTInbox.cfg;return I&&I.module?{module:I.module,feed:I.feed,feedAll:I.feedAll,input:I.input,commit:I.commit,autoConfirm:I.autoConfirm,next:I.next,multi:I.multi||I.autoDone}:null}
  const pageFile=()=>decodeURIComponent((location.pathname.split('/').pop()||'').toLowerCase());
  function pageModule(){const r=reg();if(r)return r.module;const f=pageFile();const k=Object.keys(MODULES).find(m=>MODULES[m].page.toLowerCase()===f);return k||''}
  const isPortal=()=>/portal_v2\.html$/i.test(location.pathname)||/\/$/.test(location.pathname);
  /* ── XLSX on demand (portal / overview pages do not load it) ── */
  let xp=null;function needX(){if(g.XLSX&&g.XLSX.CFB)return Promise.resolve(g.XLSX);if(xp)return xp;xp=new Promise((res,rej)=>{const s=document.createElement('script');s.src='vendor/xlsx.full.min.js';s.onload=()=>g.XLSX?res(g.XLSX):rej(new Error('XLSX'));s.onerror=()=>{xp=null;rej(new Error(L('Excel 元件載入失敗','Excel reader failed to load')))};document.head.appendChild(s)});return xp}
  /* ── state ── */
  let inboxPanelOpen=false;let rows=[],seq=0,els={},busy=false,inboxRows=[],inboxLoaded=false,lastResult=null,inboxLoading=null,batchProgress='';const inboxErrors=new Map(),expandedInbox=new Set();
  const learned=()=>{try{return JSON.parse(ls('vrt_si_learned')||'{}')}catch(_){return {}}};
  function learn(name,module){const k=learnKey(name);const o=learned();if(module)o[k]=module;else delete o[k];ls('vrt_si_learned',JSON.stringify(o))}
  const uploadOn=()=>ls('vrt_si_upload')!=='0';
  function accepts(m,name){const x=MODULES[m];return !!x&&(' '+x.ext+' ').indexOf(' '+extOf(name)+' ')>=0}
  /* v4.37 照片對照表：Excel 裡有嵌入圖片＋表頭有「照片／Photo／示意圖／រូប」→ 照片匯入（比檔名、記住的選擇都優先） */
  const PHOTO_HEAD=/(PHOTO|PICTURE|IMAGE|示意圖|示意图|照片|圖片|图片|រូប)/i,PHOTO_NAME=/(reference\s*chart|photo|picture|\bpic\b|對照表|对照表|示意|照片|圖片|图片)/i;
  function hasMedia(u8){try{const t=new TextDecoder('latin1').decode(u8.length>4e6?u8.subarray(u8.length-4e6):u8);return /xl\/media\/image\d+\.(png|jpe?g|gif|bmp|emf|webp)/i.test(t)}catch(_){return false}}
  async function photoChart(name,u8){const e=extOf(name);if(!/^(xlsx|xlsm)$/.test(e)||!u8||!hasMedia(u8))return false;if(PHOTO_NAME.test(normName(name)))return true;
    try{const X=await needX();const wb=X.read(u8,{type:'array',sheetRows:12,bookVBA:false});const sn=wb.SheetNames[0];const a=X.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:'',raw:true});return PHOTO_HEAD.test(a.slice(0,12).map(r=>r.join(' ')).join(' '))}catch(_){return false}}
  /* v4.40（Paul 11/20 機修日報加了「រូបភាព Photo 照片」欄）：資料照常進原本的模組，同一份 Excel 裡的照片另外放到各項目的標準照 */
  async function photoColumn(name,u8){const e=extOf(name);if(!/^(xlsx|xlsm)$/.test(e)||!u8||!hasMedia(u8))return false;
    try{const X=await needX();const wb=X.read(u8,{type:'array',sheetRows:15,bookVBA:false});return wb.SheetNames.some(sn=>{const a=X.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:'',raw:true});return a.slice(0,15).some(r=>r.some(v=>/^(?:.*\b(photo|picture|image)\b.*|.*(照片|圖片|图片|示意圖|示意图|រូបភាព).*)$/i.test(String(v))&&String(v).length<60))})}catch(_){return false}}
  function photoBtn(files){if(!files.length)return;let b=document.getElementById('vrtSiPhBtn');if(b)b.remove();b=document.createElement('button');b.id='vrtSiPhBtn';b.type='button';
    b.style.cssText='position:fixed;left:12px;bottom:70px;z-index:99980;border:0;border-radius:12px;background:#4f46e5;color:#fff;font:700 13px/1.3 system-ui,"Noto Sans TC",sans-serif;padding:11px 14px;box-shadow:0 6px 18px rgba(79,70,229,.4);cursor:pointer;max-width:280px;text-align:left';
    b.innerHTML='📷 '+esc(L('這份 Excel 裡還有照片 → 放到各項目的標準照','This Excel also has photos → add as standard photos'))+'<br><small style="font-weight:400;opacity:.85">'+esc(L('資料匯入後再按也可以','you can do this after the data import'))+'</small>';
    b.onclick=async()=>{b.remove();try{if(fullItems())await openPhotos(files);else{const batch='b'+Date.now().toString(36);let i=0;for(const f of files){const u8=new Uint8Array(await f.arrayBuffer());await idb.put('handoff',{id:batch+'_p'+(i++),batch,module:'photos',name:f.name,type:f.type||'',lastModified:f.lastModified||Date.now(),data:u8,hash:await sha256(u8),kids:[],from:pageFile(),createdAt:new Date().toISOString()})}
      chip('📷 '+esc(L('到入口頁核對照片（入口頁有全部的零件、款式、機台清單可以對）…','opening the hub to match the photos…')));setTimeout(()=>{(g.top||g).location.href=MODULES.photos.page+VQ+'#smartimport'},700)}}catch(e){msg('❌ '+e.message)}};document.body.appendChild(b)}
  function fullItems(){try{if(g.VRTPhotoItems&&g.VRTPhotoItems.full)return true;return !!(g.parent&&g.parent!==g&&g.parent.VRTPhotoItems&&g.parent.VRTPhotoItems.full)}catch(_){return false}}
  let specPdfLoader;
  async function specTextOnce(pdf,u8){
    const task=pdf.getDocument({data:u8.slice(),isEvalSupported:false,disableFontFace:true,stopAtErrors:true});
    let timer;try{return await Promise.race([(async()=>{const doc=await task.promise;if(!doc.numPages||doc.numPages>4)return [];
      const page=await doc.getPage(1),items=(await page.getTextContent()).items;
      const ordered=items.filter(x=>x.str&&x.transform).sort((a,b)=>Math.abs(a.transform[5]-b.transform[5])<2?a.transform[4]-b.transform[4]:b.transform[5]-a.transform[5]);
      return [items.map(x=>x.str||'').join(' '),ordered.map(x=>x.str||'').join(' ')];})(),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('PDF read timeout')),12500))]);}
    finally{clearTimeout(timer);let gc;try{await Promise.race([task.destroy().catch(()=>{}),new Promise(r=>gc=setTimeout(r,1000))]);}finally{clearTimeout(gc);}}
  }
  async function inspectSampleSpec(name,u8,retry=true){
    if(!u8||u8.length>768*1024||u8.length<5||String.fromCharCode(...u8.subarray(0,5))!=='%PDF-'||!/[a-z]/i.test(name)||!/\d/.test(name))return null;
    if(!g.pdfjsLib){if(!specPdfLoader)specPdfLoader=loadJs('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js').catch(e=>{specPdfLoader=null;throw e;});await specPdfLoader;}
    const pdf=g.pdfjsLib;if(!pdf)return null;
    pdf.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    let pages;try{pages=await specTextOnce(pdf,u8);}catch(e){if(!retry)throw e;pages=await specTextOnce(pdf,u8);}
    for(const page of pages){const sp=sampleSpecMeta([page],name);if(sp)return sp;}return null;
  }
  pure.inspectSampleSpec=inspectSampleSpec;
  async function classify(name,u8,ctx){ctx=ctx||{};const e=extOf(name),named=routeName(name);
    const review=inboxReviewKind(name);if(review)return {module:'',review,reason:reviewLabel(review)};
    if(['yearlyorder','fabricarrival','reportref'].includes(named)&&accepts(named,name))return {module:named,reason:L('專用報表類型','Dedicated report type')};
    if(e==='docx'&&u8&&!named){try{const X=await needX(),z=X.CFB.read(u8,{type:'array'}),f=z.FileIndex.find((x,i)=>/word\/document\.xml$/.test(z.FullPaths[i]||''));const t=f?new TextDecoder().decode(f.content).replace(/<[^>]+>/g,' ').slice(0,6000):'';if(/管理前言|Executive view|產能效率|排單現況|縮組|停工方案|CAPACITY|LOADING|SHUTDOWN|CONSOLIDATION/i.test(t))return {module:'reportref',reason:L('Word 內容是生產報告','Word content is a production report')}}catch(_){}}
    if(/^(jpe?g|png|webp|heic|heif|gif|bmp)$/.test(e))return {module:'photos',reason:L('圖片檔：先核對物品編號及類別','Image file: match item code and category')};
    if(named==='sample'&&accepts('sample',name))return {module:'sample',reason:L('樣品原始報表檔名','Sample report name')};
    if(e==='json'&&u8){try{const v=JSON.parse(new TextDecoder().decode(u8));if(v.format==='VRT sample source staging v1')return {module:'sample',reason:L('樣品歷史資料包','Sample history package')}}catch(_){}}
    // A dedicated material photo chart must never be treated as a stock movement workbook.
    // Keep mixed stock + photo spreadsheets on their normal business route.
    if(/^(xlsx|xlsm|xls|pdf)$/.test(e)&&(/\bphoto\s*only\b|\b(?:accessor(?:y|ies)|acessor(?:y|ies)|accessary|fabric|trim)\s+(?:pics?|pictures?|photos?)\b|\b(?:pics?|pictures?|photos?)\s+(?:accessor(?:y|ies)|acessor(?:y|ies)|fabric|trim)\b|(?:輔料|布料)(?:照片|圖片|對照表)/i.test(normName(name)))&&!/(?:stock|movement|receipt|issue|進出|庫存)/i.test(normName(name)))return {module:'photos',reason:L('材料專用照片表：使用照片匯入，不變更庫存','Material photo chart: photo import only')};
    if(/^(xlsx|xlsm|xls|xlsb|csv)$/.test(e)&&u8){try{const X=await needX();const k=workbookKind(X,u8);if(k&&accepts(k,name)&&(!named||named===k||named==='sample'))return {module:k,reason:L('實際報表結構','Actual workbook structure')};}catch(_){}}
    if(named==='photos')return {module:'photos',reason:L('照片對照表：匯入前逐一核對料號與照片','Photo chart: verify item codes and images before import')};
    if(named==='fabricstock'&&accepts(named,name)&&/fabric\s*(?:in\s*(?:and|&|\/)\s*out|movement)|布料進出庫|布倉進出庫/i.test(normName(name)))return {module:named,reason:L('布料進出庫報表','Fabric movement report')};
    if(await photoChart(name,u8))return {module:'photos',reason:L('Excel 裡有照片＋照片欄','photos inside the Excel')};
    /* v4.41（Paul 11/20 布倉的 Picture fabric1.pdf）：PDF 照片對照表（檔名有 Picture／Photo／照片／對照表…）→ 照片對照表 */
    if(e==='pdf'&&PHOTO_NAME.test(normName(name)))return {module:'photos',reason:L('PDF 照片對照表（檔名）','photo chart PDF (file name)')};
    if(e==='pdf'&&!named&&/^[A-Z0-9-]+\.pdf$/i.test(name)&&/\d/.test(name)){try{const sp=await inspectSampleSpec(name,u8,!routineSpecCandidate(name,u8,ctx.subject));if(sp)return {module:'sample',reason:L('款式工藝規格 PDF（不改 BOM）','Style construction PDF (no BOM changes)')+' · '+sp.style};}catch(_){}if(routineSpecCandidate(name,u8,ctx.subject))return {module:'sample',reason:L('樣品週報內的款式 PDF；存入前核對內頁款號','Sample activity PDF; verify the style before saving')};}
    /* v4.39 照片檔名就是編號（TCF0001.jpg、OL-0212.jpg、6095KC.png）→ 放到那個編號的標準照 */
    if(/^(jpe?g|png|webp|heic|heif)$/.test(e)){const stem=normName(name).replace(/\s*\(\d+\)$/,'').replace(/[_ ](\d{1,2})$/,'').replace(/\s+/g,'');if(stem&&!/^(img|dsc|dscn|pxl|mvimg|screenshot|photo|image|whatsapp|vid|telegram|signal|line|wechat|mmexport|\d{8})/i.test(stem)&&!/\d{6,}/.test(stem)&&/^(?:[A-Z]{1,6}-?\d{2,}[A-Z0-9\-.]*|(?=[A-Z0-9\-.]*[A-Z])\d[A-Z0-9\-.]{2,24})$/i.test(stem))return {module:'photos',reason:L('照片檔名＝編號 ','photo named by code ')+stem}}const lk=learned()[learnKey(name)];if(lk&&MODULES[lk]&&accepts(lk,name)&&(!named||named===lk))return {module:lk,reason:L('記住的選擇（相容類型）','remembered (compatible type)')};
    let m=routeName(name);if(m&&accepts(m,name))return {module:m,reason:L('檔名','file name')};
    if(ctx.subject){m=routeName(ctx.subject+'.'+e);if(m&&accepts(m,name)&&m!=='sample')return {module:m,reason:L('信件主旨','mail subject')}}
    if(/^(xlsx|xlsm|xls|xlsb|csv)$/.test(e)&&u8){try{const X=await needX();const s=sniffWorkbook(X,u8);if(s.module&&accepts(s.module,name))return {module:s.module,reason:L('表頭','sheet headers')};if(s.close)return {module:'',reason:L('表頭像 ','headers look like ')+s.close.map(mz).join(' / '),guess:s.close}}catch(_){}}
    if(ctx.module&&accepts(ctx.module,name))return {module:ctx.module,reason:L('群組收件分類','inbox route')};
    return {module:'',reason:/^(jpe?g|png|heic|heif|webp)$/.test(e)?L('照片：請選模組','photo: pick the module'):L('判斷不出來：請選模組','not recognised: pick the module')}}
  function reviewLabel(k){return k==='medicine'?L('藥品採購 · 非 PROD 資料','Medicine purchasing · not a PROD import'):L('核對追蹤表 · 不覆寫主檔','Reconciliation file · does not overwrite master data');}
  function addRow(r){r.id='r'+(++seq);r.include=r.include!==false;rows.push(r);return r}
  /* expand one dropped file into rows (mails and zips opened) */
  async function ingest(file,from){const name=file.name||'file';const e=extOf(name);const u8=new Uint8Array(await file.arrayBuffer());const hash=await sha256(u8);
    const base={name,size:u8.length,u8,hash,type:file.type||'',lastModified:file.lastModified||Date.now(),from:from||null};
    if(e==='zip'){let ents=[];try{ents=parseZip(await needX(),u8)}catch(err){addRow(Object.assign(base,{module:'',reason:L('zip 打不開：','zip not readable: ')+err.message,status:'bad',include:false}));return}
      for(const z of ents){const f=new File([z.data],z.name,{lastModified:base.lastModified});await ingest(f,Object.assign({},from||{},{parent:name,parentKind:'zip'}))}if(!ents.length)addRow(Object.assign(base,{module:'',reason:L('zip 是空的','empty zip'),status:'bad',include:false}));return}
    if(e==='msg'||e==='eml'){let M=null;try{M=e==='msg'?parseMsg(await needX(),u8):parseEml(u8)}catch(err){M=null}
      if(M){const atts=M.attachments.filter(a=>!a.inline);const subj=M.subject||'';let kids=[];
        for(const a of atts){const h=await sha256(a.data);const c=await classify(a.name,a.data,{subject:subj});kids.push({name:a.name,size:a.data.length,u8:a.data,hash:h,module:c.module,reason:c.reason,guess:c.guess,review:c.review,type:a.mime||''})}
        /* 2026-12-16 客戶開發郵件（New Opportunity／Development／Proto…）：整封信交給樣品頁建「開發樣」紀錄（內文＝客戶要求與往來、照片掛在該筆）；Excel 附件（例如裁剪計畫）照原本規則分到各自模組 */
        if(isDevelopmentMail(M)&&accepts('sample',name)){addRow(Object.assign({},base,{module:'sample',reason:L('客戶開發郵件（內文＋照片）→ 💡 開發樣','Development mail (text + photos) → 💡 Development'),subject:subj,mailDate:M.date,mailFrom:M.from}));kids=kids.filter(k=>!/^image\//i.test(k.type||'')&&!/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(k.name));if(!kids.length)return;kids.forEach(k=>addRow(Object.assign({},k,{lastModified:base.lastModified,from:{parent:name,parentKind:e,subject:subj,date:M.date}})));return}
        const mods=[...new Set(kids.map(k=>k.module))];const subjM=routeName(subj+'.'+e);const whole=kids.length&&mods.length===1&&mods[0]&&MODULES[mods[0]].msgWhole&&accepts(mods[0],name);
        if(whole||(!kids.length&&subjM&&MODULES[subjM].msgWhole)){const m=whole?mods[0]:subjM;addRow(Object.assign(base,{module:m,reason:L('整封信（','whole mail (')+kids.length+L(' 個附件）',' attachments)'),subject:subj,mailDate:M.date,mailFrom:M.from,kids:kids.map(k=>({name:k.name,hash:k.hash,size:k.size}))}));return}
        if(!kids.length&&subjM==='reportref'&&M.text){const tb=new TextEncoder().encode((subj?subj+'\n\n':'')+M.text),th=await sha256(tb);addRow(Object.assign({},base,{name:(subj||name).replace(/[\\/:*?"<>|]+/g,' ').slice(0,120)+'.txt',u8:tb,size:tb.length,hash:th,type:'text/plain',module:'reportref',reason:L('信件內文是生產報告','mail body is a production report'),subject:subj,mailDate:M.date,from:{parent:name,parentKind:e,subject:subj,date:M.date}}));return}
        if(!kids.length){addRow(Object.assign(base,{module:subjM||'',reason:L('信裡沒有附件','no attachments in this mail'),subject:subj,status:subjM?'':'bad',include:!!subjM}));return}
        kids.forEach(k=>addRow(Object.assign({},k,{lastModified:base.lastModified,from:{parent:name,parentKind:e,subject:subj,date:M.date}})));return}
    }
    const c=await classify(name,u8,from||{});const ph=c.module&&c.module!=='photos'&&c.module!=='sample'?await photoColumn(name,u8):false;addRow(Object.assign(base,{module:c.module,reason:c.reason+(ph?L('（另有照片欄）',' (+ photo column)'):''),guess:c.guess,review:c.review,alsoPhotos:ph}))}
  /* ledger: local first, then the GAS inbox ledger (files the bots collected count too) */
  async function check(){const hs=[...new Set(rows.flatMap(r=>[r.hash].concat((r.kids||[]).map(k=>k.hash))))];const loc={};for(const h of hs){try{const x=await idb.get('ledger',h);if(x)loc[h]=x}catch(_){}}
    let remote={};if(gasUrl()&&hs.length){try{const d=await gas({action:'inboxLedger',hashes:hs});remote=d.found||{}}catch(_){remote={}}}
    const seenH={};rows.forEach(r=>{if(r.status==='bad')return;if(r.review){r.module='';r.status='review';r.include=false;return}if(r.module==='photos'&&!accepts('photos',r.name)){r.status='type';r.include=false;r.note=L('不支援此照片表格式：請保留圖片轉為 XLSX 或匯出原圖，不可只轉數據','Unsupported photo workbook format: convert to XLSX retaining images or extract original images');return}if(r.module==='photos'){/* v4.38 照片對照表可重複匯入（同一張照片本來就不會重複存），不標「已匯入過」 */if(seenH[r.hash]){r.status='dup';r.include=false;return}seenH[r.hash]=1;r.status='new';r.include=true;return}const own=[r.hash].concat((r.kids||[]).map(k=>k.hash));
      if(seenH[r.hash]){r.status='dup';r.include=false;r.note=L('同一個檔這次已經有了','same file already in this drop');return}seenH[r.hash]=1;
      const l=own.map(h=>loc[h]).find(v=>v&&(r.module!=='sample'||v.module==='sample')),x=own.map(h=>remote[h]).find(v=>v&&r.module!=='sample');
      if(l&&l.status==='queued'){r.status='queued';r.include=false;r.note=L('已交給 ','already handed to ')+mz(l.module)+L('，等著匯入（上面「前往匯入」）',', waiting (Go and import above)');return}
      /* 2026-12-01 Paul：首頁智慧匯入顯示「已匯入」但頁面沒有資料 → 只「交給頁面」還沒按確認存入的不算已匯入，這次再匯一次 */
      if(l&&l.status==='handed'){r.note=L('上次交給 ','last time handed to ')+mz(l.module)+L(' 但沒有確認存入 → 這次再匯入',' but never confirmed → importing again');}
      else if(l&&l.status!=='dropped'&&!(r.module==='sample'&&/sample[ _-]*loading[ _-]*plan/i.test(r.name))){r.status='seen';r.include=false;r.note=L('已匯入過','imported before')+' · '+String(l.at||'').slice(0,16).replace('T',' ')+' · '+mz(l.module);return}
      if(x&&x.status==='done'){r.status='seen';r.include=false;r.note=L('已匯入過（雲端紀錄）','imported before (cloud record)')+' · '+String(x.doneAt||x.receivedAt||'').slice(0,16).replace('T',' ')+' · '+mz(x.module)+(x.source?' · '+x.source:'');return}
      if(x&&x.status==='pending'){r.status='inbox';if(!r.inboxRootId||String(r.inboxRootId)!==String(x.id))r.inboxId=r.inboxId||x.id;r.note=L('群組／Email 已收到、還沒匯入','collected by the bot, not imported yet');if(!r.module&&x.module&&MODULES[x.module]&&accepts(x.module,r.name))r.module=x.module}
      if(!r.module){r.include=false;r.status=r.status||'ask'}else if(!accepts(r.module,r.name)){if(/^(pdf|jpe?g|png|webp|heic|heif)$/.test(extOf(r.name))&&MODULES.photos){r.status='type';r.include=false;r.note=mz(r.module)+L(' 不收這種檔；照片表請選「📷 照片對照表」',' does not take this file type; for photos pick 📷 Photo chart')}else{r.status='type';r.include=false;r.note=mz(r.module)+L(' 不收這種檔',' does not take this file type')}}else if(!r.status)r.status='new'});}
  /* ── UI ── */
  const css=`#vrtSiBtn{position:fixed;right:178px;top:2px;z-index:9991;border:0;border-radius:4px;background:#ea580c;color:#fff;font:700 11.5px/1 system-ui,-apple-system,"Segoe UI","Noto Sans TC",sans-serif;padding:4px 9px;cursor:pointer;box-shadow:0 2px 8px rgba(234,88,12,.35);display:flex;gap:5px;align-items:center}
  #vrtSiBtn:hover{background:#c2410c}#vrtSiBtn .n{background:#fff;color:#c2410c;border-radius:999px;padding:1px 6px;font-size:10px;display:none}#vrtSiBtn .n.on{display:inline}
  #vrtSiMask{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:99990;display:none;align-items:flex-start;justify-content:center;padding:4vh 12px;overflow:auto}#vrtSiMask.open{display:flex}
  #vrtSiBox{width:min(980px,100%);background:#fff;color:#0f172a;border-radius:14px;box-shadow:0 24px 70px rgba(0,0,0,.35);font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans TC","Noto Sans Khmer",sans-serif;overflow:hidden}
  #vrtSiBox .hd{display:flex;align-items:center;gap:10px;padding:12px 16px;background:#fff7ed;border-bottom:1px solid #fed7aa}#vrtSiBox .hd b{font-size:16px}#vrtSiBox .hd small{display:block;color:#9a3412;font-size:11px}#vrtSiBox .hd .x{margin-left:auto;border:0;background:none;font-size:24px;color:#94a3b8;cursor:pointer}
  #vrtSiBox .bd{padding:12px 16px}#vrtSiDrop{border:2px dashed #fdba74;border-radius:12px;background:#fffbf5;padding:22px 14px;text-align:center;cursor:pointer}#vrtSiDrop.drag{background:#ffedd5;border-color:#ea580c}#vrtSiDrop .big{font-size:15px;font-weight:700;color:#9a3412}#vrtSiDrop .sm{font-size:11.5px;color:#7c2d12;margin-top:4px}
  #vrtSiBox .bt{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:10px}#vrtSiBox button.b{border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:9px;padding:8px 13px;font-weight:700;font-size:12.5px;cursor:pointer}#vrtSiBox button.p{background:#ea580c;border-color:#ea580c;color:#fff}#vrtSiBox button.g{background:#0e7490;border-color:#0e7490;color:#fff}#vrtSiBox button:disabled{opacity:.45;cursor:not-allowed}
  #vrtSiBox table{width:100%;border-collapse:collapse;margin-top:10px;font-size:12px}#vrtSiBox th{background:#f8fafc;color:#64748b;font-size:10.5px;text-align:left;padding:6px 7px;border-bottom:2px solid #e2e8f0}#vrtSiBox td{padding:6px 7px;border-bottom:1px solid #f1f5f9;vertical-align:top}
  #vrtSiBox .nm{font-weight:600;word-break:break-all}#vrtSiBox .sub{font-size:10.5px;color:#64748b}#vrtSiBox select{border:1px solid #cbd5e1;border-radius:6px;padding:4px 6px;font-size:12px;max-width:190px}
  #vrtSiBox .tag{display:inline-block;border-radius:999px;padding:1px 8px;font-size:10.5px;font-weight:700;white-space:nowrap}.si-new{background:#dcfce7;color:#166534}.si-seen{background:#e5e7eb;color:#374151}.si-inbox{background:#cffafe;color:#155e75}.si-ask{background:#fef3c7;color:#92400e}.si-bad,.si-type{background:#fee2e2;color:#991b1b}.si-dup{background:#f1f5f9;color:#64748b}
  #vrtSiBox .ft{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 16px;border-top:1px solid #e2e8f0;background:#f8fafc}#vrtSiBox .ft .msg{flex:1;min-width:200px;font-size:12px;color:#334155}
  #vrtSiBox .sec{margin-top:14px;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px}#vrtSiBox .sec h4{margin:0 0 6px;font-size:12.5px;color:#155e75;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  #vrtSiBox .res{margin-top:10px;border:1px solid #bbf7d0;background:#f0fdf4;border-radius:10px;padding:10px 12px}#vrtSiBox .res .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:4px 0}
  #vrtSiChip{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99980;display:none;align-items:center;gap:8px;flex-wrap:wrap;max-width:calc(100vw - 24px);background:#1f2937;color:#fff;border-radius:12px;padding:8px 10px 8px 14px;box-shadow:0 10px 30px rgba(0,0,0,.35);font:600 12.5px/1.4 system-ui,-apple-system,"Segoe UI","Noto Sans TC","Noto Sans Khmer",sans-serif}
  #vrtSiChip.on{display:flex}#vrtSiChip button,#vrtSiBox button,#vrtSiBox select,#vrtSiBox input{font-family:inherit;letter-spacing:normal;text-transform:none}#vrtSiChip .t{flex:1;min-width:180px}#vrtSiChip button.b{border:1px solid #475569;background:#334155;color:#fff;border-radius:8px;padding:6px 10px;font-weight:700;font-size:12px;cursor:pointer}#vrtSiChip button.p{background:#ea580c;border-color:#ea580c}#vrtSiChip button.g{background:#0e7490;border-color:#0e7490}#vrtSiChip .x{border:0;background:none;color:#94a3b8;font-size:20px;cursor:pointer;padding:0 4px}
  @media(max-width:700px){#vrtSiBtn{right:auto;left:6px;top:2px}#vrtSiMask{padding:0}#vrtSiBox{border-radius:0;min-height:100vh}#vrtSiBox table thead{display:none}#vrtSiBox table tr{display:block;border-bottom:1px solid #e2e8f0;padding:6px 0}#vrtSiBox table td{display:block;border:0;padding:2px 4px}#vrtSiBox select{max-width:100%;width:100%}}`;
  function ui(){if(els.box)return;if(!document.getElementById('vrtSiCss')){const st=document.createElement('style');st.id='vrtSiCss';st.textContent=css;document.head.appendChild(st)}
    const b=document.createElement('button');b.id='vrtSiBtn';b.type='button';b.setAttribute('data-no-i18n','');b.title=L('智慧匯入：Excel／msg／PDF／照片／zip 丟進來，自動判斷模組','Smart import: drop Excel / msg / PDF / photo / zip, the module is detected');b.innerHTML='⇧ '+esc(L('智慧匯入','Smart import'))+' <span class="n" id="vrtSiN">0</span>';b.onclick=()=>open();document.body.appendChild(b);els.btn=b;/* v4.44：頁中頁（BOM 裡的 Costing Sheet）外層已經有一顆就不再重複顯示 */try{if(window.parent!==window&&window.parent.document.getElementById('vrtSiBtn'))b.style.display='none'}catch(_){}
    const m=document.createElement('div');m.id='vrtSiMask';m.setAttribute('data-no-i18n','');m.innerHTML='<div id="vrtSiBox" role="dialog" aria-modal="true"><div class="hd"><span style="font-size:22px">⇧</span><div><b>'+esc(L('智慧匯入','Smart import'))+'</b><small>'+esc(L('Excel／CSV、Outlook 信（.msg／.eml）、PDF、照片、zip 都丟這裡 · 自動判斷模組 · 已匯入過的自動略過','Excel / CSV, Outlook mail (.msg / .eml), PDF, photos, zip · module detected · already imported = skipped'))+'</small></div><button class="x" type="button" data-act="close">&times;</button></div>'+
      '<div class="bd"><div id="vrtSiDrop"><div class="big">📂 '+esc(L('把檔案拖到這裡，或點這裡選檔','Drop files here, or tap to choose'))+'</div><div class="sm">'+esc(L('可以一次很多檔；信件與 zip 會自動打開取附件','many files at once; mails and zips are opened for their attachments'))+'</div></div>'+
      '<div class="bt"><button class="b" type="button" data-act="pick">📂 '+esc(L('選檔案','Choose files'))+'</button><button class="b" type="button" data-act="cam">📷 '+esc(L('拍照','Take photo'))+'</button><button class="b" type="button" data-act="campaper">📝 '+esc(L('拍紙本表單','Photo of a paper form'))+'</button><button class="b" type="button" data-act="inbox">☁ '+esc(L('雲端收件匣','Cloud inbox'))+' <span id="vrtSiInN"></span></button>'+(FS_OK?'<button class="b" type="button" data-act="scan">📁 '+esc(L('掃描資料夾','Scan folder'))+'</button>':'')+'</div>'+(FS_OK?'<div id="vrtSiDirs" class="sm" style="margin:6px 0 0;font-size:11.5px;color:#475569;display:flex;gap:8px;align-items:center;flex-wrap:wrap"></div>':'')+
      '<input type="file" id="vrtSiFile" multiple hidden><input type="file" id="vrtSiCam" accept="image/*" capture="environment" hidden><input type="file" id="vrtSiCamP" accept="image/*" capture="environment" hidden>'+
      '<div id="vrtSiPend"></div><div id="vrtSiList"></div><div id="vrtSiInbox"></div><div id="vrtSiRes"></div></div>'+
      '<div class="ft"><label style="font-size:11.5px;color:#475569;display:flex;gap:5px;align-items:center"><input type="checkbox" id="vrtSiUp"> '+esc(L('同時存一份到雲端收件匣（備份、換電腦也知道已匯入）','also keep a copy in the cloud inbox (backup; other devices know it was imported)'))+'</label><span class="msg" id="vrtSiMsg"></span><button class="b" type="button" data-act="clear">'+esc(L('清空','Clear'))+'</button><button class="b p" type="button" data-act="go" id="vrtSiGo" disabled>⇧ '+esc(L('開始匯入','Import'))+'</button></div></div>';
    document.body.appendChild(m);els.mask=m;els.box=m.querySelector('#vrtSiBox');const $=id=>m.querySelector('#'+id);Object.assign(els,{dirs:$('vrtSiDirs'),drop:$('vrtSiDrop'),file:$('vrtSiFile'),cam:$('vrtSiCam'),camP:$('vrtSiCamP'),list:$('vrtSiList'),inbox:$('vrtSiInbox'),res:$('vrtSiRes'),pend:$('vrtSiPend'),msg:$('vrtSiMsg'),go:$('vrtSiGo'),up:$('vrtSiUp'),inN:$('vrtSiInN'),n:document.getElementById('vrtSiN')});
    els.up.checked=uploadOn();els.up.onchange=()=>ls('vrt_si_upload',els.up.checked?'1':'0');
    m.addEventListener('click',e=>{if(e.target===m){close();return}const t=e.target.closest('[data-act]');if(!t)return;const a=t.dataset.act;
      if(a==='close')close();else if(a==='pick')els.file.click();else if(a==='cam')els.cam.click();else if(a==='campaper')els.camP.click();else if(a==='go')go();else if(a==='clear'){rows=[];lastResult=null;batchProgress='';paint();paintInbox(true)}else if(a==='inbox')loadInbox(true);else if(a==='scan')scanFolders({manual:true});else if(a==='adddir')addFolder();else if(a==='rmdir')removeFolder(t.dataset.id);
      else if(a==='inadd')addInbox(t.dataset.id);else if(a==='inall')addInbox('*');else if(a==='indl'){const r=rows.find(x=>x.id===t.dataset.id);if(r?.u8){const u=URL.createObjectURL(new Blob([r.u8],{type:'application/octet-stream'})),a=document.createElement('a');a.href=u;a.download=r.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),20000);}}else if(a==='nav')location.href=t.dataset.href;else if(a==='tg')summary();else if(a==='ap')approve(t.dataset.m);else if(a==='recv')receive(true);else if(a==='drophand')dropHandoff(t.dataset.m);else if(a==='rm'){rows=rows.filter(r=>r.id!==t.dataset.id);paint();paintInbox(true)}});
    m.addEventListener('change',e=>{const t=e.target;if(t.dataset&&t.dataset.act==='mod'){const r=rows.find(x=>x.id===t.dataset.id);if(r&&!r.review){r.module=t.value;r.reason=L('手動','chosen');learn(r.name,t.value);r.status=r.status==='seen'?'seen':(t.value?(accepts(t.value,r.name)?(r.status==='inbox'?'inbox':'new'):'type'):'ask');r.include=r.status==='new'||r.status==='inbox';r.note=r.status==='type'?mz(r.module)+L(' 不收這種檔',' does not take this file type'):r.note;paint()}}
      else if(t.dataset&&t.dataset.act==='inc'){const r=rows.find(x=>x.id===t.dataset.id);if(r){r.include=t.checked;paint()}}});
    els.file.onchange=()=>{const f=[...els.file.files];els.file.value='';add(f)};els.cam.onchange=()=>{const f=[...els.cam.files];els.cam.value='';add(f)};els.camP.onchange=async()=>{const f=[...els.camP.files];els.camP.value='';const n0=rows.length;await add(f);rows.slice(n0).forEach(r=>{if(accepts('paper',r.name)&&!['seen','dup','bad'].includes(r.status)){r.module='paper';r.reason=L('紙本表單照片','paper form photo');r.status='new';r.include=true;r.note=''}});paint()};
    els.drop.onclick=()=>els.file.click();['dragenter','dragover'].forEach(k=>els.drop.addEventListener(k,e=>{e.preventDefault();els.drop.classList.add('drag')}));['dragleave','drop'].forEach(k=>els.drop.addEventListener(k,e=>{e.preventDefault();els.drop.classList.remove('drag')}));els.drop.addEventListener('drop',e=>add([...(e.dataTransfer&&e.dataTransfer.files||[])]));
    if(!keyOn){keyOn=true;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&els.mask&&els.mask.classList.contains('open'))close()})}}
  /* the window is data-no-i18n (its text comes from L), so rebuild it once the Khmer dictionary has arrived or the language is switched */
  let keyOn=false;function relabel(){if(!els.box)return;const wasOpen=els.mask.classList.contains('open');const chipEl=els.chip;try{els.btn.remove();els.mask.remove()}catch(_){}for(const k of Object.keys(els))delete els[k];if(chipEl)els.chip=chipEl;ui();paintPending();if(wasOpen)open()}
  function open(){ui();els.mask.classList.add('open');paint();paintPending();paintDirs();if(!inboxLoaded)loadInbox(false)}
  function close(){if(els.mask)els.mask.classList.remove('open')}
  function msg(t){if(els.msg)els.msg.textContent=t||''}
  async function add(files){if(!files.length)return;if(busy)return;busy=true;lastResult=null;msg('⏳ '+L('讀取 ','reading ')+files.length+L(' 個檔…',' file(s)…'));
    try{for(const f of files){try{await ingest(f)}catch(err){addRow({name:f.name,size:f.size||0,hash:'x'+(++seq),module:'',status:'bad',include:false,reason:String(err.message||err)})}}await check()}finally{busy=false}paint();msg('')}
  function plan(){const sel=rows.filter(r=>r.include&&r.module&&r.status!=='seen'&&r.status!=='dup'&&r.status!=='bad'&&r.status!=='type');const by={};sel.forEach(r=>(by[r.module]=by[r.module]||[]).push(r));return {sel,by}}
  const STAT={queued:['si-ask','等著匯入','waiting'],review:['si-ask','不匯入正式資料','Not a production writer'],new:['si-new','新檔','new'],seen:['si-seen','已匯入過','imported before'],inbox:['si-inbox','群組已收到','collected'],ask:['si-ask','請選模組','pick module'],bad:['si-bad','打不開','unreadable'],type:['si-type','模組不收','wrong type'],dup:['si-dup','重複','duplicate']};
  function paint(){ui();const opts=m=>'<option value="">— '+esc(L('選模組','module'))+' —</option>'+Object.keys(MODULES).map(k=>'<option value="'+k+'"'+(k===m?' selected':'')+'>'+esc(mz(k))+'</option>').join('');
    els.list.innerHTML=rows.length?'<table><thead><tr><th style="width:26px"></th><th>'+esc(L('檔案','File'))+'</th><th>'+esc(L('匯入到','Goes to'))+'</th><th style="min-width:96px">'+esc(L('判斷依據','Because'))+'</th><th style="min-width:110px">'+esc(L('狀態','Status'))+'</th><th></th></tr></thead><tbody>'+rows.map(r=>{const s=STAT[r.status]||STAT.new;
      return '<tr><td><input type="checkbox" data-act="inc" data-id="'+r.id+'"'+(r.include?' checked':'')+(['bad','dup','seen','review','type','ask','queued'].includes(r.status)?' disabled':'')+'></td><td><div class="nm">'+esc(r.name)+'</div><div class="sub">'+kb(r.size||0)+(r.from&&r.from.parent?' · '+esc(L('來自 ','from '))+esc(r.from.parent):'')+(r.subject||r.from&&r.from.subject?' · 「'+esc((r.subject||r.from.subject).slice(0,70))+'」':'')+(r.kids&&r.kids.length?' · '+esc(r.kids.map(k=>k.name).join('、')):'')+'</div></td>'+
        '<td>'+(r.review?'<button class="b" type="button" data-act="indl" data-id="'+r.id+'">'+esc(L('下載原檔','Download original'))+'</button>':'<select data-act="mod" data-id="'+r.id+'">'+opts(r.module)+'</select>')+'</td><td class="sub">'+esc(r.reason||'')+'</td><td><span class="tag '+s[0]+'">'+esc(L(s[1],s[2]))+'</span>'+(r.note?'<div class="sub">'+esc(r.note)+'</div>':'')+'</td><td><button class="b" type="button" data-act="rm" data-id="'+r.id+'" title="'+esc(L('移除','remove'))+'" style="padding:2px 8px">✕</button></td></tr>'}).join('')+'</tbody></table>':'';
    const P=plan();const skip=rows.length-P.sel.length;els.go.disabled=!P.sel.length||busy;els.go.textContent='⇧ '+(P.sel.length?L('開始匯入已勾選 ','Import selected ')+P.sel.length:L('開始匯入','Import'));
    if(rows.length)msg(P.sel.length?P.sel.length+L(' 檔要匯入 → ',' file(s) → ')+Object.keys(P.by).map(m=>mz(m)+' '+P.by[m].length).join('、')+(skip?' · '+L('略過 ','skipped ')+skip:''):L('沒有要匯入的檔（都已匯入過、重複或還沒選模組）','nothing to import (imported before, duplicates or no module chosen)'));
    if(lastResult)paintResult()}
  /* ── the bots' inbox (Telegram groups / e-mail), all modules ── */
  function stagedInboxIds(){return new Set([...expandedInbox,...rows.flatMap(r=>[r.inboxId,r.inboxRootId]).filter(Boolean).map(String)])}
  function inboxHint(r){
    const review=inboxReviewKind(r.fileName);if(review)return reviewLabel(review);
    const m=routeName(r.fileName)||r.module;
    if(MODULES[m]&&accepts(m,r.fileName))return mz(m);
    return L('加到預覽後判讀內容','Content checked after staging');
  }
  function paintInbox(verbose){
    ui();const staged=stagedInboxIds(),available=inboxRows.filter(r=>!staged.has(String(r.id)));
    els.inN.textContent=available.length?'('+available.length+')':'';
    if(!inboxPanelOpen){els.inbox.innerHTML='';return}
    const body=inboxRows.map(r=>{const ready=staged.has(String(r.id)),err=inboxErrors.get(String(r.id)),expanded=expandedInbox.has(String(r.id));
      return '<tr><td><div class="nm">'+esc(r.fileName)+'</div><div class="sub">'+esc(String(r.receivedAt||'').replace('T',' '))+' · '+esc(r.group||'')+(err?' · '+esc(err):'')+'</div></td><td class="sub">'+esc(inboxHint(r))+'</td><td>'+(ready?esc(expanded?L('已拆附件；原信仍待核對','Split into attachments; source remains pending'):L('已加入上方預覽','In preview')):'<button class="b" type="button" data-act="inadd" data-id="'+esc(r.id)+'"'+(busy?' disabled':'')+'>＋ '+esc(L(err?'重試':'加入',err?'Retry':'Add'))+'</button>')+'</td></tr>';
    }).join('');
    els.inbox.innerHTML='<div class="sec"><h4>☁ '+esc(L('群組／Email 收件匣','Group / email inbox'))+' · '+esc(L('待處理 ','Pending '))+inboxRows.length+' · '+esc(L('可加入預覽 ','Available to stage '))+available.length+
      (available.length?' <button class="b g" type="button" data-act="inall"'+(busy?' disabled':'')+'>＋ '+esc(L('全部加入並分類','Stage and classify all'))+'</button>':'')+
      '</h4><div class="sub" aria-live="polite">'+esc(batchProgress||L('整批分類後，在下方按一次「開始匯入」交給各模組確認。未分類或非生產檔不寫入。','Stage all, then click Import once to send eligible files to their module previews. Unclassified and non-production files are not written.'))+'</div>'+
      (body?'<table><tbody>'+body+'</tbody></table>':'<div class="sub">'+esc(L('目前沒有','nothing pending'))+'</div>')+'</div>';
  }
  async function loadInbox(verbose){
    ui();
    const reveal=()=>{if(verbose&&els.inbox?.scrollIntoView)els.inbox.scrollIntoView({block:'nearest'});};
    const status=(message,retry=false)=>{if(!inboxPanelOpen||!els.inbox)return;els.inbox.innerHTML='<div class="sec" role="status">'+esc(message)+(retry?' <button class="b" type="button" data-act="inbox">'+esc(L('重試','Retry'))+'</button>':'')+'</div>';reveal();};
    if(verbose){inboxPanelOpen=true;status(L('正在讀取雲端收件匣…','Loading cloud inbox…'));}
    if(!gasUrl()){status(L('尚未設定 GAS 網址','GAS URL not set'));return;}
    if(!inboxLoading)inboxLoading=(async()=>{const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);try{const d=await gas({action:'inboxList',status:'pending',limit:150},ctrl.signal);inboxRows=(d.rows||[]).filter(r=>r.driveId&&r.module!=='archive'/* 12/26：雲端分流設成「只存檔」的檔不列、不匯入 */);inboxLoaded=true;}finally{clearTimeout(timer)}})().finally(()=>{inboxLoading=null});
    try{await inboxLoading;paintInbox(verbose);reveal()}catch(e){status(e?.name==='AbortError'?L('收件匣讀取逾時，請重試','Inbox read timed out. Please retry.'):L('收件匣讀取失敗：','Could not read inbox: ')+(e?.message||e),true);}
  }
  async function readInboxAttachment(r){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),30000);
    try{const d=await gas({action:'inboxFile',id:r.id},ctrl.signal);
      if(typeof d.base64!=='string'||!d.base64.trim())throw Error(L('未讀到原檔','Original unavailable'));
      if(d.base64.length>36*1048576)throw Error(L('檔案太大，請分開處理','File too large; process separately'));
      const u8=b64bytes(d.base64);if(!u8.length)throw Error(L('檔案是空的','Empty file'));
      return new File([u8],d.fileName||r.fileName,{type:d.mime||r.mime||''});
    }finally{clearTimeout(timer)}
  }
  async function addInbox(id){
    const staged=stagedInboxIds(),list=inboxRows.filter(r=>!staged.has(String(r.id))&&(id==='*'||String(r.id)===String(id)));
    if(!list.length||busy)return;busy=true;lastResult=null;let stagedNow=0,failed=0;
    const progress=i=>{batchProgress=L('讀取並分類 ','Reading and classifying ')+i+'/'+list.length;paintInbox(true)};
    try{progress(0);for(let i=0;i<list.length;i+=3){
      const group=list.slice(i,i+3);const fetched=await Promise.allSettled(group.map(readInboxAttachment));
      for(let j=0;j<group.length;j++){const r=group[j],k=String(r.id),start=rows.length;try{
        if(fetched[j].status==='rejected')throw fetched[j].reason;
        const route=MODULES[r.module]&&accepts(r.module,r.fileName)?r.module:'';
        await ingest(fetched[j].value,{module:route,group:r.group});
        const added=rows.slice(start);if(!added.length||added.every(x=>x.status==='bad')){rows.splice(start);throw Error(L('原檔無法解析','Original could not be parsed'));}
        for(const x of added){if(added.length===1)x.inboxId=r.id;else x.inboxRootId=r.id;}
        inboxErrors.delete(k);stagedNow++;
      }catch(e){failed++;inboxErrors.set(k,e?.message||L('讀取失敗','Read failed'));}progress(i+j+1);}
    }await check();
    rows.forEach(x=>{if((x.inboxId||x.inboxRootId)&&x.status==='new')x.status='inbox'});
    }finally{busy=false;batchProgress=L('已加入 ','Staged ')+stagedNow+'/'+list.length+(failed?' · '+L('讀取失敗 ','Read failures ')+failed:'')+' · '+L('可匯入 ','Ready ')+plan().sel.length+' · '+L('待判定／非生產／重複 ','On hold / non-production / duplicate ')+(rows.length-plan().sel.length);paint();paintInbox(true);}
  }
  /* ── import: this page now, the others through the handoff store ── */
  /* 紙本表單：先核對並轉成 Excel，該列改交給目標頁（照片的指紋留著，下次同一張照片會顯示已匯入過） */
  async function paperFirst(){const pp=rows.filter(r=>r.include&&r.module==='paper'&&!['seen','dup','bad','type'].includes(r.status));if(!pp.length||busy)return;busy=true;
    try{if(!g.VRTPaperForms)await loadJs('vrt-paper-forms-v1.js?v=20261216');for(const r of pp){let led=null;try{led=await idb.get('ledger',r.hash)}catch(_){}if(led&&led.paper&&!g.confirm(L('這張照片 '+String(led.at||'').slice(0,16).replace('T',' ')+' 已轉過紙本表單並交給 '+mz(led.module)+'。要再做一次嗎？（再做一次，該頁會用自己的重複檢查）','This photo was already converted on '+String(led.at||'').slice(0,16).replace('T',' ')+' and handed to '+mz(led.module)+'. Do it again? (the page runs its own duplicate check)'))){r.include=false;r.status='seen';r.note=L('已轉過紙本表單','already converted');continue}msg('📝 '+r.name);let out=[];try{out=await g.VRTPaperForms.review(toFile(r))}catch(e){msg('❌ '+r.name+'：'+e.message);r.include=false;continue}
      if(!out.length){r.include=false;r.note=L('沒有存任何列（已略過）','no rows saved (skipped)');continue}
      const extra=out.slice(1).map((o,i)=>Object.assign({},r,{id:r.id+'p'+(i+1),hash:r.hash+'#'+(i+1),kids:[]},{name:o.name,u8:o.u8,size:o.u8.length,type:o.type,module:o.module,paper:{from:r.name,form:o.form},reason:L('紙本表單 → ','paper form → ')+mz(o.module)}));
      Object.assign(r,{paper:{from:r.name,form:out[0].form},name:out[0].name,u8:out[0].u8,size:out[0].u8.length,type:out[0].type,module:out[0].module,reason:L('紙本表單 → ','paper form → ')+mz(out[0].module)});rows.splice(rows.indexOf(r)+1,0,...extra)}}
    finally{busy=false}}
  async function go(gopt){gopt=gopt||{};await paperFirst();const P=plan();if(!P.sel.length||busy)return;busy=true;els.go.disabled=true;const here=pageModule();const batch='b'+Date.now().toString(36);const result={here:null,away:{},at:new Date().toISOString()};
    try{for(const m of Object.keys(P.by)){let hereDone=false;const list=P.by[m];if(sourceModules.has(m)){await sourceSave(m,list);(result.sources||(result.sources={}))[m]=list.length;continue;}if(['prodplan','custstats','monthship'].includes(m)){try{if(!g.VRTReportSources)await loadJs('vrt-report-source-archive-v1.js?v=20261223.2');for(const r of list)if(/\.(xlsx|xlsb|xlsm|xls)$/i.test(r.name))await g.VRTReportSources.save(m,toFile(r))}catch(e){console.warn('Report source archive not saved; original import still proceeds',e)}}
        if(m==='photos'){let items=!!(g.VRTPhotoItems&&g.VRTPhotoItems.full);try{items=items||!!(g.parent&&g.parent!==g&&g.parent.VRTPhotoItems&&g.parent.VRTPhotoItems.full)}catch(_){}
          /* Excel 照片表：表頭有類別、編號，在這一頁就能匯入；只有「檔名＝編號」的照片而這一頁沒有物品清單 → 交給入口頁（有全部的料號、款號、機台清單可以對） */
          /* v4.40：要有完整清單才對得準（零件、款式、機台用名稱對）→ 入口頁或入口頁裡的子頁面就地匯入；QC 頁（瑕疵清單）也可以；其他頁交給入口頁 */
          if(items||g.VRTPhotoItems){if(!gopt.auto)close();await openPhotos(list.map(toFile));result.photos=list.length;for(const r of list)await record(r,m,'handed');continue}}
        if(m===here&&reg()&&m!=='sample'){if(!gopt.auto)close();const fin=await feedHere(list.map(toFile));hereDone=fin===true;result.here={module:m,n:list.length,saved:hereDone,why:holdWhy};if(fin===false)for(const r of list)await idb.put('handoff',{id:batch+'_'+r.id,batch,module:m,hold:holdWhy||'要在頁面核對',name:r.name,type:r.type||'',lastModified:r.lastModified||Date.now(),data:r.u8,hash:r.hash,kids:(r.kids||[]).map(k=>k.hash),inboxId:r.inboxId||'',from:pageFile(),createdAt:new Date().toISOString()})}
        else{for(const r of list)await idb.put('handoff',{id:batch+'_'+r.id,batch,module:m,confirmed:m==='sample'&&!gopt.auto,alsoPhotos:!!r.alsoPhotos,name:r.name,type:r.type||'',lastModified:r.lastModified||Date.now(),data:r.u8,hash:r.hash,kids:(r.kids||[]).map(k=>k.hash),inboxId:r.inboxId||'',from:pageFile(),subject:r.subject||(r.from&&r.from.subject)||'',createdAt:new Date().toISOString()});result.away[m]=list.length}
        for(const r of list)await record(r,m,m===here&&m!=='sample'?(hereDone?'done':'handed'):'queued')}
      for(const r of P.sel)if(r.inboxRootId)expandedInbox.add(String(r.inboxRootId));
      rows=rows.filter(r=>!P.sel.includes(r));lastResult=result;await paintPending();paint();paintInbox(true);
      {const hp=(P.by[here]||[]).filter(r=>r.alsoPhotos);if(hp.length&&result.here)photoBtn(hp.map(toFile))}
      if(here==='sample'&&result.away.sample&&!gopt.auto){delete result.away.sample;await receive(true,batch);}const aw=Object.keys(result.away);if(result.here)await chipDone(result.here.module,result.here.n,result.here.saved,result.here.why);if(aw.length)setTimeout(()=>runAway(true),50)
    }catch(e){msg('❌ '+e.message)}finally{busy=false;paint()}
    upload(P.sel)}
  /* v4.37 照片對照表：在這一頁直接開「匯入照片對照表」（需要的元件自動載入） */
  function loadJs(src){return new Promise((res,rej)=>{if(document.querySelector('script[src^="'+src.split('?')[0]+'"]')){res();return}const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error(L('元件載入失敗：','failed to load: ')+src));document.head.appendChild(s)})}
  async function openPhotos(files){if(!g.VRTPhotos)await loadJs('vrt-item-photos-v1.js?v=20261228.photo3');if(!g.VRTPhotoImport)await loadJs('vrt-photo-import-v1.js?v=20261228.photo3');
    if(!g.VRTPhotoImport)throw new Error(L('照片匯入元件沒有載入','photo importer not loaded'));g.VRTPhotoImport.open({files,onDone:()=>{try{g.dispatchEvent(new CustomEvent('vrt-photos-imported'))}catch(_){}}})}
  const toFile=r=>new File([r.u8||r.data],r.name,{type:r.type||'',lastModified:r.lastModified||Date.now()});
  async function record(r,m,status){const at=new Date().toISOString();const base={module:m,at,status,name:r.name,page:pageFile(),inboxId:r.inboxId||''};if(r.paper)Object.assign(base,{paper:r.paper.form,photo:r.paper.from});
    await idb.put('ledger',Object.assign({hash:r.hash},base));for(const k of (r.kids||[]))await idb.put('ledger',Object.assign({hash:k.hash||k},base,{name:k.name||r.name,parent:r.name}));
    /* v1.4.1：交給頁面（handed）或排隊給別頁（queued）時，雲端收件匣維持「待匯入」；頁面確認存入（markDone / receive 回傳 true）才標完成 */
    if(status==='done')await inboxConfirm(r.inboxId,m)}
  async function inboxConfirm(id,m){if(!id||!gasUrl()||['sample','photos','yearlyorder','fabricarrival','reportref'].includes(m))return;try{await gas({action:'inboxDone',id,status:'done',by:who(),note:'智慧匯入 smart import → '+m+'（頁面已確認存入 page confirmed）'})}catch(_){}}
  async function upload(list){if(!uploadOn()||!gasUrl())return;for(const r of list){if(r.paper||['sample','yearlyorder','fabricarrival','reportref'].includes(r.module)||r.inboxId||!r.u8||r.u8.length>15*1048576)continue;try{await gas({action:'inboxUpload',fileName:r.name,mime:r.type||'',module:r.module,contentHash:r.hash,alsoHashes:(r.kids||[]).map(k=>k.hash),base64:b64(r.u8),status:r.module==='photos'?'pending':'done',by:who(),note:'智慧匯入 smart import'+(r.from&&r.from.parent?' · '+r.from.parent:'')})}catch(_){}}}
  const b64=u8=>{let s='';for(let i=0;i<u8.length;i+=32768)s+=String.fromCharCode.apply(null,u8.subarray(i,i+32768));return btoa(s)};
  /* page's own importer. feedAll(files) when the page takes several at once; otherwise one file at a time — pages whose importer
     appends / saves (multi) get them back to back, pages with ONE preview at a time get the next file when the page says so (next())
     or when the user taps 「下一檔」 on the chip. commit() once at the end (sewing / cutting: the page's own parse + preview step). */
  async function feedOne(R,f){if(R.feed)return await R.feed(f);const sel=R.inputs?Object.keys(R.inputs).find(k=>k.split(/[\s,]+/).includes(extOf(f.name))):'';const inp=document.querySelector(sel?R.inputs[sel]:R.input);if(!inp)throw new Error(L('本頁找不到檔案欄位','file input not found'));const dt=new DataTransfer();dt.items.add(f);inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}))}
  let holdWhy='',okNote='';
  /* 網路或頁面一時沒好 → 不算有疑問，10 分鐘後自動再試（最多 5 次）；真的有疑問才標 hold 等人看 */
  const TRANSIENT=/Cloud not confirmed|read-back unavailable|Failed to fetch|NetworkError|timeout|timed out|逾時|雲端忙碌|page not ready|頁面沒有準備好|超過 5 分鐘/i;
  function holdMark(x,why){why=String(why||'要在頁面核對');if(TRANSIENT.test(why)&&(x.tries||0)<5)return Object.assign(x,{hold:'',tries:(x.tries||0)+1,retryAt:Date.now()+10*6e4,retryWhy:why});return Object.assign(x,{hold:why,retryAt:0})}
  async function feedHere(files,opt){const R=reg();holdWhy='';okNote='';if(!R)throw new Error(L('本頁沒有匯入器','this page has no importer'));
    /* 代按存入時，頁面若跳出詢問就當作「有疑問」：不替人回答，記下問題 */
    const D=g.VRTDialog,oc=D&&D.confirm,op=D&&D.prompt,asked=[];const rule=autoRule(R);if(D&&rule){D.confirm=async m=>{asked.push(String(m));return false};D.prompt=async m=>{asked.push(String(m));return null}}
    let olog=null;if(R.module==='orders'&&typeof g.log==='function'){olog=g.log;ORD_ERR.length=0;g.log=function(m,t){if(t==='err')ORD_ERR.push(String(m).slice(0,140));return olog.apply(this,arguments)}}
    g.VRT_SI_AUTO=!!rule;let failed=false;
    try{
    if(R.feedAll){const result=await R.feedAll(files,opt);if(R.module==='sample')return result;if(result===false)failed=true}
    else for(let i=0;i<files.length;i++){chip('⏳ '+mz(R.module)+' · '+(i+1)+'／'+files.length+'：'+esc(files[i].name));const res=await feedOne(R,files[i]);if(res===false){failed=true;break}
      if(i<files.length-1&&!R.multi){if(rule){const v=await rule([files[i]]);if(v!==true){holdWhy=typeof v==='string'?v:'';failed=true;break}}else if(R.next)await R.next();else await chipWait(i+1,files.length,files[i+1].name)}}
    if(R.commit&&!failed){await new Promise(r=>setTimeout(r,150));await R.commit()}
    if(asked.length){holdWhy=asked[0].slice(0,160);return false}
    if(failed){holdWhy=holdWhy||L('頁面沒有接受這份檔','the page did not accept this file');chip('⚠ '+esc(holdWhy));return false}
    if(rule){await new Promise(r=>setTimeout(r,400));let ok=false;try{ok=await rule(files.slice(-1))}catch(e){ok='讀取失敗：'+(e&&e.message||e)}
      if(asked.length)ok=asked[0].slice(0,160);
      if(ok!==true){holdWhy=typeof ok==='string'?ok:L('有差異或重複檔，要在頁面上核對','differences or duplicate files');chip('⚠ '+esc(L('還沒存入：','Not saved: ')+holdWhy));return false}return true}
    return null
    }finally{g.VRT_SI_AUTO=false;if(D){if(oc)D.confirm=oc;if(op)D.prompt=op}if(olog)g.log=olog}}
  /* ── v1.5.0（Paul 2026-12-26「不能有匯入但沒按確認，檔案卡在智慧匯入等人按」）──
     每一頁匯入後的「確認存入」由這裡代按：解析乾淨就存，回傳 true；有真正的疑問（數字對不上、少一半以上、認不出）就回傳原因文字，
     檔案留在清單並寫明原因，不會默默消失。只代按「新增／更新／保留舊版」的存法，不代按刪除或取代全部（胚布庫存快照除外，會先留舊版）。 */
  const until=(f,ms)=>new Promise(res=>{const t0=Date.now();const k=()=>{let v=false;try{v=f()}catch(_){}if(v||Date.now()-t0>(ms||60000))return res(v);setTimeout(k,250)};k()});
  const $id=x=>document.getElementById(x);
  const PG=n=>{try{return new Function('return '+n)()}catch(_){return []}};/* 讀頁面自己的變數（本檔也有同名的 pending） */
  const AUTO_RULES={
    prodplan:async()=>{await until(()=>PLAN_PENDING512,30000);const P=PLAN_PENDING512;if(!P||!P.recs.length)return '沒有讀到排單資料';const imp={};P.recs.forEach(r=>imp[r.month]=(imp[r.month]||0)+r.sewingQty);
      const skipQty=(P.skip||[]).reduce((a,x)=>a+(+x.qty||0),0),diffAll=Object.keys(P.srcTotals||{}).reduce((a,m)=>a+(P.srcTotals[m]||0)-(imp[m]||0),0);
      /* 差的件數剛好是原表自己缺日期／缺款號而略過的列 → 照存並告訴他略過幾列；對不起來才停 */
      const bad=Object.keys(P.srcTotals||{}).filter(m=>Math.abs((P.srcTotals[m]||0)-(imp[m]||0))>0.5);if(bad.length&&(diffAll<0||diffAll>skipQty+0.5))return '排單 '+bad.map(m=>m+' 原表 '+Math.round(P.srcTotals[m])+'、讀到 '+Math.round(imp[m]||0)).join('；')+' 件，數字不同';
      if(DATA.records.length&&P.recs.length<DATA.records.length*0.5)return '新檔只有 '+P.recs.length+' 筆，比現有 '+DATA.records.length+' 筆少一半以上';await confirmPlanImport512();if(PLAN_PENDING512)return '沒有存成功';okNote=(P.skip||[]).length?'原表有 '+P.skip.length+' 列資料不全沒有排入（'+Math.round(skipQty).toLocaleString('en-US')+' 件）':'';return true},
    fg:async()=>{if(!pendingRecs.length&&!pendingOrderRef.length)return '沒有讀到成品資料';const st=pendingInStats||{};if(st.priceErr||st.dateErr)return '單價錯誤 '+(st.priceErr||0)+' 筆、日期錯誤 '+(st.dateErr||0)+' 筆';
      if(pendingSumTotal){const q=pendingRecs.filter(r=>!isInbound(r)).reduce((a,r)=>a+num(r.pcs),0);if(Math.round(q)!==Math.round(pendingSumTotal.tot))return '明細 '+Math.round(q)+' 件和 Summary '+Math.round(pendingSumTotal.tot)+' 件不同'}await confirmImport();return pendingRecs.length?'沒有存成功':true},
    qc:async()=>g.QC&&g.QC.autoCommit?await g.QC.autoCommit():'QC 頁面版本太舊，請重新整理',
    cutpack:async()=>g.VRTCutPack&&g.VRTCutPack.autoCommit?await g.VRTCutPack.autoCommit():'裝箱頁面版本太舊，請重新整理',
    spareparts:async()=>g.VRTParts39&&g.VRTParts39.autoCommit?await g.VRTParts39.autoCommit():'零件頁面版本太舊，請重新整理',
    smv:async()=>{await until(()=>PG('pending').length||/找不到|未偵測|無法解讀|❌/.test($id('preview-body').textContent+' '+($id('err')||{textContent:''}).textContent),60000);if(!PG('pending').length)return ($id('preview-body').textContent.trim().slice(0,160))||'沒有讀到 SMV 資料';if(/❌/.test($id('preview-body').textContent))return '有檔案讀不出 SMV 分頁';await confirmImport();return PG('pending').length?'沒有存成功':true},
    bom:async()=>{const I=g.VRTBOMImport39;if(!I)return 'BOM 頁面還沒準備好';const q=I.getQueue();if(!q.length)return 'PDF 或檔案需要在頁面核對';try{await I.commit()}catch(e){return e.message}return true},
    fabricstock:async()=>{const t=$id('msg')?$id('msg').textContent:'';const P=typeof fabricImportPreview43!=='undefined'?fabricImportPreview43:null;if(P){if(P.bad.length)return '布料有 '+P.bad.length+' 筆警告：'+P.bad[0];if(P.diffs.length)return '同一筆但內容不同 '+P.diffs.length+' 筆';await confirmFabricMovementImport43();return fabricImportPreview43?'沒有存成功':true}
      return /未儲存|ERROR|unsupported|未找到|失敗/i.test(t)?t.slice(0,140):true},
    fabricdelivery:async(files)=>{if(files.length!==1||!/\.xlsx?$/i.test(files[0].name)||!/greige/i.test(files[0].name))return '這份胚布／交期檔要在頁面選資料類型再存';if(!await until(()=>$id('impRaw').value.includes(files[0].name),30000))return '讀檔沒有完成';$id('impType').value='greige';reparseRaw();
      if($id('impPrevWrap').style.display==='none'||/⚠/.test($id('impErrs').textContent)||!$id('impPrevTbl').querySelector('tbody tr'))return '胚布庫存有讀不出的列';const n=$id('impPrevTbl').querySelectorAll('tbody tr').length;if((S.greige||[]).length&&n<S.greige.length*0.5)return '新檔只有 '+n+' 列，比現有少一半以上';confirmMerge();return true},
    orders:async()=>{const m=$id('ord-detail-modal');if(typeof PENDING_PO43!=='undefined'&&PENDING_PO43||(m&&m.style.display&&m.style.display!=='none'))return '客戶 PO 要核對數量後再存';const e=ORD_ERR.splice(0);return e.length?e[0]:true},
    shipping:async()=>true,custstats:async()=>true,monthship:async()=>true
  };
  const ORD_ERR=[];
  const autoRule=R=>R&&(R.autoConfirm||AUTO_RULES[R.module]);
  /* wait until a page element is gone (the page's own preview closed) — used by page registrations */
  function waitGone(sel,maxMs){const t0=Date.now();return new Promise(res=>{const tick=()=>{const el=typeof sel==='function'?sel():document.querySelector(sel);if(!el||Date.now()-t0>(maxMs||45*60000))return res(true);setTimeout(tick,300)};setTimeout(tick,300)})}
  /* ── the chip: non-modal status bar while the page's own preview is on screen ── */
  function chip(html,buttons){ui();if(!els.chip){const c=document.createElement('div');c.id='vrtSiChip';c.setAttribute('data-no-i18n','');document.body.appendChild(c);els.chip=c;
      c.addEventListener('click',e=>{const t=e.target.closest('[data-act]');if(!t)return;const a=t.dataset.act;if(a==='x')chipHide();else if(a==='nav')location.href=t.dataset.href;else if(a==='tg'){chipHide();summary()}else if(a==='ap')approve(t.dataset.m);else if(a==='siopen'){chipHide();open()}else if(a==='next'&&els.chipNext){const f=els.chipNext;els.chipNext=null;f()}else if(a==='stop'&&els.chipStop){const f=els.chipStop;els.chipStop=null;f()}})}
    els.chip.innerHTML='<span class="t">⇧ '+html+'</span>'+(buttons||'')+'<button type="button" class="x" data-act="x" title="'+esc(L('關閉','close'))+'">×</button>';els.chip.classList.add('on')}
  function chipHide(){if(els.chip)els.chip.classList.remove('on')}
  function chipWait(i,n,next){return new Promise(res=>{els.chipNext=()=>res(true);els.chipStop=()=>res(false);chip(esc(L('第 ','file '))+i+'／'+n+esc(L(' 檔已交給本頁 — 在頁面上確認後，按「下一檔」',' handed to the page — confirm on the page, then tap Next')),'<button type="button" class="b p" data-act="next">'+esc(L('下一檔 →','Next →'))+' '+esc(next.slice(0,40))+'</button>')})}
  async function chipDone(m,n,saved,why){const all=await pending();const by={};all.forEach(h=>(by[h.module]=by[h.module]||[]).push(h));const H=HOOKS[m]||{};
    chip((saved?'✅ '+esc(mz(m))+' · '+n+esc(L(' 檔已存入',' file(s) saved'))+(okNote?esc('（'+okNote+'）'):''):'⚠ '+esc(mz(m))+' · '+n+esc(L(' 檔還沒存入：',' file(s) not saved yet: ')+(why||L('請在頁面上核對後按確認','check on the page, then confirm')))),(g.VRTTelegram&&g.VRTTelegram.open?'<button type="button" class="b g" data-act="tg">✈️ '+esc(L('發摘要','Send summary'))+'</button>':'')+(H.approve?'<button type="button" class="b p" data-act="ap" data-m="'+m+'">✅ '+esc(H.approveLabel||L('核可','Approve'))+'</button>':'')+
      Object.keys(by).filter(k=>k!==m).map(k=>'<button type="button" class="b" data-act="nav" data-href="'+esc(MODULES[k].page+VQ+'#smartimport')+'">→ '+esc(mz(k))+' '+by[k].length+'</button>').join(''))}
  /* ── handoff: files waiting for another page ── */
  const sourceModules=new Set(['yearlyorder','fabricarrival','reportref']);
  async function pending(){try{const a=await idb.all('handoff');if(!Array.isArray(a))return [];for(const h of a){const m=routeName(h.name);if(sourceModules.has(m)&&accepts(m,h.name)&&h.module!==m){h.module=m;await idb.put('handoff',h);const l=await idb.get('ledger',h.hash);if(l&&l.status==='queued')await idb.put('ledger',{...l,module:m});}}return a;}catch(_){return []}}
  async function sourceSave(m,list){if(!g.VRTReportSources)await loadJs('vrt-report-source-archive-v1.js?v=20261223.2');if(m!=='reportref'||list.some(r=>/\.docx$/i.test(r.name)))await needX();for(const r of list){await g.VRTReportSources.save(m,toFile(r));await record(r,m,'done');}}
  function paintPending(){return paintPending0().catch(e=>{try{console.warn('[smart import]',e&&e.message||e)}catch(_){}})}
  async function paintPending0(){const all=await pending();const by={};all.forEach(h=>(by[h.module]=by[h.module]||[]).push(h));const here=pageModule();const mods=Object.keys(by);
    if(els.n){els.n.textContent=all.length;els.n.title=L('本機已分派、待各模組處理的檔案；不與雲端收件數相加','Files routed on this device; do not add to the cloud inbox count');els.n.classList.toggle('on',all.length>0)}if(!els.pend)return;
    els.pend.innerHTML=mods.length?'<div class="sec" style="border-color:#fdba74;background:#fff7ed"><h4 style="color:#9a3412">⏳ '+esc(L('這台裝置上還沒存入的檔（會自動匯入；有 ⚠ 的要看一下）','Not saved yet on this device (auto import; ⚠ needs a look)'))+'</h4>'+mods.map(m=>'<div class="row" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:3px 0"><b>'+esc(mz(m))+'</b> · '+by[m].length+L(' 檔',' file(s)')+' <span class="sub">'+esc(by[m].map(h=>h.name).join('、').slice(0,140))+'</span>'+(by[m].some(h=>h.hold)?'<span class="sub" style="color:#b45309;font-weight:700">⚠ '+esc(by[m].find(h=>h.hold).hold)+'</span>':'<span class="sub">'+esc(by[m].some(h=>h.retryAt>Date.now())?RETRY_TXT():by[m].every(h=>!AUTO_RULES[h.module]&&!RUN_PAGES.has(h.module))?L('要在那一頁看過再存','review on that page'):L('等自動匯入','auto import soon'))+'</span>')+(m===here?'<button class="b p" type="button" data-act="recv">⇧ '+esc(L('在本頁匯入','Import here'))+'</button>':'<button class="b p" type="button" data-act="nav" data-href="'+esc(MODULES[m].page+VQ+'#smartimport')+'">→ '+esc(L('前往匯入','Go and import'))+'</button>')+'<button class="b" type="button" data-act="drophand" data-m="'+m+'">'+esc(L('不要了','Discard'))+'</button></div>').join('')+'</div>':''}
  async function dropHandoff(m){const all=await pending();for(const h of all.filter(x=>x.module===m)){await idb.del('handoff',h.id);try{const l=await idb.get('ledger',h.hash);if(l&&l.status==='queued')await idb.put('ledger',Object.assign(l,{status:'dropped'}))}catch(_){}}await paintPending()}
  async function pageReady(){const t0=Date.now();while(!reg()&&Date.now()-t0<8000)await new Promise(r=>setTimeout(r,200));try{if(g.VRT_LOCAL_READY)await Promise.race([g.VRT_LOCAL_READY,new Promise(r=>setTimeout(r,15000))])}catch(_){}await new Promise(r=>setTimeout(r,500));return !!reg()}
  async function receive(manual,batch,auto){const here=pageModule();if(!here)return;let mine=(await pending()).filter(h=>h.module===here&&(!batch||h.batch===batch)&&(!auto||!h.hold)).sort((a,b)=>String(a.id).localeCompare(String(b.id)));if(here==='sample'&&!batch){const first=mine.find(h=>h.confirmed===true);if(first)mine=mine.filter(h=>h.batch===first.batch);}if(!mine.length)return;
    const hold=async why=>{for(const h of mine){const x=await idb.get('handoff',h.id);if(x)await idb.put('handoff',holdMark(x,why))}};
    if(sourceModules.has(here)){try{await sourceSave(here,mine);for(const h of mine)await idb.del('handoff',h.id);await paintPending();chip('✓ '+esc(mz(here))+' · '+mine.length+' '+esc(L('原件已保存並回讀，重新整理可查看','originals saved and read back; refresh to view')));return}catch(e){await hold(e.message);chip('❌ '+esc(e.message));return}}
    close();chip('⏳ '+esc(mz(here))+'：'+esc(L('從智慧匯入帶來 ','from smart import: '))+mine.length+esc(L(' 檔，交給本頁…',' file(s), handing over…')));
    if(!await pageReady()){if(auto)await hold(L('頁面沒有準備好，下次打開會再試','page not ready'));chip('❌ '+esc(L('本頁匯入器沒有準備好，請重新整理再按「⇧ 智慧匯入」','the page importer is not ready — reload and open ⇧ Smart import')));return}
    try{const fin=await feedHere(mine.map(h=>new File([h.data],h.name,{type:h.type||'',lastModified:h.lastModified||Date.now()})),{confirmed:here==='sample'&&mine.every(h=>h.confirmed===true)});
      if(here==='sample'){if(fin!==true)await hold((g.VRTSampleHold&&g.VRTSampleHold())||L('樣品有待核對項目','sample needs review'));await paintPending();chip(''+(fin===true?'✓ ':'⚠ ')+esc(fin===true?L('樣品已存入並經雲端回讀確認','Sample saved and verified in cloud'):L('樣品有待核對項目，請看頁面提示','Review the sample import message')));return}if(fin===false)await hold(holdWhy);for(const h of mine){if(fin!==false)await idb.del('handoff',h.id);await idb.put('ledger',{hash:h.hash,module:here,at:new Date().toISOString(),status:fin===true?'done':'handed',name:h.name,page:pageFile(),inboxId:h.inboxId||''});if(fin===true)await inboxConfirm(h.inboxId,here);for(const k of (h.kids||[]))await idb.put('ledger',{hash:k,module:here,at:new Date().toISOString(),status:fin===true?'done':'handed',note:okNote,name:h.name,page:pageFile(),parent:h.name})}
      lastResult={here:{module:here,n:mine.length},away:{},at:new Date().toISOString(),received:true};await paintPending();{const hp=mine.filter(h=>h.alsoPhotos);if(hp.length)photoBtn(hp.map(h=>new File([h.data],h.name,{type:h.type||''})))}await chipDone(here,mine.length,fin===true,holdWhy)}catch(e){await hold(e.message);chip('❌ '+esc(e.message))}}
  /* v1.5.0：分到別頁的檔不用再「前往匯入」。最外層視窗依序在看不到的框架裡打開各頁，用該頁自己的匯入器解析、存入、同步雲端，
     一次一頁（同時只有一個分頁在做）。存不進去的留在清單、寫明原因。超過 3 天沒處理的舊檔不自動匯入，避免舊報表蓋掉新的。 */
  const RUN_MAX_AGE=3*864e5,isTop=(()=>{try{let w=g;while(w.parent!==w){w=w.parent;if(w.VRTSmartImport)return false}return true}catch(_){return true}})(),inRunner=/[?&]siauto=1/.test(location.search||'');let running=false;
  function runnable(h,here){return h&&!h.hold&&!(h.retryAt>Date.now())&&h.module!==here&&h.module!=='photos'&&h.module!=='paper'&&!!MODULES[h.module]&&(AUTO_RULES[h.module]||RUN_PAGES.has(h.module))}
  const RETRY_TXT=()=>L('網路或雲端一時沒回應，10 分鐘後自動再試，不用按','network/cloud not ready — retries automatically in 10 minutes');
  const RUN_PAGES=new Set(['sewing','cutting','cuttingplan','podelivery','ie','sample']);
  async function runAway(shown){if(!isTop||inRunner||running)return;running=true;
    const work=async()=>{const here=pageModule();for(const h of await pending())if(!h.hold&&Date.now()-Date.parse(h.createdAt||0)>RUN_MAX_AGE){const x=await idb.get('handoff',h.id);if(x)await idb.put('handoff',Object.assign(x,{hold:'放了超過 3 天，可能已有更新的檔；要用這份請按「前往匯入」'}))}
      const res=[];for(;;){const q=(await pending()).filter(h=>runnable(h,here));if(!q.length)break;const m=q[0].module,ids=q.filter(h=>h.module===m).map(h=>h.id);
        chip('⏳ '+esc(L('自動匯入中：','Importing: ')+mz(m))+' · '+ids.length+esc(L(' 檔（請先不要關這一頁）',' file(s) — keep this page open')));if(shown&&els.res)els.res.innerHTML='<div class="res">⏳ '+esc(L('自動匯入中：','Importing: ')+mz(m))+' · '+ids.length+'</div>';
        res.push(await runOne(m,ids));await paintPending()}
      return res};
    try{const res=g.navigator&&navigator.locks?await navigator.locks.request('vrt-si-runner',{ifAvailable:true},l=>l?work():null):await work();
      if(res&&res.length){lastResult=null;const ok=res.filter(r=>!r.why),bad=res.filter(r=>r.why);chip((bad.length?'⚠ ':'✅ ')+ok.map(r=>esc(mz(r.m))+' '+r.n+esc(L(' 檔已存入',' saved'))+(r.note?esc('（'+r.note+'）'):'')).concat(bad.map(r=>esc(mz(r.m))+esc(L('：還沒存入，',': not saved, ')+r.why))).join('　'),bad.map(r=>'<button type="button" class="b p" data-act="nav" data-href="'+esc(MODULES[r.m].page+VQ+'#smartimport')+'">→ '+esc(mz(r.m))+'</button>').join(''));
        if(els.res)els.res.innerHTML='<div class="res"><b>'+(bad.length?'⚠ '+esc(L('有檔案需要看一下','Some files need a look')):'✅ '+esc(L('全部存入完成','All saved')))+'</b>'+res.map(r=>'<div class="row">'+(r.why?'⚠ ':'✅ ')+esc(mz(r.m))+' · '+r.n+L(' 檔',' file(s)')+(r.why?' — '+esc(r.why)+' <button class="b p" type="button" data-act="nav" data-href="'+esc(MODULES[r.m].page+VQ+'#smartimport')+'">→ '+esc(L('去處理','Open'))+'</button>':esc(L(' 已存入並同步',' saved and synced'))+(r.note?'（'+esc(r.note)+'）':''))+'</div>').join('')+'</div>';if(shown)msg('')}
    }catch(e){try{console.warn('[smart import] auto run',e)}catch(_){}}finally{running=false;paintPending()}}
  async function runOne(m,ids){const hs=[];for(const id of ids){const h=await idb.get('handoff',id);if(h&&h.hash)hs.push(h.hash)}const f=document.createElement('iframe');f.title='smart import '+m;f.setAttribute('aria-hidden','true');f.tabIndex=-1;f.style.cssText='position:fixed;left:-3000px;top:0;width:1280px;height:900px;border:0;opacity:0;pointer-events:none';
    f.src=MODULES[m].page+(VQ?VQ+'&':'?')+'siauto=1#smartimport';document.body.appendChild(f);const t0=Date.now();let why='',late=false;
    try{for(;;){await new Promise(r=>setTimeout(r,1000));const left=[];for(const id of ids){const h=await idb.get('handoff',id);if(h)left.push(h)}
        const held=left.filter(h=>h.hold||h.retryAt>t0);if(held.length===left.length){why=held.length?(held[0].hold?String(held[0].hold):RETRY_TXT()):'';break}
        if(Date.now()-t0>5*60000){why=L('超過 5 分鐘沒有完成','no result after 5 minutes');for(const h of left)await idb.put('handoff',holdMark(h,why));break}}
      if(!why)late=!await synced(f.contentWindow,m)}
    finally{f.remove()}let note='';if(!why)for(const k of hs){const l=await idb.get('ledger',k);if(l&&l.note)note=l.note}if(late)note=(note?note+'；':'')+L('雲端還在上傳，下次開那一頁會接著送','cloud upload still running; it continues when that page opens');return {m,n:ids.length,why,note}}
  /* 存進本機後，等那一頁把資料送上雲端再關（最多 2 分鐘；沒送完的標記會留著，下次打開該頁自動補送） */
async function synced(w,m){const t0=Date.now(),A=()=>w.VRTProdAutoSync;let ks=[];await new Promise(r=>setTimeout(r,1500));try{ks=A().keys?A().keys():[m]}catch(_){}
    /* 主動排一次同步（代按確認沒有「按鈕點擊」，不能靠點擊偵測），再等到待傳標記清掉 */
    for(const k of ks)try{A().schedule(k,'import',{},600)}catch(_){}
    await new Promise(r=>setTimeout(r,2500));for(;;){let busy=false;for(const k of ks)try{const st=A().state(k);if(st&&(st.busy||st.timer||A().pending(k)))busy=true}catch(_){}if(!busy&&Date.now()-t0>6000)return true;if(Date.now()-t0>120000)return false;await new Promise(r=>setTimeout(r,1000))}}
  /* ── after import: summary / approval ── */
  function paintResult(){const R=lastResult;if(!R||!els.res)return;const here=pageModule();const H=R.here?HOOKS[R.here.module]||{}:{};
    els.res.innerHTML='<div class="res"><b>✓ '+esc(L('完成','Done'))+'</b>'+(R.here?'<div class="row">'+esc(mz(R.here.module))+' · '+R.here.n+L(' 檔已交給本頁（請在頁面上確認匯入）',' file(s) handed to this page (confirm on the page)')+
      (g.VRTTelegram&&g.VRTTelegram.open?' <button class="b g" type="button" data-act="tg">✈️ '+esc(L('發摘要','Send summary'))+'</button>':'')+(H.approve?' <button class="b p" type="button" data-act="ap" data-m="'+R.here.module+'">✅ '+esc(H.approveLabel||L('核可','Approve'))+'</button>':'')+'</div>':'')+
      Object.keys(R.sources||{}).map(m=>'<div class="row">'+esc(mz(m))+' · '+R.sources[m]+L(' 檔已本機保存回讀',' file(s) saved locally and read back')+' <button class="b p" type="button" data-act="nav" data-href="'+esc(MODULES[m].page+VQ)+'">'+esc(L('查看資料','View sources'))+'</button></div>').join('')+Object.keys(R.away).map(m=>'<div class="row">'+esc(mz(m))+' · '+R.away[m]+L(' 檔等著匯入',' file(s) waiting')+' <button class="b p" type="button" data-act="nav" data-href="'+esc(MODULES[m].page+VQ+'#smartimport')+'">→ '+esc(L('前往匯入','Go and import'))+'</button></div>').join('')+'</div>'}
  function summary(){try{close();g.VRTTelegram.open()}catch(e){msg('❌ '+e.message)}}
  async function approve(m){const H=HOOKS[m];if(!H||!H.approve)return;try{close();await H.approve()}catch(e){msg('❌ '+e.message)}}
  /* ── API ── */
  function init(c){REG=Object.assign({},c||{});if(!REG.module)throw new Error('VRTSmartImport.init: module required');return api}
  function hook(m,h){HOOKS[m]=Object.assign(HOOKS[m]||{},h||{});return api}
  /* 頁面按「確認存入」後叫這個，把交給本頁的檔標成真的匯入完成 */
  async function markDone(m){try{for(const h of await idb.all('handoff')||[])if(h&&h.hold&&(!m||h.module===m)){const l=await idb.get('ledger',h.hash);if(l&&l.status==='handed')await idb.del('handoff',h.id)}const all=await idb.all('ledger');for(const l of all||[]){if(l&&l.status==='handed'&&(!m||l.module===m)){await idb.put('ledger',Object.assign(l,{status:'done',doneAt:new Date().toISOString()}));if(l.inboxId&&!l.parent)await inboxConfirm(l.inboxId,l.module)}}}catch(_){}}
  async function markSampleVerified(hashes){const set=new Set(hashes||[]),mine=(await pending()).filter(h=>h.module==='sample'&&set.has(h.hash));for(const h of mine){await idb.put('ledger',{hash:h.hash,module:'sample',status:'done',name:h.name,at:new Date().toISOString(),page:pageFile()});await idb.del('handoff',h.id);if(h.inboxId&&gasUrl()){try{await gas({action:'inboxDone',id:h.inboxId,status:'done',by:who(),note:'Sample cloud read-back verified'})}catch(_){}}}for(const hash of set){const old=await idb.get('ledger',hash);if(!old||old.module==='sample')await idb.put('ledger',{...old,hash,module:'sample',status:'done',at:new Date().toISOString(),page:pageFile()});}await paintPending();}
  const api=Object.assign({version:VERSION,AUTO_RULES,runAway,markSampleVerified,markDone,init,hook,open,close,add,receive,waitGone,chipHide,get rows(){return rows},get reg(){return reg()},pageModule,pending,scanFolders,folders,ledger:()=>idb.all('ledger'),forget:h=>idb.del('ledger',h),learned,learn},pure);
  g.VRTSmartImport=api;

  /* v1.1 (PROD v4.20.1) 📁 掃描資料夾: the browser remembers folders the user picked (File System Access API, Chrome / Edge desktop).
     Scan = files modified in the last N days whose NAME matches a module route (the same table as the group / Email intake), not imported
     before (fingerprint in the local ledger or the GAS inbox ledger) → rows in this window. 「自動」: scan on every page open when the browser
     still allows the folder, and hand the new files straight to their modules (no page change; each module imports when it is opened).
     A name / size / date cache skips files already fingerprinted, so a scan only reads new files. */
  const FS_OK=typeof g.showDirectoryPicker==='function';
  const SCAN_EXT={docx:1,md:1,txt:1,xlsx:1,xls:1,xlsm:1,xlsb:1,csv:1,msg:1,eml:1,pdf:1,zip:1},SCAN_SKIP=/^(_to_delete|node_modules|\.git|\$recycle\.bin|appdata|archive.*|00_reports.*|06_ai.*|versions.*|.*舊版.*|.*重複.*|pst匯入暫存)$/i,
    // working copies / analyses made FROM a report (not the report itself): never picked by a scan
    SCAN_NAME_SKIP=/ac_hra|hra_pay|payroll|nssf|nursing|canteen|attendance|crosscheck|costing\s*sheet|reviewed|provisional|2columns|fixedhdr|unicodehdr|fmt2026|_clean\b|_fixed\b|backup|稽核|分析|對照|整理/i;
  // v1.1.1 (PROD v4.20.2): Chrome refuses Downloads / Desktop / Documents themselves ("contains system files") — only their sub-folders.
  const HINT_DL='選不到？Chrome 不讓網頁讀整個「下載」，請選裡面的子資料夾（例如「下載收件匣」）';
  const scanDays=()=>{const n=Number(ls('vrt_si_scan_days'));return n>0?n:14},scanAuto=()=>ls('vrt_si_scan_auto')==='1';
  function scanCache(){try{return JSON.parse(ls('vrt_si_scan_seen')||'{}')}catch(_){return{}}}
  function scanCacheSave(c){const ks=Object.keys(c);if(ks.length>3000)ks.sort((a,b)=>c[a].t-c[b].t).slice(0,ks.length-3000).forEach(k=>delete c[k]);ls('vrt_si_scan_seen',JSON.stringify(c))}
  async function folders(){try{return (await idb.all('dirs'))||[]}catch(_){return[]}}
  async function paintDirs(){if(!els.dirs)return;const ds=await folders();
    els.dirs.innerHTML='<span>📁 '+esc(L('資料夾','Folders'))+'：</span>'+(ds.length?ds.map(d=>'<span style="background:#f1f5f9;border-radius:6px;padding:2px 6px">'+esc(d.name)+' <a href="javascript:void 0" data-act="rmdir" data-id="'+esc(d.id)+'" style="color:#94a3b8;text-decoration:none">✕</a></span>').join(''):'<i>'+esc(L('還沒設定','none yet'))+'</i>')+
      '<button class="b" type="button" data-act="adddir" style="padding:3px 8px;font-size:11.5px">＋ '+esc(L('加資料夾','Add folder'))+'</button>'+
      '<label style="display:flex;gap:4px;align-items:center"><input type="checkbox" id="vrtSiScanAuto"'+(scanAuto()?' checked':'')+'> '+esc(L('開頁時自動掃描並匯入','auto scan & import on page open'))+'</label>'+
      '<label style="display:flex;gap:4px;align-items:center">'+esc(L('最近','last'))+' <select id="vrtSiScanDays">'+[3,7,14,30,60,120].map(n=>'<option'+(n===scanDays()?' selected':'')+'>'+n+'</option>').join('')+'</select> '+esc(L('天','days'))+'</label>';
    const a=els.dirs.querySelector('#vrtSiScanAuto'),dd=els.dirs.querySelector('#vrtSiScanDays');if(a)a.onchange=()=>{ls('vrt_si_scan_auto',a.checked?'1':'0');if(a.checked)ls('vrt_si_scan_auto_from',String(Date.now()-36e5))};if(dd)dd.onchange=()=>ls('vrt_si_scan_days',dd.value)}
  async function addFolder(){if(!FS_OK)return;let h;try{h=await g.showDirectoryPicker({id:'vrt-smart-import',mode:'read',startIn:'downloads'})}catch(_){msg(L(HINT_DL,'Can\'t pick it? Chrome blocks the whole Downloads folder — choose a sub-folder inside it (e.g. the download inbox folder)'));return}
    const ds=await folders();for(const d of ds){try{if(d.handle&&await d.handle.isSameEntry(h)){msg(L('這個資料夾已經在清單裡','already in the list'));return}}catch(_){}}
    await idb.put('dirs',{id:'d'+Date.now().toString(36),name:h.name,handle:h,addedAt:new Date().toISOString()});await paintDirs();await scanFolders({manual:true})}
  async function removeFolder(id){try{await idb.del('dirs',id)}catch(_){}paintDirs()}
  async function* walk(dir,depth,path){for await(const ent of dir.values()){if(ent.kind==='directory'){if(depth<3&&!SCAN_SKIP.test(ent.name))yield* walk(ent,depth+1,path+ent.name+'/')}else yield{ent,path}}}
  let scanning=false;
  async function scanFolders(o){o=o||{};if(!FS_OK||scanning||busy)return{found:0};const ds=o.dirs||await folders();if(!ds.length){if(o.manual){ui();open();await addFolder()}return{found:0}}
    scanning=true;const autoFrom=Number(ls('vrt_si_scan_auto_from'))||0,since=Math.max(Date.now()-scanDays()*864e5,o.auto?autoFrom:0),cache=scanCache(),picked=[];let looked=0,skippedKnown=0,blocked=0;
    try{if(o.manual)msg('⏳ '+L('掃描資料夾…','scanning folders…'));
      for(const d of ds){const h=d.handle;if(!h)continue;let perm='prompt';try{perm=await h.queryPermission({mode:'read'})}catch(_){}
        if(perm!=='granted'&&o.manual){try{perm=await h.requestPermission({mode:'read'})}catch(_){}}
        if(perm!=='granted'){blocked++;continue}
        for await(const {ent,path} of walk(h,0,d.name+'/')){const e=extOf(ent.name);if(!SCAN_EXT[e])continue;if(SCAN_NAME_SKIP.test(ent.name)||!routeName(ent.name))continue;looked++;
          let f;try{f=await ent.getFile()}catch(_){continue}if(f.lastModified<since||f.size>25*1048576||!f.size)continue;
          const ck=path+ent.name+'|'+f.size+'|'+f.lastModified;if(cache[ck]&&cache[ck].done){skippedKnown++;continue}picked.push({f,ck,path})}}
      picked.sort((a,b)=>b.f.lastModified-a.f.lastModified);const take=picked.slice(0,60);
      if(take.length){busy=true;try{for(const x of take){const n0=rows.length;try{await ingest(x.f,{scan:x.path})}catch(_){}for(const r of rows.slice(n0))r.scanKey=x.ck}await check()}finally{busy=false}}
      // already imported (local or cloud fingerprint) → remember and leave the list; new ones stay
      let seen=0;rows=rows.filter(r=>{if(!r.scanKey)return true;if(r.status==='seen'||r.status==='queued'){cache[r.scanKey]={done:1,t:Date.now()};seen++;return false}return true});scanCacheSave(cache);
      const fresh=rows.filter(r=>r.scanKey&&(r.status==='new'||r.status==='ask'));
      if(o.auto&&fresh.length){const ok=fresh.filter(r=>r.status==='new'&&r.module);rows.forEach(r=>{r.include=ok.includes(r)});if(ok.length){await go({auto:true});const done=ok.filter(r=>!rows.includes(r));for(const r of done)cache[r.scanKey]={done:1,t:Date.now()};scanCacheSave(cache);chip('📁 '+esc(L('資料夾自動匯入：','folder auto import: '))+done.length+esc(L(' 個新檔已交給模組',' new file(s) handed to their modules'))+(fresh.length>ok.length?' · '+(fresh.length-ok.length)+esc(L(' 個要選模組',' need a module')):''),'<button type="button" class="b" data-act="siopen">⇧ '+esc(L('看清單','Open list'))+'</button>')}}
      const txt=L('掃描完成：新檔 ','scan done: new ')+fresh.length+L('｜已匯入過 ',' | imported before ')+(seen+skippedKnown)+(picked.length>60?L('｜還有 ',' | more: ')+(picked.length-60):'')+(blocked?L('｜',' | ')+blocked+L(' 個資料夾要先按「📁 掃描資料夾」允許讀取',' folder(s) need permission (press 📁 Scan folder)'):'');
      if(o.manual||fresh.length)msg(txt);paint();return{found:fresh.length,seen:seen+skippedKnown,blocked}
    }catch(e){msg('❌ '+e.message);return{found:0,error:e.message}}finally{scanning=false}}
  function start(){ui();paintPending();try{const I=g.VRTI18n;if(I&&I.lang&&I.lang!=='zh'&&I.lang!=='en'&&I.load)I.load(I.lang).then(d=>{if(d)relabel()});g.addEventListener('vrt:lang',e=>{const l=e&&e.detail&&e.detail.lang;const I2=g.VRTI18n;if(l&&l!=='zh'&&l!=='en'&&I2&&I2.load)I2.load(l).then(()=>relabel());else relabel()})}catch(_){}const here=pageModule();if(here){pending().then(all=>{const mine=all.filter(h=>h.module===here);if(!mine.length)return;const fresh=mine.some(h=>!h.hold&&Date.now()-Date.parse(h.createdAt||0)<30*60000);if(inRunner||/smartimport/.test(location.hash)||fresh)receive(false,'',inRunner).catch(e=>{try{console.warn('[smart import]',e&&e.message||e)}catch(_){}});else{open()}}).catch(()=>{})}
    if(/#smartimport-open/.test(location.hash))open();
    if(isTop&&!inRunner){setTimeout(()=>runAway(false),here?5000:3000);setInterval(()=>{pending().then(a=>{if(a.some(h=>runnable(h,pageModule())))runAway(false)}).catch(()=>{})},5*60000)}
    if(!inRunner&&FS_OK&&scanAuto())setTimeout(()=>{scanFolders({auto:true}).catch(()=>{})},here?6000:2500)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(start,50));else setTimeout(start,50);
})(typeof window!=='undefined'?window:globalThis);
