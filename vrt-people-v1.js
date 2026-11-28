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
 ['sew','🧵','車縫','Sewing','ដេរ',/SEW|車縫|縫製|OPERATOR|車工|^L\s*\d|LINE\s*\d|APRON/i],
 ['cut','✂️','裁剪','Cutting','កាត់',/CUT|裁剪|裁床|裁片/i],
 ['qc','🔍','QC 品管','QC','QC',/\bQ\.?C\b|\bQ\.?A\b|QUALITY|品管|品檢|檢驗|INSPECT/i],
 ['ie','📐','IE 工程','IE','IE',/\bIE\b|INDUSTRIAL|工業工程|標準工時/i],
 ['mnt','🔧','機修','Maintenance','ជួសជុល',/MECHANIC|MAINT|機修|維修|ELECTRIC|電工|TECHNICIAN/i],
 ['marker','📏','Marker 馬克','Marker','ម៉ាកឃ័រ',/MARKER|馬克|排版|PATTERN|紙樣|版房|CAD/i],
 ['fabric','🧶','布倉','Fabric WH','ឃ្លាំងក្រណាត់',/FABRIC|布倉|布料倉|面料倉/i],
 ['trim','🧷','輔料倉','Trim WH','ឃ្លាំងគ្រឿងបន្សំ',/TRIM|ACCESSOR|輔料|副料/i],
 ['fg','📦','成品倉','FG WH','ឃ្លាំងទំនិញ',/FINISHED|\bF\.?G\b|成品倉|成品/i]];
const ORDER=['marker','fabric','trim','fg','ie','mnt','qc','cut','sew'];/* 先比對範圍小的，避免「QC 線」被當車縫、「Marker」被當裁剪 */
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
  const jc={};(db.jobcode||[]).forEach(j=>jc[j.code]=j.desc);(db.emp||[]).forEach(r=>{const o=M.get(T(r.emp_no));if(o&&!o.pos&&r.title_code)o.pos=jc[r.title_code]||r.title_code;if(o&&!o.dept&&r.dept_code)o.dept=r.dept_code});
  [...(db.basepay||[]),...(db.contact||[])].forEach(r=>{const o=M.get(T(r.emp_no));if(!o)return;if(!o.dept&&r.dept&&!/^\d{3}$/.test(r.dept))o.dept=T(r.dept);if(!o.pos&&r.title)o.pos=T(r.title)});
  ['emp','empdet'].forEach(k=>Object.entries((db.edits||{})[k]||{}).forEach(([id,p])=>{const o=M.get(T(id));if(!o||!p||typeof p!=='object')return;if(p.del&&k==='emp'){M.delete(T(id));return}const f=p.f||p.fields||p;F.forEach(([a,b])=>{if(Object.prototype.hasOwnProperty.call(f,b))o[a]=T(f[b])})}));
  return [...M.values()].sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}))}
const activeOn=(p,d)=>!(p.join&&p.join.slice(0,10)>d)&&!(p.exit&&p.exit.slice(0,10)<=d)&&!/^(resigned|terminated|inactive|離職|离职)$/i.test(p.status||'');
let HR=null;
async function loadHR(){if(HR)return HR;const db=await hrGet('db_v1');if(!db||!Array.isArray(db.emp)||!db.emp.length){HR={none:true,people:[],files:[]};return HR}
  const files=(db.hrfiles||[]).filter(f=>f.rep==='att').map(f=>{let r=f.range;try{if(typeof r==='string')r=JSON.parse(r)}catch(_){r=null}return Object.assign({},f,{r})}).filter(f=>f.r&&f.r[0]);
  HR={people:roster(db),files,through:files.map(f=>T(f.r[1]||f.r[0])).sort().pop()||''};return HR}
const BAT=new Map();
async function attendance(date){const h=await loadHR();const fs=h.files.filter(f=>f.r[0]<=date&&(f.r[1]||f.r[0])>=date).sort((a,b)=>T(a.at).localeCompare(T(b.at)));const out=new Map();let missing=0;
  for(const f of fs){if(!BAT.has(f.key))BAT.set(f.key,hrGet('bat|'+f.key));const b=await BAT.get(f.key);if(!b){missing++;continue}
    unpack(b).forEach(r=>{if(T(r.date).slice(0,10)!==date||!T(r.emp_no))return;const tin=T(r.time_in),tout=T(r.time_out),hrs=+r.hrs_actual||0,ok=v=>v&&!/^(?:-|—|0|00:00(?::00)?)$/.test(v);out.set(T(r.emp_no),{tin,tout,hrs,present:ok(tin)||ok(tout)||hrs>0})})}
  return {map:out,files:fs.length,missing}}
async function attRange(id,from,to){const h=await loadHR();const fs=h.files.filter(f=>(f.r[1]||f.r[0])>=from&&f.r[0]<=to);const out=new Map();
  for(const f of fs){if(!BAT.has(f.key))BAT.set(f.key,hrGet('bat|'+f.key));const b=await BAT.get(f.key);unpack(b).forEach(r=>{const d=T(r.date).slice(0,10);if(T(r.emp_no)!==id||d<from||d>to)return;out.set(d,{tin:T(r.time_in),tout:T(r.time_out),hrs:+r.hrs_actual||0})})}
  return [...out].sort((a,b)=>a[0].localeCompare(b[0]))}
const photo=id=>hrGet('photo|'+pid(id)).then(p=>typeof p==='string'?p:p&&(p.data||p.dataUrl)||'').catch(()=>'');
/* ── 部門歸類 ── */
function deptOf(p,map){const gk=N(p.grp||p.dept);if(gk&&map[gk])return map[gk];const s=[p.grp,p.dept,p.pos].join(' ');for(const k of ORDER){const d=DEPTS.find(x=>x[0]===k);if(d[5].test(s))return k}return ''}
const roleOf=p=>{const s=[p.pos,p.grp].join(' ');const r=ROLE.find(x=>x[4].test(s));return r?r[0]:'member'};
/* ── 雲端：組別對照＋停工／支援紀錄 ── */
function gas(){try{if(g.VRTPlatform&&g.VRTPlatform.getGasUrl){const u=g.VRTPlatform.getGasUrl();if(u)return u}}catch(_){}try{return (g.VRT_DEPLOY_CONFIG&&g.VRT_DEPLOY_CONFIG.gasUrl)||localStorage.getItem('vrt_portal_gas_url')||''}catch(_){return ''}}
function idb(){return new Promise((res,rej)=>{const q=indexedDB.open(IDB,1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function iget(k){const d=await idb();return new Promise(r=>{const t=d.transaction('kv').objectStore('kv').get(k);t.onsuccess=()=>r(t.result);t.onerror=()=>r(null)})}
async function iset(k,v){const d=await idb();return new Promise(r=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>r(true);t.onerror=()=>r(false)})}
let ROWS=[];const LIS=[];
async function loadCloud(){const c=await iget('rows').catch(()=>null);if(c&&c.rows)ROWS=c.rows;const G=gas();if(!G)return ROWS;
  try{const m=await fetch(G+'?action=smartManifest&tool='+TOOL+'&t='+Date.now(),{redirect:'follow',cache:'no-store'}).then(r=>r.json());const d=m.data||m,H=d.hashes||{};if(!Object.keys(H).length)return ROWS;
    const ch=(c&&c.h)||{},cb=(c&&c.b)||{},b={},h={};
    await Promise.all(Object.keys(H).map(async k=>{if(ch[k]===H[k]&&cb[k]){b[k]=cb[k];h[k]=H[k];return}const j=await fetch(G+'?action=smartBucket&tool='+TOOL+'&bucket='+encodeURIComponent(k)+'&hash='+encodeURIComponent(H[k])+'&t='+Date.now(),{redirect:'follow',cache:'no-store'}).then(r=>r.json());const x=j.data||j;b[k]=x.records||x.rows||[];h[k]=H[k]}));
    ROWS=Object.values(b).flat();await iset('rows',{rows:ROWS,h,b})}catch(e){console.warn('[VRTPeople] cloud',e)}LIS.forEach(f=>{try{f()}catch(_){}});return ROWS}
function smartSync(){return new Promise((res,rej)=>{if(g.VRTSmartSync)return res(g.VRTSmartSync);const s=document.createElement('script');s.src='vrt-smart-sync-v3.js?v=4.19.0';s.onload=()=>g.VRTSmartSync?res(g.VRTSmartSync):rej(new Error('Smart Sync'));s.onerror=()=>rej(new Error('Smart Sync'));document.head.appendChild(s)})}
async function save(rows){rows=rows.map(r=>Object.assign({},r,{_smartBucket:r.kind==='map'?'people_map':'people_'+String(r.date||'0000').slice(0,4)}));const S=await smartSync();
  const res=await S.push({tool:TOOL,records:rows,meta:{kind:'people',count:rows.length},onStatus:()=>{}});if(res&&res.ok===false)throw new Error(res.error||res.message||'上傳失敗');ROWS=rows;await iset('rows',{rows,h:{},b:{}});LIS.forEach(f=>{try{f()}catch(_){}});return res}
const groupMap=()=>{const o={};ROWS.filter(r=>r.kind==='map'&&!r.deleted).forEach(r=>o[r.grp]=r.dept);return o};
const moves=()=>ROWS.filter(r=>r.kind==='move'&&!r.deleted).sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.updatedAt).localeCompare(String(a.updatedAt)));
function upsert(rec){const rows=ROWS.slice(),now=new Date().toISOString();rec=Object.assign({},rec,{updatedAt:now});if(!rec.id)rec.id=(rec.kind==='map'?'M_'+N(rec.grp).replace(/[^A-Z0-9]+/g,'_'):'MV'+Date.now().toString(36)+Math.random().toString(36).slice(2,5));const i=rows.findIndex(r=>r.id===rec.id);if(i>=0)rows[i]=Object.assign({},rows[i],rec,{history:(rows[i].history||[]).concat([{at:now,before:Object.fromEntries(Object.entries(rows[i]).filter(([k])=>!/^(history|_smartBucket)$/.test(k)))}]).slice(-20)});else rows.push(Object.assign({createdAt:now},rec));return rows}
g.VRTPeople={version:'1.0.0',DEPTS,ROLE,MOVE,loadHR,attendance,attRange,photo,deptOf,roleOf,activeOn,pid,loadCloud,save,upsert,groupMap,moves,rows:()=>ROWS,on:f=>LIS.push(f)};
})(window);
