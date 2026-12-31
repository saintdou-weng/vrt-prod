/* 排單（Production Plan）解析：排單頁和後台自動匯入共用同一份，改這裡兩邊一起改。
   num() 由頁面提供；後台在 scripts/prod-parser-adapter.mjs 補上同樣的定義。 */
function ymd(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function excelDate(v){if(v==null||v==='')return'';if(v instanceof Date)return ymd(v);if(typeof v==='number'&&v>20000&&v<80000){const d=new Date((v-25569)*86400000);return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`}const s=String(v).trim(),m=s.match(/(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})/);if(m)return `${m[1]}-${String(+m[2]).padStart(2,'0')}-${String(+m[3]).padStart(2,'0')}`;const a=s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2}|20\d{2})$/);if(a){let y=+a[3];if(y<100)y+=2000;/* 2026-12-26：18/12/2026 這種「日/月/年」原本被當成 18 月；第一段大於 12 就當日/月 */let mo=+a[1],dd=+a[2];if(mo>12&&dd<=12){const t=mo;mo=dd;dd=t}if(mo<1||mo>12||dd<1||dd>31)return'';return `${y}-${String(mo).padStart(2,'0')}-${String(dd).padStart(2,'0')}`}return''}
/* 排單表年份打錯（2027-01 的表寫成 2026-01-04、2026-12 的表寫成 2018-12-17）→ 月份和分頁相同、只有年份不同，就用分頁的年份 */
function planYr(d,ym){const m=String(d||'').match(/^(\d{4})-(\d{2})(-\d{2})$/),y=String(ym||'').match(/^(\d{4})-(\d{2})$/);if(!m||!y||m[2]!==y[2]||m[1]===y[1])return d;return y[1]+'-'+m[2]+m[3]}
function monthFromSheet(name){const s=String(name).toUpperCase().replace(/_/g,' '),mm={JAN:1,FEB:2,MAR:3,APR:4,MAY:5,JUN:6,JUL:7,AUG:8,SEP:9,OCT:10,NOV:11,DEC:12};let m=0;Object.keys(mm).some(k=>{if(s.includes(k)){m=mm[k];return true}return false});let y=(s.match(/20\d{2}/)||[])[0];if(!y){let q=s.match(/[-\s](\d{2})(?:\D|$)/);if(q)y='20'+q[1]}return y&&m?`${y}-${String(m).padStart(2,'0')}`:''}
function normLine(v){if(v==null||v==='')return'';let s=String(v).trim();let m=s.match(/\d+/);return m?'Line '+(+m[0]):s}
function planHash(s){let h=2166136261>>>0;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(36)}function planId(r){return'plan_'+planHash([r.month,r.line,r.customer,r.po,r.style,r.color,r.size,r.startDate,r.endDate].map(v=>String(v||'').trim().toUpperCase()).join('|'))}
function sig(rs){return JSON.stringify(rs.map(r=>[r.month,r.line,r.customer,r.po,r.style,r.color,r.size,r.sewingQty,r.startDate,r.endDate]))}
function snapshot(records,file){return {savedAt:new Date().toISOString(),source:file||'',records:records.map(r=>({month:r.month,line:r.line,customer:r.customer,po:r.po,style:r.style,color:r.color,size:r.size,sewingQty:r.sewingQty,startDate:r.startDate,endDate:r.endDate,manpower:r.manpower}))}}
function sanitizePlanRecords(records){
  const out=new Map();let dropped=0;
  (Array.isArray(records)?records:[]).forEach(r=>{
    if(!r||typeof r!=="object"){dropped++;return}
    const month=String(r.month||"").trim(),line=normLine(r.line||""),qty=num(r.sewingQty);
    const identity=[r.product,r.customer,r.po,r.style].some(v=>String(v||"").trim());
    const lineNo=parseInt((String(line).match(/\d+/)||['0'])[0],10);
    if(!month||!line||!qty||!identity){dropped++;return}
    if(month>='2026-08'&&lineNo>=12){dropped++;return}
    const x={...r,month,line,sewingQty:qty};x.id=planId(x);out.set(x.id,x);
  });
  return {records:[...out.values()],dropped};
}

/* 2026-12-26：同一份排單裡同組、同 PO、同款、同色、同尺寸、同日期分兩列時，原本後一列蓋掉前一列（7 月～1 月排單少 894 件）→ 件數相加，跟原表合計一致 */
function sumSplitRows(rows){const m=new Map(),out=[];for(const x of rows){const k=planId({...x,line:normLine(x.line||'')}),a=m.get(k);if(a&&num(a.sewingQty)&&num(x.sewingQty)){for(const f of ['sewingQty','orderQty','cutQty'])a[f]=num(a[f])+num(x[f]);a.splitRows=(a.splitRows||1)+1}else{const c={...x};out.push(c);if(num(c.sewingQty))m.set(k,c)}}return out}
function parseWorkbook(wb,file){let smv={},skippedRows=[],sourceMonthTotals={};if(wb.Sheets['Sheet1']){const rr=XLSX.utils.sheet_to_json(wb.Sheets['Sheet1'],{header:1,raw:true,defval:null});for(let i=1;i<rr.length;i++)if(rr[i]?.[0])smv[String(rr[i][0]).trim().toUpperCase()]=num(rr[i][1])}
 let out=[];for(const name of wb.SheetNames.filter(n=>/PRODUCTION\s*PLAN/i.test(String(n).replace(/_/g,' ')))){const ym=monthFromSheet(name),rows=XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,raw:true,defval:null});let hi=rows.findIndex(r=>(r||[]).some(x=>/^Products Tyle$/i.test(String(x||'').trim()))&&(r||[]).some(x=>/^Customer$/i.test(String(x||'').trim())));if(hi<0)continue;const h=(rows[hi]||[]).map(x=>String(x??'').replace(/\s+/g,' ').trim().toUpperCase());const inds=fn=>h.map((x,i)=>fn(x)?i:-1).filter(i=>i>=0),first=(fn,fb=-1)=>{let a=inds(fn);return a.length?a[0]:fb},last=(fn,fb=-1)=>{let a=inds(fn);return a.length?a[a.length-1]:fb};
 const actual=first(x=>x.includes('ACTUAL CUT'));if(actual<0)continue;const lines=inds(x=>x.includes('LINE#')),cLine=lines.length>1?lines[lines.length-1]:lines[0];const pieces=inds((x,i)=>x==='PIECES'&&i<actual);const cOrder=pieces.length?pieces[0]:first(x=>x.includes('ORIGINAL ORDER'),8);const cSew=pieces.length?pieces[pieces.length-1]:first(x=>x.includes('SEWING QTY'),actual-1);
 const cProd=first(x=>x.includes('PRODUCT'),0),cCust=first(x=>x==='CUSTOMER',2),cShip=first(x=>x.includes('SHIPMENT DATE'),3),cPo=first(x=>x.includes('ORDER#'),4),cStyle=first(x=>x.includes('STYLE/ARTICLE'),5),cColor=first(x=>x==='COLOR',6),cSize=first(x=>x==='SIZE',7),cDaily=first(x=>x.includes('DAILY OUTPUT'),actual+1),cSmv=first(x=>x==='SMV',actual+2),cMan=first(x=>x.includes('MANPOWER'),actual+3),cWh=first(x=>x.includes('WORKING HOURS'),actual+4),cStart=first(x=>x.includes('START DATE')),cEnd=first(x=>x.includes('FINISHED CUT PCS')),cFinish=first(x=>x.includes('FINISH DATE')),cRemark=first(x=>x.includes('REMARK'));
 sourceMonthTotals[ym]=sourceMonthTotals[ym]||0;
 let lastLine='',ignoredLegacy=0,ignoredTotals=0;for(let i=hi+1;i<rows.length;i++){let r=rows[i]||[];
  if(r.every(v=>v==null||v==='')){lastLine='';continue}
  const product=String(r[cProd]??'').trim().toUpperCase(),customer=String(r[cCust]??'').trim().toUpperCase(),po=String(r[cPo]??'').trim(),style=String(r[cStyle]??'').trim();
  let qty=num(r[cSew]),rawLine=normLine(r[cLine]);
  const hasIdentity=!!(product||customer||po||style);
  // Footer / SUM rows may have a quantity formula but no product/customer/PO/style.
  // They must never inherit the previous Line number.
  if(!hasIdentity&&!rawLine){ignoredTotals++;lastLine='';continue}
  if(rawLine)lastLine=rawLine;
  let line=rawLine||lastLine;
  if(qty>0)sourceMonthTotals[ym]=(sourceMonthTotals[ym]||0)+qty;
  if(!qty||!line||!hasIdentity){skippedRows.push({sheet:name,row:i+1,month:ym,product,customer,po,style,qty,line:rawLine||lastLine,startRaw:r[cStart],reason:!qty?'數量為 0/空白':(!line?'缺組別':'缺產品/客戶/PO/款式識別')});continue;}
  const lineNo=parseInt((String(line).match(/\d+/)||['0'])[0],10);
  // VRT operating rule: Line 12 was dismantled from Aug-2026. Keep July history only.
  if(ym>='2026-08'&&lineNo===12){ignoredLegacy++;skippedRows.push({sheet:name,row:i+1,month:ym,product,customer,po,style,qty,line,startRaw:r[cStart],reason:'2026-08 起 Line 12 政策排除'});continue}
  let sv=num(r[cSmv])||smv[style.toUpperCase()]||0;
  out.push({id:`${ym}|${i}|${line}|${r[cPo]??''}|${style}`,month:ym,product,line,customer,shipmentDate:excelDate(r[cShip]),po,style,color:String(r[cColor]??'').trim(),size:String(r[cSize]??'').trim(),orderQty:num(r[cOrder]),sewingQty:qty,cutQty:num(r[actual]),dailyOutput:num(r[cDaily]),smv:sv,manpower:num(r[cMan]),workingHours:num(r[cWh]),startDate:planYr(excelDate(r[cStart]),ym),endDate:planYr(excelDate(r[cEnd]),ym),finishDate:planYr(excelDate(r[cFinish]),ym),remark:String(r[cRemark]??'').trim(),sourceSheet:name})
 }
 if(ignoredLegacy||ignoredTotals)console.log('[PLAN]',name,'ignored legacy L12=',ignoredLegacy,'footer/total=',ignoredTotals);
 }out._skippedRows=skippedRows;out._sourceMonthTotals=sourceMonthTotals;return out}
