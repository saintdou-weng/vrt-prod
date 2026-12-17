/* Extracted unchanged from orders_v3.html; shared by web and Node. */
function fnv32(str){let h=2166136261>>>0;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)}return ('00000000'+(h>>>0).toString(16)).slice(-8)}

const wkUid=(asOf,customer)=>'wk_'+fnv32(String(asOf||'')+'|'+canonicalCustomer(customer));

const wkUidOf=w=>w&&(w.uid||wkUid(normalizeWeeklyDate(w.as_of_date,w.source_file||'')||w.as_of_date,w.customer));

const impUidOf=i=>i&&(i.uid||('imp_'+fnv32(String(i.type||'')+'|'+String(i.file_hash||'')+'|'+String(i.file_name||i.subject||'')+'|'+String(i.as_of||i.po_number||''))));

const audUidOf=a=>{if(!a)return '';if(a.uid)return a.uid;const o={};for(const k of Object.keys(a).sort())if(k!=='id'&&k!=='uid')o[k]=a[k];return 'aud_'+fnv32(JSON.stringify(o))};

const DateEngine=(()=>{
  // 月份字典：三字母與全名
  const MON={JAN:1,FEB:2,MAR:3,APR:4,MAY:5,JUN:6,JUL:7,AUG:8,SEP:9,OCT:10,NOV:11,DEC:12,
    JANUARY:1,FEBRUARY:2,MARCH:3,APRIL:4,JUNE:6,JULY:7,AUGUST:8,SEPTEMBER:9,OCTOBER:10,NOVEMBER:11,DECEMBER:12};
  /** 兩位數年份補成四位數（70 以下視為 20xx） */
  const yy=n=>{n=+n;return n<100?(n<70?2000+n:1900+n):n;};
  const pad=n=>String(n).padStart(2,'0');
  /** 以 Y/M/D 直接組 ISO 字串，避免時區位移 */
  const iso=(y,m,d)=>`${y}-${pad(m)}-${pad(d)}`;
  /**
   * 將任何支援的日期方言正規化為 ISO 'YYYY-MM-DD'，無法辨識回傳 null。
   * 支援：23-AUG-26 / 09-JAN-2026 / 23 Aug 2026 / June 12 2026 / Aug 23, 2026
   *       2026/08/23 / 2026-08-23 / 08/23/2026 / 06-17-2026 / 10/3/2025 / 23.08.2026
   */
  function normalize(raw){
    if(raw==null)return null;
    const s=String(raw).trim();
    if(!s)return null;
    let m;
    // 23-AUG-26 或 09-JAN-2026（日-月名-年）
    if((m=s.match(/^(\d{1,2})[-\s]([A-Za-z]{3,})[-\s.]*(\d{2,4})$/))){const mo=MON[m[2].toUpperCase()];if(mo)return iso(yy(m[3]),mo,+m[1]);}
    // June 12 2026 / Aug 23, 2026（月名-日-年）
    if((m=s.match(/^([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})$/))){const mo=MON[m[1].toUpperCase()];if(mo)return iso(+m[3],mo,+m[2]);}
    // 23 Aug 2026（日-月名-年）
    if((m=s.match(/^(\d{1,2})\s+([A-Za-z]{3,})\.?\s+(\d{4})$/))){const mo=MON[m[2].toUpperCase()];if(mo)return iso(+m[3],mo,+m[1]);}
    // 2026/08/23 或 2026-08-23（ISO 樣式）
    if((m=s.match(/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})$/)))return iso(+m[1],+m[2],+m[3]);
    // 08/23/2026 / 06-17-2026 / 10/3/2025（美式 m/d/y）；23.08.2026（歐式 d.m.y，以「點」判斷）
    if((m=s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/))){
      const dot=s.includes('.');
      let a=+m[1],b=+m[2],y=yy(m[3]),mo,d;
      if(dot){d=a;mo=b;}else{mo=a;d=b;}
      if(mo>12&&d<=12){const t=mo;mo=d;d=t;}            // 月份不可能 >12 → 互換
      if(mo>=1&&mo<=12&&d>=1&&d<=31)return iso(y,mo,d);
    }
    return null;
  }
  /** 由 ISO 日期推導週期欄位（本地，FY 預設四月起算） */
  function parts(isoDate){
    if(!isoDate)return{year:null,month:null,quarter:null,week:null,isoWeek:null,fiscalMonth:null,fiscalQuarter:null};
    const [y,mo,d]=isoDate.split('-').map(Number);
    const q=Math.floor((mo-1)/3)+1;
    const t=new Date(y,mo-1,d);
    const day=(t.getDay()+6)%7;t.setDate(t.getDate()-day+3);
    const firstThu=new Date(t.getFullYear(),0,4);
    const isoW=1+Math.round(((t-firstThu)/86400000-3+((firstThu.getDay()+6)%7))/7);
    const fm=((mo-4+12)%12)+1, fq=Math.floor((fm-1)/3)+1;
    return{year:y,month:mo,quarter:q,week:isoW,isoWeek:`${t.getFullYear()}-W${pad(isoW)}`,fiscalMonth:fm,fiscalQuarter:fq};
  }
  return{normalize,parts};
})();

function normalizeWeeklyDate(raw,fileName=''){
  const mon={JAN:1,FEB:2,MAR:3,APR:4,MAY:5,JUN:6,JUL:7,AUG:8,SEP:9,OCT:10,NOV:11,DEC:12,JANUARY:1,FEBRUARY:2,MARCH:3,APRIL:4,JUNE:6,JULY:7,AUGUST:8,SEPTEMBER:9,OCTOBER:10,NOVEMBER:11,DECEMBER:12};
  const pad=n=>String(n).padStart(2,'0'),yy=y=>+y<100?2000+(+y):+y;
  const parseOne=(v)=>{
    const s=String(v||'').replace(/^AS OF\s*/i,'').trim();if(!s)return null;
    let m=s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
    if(m){const y=+m[1],mo=+m[2],d=+m[3];if(mo>=1&&mo<=12&&d>=1&&d<=31)return `${y}-${pad(mo)}-${pad(d)}`}
    m=s.match(/(JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|JUL(?:Y)?|AUG(?:UST)?|SEP(?:TEMBER)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)[-\s\/.](\d{1,2})[-\s\/.](\d{2,4})/i);
    if(m){const mo=mon[m[1].toUpperCase()],d=+m[2],y=yy(m[3]);if(mo&&d>=1&&d<=31)return `${y}-${pad(mo)}-${pad(d)}`}
    m=s.match(/(?:^|\b)(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})(?:\b|$)/);
    if(m){const mo=+m[1],d=+m[2],y=yy(m[3]);if(mo>=1&&mo<=12&&d>=1&&d<=31)return `${y}-${pad(mo)}-${pad(d)}`}
    return null;
  };
  const rr=parseOne(raw), ff=parseOne(String(fileName||'').replace(/_/g,' '));
  if(rr&&ff){
    const yr=Number(rr.slice(0,4)), yf=Number(ff.slice(0,4));
    if(Math.abs(yr-yf)>=1 && /20\d{2}/.test(String(fileName||''))) return ff;
    return rr;
  }
  return rr||ff||DateEngine.normalize(raw);
}

function canonicalCustomer(v){let s=String(v||'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();if(/AMERICAN DAWN|\bADI\b/.test(s))return'ADI';if(/WHITE PLAINS|\bWPL\b/.test(s))return'WPL';if(/NORTHERN UNIFORM|\bNU\b/.test(s))return'NU';if(/ALSCO.*MALAYSIA/.test(s))return'ALSCO MALAYSIA';if(/ALSCO.*(SINGAPORE|PTE)/.test(s))return'ALSCO SINGAPORE';if(/AUSTRALIAN LINEN|\bALS\b/.test(s))return'ALS';if(/LECHNER/.test(s))return'LECHNER';if(/MAGNUS/.test(s))return'MAGNUS';if(/VESTIS/.test(s))return'VESTIS';if(/DICKSON/.test(s))return'DICKSON';return s}

function parseWeekly(buf,asOf,fileName=''){
  asOf=normalizeWeeklyDate(asOf,fileName)||'';
  const wb=XLSX.read(new Uint8Array(buf),{type:'array'});
  const wsn=wb.SheetNames.find(n=>n.toLowerCase().includes('backlog')||n.toLowerCase().includes('summary'))||wb.SheetNames[0];
  const rows=XLSX.utils.sheet_to_json(wb.Sheets[wsn],{header:1,defval:null});
  for(const row of rows.slice(0,8)){const c=(row||[]).find(c=>typeof c==='string'&&c.toUpperCase().includes('AS OF'));if(c&&!asOf)asOf=normalizeWeeklyDate(c,fileName)||asOf;}
  asOf=normalizeWeeklyDate(asOf,fileName)||asOf;
  let hr=-1;for(let i=0;i<rows.length;i++)if((rows[i]||[]).some(c=>typeof c==='string'&&c.includes('CUSTOMER'))){hr=i;break;}
  if(hr===-1)return null;
  const skip=new Set(['CUSTOMER','Total Order Backlog','Total Ratio','GRAND TOTAL','AVR.','DAY TO','WEEK TO','TOTAL MIN','EST AVR','TOTAL MIN PRODUCE WEEK 1','TOTAL MIN PRODUCE WEEK 2','TOTAL MIN PRODUCE WEEK 3','TOTAL MIN PRODUCE WEEK 4','TOTAL MIN PRODUCE WEEK 5','GRAND TOTAL MIN PRODUCED','GRAND TOTAL (QTY OPEN PCS)','GRAND TOTAL (QTY OPEN YDS)','GRAND TOTAL (QTY OPEN CTNS)','GRAND TOTAL (CTNS SCANNED)','GRAND TOTAL (OPEN SMV)','GRAND TOTAL (OPEN AMOUNT)','EST AVR. PRODUCE MIN PER WEEK','DAY TO COMPLETE SCHEDULE','WEEK TO COMPLETE SCHEDULE','AVR. MIN PER DAY']);
  // Also skip rows where the "customer" cell is a number or formula
  function isSkipRow(cu){
    if(!cu||cu.length<2)return true;
    if(skip.has(cu))return true;
    // Starts-with patterns
    if(['Total','GRAND','Day','Week','AVR','EST','TOTAL MIN','TOTAL RATIO','COMPARED'].some(p=>cu.toUpperCase().startsWith(p.toUpperCase())))return true;
    // Pure numbers / formulas
    if(/^[=\d$,.\s()+-]+$/.test(cu))return true;
    // Contains "PRODUCE WEEK" anywhere
    if(cu.toUpperCase().includes('PRODUCE WEEK'))return true;
    if(cu.toUpperCase().includes('MIN PRODUCED'))return true;
    if(cu.toUpperCase().includes('MIN PER'))return true;
    if(cu.toUpperCase().includes('COMPLETE SCHEDULE'))return true;
    return false;
  }
  const snaps=[];
  for(let i=hr+2;i<rows.length;i++){
    const row=rows[i]||[];const cu=(row[1]||'').toString().trim();
    if(isSkipRow(cu))continue;
    snaps.push({customer:cu,as_of_date:asOf,garment:pn(row[3]),apron:pn(row[4]),topNapkin:pn(row[5]),fabric:pn(row[6]),totalOpenCtns:pn(row[7]),producedCtns:pn(row[8]),unproducedCtns:row[9]!=null?pn(row[9]):pn(row[7])-pn(row[8]),openSmv:pn(row[10]),openAmount:pn(row[11]),remark:(row[12]||'').toString().trim()});
  }
  return{asOf,snapshots:snaps};
}

const pn=v=>{if(v==null)return 0;if(typeof v==='number')return isNaN(v)?0:Math.round(v*100)/100;const n=parseFloat(v.toString().replace(/[,$]/g,''));return isNaN(n)?0:n;};

const ORD_ENT={po_headers:'orders.header',weekly_snapshots:'orders.weekly',order_imports:'orders.import',parse_audit:'orders.audit'};

function ordEnvelope(store,r){const ent=ORD_ENT[store];const mm=v=>{const m=String(v||'').match(/^(20\d{2})-(\d{2})/);return m?m[1]+'-'+m[2]:'undated'};
  const bucket=store==='po_headers'?'headers':store==='parse_audit'?'audit_'+(parseInt(audUidOf(r).slice(4,6),16)%8):store==='weekly_snapshots'?'weekly_'+mm(normalizeWeeklyDate(r.as_of_date,r.source_file||'')||r.as_of_date):'imports_'+mm(r.imported_at);
  // v4.16 (B2): the cloud id is the business identity (as_of + customer / type + content hash), never the local autoIncrement id —
  // two devices' row #5 used to collide in the cloud and one of them vanished on the next pull.
  const cid=store==='weekly_snapshots'?wkUidOf(r):store==='order_imports'?impUidOf(r):store==='parse_audit'?audUidOf(r):r.id;
  // side-store rows travel without their local numeric id (each device assigns its own on apply), with the uid filled in
  let val=r;if(store!=='po_headers'){val=Object.assign({},r,{uid:cid});delete val.id;for(const k of Object.keys(val))if(val[k]===undefined)delete val[k]}   // undefined keys would hash differently from the JSON the cloud stores
  return {id:ent+':'+cid,_vrtEntity:ent,_vrtValue:val,_smartBucket:bucket,updatedAt:r.updated_at||r.imported_at||undefined}}
