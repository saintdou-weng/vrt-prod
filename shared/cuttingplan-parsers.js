/* 裁剪計畫解析（2026-12-26 從 cutting_plan_v2.html 搬出來）：網頁匯入和公司電腦背景匯入共用同一套，結果才會一致。 */
function num(v){ const n=Number(String(v??'').replace(/[, ]/g,'')); return isFinite(n)?n:0; }
function clean(v){ return v==null?'':String(v).trim(); }
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,5); }

function normalizeDate(d){ if(!d) return '';
  const m=String(d).match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if(!m) return String(d);
  return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`; }
function getMaxDate(arr){ return [...new Set((arr||[]).map(r=>normalizeDate(r.date)).filter(Boolean))].sort().pop()||''; }

// Dedup key: date|po|selfKey|style|color|size|fabric
function recKey(r){ return [normalizeDate(r.date),clean(r.po),clean(r.selfKey),clean(r.style),clean(r.color),clean(r.size),clean(r.erpFab)].join('|'); }
function recHash(s){let h=2166136261>>>0;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(36)}
function dedupAndNorm(all){
  const map=new Map();
  (all||[]).forEach(r=>{ const x={...r,date:normalizeDate(r.date)},k=recKey(x);x.id='cutplan_'+recHash(k);
    if(!map.has(k)) map.set(k,x);
    else { const ex=map.get(k); map.set(k,{...ex,actualQty:Math.max(num(ex.actualQty),num(x.actualQty))}); } });
  return [...map.values()];
}

const COLMAP = [
  ['date',       ['cut date','cutting date','date','日期','plan date']],
  ['erpFab',     ['erp fab','erp','fab code','fab','erpfab']],
  ['fabric',     ['fabric type','fabric','material','布種','布料','面料']],
  ['po',         ['po','p/o','po no','order no','po#','po number']],
  ['selfKey',    ['self key','selfkey','self-key','self_key']],
  ['style',      ['style','style no','style#','款號','款式','art no','article']],
  ['color',      ['color','colour','顏色','色']],
  ['colorCode',  ['color code','colour code','color#','色號']],
  ['size',       ['size','尺寸','sz']],
  ['orderQty',   ['order qty','order quantity','order','qty','quantity','數量','訂單量','order pcs']],
  ['planQty',    ['plan qty','planned qty','plan','plan quantity','計畫量','plan pcs']],
  ['actualQty',  ['actual qty','actual','cut qty','output','實裁','actual pcs','cut output']],
  ['totalYards', ['total yards','total yard','yards','yard','fabric used','consumption','總碼數','用布']],
  ['addPct',     ['adding percent','adding percent %','add %','adding %','allowance','adding','add percent']],
  ['bundle',     ['bundle','bundle size','紮','紮數','bdl']],
  ['ydPerPc',    ['yd/pc','yard per pc','yd per pc','yard/pc','碼/件']],
  ['markerEff',  ['efficency','efficiency','marker eff','marker efficiency','嘜架效率','效率','eff','eff%']],
  ['markerSize', ['size in marker','marker','marker ratio','marker size','嘜架','嘜架配比']],
  ['markerLen',  ['length','marker length','mkr length','嘜長','嘜架長度']],
  ['layer',      ['layer','layers','ply count','層','層數']],
  ['ply',        ['ply','plies','疊層']],
  ['table',      ['cutting table','table','裁床','裁台','table no']],
  ['operator',   ['operator','cutter','操作員','裁剪員','worker']],
  ['remark',     ['remark','remarks','note','notes','備註','memo']],
];
function canonField(headerText){
  const h=clean(headerText).toLowerCase().replace(/[\s_]+/g,' ').replace(/[%]/g,'').trim();
  if(!h) return null;
  for(const [field,syns] of COLMAP){
    for(const s of syns){ const sc=s.toLowerCase().replace(/[\s_]+/g,' ').replace(/[%]/g,'').trim();
      if(h===sc) return field; }
  }
  for(const [field,syns] of COLMAP){
    for(const s of syns){ const sc=s.toLowerCase().replace(/[\s_]+/g,' ').replace(/[%]/g,'').trim();
      if(sc.length>=3 && (h.includes(sc)||sc.includes(h))) return field; }
  }
  return null;
}
function parseAnyDate(str, fallback){
  if(!str) return fallback||'';
  // DD/MM/YYYY or D/M/YYYY  (Cambodia / intl)
  let m=String(str).match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if(m){ let d=+m[1],mo=+m[2],y=+m[3]; if(y<100) y+=2000;
    if(mo>12 && d<=12){ const t=d; d=mo; mo=t; }   // swap if needed
    if(d>=1&&d<=31&&mo>=1&&mo<=12) return `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`; }
  m=String(str).match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
  if(m) return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  return fallback||'';
}
function effToPct(v){ const n=num(v); if(!n) return 0; return n<=1 ? Math.round(n*1000)/10 : Math.round(n*10)/10; }

// Parse one workbook → {recs, summary[]}
function parseCuttingWorkbook(wb, fname){
  const fileMonth = (()=>{ const f=(fname||'').toUpperCase();
    const mo={JAN:1,FEB:2,MAR:3,APR:4,MAY:5,JUN:6,JUNE:6,JUL:7,JULY:7,AUG:8,SEP:9,OCT:10,NOV:11,DEC:12};
    for(const k in mo){ if(f.includes(k)) return mo[k]; } return null; })();
  const fileYear = (()=>{ const m=(fname||'').match(/20\d{2}/); return m?+m[0]:new Date().getFullYear(); })();
  const allRecs=[]; const summaries=[]; const held=[]; const notes=[];
  wb.SheetNames.forEach(sn=>{
    const ws=wb.Sheets[sn]; if(!ws) return;
    const rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:null,blankrows:true});
    if(!rows.length) return;
    // 1. find sheet date from "CUTTING PLAN <date>" in first ~3 rows
    let sheetDate='';
    for(let i=0;i<Math.min(4,rows.length);i++){
      const joined=(rows[i]||[]).map(c=>clean(c)).join(' ');
      const m=joined.match(/(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})/);
      if(/CUT(?:TING)?\s*PLAN/i.test(joined) && m){ sheetDate=parseAnyDate(m[1]); break; }
      if(m && !sheetDate) sheetDate=parseAnyDate(m[1]);
    }
    /* 2026-12-26 Paul「不能漏匯」：複製前一天的分頁、忘了改表頭日期（例：12 月檔「14」分頁表頭仍寫 10/12、11 月檔「27」分頁寫 26/11）。
       只有在「表頭那一天另有自己的分頁」且分頁號碼是同一個月的有效日子、比表頭晚 1–7 天時，才改用分頁號碼的日期；其他衝突照樣攔下。 */
    if(sheetDate&&/^\d{1,2}$/.test(sn.trim())&&Number(sn)!==Number(sheetDate.slice(-2))){
      const day=Number(sn),head=Number(sheetDate.slice(-2)),last=new Date(Date.UTC(+sheetDate.slice(0,4),+sheetDate.slice(5,7),0)).getUTCDate();
      const owner=wb.SheetNames.some(x=>x!==sn&&/^\d{1,2}$/.test(x.trim())&&Number(x)===head);
      if(owner&&day>head&&day-head<=7&&day<=last){const was=sheetDate;sheetDate=sheetDate.slice(0,8)+String(day).padStart(2,'0');notes.push(sn+'：表頭日期 '+was+' 是複製前一天沒改，改用分頁日期 '+sheetDate);}
      else{held.push(sn+'：日期不一致 / date conflict ('+sheetDate+')');return;}
    }
    if(!sheetDate && fileMonth){ const d=parseInt(sn,10);
      if(d>=1&&d<=31) sheetDate=`${fileYear}-${String(fileMonth).padStart(2,'0')}-${String(d).padStart(2,'0')}`; }
    // 2. find header row (row with >=4 recognized columns)
    let headerRow=-1, colMap={};
    for(let i=0;i<Math.min(8,rows.length);i++){
      const cells=rows[i]||[]; const map={}; let hits=0;
      cells.forEach((c,ci)=>{ const f=canonField(c); if(f && map[f]===undefined){ map[f]=ci; hits++; } });
      if(hits>=4){ headerRow=i; colMap=map; break; }
    }
    if(headerRow<0) return;
    /* 配色口袋／圍裙／斜布條等不是「某一天」的補充分頁：本來就沒有日期、不是每日計畫，列為參考、不擋匯入。日期號碼分頁卻沒有日期才攔下。 */
    if(!sheetDate&&colMap.date===undefined){if(/^\d{1,2}$/.test(sn.trim()))held.push(sn+'：未標日期 / no plan date');else notes.push(sn.trim()+'：沒有日期的補充分頁，不算每日計畫（未匯入）');return;}
    const get=(row,field)=>{ const ci=colMap[field]; return ci===undefined?null:row[ci]; };
    let cnt=0;
    for(let i=headerRow+1;i<rows.length;i++){
      const row=rows[i]||[]; if(!row.length) continue;
      const joined=row.map(c=>clean(c)).join(' ').toLowerCase();
      if(joined.includes('total piece') || joined.includes('total pcs')) continue; // summary row
      const po=clean(get(row,'po')), style=clean(get(row,'style')), selfKey=clean(get(row,'selfKey'));
      const orderQty=num(get(row,'orderQty'));
      const size=clean(get(row,'size'));
      // valid data row: needs an order qty and an identifier
      if(!(orderQty>0) ) continue;
      if(!po && !style && !selfKey) continue;
      const rdate = get(row,'date') ? (parseAnyDate(get(row,'date'),sheetDate)||sheetDate) : sheetDate;
      if(!rdate) continue;
      const planQty = num(get(row,'planQty'))||orderQty;
      const rec={ id:uid(), date:rdate,
        erpFab:clean(get(row,'erpFab')), fabric:clean(get(row,'fabric')),
        po, selfKey, style, color:clean(get(row,'color')), colorCode:clean(get(row,'colorCode')), size,
        orderQty, planQty, actualQty:num(get(row,'actualQty')),
        totalYards:num(get(row,'totalYards')), addPct:num(get(row,'addPct')),
        bundle:num(get(row,'bundle')), ydPerPc:num(get(row,'ydPerPc')),
        markerEff:effToPct(get(row,'markerEff')), markerSize:clean(get(row,'markerSize')),
        markerLen:num(get(row,'markerLen')), layer:num(get(row,'layer')), ply:num(get(row,'ply')),
        table:clean(get(row,'table')), operator:clean(get(row,'operator')), remark:clean(get(row,'remark')) };
      allRecs.push(rec); cnt++;
    }
    if(cnt>0){ const ds=[...new Set(allRecs.filter(r=>r._sn===sn).map(r=>r.date))];
      summaries.push({ sheet:sn, date:sheetDate||'(多日)', rows:cnt,
        pos:[...new Set(allRecs.slice(-cnt).map(r=>r.po))] }); }
  });
  if(!allRecs.length&&!held.length) return null;
  return { recs:sumSameFileRows(allRecs), summaries, held, notes };
}

/* 2026-12-26：同一份檔、同一天、同款同色同尺寸分兩行寫（例：100＋150）＝兩床，要相加；以前只留第一行，件數會少。 */
function sumSameFileRows(recs){
  const map=new Map();
  for(const r of recs){ const k=recKey(r),old=map.get(k);
    if(!old){ map.set(k,r); continue; }
    for(const f of ['orderQty','planQty','actualQty','totalYards'])old[f]=Math.round((num(old[f])+num(r[f]))*1000)/1000;
    for(const f of ['markerSize','table','operator','remark'])if(r[f]&&r[f]!==old[f])old[f]=[old[f],r[f]].filter(Boolean).join(' / ');
  }
  return [...map.values()];
}
/* 改期（2026-12-26 Paul「不會錯亂」）：同一 PO／款／色／尺寸／布，新檔裡那一天的分頁已經沒有它、卻出現在另一天＝生管改了日期。
   把原本那筆移到新日期（保留實裁量），不再多一筆。只在「舊日期的分頁也在這份檔裡」而且舊、新各只有一筆時才移，其他一律保留。 */
function movedCutPlanRows(map,incoming){
  const inKeys=new Set(incoming.map(recKey)),days=new Set(incoming.map(r=>normalizeDate(r.date))),who=r=>recKey({...r,date:''});
  const olds=new Map(),news=new Map(),put=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v)};
  for(const [k,r] of map)if(!inKeys.has(k)&&days.has(normalizeDate(r.date)))put(olds,who(r),[k,r]);
  for(const r of incoming)if(!map.has(recKey(r)))put(news,who(r),r);
  const moves=[];
  for(const [w,o] of olds){const n=news.get(w);if(o.length!==1||!n||n.length!==1||n[0].date.slice(0,7)!==normalizeDate(o[0][1].date).slice(0,7))continue;moves.push({from:o[0][0],old:o[0][1],to:n[0]});}
  return moves;
}
function updateCutPlanRows(previous,incoming){
  const map=new Map(dedupAndNorm(previous).map(r=>[recKey(r),r]));
  const fresh=dedupAndNorm(incoming);
  for(const m of movedCutPlanRows(map,fresh)){map.delete(m.from);map.set(recKey(m.to),{...m.old,date:m.to.date,id:m.to.id});}
  const fields=['fabric','colorCode','orderQty','planQty','totalYards','addPct','bundle','ydPerPc','markerEff','markerSize','markerLen','layer','ply','table','operator','remark'];
  for(const r of fresh){const key=recKey(r),old=map.get(key);if(!old){map.set(key,r);continue;}
    const patch={};for(const f of fields){const v=r[f];if(v!==null&&v!==undefined&&v!==''&&v!==0)patch[f]=v;}map.set(key,{...old,...patch});}
  return [...map.values()];
}
