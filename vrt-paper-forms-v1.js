/* VRT PROD 紙本表單 v1.0（2026-12-16，總規格 B2：06.06–06.20）
   Photo / camera / scanned PDF of a paper production form → reviewed table → an Excel file in the layout the
   target page already reads → handed to that page's OWN importer (same preview, duplicate check and confirm
   as an Excel upload). This file writes nothing into any module's data.
   Forms: sewing daily output, cutting daily output, packing output, cutting fabric use + marker,
   Final QC by line, FG in / out.
   Rules kept:
   · Every row is reviewed in the shared dialog (AI read on the server, local OCR as fallback). Unclear fields are
     outlined and left empty, never guessed. Good rows can be saved while doubtful ones stay for checking.
   · Row numbers are not line numbers: a line must be written like "Line 5" / "5" / "L5" next to the row.
   · Nothing about who signed is read or kept. */
(function(g){
'use strict';
if(g.VRTPaperForms)return;
const SCAN_SRC='../ac-ga-exp/shared/vrt-log-scan.js?v=20261213.t180';
const XLSX_SRC='vendor/xlsx.full.min.js';
const doc=g.document;
function L(zh,en,km){try{const I=g.VRTI18n,l=I&&I.lang;if(!l||l==='zh')return zh;if(l==='en')return en;if(km)return km;const k=I.translate?I.translate(zh):'';return k?String(k).trim():en}catch(_){return zh}}
const E=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const txt=v=>String(v==null?'':v).normalize('NFKC').replace(/[០-៩]/g,c=>String(c.charCodeAt(0)-0x17e0)).trim();
function num(v){const s=txt(v).replace(/[,\s$%]/g,'');if(s==='')return null;const n=Number(s);return isFinite(n)?n:null}
const loaded={};
function script(src,ok){if(ok())return Promise.resolve();return loaded[src]||(loaded[src]=new Promise((res,rej)=>{const s=doc.createElement('script');s.src=src;s.onload=()=>ok()?res():rej(Error(src));s.onerror=()=>{delete loaded[src];rej(Error(L('元件下載失敗，請檢查網路','Could not load a component — check the network')))};doc.head.appendChild(s)}))}
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const D=s=>{const g2=g.VRTLogScan;return g2?g2.date(s):(/^\d{4}-\d{2}-\d{2}$/.test(txt(s))?txt(s):'')};
const enDate=d=>MON[+d.slice(5,7)-1]+' '+(+d.slice(8,10))+', '+d.slice(0,4);
/* "5", "L5", "Line 5", "line05", "A5" → "Line 5" / "Line A5"; anything else → '' (never invented) */
function lineName(v){const s=txt(v).toUpperCase().replace(/\s+/g,' ');let m=s.match(/^(?:LINE|L|線|ខ្សែ)?\s*#?\s*([A-Z]?)\s*0*(\d{1,3})$/);if(!m)return '';return 'Line '+(m[1]||'')+(+m[2])}
const intOk=v=>v!=null&&v>=0&&Number.isInteger(v);
const COMMON={date:['Date','日期','DATE','Day','ថ្ងៃ'],line:['Line','Line No','線別','線','LINE','ខ្សែ'],style:['Style','Style No','款號','款式','STYLE','ម៉ូដ'],po:['PO','PO#','PO No','Customer PO','訂單'],color:['Color','Colour','顏色','ពណ៌'],size:['Size','尺碼'],remark:['Remark','Remarks','備註','Note']};
const f=(key,label,type,alias,extra)=>Object.assign({key,label,type:type||'text',alias:alias||[]},extra||{});
/* ── forms: fields for the review dialog + the workbook each target page reads ── */
const FORMS={
 sew:{ic:'🧵',zh:'車縫日產量單',en:'Sewing daily output',module:'sewing',identities:['line'],
  hint:'Garment factory sewing daily output sheet. One row per sewing line (and style). Line is the sewing line number written on the form (e.g. Line 5), NOT the row number. Pieces = good output pieces.',
  fields:()=>[f('date',L('日期','Date'),'date',COMMON.date),f('line',L('線別','Line'),'text',COMMON.line),f('style',L('款號','Style'),'text',COMMON.style),f('pieces',L('產量（件）','Output pcs'),'number',['Output','Pcs','Pieces','Qty','Total Output','產量','件數']),f('workers',L('人數','Workers'),'number',['Workers','Sewer','Manpower','人數']),f('eff',L('效率 %','Efficiency %'),'number',['Eff','Eff%','Efficiency','效率']),f('ctn',L('箱數','Cartons'),'number',['CTN','Carton','Cartons','箱數'])],
  problem:r=>!r.date?L('日期無效','Invalid date'):!r.line?L('線別要寫成 Line 5 或 5（不是列號）','Line must read like "Line 5"'):!(r.pieces>0)?L('產量要大於 0','Output must be above 0'):'',
  files:rows=>byKey(rows,r=>r.date).map(([d,rs])=>({name:'Paper_Sewing_Output_'+d+'.xlsx',sheets:[{name:'Paper Form',aoa:[['Date','Line','Style','Pieces','Workers','Efficiency','CTN']].concat(rs.map(r=>[r.date,r.line,r.style,r.pieces,r.workers??'',r.eff??'',r.ctn??'']))}]}))},
 cut:{ic:'✂️',zh:'裁剪日產量單',en:'Cutting daily output',module:'cutting',identities:['line'],
  hint:'Garment factory cutting daily output sheet. One row per cutting line / table and style. Line is the cutting line number written on the form, NOT the row number.',
  fields:()=>[f('date',L('日期','Date'),'date',COMMON.date),f('section',L('類別','Section'),'text',['Section','Product','Type'],{options:[['Garment','Garment'],['Apron','Apron']]}),f('line',L('線別','Line'),'text',COMMON.line),f('style',L('款號','Style'),'text',COMMON.style),f('cutters',L('裁剪人數','Cutters'),'number',['Cutter','Cutters','Workers','人數']),f('pieces',L('裁量（件）','Cut pcs'),'number',['Cut Qty','Total Cut','Output','Pcs','Qty','裁量'])],
  problem:r=>!r.date?L('日期無效','Invalid date'):!r.line?L('線別要寫成 Line 5 或 5（不是列號）','Line must read like "Line 5"'):!(r.pieces>0)?L('裁量要大於 0','Cut qty must be above 0'):'',
  files:rows=>byKey(rows,r=>r.date+'|'+r.section).map(([k,rs])=>{const d=rs[0].date,s=rs[0].section;return {name:'Paper_Daily_Cutting_Output_'+s+'_'+d+'.xlsx',sheets:[{name:'Daily Cutting Output',aoa:[['Cutting daily output (paper form) as of '+enDate(d)],[s],[],['Line','Style','Cutter','Total Output']].concat(rs.map(r=>[r.line,r.style,r.cutters??'',r.pieces]))}]}})},
 pack:{ic:'📦',zh:'裝箱（Packing）產量單',en:'Packing output',module:'cutpack',identities:['line'],
  hint:'Garment factory packing output sheet. One row per sewing line, PO, style, colour and size. Line is the sewing line written on the form, NOT the row number.',
  fields:()=>[f('date',L('日期','Date'),'date',COMMON.date),f('line',L('車縫線','Sewing line'),'text',COMMON.line.concat(['Sewing Line'])),f('po',L('客戶 PO','Customer PO'),'text',COMMON.po),f('style',L('款號','Style'),'text',COMMON.style),f('color',L('顏色','Colour'),'text',COMMON.color),f('size',L('尺碼','Size'),'text',COMMON.size),f('qty',L('件數','Quantity'),'number',['Quantity','Qty','Pcs','件數']),f('ctns',L('箱數','Ctns'),'number',['Ctns','CTN','Carton','箱數']),f('type',L('產品類型','Type'),'text',['Type','Product'],{options:[['GARMENT','Garment'],['APRON','Apron'],['NAPKIN','Napkin']]})],
  problem:r=>!r.date?L('日期無效','Invalid date'):!r.line?L('線別要寫成 Line 5 或 5','Line must read like "Line 5"'):!(r.qty>0)?L('件數要大於 0','Quantity must be above 0'):'',
  files:rows=>byKey(rows,r=>r.date).map(([d,rs])=>({name:'Packing Output (paper) '+d+'.xlsx',sheets:[{name:'Packing',aoa:[['Packing output (paper form) as of '+d],[],['Sewing Line #','SelfKey','Customer PO','Style','Colour','Size','Unit','Quantity','Ctns','Type']].concat(rs.map(r=>[r.line,'',r.po,r.style,r.color,r.size,'',r.qty,r.ctns??'',r.type||'GARMENT']))}]}))},
 cutfab:{ic:'🧶',zh:'裁剪用布＋馬克單',en:'Cutting fabric use + marker',module:'cutpack',identities:['fabric','style'],
  hint:'Garment factory daily cutting report: fabric used per style/colour, marker length and marker efficiency. One row per fabric item and style.',
  fields:()=>[f('date',L('日期','Date'),'date',COMMON.date),f('fabric',L('布料','Fabric item'),'text',['Fabric Item','Fabric','布料','布號']),f('po',L('PO','PO'),'text',COMMON.po),f('style',L('款號','Style'),'text',COMMON.style),f('color',L('顏色','Colour'),'text',COMMON.color),f('qty',L('裁量（件）','Cut qty'),'number',['Qty','Cut Qty','Pcs','裁量']),f('plan',L('計劃用布（碼）','Plan yds'),'number',['Plan to use','Plan','計劃']),f('actual',L('實際用布（碼）','Actual yds'),'number',['Actual','Actual Use','實際']),f('len',L('馬克長','Marker length'),'number',['Length','Marker Length','馬克長']),f('eff',L('馬克效率 %','Marker eff %'),'number',['Marker Eff','Eff','效率']),f('table',L('裁床','Cutting table'),'text',['Cutting Table','Table','裁床']),f('remark',L('備註','Remark'),'text',COMMON.remark)],
  problem:r=>!r.date?L('日期無效','Invalid date'):!r.fabric&&!r.style?L('要有布料或款號','Fabric or style needed'):!(r.qty>0)?L('裁量要大於 0','Cut qty must be above 0'):'',
  files:rows=>byKey(rows,r=>r.date).map(([d,rs])=>({name:'Daily Cutting Report (paper) '+d+'.xlsx',sheets:[{name:'Cutting',aoa:[['Date',d],[],['Fabric Item','ERP Code','SelfKey','PO','Style','Colour','Size','Qty','Plan to use','Actual','Loss','Yds/Unit','Pcs/Layer','Length','Marker Eff','Cutting Table','Cutter','Type of Product','Remark']].concat(rs.map(r=>[r.fabric||'','','',r.po,r.style,r.color,'',r.qty,r.plan??'',r.actual??'','','','',r.len??'',r.eff??'',r.table,'','',r.remark]))}]}))},
 qc:{ic:'✅',zh:'Final QC 檢驗單（每線）',en:'Final QC inspection (by line)',module:'qc',identities:['line'],
  hint:'Garment factory final QC inspection sheet by sewing line: inspected quantity, rejected quantity and passed output for the day. Line is the sewing line, NOT the row number.',
  fields:()=>[f('date',L('日期','Date'),'date',COMMON.date),f('line',L('線別','Line'),'text',COMMON.line),f('customer',L('客戶','Customer'),'text',['Customer','Buyer','客戶']),f('po',L('PO','PO'),'text',COMMON.po),f('inspected',L('檢驗數','Inspected'),'number',['Inspected','Inspection Qty','Inspection Quantity','檢驗數']),f('rejected',L('不良數','Rejected'),'number',['Rejected','Reject','Defect','不良']),f('output',L('合格數','Passed'),'number',['Output','Passed','Pass','合格']),f('notes',L('備註','Notes'),'text',COMMON.remark)],
  problem:r=>!r.date?L('日期無效','Invalid date'):!r.line?L('線別要寫成 Line 5 或 5','Line must read like "Line 5"'):!intOk(r.inspected)||!intOk(r.rejected)?L('檢驗數、不良數要是整數','Inspected and rejected must be whole numbers'):r.rejected>r.inspected?L('不良數不可大於檢驗數','Rejected cannot exceed inspected'):!intOk(r.output)?L('合格數要是整數','Passed must be a whole number'):'',
  files:rows=>[{name:'Paper_Final_QC_'+rows.map(r=>r.date).sort()[0]+'.xlsx',sheets:[{name:'QC Records',aoa:[['Date','Line','Customer','PO','Inspected','Rejected','Output','Notes']].concat(rows.map(r=>[r.date,r.line,r.customer,r.po,r.inspected,r.rejected,r.output,r.notes]))}]}]},
 fg:{ic:'📦',zh:'成品入庫／出貨單',en:'FG receiving / shipment',module:'fg',identities:['po','style'],
  hint:'Garment factory finished goods (FG) receiving or shipment sheet. One row per PO, style, colour and size with cartons and pieces.',
  fields:()=>[f('move',L('收／出','In / out'),'text',['Type'],{options:[['in',L('入庫','Received')],['out',L('出貨','Shipped')]]}),f('date',L('日期','Date'),'date',COMMON.date),f('customer',L('客戶','Customer'),'text',['Customer','Buyer','客戶']),f('po',L('PO','PO'),'text',COMMON.po),f('style',L('款號','Style'),'text',COMMON.style),f('color',L('顏色','Colour'),'text',COMMON.color),f('size',L('尺碼','Size'),'text',COMMON.size),f('ctns',L('箱數','Ctns'),'number',['Ctns','CTN','Carton','箱數']),f('pcs',L('件數','Pcs'),'number',['Pcs','Qty','Quantity','件數']),f('location',L('倉位','Location'),'text',['Location','Rack','倉位']),f('remark',L('備註','Remark'),'text',COMMON.remark)],
  problem:r=>!r.date?L('日期無效','Invalid date'):!r.po&&!r.style?L('要有 PO 或款號','PO or style needed'):!(r.pcs>0)?L('件數要大於 0','Pcs must be above 0'):'',
  files:rows=>[{name:'Paper_FG_'+rows.map(r=>r.date).sort()[0]+'.xlsx',sheets:[{name:'FG paper',aoa:[['Customer','PO','Style','Color','Size','Ctns','Pcs','Receive Date','Shipment Date','Location','Remark']].concat(rows.map(r=>[r.customer,r.po,r.style,r.color,r.size,r.ctns??'',r.pcs,r.move==='out'?'':r.date,r.move==='out'?r.date:'',r.location,r.remark]))}]}]}
};
const ORDER=['sew','cut','pack','cutfab','qc','fg'];
function byKey(rows,k){const m=new Map();rows.forEach(r=>{const key=k(r);if(!m.has(key))m.set(key,[]);m.get(key).push(r)});return [...m.entries()].sort((a,b)=>String(a[0]).localeCompare(String(b[0])))}
function guess(name){const n=String(name||'').toLowerCase();
  if(/final\s*qc|inspection|品檢|檢驗|qc/.test(n))return 'qc';if(/packing|裝箱/.test(n))return 'pack';if(/marker|fabric|馬克|用布/.test(n))return 'cutfab';
  if(/cutting|裁剪|裁床/.test(n))return 'cut';if(/fg|finished|成品|出貨|入庫|shipment/.test(n))return 'fg';if(/sewing|output|車縫|產量/.test(n))return 'sew';return ''}
/* one review row → clean row (also used by the tests) */
function clean(type,d){const o={};FORMS[type].fields().forEach(x=>{o[x.key]=x.type==='number'?num(d[x.key]):x.type==='date'?D(d[x.key]):txt(d[x.key])});
  if('line' in o)o.line=lineName(o.line);
  if(type==='qc'&&o.output==null&&intOk(o.inspected)&&intOk(o.rejected)&&o.rejected<=o.inspected){o.output=o.inspected-o.rejected;o.notes=[o.notes,'Output = inspected − rejected'].filter(Boolean).join(' · ')}
  if(type==='cut'&&!o.section)o.section='Garment';if(type==='fg'&&!o.move)o.move='in';if(type==='pack'&&o.type)o.type=o.type.toUpperCase();
  return o}
async function workbook(spec){await script(XLSX_SRC,()=>!!g.XLSX);const X=g.XLSX,wb=X.utils.book_new();spec.sheets.forEach(s=>X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(s.aoa),s.name));
  const out=X.write(wb,{bookType:'xlsx',type:'array'});return new Uint8Array(out)}
/* ── pick the form ── */
function choose(name){return new Promise(res=>{const dlg=doc.createElement('dialog');const gs=guess(name);
  dlg.style.cssText='border:0;border-radius:14px;padding:16px;max-width:420px;width:calc(100% - 24px);font:13px/1.45 system-ui,"Noto Sans TC","Noto Sans Khmer",sans-serif;color:#0f172a';
  dlg.innerHTML='<b style="font-size:15px">📝 '+E(L('這張是什麼表？','Which form is this?'))+'</b><div style="color:#64748b;font-size:12px;margin:4px 0 10px">'+E(name)+'</div><div style="display:grid;gap:6px">'+ORDER.map(k=>'<button type="button" data-k="'+k+'" style="text-align:left;border:1px solid '+(k===gs?'#ea580c':'#cbd5e1')+';background:'+(k===gs?'#fff7ed':'#fff')+';border-radius:9px;padding:9px 12px;font-weight:700;cursor:pointer">'+FORMS[k].ic+' '+E(L(FORMS[k].zh,FORMS[k].en))+'</button>').join('')+'</div><div style="text-align:right;margin-top:10px"><button type="button" data-k="" style="border:1px solid #cbd5e1;background:#fff;border-radius:9px;padding:7px 12px;cursor:pointer">'+E(L('取消','Cancel'))+'</button></div>';
  dlg.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;dlg.close();dlg.remove();res(b.dataset.k||'')});
  dlg.addEventListener('cancel',()=>{dlg.remove();res('')});doc.body.appendChild(dlg);try{dlg.showModal()}catch(_){dlg.setAttribute('open','')}})}
/* ── review a photo / PDF → [{name,u8,module,form,rows}] (empty = nothing saved) ── */
async function review(file,opt){opt=opt||{};const type=opt.form||await choose(file.name);if(!type)return [];
  await script(SCAN_SRC,()=>!!g.VRTLogScan);const S=g.VRTLogScan,F=FORMS[type],got=[];
  const options={L,file,title:F.ic+' '+L(F.zh,F.en)+' — '+L('照片辨識','photo read'),fields:F.fields(),identities:F.identities,detailKeys:['pieces','qty','pcs','inspected'],dateOptional:false,partialSave:true,
    smartModule:'generic',smartHint:F.hint+' Unreadable cells stay empty; never guess.',rotatePaper:false,carry:['date','section','move','customer','po'],
    invalid:L('橘框的列還要核對：日期、線別（不是列號）、數量。','Rows outlined in orange need checking: date, line (not the row number), quantity.'),
    blank:()=>opt.date?{date:opt.date}:{},prepare:row=>Object.assign({},row),normalize:d=>clean(type,d),valid:r=>!F.problem(r),
    commit:async batch=>{batch.forEach(b=>got.push(b.row))}};
  const before=doc.querySelectorAll('dialog').length;await S.open(options,!!opt.camera);const dlg=doc.querySelectorAll('dialog')[before];
  if(dlg&&dlg.isConnected)await new Promise(r=>dlg.addEventListener('close',r,{once:true}));
  if(!got.length)return [];return build(type,got)}
async function build(type,rows){const F=FORMS[type],out=[];for(const spec of F.files(rows)){out.push({name:spec.name,u8:await workbook(spec),module:F.module,form:type,rows:rows.length,type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}return out}
g.VRTPaperForms={version:'1.0',FORMS,ORDER,guess,review,build,_t:{clean,lineName,problem:(t,r)=>FORMS[t].problem(r)}};
})(typeof window!=='undefined'?window:globalThis);
