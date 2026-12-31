/* VRT 生產人員 v1.0（2026-11-28）
   Paul 11/28：車縫、裁剪、QC、IE、機修、Marker、布倉、輔料倉、成品倉九部門的人員分頁，連 PSJHR 工號、員工資料、每日出勤；
   點人數展開當日名單＋組織圖（大組長／組長／助理），停工、復工、跨組支援紀錄。
   · 員工、出勤：只讀這台裝置 PSJHR 已下載的資料（IndexedDB psjhr，唯讀、不改 PSJHR、不上傳個資）。
   · 部門歸類：依 PSJHR 的組別／職位／部門文字自動判斷；判斷不了的列在「未分類」，可以指定（存在這台＋雲端，只存「組別→部門」對照，不存個資）。
   · 停工／復工／支援／調動紀錄：雲端工具 'people'（依年份分桶），只存工號、日期、組別、原因，不存姓名以外的個資。 */
(function(g){
'use strict';
if(g.VRTPeople)return;
const TOOL='people',IDB='vrt_people_v1';
const DEPTS=[
 ['sew','🧵','車縫','Sewing','ដេរ',/SEW|車縫|縫製|OPERATOR|車工|^L\s*\d|LINE\s*\d|APRON|SERVICE\s*ON\s*LINE|TRAINING\s*LINE/i],
 ['cut','✂️','裁剪','Cutting','កាត់',/CUT|裁剪|裁床|裁片/i],
 ['qc','🔍','QC 品管','QC','QC',/\bQ\.?C\b|\bQ\.?A\b|QUALITY|品管|品檢|檢驗|INSPECT/i],
 ['ie','📐','IE 工程','IE','IE',/\bIE\b|INDUSTRIAL|工業工程|標準工時/i],
 ['mnt','🔧','機修','Maintenance','ជួសជុល',/MECHANIC|MAINT|機修|維修|ELECTRIC|電工|TECHNICIAN/i],
 ['marker','📏','Marker 馬克／樣品','Marker / Sample','ម៉ាកឃ័រ / គំរូ',/MARKER|馬克|排版|PATTERN|紙樣|版房|CAD|SAMPLE|樣品|DEVELOPMENT|樣衣/i],
 ['fabric','🧶','布倉','Fabric WH','ឃ្លាំងក្រណាត់',/FABRIC|布倉|布料倉|面料倉/i],
 ['trim','🧷','輔料倉','Trim WH','ឃ្លាំងគ្រឿងបន្សំ',/TRIM|ACCESSOR|輔料|副料/i],
 ['fg','📦','成品倉／包裝','FG WH / Packing','ឃ្លាំងទំនិញ / វេចខ្ចប់',/FINISHED|FINISH\s*GOOD|\bF\.?G\b|成品倉|成品|PACKING|包裝/i],
 /* 2026-12-02 Paul：其他也要分類——總務保安（含司機、清潔、廚房、工務）、人事行政（含護士）、生管、會計船務 */
 ['ga','🛡️','總務保安','GA & Security','រដ្ឋបាលទូទៅ & សន្តិសុខ',/GA\s*&\s*SEC|SECURITY|GUARD|DRIVER|CLEANER|COOK|GARDEN|保安|司機|清潔|總務|工務|^ME\b/i],
 ['hr','🗂️','人事行政','HR & Admin','ធនធានមនុស្ស',/\bHRA?\b|ADMINISTRATION|NURSE|人事|行政|護士/i],
 ['pc','📋','生管','PC (planning)','ផែនការ',/^PC\b|\bPC\s|PLANNING|生管/i],
 ['acct','💼','會計船務','Accounting & Shipping','គណនេយ្យ & ដឹកជញ្ជូន',/ACCOUNT|SHIPPING|EXPORT|IMPORT|會計|船務/i]];
const ORDER=['acct','pc','ga','hr','marker','fabric','trim','fg','ie','mnt','qc','cut','sew'];/* 先比對範圍小的，避免「QC 線」被當車縫、「Marker」被當裁剪 */
const ROLE=[['sup','大組長','Supervisor','ប្រធានក្រុមធំ',/SUPERVIS|大組長|主任|主管|HEAD|MANAGER|課長/i],['lead','組長','Leader','ប្រធានក្រុម',/LEADER|組長|CHIEF|班長/i],['asst','助理','Assistant','ជំនួយការ',/ASSIST|助理|CLERK|文員|記錄/i]];
const MOVE=[['support','跨組支援','Support','ជួយក្រុមផ្សេង','#2563eb'],['stop','停工','Shutdown','ផ្អាកការងារ','#dc2626'],['resume','復工','Resume','ចាប់ផ្តើមវិញ','#059669'],['transfer','調動','Transfer','ផ្ទេរ','#7c3aed']];
const T=s=>String(s==null?'':s).trim();const N=s=>T(s).toUpperCase().replace(/\s+/g,' ');
/* ── PSJHR（唯讀）── */
let hrP=null;function hrIdb(){return hrP||(hrP=new Promise(res=>{try{const q=indexedDB.open('psjhr');q.onupgradeneeded=()=>{try{q.transaction.abort()}catch(_){}};q.onsuccess=()=>{const d=q.result;if(!d.objectStoreNames.contains('kv')){d.close();res(null)}else res(d)};q.onerror=q.onblocked=()=>res(null)}catch(_){res(null)}}))}
async function hrGet(k){const d=await hrIdb();if(!d)return null;return new Promise(r=>{try{const q=d.transaction('kv','readonly').objectStore('kv').get(k);q.onsuccess=()=>r(q.result||null);q.onerror=()=>r(null)}catch(_){r(null)}})}
const pid=no=>{const m=String(no).match(/^0*([A-Za-z]?\d+)/);return m?m[1]:String(no)};
function unpack(b){if(!b||!Array.isArray(b.rows))return [];let c=b.cols||[];if(typeof c==='string'){try{c=JSON.parse(c)}catch(_){c=[]}}return b.rows.map(a=>Array.isArray(a)?Object.fromEntries(c.map((k,i)=>[k,a[i]])):a).filter(Boolean)}
function roster(db){const M=new Map(),F=[['name','name'],['en','name_en'],['grp','group'],['pos','position'],['dept','dept'],['join','join_date'],['exit','leave_date'],['status','status'],['sex','sex']];
  (db.emp||[]).concat(db.empdet||[]).forEach(r=>{if(!r||!T(r.emp_no))return;const id=T(r.emp_no),o=M.get(id)||{id};F.forEach(([a,b])=>{if(T(r[b]))o[a]=T(r[b])});M.set(id,o)});
  /* 2026-12-02 Paul：IE 一位早就離職還算在職——員工清冊（emp）寫離職，但較舊的明細（empdet）寫在職把它蓋掉；離職以清冊為準 */
  (db.emp||[]).forEach(r=>{const o=M.get(T(r.emp_no));if(!o)return;if(/離職|离职|resign|terminat|inactive/i.test(T(r.status))){o.status=T(r.status);if(T(r.leave_date))o.exit=T(r.leave_date)}});
  (db.joinleave||[]).forEach(r=>{
    const id=T(r.emp_no);if(!id)return;
    const o=M.get(id)||{id};if(!o.name)o.name=T(r.name);if(!o.join)o.join=T(r.join_date);
    const leave=T(r.leave_date);if(leave&&leave>=T(o.join)&&leave>T(o.exit))o.exit=leave;
    if(!o.status&&!o.exit)o.status='unknown';
    M.set(id,o);
  });
  const jc={};(db.jobcode||[]).forEach(j=>jc[j.code]=j.desc);(db.emp||[]).forEach(r=>{const o=M.get(T(r.emp_no));if(o&&!o.pos&&r.title_code)o.pos=jc[r.title_code]||r.title_code;if(o&&!o.dept&&r.dept_code)o.dept=r.dept_code});
  [...(db.basepay||[]),...(db.contact||[])].forEach(r=>{const o=M.get(T(r.emp_no));if(!o)return;if(!o.dept&&r.dept&&!/^\d{3}$/.test(r.dept))o.dept=T(r.dept);if(!o.pos&&r.title)o.pos=T(r.title)});
  ['emp','empdet'].forEach(k=>Object.entries((db.edits||{})[k]||{}).forEach(([id,p])=>{const o=M.get(T(id));if(!o||!p||typeof p!=='object')return;if(p.del&&k==='emp'){M.delete(T(id));return}const f=p.f||p.fields||p;F.forEach(([a,b])=>{if(Object.prototype.hasOwnProperty.call(f,b))o[a]=T(f[b])})}));
  return [...M.values()].sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}))}
const inactive=p=>/resign|terminat|inactive|^left$|^quit$|離職|离职/i.test(p.status||'');
const formerOn=(p,d)=>p.exit?T(p.exit).slice(0,10)<=d:inactive(p);
function employedDuring(p,from,to){
  const join=T(p.join).slice(0,10),exit=T(p.exit).slice(0,10);
  if(from>to||join&&join>to)return false;
  if(exit)return exit>from&&(!join||exit>join);
  return !inactive(p)&&p.status!=='unknown';
}
function activeOn(p,d){
  return employedDuring(p,d,d)&&!(/留職停薪|產假|MATERNITY|LSP/i.test(p.status||'')&&d>=new Date(Date.now()-30*864e5).toISOString().slice(0,10));
}
let HR=null;
async function loadHR(){if(HR)return HR;const db=await hrGet('db_v1');if(!db||!Array.isArray(db.emp)||!db.emp.length){HR={none:true,people:[],files:[]};return HR}
  const files=(db.hrfiles||[]).filter(f=>f.rep==='att').map(f=>{let r=f.range;try{if(typeof r==='string')r=JSON.parse(r)}catch(_){r=null}return Object.assign({},f,{r})}).filter(f=>f.r&&f.r[0]);
  const people=roster(db);const NT=db.notes||{};people.forEach(p=>{const n=NT[p.id]||NT[pid(p.id)];if(n&&n.notes)p.note=String(n.notes)});
  /* PSJHR 員工頁的「組別／職稱」來自 HRA-PAY（hp_v1.org，例如 Line 2、車工）；BEST 組別（L2）只當參考 → 有 HRA-PAY 就用它 */
  try{const {O,OH}=await orgMaps();people.forEach(p=>{const r=O[p.id]||O[pid(p.id)];const h=OH[p.id]||OH[pid(p.id)];
    const sec=r?T(r.s):h?T(h[2]):'',dep=r?T(r.d):h?T(h[1]):'',pos=r?T(r.p):h?T(h[3]):'';p.bestGrp=p.grp;p.bestPos=p.pos;if(sec&&!/^[—\-]$/.test(sec))p.grp=sec;if(dep)p.dept=dep;if(pos)p.pos=pos;if(r||h)p.orgSrc=r?'HRA-PAY':'HRA-PAY（歷史）'})}catch(_){}
  HR={people,files,through:files.map(f=>T(f.r[1]||f.r[0])).sort().pop()||''};return HR}
/* v2.1：HRA-PAY 組別／職稱（hp_v1 有 20 多 MB，讀一次 2 秒以上）→ 只留組別、部門、職稱存這台，12 小時內直接用 */
async function orgMaps(){try{const c=await iget('org|slim');if(c&&c.O&&Date.now()-c.at<12*3600e3)return c}catch(_){}
  const hp=await hrGet('hp_v1');const o=(hp&&hp.org&&hp.org.rows)||{},oh=(hp&&hp.orgHist&&hp.orgHist.rows)||{},O={},OH={};for(const k in o){const r=o[k]||{};O[k]={s:r.s,d:r.d,p:r.p}}for(const k in oh){const h=oh[k]||[];OH[k]=[0,h[1],h[2],h[3]]}
  const c={at:Date.now(),O,OH};if(hp)iset('org|slim',c).catch(()=>{});return c}
const BAT=new Map();
async function attendance(date){const h=await loadHR();const fs=h.files.filter(f=>f.r[0]<=date&&(f.r[1]||f.r[0])>=date).sort((a,b)=>T(a.at).localeCompare(T(b.at)));const out=new Map();let missing=0;
  for(const f of fs){if(!BAT.has(f.key))BAT.set(f.key,hrGet('bat|'+f.key));const b=await BAT.get(f.key);if(!b){missing++;continue}
    unpack(b).forEach(r=>{if(T(r.date).slice(0,10)!==date||!T(r.emp_no))return;const tin=T(r.time_in),tout=T(r.time_out),hrs=+r.hrs_actual||0,ok=v=>v&&!/^(?:-|—|0|00:00(?::00)?)$/.test(v);out.set(T(r.emp_no),{tin,tout,hrs,present:ok(tin)||ok(tout)||hrs>0})})}
  return {map:out,files:fs.length,missing}}
/* 期間出勤（日／週／月／年）：每人在期間內有出勤的天數、工時；present＝期間內至少來過一天 */
async function attPeriod(from,to){const h=await loadHR();const fs=h.files.filter(f=>(f.r[1]||f.r[0])>=from&&f.r[0]<=to);const out=new Map(),days=new Set();
  for(const f of fs){if(!BAT.has(f.key))BAT.set(f.key,hrGet('bat|'+f.key));const b=await BAT.get(f.key);if(!b)continue;unpack(b).forEach(r=>{const d=T(r.date).slice(0,10),id=T(r.emp_no);if(!id||d<from||d>to)return;const tin=T(r.time_in),tout=T(r.time_out),hrs=+r.hrs_actual||0,ok=v=>v&&!/^(?:-|—|0|00:00(?::00)?)$/.test(v);if(!(ok(tin)||ok(tout)||hrs>0))return;
    days.add(d);const o=out.get(id)||{days:new Set(),hrs:0,tin:'',tout:''};o.days.add(d);o.hrs+=hrs;if(!o.tin||d===to){o.tin=tin;o.tout=tout}out.set(id,o)})}
  const map=new Map();out.forEach((o,id)=>map.set(id,{present:true,n:o.days.size,hrs:Math.round(o.hrs*10)/10,tin:o.tin,tout:o.tout}));return {map,files:fs.length,nDays:days.size}}
const BIX=new Map(); /* 2026-12-02 每個出勤檔只拆一次、按工號索引（機修年效率原本每人要重拆全部檔案） */
async function attRange(id,from,to){const h=await loadHR();const fs=h.files.filter(f=>(f.r[1]||f.r[0])>=from&&f.r[0]<=to);const out=new Map();
  for(const f of fs){if(!BAT.has(f.key))BAT.set(f.key,hrGet('bat|'+f.key));if(!BIX.has(f.key))BIX.set(f.key,BAT.get(f.key).then(b=>{const m=new Map();if(b)unpack(b).forEach(r=>{const e=T(r.emp_no);if(!e)return;(m.get(e)||m.set(e,[]).get(e)).push(r)});return m}));const ix=await BIX.get(f.key);(ix.get(T(id))||[]).forEach(r=>{const d=T(r.date).slice(0,10);if(d<from||d>to)return;out.set(d,{tin:T(r.time_in),tout:T(r.time_out),hrs:+r.hrs_actual||0})})}
  return [...out].sort((a,b)=>a[0].localeCompare(b[0]))}
const photo=id=>hrGet('photo|'+pid(id)).then(p=>typeof p==='string'?p:p&&(p.data||p.dataUrl)||'').catch(()=>'');
/* ── 部門歸類 ── */
function deptOf(p,map){const gk=N(p.grp||p.dept);if(gk&&map[gk])return map[gk];const s=[p.grp,p.dept,p.pos].join(' ');for(const k of ORDER){const d=DEPTS.find(x=>x[0]===k);if(d[5].test(s))return k}return ''}
const roleOf=p=>{const s=[p.pos,p.grp].join(' ');const r=ROLE.find(x=>x[4].test(s));return r?r[0]:'member'};
/* ── 雲端：組別對照＋停工／支援紀錄 ── */
function gas(){try{if(g.VRTPlatform&&g.VRTPlatform.getGasUrl){const u=g.VRTPlatform.getGasUrl();if(u)return u}}catch(_){}try{return (g.VRT_DEPLOY_CONFIG&&g.VRT_DEPLOY_CONFIG.gasUrl)||localStorage.getItem('vrt_portal_gas_url')||''}catch(_){return ''}}
let IDBP=null;function idb(){if(IDBP)return IDBP;IDBP=new Promise((res,rej)=>{const q=indexedDB.open(IDB,1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>{const d=q.result;d.onversionchange=()=>{try{d.close()}catch(_){}IDBP=null};res(d)};q.onerror=()=>{IDBP=null;rej(q.error)}});return IDBP}
async function iget(k){const d=await idb();return new Promise(r=>{const t=d.transaction('kv').objectStore('kv').get(k);t.onsuccess=()=>r(t.result);t.onerror=()=>r(null)})}
async function iset(k,v){const d=await idb();return new Promise(r=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>r(true);t.onerror=()=>r(false)})}
let ROWS=[];const LIS=[];
/* v2.1.1：人員雲端（負責組、組別對照、停工支援）5 分鐘內用這台存的；過期才重抓，雲端 >10 秒沒回先用這台的、抓到再自動更新畫面。剛存過（h 清空）一定重抓。 */
let LCP=null;async function loadCloud(force){const c=await iget('rows').catch(()=>null);if(c&&c.rows)ROWS=c.rows;const G=gas();if(!G)return ROWS;
  if(!force&&c&&c.rows&&c.at&&c.h&&Object.keys(c.h).length&&Date.now()-c.at<5*60e3)return ROWS;
  if(!LCP)LCP=loadCloud0(c,G).finally(()=>{LCP=null});if(c&&c.rows&&c.h&&Object.keys(c.h).length&&!force)return Promise.race([LCP,new Promise(r=>setTimeout(()=>r(ROWS),10000))]);return LCP}
async function loadCloud0(c,G){
  try{const m=await fetch(G+'?action=smartManifest&tool='+TOOL+'&t='+Date.now(),{redirect:'follow',cache:'no-store'}).then(r=>r.json());const d=m.data||m,H=d.hashes||{};if(!Object.keys(H).length)return ROWS;
    const ch=(c&&c.h)||{},cb=(c&&c.b)||{},b={},h={};
    await Promise.all(Object.keys(H).map(async k=>{if(ch[k]===H[k]&&cb[k]){b[k]=cb[k];h[k]=H[k];return}const j=await fetch(G+'?action=smartBucket&tool='+TOOL+'&bucket='+encodeURIComponent(k)+'&hash='+encodeURIComponent(H[k])+'&t='+Date.now(),{redirect:'follow',cache:'no-store'}).then(r=>r.json());const x=j.data||j;b[k]=x.records||x.rows||[];h[k]=H[k]}));
    ROWS=Object.values(b).flat();await iset('rows',{rows:ROWS,h,b,at:Date.now()})}catch(e){console.warn('[VRTPeople] cloud',e)}LIS.forEach(f=>{try{f()}catch(_){}});return ROWS}
function smartSync(){return new Promise((res,rej)=>{if(g.VRTSmartSync)return res(g.VRTSmartSync);const s=document.createElement('script');s.src='vrt-smart-sync-v3.js?v=4.19.0';s.onload=()=>g.VRTSmartSync?res(g.VRTSmartSync):rej(new Error('Smart Sync'));s.onerror=()=>rej(new Error('Smart Sync'));document.head.appendChild(s)})}
const bucketed=rows=>rows.map(r=>Object.assign({},r,{_smartBucket:r.kind==='map'?'people_map':'people_'+String(r.date||'0000').slice(0,4)}));
async function save(rows){rows=bucketed(rows);const S=await smartSync();
  const up=()=>S.push({tool:TOOL,records:rows,meta:{kind:'people',count:rows.length},onStatus:()=>{}});let res=await up();
  /* 2026-12-31：別台電腦（或公司電腦的自動匯入）改過雲端後，這台一存就「上傳失敗」→ 先拉回來逐筆合併（同一筆以較新的為準），再存一次；拉不完整就不存 */
  for(let i=0;i<2&&res&&res.ok===false&&res.needsPull;i++){const got=await S.pull({tool:TOOL,localRecords:rows,onStatus:()=>{}});if(!got||got.ok===false||!Array.isArray(got.records)||(got.missingBuckets||[]).length)break;const ids=new Set(got.records.map(r=>r.id));if(rows.some(r=>!ids.has(r.id)))break;rows=bucketed(got.records);res=await up()}
  if(res&&res.ok===false)throw new Error(res.error||res.message||'上傳失敗');ROWS=rows;await iset('rows',{rows,h:{},b:{}});LIS.forEach(f=>{try{f()}catch(_){}});return res}
const groupMap=()=>{const o={};ROWS.filter(r=>r.kind==='map'&&!r.deleted).forEach(r=>o[r.grp]=r.dept);return o};
/* v1.2（Paul 11/29）負責工作＋負責線別：品管、機修要連車組；驗布、驗裁片等也要連。
   先依 PSJHR 職位／組別自動判斷（標「自動」），可在人員頁手動指定（存雲端，標「手動」，手動優先）。 */
const JOBS=[['qc_cut_inline','裁剪QC＋巡檢QC','Cutting + Inline QC','QC កាត់ / តាមខ្សែ',/CUTTING QC.*INLINE/i],['qc_prefinal_trim','Pre-Final＋輔料檢查','Pre-Final + Trim QC','QC មុនចុងក្រោយ',/PRE.?FINAL.*TRIM/i],['inline','巡線品管','Inline QC','QC តាមខ្សែ',/INLINE|IN-LINE|ROVING|巡線|巡檢/i],['endline','終檢／尾查','End-line QC','QC ចុងខ្សែ',/END.?LINE|FINAL|AUDIT|尾查|終檢|成品檢/i],['fabricqc','驗布','Fabric inspection','ពិនិត្យក្រណាត់',/FABRIC.*(INSPECT|QC|CHECK)|驗布|ពិនិត្យក្រណាត់/i],['panelqc','驗裁片','Cut-panel inspection','ពិនិត្យបន្ទះកាត់',/PANEL|CUT.*(INSPECT|QC|CHECK)|裁片|驗片/i],['mechanic','機修','Mechanic','ជាងជួសជុល',/MECHANIC|TECHNICIAN|機修|技工|保全|MAINT/i],['qc','品管','QC','QC',/\bQC\b|QUALITY|INSPECT|品管|品檢/i]];
const LINE_RE=/(?:LINE|L|第)\s*0*(\d{1,2})(?:\s*線)?/gi;
/* v1.4（Paul 11/29）PSJHR 員工頁「備註」可寫負責線別／區域：L1,3,5、L1-L4、Line 2、accessory、裁剪、包裝…（HR 寫了存檔就自動同步） */
const AREAS=[['accessory','輔料區','Accessory',/ACCESS|TRIM|輔料|副料|配件|គ្រឿងតុបតែង|គ្រឿងបន្ថែម|គ្រឿងផ្សំ/i],['fabric','布倉／驗布','Fabric',/FABRIC|布倉|驗布|布料|ក្រណាត់/i],['cutting','裁剪區','Cutting',/CUT|裁剪|裁片|កាត់/i],['packing','包裝區','Packing',/PACK|包裝|整燙|IRON|FINISH|វេចខ្ចប់|អ៊ុត/i],['fg','成品倉','FG',/\bFG\b|FINISHED|成品|ផលិតផលសម្រេច/i],['sample','樣品','Sample',/SAMPLE|樣品|គំរូ/i],['endline','尾查','End-line',/END.?LINE|尾查|終檢|ចុងខ្សែ/i],['inline','巡線','In-line',/IN.?LINE|巡線|巡檢|តាមខ្សែ/i]];
const KM_D='០១២៣៤៥៦៧៨៩';function kmNorm(t){return String(t||'').replace(/[០-៩]/g,c=>KM_D.indexOf(c)).replace(/ខ្សែ(?:ទី)?\s*/g,'L').replace(/ក្រុម(?:ទី)?\s*(?=\d)/g,'L')}
function parseNote(t){t=kmNorm(t);const lines=new Set(),areas=[];const U=t.toUpperCase();
  U.replace(/(?:(?<![A-Z])(?:LINE|L)|第)\s*0*(\d{1,2})(?:\s*[-~～至到]\s*(?:LINE|L)?\s*0*(\d{1,2}))?((?:\s*[,，、/&+和]\s*(?:LINE|L)?\s*0*\d{1,2}(?:\s*[-~～]\s*\d{1,2})?)*)/g,(m,a,b,rest)=>{const add=(x,y)=>{x=+x;y=+(y||x);if(x>y)[x,y]=[y,x];for(let i=x;i<=y&&i<=20;i++)if(i>=1)lines.add('L'+i)};add(a,b);String(rest||'').replace(/0*(\d{1,2})(?:\s*[-~～]\s*0*(\d{1,2}))?/g,(mm,c,d)=>{add(c,d);return mm});return m});
  AREAS.forEach(a=>{if(a[3].test(t))areas.push(a[0])});return {lines:[...lines],areas}}
function autoJob(p){const t=[p.pos,p.grp,p.dept].join(' ');for(const j of JOBS)if(j[4].test(t))return j[0];return ''}
function autoLines(p){const out=new Set();const t=[p.grp,p.dept,p.bestGrp].join(' ').toUpperCase();let m;LINE_RE.lastIndex=0;while((m=LINE_RE.exec(t)))if(+m[1]>=1&&+m[1]<=20)out.add('L'+(+m[1]));if(!out.size)parseNote(p.note).lines.forEach(l=>out.add(l));return [...out]}/* 組別優先；組別沒寫線別才用備註 */
const assigns=()=>{const o={};ROWS.filter(r=>r.kind==='assign'&&!r.deleted).forEach(r=>o[pid(r.emp)]=r);return o};
const QC_BASE={'546':{qcScope:'cut_inline',job:'qc_cut_inline',lines:[],areas:['cutting','inline']},'1653':{qcScope:'endline',job:'endline',lines:['L1','L2','L3','L4','L5','L6'],areas:['endline']},'1747':{qcScope:'endline',job:'endline',lines:['L7','L8','L9','L10','L11'],areas:['endline']},'1793':{qcScope:'prefinal_trim',job:'qc_prefinal_trim',lines:[],areas:['prefinal','accessory']},'1497':{qcScope:'fabric',job:'fabricqc',lines:[],areas:['fabric']}};
function qcBaseline(id){const k=pid(id),v=QC_BASE[k];return v?Object.assign({id:'QC_BASE_'+k,kind:'mechLines',emp:k,role:'qc',formal:true,from:'2026-12',src:'management_baseline',referenceOnly:true},v):null}
function qcDutyFor(id,d,reference=false){const ym=String(d||new Date(Date.now()+7*36e5).toISOString()).slice(0,7);const a=ROWS.filter(r=>r.kind==='mechLines'&&r.formal===true&&r.role==='qc'&&!r.deleted&&pid(r.emp)===pid(id)).sort((x,y)=>String(y.from).localeCompare(String(x.from))||String(y.updatedAt||'').localeCompare(String(x.updatedAt||'')));const b=qcBaseline(id),c=a.find(r=>r.from<=ym);return b&&(ym>=b.from||reference)&&(!c||String(c.from)<b.from||(String(c.from)===b.from&&String(c.updatedAt||'')<'2026-12-09'))?b:c||(reference?a[a.length-1]:null)||null}
function qcScopeName(d){return !d?'':({cut_inline:'裁剪QC＋巡檢QC',endline:'End-Line QC '+(d.lines||[]).join('、'),prefinal_trim:'Pre-Final＋輔料檢查',fabric:'驗布'}[d.qcScope]||d.job||'QC')}
function qc3Range(day){const d=new Date(String(day||new Date(Date.now()+7*36e5).toISOString()).slice(0,10)+'T00:00:00Z');return [new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-3,1)).toISOString().slice(0,10),new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),0)).toISOString().slice(0,10)]}
async function qcThree(p,day){const [a,b]=qc3Range(day);return effPerson(p,a,b,{referenceDuty:true})}
function assignOf(p){const d=qcDutyFor(p.id);if(d)return {job:d.job||'qc',lines:(d.lines||[]).slice(),areas:(d.areas||[]).slice(),src:'formalQC',rec:d,scope:qcScopeName(d)};const a=assigns()[pid(p.id)];const aj=autoJob(p),al=autoLines(p),pn=parseNote(p.note);if(a)return {job:a.job||aj,lines:String(a.lines||'').split(/[\s,，、]+/).filter(Boolean).map(x=>'L'+(+String(x).replace(/\D/g,''))).filter(x=>x!=='L0'),areas:pn.areas,src:'manual',rec:a};return {job:aj,lines:al,areas:pn.areas,src:pn.lines.length||pn.areas.length?'note':'auto'}}
const moves=()=>ROWS.filter(r=>r.kind==='move'&&!r.deleted).sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.updatedAt).localeCompare(String(a.updatedAt)));
function upsert(rec,base){const rows=(Array.isArray(base)?base:ROWS).slice(),now=new Date().toISOString();rec=Object.assign({},rec,{updatedAt:now});if(!rec.id)rec.id=(rec.kind==='map'?'M_'+N(rec.grp).replace(/[^A-Z0-9]+/g,'_'):rec.kind==='assign'?'A_'+pid(rec.emp):'MV'+Date.now().toString(36)+Math.random().toString(36).slice(2,5));const i=rows.findIndex(r=>r.id===rec.id);if(i>=0)rows[i]=Object.assign({},rows[i],rec,{history:(rows[i].history||[]).concat([{at:now,before:Object.fromEntries(Object.entries(rows[i]).filter(([k])=>!/^(history|_smartBucket)$/.test(k)))}]).slice(-20)});else rows.push(Object.assign({createdAt:now},rec));return rows}

/* ── 對照來源（v1.1）：BEST 指紋原始打卡（ERP，工廠電腦每日自動上傳到 HRA 雲端）、生產日報人數、線別效率 ── */
const RP_URL='https://script.google.com/macros/s/AKfycbya4jZG7YixRmumt9vKA-5Cv92jP8fi_o4toiU-8J2exQCYBhBsLOtN4kX9hoKqzp12/exec';
let RPP=null;function rpAll(){return RPP||(RPP=fetch(RP_URL+'?action=pull&tool=rawpunch&meta=1',{redirect:'follow'}).then(r=>r.json()).then(j=>{const d=(j&&j.data&&j.data.data)||{};return (d.records||[])[0]||null}).catch(()=>null))}
async function rawpunch(date){const D=await rpAll();const out={map:new Map(),ok:false,yymm:'',last:'',emp:new Map()};if(!D||!D.yymm)return out;out.yymm=D.yymm;out.last=D.yymm.slice(0,4)+'-'+D.yymm.slice(4,6)+'-'+String(D.lastDay||'').padStart(2,'0');
  (D.emp||[]).forEach(e=>out.emp.set(pid(e.id),e));if(date.slice(0,7).replace('-','')!==D.yymm||date>out.last)return out;out.ok=true;const dd=date.slice(8,10);
  (D.att||[]).forEach(a=>{if(String(a.d).padStart(2,'0')!==dd)return;out.map.set(pid(a.id),{tin:T(a.i),tout:T(a.o),present:!!T(a.i)||!!T(a.o),abs:+a.hh||0,late:+a.lt||0})});return out}
const lineOf=p=>{const s=N([p.grp,p.dept,p.bestGrp].join(' '));const m=s.match(/LINE\s*0*(\d{1,2})\b/)||s.match(/(?:^|\s)L\s*0*(\d{1,2})\b/)||s.match(/第\s*0*(\d{1,2})\s*線/)||s.match(/(?:SEW|縫|車)[^0-9]{0,8}0*(\d{1,2})\b/);return m?'L'+(+m[1]):''};
const PT={};
/* v2.1：雲端目錄（manifest）一次要 5–10 秒 → 存這台 15 分鐘內直接用；過期才重抓，雲端慢（>12 秒）或失敗就先用上次的 */
const MF={};function manifest(tool){const G=gas();if(!G)return Promise.resolve({});return MF[tool]||(MF[tool]=(async()=>{let c=null;try{c=await iget('mf|'+tool)}catch(_){}if(c&&c.h&&Date.now()-c.at<15*60e3)return c.h;
  const f=fetch(G+'?action=smartManifest&tool='+tool+'&t='+Date.now(),{redirect:'follow',cache:'no-store'}).then(r=>r.json()).then(m=>{const h=(m.data||m).hashes||{};if(Object.keys(h).length)iset('mf|'+tool,{at:Date.now(),h}).catch(()=>{});return h});
  if(c&&c.h)return Promise.race([f,new Promise(r=>setTimeout(()=>r(c.h),12000))]).catch(()=>c.h);return f.catch(()=>{delete MF[tool];return {}})})())}
/* v2.1 2026-12-02 Paul：員工卡看效率很慢／開不了 → 日報桶存 IndexedDB（同 hash 不重抓，只留算效率要的欄位）；雲端讀不到時用這台上次存的。 */
const PB_KEEP=/^(date|line|lineNo|workers|efficiency|pieces|inspected|rejected|reportKind|_vrtEntity|emp|empno|emp_no|empid|staff|staffid|staffno|inspector|inspectorid|qcby|qc|mechanic|mechanicid|by|worker|operator|person|people|members|crew|responsible|incharge)$/i;
const slimRec=r=>{const o={};for(const k in r)if(PB_KEEP.test(k))o[k]=r[k];return o};
const PBI={},PBP={};function pbIndex(tool){return PBP[tool]||(PBP[tool]=iget('pbi|'+tool).catch(()=>null).then(v=>PBI[tool]=v||{}))}
let PBW=null;function pbIndexSave(tool){clearTimeout(PBW);PBW=setTimeout(()=>{Object.keys(PBI).forEach(t=>iset('pbi|'+t,PBI[t]).catch(()=>{}))},800)}
async function prodTool(tool,month){const k=tool+month;if(PT[k])return PT[k];return PT[k]=(async()=>{const G=gas();try{const [H,IX]=await Promise.all([G?manifest(tool):Promise.resolve({}),pbIndex(tool)]);
  const live=Object.keys(H).length>0;const ks=(live?Object.keys(H):Object.keys(IX)).filter(x=>x.indexOf(month)>=0);
  const bs=await Promise.all(ks.map(async x=>{const h=live?H[x]:IX[x];if(IX[x]===h){try{const c=await iget('pb|'+tool+'|'+x);if(c&&c.h===h&&Array.isArray(c.rows))return c.rows}catch(_){}}
    if(!G||!live)return [];try{const j=await fetch(G+'?action=smartBucket&tool='+tool+'&bucket='+encodeURIComponent(x)+'&hash='+encodeURIComponent(h),{redirect:'follow'}).then(r=>r.json());const rows=((j.data&&j.data.records)||[]).map(r=>slimRec(r._vrtValue||r));
      iset('pb|'+tool+'|'+x,{h,rows}).then(()=>{IX[x]=h;pbIndexSave(tool)}).catch(()=>{});return rows}catch(_){return []}}));return bs.flat()}catch(_){return []}})()}
/* v2.1.8 2026-12-18 Paul：頁面預設開在「最後一天有生產」的日期 → 從雲端索引找最新月份，回傳該模組最後一天有產量的日期（找不到回 ''）。 */
async function latestDate(tool){try{const H=await manifest(tool),td=new Date(Date.now()+7*36e5).toISOString().slice(0,10);const ms=[...new Set(Object.keys(H).map(k=>(String(k).match(/\d{4}-\d{2}/)||[])[0]).filter(Boolean))].sort().reverse().slice(0,3);
  for(const m of ms){const rs=await prodTool(tool,m);let d='';rs.forEach(r=>{const x=String(r.date||'').slice(0,10);if(/^\d{4}-\d{2}-\d{2}$/.test(x)&&x>d&&x<=td&&((+r.pieces||0)>0||(+r.inspected||0)>0))d=x});if(d)return d}}catch(_){}return ''}
const effW=rows=>{let a=0,b=0;rows.forEach(r=>{const w=+r.workers||0,e=+r.efficiency;if(e>0&&w>0){a+=e*w;b+=w}});return b?a/b:null};
async function production(date){const mo=date.slice(0,7);const [sw,ct]=await Promise.all([prodTool('sewing',mo),prodTool('cutting',mo)]);const ln=r=>'L'+String(r.lineNo||r.line||'').replace(/^Line\s*/i,'').replace(/^L/i,'').replace(/^0+/,'');
  const sd=sw.filter(r=>String(r.date).slice(0,10)===date),L=new Map();sd.forEach(r=>{const k=ln(r);if(!L.has(k))L.set(k,[]);L.get(k).push(r)});
  const line=new Map();L.forEach((a,k)=>line.set(k,{workers:Math.max(...a.map(x=>+x.workers||0)),pieces:a.reduce((s,x)=>s+(+x.pieces||0),0),eff:effW(a)}));
  const cd=ct.filter(r=>String(r.date).slice(0,10)===date);const from=new Date(new Date(date).getTime()-29*864e5).toISOString().slice(0,10);
  const l30=new Map();sw.forEach(r=>{const d=String(r.date).slice(0,10);if(d<from||d>date)return;const k=ln(r);if(!l30.has(k))l30.set(k,[]);l30.get(k).push(r)});const eff30=new Map();l30.forEach((a,k)=>eff30.set(k,effW(a)));
  return {line,sewDays:sd.length,cutWorkers:cd.length?Math.max(...cd.map(x=>+x.workers||0)):null,cutDays:cd.length,eff30}}
/* v1.7 2026-11-29 Paul：效率歷史（推算）——每條線每天效率（車縫日報，人數加權）、裁剪每天效率、品管每線每天檢驗／不良。給員工卡畫歷史表與圖表。 */
const lnK=r=>{const v=String(r.lineNo||r.line||r.lineName||'').replace(/^Line\s*/i,'').replace(/^L/i,'').replace(/^0+/,'');return /^\d{1,2}$/.test(v)?'L'+v:''};
function monthsIn(from,to){const out=[];let y=+from.slice(0,4),m=+from.slice(5,7);const ey=+to.slice(0,4),em=+to.slice(5,7);while(y<ey||(y===ey&&m<=em)){out.push(y+'-'+String(m).padStart(2,'0'));m++;if(m>12){m=1;y++}if(out.length>120)break}return out}
const EH={};
function effHistory(from,to){const k=from+'|'+to;if(EH[k])return EH[k];return EH[k]=(async()=>{const ms=monthsIn(from,to);const [sw,ct,qc]=await Promise.all(['sewing','cutting','qc'].map(t=>Promise.all(ms.map(m=>prodTool(t,m))).then(a=>a.flat())));
  const inR=r=>{const d=String(r.date||'').slice(0,10);return /^20\d\d-\d\d-\d\d$/.test(d)&&d>=from&&d<=to?d:''};
  const sew=new Map(),fac=new Map(),cut=new Map(),q=new Map(),gb=(M,k)=>{if(!M.has(k))M.set(k,new Map());return M.get(k)};
  const tmp=new Map();sw.forEach(r=>{const d=inR(r),l=lnK(r);if(!d||!l)return;const kk=l+'|'+d;if(!tmp.has(kk))tmp.set(kk,[]);tmp.get(kk).push(r)});
  tmp.forEach((a,kk)=>{const [l,d]=kk.split('|');gb(sew,l).set(d,{eff:effW(a),workers:Math.max(...a.map(x=>+x.workers||0)),pieces:a.reduce((s,x)=>s+(+x.pieces||0),0)})});
  const byD=new Map();sw.forEach(r=>{const d=inR(r);if(!d)return;if(!byD.has(d))byD.set(d,[]);byD.get(d).push(r)});byD.forEach((a,d)=>fac.set(d,{eff:effW(a),pieces:a.reduce((s,x)=>s+(+x.pieces||0),0)}));
  const cD=new Map();ct.forEach(r=>{const d=inR(r);if(!d)return;if(!cD.has(d))cD.set(d,[]);cD.get(d).push(r)});cD.forEach((a,d)=>cut.set(d,{eff:effW(a),pieces:a.reduce((s,x)=>s+(+x.pieces||0),0),workers:Math.max(...a.map(x=>+x.workers||0))}));
  qc.filter(r=>r&&!r._vrtEntity&&r.reportKind!=='sewingkpi').forEach(r=>{const d=inR(r);if(!d)return;const l=lnK(r)||'ALL';const m=gb(q,l),o=m.get(d)||{ins:0,rej:0};o.ins+=+r.inspected||0;o.rej+=+r.rejected||0;m.set(d,o)});
  /* 2026-12-01 Paul：以後品管、機修、倉庫的報告會寫「誰負責哪幾組」→ 智慧匯入後自動讀：某人某天出現在哪幾組的報告，那天就用那幾組的平均，不用人工勾。 */
  const who=new Map(),EK=/^(emp|empno|emp_no|empid|staff|staffid|staffno|inspector|inspectorid|qcby|qc|mechanic|mechanicid|by|worker|operator|person|people|members|crew|responsible|incharge)$/i;
  const addW=(id,d,l)=>{id=String(id||'').trim();if(!/^\d{1,6}$/.test(id)||!l)return;const k=pid(id)+'|'+d;if(!who.has(k))who.set(k,new Set());who.get(k).add(l)};
  qc.concat(sw).forEach(r=>{if(!r||typeof r!=='object')return;const d=inR(r),l=lnK(r);if(!d||!l)return;Object.keys(r).forEach(k=>{if(!EK.test(k))return;const v=r[k];(Array.isArray(v)?v:String(v==null?'':v).split(/[\s,，、;]+/)).forEach(x=>{const id=typeof x==='object'&&x?(x.id||x.emp||x.empNo):String(x).match(/^\d{1,6}/)?String(x).match(/^\d{1,6}/)[0]:'';addW(id,d,l)})})});
  return {sew,fac,cut,qc:q,who,from,to}})()}

/* v1.8 2026-12-01 Paul：每位員工都要有「歷史效率」，跟出勤一樣可以往回看（每天＋每月）。
   車工＝當天所在線（有支援／調動紀錄就換線）的效率；品管／機修／組長等＝負責的線（2 組、3 組…）平均效率；裁剪＝裁剪日報；
   都沒有＝全廠車縫平均。有 PSJHR 出勤時：沒打卡的日子不算進他的平均（只列出來、灰色）。推算值，不是個人計件。 */
async function effPerson(p,from,to,opts={}){
  const [H,att]=await Promise.all([effHistory(from,to),Promise.all([attRange(p.id,from,to),loadHR()]).then(([a,h])=>{const fs=(h&&h.files)||[];if(!fs.length)return null;const s=new Set(a.filter(([d,o])=>o&&(o.tin||o.tout||o.hrs>0)).map(x=>x[0]));const hr=new Map(a.map(([d,o])=>[d,+o.hrs||0]));return {has:d=>s.has(d),hrs:d=>hr.get(d)||0,cov:d=>fs.some(f=>f.r&&d>=f.r[0]&&d<=(f.r[1]||f.r[0]))}}).catch(()=>null)]);
  const A=assignOf(p),mv=moves().filter(m=>pid(m.emp)===pid(p.id));const selectedDuty=qcDutyFor(p.id,to,!!opts.referenceDuty);const qcJob=/qc|inline|endline/.test(A.job||''),cutJob=p.d==='cut'||A.job==='cutting';
  const lineOn=d=>{const sp=mv.find(m=>m.type==='support'&&m.date===d&&m.toGrp);if(sp){const l=lineOf({grp:sp.toGrp});if(l)return [l,'support']}
    const tr=mv.filter(m=>m.type==='transfer'&&m.date<=d).sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0];if(tr){const l=lineOf({grp:tr.toGrp});if(l)return [l,'']}
    const nx=mv.filter(m=>m.type==='transfer'&&m.date>d).sort((a,b)=>String(a.date).localeCompare(String(b.date)))[0];if(nx&&nx.fromGrp){const l=lineOf({grp:nx.fromGrp});if(l)return [l,'']}return [p.line,'']};
  /* 12/03 Paul：大組長管 3 組只算到 1 組 → 負責不只一組（或組長以上有指定負責組）就用那幾組的合計效率（人數加權） */const lines0=(!selectedDuty||opts.referenceDuty)&&A.lines&&A.lines.length&&(!(p.d==='sew'&&p.line&&!qcJob&&A.job!=='mechanic')||A.lines.length>1||(p.role&&p.role!=='member'))?A.lines:null;
  /* 2026-12-30 Paul：縮組暫調、每日支援——車工（組員）當天有「支援」或已過「調動」生效日，就以那筆紀錄的組為準，不被多組別／負責組平均蓋掉。生效日前、沒有紀錄的人、組長、助理、品管照原算法。 */
  const ownMv=p.d==='sew'&&!!p.line&&!qcJob&&A.job!=='mechanic'&&!selectedDuty&&roleOf(p)==='member';
  const moved=d=>{if(!ownMv)return false;const has=m=>!!m&&!!lineOf({grp:m.toGrp});if(mv.some(m=>m.type==='support'&&m.date===d&&has(m)))return true;return has(mv.filter(m=>m.type==='transfer'&&m.date<=d).sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0])};
  const stop=new Set(mv.filter(m=>m.type==='stop').map(m=>m.date));
  const days=[...new Set([...H.fac.keys(),...H.cut.keys()])].sort();
  const rows=days.filter(d=>employedDuring(p,d,d)||(!p.exit&&(!p.join||d>=p.join.slice(0,10))&&att?.has(d))).map(d=>{let eff=null,src='',ln='',rate=null;const dl=H.who&&H.who.get(pid(p.id)+'|'+d);const ml=linesFor(p.id,d),duty=qcDutyFor(p.id,d,!!opts.referenceDuty);const isQ=!!duty||qcJob||p.d==='qc';/* 品管每天可能換組：當天報告有寫他就用當天那幾組，沒有才用今年的負責組 */const lines=moved(d)?null:duty?(duty.lines||[]):isQ&&dl&&dl.size?[...dl]:ml&&ml.length?ml:dl&&dl.size?[...dl]:lines0;
    if(duty&&duty.qcScope==='cut_inline'){const c=H.cut.get(d);eff=c?c.eff:null;src='qc_cut_reference';ln='Cutting QC'}else if(duty&&duty.qcScope!=='endline'){src='qc_scope_no_eff';ln=qcScopeName(duty)}else if(cutJob){const c=H.cut.get(d);eff=c?c.eff:null;src='cut'}
    else if(lines){let a=0,b=0;lines.forEach(l=>{const x=H.sew.get(l)&&H.sew.get(l).get(d);if(x&&x.eff!=null){const w=x.workers||1;a+=x.eff*w;b+=w}});eff=b?a/b:null;ln=lines.join(',');src=duty?'qc_formal':isQ&&dl&&dl.size?'report':ml&&ml.length?'mechsheet':dl&&dl.size?'report':'lines';
      if(isQ){let i=0,r=0;lines.forEach(l=>{const x=H.qc.get(l)&&H.qc.get(l).get(d);if(x){i+=x.ins;r+=x.rej}});rate=i?r/i:null}}
    else{const [l,tag]=lineOn(d);ln=l?(l+(tag?' 🔀':'')):'';const x=l&&H.sew.get(l)&&H.sew.get(l).get(d);if(x){eff=x.eff;src='line'}else if(!l){const f=H.fac.get(d);eff=f?f.eff:null;src='factory'}}
    /* 2026-12-02 Paul：品管的效率先用「檢出瑕疵率」——有負責組用那幾組，還沒選組就用全廠品管 */
    if(!duty&&(qcJob||p.d==='qc')&&rate==null){const Ls=lines&&lines.length?lines:[...H.qc.keys()];let i=0,r2=0;Ls.forEach(l=>{const x=H.qc.get(l)&&H.qc.get(l).get(d);if(x){i+=x.ins;r2+=x.rej}});rate=i?r2/i:null;if(!lines||!lines.length)ln=ln||'QC ALL'}
    const pr=att&&att.cov(d)?att.has(d):null;return {d,eff:eff==null?null:(eff>1.5?eff:eff*100),rate,ln,src,present:pr,hrs:att?att.hrs(d):0,stop:stop.has(d)}}).filter(r=>r.eff!=null||r.rate!=null);
  const counted=r=>r.eff!=null&&r.present!==false&&!r.stop;const avgOf=a=>{const b=a.filter(counted);return b.length?b.reduce((s,r)=>s+r.eff,0)/b.length:null};
  const M=new Map();rows.forEach(r=>{const k=r.d.slice(0,7);if(!M.has(k))M.set(k,[]);M.get(k).push(r)});
  const months=[...M].sort((a,b)=>b[0].localeCompare(a[0])).map(([ym,a])=>{const rt=a.filter(r=>r.rate!=null);return {ym,avg:avgOf(a),best:a.filter(counted).length?Math.max(...a.filter(counted).map(r=>r.eff)):null,counted:a.filter(counted).length,absent:a.filter(r=>r.present===false).length,stop:a.filter(r=>r.stop).length,hrs:Math.round(a.reduce((s,r)=>s+(r.hrs||0),0)*10)/10,rate:rt.length?rt.reduce((s,r)=>s+r.rate,0)/rt.length:null}});
  const rC=rows.filter(r=>r.rate!=null&&r.present!==false&&!r.stop);const rateAvg=rC.length?rC.reduce((a,r)=>a+r.rate,0)/rC.length:null;
  return {rows,months,rateAvg,rateDays:rC.length,isQC:!!(qcJob||p.d==='qc'),avg:avgOf(rows),basis:selectedDuty?(selectedDuty.qcScope==='cut_inline'?'qc_cut_reference':selectedDuty.qcScope==='endline'?'qc_formal':'qc_scope_no_eff'):cutJob?'cut':rows.some(r=>r.src==='mechsheet')?'mechsheet':rows.some(r=>r.src==='report')?'report':lines0?'lines':(rows.some(r=>r.src==='line')?'line':'factory'),job:A.job||'',lines:selectedDuty?(selectedDuty.lines||[]):lines0||[],scope:selectedDuty?qcScopeName(selectedDuty):'',dutyFrom:selectedDuty&&selectedDuty.from,hasAtt:!!att,from,to,cont:containers().filter(c=>(c.crew||[]).some(x=>pid(x)===pid(p.id))&&c.date>=from&&c.date<=to)}}
/* 2026-12-02 機修負責組別（月檔）：備件日報 Excel 的「MECH LINES」工作表，一個月填一次、有變才加一列（生效月份）。
   lines[] 例 ['L1','L5']。某一天用「生效月份 ≤ 當月」最新的一列。 */
const mechLines=()=>ROWS.filter(r=>r.kind==='mechLines'&&!r.deleted);
function linesFor(id,d){const duty=qcDutyFor(id,d);if(duty)return (duty.lines||[]).slice();const ym=String(d||'').slice(0,7);const a=mechLines().filter(r=>pid(r.emp)===pid(id)&&String(r.from||'')<=ym).sort((x,y)=>String(y.from).localeCompare(String(x.from)));return a.length?(a[0].lines||[]):null}
function parseMechSheet(XL,wb){const sn=wb.SheetNames.find(n=>/mech.?lines|ជាងទទួលខុសត្រូវ|機修負責/i.test(n));const out=[];if(!sn)return out;
  const aoa=XL.utils.sheet_to_json(wb.Sheets[sn],{header:1,raw:false,defval:''});const hi=aoa.findIndex(r=>r.some(c=>/tech\s*id|លេខជាង/i.test(String(c))));if(hi<0)return out;const hd=aoa[hi].map(c=>String(c));
  const ci=re=>hd.findIndex(h=>re.test(h));const cM=ci(/effective|month|ខែ/i),cT=ci(/tech\s*id|លេខជាង/i),cN=ci(/name|ឈ្មោះ/i),cR=ci(/role|តួនាទី/i);const lc=[];hd.forEach((h,i)=>{const m=h.match(/line\s*#?\s*(\d{1,2})/i);if(m)lc.push([i,'L'+(+m[1])])});
  let lastM='';aoa.slice(hi+1).forEach(r=>{const t=String(r[cT]||'').trim();if(!/^\d{1,6}$/.test(t))return;let m=String(r[cM]||'').trim().replace(/\//g,'-');if(/^\d{4}-\d{1,2}/.test(m))m=m.slice(0,4)+'-'+m.split('-')[1].padStart(2,'0');else m=lastM;if(!m)return;lastM=m;
    const lines=lc.filter(([i])=>String(r[i]||'').trim()&&!/^(0|no|n|x|false|-)$/i.test(String(r[i]).trim())).map(([,l])=>l);if(!lines.length)return;
    out.push({id:'ML_'+pid(t)+'_'+m,kind:'mechLines',emp:t,name:cN>=0?String(r[cN]||''):'',role:cR>=0?String(r[cR]||''):'',from:m,lines,date:m+'-01'})});return out}
/* 備件日報每天的 Tech ID＋線別 → 某人某天在哪幾組換件（MECH LINES 沒填時當參考） */
function parseTechDaily(XL,wb){const out=[];wb.SheetNames.forEach(sn=>{const aoa=XL.utils.sheet_to_json(wb.Sheets[sn],{header:1,raw:false,defval:''});const hi=aoa.findIndex(r=>r.some(c=>/maintenance\s*technician|tech\s*id/i.test(String(c))));if(hi<0||/mech.?lines|control|event/i.test(sn))return;
  const hd=aoa[hi].map(String),cT=hd.findIndex(h=>/maintenance\s*technician|tech\s*id/i.test(h));const lc=[];hd.forEach((h,i)=>{const m=h.match(/line\s*#\s*(\d{1,2})/i);if(m)lc.push([i,'L'+(+m[1])])});
  let d='';aoa.slice(0,hi).forEach(r=>r.forEach(c=>{const s=String(c);const m=s.match(/(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})/)||s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);if(!d&&m){d=m[1].length===4?m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'):(m[3].length===2?'20'+m[3]:m[3])+'-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0')}}));
  if(!d){const m=sn.match(/^(\d{1,2})-(\d{1,2})$/);if(m)d=new Date().getFullYear()+'-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0')}
  aoa.slice(hi+1).forEach(r=>{const t=String(r[cT]||'').trim();if(!/^\d{1,6}$/.test(t)||!d)return;lc.forEach(([i,l])=>{if(+r[i]>0)out.push({emp:t,date:d,line:l,qty:+r[i]})})})});return out}
/* 倉庫上下櫃（人員績效）：每一櫃一筆，記日期、櫃號、進／出、人員工號、箱數、起訖時間 */
const containers=()=>ROWS.filter(r=>r.kind==='cont'&&!r.deleted).map(r=>Object.assign({},r,{crew:String(r.crew||'').split(/[\s,，、;]+/).filter(Boolean)})).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
/* 技能矩陣（PSJHR 多能工，模組 3 完成後由雲端工具 skills 提供；還沒有就回空） */
let SKP=null;function skills(){return SKP||(SKP=(async()=>{const G=gas();if(!G)return new Map();try{const m=await fetch(G+'?action=smartManifest&tool=skills&t='+Date.now(),{redirect:'follow',cache:'no-store'}).then(r=>r.json());const H=(m.data||m).hashes||{};const ks=Object.keys(H);
  const bs=await Promise.all(ks.map(x=>fetch(G+'?action=smartBucket&tool=skills&bucket='+encodeURIComponent(x)+'&hash='+encodeURIComponent(H[x]),{redirect:'follow'}).then(r=>r.json()).then(j=>((j.data&&j.data.records)||[]).map(r=>r._vrtValue||r)).catch(()=>[])));const M=new Map();
  bs.flat().filter(r=>r&&r.emp&&!r.deleted&&r.kind!=='op').forEach(r=>{const k=pid(r.emp);if(!M.has(k))M.set(k,[]);M.get(k).push(r)});return M}catch(_){return new Map()}})())}
/* 2026-12-02 Paul：部門主管（例：車間主任管裁剪／車縫／機修／品管；倉庫主管管倉庫＋包裝成品倉；廠協理＝全廠）——人名不寫進程式，存在雲端 head 列，可隨時換人 */
function heads(){return ROWS.filter(r=>r.kind==='head'&&!r.deleted).sort((a,b)=>String(a.order||9).localeCompare(String(b.order||9))||String(a.from||'').localeCompare(String(b.from||'')))}
function headsFor(dept){return heads().filter(h=>(h.depts||[]).indexOf('*')>=0||(h.depts||[]).indexOf(dept)>=0)}
g.VRTPeople={version:'2.2.0',latestDate,qcDutyFor,qcScopeName,qc3Range,qcThree,heads,headsFor,mechLines,linesFor,parseMechSheet,parseTechDaily,containers,effPerson,effHistory,attPeriod,AREAS,parseNote,JOBS,autoJob,autoLines,assigns,assignOf,rawpunch,lineOf,production,skills,DEPTS,ROLE,MOVE,loadHR,attendance,attRange,photo,deptOf,roleOf,activeOn,employedDuring,formerOn,pid,loadCloud,save,upsert,groupMap,moves,rows:()=>ROWS,on:f=>LIS.push(f)};
})(window);
