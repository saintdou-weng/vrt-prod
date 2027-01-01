/* v4.50 雲端報告自動更新：在 Node 裡用假的 Drive／觸發器跑真正的 .gs */
const test=require('node:test'),assert=require('node:assert'),vm=require('vm'),fs=require('fs'),path=require('path');const R=path.resolve(__dirname,'..'),rd=f=>fs.readFileSync(path.join(R,f),'utf8');
function gas(){const drive={},props={},sent=[];let now='2026-12-21T04:00:00Z',rows=[],rev=1;
  class D extends Date{constructor(...a){super(...(a.length?a:[now]))}static now(){return Date.parse(now)}}
  const c={console:{log(){},warn(){}},Date:D,Math,JSON,Object,Array,String,Number,Set,Map,RegExp,isFinite,Error,
    CFG:{TZ:'Asia/Phnom_Penh',CHAT_ID:'g'},loadFromDrive:n=>drive[n]||null,saveToDrive:(n,s)=>{drive[n]=s},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>{props[k]=v},deleteProperty:k=>{delete props[k]},getProperties:()=>({...props})})},
    Utilities:{DigestAlgorithm:{MD5:1},computeDigest:(a,s)=>s,base64Encode:s=>require('crypto').createHash('md5').update(s).digest('base64'),formatDate:(d,tz,f)=>{const x=new Date(d.getTime()+7*36e5);return f==='u'?String(x.getUTCDay()||7):f==='H'?String(x.getUTCHours()):x.toISOString().slice(0,10)}},
    ScriptApp:{getProjectTriggers:()=>[]},UrlFetchApp:{fetch(){throw new Error('no net')}},tgSendHtml_:(to,h)=>{sent.push(h);return {result:{message_id:sent.length}}},TG:()=>'',
    readSmartManifest_:t=>t==='sewing'?{revision:rev,buckets:{m:{count:rows.length,hash:String(rev)}}}:null,latestDataDate_:()=>rows.map(r=>r.date).sort().pop()||'',todayYmd_:()=>new Date(Date.parse(now)+7*36e5).toISOString().slice(0,10)};
  c.globalThis=c;vm.createContext(c);const main=rd('vrt-daily-report-v1.js')+'\n'+rd('AppsScript/daily_report_block.gs');
  vm.runInContext(main,c);vm.runInContext(rd('AppsScript/v450_paste_v412_compact_daily_report.gs'),c);
  vm.runInContext("dailyReportData_=function(D,today,period){return {date:D||latestDataDate_(),period:period||'day',sewing:ROWS(),cutting:[],qc:{records:[],kpi:[]},shipping:[],prodplan:[],custstats:{}}};drKeyboard_=function(){return {}};",Object.assign(c,{ROWS:()=>rows}));
  return {c,drive,props,sent,set:(t)=>{now=t},data:(r)=>{rows=r;rev++},run:x=>vm.runInContext(x,c),rep:k=>JSON.parse(drive['daily_report_'+k+'.json']||'null')}}
const day=(d,eff=30)=>Array.from({length:10},(_,i)=>({date:d,section:'Garment',lineNo:'Line '+(i+1),styleNo:'S'+i,pieces:eff===30?400:440,workers:25,efficiency:eff,smv:9,producedMinutes:3600,attendedMinutes:12000}));
const W=['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26'];const base=['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19'].flatMap(d=>day(d));
test('weekly report waits for missing days, goes out once when complete, later corrections are silent',()=>{const G=gas();
  G.set('2026-12-28T03:30:00Z');G.data(base.concat(W.slice(0,3).flatMap(d=>day(d))));G.run('weeklyReportTrigger()');
  let r=G.rep('2026-W52');assert.deepEqual(r.missing,['2026-12-24','2026-12-25','2026-12-26']);assert(!r.sentAt);assert.equal(r.version,'2.4.0');assert(/不是停工/.test(G.run("rsRender_(dailyReportLoad_('2026-W52')).text")));
  const n0=G.sent.length;G.set('2026-12-29T03:00:00Z');assert(/沒有新資料/.test(G.run("raOne_('2026-12-22','week','eff',{send:true})")));assert.equal(G.sent.length,n0);
  G.data(base.concat(W.flatMap(d=>day(d))));G.run('dailyReportTrigger()');r=G.rep('2026-W52');assert.deepEqual(r.missing,[]);assert(r.sentAt);assert.equal(r.facts.sewing.dayCount,6);
  const n1=G.sent.length;G.data(base.concat(W.flatMap(d=>day(d,33))));const out=G.run('dailyReportTrigger()');assert(/不重發/.test(out),out);assert.equal(G.sent.length,n1);assert.equal(G.rep('2026-W52').revisions>=1,true);
});
test('Tuesday 15:00 sends anyway and names the missing days; daily report is sent once',()=>{const G=gas();G.set('2026-12-29T08:10:00Z');G.data(base.concat(W.slice(0,5).flatMap(d=>day(d))));const o=G.run('dailyReportTrigger()');assert(/2026-W52：已發（註明缺 2026-12-26）/.test(o),o);assert(G.sent.some(h=>/12\/26/.test(h)&&/還沒收到/.test(h)));const n=G.sent.length;G.run('dailyReportTrigger()');assert.equal(G.sent.length,n)});
test('scoring runs by itself when a reference exists and keeps the first score',()=>{const G=gas();G.set('2026-12-29T08:10:00Z');G.data(base.concat(day(W[0])));G.run('weeklyReportTrigger()');G.drive['claude_ref_2026-W52-eff.json']=JSON.stringify({week:'2026-W52',type:'eff',keyFigures:{pieces:24000,days:6,lines:10}});G.run('reportLearningRun()');
  let h=JSON.parse(G.drive['daily_report_learning.json']).entries[0];const first=h.score;G.data(base.concat(W.flatMap(d=>day(d))));G.set('2026-12-30T03:00:00Z');G.run('dailyReportTrigger()');h=JSON.parse(G.drive['daily_report_learning.json']).entries[0];assert(h.score>first,first+' → '+h.score);assert.equal(h.first,first);assert.equal(h.figuresOk,h.figuresChecked)});
