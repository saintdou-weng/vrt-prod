/* Extracted unchanged from cutting_v3.html; shared by web and Node. */
const TODAY=new Date().toISOString().slice(0,10);

const MONTHS={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};

const LRE=/^(LINE|Line)\s+[A-Z]?\d+$/;

function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,5);}

function normLineNo(s){const m=String(s||"").trim().match(/^(?:LINE|Line)\s+([A-Z]?)(\d+)$/i);if(!m)return String(s||"").trim();const[,p,ns]=m,n=parseInt(ns);if(p)return"Line "+p+n;if(ns.startsWith("0")||n>=9)return"LINE "+ns;return"Line "+n;}

function parseDt(str){if(!str)return"";const m=String(str).match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);if(m)return`${m[1]}-${m[2].padStart(2,"0")}-${m[3].padStart(2,"0")}`;return"";}

function parseVRT(wb,fname){
  const sheetName=
    wb.SheetNames.find(n=>n.trim()==="Daily Output")||
    wb.SheetNames.find(n=>n.trim()==="Daily Output1")||
    wb.SheetNames.find(n=>/^daily output/i.test(n.trim()))||
    wb.SheetNames.find(n=>/daily.*output/i.test(n))||
    wb.SheetNames.find(n=>/cutting.*output/i.test(n))||
    wb.SheetNames.find(n=>/daily.*cutting/i.test(n))||
    wb.SheetNames.find(n=>/daily production/i.test(n));
  if(!sheetName)return null;

  const isDayShift=/day.?shift|a&b/i.test(sheetName);
  const rows=XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,defval:null});
  if(rows.length<3)return null;

  // ── 1. Detect section + date (scan all rows, not just first 6) ──────────
  let section="Garment",date=TODAY,foundDate=false;
  const fnL=(fname||"").toLowerCase();
  if(fnL.includes("apron"))section="Apron";
  for(let i=0;i<Math.min(10,rows.length);i++){
    (rows[i]||[]).forEach(cell=>{
      if(!cell)return;
      const cl=String(cell).toLowerCase();
      if(cl.includes("apron")&&!cl.includes("summary")&&!cl.includes("total")&&!cl.includes("line"))section="Apron";
      else if(cl.includes("garment")&&!cl.includes("summary"))section="Garment";
      if(typeof cell!=="string")return;
      const asOf=/as of\s+([A-Za-z]{3,})\s+(\d{1,2})[,.\-]?\s*(\d{4})/i.exec(cell);
      if(asOf&&!foundDate){const mo=MONTHS[asOf[1].toLowerCase().slice(0,3)];if(mo){date=`${asOf[3]}-${String(mo).padStart(2,"0")}-${String(asOf[2]).padStart(2,"0")}`;foundDate=true;}}
      if(!foundDate){const m=cell.match(/([A-Za-z]{3,})\s+(\d{1,2})[,.\-]?\s*(\d{4})/);if(m){const mo=MONTHS[m[1].toLowerCase().slice(0,3)];if(mo)date=`${m[3]}-${String(mo).padStart(2,"0")}-${String(m[2]).padStart(2,"0")}`;}}
    });
  }

  // ── 2. Auto-detect column layout by scanning for a header row ───────────
  // Look for a row that has recognizable column headers
  let colLine=-1,colStyle=-1,colPcs=-1,colCtn=-1,colEff=-1,colWorkers=-1;
  let headerRow=-1;

  const HDR_LINE  =["line","線別","line no","lineno"];
  const HDR_STYLE =["style","款號","style no","item","style#","fabric","款式"];
  const HDR_PCS   =["total output","output","pcs","pieces","qty","cut qty","total pcs","total cut","件數","裁量","total","output qty"];
  const HDR_CTN   =["ctn","carton","箱","cartons","box"];
  const HDR_EFF   =["eff%","eff %","efficiency","achieve eff","效率","eff"];
  const HDR_WKR   =["sewer","workers","headcount","man power","manpower","staff","人數","cutter","operators"];

  function matchHdr(s,terms){return terms.some(t=>s.includes(t));}

  for(let i=0;i<Math.min(20,rows.length);i++){
    const r=rows[i]||[];
    const matched={};
    r.forEach((c,ci)=>{
      if(!c&&c!==0)return;
      const s=String(c).trim().toLowerCase();
      if(!s)return;
      if(colLine===-1&&matchHdr(s,HDR_LINE))matched.line=ci;
      if(colStyle===-1&&matchHdr(s,HDR_STYLE))matched.style=ci;
      if(colPcs===-1&&matchHdr(s,HDR_PCS))matched.pcs=ci;
      if(colCtn===-1&&matchHdr(s,HDR_CTN))matched.ctn=ci;
      if(colEff===-1&&matchHdr(s,HDR_EFF))matched.eff=ci;
      if(colWorkers===-1&&matchHdr(s,HDR_WKR))matched.wkr=ci;
    });
    // Need at least line + pcs detected to accept this as header
    if(matched.line!==undefined&&matched.pcs!==undefined){
      colLine=matched.line; colStyle=matched.style??-1; colPcs=matched.pcs;
      colCtn=matched.ctn??-1; colEff=matched.eff??-1; colWorkers=matched.wkr??-1;
      headerRow=i;
      break;
    }
  }

  // ── 3. Body scan: two modes ─────────────────────────────────────────────
  const lm={};let cur=null,curWorkers=0,curEff=0;

  if(headerRow>=0){
    // Mode A: header-guided scan
    for(let i=headerRow+1;i<rows.length;i++){
      const r=rows[i]||[];
      const allEmpty=r.every(c=>c===null||c===undefined||c==="");
      if(allEmpty)continue;
      const r10=r.slice(0,Math.min(12,r.length)).map(c=>String(c||"").toLowerCase()).join(" ");
      if(r10.includes("summary shift")||r10.includes("grand total")||r10.includes("total:"))break;
      const lineTxt=String(r[colLine]||"").trim();
      if(lineTxt&&LRE.test(lineTxt)){
        cur=lineTxt;
        if(!lm[cur])lm[cur]={pcs:0,ctn:0,styles:{},workers:0,eff:0};
        if(colWorkers>=0){const w=parseFloat(r[colWorkers]);if(!isNaN(w)&&w>0)lm[cur].workers=w;}
        if(colEff>=0){const e=parseFloat(r[colEff]);if(!isNaN(e)&&e>0)lm[cur].eff=e>1?Math.round(e):Math.round(e*100);}
      }
      if(!cur)continue;
      const st=colStyle>=0?String(r[colStyle]||"").trim():"";
      const pcs=parseFloat(r[colPcs]);
      const ctn=colCtn>=0?parseFloat(r[colCtn]):NaN;
      if(!isNaN(pcs)&&pcs>0){
        lm[cur].pcs+=pcs;
        if(st)lm[cur].styles[st]=(lm[cur].styles[st]||0)+pcs;
      }
      if(!isNaN(ctn)&&ctn>0)lm[cur].ctn+=ctn;
    }
  } else {
    // Mode B: fixed-column scan (original VRT format)
    for(let i=4;i<rows.length;i++){
      const r=rows[i]||[];
      const r10=r.slice(0,12).map(c=>String(c||"").toLowerCase()).join(" ");
      if(r10.includes("summary shift")||r10.includes("total:"))break;
      const c2=String(r[2]||"").trim();
      if(c2&&LRE.test(c2)){cur=c2;if(!lm[cur])lm[cur]={pcs:0,ctn:0,styles:{},workers:0,eff:0};}
      if(!cur)continue;
      const st=String(r[5]||"").trim();
      const pcs=parseFloat(r[15]),ctn=parseFloat(r[16]);
      if(st&&!isNaN(pcs)&&pcs>0){lm[cur].pcs+=pcs;lm[cur].styles[st]=(lm[cur].styles[st]||0)+pcs;}
      if(!isNaN(ctn)&&ctn>0)lm[cur].ctn+=ctn;
    }
  }

  Object.keys(lm).forEach(k=>{if(lm[k].pcs===0)delete lm[k];});

  // ── 4. If still nothing, do a full adaptive scan ────────────────────────
  // Scan every row for line number patterns + adjacent numeric values
  if(!Object.keys(lm).length){
    for(let i=0;i<rows.length;i++){
      const r=rows[i]||[];
      for(let ci=0;ci<r.length;ci++){
        const v=String(r[ci]||"").trim();
        if(!LRE.test(v))continue;
        // Found a line name. Try to get a style and pcs from same row.
        const lineNo=v;
        if(!lm[lineNo])lm[lineNo]={pcs:0,ctn:0,styles:{},workers:0,eff:0};
        // Scan adjacent cells for style (non-numeric text) and pcs (number)
        for(let cj=ci+1;cj<Math.min(ci+20,r.length);cj++){
          const val=r[cj];
          if(val===null||val===undefined||val==="")continue;
          const n=parseFloat(val);
          if(!isNaN(n)&&n>0&&n<1000000){lm[lineNo].pcs+=n;break;}
        }
        // Style: look for non-empty non-numeric text nearby
        for(let cj=ci+1;cj<Math.min(ci+10,r.length);cj++){
          const val=String(r[cj]||"").trim();
          if(!val||!isNaN(parseFloat(val)))continue;
          if(val.length>2&&val.length<30){lm[lineNo].styles[val]=(lm[lineNo].styles[val]||0)+lm[lineNo].pcs;break;}
        }
        break; // only one line per row
      }
    }
    Object.keys(lm).forEach(k=>{if(lm[k].pcs===0)delete lm[k];});
    if(!Object.keys(lm).length)return null;
  }

  // ── 5. Summary section: read workers + efficiency ───────────────────────
  // (same as original, extended to also look for "number of cutter/operator")
  const lmNorm={};Object.keys(lm).forEach(k=>lmNorm[k.toUpperCase()]=k);
  function normLine(s){return s.toUpperCase().replace(/\s+/g,'').replace(/(\D)0+(\d)/g,'$1$2');}
  const lmFuzzy={};Object.keys(lm).forEach(k=>lmFuzzy[normLine(k)]=k);
  function lineNameAt(v){if(!v)return null;const s=String(v).trim();if(!s)return null;
    if(/^(LINE|Line)\s+[A-Z]?\d+$/.test(s))return lmNorm[s.toUpperCase()]||lmFuzzy[normLine(s)]||null;
    return lmFuzzy[normLine(s)]||null;}
  const workers={},eff={};
  // Pass 1: summary header row approach
  for(let i=0;i<rows.length;i++){
    const r=rows[i]||[];const b=String(r[1]||r[0]||'').trim().toLowerCase();
    if(!b.startsWith('summary'))continue;
    const colMap={};r.forEach((c,ci)=>{const ln=lineNameAt(c);if(ln)colMap[ci]=ln;});
    if(!Object.keys(colMap).length)continue;
    for(let j=i+1;j<Math.min(i+25,rows.length);j++){
      const jr=rows[j]||[];const lbl=String(jr[1]||jr[0]||'').trim().toLowerCase();
      const isW=(lbl.includes('number of sewer')||lbl.includes('number of cutter')||lbl.includes('operator'))&&!lbl.includes('(ot)');
      const isE=lbl.includes('achieve eff')||lbl.includes('eff%')||(lbl.includes('efficiency')&&!lbl.includes('target'));
      if(isW)Object.entries(colMap).forEach(([ci,ln])=>{const val=parseFloat(jr[ci]);if(!isNaN(val)&&val>0&&!workers[ln])workers[ln]=val;});
      if(isE)Object.entries(colMap).forEach(([ci,ln])=>{const val=parseFloat(jr[ci]);if(!isNaN(val)&&val>0&&!eff[ln])eff[ln]=val>1?Math.round(val):Math.round(val*100);});
    }
  }
  // Pass 2: fallback label scan
  if(!Object.keys(workers).length){
    for(let i=0;i<rows.length;i++){
      const r=rows[i]||[];const lbls=r.slice(0,10).map(c=>String(c||'').trim().toLowerCase()).filter(s=>s.length>2);
      const hasW=lbls.some(s=>(s.includes('number of sewer')||s.includes('number of cutter')||s.includes('operator'))&&!s.includes('(ot)'));
      const hasE=lbls.some(s=>s.includes('achieve eff')||s.includes('eff%'));
      if(!hasW&&!hasE)continue;
      let entries=[];
      for(let d=1;d<=25&&!entries.length;d++){
        if(i-d>=0)entries=(rows[i-d]||[]).map((c,ci)=>{const ln=lineNameAt(c);return ln?[ln,ci]:null;}).filter(Boolean);
        if(!entries.length&&i+d<rows.length)entries=(rows[i+d]||[]).map((c,ci)=>{const ln=lineNameAt(c);return ln?[ln,ci]:null;}).filter(Boolean);
      }
      if(!entries.length)continue;
      entries.forEach(([ln,ci])=>{const val=parseFloat((rows[i]||[])[ci]);if(isNaN(val)||val<=0)return;if(hasW&&!workers[ln])workers[ln]=val;if(hasE&&!eff[ln])eff[ln]=val>1?Math.round(val):Math.round(val*100);});
    }
  }
  // Pass 3: use per-line workers/eff captured in header-guided scan
  Object.entries(lm).forEach(([k,v])=>{if(v.workers>0&&!workers[k])workers[k]=v.workers;if(v.eff>0&&!eff[k])eff[k]=v.eff;});

  const wU={},eU={};
  Object.entries(workers).forEach(([k,v])=>wU[k.toUpperCase()]=v);
  Object.entries(eff).forEach(([k,v])=>eU[k.toUpperCase()]=v);
  const recs=[];
  Object.entries(lm).forEach(([lineNo,data])=>{
    const normLN=normLineNo(lineNo);
    const w=wU[normLN.toUpperCase()]||wU[lineNo.toUpperCase()]||0,e=eU[normLN.toUpperCase()]||eU[lineNo.toUpperCase()]||0;
    const stList=Object.entries(data.styles).sort((a,b)=>b[1]-a[1]);
    if(stList.length>0){
      stList.forEach(([styleNo,pcs],idx)=>{
        recs.push({id:uid(),date,section,lineNo:normLineNo(lineNo),styleNo,pieces:Math.round(pcs),workers:idx===0?w:0,efficiency:e,cartons:idx===0?Math.round(data.ctn*10)/10:0});
      });
    }else{
      recs.push({id:uid(),date,section,lineNo:normLineNo(lineNo),styleNo:"",pieces:Math.round(data.pcs),workers:w,efficiency:e,cartons:Math.round(data.ctn*10)/10});
    }
  });
  if(!recs.length)return null;
  return{recs,summary:{date,section,lines:Object.keys(lm).length,totalPcs:Math.round(Object.values(lm).reduce((s,d)=>s+d.pcs,0)),lineNames:Object.keys(lm),_sheet:sheetName,_mode:headerRow>=0?"header":"fixed"}};
}

function parseWeeklyReport(wb,fname){
  const ws=wb.Sheets[wb.SheetNames.find(n=>/weekly output report/i.test(n))];
  if(!ws)return null;
  const rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:null});
  let section="Garment";
  const fnL=(fname||"").toLowerCase();
  if(fnL.includes("apron"))section="Apron";
  for(let i=0;i<Math.min(4,rows.length);i++){
    const txt=(rows[i]||[]).map(c=>String(c||"").toLowerCase()).join(" ");
    if(txt.includes("apron"))section="Apron";
    else if(txt.includes("garment"))section="Garment";
  }
  const header=rows[3]||[];const dateCols={};
  for(let ci=3;ci<12;ci++){
    const v=header[ci];let dateStr=null;
    if(v instanceof Date||(v&&typeof v==="object"&&v.getTime)){const d=v;dateStr=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
    else if(typeof v==="string"&&v.match(/\d{4}-\d{2}-\d{2}/))dateStr=v.slice(0,10);
    if(dateStr){const dow=new Date(dateStr+"T00:00:00").getDay();if(dow!==0)dateCols[ci]=dateStr;}
  }
  if(!Object.keys(dateCols).length)return null;
  const LRE2=/^(LINE|Line)\s+[A-Z]?\d+$/;
  const lineData={};let cur=null;
  for(let i=0;i<rows.length;i++){
    const r=rows[i]||[];const c0=String(r[0]||"").trim(),c1=String(r[1]||"").trim().toLowerCase();
    if(LRE2.test(c0)){cur=c0;if(!lineData[cur])lineData[cur]={};Object.values(dateCols).forEach(d=>{if(!lineData[cur][d])lineData[cur][d]={pcs:0,workers:0,eff:0};});}
    if(!cur)continue;
    if(c1==="total output")Object.entries(dateCols).forEach(([ci,date])=>{const v=parseFloat(r[ci]);if(v>0)lineData[cur][date].pcs=Math.round(v);});
    if(c1==="man power")Object.entries(dateCols).forEach(([ci,date])=>{const v=parseFloat(r[ci]);if(v>0)lineData[cur][date].workers=Math.round(v*2)/2;});
    if(c1.includes("daily eff%")&&c1.includes("current"))Object.entries(dateCols).forEach(([ci,date])=>{const v=parseFloat(r[ci]);if(v>0)lineData[cur][date].eff=v<=1?Math.round(v*100):Math.round(v);});
  }
  const recs=[];
  Object.entries(lineData).forEach(([lineNo,dates])=>{
    Object.entries(dates).forEach(([date,d])=>{if(d.pcs>0)recs.push({id:uid(),date,section,lineNo:normLineNo(lineNo),styleNo:"",pieces:d.pcs,workers:d.workers,efficiency:d.eff,cartons:0});});
  });
  if(!recs.length)return null;
  const lineDates=[...new Set(recs.map(r=>r.date))].sort(),lineNames=[...new Set(recs.map(r=>r.lineNo))];
  return{recs,summary:{date:`${lineDates[0]}～${lineDates[lineDates.length-1]}`,section,lines:lineNames.length,totalPcs:recs.reduce((s,r)=>s+r.pieces,0),lineNames}};
}

function parseStd(wb,fname){
  const ws=wb.Sheets[wb.SheetNames[0]];
  const rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:""});
  if(rows.length<2)return null;
  const H={};
  const HM={date:["日期","date"],section:["section","部門"],lineNo:["line","線別","線","組"],styleNo:["款號","款式","style","style no"],
    pieces:["件數","pcs","pieces","數量","裁量"],workers:["人數","workers","staff"],efficiency:["效率","eff"],cartons:["箱數","箱","ctn"]};
  let hi=0;
  for(let i=0;i<Math.min(5,rows.length);i++){
    rows[i].forEach((c,ci)=>{
      const s=String(c||"").trim().toLowerCase();
      Object.entries(HM).forEach(([f,ks])=>{if(ks.some(k=>s.includes(k))&&H[f]===undefined)H[f]=ci;});
    });
    if(Object.keys(H).length>=3){hi=i;break;}
  }
  if(H.pieces===undefined)return null;
  const recs=[];let lastDate="",lastSection="Garment";
  const fnL=(fname||"").toLowerCase();
  if(fnL.includes("apron"))lastSection="Apron";
  for(let i=hi+1;i<rows.length;i++){
    const r=rows[i];if(!r||r.every(c=>c===""||c===null))continue;
    let ds=H.date!==undefined?parseDt(String(r[H.date]||"")):""  ;
    if(!ds)ds=lastDate;else lastDate=ds;
    if(!ds)continue;
    const pcs=parseFloat(r[H.pieces])||0;if(pcs<=0)continue;
    let sec=H.section!==undefined?String(r[H.section]||"").trim():lastSection;
    if(sec.toLowerCase().includes("apron"))sec="Apron";
    else if(sec.toLowerCase().includes("garment"))sec="Garment";
    else if(!sec)sec=lastSection;
    const eff=parseFloat(r[H.efficiency])||0;
    recs.push({id:uid(),date:ds,section:sec,lineNo:H.lineNo!==undefined?normLineNo(String(r[H.lineNo]||"").trim()):"",
      styleNo:H.styleNo!==undefined?String(r[H.styleNo]||"").trim():"",pieces:pcs,
      workers:H.workers!==undefined?parseFloat(r[H.workers])||0:0,
      efficiency:eff>1?Math.round(eff):eff>0?Math.round(eff*100):0,
      cartons:H.cartons!==undefined?parseFloat(r[H.cartons])||0:0});
  }
  if(!recs.length)return null;
  const lines=[...new Set(recs.map(r=>r.lineNo))];
  return{recs,summary:{date:recs[0].date,section:recs[0].section,lines:lines.length,totalPcs:recs.reduce((s,r)=>s+r.pieces,0),lineNames:lines}};
}

function parseCuttingWeekly(wb, fname, parentFname) {
  const sheetName = wb.SheetNames.find(n => /weekly output report/i.test(n));
  if (!sheetName) return null;

  // Read BOTH raw (for numbers/dates) and text (for labels/styles)
  const ws = wb.Sheets[sheetName];
  const rowsRaw  = XLSX.utils.sheet_to_json(ws, {header:1, defval:null, raw:true});
  const rowsTxt  = XLSX.utils.sheet_to_json(ws, {header:1, defval:null, raw:false});
  if (rowsRaw.length < 10) return null;

  const hdr = rowsTxt[2] || [];
  const hdrTxt = hdr.map(c=>String(c||'')).join(' ').toLowerCase();
  if (!hdrTxt.includes('style') && !hdrTxt.includes('po')) return null;
  if (/^(LINE|Line)\s+\d/.test(String(rowsRaw[0]?.[0]||''))) return null;

  // Robust date converter: handles JS Date, serial numbers, ISO/US strings
  function toDate(v) {
    if (!v && v !== 0) return '';
    if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth()+1).padStart(2,'0')}-${String(v.getDate()).padStart(2,'0')}`;
    const s = String(v).trim();
    let m = s.match(/(\d{4})-(\d{2})-(\d{2})/); if(m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if(m) return `${m[3]}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`;
    const n=parseFloat(s); if(!isNaN(n)&&n>40000&&n<60000){const d=new Date(Math.round((n-25569)*86400000));return`${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`;}
    return '';
  }

  // Extract date columns (cols 4-10 in header row 2)
  const dateCols = {};
  for (let ci = 4; ci <= 10; ci++) {
    const ds = toDate(rowsRaw[2]?.[ci]) || toDate(rowsTxt[2]?.[ci]);
    if (ds && new Date(ds+'T00:00:00').getDay() !== 0) dateCols[ci] = ds;
  }

  // Fallback: derive week dates from parent filename ("March 09-14 2026")
  if (!Object.keys(dateCols).length && parentFname) {
    const pf = parentFname.replace(/_/g,' ');
    const mr = pf.match(/([A-Za-z]{3,})\s+(\d{1,2})[-_](\d{1,2})[,.\s]+(\d{4})/i);
    if (mr) {
      const mo=MONTHS[mr[1].toLowerCase().slice(0,3)], yr=mr[4];
      const s=parseInt(mr[2]), e=parseInt(mr[3]);
      if (mo) for(let d=s;d<=e;d++){const ds=`${yr}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;if(new Date(ds+'T00:00:00').getDay()!==0)dateCols[d-s+4]=ds;}
    }
  }
  if (!Object.keys(dateCols).length) return null;

  // Scan rows for section + style + daily pcs
  const byDSS = {}; // `date|section|style` → pcs
  let curSection = 'Garment';

  for (let i = 3; i < rowsTxt.length; i++) {
    const r  = rowsTxt[i] || [];
    const rr = rowsRaw[i]  || [];
    const c0 = String(r[0]||'').trim().toLowerCase();
    const c1 = String(r[1]||'').trim().toLowerCase();
    const c2 = String(r[2]||'').trim();

    if (c0==='napkin') curSection='Napkin';
    else if (c0==='apron') curSection='Apron';
    else if (c0==='garment') curSection='Garment';

    if (c1.includes('sub total output')||c1.includes('grand total output')||c1==='man power '||c1==='man power') break;
    if (!c2||c2.length<2) continue;
    // 12/24: per-section "Sub Total Output:" rows sit in the style column; counting them doubled the week.
    if (/sub\s*-?\s*total|grand\s*total|^total\b/i.test(c2)) continue;

    for (const [ci,ds] of Object.entries(dateCols)) {
      const pcs = parseFloat(rr[ci]);
      if (!isNaN(pcs)&&pcs>0) { const k=`${ds}|${curSection}|${c2}`; byDSS[k]=(byDSS[k]||0)+pcs; }
    }
  }

  // Workers + per-section efficiency from summary rows
  const workers={}, effBySec={};
  for (let i=0;i<rowsTxt.length;i++) {
    const r=rowsTxt[i]||[], rr=rowsRaw[i]||[];
    const lbl=String(r[1]||'').trim().toLowerCase();
    if(lbl.includes('man power')&&!lbl.includes('ot')&&!lbl.includes('total'))
      for(const[ci,ds]of Object.entries(dateCols)){const v=parseFloat(rr[ci]);if(!isNaN(v)&&v>0&&!workers[ds])workers[ds]=v;}
    if(lbl.includes('daily eff%')||lbl.includes('daily eff %')){
      const sec=lbl.includes('napkin')?'Napkin':lbl.includes('apron')?'Apron':'Garment';
      for(const[ci,ds]of Object.entries(dateCols)){const v=parseFloat(rr[ci]);if(!isNaN(v)&&v>0)effBySec[`${sec}|${ds}`]=v<=1?Math.round(v*100):Math.round(v);}
    }
  }

  const recs=[];
  for(const[k,pcs]of Object.entries(byDSS)){
    const[ds,sec,styleNo]=k.split('|');
    recs.push({id:uid(),date:ds,section:sec,lineNo:'Weekly Report',styleNo,pieces:Math.round(pcs),workers:workers[ds]||0,efficiency:effBySec[`${sec}|${ds}`]||0,cartons:0,src:'ref'});
  }
  if(!recs.length)return null;
  recs.sort((a,b)=>a.date.localeCompare(b.date));
  const dates=Object.values(dateCols).sort();
  return{recs,summary:{date:`${dates[0]}～${dates[dates.length-1]}`,section:'Garment/Apron/Napkin',lines:Object.keys(dateCols).length,totalPcs:recs.reduce((s,r)=>s+r.pieces,0),lineNames:dates,_sheet:sheetName,_mode:'cutting-weekly'}};
}

function parseCuttingMonthly(wb, fname, parentFname) {
  const sheetName =
    wb.SheetNames.find(n => /cutting.*shift.*a.*b/i.test(n) || /cutting.*a\+b/i.test(n)) ||
    wb.SheetNames.find(n => /cutting.*shift/i.test(n));
  if (!sheetName) return null;

  const rowsRaw = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], {header:1, defval:null, raw:true});
  const rowsTxt = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], {header:1, defval:null, raw:false});
  if (rowsTxt.length < 8) return null;

  // Dynamically find: header row with "Weekly", week label row, Pro.Min row
  let weeklyRow=-1, weekLblRow=-1, proMinRow=-1, dataSectionRow=-1;
  for (let i = 0; i < Math.min(15, rowsTxt.length); i++) {
    const txt = (rowsTxt[i]||[]).map(c=>String(c||'')).join(' ').toLowerCase();
    if (txt.includes('weekly') && txt.includes('week') && weeklyRow===-1) weeklyRow=i;
    if (txt.includes('feb') || txt.includes('jan') || txt.includes('mar') || txt.includes('apr') ||
        txt.includes('may') || txt.includes('jun') || txt.includes('jul') || txt.includes('aug') ||
        txt.includes('sep') || txt.includes('oct') || txt.includes('nov') || txt.includes('dec')) {
      if (weeklyRow>=0 && weekLblRow===-1) weekLblRow=i;
    }
    if (txt.includes('pro.min') && proMinRow===-1) proMinRow=i;
    if ((txt.includes('napkin') || txt.includes('garment') || txt.includes('apron')) && proMinRow>=0 && dataSectionRow===-1) dataSectionRow=i;
  }
  // Fallback to hardcoded positions if dynamic detection fails
  if (weeklyRow===-1) weeklyRow=4;
  if (weekLblRow===-1) weekLblRow=5;
  if (proMinRow===-1) proMinRow=6;
  if (dataSectionRow===-1) dataSectionRow=7;

  // Extract year from parent filename first, then attachment name, then today
  const yr = (parentFname||'').match(/20\d\d/)?.[0] ||
             (fname||'').match(/20\d\d/)?.[0] ||
             TODAY.slice(0,4);

  // Extract week date columns from week label row
  const weekLabels = [];
  const hdrRow = rowsTxt[weekLblRow] || [];
  for (let ci = 2; ci <= 14; ci += 2) {
    const v = String(hdrRow[ci]||'').trim();
    if (!v) continue;
    const m = v.match(/([A-Za-z]{3})\s+(\d{1,2})[_\-](\d{1,2})/);
    if (m) {
      const mo = MONTHS[m[1].toLowerCase().slice(0,3)];
      if (mo) weekLabels.push({ci, label:v, date:`${yr}-${String(mo).padStart(2,'0')}-${String(m[2]).padStart(2,'0')}`});
    }
  }
  if (!weekLabels.length) return null;

  // Find section rows: scan for Napkin/Apron/Garment after proMinRow
  const secRowMap = {};
  for (let i = dataSectionRow; i < Math.min(dataSectionRow+6, rowsTxt.length); i++) {
    const r = rowsTxt[i]||[];
    const c1 = String(r[1]||'').trim().toLowerCase();
    const c1raw = rowsRaw[i]?.[1];
    if (/napkin/i.test(c1)) secRowMap['Napkin'] = i;
    else if (/apron/i.test(c1)) secRowMap['Apron'] = i;
    else if (/garment/i.test(c1)) secRowMap['Garment'] = i;
  }
  if (!Object.keys(secRowMap).length) return null;

  // Build efficiency records
  const recs = [];
  for (const [sec, rowIdx] of Object.entries(secRowMap)) {
    const rr = rowsRaw[rowIdx] || [];
    for (const {ci, date} of weekLabels) {
      const proMin = parseFloat(rr[ci]);
      const attMin = parseFloat(rr[ci+1]);
      if (isNaN(proMin) || isNaN(attMin) || attMin <= 0) continue;
      const eff = Math.round(proMin / attMin * 100);
      recs.push({id:uid(), date, section:sec, lineNo:'Monthly Summary', styleNo:'', pieces:0, workers:0, efficiency:eff, cartons:0, src:'ref'});
    }
  }
  if (!recs.length) return null;

  return {
    recs,
    summary: {
      date: weekLabels[0]?.date || TODAY,
      section: 'Monthly Summary',
      lines: weekLabels.length,
      totalPcs: 0,
      lineNames: weekLabels.map(w=>w.label),
      _sheet: sheetName,
      _mode: 'cutting-monthly',
      _note: '📊 月報僅含效率資料（無件數）'
    }
  };
}

function parseWorkbook(wb,fname,parentFname){
  let r=parseCuttingDayShift(wb,fname,parentFname);
  if(!r)r=parseCuttingWeekly(wb,fname,parentFname);
  if(!r)r=parseCuttingMonthly(wb,fname,parentFname);
  if(!r)r=parseWeeklyReport(wb,fname);  // sewing format fallback
  if(!r)r=parseVRT(wb,fname);
  if(!r)r=parseStd(wb,fname);
  return r;
}

function parseCuttingDayShift(wb, fname, parentFname) {
  const sheetName =
    wb.SheetNames.find(n => /day.?shift.*a.*b/i.test(n) || /a.*b.*day.?shift/i.test(n)) ||
    wb.SheetNames.find(n => /daily.*output.*day.*shift/i.test(n)) ||
    wb.SheetNames.find(n => /day.*shift/i.test(n) && /daily.*output/i.test(n));
  if (!sheetName) return null;

  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], {header:1, defval:null, raw:false});
  if (rows.length < 5) return null;

  const hRow = rows[3] || [];
  const hasTableNum = hRow.some(c => /table.?number/i.test(String(c||'')));
  const hasActualCut = hRow.some(c => /actual.?qty.?cut|qty.?cut/i.test(String(c||'')));
  if (!hasTableNum || !hasActualCut) return null;

  // Detect column positions from header row
  let colTable=1, colItem=2, colFabric=3, colYdsPcs=4, colTotalYds=5, colPO=6, colStyle=7, colColor=9, colColorCode=10, colSize=11, colPcs=12;
  hRow.forEach((c, ci) => {
    const s = String(c||'').toLowerCase();
    if (/table.?number|table.?no/i.test(s)) colTable=ci;
    if (/^item$|item\s*\(|item\s*-/i.test(s.trim())) colItem=ci;
    if (/type of fabric|织物类型/i.test(s)) colFabric=ci;
    if (/actual\s*yd.?pcs|yd.?pcs/i.test(s)) colYdsPcs=ci;
    if (/total actual yards|total.*yards.*day|total\s*yds/i.test(s)) colTotalYds=ci;
    if (/^po\s*[-–]|^po$|订购/i.test(s.trim())) colPO=ci;
    if (/style.*样式|style\s*$|style\s*-/i.test(s)) colStyle=ci;
    if (/^color\s*[-–]|^color$|颜色/i.test(s.trim()) && !s.includes('code') && !s.includes('标')) colColor=ci;
    if (/color.?code|色标/i.test(s)) colColorCode=ci;
    if (/^size\s*[-–]|^size$|尺寸/i.test(s.trim())) colSize=ci;
    if (/actual.?qty.?cut|qty.?cut/i.test(s)) colPcs=ci;
  });

  // Extract date — NEVER fall back to TODAY (avoid polluting current date)
  let date = null;
  for (let i = 0; i < Math.min(6, rows.length); i++) {
    (rows[i]||[]).forEach(cell => {
      if (!cell || date) return;
      const s = String(cell);
      const asOf = /as\s+of\s+([A-Za-z]{3,})\s+(\d{1,2})[,.\s]+(\d{4})/i.exec(s);
      if (asOf) {
        const mo = MONTHS[asOf[1].toLowerCase().slice(0,3)];
        if (mo) date = `${asOf[3]}-${String(mo).padStart(2,'0')}-${String(asOf[2]).padStart(2,'0')}`;
      }
      if (!date) {
        const m = s.match(/([A-Za-z]{3,})\s+(\d{1,2})[,.\s]+(\d{4})/);
        if (m) { const mo=MONTHS[m[1].toLowerCase().slice(0,3)]; if(mo) date=`${m[3]}-${String(mo).padStart(2,'0')}-${String(m[2]).padStart(2,'0')}`; }
      }
    });
  }
  // Fallback: try extracting date from parent filename (e.g. "Daily_Cutting...as_of_March_14_2026.msg")
  if (!date && parentFname) {
    const pf = (parentFname||'').replace(/_/g,' ');
    const mf = pf.match(/as\s+of\s+([A-Za-z]{3,})\s+(\d{1,2})[,.\s]+(\d{4})/i);
    if (mf) { const mo=MONTHS[mf[1].toLowerCase().slice(0,3)]; if(mo) date=`${mf[3]}-${String(mo).padStart(2,'0')}-${String(mf[2]).padStart(2,'0')}`; }
    // Handle range "March_09-14_2026" → use end date (second number)
    if (!date) { const mr=pf.match(/([A-Za-z]{3,})\s+(\d{1,2})[-_](\d{1,2})[,.\s]+(\d{4})/i); if(mr){const mo=MONTHS[mr[1].toLowerCase().slice(0,3)];if(mo)date=`${mr[4]}-${String(mo).padStart(2,'0')}-${String(mr[3]).padStart(2,'0')}`;} }
  }
  if (!date) return null; // Still no date — refuse to avoid wrong date pollution

  // 12/24: the sheet header is sometimes left over from the previous day's template
  // (e.g. attachment "…as_of_December_21_2026.xlsx" whose header still says "As of December 19").
  // The attachment/e-mail name is then the only correct date. Use it only when it is a few days
  // LATER than the header; any other disagreement holds the file for review.
  const notes = [];
  let hold = false;
  const nameDate = (() => {
    for (const nm of [fname, parentFname]) {
      const pf = String(nm || '').replace(/_/g, ' ');
      const m = pf.match(/as\s+of\s+([A-Za-z]{3,})\s+(\d{1,2})[,.\s]+(\d{4})/i);
      if (m) { const mo = MONTHS[m[1].toLowerCase().slice(0,3)]; if (mo) return `${m[3]}-${String(mo).padStart(2,'0')}-${String(m[2]).padStart(2,'0')}`; }
    }
    return '';
  })();
  if (nameDate && nameDate !== date) {
    const days = (Date.parse(nameDate) - Date.parse(date)) / 864e5;
    if (days > 0 && days <= 7) {
      notes.push(`⚠️ 表頭寫 As of ${date}，檔名是 ${nameDate}；表頭沿用舊範本，採檔名日期 ${nameDate}`);
      date = nameDate;
    } else {
      notes.push(`⛔ 表頭日期 ${date} 與檔名日期 ${nameDate} 不一致，無法判斷，暫不存入`);
      hold = true;
    }
  }

  let defaultSection = 'Garment';
  if ((fname||'').toLowerCase().includes('apron')) defaultSection = 'Apron';
  let curSection = defaultSection;

  // Scan data rows: aggregate pcs + capture fabric info per table+style
  const byKey = {}; // `table|style` → {table, style, section, pcs, fabricItem, fabricType, ydsPerPcs, totalYds}

  for (let i = 4; i < rows.length; i++) {
    const r = rows[i] || [];
    const c0 = String(r[0]||'').trim();
    if (c0) {
      if (/garment/i.test(c0)) curSection = 'Garment';
      else if (/apron/i.test(c0)) curSection = 'Apron';
      else if (/napkin|towel/i.test(c0)) curSection = 'Napkin';
      if (!(colTable < r.length && r[colTable])) continue; // pure section header row
    }
    // Stop at final summary
    const c6 = String(r[6]||'').toLowerCase();
    const c2txt = String(r[2]||'').toLowerCase();
    if (/number of workers|type of product.*产品/.test(c6) || /type of product.*产品/.test(c2txt)) break;

    const tableNo = String(r[colTable]||'').trim();
    const styleNo = String(r[colStyle]||'').trim();
    const pcs = parseFloat(r[colPcs]);
    if (!tableNo || !styleNo || isNaN(pcs) || pcs <= 0) continue;

    const key = `${tableNo}|${styleNo}`;
    if (!byKey[key]) {
      byKey[key] = {
        table: tableNo, style: styleNo, section: curSection, pcs: 0,
        fabricItem: String(r[colItem]||'').trim(),
        fabricType: String(r[colFabric]||'').trim(),
        po: String(r[colPO]||'').trim(),
        color: String(r[colColor]||'').trim(),
        colorCode: String(r[colColorCode]||'').trim(),
        size: String(r[colSize]||'').trim(),
        ydsPerPcs: parseFloat(r[colYdsPcs])||0,
        totalYds: 0
      };
    }
    byKey[key].pcs += pcs;
    byKey[key].totalYds += parseFloat(r[colTotalYds])||0;
  }
  if (!Object.keys(byKey).length) return null;

  // ── Per-section efficiency: col9=Napkin, col10=Apron, col11=Garment ────────
  // Find header row with "Napkin (Pcs)" and "Apron (Pcs)" to confirm col mapping
  let colNapkin=9, colApron=10, colGarment=11;
  const effBySection = {}; // section → eff%
  let totalWorkers = 0;
  let sheetSub = null; // the sheet's own "Sub-Total Daily Output/Pcs" row: {Napkin, Apron, Garment, total}

  for (let i = Math.floor(rows.length * 0.6); i < rows.length; i++) {
    const r = rows[i] || [];
    const c6 = String(r[6]||'').trim().toLowerCase();

    if (!sheetSub && /sub-?total daily output/i.test(c6)) {
      const num = ci => { const v = parseFloat(String(r[ci] ?? '').replace(/,/g, '')); return isNaN(v) ? 0 : v; };
      sheetSub = { Napkin: num(colNapkin), Apron: num(colApron), Garment: num(colGarment), total: num(colGarment + 1) };
    }

    // Find the summary header row to confirm column positions
    const rowTxt = r.map(c=>String(c||'')).join(' ');
    if (/napkin.*apron.*garment/i.test(rowTxt)) {
      r.forEach((c, ci) => {
        const s = String(c||'').toLowerCase();
        if (/napkin/i.test(s)) colNapkin = ci;
        else if (/apron/i.test(s)) colApron = ci;
        else if (/garment|服装/i.test(s)) colGarment = ci;
      });
    }

    // Workers (regular, not OT)
    if (/number of workers/.test(c6) && !/\(ot\)/.test(c6)) {
      const v = parseFloat(r[colGarment]||r[12]||0);
      if (!isNaN(v) && v > 0) totalWorkers = v;
    }

    // Per-section daily efficiency
    if (/daily achieve efficiency/i.test(c6)) {
      const getEff = ci => { const v=parseFloat(r[ci]); return isNaN(v)?0:v<=1?Math.round(v*100):Math.round(v); };
      effBySection['Napkin']  = getEff(colNapkin);
      effBySection['Apron']   = getEff(colApron);
      effBySection['Garment'] = getEff(colGarment);
    }
  }

  // Build records
  const recs = [];
  Object.values(byKey).forEach(({table, style, section, pcs, fabricItem, fabricType, po, color, colorCode, size, ydsPerPcs, totalYds}, idx) => {
    recs.push({
      id: uid(), date, section,
      lineNo: table,
      styleNo: style,
      po,
      pieces: Math.round(pcs),
      workers: idx === 0 ? totalWorkers : 0,
      efficiency: effBySection[section] || 0,
      cartons: 0,
      fabricItem,
      fabricType,
      color,
      colorCode,
      size,
      ydsPerPcs: Math.round(ydsPerPcs * 1000) / 1000,
      totalYds: Math.round(totalYds * 10) / 10
    });
  });

  // ── Supplement from Summary (A&B) sheet ─────────────────────────────────
  // Only supplement sections that have ZERO detail rows (e.g. Apron not filled in detail)
  const sumSheet = wb.SheetNames.find(n => /summary.*a.*b|a.*b.*summary/i.test(n));
  if (sumSheet) {
    const sumRows = XLSX.utils.sheet_to_json(wb.Sheets[sumSheet], {header:1, defval:null, raw:false});
    // Find section+style table header
    let sumHdrRow = -1;
    for (let i = 0; i < Math.min(55, sumRows.length); i++) {
      const r = sumRows[i] || [];
      const txt = r.map(c=>String(c||'')).join(' ').toLowerCase();
      if (txt.includes('type') && txt.includes('style') && txt.includes('qty')) {
        sumHdrRow = i; break;
      }
    }
    if (sumHdrRow >= 0) {
      // Which sections have 0 pcs in detail?
      const detailPcsBySec = {};
      recs.forEach(r => { detailPcsBySec[r.section]=(detailPcsBySec[r.section]||0)+r.pieces; });
      const SECS = {apron:'Apron', garment:'Garment', napkin:'Napkin', top:'Napkin', bottom:'Garment', bag:'Napkin'};
      // Track styles added from summary to avoid re-adding
      const sumStyles = new Set();
      const extra = [];
      for (let i = sumHdrRow + 1; i < sumRows.length; i++) {
        const r = sumRows[i] || [];
        const c1 = String(r[1]||'').trim();
        const c2 = String(r[2]||'').trim();
        const c3 = parseFloat(String(r[3] ?? '').replace(/,/g, ''));
        if (!c2 || isNaN(c3) || c3 <= 0) continue;
        if (/^total$/i.test(c2) || /^-$/.test(c2)) break;
        const sec = SECS[c1.toLowerCase()] || 'Garment';
        // Only add for sections missing from detail AND not already added from summary
        if (!(detailPcsBySec[sec] > 0) && !sumStyles.has(c2)) {
          extra.push({
            id: uid(), date, section: sec,
            lineNo: 'Summary', styleNo: c2, po: '', color: '', size: '',
            pieces: Math.round(c3), workers: 0,
            efficiency: effBySection[sec] || 0,
            cartons: 0, src: 'summary'
          });
          sumStyles.add(c2);
        }
      }
      // 12/24: the hidden Summary (A&B) sheet often keeps quantities from earlier days
      // (e.g. Apron 8,200 / Napkin 47,476 on days the cutting sheet shows 0). When the
      // sheet has its own Sub-Total row, a section is supplemented only if that row shows
      // pieces for it and the Summary rows add up to exactly that number.
      if (sheetSub) {
        const bySec = {};
        extra.forEach(x => { bySec[x.section] = (bySec[x.section] || 0) + x.pieces; });
        for (const sec of Object.keys(bySec)) {
          if ((sheetSub[sec] || 0) > 0 && bySec[sec] === Math.round(sheetSub[sec])) {
            recs.push(...extra.filter(x => x.section === sec));
          } else {
            notes.push(`Summary 分頁 ${sec} ${bySec[sec].toLocaleString()} 件與日報小計 ${Math.round(sheetSub[sec] || 0).toLocaleString()} 不符，不採用（舊資料）`);
          }
        }
      } else {
        recs.push(...extra);
      }
    }
  }

  if (!recs.length) return null;
  const tables = [...new Set(recs.map(r=>r.lineNo))];
  const totalPcs = recs.reduce((s,r)=>s+r.pieces, 0);
  // Reconcile with the sheet's own Sub-Total row; any difference holds the whole file.
  let check = null;
  if (sheetSub) {
    const got = {};
    recs.forEach(r => { got[r.section] = (got[r.section] || 0) + r.pieces; });
    const want = Math.round(sheetSub.total || (sheetSub.Napkin + sheetSub.Apron + sheetSub.Garment));
    const bad = ['Napkin', 'Apron', 'Garment'].filter(s => (got[s] || 0) !== Math.round(sheetSub[s] || 0));
    check = { sheetTotal: want, parsedTotal: totalPcs, ok: totalPcs === want && !bad.length };
    if (check.ok) notes.push(`✓ 與原件小計一致：${want.toLocaleString()} 件`);
    else { hold = true; notes.push(`⛔ 讀出 ${totalPcs.toLocaleString()} 件，原件小計 ${want.toLocaleString()} 件（${bad.join('、') || '合計'}不符），暫不存入`); }
  }
  return {
    recs,
    summary: {
      date, section: defaultSection,
      lines: tables.length,
      totalPcs,
      lineNames: tables.slice(0,10),
      _sheet: sheetName,
      _mode: 'dayshift',
      _check: check,
      _hold: hold,
      _note: notes.join('；')
    }
  };
}

function mergeCuttingImport(before,pendingRecs){const r=VRTInboxContent.mergeDaily('cutting',before,pendingRecs);const keys=new Set(pendingRecs.map(x=>VRTInboxContent.rowKey('cutting',x)));return {...r,next:r.records,importDates:new Set(),newRows:r.records.filter(x=>keys.has(VRTInboxContent.rowKey('cutting',x)))};}
/* Verified family: dated tabs within a VRT DAILY CUTTING REPORT workbook.
   No source rows are aggregated or rounded; anomalies prevent cloud import. */
function parseCuttingDateTabs(wb) {
  const normalize=v=>String(v??'').trim().replace(/\s+/g,' ').toLowerCase();
  const text=v=>String(v??'').trim();
  const tab=/^(\d{1,2})-(\d{1,2})(?: \((\d+)\))?$/;
  const nameIs=v=>normalize(v)==='vrt daily cutting report';
  const cols=['fabric item','erp code','erp selfkey#','po','style','erp color#','size','qty','plan to use','acutal qty','loss %','yds/unit','pcs/layer','length','marker eff','cutting table #','cutter id','total yds','','type of product','kg/roll','shortage','fabric damage','remark'];
  const summaryCols=['no','item','erp code','description','type','customer','quantity','roll','unit','quality','comment'];
  const prefix=(row,headers)=>headers.every((v,i)=>normalize(row?.[i])===v);
  const titles=new Map((wb.SheetNames||[]).filter(n=>tab.test(n)).map(n=>[n,XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:null,blankrows:true})]));
  if(![...titles].some(([n,r])=>!tab.exec(n)[3]&&r.slice(0,12).some(row=>row.some(nameIs))))return null;
  const held=[],ancillary=[],accounting=[],recs=[];
  const serialDate=v=>{
    if(!Number.isInteger(v)||v<61||v>2958465||wb.Workbook?.WBProps?.date1904)return '';
    return new Date((v-25569)*86400000).toISOString().slice(0,10);
  };
  const iso=(v,match)=>v&&+v.slice(5,7)===+match[1]&&+v.slice(8,10)===+match[2];
  const currentMonths=new Set();
  const summaries=[];
  for(const n of wb.SheetNames){
    const mt=tab.exec(n);
    const a=titles.get(n)||XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:null,blankrows:true});
    const header=a.findIndex(row=>prefix(row,cols));
    if(!mt){
      if(a.slice(0,8).some(row=>normalize(row[0])==='fabric summary')&&a.slice(0,12).some(row=>prefix(row,summaryCols))){
        ancillary.push({sheet:n,kind:'FABRIC_SUMMARY_NOT_CUTTING'});
      }else if(a.some(r=>r.some(v=>v!=null&&v!==''))){
        held.push({sheet:n,reason:'CUTTING_UNRECOGNIZED_NONEMPTY_TAB'});
      }else ancillary.push({sheet:n,kind:'EMPTY_TAB'});
      continue;
    }
    const title=header>=0&&a.slice(0,header).some(row=>row.some(nameIs));
    const dates=title?a.slice(0,header).flatMap(row=>row.flatMap((v,i)=>normalize(v)==='date:'?[serialDate(row[i+1])]:[])):[];
    const d=dates.length===1?dates[0]:'';
    if(!title||!iso(d,mt)){held.push({sheet:n,reason:'CUTTING_TITLE_HEADERS_OR_DATE_MISMATCH'});continue;}
    if(!mt[3])currentMonths.add(d.slice(0,7));
    summaries.push({n,a,header,d,copy:!!mt[3]});
  }
  const month=currentMonths.size===1?[...currentMonths][0]:'';
  if(!month)held.push({sheet:null,reason:'CUTTING_MONTH_UNRESOLVED'});
  for(const {n,a,header,d,copy} of summaries){
    if(copy&&month&&d.slice(0,7)<month){
      ancillary.push({sheet:n,date:d,kind:'OLDER_COPY_OUTSIDE_CURRENT_REPORT_MONTH'});
      continue;
    }
    if(copy||!month||d.slice(0,7)!==month){
      held.push({sheet:n,reason:'CUTTING_AMBIGUOUS_DATE_TAB'});continue;
    }
    const footer=a.findIndex((row,index)=>index>header&&normalize(row[0])==='total');
    if(footer<0||typeof a[footer][7]!=='number'||!Number.isFinite(a[footer][7])){
      held.push({sheet:n,reason:'CUTTING_FOOTER_TOTAL_MISSING'});continue;
    }
    const rows=a.slice(header+1,footer);
    const seen=new Set(),issues=new Set(),parsed=[];
    let qty=0,detailRows=0;
    for(let index=0;index<rows.length;index++){
      const r=rows[index];
      const populated=[0,1,2,3,4,5,6,7,8,9,12,15,16,19].some(i=>r[i]!=null&&r[i]!=='');
      if(!populated)continue;
      const q=r[7];
      if(!text(r[0])||!text(r[1])||!text(r[3])||!text(r[4])||!text(r[5])||!text(r[6])||!text(r[12])||!text(r[15])||!text(r[19])||typeof q!=='number'||!Number.isFinite(q)||q<0){
        issues.add('CUTTING_DETAIL_ROW_INVALID');continue;
      }
      qty+=q;detailRows++;
      if(!Number.isInteger(q))issues.add('CUTTING_FRACTIONAL_PIECE_QUANTITY');
      // Never identify a physical lay by spreadsheet row number. Distinct
      // fabric/marker/table layouts must not be overwritten as one record.
      const operation=JSON.stringify([r[0],r[1],r[12],r[13],r[15]].map(text));
      const k=JSON.stringify([d,r[19],r[4],r[3],r[2],r[5],r[6],operation].map(normalize));
      if(seen.has(k))issues.add('CUTTING_AMBIGUOUS_LAY_IDENTITY');
      seen.add(k);
      parsed.push({date:d,section:text(r[19]),lineNo:'Daily Cutting',styleNo:text(r[4]),po:text(r[3]),selfKey:text(r[2]),color:text(r[5]),colorCode:text(r[5]),size:text(r[6]),fabricItem:text(r[0]),erpCode:text(r[1]),pieces:q,ydsPerPcs:typeof r[11]==='number'?r[11]:null,operation,sourceSheet:n,sourceRow:header+index+2});
    }
    const matches=Math.abs(qty-a[footer][7])<=1e-7;
    if(!matches||!detailRows)issues.add('CUTTING_FOOTER_TOTAL_MISMATCH');
    accounting.push({sheet:n,date:d,detailRows,detailQty:qty,sourceTotal:a[footer][7],matches});
    if(issues.size){held.push(...[...issues].map(reason=>({sheet:n,reason})));continue;}
    recs.push(...parsed);
  }
  return {recs,held,sourceAccounting:{format:'vrt-cutting-date-tabs-v1',month,included:accounting,ancillary}};
}
