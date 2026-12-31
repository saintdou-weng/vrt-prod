/* 上下櫃 v1.0（2026-12-31 Paul：倉庫搬櫃人員連到員工卡——每月進出口幾櫃、他搬幾櫃、幾天、幾小時；Telegram 檔案自動匯入）
   網頁（上下櫃頁、員工卡、人員效率）和公司電腦背景匯入共用這一份：讀 Excel、合併、統計。資料存在 people 雲端 kind:'cont'，不存姓名。
   一列＝一段作業。同一格寫兩個櫃號＝同一段時間做兩櫃（n=2），時間和箱數只算一次。 */
(function(g){'use strict';
const S=v=>String(v==null?'':v).trim(),p2=n=>String(n).padStart(2,'0');
const pid=no=>{const m=S(no).match(/^0*([A-Za-z]?\d+)/);return m?m[1]:S(no)};
const HD={date:/date|日期|កាលបរិច្ឆេទ/i,io:/in\s*\/?\s*out|進.?出|ចូល/i,size:/size|櫃型|ទំហំ/i,no:/container|櫃號|លេខកុងតឺន័រ/i,ppl:/^people|人數|ចំនួនមនុស្ស/i,crew:/employee|emp\.?\s*id|工號|លេខបុគ្គលិក/i,from:/^start|開始|ម៉ោងចាប់ផ្តើម/i,to:/^end|結束|ម៉ោងបញ្ចប់/i,qty:/carton|箱數|ចំនួនកេស/i};
function headerAt(aoa){for(let i=0;i<Math.min(aoa.length,15);i++){const r=(aoa[i]||[]).map(v=>S(v).replace(/\s+/g,' '));const c={};
  for(const k of ['crew','date','no','io','size','ppl','from','to','qty']){const j=r.findIndex((v,x)=>v&&HD[k].test(v)&&!Object.values(c).includes(x));if(j>=0)c[k]=j}
  if(c.date!=null&&c.no!=null&&c.crew!=null)return {i,c}}return null}
function dateOf(v){if(v instanceof Date)return isNaN(v)?'':v.getFullYear()+'-'+p2(v.getMonth()+1)+'-'+p2(v.getDate());
  if(typeof v==='number'||/^\d{5}(\.\d+)?$/.test(S(v))){const n=Math.floor(+v);return n>40000&&n<60000?new Date((n-25569)*864e5).toISOString().slice(0,10):''}
  const s=S(v);let m=s.match(/^(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})/),y,mo,d;if(m)[,y,mo,d]=m;else if((m=s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](20\d{2})/)))[,d,mo,y]=m;else return '';
  const o=y+'-'+p2(mo)+'-'+p2(d),t=new Date(o+'T00:00:00Z');return !isNaN(t)&&t.toISOString().slice(0,10)===o?o:''}
/* 結束時間有時被 Excel 存成「1900-01-15 15:15」→ 只取時間 */
function timeOf(v){if(v instanceof Date)return isNaN(v)?'':p2(v.getHours())+':'+p2(v.getMinutes());
  if(typeof v==='number'){const f=Math.round((v-Math.floor(v))*1440);return v>0&&f<1440?p2(Math.floor(f/60))+':'+p2(f%60):''}
  const m=S(v).match(/(\d{1,2})\s*[:.hH]\s*(\d{2})(?::\d{2})?\s*([ap]m)?\s*$/i);if(!m)return '';let h=+m[1];if(/pm/i.test(m[3]||'')&&h<12)h+=12;if(/am/i.test(m[3]||'')&&h===12)h=0;return h<24&&+m[2]<60?p2(h)+':'+m[2]:''}
const crewOf=v=>[...new Set((Array.isArray(v)?v.map(S).join(','):S(v)).split(/[^0-9A-Za-z]+/).filter(x=>/^[A-Za-z]?\d{1,6}$/.test(x)))];
const nosOf=v=>[...new Set(S(v).toUpperCase().split(/[\r\n,;，、\/+&]+/).map(x=>x.replace(/\s+/g,'')).filter(Boolean))];
const goodNo=x=>/^[A-Z]{4}\d{7}/.test(x);
/* 箱數欄可能是數字，也可能是「FABRIC 100R= 5000Y / 20CTN = 3000PCS」：拆出箱、卷、碼、件，原文照留 */
function cargoOf(v){if(typeof v==='number')return {qty:v};const s=S(v).replace(/\s+/g,' ');if(!s)return {};if(/^[\d,]+(\.\d+)?$/.test(s))return {qty:+s.replace(/,/g,'')};
  const one=re=>{const m=s.match(re);return m?+m[1].replace(/,/g,''):null},o={cargo:s.slice(0,240)};const q=one(/([\d,]+)\s*(?:CTNS?|CARTONS?|箱)\b/i),r=one(/([\d,]+)\s*(?:ROLLS?|ROLS?|R)\b/i),y=one(/([\d,]+)\s*(?:YARDS?|YDS?|Y)\b/i),p=one(/([\d,]+)\s*(?:PCS?|PIECES)\b/i);
  if(q!=null)o.qty=q;if(r!=null)o.rolls=r;if(y!=null)o.yards=y;if(p!=null)o.pcs=p;return o}
const mins=t=>{const m=S(t).match(/^(\d{1,2}):(\d{2})/);return m?+m[1]*60+ +m[2]:null};
const minutes=c=>{const a=mins(c.from),b=mins(c.to);return a!=null&&b!=null&&b>a?b-a:null};
const count=c=>Math.max(1,+c.n||1);
function parse(X,wb,opts={}){const rows=[],held=[];let found=false;
  for(const sn of wb.SheetNames||[]){const aoa=X.utils.sheet_to_json(wb.Sheets[sn],{header:1,raw:true,defval:''}),h=headerAt(aoa);if(!h)continue;found=true;
    for(let i=h.i+1;i<aoa.length;i++){const r=aoa[i]||[],at=k=>h.c[k]==null?'':r[h.c[k]];if(!['date','no','crew','from','to','qty'].some(k=>S(at(k))))continue;
      if(r.some(v=>/example|ឧទាហរណ៍|範例/i.test(S(v)))||/TCLU1234567/i.test(S(at('no'))))continue;
      const row=i+1,date=dateOf(at('date')),nos=nosOf(at('no')),crew=crewOf(at('crew'));
      const bad=!date?'日期讀不到':opts.today&&date>opts.today?'日期在未來':!nos.length?'沒有櫃號':!crew.length?'沒有工號':'';
      if(bad){held.push({row,date,style:nos[0]||'',reason:'第 '+row+' 列 '+bad});continue}
      const ioT=S(at('io')),io=/out|出|ចេញ/i.test(ioT)?'out':/in|進|ចូល/i.test(ioT)?'in':'';if(!io){held.push({row,date,style:nos[0],reason:'第 '+row+' 列 沒寫進／出'});continue}
      const from=timeOf(at('from')),to=timeOf(at('to')),ppl=+S(at('ppl'))||null,zs=S(at('size')),flags=[];
      if(ppl&&ppl!==crew.length)flags.push('people');if(!from||!to||minutes({from,to})==null)flags.push('time');if(nos.some(x=>!goodNo(x)))flags.push('no');
      rows.push(Object.assign({kind:'cont',date,no:nos.join(' / '),n:nos.length,io,size:/45/.test(zs)?'45':/20/.test(zs)?'20':/40/.test(zs)?'40':'',from,to,ppl:ppl||crew.length,crew:crew.join(','),flags:flags.join(','),src:'file'},cargoOf(at('qty'))))}}
  if(!found)throw Error('PARSE_UNRECOGNIZED');return {rows,held}}
const nk=no=>S(no).toUpperCase().replace(/[^A-Z0-9]/g,'');
const F=['date','no','n','io','size','from','to','ppl','crew','qty','rolls','yards','pcs','cargo','flags','src'];
const sig=r=>JSON.stringify(F.map(k=>r[k]==null?'':String(r[k])));
/* 合併：同日期＋進出＋櫃號＝同一筆（櫃號改過就用同日期＋進出＋開始時間認）。頁面上手動改過或刪掉的，檔案不會蓋回去；舊檔不蓋新檔。 */
function merge(existing,incoming,opts={}){const now=opts.now||new Date().toISOString(),stamp=+opts.stamp||0,out=(existing||[]).slice(),used=new Set();let added=0,overwritten=0,skipped=0;const kept=[];
  for(const r of incoming){const is=x=>x&&x.kind==='cont'&&x.date===r.date&&x.io===r.io;
    let i=out.findIndex(x=>is(x)&&nk(x.no)===nk(r.no)&&!used.has(x.id));if(i<0&&out.some(x=>is(x)&&nk(x.no)===nk(r.no))){skipped++;continue}
    if(i<0&&r.from)i=out.findIndex(x=>is(x)&&x.src==='file'&&x.from===r.from&&!used.has(x.id)&&!incoming.some(q=>q!==r&&q.date===x.date&&q.io===x.io&&nk(q.no)===nk(x.no))&&crewOf(x.crew).some(c=>crewOf(r.crew).map(pid).includes(pid(c))));
    const b='people_'+r.date.slice(0,4);
    if(i<0){let id='CTF_'+r.date.replace(/-/g,'')+'_'+r.io+'_'+nk(r.no).slice(0,30);const rec=Object.assign({id},r,{srcAt:stamp,createdAt:now,updatedAt:now,_smartBucket:b});out.push(rec);used.add(id);added++;continue}
    const o=out[i];used.add(o.id);if(o.deleted||o.src!=='file'){kept.push(o.id);skipped++;continue}
    if((+o.srcAt||0)>stamp||sig(o)===sig(r)){skipped++;continue}
    const x=Object.assign({},o);F.forEach(k=>{if(r[k]===undefined)delete x[k];else x[k]=r[k]});out[i]=Object.assign(x,{srcAt:stamp,updatedAt:now,_smartBucket:b});overwritten++}
  return {records:out,added,overwritten,skipped,kept}}
/* 統計：全廠與個人，依月份。時數＝起訖時間（沒扣午休）；同一人同一時段重疊只算一次。 */
function span(list){const D=new Map();list.forEach(c=>{const a=mins(c.from),b=mins(c.to);if(a==null||b==null||b<=a)return;(D.get(c.date)||D.set(c.date,[]).get(c.date)).push([a,b])});let t=0;D.forEach(v=>{v.sort((a,b)=>a[0]-b[0]);let e=-1;v.forEach(([a,b])=>{if(b>e){t+=b-Math.max(a,e);e=b}})});return t}
function sumOf(list){const n=f=>list.filter(f).reduce((s,c)=>s+count(c),0);const o={list,n:n(()=>true),in:n(c=>c.io!=='out'),out:n(c=>c.io==='out'),days:new Set(list.map(c=>c.date)).size,min:span(list),noTime:list.filter(c=>minutes(c)==null).length};
  const t=list.filter(c=>minutes(c)!=null);const tn=t.reduce((s,c)=>s+count(c),0);o.per=tn?t.reduce((s,c)=>s+minutes(c),0)/tn:null;
  const q=t.filter(c=>c.io==='out'&&+c.qty>0);const mh=q.reduce((s,c)=>s+minutes(c)/60*Math.max(1,crewOf(c.crew).length),0);o.cph=mh?q.reduce((s,c)=>s+ +c.qty,0)/mh:null;o.ctn=list.filter(c=>c.io==='out').reduce((s,c)=>s+(+c.qty||0),0);return o}
const has=(c,emp)=>crewOf(c.crew).some(x=>pid(x)===pid(emp));
function months(conts,emp){const M=new Map();(conts||[]).forEach(c=>{const k=S(c.date).slice(0,7);(M.get(k)||M.set(k,[]).get(k)).push(c)});
  return [...M].sort((a,b)=>b[0].localeCompare(a[0])).map(([ym,l])=>{const all=sumOf(l),me=emp==null?null:sumOf(l.filter(c=>has(c,emp)));return {ym,all,me,share:me&&all.n?me.n/all.n:null}})}
const E=v=>S(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hrs=m=>(m/60).toFixed(1),f0=v=>v==null?'—':Math.round(v).toLocaleString();
const FLAG={people:['人數和工號數不同','People ≠ IDs','ចំនួនមនុស្សមិនត្រូវ'],time:['時間沒填好','Time missing','ម៉ោងមិនពេញលេញ'],no:['櫃號要核對','Check container no.','ពិនិត្យលេខកុងតឺន័រ']};
const flags=(c,L)=>S(c.flags).split(',').filter(x=>FLAG[x]).map(x=>FLAG[x][L==='km'?2:L==='en'?1:0]);
const cargoText=(c,L)=>{const T=(z,e)=>L==='zh'?z:e;return [c.qty?f0(+c.qty)+T(' 箱',' ctn'):'',c.rolls?f0(+c.rolls)+T(' 卷',' rolls'):'',c.yards?f0(+c.yards)+T(' 碼',' yd'):'',c.pcs?f0(+c.pcs)+T(' 件',' pcs'):''].filter(Boolean).join(' · ')};
/* 員工卡區塊：每月一列（全廠幾櫃、他幾櫃、天數、時數、速度），下面是每一櫃明細 */
function card(conts,emp,lang){const L=lang||'zh',T=(z,e,k)=>L==='zh'?z:L==='km'?(k||e):e;const R=months(conts,emp).filter(m=>m.me.n);if(!R.length)return '';
  const c=R[0],k=(l,v,s)=>`<div style="border:1px solid var(--line,#cbd5e1);border-radius:12px;padding:8px 10px"><small style="opacity:.75">${l}</small><div style="font-size:20px;font-weight:800">${v}</div><small style="opacity:.75">${s||''}</small></div>`;
  const spd=(m,a)=>m==null||a==null?'':m>=a*1.03?'🟢 ':m<=a*.97?'🟠 ':'⚪ ';
  return `<div data-cont-card><h4>🚛 ${T('上下櫃','Container loading','កុងតឺន័រ')} · ${E(c.ym)}</h4><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:6px;margin-bottom:8px">
   ${k(T('他搬的櫃','His containers','កុងតឺន័រ'),c.me.n+' / '+c.all.n,T('佔全廠 ','share ','')+Math.round(c.share*100)+'%')}${k(T('進／出口','In / Out','ចូល / ចេញ'),'⬇'+c.me.in+' ⬆'+c.me.out,T('全廠 ','factory ','')+'⬇'+c.all.in+' ⬆'+c.all.out)}
   ${k(T('做了幾天','Days','ថ្ងៃ'),c.me.days,T('全廠有櫃 ','of ','')+c.all.days+T(' 天',' days',' ថ្ងៃ'))}${k(T('搬櫃時數','Hours','ម៉ោង'),hrs(c.me.min),T('每櫃 ','per container ','')+(c.me.per==null?'—':hrs(c.me.per))+' h')}
   ${k(T('每人每小時裝箱','Cartons / person-hour','កេស / ម៉ោង'),spd(c.me.cph,c.all.cph)+f0(c.me.cph),T('全廠平均 ','factory avg ','')+f0(c.all.cph))}</div>
   <div class="tw" style="max-height:220px;overflow:auto"><table data-nopd style="width:100%"><tr><th>${T('月份','Month','ខែ')}</th><th>${T('全廠進／出','Factory in/out','')}</th><th>${T('他搬','His','')}</th><th>${T('佔比','Share','')}</th><th>${T('天','Days','ថ្ងៃ')}</th><th>${T('時數','Hours','ម៉ោង')}</th><th>${T('每櫃時數','h / cont.','')}</th><th>${T('箱／人時','ctn / p-h','')}</th></tr>${R.map(m=>`<tr><td>${E(m.ym)}</td><td>⬇${m.all.in} ⬆${m.all.out}</td><td><b>${m.me.n}</b></td><td>${Math.round(m.share*100)}%</td><td>${m.me.days}</td><td>${hrs(m.me.min)}</td><td>${m.me.per==null?'—':hrs(m.me.per)}</td><td>${f0(m.me.cph)}</td></tr>`).join('')}</table></div>
   <details><summary>${T('每一櫃明細','Each container','លម្អិត')}</summary><div class="tw" style="max-height:240px;overflow:auto"><table data-nopd style="width:100%"><tr><th>${T('日期','Date','')}</th><th>${T('進／出','In/Out','')}</th><th>${T('櫃號','No.','')}</th><th>${T('時間','Time','')}</th><th>${T('貨','Cargo','')}</th><th>${T('人數','Crew','')}</th></tr>${R.flatMap(m=>m.me.list).sort((a,b)=>(b.date+b.from).localeCompare(a.date+a.from)).slice(0,300).map(x=>`<tr><td>${E(x.date)}</td><td>${x.io==='out'?'⬆':'⬇'} ${E(x.size)}'</td><td>${E(x.no)}</td><td>${E([x.from,x.to].filter(Boolean).join('–'))}</td><td title="${E(x.cargo)}">${E(cargoText(x,L))}</td><td>${crewOf(x.crew).length}</td></tr>`).join('')}</table></div></details>
   <p class="note">${T('時數照表上起訖時間，沒扣午休；同一櫃的人速度一樣，要看他參與的櫃和全廠平均的差別。','Hours are start to end as written (lunch not deducted). Everyone on the same container has the same speed.','')}</p></div>`}
const api={version:'1.0.0',pid,parse,merge,minutes,count,months,sumOf,crewOf,nosOf,goodNo,cargoOf,dateOf,timeOf,flags,cargoText,card,hrs,has,headerAt};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.VRTContainers=api;
})(typeof globalThis!=='undefined'?globalThis:this);
