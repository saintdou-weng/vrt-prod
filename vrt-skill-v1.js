/* 多能工表匯入 vrt-skill-v1.js v1.0（2026-11-30，Paul：車縫給多能工表，AI 用來設定多能工）
   讀「VRT_車縫多能工表」Excel 的「多能工」分頁（第 3 列是表頭：線別、工號、姓名…、主要機台、各機台「代碼 名稱」欄、可支援線別、備註、評定人、評定日），
   每個人每台機一筆：{emp, code, op, level 1–5, grade ⊕◔◑◕●, line, main, support, rater, ratedAt}，存到雲端工具 skills（員工卡的「多能工」就讀這裡）。
   · 熟悉度格子只認開頭數字 1–5；空白＝不會。
   · 再匯入一次：同一個人、同一台機以新的為準；這次檔案裡有這個人、但那台機變空白 → 那筆標成刪除（只是技能紀錄，不是照片）。檔案裡沒有的人不動。
   · 表頭沒有「代碼 名稱」格式的欄（例如新加的機台只寫中文）也收，代碼用欄名。 */
(function(g){'use strict';
const GR=['','⊕','◔','◑','◕','●'];
const pid=v=>String(v==null?'':v).trim().replace(/^0+(?=\d)/,'');
const FIX=/^(線別|工號|姓名|高棉名|性別|職位|到職日|年資|主要機台|熟練以上|多能工|可支援線別|備註|評定人|評定日)/;
function parse(wb){const name=wb.SheetNames.find(n=>/多能工|skill/i.test(n))||wb.SheetNames[0];const ws=wb.Sheets[name];
  const A=XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:''});let h=A.findIndex(r=>r.some(c=>/^工號/.test(String(c).trim()))&&r.some(c=>/^線別/.test(String(c).trim())));if(h<0)throw new Error('找不到表頭（要有「線別」「工號」兩欄）');
  const H=A[h].map(c=>String(c).trim()),ix=re=>H.findIndex(c=>re.test(c));const I={line:ix(/^線別/),emp:ix(/^工號/),name:ix(/^姓名/),main:ix(/^主要機台/),sup:ix(/^可支援/),note:ix(/^備註/),rater:ix(/^評定人/),date:ix(/^評定日/)};
  const M=H.map((c,i)=>({c,i})).filter(x=>x.c&&!FIX.test(x.c)).map(x=>{const m=x.c.match(/^([A-Z][A-Z0-9]{0,5})\s+(.+)$/);return {i:x.i,code:m?m[1]:x.c,op:m?m[2]:x.c}});
  const now=new Date().toISOString(),out=[],people=new Set();let filled=0;
  A.slice(h+1).forEach(r=>{const emp=pid(r[I.emp]);if(!emp||/^9999$/.test(emp))return;people.add(emp);const line=String(r[I.line]||'').trim();
    const base={emp,line,name:I.name>=0?String(r[I.name]||'').trim():'',main:I.main>=0?String(r[I.main]||'').trim():'',support:I.sup>=0?String(r[I.sup]||'').trim():'',rater:I.rater>=0?String(r[I.rater]||'').trim():'',ratedAt:I.date>=0?String(r[I.date]||'').trim().slice(0,10):''};
    M.forEach(m=>{const v=String(r[m.i]||'').trim(),lv=+(v.match(/^[1-5]/)||[0])[0];if(!lv)return;filled++;out.push(Object.assign({id:'SK_'+emp+'_'+m.code,kind:'skill',code:m.code,op:m.op,level:lv,grade:GR[lv],updatedAt:now,_smartBucket:'skills_'+(line||'x').replace(/[^\w一-鿿]/g,'')},base))})});
  return {sheet:name,machines:M,records:out,people:[...people],filled}}
function smart(){return new Promise((res,rej)=>{if(g.VRTSmartSync)return res(g.VRTSmartSync);const s=document.createElement('script');s.src='vrt-smart-sync-v3.js?v=4.19.0';s.onload=()=>g.VRTSmartSync?res(g.VRTSmartSync):rej(new Error('Smart Sync'));s.onerror=()=>rej(new Error('Smart Sync'));document.head.appendChild(s)})}
/* 跟雲端現有的合併後上傳 */
async function save(parsed,existingMap){const S=await smart();const cur=new Map();(existingMap?[...existingMap.values()].flat():[]).forEach(r=>cur.set(r.id||('SK_'+r.emp+'_'+(r.code||r.op)),r));
  const inFile=new Set(parsed.people),now=new Date().toISOString(),seen=new Set();parsed.records.forEach(r=>{cur.set(r.id,r);seen.add(r.id)});let del=0;
  cur.forEach((r,k)=>{if(inFile.has(pid(r.emp))&&!seen.has(k)&&!r.deleted){cur.set(k,Object.assign({},r,{deleted:true,updatedAt:now}));del++}});
  const rows=[...cur.values()];const res=await S.push({tool:'skills',records:rows,meta:{kind:'skills',count:rows.length,updatedAt:now},onStatus:()=>{}});if(res&&res.ok===false)throw new Error(res.error||res.message||'上傳失敗');return {rows,del,res}}
g.VRTSkill={version:'1.0.0',parse,save,GR};
})(window);
