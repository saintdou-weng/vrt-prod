/* Extracted unchanged from sewing_v5.html; shared by web and Node. */
function cleanField(val){
  if(val===null||val===undefined) return '';
  return String(val).trim().toUpperCase();
}

function normalizeDate(d){
  if(!d) return '';
  const m=String(d).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if(!m) return String(d);
  return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
}

function dedupAndNorm(all){
  const rawDB=(all||[]).map(r=>({...r,lineNo:normLineNo(r.lineNo||"")}));
  const dedupMap=new Map();
  rawDB.forEach(r=>{
    let k=[normalizeDate(r.date),r.section||"",r.lineNo||"",r.styleNo||"",r.po||"",r.selfKey||"",r.color||"",r.size||"",r.tSrc||""].join("|");
    const operation=String(r.operation||r.process||r.stage||'').trim();if(operation)k+='|operation='+operation;
    r.id='sew_'+sewHash(k);r.date=normalizeDate(r.date);
    if(!dedupMap.has(k)) dedupMap.set(k,r);
    else{
      const ex=dedupMap.get(k);
      dedupMap.set(k,{...ex,workers:Math.max(ex.workers||0,r.workers||0),efficiency:Math.max(ex.efficiency||0,r.efficiency||0),
        producedMinutes:Math.max(ex.producedMinutes||0,r.producedMinutes||0),attendedMinutes:Math.max(ex.attendedMinutes||0,r.attendedMinutes||0),
        target:(ex.target||r.target||0),achievement:(ex.achievement||r.achievement||0),
        issue:(ex.issue||r.issue||undefined),remark:(ex.remark||r.remark||"")});
    }
  });
  const out=[...dedupMap.values()];
  return (typeof reconcileTgtSrc==="function") ? reconcileTgtSrc(out) : out;
}

function sewHash(s){let h=2166136261>>>0;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(36)}

function parseWeeklyReport(wb, fname){
  const ws = wb.Sheets[wb.SheetNames.find(n=>/weekly output report/i.test(n))];
  if(!ws) return null;
  const rows = XLSX.utils.sheet_to_json(ws,{header:1,defval:null,raw:true});

  // Filename is the safest section source because Garment / Apron weekly files share the same sheet layout.
  const fn=String(fname||"").toLowerCase();
  let section=fn.includes("apron")?"Apron":fn.includes("garment")?"Garment":"Sewing";
  if(section==="Sewing"){
    for(let i=0;i<Math.min(8,rows.length);i++){
      const txt=(rows[i]||[]).map(c=>String(c||"").toLowerCase()).join(" ");
      if(txt.includes("apron")){section="Apron";break}
      if(txt.includes("garment")){section="Garment";break}
    }
  }

  // Weekly sheets have used more than one header row; discover the row instead of hard-coding row 4.
  let headerIdx=-1,dateCols={};
  for(let ri=0;ri<Math.min(8,rows.length);ri++){
    const h=rows[ri]||[],tmp={};
    for(let ci=3;ci<Math.min(12,h.length);ci++){
      const v=h[ci]; let dateStr=null;
      if(v instanceof Date || (v&&typeof v==="object"&&v.getTime)){
        const d=v; dateStr=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
      }else if(typeof v==="string"){
        const m=v.match(/(20\d{2})[-\/](\d{1,2})[-\/](\d{1,2})/);
        if(m)dateStr=`${m[1]}-${String(+m[2]).padStart(2,"0")}-${String(+m[3]).padStart(2,"0")}`;
      }
      if(dateStr){
        const dow=new Date(dateStr+"T00:00:00").getDay();
        if(dow!==0&&!isKHHoliday(dateStr))tmp[ci]=dateStr;
      }
    }
    if(Object.keys(tmp).length>=3){headerIdx=ri;dateCols=tmp;break}
  }
  if(headerIdx<0||!Object.keys(dateCols).length)return null;

  const LRE2=/^(LINE|Line)\s+[A-Z]?\d+$/;
  const lineData={}; let cur=null;
  const init=()=>({pcs:0,workers:0,eff:0,producedMinutes:0,attendedMinutes:0});

  for(let i=headerIdx+1;i<rows.length;i++){
    const r=rows[i]||[];
    const c0=String(r[0]||"").trim();
    const c1=String(r[1]||"").trim().toLowerCase().replace(/\s+/g," ");

    if(LRE2.test(c0)){
      cur=normLineNo(c0);
      if(!lineData[cur])lineData[cur]={};
      Object.values(dateCols).forEach(d=>{if(!lineData[cur][d])lineData[cur][d]=init()});
    }
    if(!cur)continue;
    const each=fn=>Object.entries(dateCols).forEach(([ci,date])=>fn(lineData[cur][date],parseFloat(r[ci])));

    if(c1==="total output"){
      each((d,v)=>{if(Number.isFinite(v)&&v>=0)d.pcs=Math.round(v)});
    }else if(c1==="man power"||c1==="manpower"){
      each((d,v)=>{if(Number.isFinite(v)&&v>0)d.workers=Math.round(v*100)/100});
    }else if(c1.includes("daily mins.produced")&&c1.includes("current")){
      each((d,v)=>{if(Number.isFinite(v)&&v>=0)d.producedMinutes=v});
    }else if(c1.includes("daily mins.attended")&&c1.includes("current")){
      each((d,v)=>{if(Number.isFinite(v)&&v>=0)d.attendedMinutes=v});
    }else if(c1.includes("daily eff%")&&c1.includes("current")){
      each((d,v)=>{if(Number.isFinite(v)&&v>0)d.eff=v<=1?Math.round(v*1000)/10:Math.round(v*10)/10});
    }
  }

  const recs=[];
  Object.entries(lineData).forEach(([lineNo,dates])=>{
    Object.entries(dates).forEach(([date,d])=>{
      // Keep staffed zero-output lines: they are part of attended minutes and must stay in the efficiency denominator.
      if(!(d.pcs>0||d.workers>0||d.attendedMinutes>0||d.producedMinutes>0))return;
      const eff=d.attendedMinutes>0?(d.producedMinutes/d.attendedMinutes*100):d.eff;
      recs.push({id:uid(),date,section,lineNo,styleNo:"",
        pieces:d.pcs||0,workers:d.workers||0,efficiency:Math.round((eff||0)*100)/100,cartons:0,
        producedMinutes:d.producedMinutes||0,attendedMinutes:d.attendedMinutes||0,tSrc:"weekly"});
    });
  });
  if(!recs.length)return null;

  const lineDates=[...new Set(recs.map(r=>r.date))].sort();
  const lineNames=[...new Set(recs.map(r=>r.lineNo))];
  return {recs,summary:{
    date:`${lineDates[0]}～${lineDates[lineDates.length-1]}`,
    section,lines:lineNames.length,totalPcs:recs.reduce((s,r)=>s+(r.pieces||0),0),lineNames
  }};
}

function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,5); }

const LRE = /^(LINE|Line)\s+[A-Z]?\d+$/;

function normLineNo(s){
  const m=String(s||"").trim().match(/^(?:LINE|Line)\s+([A-Z]?)(\d+)$/i);
  if(!m) return String(s||"").trim();
  const prefix=m[1].toUpperCase(), num=parseInt(m[2],10);
  // Letter prefix (e.g. G20) → "Line G20"
  if(prefix) return "Line "+prefix+String(num);
  // 純數字線 → 一律 "Line N"（去大寫、去前導零），LINE 01 與 Line 1 合併為同一條
  return "Line "+String(num);
}

const MONTHS = {jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};

function isKHHoliday(dateStr){
  if(!dateStr) return false;
  const md=dateStr.slice(5);
  const FIXED=["01-01","01-07","02-01","03-08","04-14","04-15","04-16","04-17",
    "05-01","05-14","05-19","05-22","06-18","09-24","10-15","10-29","11-09"];
  if(FIXED.includes(md)) return true;
  if(md>="11-04"&&md<="11-08") return true; // Water Festival
  return false;
}

function parseDate(str){
  if(!str) return "";
  const m = String(str).match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if(m) return `${m[1]}-${m[2].padStart(2,"0")}-${m[3].padStart(2,"0")}`;
  return "";
}

function parseReportDateValue(value, requireAsOf){
  if(value instanceof Date && !isNaN(value)){
    return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,"0")}-${String(value.getDate()).padStart(2,"0")}`;
  }
  const s=String(value==null?"":value).replace(/_/g," ").trim();
  if(!s) return "";
  const prefix=requireAsOf?"as\\s+of\\s+":"";
  const m=new RegExp(prefix+"([A-Za-z]{3,})\\s+(\\d{1,2})\\s*[,.-]?\\s*(\\d{4})","i").exec(s);
  if(!m) return "";
  const mo=MONTHS[m[1].toLowerCase().slice(0,3)];
  return mo?`${m[3]}-${String(mo).padStart(2,"0")}-${String(m[2]).padStart(2,"0")}`:"";
}

function parseVRT(wb, fname){
  // Fix: prefer exact "Daily Output", then "Daily Output1", then any daily output variant
  const sheetName = wb.SheetNames.find(n=>n.trim()==="Daily Output") ||
                    wb.SheetNames.find(n=>n.trim()==="Daily Output1") ||
                    wb.SheetNames.find(n=>/^daily output/i.test(n.trim())) ||
                    wb.SheetNames.find(n=>/daily production/i.test(n));
  if(!sheetName) return null;
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,defval:null});
  // Detect Day Shift format (col C header is different)
  const isDayShift = sheetName.toLowerCase().includes('day shift') || sheetName.toLowerCase().includes('a&b');

  // ── date + section ──────────────────────────────────────────────────────
  // Scan only the report header so production-detail dates cannot be mistaken
  // for the report date. Filename is a secondary source and disagreement is
  // blocked instead of silently assigning data to the wrong day.
  let section="Sewing", date="";
  const headerCells=[];
  for(let i=0;i<Math.min(8,rows.length);i++){
    (rows[i]||[]).forEach(cell=>{
      headerCells.push(cell);
      if(typeof cell!=="string") return;
      const cl=cell.toLowerCase();
      // Section detection
      if(cl.includes("apron")&&!cl.includes("summary")&&!cl.includes("total")&&!cl.includes("line")) section="Apron";
      else if(cl.includes("garment")&&!cl.includes("summary")) section="Garment";
    });
  }
  date=headerCells.map(v=>parseReportDateValue(v,true)).find(Boolean)||
       headerCells.map(v=>parseReportDateValue(v,false)).find(Boolean)||"";
  const fileDate=parseReportDateValue(fname,false);
  if(date&&fileDate&&date!==fileDate)
    throw new Error(`報表日期不一致：工作表 ${date}，檔名 ${fileDate}。為避免存錯日期，本檔未匯入`);
  date=date||fileDate;
  if(!date)
    throw new Error("找不到報表日期。為避免資料被錯放到今天，本檔未匯入；請確認工作表標題或檔名包含日期");

  // ── BODY SCAN v5.16: header-driven; supports both legacy and Aug-2026 SMV-Compare layout ──
  // Legacy: C Line / D SelfKey / E PO / F Style / G SMV / ... / P Total / Q Ctn
  // New:    C+D Line / E SelfKey / F PO / G Style / H SMV / ... / Q Total / R Ctn
  // Never hard-code the shifted columns again.
  const hdrRows=Math.min(10,rows.length);
  let mainHdr=-1;
  for(let i=0;i<hdrRows;i++){
    const rr=rows[i]||[];
    const txt=rr.map(x=>String(x==null?"":x).trim().toLowerCase()).join('|');
    if(/current\s*smv/.test(txt) && /style/.test(txt) && /(line#|lines|line\b)/.test(txt)){mainHdr=i;break;}
  }
  if(mainHdr<0) mainHdr=3; // backward-compatible fallback
  const h0=(rows[mainHdr]||[]).map(x=>String(x==null?"":x).trim());
  const h1=(rows[mainHdr+1]||[]).map(x=>String(x==null?"":x).trim());
  const lower=a=>String(a||'').trim().toLowerCase();
  const commentCol=h0.findIndex(x=>/comment|remark|備註/i.test(String(x||'')));
  const mainLimit=commentCol>0?commentCol:Math.min(22,Math.max(h0.length,h1.length));
  const findMain=(re,fb)=>{for(let ci=0;ci<mainLimit;ci++){if(re.test(lower(h0[ci])))return ci;}return fb;};
  const dc={
    line:findMain(/^(line#?|lines?)$/,2),
    selfKey:findMain(/self\s*key|selfkey|erp\s*self/,3),
    po:findMain(/^po#?$|customer\s*p\.o/,4),
    style:findMain(/^style#?$|^style$/,5),
    smv:findMain(/^current\s*smv$/,6),
    color:findMain(/^color$/,7),
    size:findMain(/^size$/,8),
    ot:-1, pcs:-1, ctn:-1, slots:[]
  };
  // Row under "Times" contains the 4 normal slots, OT, Total by Style, Total Ctn.
  for(let ci=0;ci<mainLimit;ci++){
    const a=lower(h1[ci]), b=lower(h0[ci]);
    if(/\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}/.test(a)) dc.slots.push(ci);
    if(/overtime/.test(a)||/^ot$/.test(a)) dc.ot=ci;
    if(/total\s*by\s*style|total\s*pcs|total\s*output/.test(a)) dc.pcs=ci;
    if(/total\s*ctn|total\s*carton/.test(a)) dc.ctn=ci;
  }
  if(dc.slots.length<4) dc.slots=[10,11,12,13];
  if(dc.ot<0) dc.ot=14;
  if(dc.pcs<0) dc.pcs=15;
  if(dc.ctn<0) dc.ctn=16;

  // Detect the independent SMV comparison block. Location differs between Garment and Apron.
  let cmpStyle=-1;
  for(let ci=0;ci<Math.max(h0.length,h1.length);ci++){
    const z=(lower(h0[ci])+' '+lower(h1[ci])).replace(/\s+/g,' ');
    if(/style\s*\/\s*(acticle|article)/.test(z)){cmpStyle=ci;break;}
  }
  const cmp={present:false,cur:-1,last:-1,recheck:-1,m10:-1,m15:-1,m20:-1};
  if(cmpStyle>=0){
    const stop=Math.min(Math.max(h0.length,h1.length),cmpStyle+12);
    for(let ci=cmpStyle+1;ci<stop;ci++){
      const z=(lower(h0[ci])+' '+lower(h1[ci])).replace(/\s+/g,' ');
      if(cmp.cur<0 && (/current\s*smv/.test(z)||/smv\s*\(cut\s*35%\)/.test(z))) cmp.cur=ci;
      if(cmp.last<0 && /last\s*smv/.test(z)) cmp.last=ci;
      if(cmp.recheck<0 && /recheck/.test(z)) cmp.recheck=ci;
      if(cmp.m10<0 && /-\s*10%|\(-10%\)/.test(z)) cmp.m10=ci;
      if(cmp.m15<0 && /-\s*15%|\(-15%\)/.test(z)) cmp.m15=ci;
      if(cmp.m20<0 && /-\s*20%|\(-20%\)/.test(z)) cmp.m20=ci;
    }
    cmp.present=cmp.cur>=0||cmp.last>=0||cmp.recheck>=0||cmp.m15>=0||cmp.m20>=0;
  }
  const nv=(r,i)=>{if(i<0)return 0;const n=parseFloat(r[i]);return Number.isFinite(n)?n:0;};

  const lm = {}; // lineNo → {pcs, ctn, normalPcs, otPcs, smvLoad, styles:{}, details:{}}
  let cur = null;
  let summaryStartRow = rows.length;
  for(let i=mainHdr+2; i<rows.length; i++){
    const r = rows[i]||[];
    const r10 = r.slice(0,Math.min(20,r.length)).map(c=>String(c||"").toLowerCase()).join(" ");
    if(r10.includes("summary shift")||r10.includes("total:")){
      summaryStartRow = i;
      break;
    }

    const lineCell=String(r[dc.line]||"").trim();
    if(lineCell && LRE.test(lineCell)){
      cur = normLineNo(lineCell);
      if(!lm[cur]) lm[cur]={pcs:0,ctn:0,normalPcs:0,otPcs:0,smvLoad:0,styles:{},details:{}};
    }
    if(!cur) continue;
    const selfKey = String(r[dc.selfKey]??"").trim();
    const po      = String(r[dc.po]??"").trim();
    const st      = String(r[dc.style]??"").trim();
    const rowSmv  = nv(r,dc.smv);
    const color   = String(r[dc.color]??"").trim();
    const size    = String(r[dc.size]??"").trim();
    const normalRow = dc.slots.slice(0,4).reduce((z,ci)=>z+nv(r,ci),0);
    const otSlot  = nv(r,dc.ot);
    const pcs     = nv(r,dc.pcs);
    const ctn     = nv(r,dc.ctn);
    if(st && pcs>0){
      lm[cur].pcs+=pcs;
      lm[cur].normalPcs+=normalRow;
      lm[cur].otPcs+=otSlot;
      if(rowSmv>0) lm[cur].smvLoad+=(pcs*rowSmv);
      // PO/SelfKey are part of the business identity. The same style/color/size
      // can be produced for two POs on one line; merging them loses the later
      // row's carton quantity (e.g. 2026-09-03 Garment: 118 shown vs 124 source).
      const detailKey=`${selfKey}|${po}|${st}|${color}|${size}`;
      if(!lm[cur].details[detailKey]) lm[cur].details[detailKey]={styleNo:st,selfKey,po,color,size,pcs:0,ctn:0,smv:rowSmv,normalPcs:0,otPcs:0,
        smvCompareCurrent:0,smvLast:0,smvRecheck:0,smvMinus10:0,smvMinus15:0,smvMinus20:0,smvCompareSource:""};
      const dd=lm[cur].details[detailKey];
      dd.pcs+=pcs; dd.normalPcs+=normalRow; dd.otPcs+=otSlot;
      if(rowSmv>0&&!dd.smv) dd.smv=rowSmv;
      if(cmp.present){
        const cc=nv(r,cmp.cur),cl=nv(r,cmp.last),cr=nv(r,cmp.recheck),c10=nv(r,cmp.m10),c15=nv(r,cmp.m15),c20=nv(r,cmp.m20);
        if(cc>0)dd.smvCompareCurrent=cc;
        if(cl>0)dd.smvLast=cl;
        if(cr>0)dd.smvRecheck=cr;
        if(c10>0)dd.smvMinus10=c10;
        if(c15>0)dd.smvMinus15=c15;
        if(c20>0)dd.smvMinus20=c20;
        dd.smvCompareSource="report";
      }
    }
    if(ctn>0){
      if(st){
        const dkc=`${selfKey}|${po}|${st}|${color}|${size}`;
        if(lm[cur].details[dkc]&&lm[cur].details[dkc].ctn===0){lm[cur].details[dkc].ctn+=ctn;lm[cur].ctn+=ctn;}
      }else if(Number.isInteger(ctn)) lm[cur].ctn+=ctn;
    }
  }
  Object.keys(lm).forEach(k=>{ if(lm[k].pcs===0) delete lm[k]; });
  if(!Object.keys(lm).length) return null;


  // ── SUMMARY SCAN (header-anchor strategy) ────────────────────────────────
  // 1. Find "Summary..." header rows that contain ≥1 known line name → build colMap
  // 2. For each colMap, scan ±20 rows for "Number of Sewers" and "Achieve Eff" rows
  // 3. Read values at colMap indices → workers / eff
  // This avoids the bidirectional guessing that fails on some XLSX.js builds.
  const lmNorm = {};
  Object.keys(lm).forEach(k => lmNorm[k.toUpperCase()] = k);
  function normLine(s){ return s.toUpperCase().replace(/\s+/g,'').replace(/(\D)0+(\d)/g,'$1$2'); }
  const lmFuzzy = {};
  Object.keys(lm).forEach(k => lmFuzzy[normLine(k)] = k);

  function lineNameAt(v){
    if(!v) return null;
    const s = String(v).trim();
    if(!s) return null;
    if(/^(LINE|Line)\s+[A-Z]?\d+$/.test(s)){
      // 1. 精確大寫匹配（如 "LINE 17" → lmNorm["LINE 17"]）
      const exact=lmNorm[s.toUpperCase()]; if(exact) return exact;
      // 2. 模糊匹配（去空格＋去前綴零）
      const fuzzy=lmFuzzy[normLine(s)]; if(fuzzy) return fuzzy;
      // 3. 加 G 前綴匹配：Summary 寫 "Line 20"，body 用 "Line G20"
      //    e.g. "Line 20" → try "Line G20"
      const withG=lmFuzzy[normLine(s.replace(/^(LINE|Line)\s+(\d)/i,'$1 G$2'))];
      if(withG) return withG;
      return null;
    }
    // 直接模糊匹配（如 "Line G21" 原樣）
    const direct=lmFuzzy[normLine(s)];
    if(direct) return direct;
    // Summary 可能省略 "Line " 前綴（如 "G21" → 試匹配 "Line G21"）
    const withPfx=lmFuzzy[normLine("LINE "+s)];
    if(withPfx) return withPfx;
    // 無 G 前綴版本：body 用 "Line G20"，Summary 寫 "20" → try "Line 20"
    const noG=lmFuzzy[normLine("LINE "+s.replace(/^G/i,''))];
    if(noG) return noG;
    return null;
  }

  const workers={}, eff={}, workersOT={}, hoursOT={};

  // ── 統一 label 判斷函數（涵蓋新舊報表關鍵字）──────────────────────
  function isWorkerLbl(lbl, ot){
    // 舊格式：attendance / manpower / headcount / no. of sewer/worker
    // 新格式：number of sewer
    const clean=lbl.replace(/[\s\-_]+/g,'');
    const isOTmark=lbl.includes('(ot)')||lbl.includes('ot)')||clean.includes('ot)');
    if(ot) return isOTmark && (
      lbl.includes('number of sewer')||lbl.includes('no.ofsewer')||clean.includes('noofsewer')||
      lbl.includes('number of worker')||lbl.includes('no.ofworker')||clean.includes('noofworker')||
      lbl.includes('manpower')||lbl.includes('attendance')||lbl.includes('headcount')
    );
    if(isOTmark) return false;
    return (
      lbl.includes('number of sewer')||lbl.includes('no. of sewer')||clean.includes('noofsewer')||
      lbl.includes('number of worker')||lbl.includes('no. of worker')||clean.includes('noofworker')||
      lbl.includes('attendance')||lbl.includes('manpower')||lbl.includes('man power')||
      lbl.includes('headcount')||lbl.includes('head count')||
      // 避免誤抓產量行：只有明確是人的欄位
      (lbl.includes('sewer')&&!lbl.includes('pieces')&&!lbl.includes('pcs'))
    );
  }
  function isEffLbl(lbl){
    return lbl.includes('achieve eff')||lbl.includes('achiev')||
      lbl.includes('eff%')||lbl.includes('eff %')||
      lbl.includes('efficiency')||lbl.includes('daily eff')||lbl.includes('ach eff');
  }
  function isHOTLbl(lbl){
    return (lbl.includes('working hours')||lbl.includes('work hour')||lbl.includes('ot hour')||lbl.includes('hours ot')
            )&&(lbl.includes('(ot)')||lbl.includes('ot)')||lbl.includes('overtime'));
  }

  // Pass 1: header-anchor scan（新舊格式都支援）
  for(let i=0; i<rows.length; i++){
    const r = rows[i]||[];
    // Summary header 可在 col A（0）或 col B（1），且包含 summary 即可（不要求 startsWith）
    const a = String(r[0]||'').trim().toLowerCase();
    const b = String(r[1]||'').trim().toLowerCase();
    if(!a.includes('summary')&&!b.includes('summary')) continue;
    // Build colMap: colIndex → lineName
    const colMap = {};
    r.forEach((cell,ci)=>{ const ln=lineNameAt(cell); if(ln) colMap[ci]=ln; });
    if(Object.keys(colMap).length === 0) continue;

    // 掃描 summary header 前後各 25 行（舊格式人數有時在 header 上方）
    const scanFrom=Math.max(0,i-5), scanTo=Math.min(rows.length,i+25);
    for(let j=scanFrom; j<scanTo; j++){
      if(j===i) continue; // 跳過 header 本身
      const jr = rows[j]||[];
      // label 可在 col A 或 col B（不同版本不一致）
      const lbl = String(jr[1]||jr[0]||'').trim().toLowerCase();
      if(isWorkerLbl(lbl,false)){
        Object.entries(colMap).forEach(([ci,ln])=>{
          const val=parseFloat(jr[ci]);
          if(!isNaN(val)&&val>0&&!workers[ln]) workers[ln]=val;
        });
      }
      if(isWorkerLbl(lbl,true)){
        Object.entries(colMap).forEach(([ci,ln])=>{
          const val=parseFloat(jr[ci]);
          if(!isNaN(val)&&val>0&&!workersOT[ln]) workersOT[ln]=val;
        });
      }
      if(isHOTLbl(lbl)){
        Object.entries(colMap).forEach(([ci,ln])=>{
          const val=parseFloat(jr[ci]);
          if(!isNaN(val)&&val>0&&!hoursOT[ln]) hoursOT[ln]=val;
        });
      }
      if(isEffLbl(lbl)){
        Object.entries(colMap).forEach(([ci,ln])=>{
          const val=parseFloat(jr[ci]);
          if(!isNaN(val)&&val>0&&!eff[ln]) eff[ln]=val>1?Math.round(val):Math.round(val*100);
        });
      }
    }
  }

  // Pass 1b: 延伸 Summary 區塊（無 Summary 標籤的 header 行，如 2020 格式的 Line 13-21 區）
  // 判斷條件：col B 空 + col C 空（排除 body 區） + col 6+ 有 ≥2 個已知線別名
  // 不依賴 summaryStartRow，從全表掃（body 行 col C 非空，不會誤抓）
  for(let i=4;i<rows.length;i++){
    const r=rows[i]||[];
    // col B 或 col C 任一有值 → 不是延伸 header（body 行 col C 有線別名；summary header col B 有標籤）
    const bCell=String(r[1]||'').trim();
    const cCell=String(r[2]||'').trim();
    if(bCell||cCell) continue;
    // 在 col 5+ 尋找已知線別名（延伸 header 線名通常在 col G/H 以後）
    const cm2={};
    for(let ci=5;ci<Math.min(r.length,40);ci++){
      const ln=lineNameAt(r[ci]);
      if(ln) cm2[ci]=ln;
    }
    if(Object.keys(cm2).length<2) continue; // 少於 2 個 column → 不是 header
    const cm2Lines=new Set(Object.values(cm2));
    if(cm2Lines.size<3) continue; // 少於 3 個不同線別名 → 可能是 body 合併儲存格誤判
    // 掃後面 20 行：找人數（整數 10-200）和效率（小數 0.05-0.99）
    let pass1bWSet=false;
    for(let j=i+1;j<Math.min(i+20,rows.length);j++){
      const jr=rows[j]||[];
      const vals=Object.entries(cm2).map(([ci,ln])=>{
        const v=parseFloat(jr[ci]);
        return isNaN(v)||v<=0?null:{ln,v};
      }).filter(Boolean);
      if(!vals.length) continue;
      const wCands=vals.filter(x=>x.v>=10&&x.v<=200&&x.v===Math.round(x.v));
      const eCands=vals.filter(x=>x.v>=0.05&&x.v<1);
      // ★ 修正：第一個緊接在 header 後的數字行（j===i+1）只要有 ≥1 個整數即可視為人數
      // 後面的行（hours、OT等）需要 ≥2 個才認，避免誤判
      const wThresh = j===i+1 ? 1 : 2;
      if(!pass1bWSet && wCands.length>=wThresh){
        wCands.forEach(({ln,v})=>{
          if(!workers[ln]) workers[ln]=v;
          // ★ 同時對 G-prefix 反向補充：如 Summary 的 "Line 20" 映射到 "Line G20"，
          // 也嘗試設給無 G 版本（若 body 用 "Line 20" 而 Summary 用 G20 映射）
          const noG=ln.replace(/^(Line|LINE)\s+G(\d)/i,'$1 $2');
          if(noG!==ln&&!workers[noG]) workers[noG]=v;
        });
        pass1bWSet=true; // 第一次找到人數後標記，避免後面幾行覆蓋
      }
      if(eCands.length>=2) eCands.forEach(({ln,v})=>{if(!eff[ln])eff[ln]=Math.round(v*100);});
    }
    console.log('[Pass1b] header r'+(i+1)+' cm2lines='+JSON.stringify([...cm2Lines])+' workers found='+JSON.stringify(Object.fromEntries(Object.entries(workers).filter(([k])=>[...cm2Lines].includes(k)))));
  }

  // Pass 2: fallback — label-first bidirectional（其他佈局的舊報表）
  if(Object.keys(workers).length === 0){
    for(let i=0; i<rows.length; i++){
      const r=rows[i]||[];
      const lbls=r.slice(0,12).map(cell=>String(cell||'').trim().toLowerCase()).filter(s=>s.length>2);
      const hasW=lbls.some(s=>isWorkerLbl(s,false));
      const hasE=lbls.some(s=>isEffLbl(s));
      if(!hasW&&!hasE) continue;
      let entries=[];
      for(let d=1;d<=30&&!entries.length;d++){
        if(i-d>=0) entries=(rows[i-d]||[]).map((cell,ci)=>{const ln=lineNameAt(cell);return ln?[ln,ci]:null;}).filter(Boolean);
        if(!entries.length&&i+d<rows.length) entries=(rows[i+d]||[]).map((cell,ci)=>{const ln=lineNameAt(cell);return ln?[ln,ci]:null;}).filter(Boolean);
      }
      if(!entries.length) continue;
      const vrow=rows[i]||[];
      entries.forEach(([ln,ci])=>{
        const val=parseFloat(vrow[ci]);
        if(isNaN(val)||val<=0) return;
        if(hasW&&!workers[ln]) workers[ln]=val;
        if(hasE&&!eff[ln]) eff[ln]=val>1?Math.round(val):Math.round(val*100);
      });
    }
  }

  // Pass 3: 對 Pass 1/2 仍未找到人數的線別，嘗試從 body 相鄰行找人數
  // 某些舊格式或特殊組別不在 Summary 區，但 body 裡的款式行前方有獨立人數行
  if(Object.keys(workers).length < Object.keys(lm).length){
    const missingLines=new Set(Object.keys(lm).filter(ln=>!workers[ln]));
    // 掃描整個 sheet，找 col 2 是已知線別且 col 3 是人數的 pattern
    for(let i=0;i<rows.length;i++){
      const r=rows[i]||[];
      const c2=String(r[2]||"").trim();
      if(!c2||!LRE.test(c2)) continue;
      const normC2=normLineNo(c2);
      if(!missingLines.has(normC2)&&!missingLines.has(c2)) continue;
      // 往後找 "人數" / "attendance" / "workers" 行（最多 5 行內）
      for(let j=i+1;j<Math.min(i+6,rows.length);j++){
        const jr=rows[j]||[];
        const lbl2=String(jr[1]||jr[0]||"").trim().toLowerCase();
        if(isWorkerLbl(lbl2,false)){
          // 人數通常在 col 3 或 col 4
          const val=parseFloat(jr[3])||parseFloat(jr[4])||0;
          if(val>0){workers[normC2]=val; missingLines.delete(normC2); missingLines.delete(c2);}
          break;
        }
      }
      if(!missingLines.size) break;
    }
  }

  const wLog=JSON.stringify(workers), eLog=JSON.stringify(eff);
  console.log('[VRT]', section, date, '| lm:', JSON.stringify(Object.keys(lm)), '| workers:', wLog, '| eff:', eLog);

  // ── Assemble records ──
  const wUpper={}, eUpper={}, wotUpper={}, hotUpper={};
  Object.entries(workers).forEach(([k,v])=>wUpper[k.toUpperCase()]=v);
  Object.entries(eff).forEach(([k,v])=>eUpper[k.toUpperCase()]=v);
  Object.entries(workersOT).forEach(([k,v])=>wotUpper[k.toUpperCase()]=v);
  Object.entries(hoursOT).forEach(([k,v])=>hotUpper[k.toUpperCase()]=v);
  console.log('[VRT]', section, date, '| lm:', JSON.stringify(Object.keys(lm)), '| workers:', JSON.stringify(workers), '| eff:', JSON.stringify(eff));
  const recs=[];
  Object.entries(lm).forEach(([lineNo,data])=>{
    const normLN=normLineNo(lineNo);
    const w=wUpper[normLN.toUpperCase()]||wUpper[lineNo.toUpperCase()]||0;
    const e=eUpper[normLN.toUpperCase()]||eUpper[lineNo.toUpperCase()]||0;
    const details=Object.values(data.details).sort((a,b)=>b.pcs-a.pcs);
    const wot=wotUpper[normLN.toUpperCase()]||wotUpper[lineNo.toUpperCase()]||0;
    const hot=hotUpper[normLN.toUpperCase()]||hotUpper[lineNo.toUpperCase()]||0;
    if(details.length>0){
      details.forEach((d,idx)=>{
        const dCtn = d.ctn>0 ? d.ctn : (details.length===1 ? data.ctn : 0);
        recs.push({id:uid(),date,section,lineNo:normLN,
          selfKey:d.selfKey,po:d.po,styleNo:d.styleNo,color:d.color,size:d.size,
          pieces:Math.round(d.pcs),
          workers:idx===0?w:0, efficiency:e,
          cartons:Math.round(dCtn*10)/10,
          smv:d.smv||0,
          smvCompareCurrent:d.smvCompareCurrent||0, smvLast:d.smvLast||0, smvRecheck:d.smvRecheck||0,
          smvMinus10:d.smvMinus10||0, smvMinus15:d.smvMinus15||0, smvMinus20:d.smvMinus20||0,
          smvCompareSource:d.smvCompareSource||"",
          normalPcs:Math.round(d.normalPcs), otPcs:Math.round(d.otPcs),
          workersOT:idx===0?wot:0, hoursOT:idx===0?hot:0});
      });
    } else {
      recs.push({id:uid(),date,section,lineNo:normLN,
        selfKey:"",po:"",styleNo:"",color:"",size:"",
        pieces:Math.round(data.pcs),workers:w,efficiency:e,cartons:Math.round(data.ctn*10)/10,
        smv:0,normalPcs:Math.round(data.normalPcs),otPcs:Math.round(data.otPcs),
        workersOT:wot,hoursOT:hot});
    }
  });
  return {recs, summary:{date,section,lines:Object.keys(lm).length,totalPcs:Math.round(Object.values(lm).reduce((s,d)=>s+d.pcs,0)),lineNames:Object.keys(lm),
    smvCompareRows:recs.filter(r=>r.smvCompareSource==="report").length, smvSchema:cmp.present?"SMV Compare":"Legacy",
    debug:{sheet:sheetName, summaryRow:summaryStartRow, totalRows:rows.length,
           workersMap: Object.fromEntries(Object.entries(workers).map(([k,v])=>[k,v])),
           workersFound:Object.keys(workers).length, effFound:Object.keys(eff).length}}};
}

function parseStd(wb, fname){
  const ws=wb.Sheets[wb.SheetNames[0]];
  const rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:""});
  if(rows.length<2) return null;
  const H={};
  const HM={date:["日期","date"],lineNo:["line","線別","線","組"],styleNo:["款號","款式","style"],
    pieces:["件數","pcs","pieces","數量"],workers:["人數","workers","staff"],
    efficiency:["效率","eff"],cartons:["箱數","箱","ctn"],section:["section","部門"]};
  let hi=0;
  for(let i=0;i<Math.min(5,rows.length);i++){
    rows[i].forEach((c,ci)=>{
      const s=String(c||"").trim().toLowerCase();
      Object.entries(HM).forEach(([f,ks])=>{ if(ks.some(k=>s.includes(k))&&H[f]===undefined) H[f]=ci; });
    });
    if(Object.keys(H).length>=3){ hi=i; break; }
  }
  if(H.pieces===undefined) return null;
  const recs=[]; let lastDate="";
  for(let i=hi+1;i<rows.length;i++){
    const r=rows[i]; if(!r||r.every(c=>c===""||c===null)) continue;
    let ds=H.date!==undefined?parseDate(String(r[H.date]||"")):"";
    if(!ds) ds=lastDate; else lastDate=ds;
    if(!ds) continue;
    const pcs=parseFloat(r[H.pieces])||0; if(pcs<=0) continue;
    const eff=parseFloat(r[H.efficiency])||0;
    recs.push({id:uid(),date:ds,
      section:H.section!==undefined?String(r[H.section]||"").trim():"Sewing",
      lineNo:H.lineNo!==undefined?String(r[H.lineNo]||"").trim():"",
      styleNo:H.styleNo!==undefined?String(r[H.styleNo]||"").trim():"",
      pieces:pcs, workers:H.workers!==undefined?parseFloat(r[H.workers])||0:0,
      efficiency:eff>1?Math.round(eff):eff>0?Math.round(eff*100):0,
      cartons:H.cartons!==undefined?parseFloat(r[H.cartons])||0:0});
  }
  if(!recs.length) return null;
  const lines=[...new Set(recs.map(r=>r.lineNo))];
  return {recs, summary:{date:recs[0].date,section:"Sewing",lines:lines.length,totalPcs:recs.reduce((s,r)=>s+r.pieces,0),lineNames:lines}};
}

async function parseWorkbook(wb, fname) {
  // ★ v5.1: VRT_Production_Daily report（Dashboard + 01~31 sheets, 含 Target/Issue/Remarks）
  let result = (typeof parseVRTTargetReport==="function") ? parseVRTTargetReport(wb, fname) : null;
  // ★ v5.13: VRT Daily Production Output report（每日工作表 + LINE PRODUCTION STATUS，含 Target/Comment）
  if (!result && typeof parseDailyOutputReport==="function") result = parseDailyOutputReport(wb, fname);
  // Try weekly report first (has "Weekly Output Report" sheet)
  if (!result) result = parseWeeklyReport(wb, fname);
  if (!result) result = parseVRT(wb, fname);
  if (!result) result = parseStd(wb, fname);
  return result;
}

function reconcileTgtSrc(arr){
  const tgt=new Map();
  (arr||[]).forEach(r=>{ if(r.tSrc==="target") tgt.set(normalizeDate(r.date)+"|"+(r.lineNo||""),r); });
  if(!tgt.size) return arr||[];
  return (arr||[]).filter(r=>{
    if(r.tSrc!=="dpo") return true;
    const ex=tgt.get(normalizeDate(r.date)+"|"+(r.lineNo||""));
    if(!ex) return true;
    if(!(ex.gPcs>0)&&!(ex.aPcs>0)){ ex.gPcs=r.gPcs||0; ex.aPcs=r.aPcs||0; }
    if(!ex.remark && r.remark) ex.remark=r.remark;
    return false;
  });
}

function issueTruthy(v){
  if(v===null||v===undefined||v==="") return false;
  if(typeof v==="number") return v>0;
  const s=String(v).trim().toLowerCase();
  return s==="1"||s==="yes"||s==="true"||s==="y"||s==="x"||s==="✓"||s==="v"||(parseFloat(s)>0);
}

function parseDailyOutputReport(wb, fname){
  try{
    const SKIP=/^(summary|smv|monthly\s*summary|form|dashboard)$/i;
    const cand=wb.SheetNames.filter(n=>!SKIP.test(String(n).trim()));
    if(!cand.length) return null;

    const joinRows=(rows,a,b)=>rows.slice(a,b).map(r=>(r||[]).map(c=>String(c==null?"":c)).join(" ")).join(" ");

    // ── 特徵判斷：標題含 Daily Production Output，且有 Approx. Target / LINE PRODUCTION STATUS 區塊 ──
    let looks=false;
    for(const sn of cand.slice(0,8)){
      const rows=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:null});
      if(!rows.length) continue;
      const head=joinRows(rows,0,6), all=joinRows(rows,0,rows.length);
      if(/Daily\s+Production\s+Output/i.test(head) &&
         (/Approx\.?\s*Target/i.test(all) || /LINE\s+PRODUCTION\s+STATUS/i.test(all))){ looks=true; break; }
    }
    if(!looks) return null;

    const recs=[], daysWithData=[], totalChecks=[];
    const pct=v=>{ let n=parseFloat(v); if(isNaN(n)) return 0; if(n<=3) n*=100; return Math.round(n*10)/10; };

    cand.forEach(sn=>{
      const rows=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:null});
      if(!rows.length) return;

      // ── 1. 日期：「As of August 01, 2026」／「As of June 1, 2026」 ──
      let date="";
      for(let i=0;i<Math.min(8,rows.length);i++){
        const line=(rows[i]||[]).map(c=>String(c==null?"":c)).join(" ");
        // 12/24: "As of December11, 2026" (no space) also counts; it was silently skipped before.
        const m=line.match(/As\s+of\s+([A-Za-z]+)\s*(\d{1,2})\s*,\s*(20\d{2})/i);
        if(m){
          const mo=MONTHS[m[1].toLowerCase().slice(0,3)];
          if(mo) date=`${m[3]}-${String(mo).padStart(2,"0")}-${String(parseInt(m[2],10)).padStart(2,"0")}`;
          break;
        }
      }
      if(!date) return;

      // ── 2. 明細區：依線別統計 成衣 / Apron 件數與箱數（GARMENT 以外皆歸 Apron 部門）──
      const detail={};
      let dHdr=-1, dc={line:0,qty:7,ctn:8,type:9,style:3,smv:-1,customer:-1,po:-1};
      for(let i=0;i<Math.min(12,rows.length);i++){
        const r=rows[i]||[];
        const joined=r.map(c=>String(c==null?"":c)).join("|");
        if(/sewing\s*line/i.test(joined) && /quantity/i.test(joined)){
          dHdr=i;
          r.forEach((c,ci)=>{
            const s=String(c==null?"":c).toLowerCase();
            if(/sewing\s*line/.test(s)) dc.line=ci;
            else if(/quantity/.test(s)) dc.qty=ci;
            else if(/total\s*ctns|carton/.test(s)) dc.ctn=ci;
            else if(/type\s*of\s*product/.test(s)) dc.type=ci;
            else if(/^style/.test(s)) dc.style=ci;
            else if(/^smv$|standard\s*minute/.test(s)) dc.smv=ci;
            else if(/customer/.test(s)) dc.customer=ci;
            else if(/customer\s*p\.?o\.?|^po$/.test(s)) dc.po=ci;
          });
          break;
        }
      }
      if(dHdr>=0){
        for(let i=dHdr+1;i<rows.length;i++){
          const r=rows[i]||[];
          const raw=String(r[dc.line]==null?"":r[dc.line]).trim();
          if(/^total/i.test(raw)) break;
          if(!raw || !LRE.test(raw)) continue;
          const qty=parseFloat(r[dc.qty])||0;
          if(qty<=0) continue;
          const key=normLineNo(raw);
          const typ=String(r[dc.type]==null?"":r[dc.type]).trim().toUpperCase();
          if(!detail[key]) detail[key]={g:0,a:0,styles:new Set(),types:{},items:[]};
          if(/GARMENT/.test(typ)) detail[key].g+=qty; else detail[key].a+=qty;
          if(typ) detail[key].types[typ]=(detail[key].types[typ]||0)+qty;
          const st=String(r[dc.style]==null?"":r[dc.style]).trim();
          if(st) detail[key].styles.add(st);
          if(st&&qty>0)detail[key].items.push({style:st,qty,smv:dc.smv>=0?(parseFloat(r[dc.smv])||0):0,customer:dc.customer>=0?String(r[dc.customer]??'').trim():'',po:dc.po>=0?String(r[dc.po]??'').trim():'',type:typ});
        }
      }

      // ── 3. LINE PRODUCTION STATUS 區塊 ──
      let sHdr=-1, cmtCol=-1;
      const sc={ops:1,hr:2,styles:3,tgt:4,act:5,ctn:6,ach:7,eff:8};
      for(let i=0;i<rows.length;i++){
        const r=rows[i]||[];
        const joined=r.map(c=>String(c==null?"":c)).join("|");
        if(/approx\.?\s*target/i.test(joined) && /actual/i.test(joined)){
          sHdr=i;
          r.forEach((c,ci)=>{
            const s=String(c==null?"":c).toLowerCase();
            if(/operator|人數/.test(s)) sc.ops=ci;
            else if(/working\s*hour|工時/.test(s)) sc.hr=ci;
            else if(/style\s*handle|款數/.test(s)) sc.styles=ci;
            else if(/approx.*target|target/.test(s)) sc.tgt=ci;
            else if(/actual/.test(s)) sc.act=ci;
            else if(/carton|ctns/.test(s)) sc.ctn=ci;
            else if(/achiev|達成/.test(s)) sc.ach=ci;
            else if(/eff/.test(s)) sc.eff=ci;
            else if(/comment|remark|備註/.test(s)) cmtCol=ci;
          });
          // Comment 標題常在上一列（與 LINE PRODUCTION STATUS 同列）
          if(cmtCol<0 && i>0){
            (rows[i-1]||[]).forEach((c,ci)=>{
              if(/comment|remark|備註/i.test(String(c==null?"":c))) cmtCol=ci;
            });
          }
          break;
        }
      }
      if(sHdr<0) return;
      if(cmtCol<0) cmtCol=Math.max(sc.eff,sc.ach)+1;

      let dayHas=false,dayComputed=0,dayPrinted=null;
      for(let i=sHdr+1;i<rows.length;i++){
        const r=rows[i]||[];
        const raw=String(r[0]==null?"":r[0]).trim();
        if(/^total|^合計/i.test(raw)){const z=parseFloat(r[sc.act]);if(Number.isFinite(z))dayPrinted=z;break;}
        if(!raw || !(/^(?:LINE\s*[A-Z]?\d+|L\s*\d+|\d+)$/i.test(raw))) continue;
        const target=parseFloat(r[sc.tgt])||0;
        const actual=parseFloat(r[sc.act])||0;
        const ops=parseFloat(r[sc.ops])||0;
        if(target<=0 && actual<=0 && ops<=0) continue;      // 真正空線才不入庫；有人但零產出仍保留
        const lineNo=normLineNo(raw);
        const ctns=parseFloat(r[sc.ctn])||0;
        let ach=pct(r[sc.ach]); if(!ach && target>0) ach=Math.round(actual/target*1000)/10;
        const eff=Math.round(pct(r[sc.eff]));
        const cmt=(typeof cleanField==="function")?cleanField(r[cmtCol]):String(r[cmtCol]==null?"":r[cmtCol]).trim();
        const remark=String(cmt||"").replace(/\s+/g," ").trim();

        // 成衣／Apron 分流：以明細為準，並依實際產量等比校正
        const d=detail[lineNo]||{g:0,a:0,styles:new Set(),items:[]};
        let gP=d.g, aP=d.a; const dTot=gP+aP;
        if(dTot>0 && actual>0 && Math.abs(dTot-actual)>1){
          gP=Math.round(gP/dTot*actual); aP=Math.max(0,Math.round(actual)-gP);
        }
        const section = (gP>0||aP>0) ? (gP>=aP?"Garment":"Apron") : "Sewing";
        // ★ v5.14: 線號一律用 normLineNo 統一成「Line N」，不再依線種改寫格式。
        //   （同一實體線做成衣或非成衣都是同一條，避免月報線別數重複計算。）
        const lineKey=normLineNo(lineNo);

        // Comment 關鍵字 → Root Cause 標記（本格式無勾選欄，改以文字推論）
        const kw=remark.toLowerCase();
        const has=re=>re.test(remark)||re.test(kw);
        const issue={
          changeover: has(/換款|换款|換線|换线|changeover|change over/i),
          material:   has(/缺料|欠料|物料|面料|布料|material|fabric/i),
          machine:    has(/機器|机器|機台|机台|故障|machine|breakdown/i),
          manpower:   has(/缺人|人手|人力|請假|请假|新人|manpower|absent/i),
          quality:    has(/品質|品质|質量|质量|返工|返修|quality|defect|rework/i),
          others:     false
        };
        if(remark && !Object.keys(issue).some(k=>issue[k])) issue.others=true;

        const workHours=parseFloat(r[sc.hr])||0;
        const attendedMinutes=ops>0&&workHours>0?ops*workHours*60:0;
        const producedMinutes=attendedMinutes>0&&eff>0?attendedMinutes*(eff/100):0;
        recs.push({
          id:uid(), date, section, lineNo:lineKey,
          selfKey:"", po:"", styleNo:"", color:"", size:"",
          pieces:Math.round(actual), workers:Math.round(ops*100)/100, efficiency:eff,
          hours:workHours, attendedMinutes, producedMinutes,
          cartons:Math.round(ctns*10)/10, smv:0, normalPcs:0, otPcs:0, workersOT:0, hoursOT:0,
          styleBreakdown:(d.items||[]).map(x=>({...x})),
          tSrc:"dpo",
          target:Math.round(target),
          achievement:ach,
          gPcs:gP, aPcs:aP,
          styleCount:(d.styles?d.styles.size:0)||parseFloat(r[sc.styles])||0,
          issue, remark
        });
        dayComputed+=Math.round(actual);
        dayHas=true;
      }
      if(dayHas){daysWithData.push(date);totalChecks.push({date,computed:dayComputed,printed:dayPrinted,ok:dayPrinted==null||Math.abs(dayComputed-dayPrinted)<1});}
    });

    if(!recs.length) return null;
    // 12/24: a monthly workbook can carry a copied tab from another month (e.g. "6-16 (2)" dated 6/01).
    // Only the month most days belong to is imported; other-month tabs never overwrite that month's records.
    let _note='';
    if(daysWithData.length>2){
      const cnt={};daysWithData.forEach(d=>{const k=d.slice(0,7);cnt[k]=(cnt[k]||0)+1;});
      const main=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0];
      const stray=daysWithData.filter(d=>d.slice(0,7)!==main);
      if(stray.length&&cnt[main]>stray.length){
        for(let i=recs.length-1;i>=0;i--)if(String(recs[i].date).slice(0,7)!==main)recs.splice(i,1);
        for(let i=daysWithData.length-1;i>=0;i--)if(daysWithData[i].slice(0,7)!==main)daysWithData.splice(i,1);
        for(let i=totalChecks.length-1;i>=0;i--)if(totalChecks[i].date.slice(0,7)!==main)totalChecks.splice(i,1);
        _note=`已略過非本月（${main}）的分頁日期：${stray.join('、')}`;
      }
    }
    daysWithData.sort();
    const lineNames=[...new Set(recs.map(r=>r.lineNo))];
    const gT=recs.reduce((s,r)=>s+(r.gPcs||0),0), aT=recs.reduce((s,r)=>s+(r.aPcs||0),0);
    return {recs, summary:{
      date: daysWithData.length>1
        ? `${daysWithData[0]} ~ ${daysWithData[daysWithData.length-1]}（${daysWithData.length} 天）`
        : daysWithData[0],
      section:`🎯 Daily Output（目標來源｜成衣 ${gT.toLocaleString()} / Apron ${aT.toLocaleString()}）`,
      lines:lineNames.length,
      totalPcs: recs.reduce((s,r)=>s+r.pieces,0), lineNames,totalChecks,
      sourceTotalMismatch:totalChecks.filter(x=>!x.ok).length, _note
    }};
  }catch(e){ console.warn("[DailyOutputReport] parse error:", e); return null; }
}

function parseVRTTargetReport(wb, fname){
  try{
    // 判斷：需有 ≥1 個 "01"~"31" 命名的工作表，且該表含 Target / Achiev 欄位標題
    const daySheets = wb.SheetNames.filter(n=>/^\d{2}$/.test(n.trim()));
    if(!daySheets.length) return null;
    const probe = XLSX.utils.sheet_to_json(wb.Sheets[daySheets[0]],{header:1,defval:null});
    let looksTarget=false;
    for(let i=0;i<Math.min(12,probe.length);i++){
      const t=(probe[i]||[]).map(c=>String(c||"")).join(" ");
      if(/Target/i.test(t)&&/Achiev/i.test(t)&&/Line/i.test(t)){ looksTarget=true; break; }
      if(/DAILY PRODUCTION REPORT/i.test(t)) looksTarget=true;
    }
    if(!looksTarget) return null;

    // ── 月份判定：優先取檔名 YYYYMM，其次 Dashboard 的 Month 設定 ──
    let yyyy=null, mm=null, monthSrc="";
    const fm = String(fname||"").match(/(20\d{2})[\-_\. ]?(0[1-9]|1[0-2])/);
    if(fm){ yyyy=fm[1]; mm=fm[2]; monthSrc="檔名"; }
    if(!yyyy && wb.Sheets["Dashboard"]){
      const dRows=XLSX.utils.sheet_to_json(wb.Sheets["Dashboard"],{header:1,defval:null});
      outer:
      for(let i=0;i<Math.min(15,dRows.length);i++){
        for(const cell of (dRows[i]||[])){
          const m=String(cell||"").match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(20\d{2})/i);
          if(m){ yyyy=m[2]; mm=String(MONTHS[m[1].toLowerCase().slice(0,3)]).padStart(2,"0"); monthSrc="Dashboard設定"; break outer; }
        }
      }
    }
    if(!yyyy){ const now=new Date(); yyyy=String(now.getFullYear()); mm=String(now.getMonth()+1).padStart(2,"0"); monthSrc="系統日期"; }

    // ── 逐日解析 ──
    const recs=[]; const daysWithData=[];
    daySheets.forEach(sn=>{
      const rows=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:null});
      // 找欄位標題列（含 "Line" 與 "Target"）
      let hdr=-1, col={line:0,ops:1,po:2,tgt:3,act:4,ach:5,eff:6,co:7,mat:8,mac:9,man:10,qua:11,oth:12,rmk:13};
      for(let i=0;i<Math.min(15,rows.length);i++){
        const r=rows[i]||[];
        const joined=r.map(c=>String(c||"")).join("|");
        if(/Line/i.test(String(r[0]||""))&&/Target/i.test(joined)){
          hdr=i;
          // 依標題文字動態定位（防止欄位順序調整）
          r.forEach((c,ci)=>{
            const s=String(c||"").toLowerCase();
            if(/operators|人數/.test(s)) col.ops=ci;
            else if(/^po|款數/.test(s)) col.po=ci;
            else if(/target|目標/.test(s)) col.tgt=ci;
            else if(/actual|實際/.test(s)) col.act=ci;
            else if(/achiev|達成/.test(s)) col.ach=ci;
            else if(/effic|效率/.test(s)) col.eff=ci;
            else if(/changeover|換款/.test(s)) col.co=ci;
            else if(/material|缺料/.test(s)) col.mat=ci;
            else if(/machine|機器/.test(s)) col.mac=ci;
            else if(/manpower|缺人/.test(s)) col.man=ci;
            else if(/quality|品質/.test(s)) col.qua=ci;
            else if(/others?|其他/.test(s)) col.oth=ci;
            else if(/remark|備註/.test(s)) col.rmk=ci;
          });
          break;
        }
      }
      if(hdr<0) return;
      const date=`${yyyy}-${mm}-${sn.trim()}`;
      let dayHas=false;
      for(let i=hdr+1;i<rows.length;i++){
        const r=rows[i]||[];
        const lineRaw=String(r[col.line]||"").trim();
        if(!lineRaw) continue;
        if(/^total|合計/i.test(lineRaw)) break;
        if(!/^LINE[\s_]/i.test(lineRaw)&&!/^Line[\s_]/i.test(lineRaw)) continue;
        const target=parseFloat(r[col.tgt])||0;
        const actual=parseFloat(r[col.act])||0;
        if(target<=0&&actual<=0) continue; // 空線不入庫
        let ach=parseFloat(r[col.ach]);
        ach=isNaN(ach)?0:(ach<=3?ach*100:ach);             // Excel 通常為小數（<=3 視為比例，支援達成率至 300%）
        ach=Math.round(ach*10)/10;
        if(!ach&&target>0) ach=Math.round(actual/target*1000)/10;
        let eff=parseFloat(r[col.eff]);
        eff=isNaN(eff)?0:(eff<=3?Math.round(eff*100):Math.round(eff));
        const ops=parseFloat(r[col.ops])||0;
        const lineNo=normLineNo(lineRaw.replace(/_/g," ").replace(/\s+/g," "));
        const remark=cleanField?cleanField(r[col.rmk]):String(r[col.rmk]||"").trim();
        recs.push({
          id:uid(), date, section:"Sewing", lineNo,
          selfKey:"", po:"", styleNo:"", color:"", size:"",
          pieces:Math.round(actual), workers:Math.round(ops*100)/100, efficiency:eff,
          cartons:0, smv:0, normalPcs:0, otPcs:0, workersOT:0, hoursOT:0,
          tSrc:"target",
          target:Math.round(target),
          achievement:ach,
          issue:{
            changeover: issueTruthy(r[col.co]),
            material:   issueTruthy(r[col.mat]),
            machine:    issueTruthy(r[col.mac]),
            manpower:   issueTruthy(r[col.man]),
            quality:    issueTruthy(r[col.qua]),
            others:     issueTruthy(r[col.oth])
          },
          remark: String(remark||"").trim()
        });
        dayHas=true;
      }
      if(dayHas) daysWithData.push(date);
    });
    if(!recs.length) return null;
    daysWithData.sort();
    const lineNames=[...new Set(recs.map(r=>r.lineNo))];
    return {recs, summary:{
      date: daysWithData.length>1 ? `${daysWithData[0]} ~ ${daysWithData[daysWithData.length-1]}（${daysWithData.length}天，月份來源：${monthSrc}）` : daysWithData[0]+`（月份來源：${monthSrc}）`,
      section:"🎯 Target Report", lines:lineNames.length,
      totalPcs: recs.reduce((s,r)=>s+r.pieces,0), lineNames
    }};
  }catch(e){ console.warn("[TargetReport] parse error:", e); return null; }
}

function mergeSewingImport(DB,pendingRecs){return VRTInboxContent.mergeDaily('sewing',DB,pendingRecs).records;}
