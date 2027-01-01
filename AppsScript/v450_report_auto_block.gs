/* ═══ v4.50 (2027-01-01) 報告自動跟著資料走＋每週自動評分 ═══
   Paul 1/1：報告不能一直停在舊資料；資料到齊就自動重做；沒收到的寫「未收到」不寫停工；每週自動評分看有沒有進步。
   放法：接在 engine 2.4＋scen 1.3＋scenario_report_block＋vrt-report-learn 之後（同一個檔 v412_compact_daily_report）。
   不新增觸發器：用原本的 dailyReportTrigger（每天 10:00、15:00）和 weeklyReportTrigger（週一 10:30）。
   · 日報：最近有車縫資料的那一天還沒報告 → 產生並發一次；之後數字變了 → 靜靜更新雲端那份，不重發。
   · 上週效率／排單週報：車縫日報還缺天 → 先不發；補齊了 → 自動重算、發一次；週二 15:00 還缺 → 照發，寫明缺哪幾天。發過以後資料再變 → 只更新不重發。
   · 先比雲端資料版本，沒變就跳過，不花執行時間；一次最多做到 3.5 分鐘，剩下的下一次做。
   · 評分：有 Claude 範本（claude_ref_<週>-<eff|plan>.json）的週，報告或範本一變就重新打分，寫 report_learning_history.json
     和 daily_report_learning.json（網頁「📰 生產日報」讀這份畫分數走勢）。 */
var RL = VRTReportLearn;
/* 同一次執行裡，同一個雲端分區只讀一次（實測讀一次要近 2 分鐘；日報、上週、上上週、AI 排單比對都用到同樣幾個月） */
var RA_BK_ = {}, RA_MF_ = {};
function drRowsMonths_(tool,prefixes,months){ var m=tool in RA_MF_?RA_MF_[tool]:(RA_MF_[tool]=readSmartManifest_(tool)); if(!m)return {rows:[],manifest:null};
  /* 排單要看到下個月（原本只讀到報告那個月，1 月排單在 12 月底的報告裡變成 0 件）；車縫、裁剪讀到今天這個月（做到哪以最近一次日報為準） */
  if(['prodplan','sewing','cutting'].indexOf(tool)>=0){ var t7=todayYmd_().slice(0,7), nx=function(x){ var d=new Date(Date.UTC(+x.slice(0,4),+x.slice(5,7),1)); return d.toISOString().slice(0,7); }, hi=months.slice().sort().pop(), ex=[]; if(hi<t7)ex.push(t7); if(tool==='prodplan'){ ex.push(nx(hi)); if(hi<=t7)ex.push(nx(t7)); } months=months.concat(ex.filter(function(x){ return months.indexOf(x)<0; })); months=months.filter(function(x,i){ return months.indexOf(x)===i; }); }
  var rows=[], keys=prefixes[0]==='all'?Object.keys(m.buckets):[].concat.apply([],months.map(function(mm){ return bucketKeysFor_(prefixes,mm); })).filter(function(k){ return m.buckets[k]; });
  keys.forEach(function(k){ var n=smartBucketName_(tool,m.buckets[k].source,k); if(!(n in RA_BK_)){ var raw=loadFromDrive(n); RA_BK_[n]=raw||'[]'; } JSON.parse(RA_BK_[n]).forEach(function(r){ rows.push(r); }); }); return {rows:rows,manifest:m}; }
var RA_TOOLS_ = ['sewing','cutting','qc','prodplan'];
var RA_REV_='r5|';   /* 算法改了就改這個，舊報告會自動重算 */
function raManifestSig_(){ return RA_REV_+RA_TOOLS_.map(function(t){ var m=null; try{ m=readSmartManifest_(t); }catch(e){} if(!m)return t+':-'; var b=m.buckets||{}; var s=JSON.stringify([m.revision||'',Object.keys(b).sort().map(function(k){ var x=b[k]||{}; return [k,x.hash||'',x.count||0,x.source||'']; })]); return t+':'+Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5,s)).slice(0,10); }).join('|'); }
function raFigSig_(f){ f=f||{}; var pick=function(o){ if(!o||typeof o!=='object')return o==null?null:o; var r={}; Object.keys(o).sort().forEach(function(k){ var v=o[k]; if(typeof v==='number'||typeof v==='string')r[k]=v; }); return r; }; return JSON.stringify({s:pick(f.sewing),c:pick(f.cutting),q:pick(f.qc),p:pick(f.plan),l:f.loading?[pick(f.loading.week),pick(f.loading.next)]:null,o:f.x&&f.x.po&&f.x.po.lines?f.x.po.lines.map(function(z){ return [z.line,z.planEnd,z.rem]; }):null}); }
function raMissing_(f){ return (f&&f.x&&f.x.missDays||[]).slice(); }
/* 算一份報告物件（不存、不發） */
function raBuild_(data,today,period,kind){
  var f=DR.compute(data,{date:data.date,today:today,period:period,kind:kind}); try{ f.x=RSCEN_.extras(data,f); }catch(e){ f.xError=String(e&&e.message||e); }
  var r=DR.render(f), rz=DR.render(f,{lang:'zh'}), fw=null; try{ fw=RL.foreword(f); if(kind==='plan'){ var hs=RSCEN_.render(f,{}).scen.filter(function(z){ return z.head; }).slice(0,2).map(function(z){ return z.head; }); if(hs.length)fw.zh=hs.join('')+RL.ATTACH_ZH; } }catch(e){}
  return {date:f.date,period:period,kind:f.kind,facts:f,text:r.text,html:r.html,textZh:rz.text,htmlZh:rz.html,zhChars:r.zhChars,foreword:fw,generatedAt:f.generatedAt,source:'gas',version:DR.version,rev:RA_REV_,scen:RSCEN_.version,dataThrough:f.through||null,missing:raMissing_(f),dataNote:'雲端桶 cloud buckets · WIP '+(f.wip&&f.wip.basis||'none'),doc:DR.docHtml(f,r.text)};
}
function raKeep_(rep,ex){ if(!ex)return rep; ['sentAt','sentAi','sentScen','sentLang','sentMessageId','sentChart','ai'].forEach(function(k){ if(ex[k]!=null&&rep[k]==null)rep[k]=ex[k]; }); rep.firstGeneratedAt=ex.firstGeneratedAt||ex.generatedAt||''; rep.revisions=(Number(ex.revisions)||0)+1; return rep; }
/* 一份報告：需要就重算；回傳做了什麼。opt.send＝可以發；opt.final＝缺資料也照發；opt.force＝不比版本直接重算 */
function raOne_(anchor,period,kind,opt,cache){
  opt=opt||{}; var P=rsProps_(), today=todayYmd_(), sig=opt.sig||raManifestSig_();
  var D=anchor||latestDataDate_('sewing',['m'])||DR.helpers.addDays(today,-1), key=period==='week'?DR.helpers.isoWeekKey(D)+(kind==='plan'?'-plan':''):D, pk='RA_SIG_'+key;
  var ex=dailyReportLoad_(key), same=ex&&ex.version===DR.version&&P.getProperty(pk)===sig;
  var waiting=ex&&!ex.sentAt&&opt.send;
  if(same&&!opt.force&&!(waiting&&(opt.final||!(ex.missing||[]).length)))return key+'：沒有新資料';
  var rep=ex, changed=false;
  if(!same||opt.force){ var data=cache&&cache[D+period]||dailyReportData_(D,today,period); if(cache)cache[D+period]=data;
    var n=raBuild_(data,today,period,kind); changed=!ex||ex.version!==DR.version||ex.rev!==RA_REV_||!(ex.facts&&ex.facts.x)||raFigSig_(n.facts)!==raFigSig_(ex.facts);
    if(changed||opt.force){ rep=raKeep_(n,ex); dailyReportSave_(rep); }
    else if(JSON.stringify(ex.missing||[])!==JSON.stringify(n.missing)){ ex.missing=n.missing; ex.dataThrough=n.dataThrough; dailyReportSave_(ex); rep=ex; }
    P.setProperty(pk,sig); }
  var miss=rep.missing||[];
  if(opt.send&&!rep.sentAt){ if(period==='week'&&miss.length&&!opt.final)return key+'：缺 '+miss.join('、')+' 日報，等資料'; dailyReportSend_(rep); return key+'：已發'+(miss.length?'（註明缺 '+miss.join('、')+'）':''); }
  return key+'：'+(changed?'數字有變，已更新（不重發）':'數字沒變');
}
function raCleanProps_(){ try{ var P=rsProps_(), all=P.getProperties(), lim=DR.helpers.addDays(todayYmd_(),-45); Object.keys(all).forEach(function(k){ var m=k.match(/^RA_SIG_(\d{4}-\d{2}-\d{2})$/); if(m&&m[1]<lim)P.deleteProperty(k); }); }catch(e){} }
function raWeekFinal_(){ var d=new Date(), u=Number(Utilities.formatDate(d,CFG.TZ,'u')), h=Number(Utilities.formatDate(d,CFG.TZ,'H')); return u>2||(u===2&&h>=15); }
function raWeeks_(t0,sig,out,cache){ var today=todayYmd_(), fin=raWeekFinal_();
  [['eff',-7,true],['plan',-7,true],['eff',-14,false],['plan',-14,false]].forEach(function(a){ if(Date.now()-t0>210000){ out.push(a[0]+a[1]+'：下次再做'); return; } try{ out.push(raOne_(DR.helpers.addDays(today,a[1]),'week',a[0],{send:a[2],final:fin,sig:sig},cache)); }catch(e){ out.push(a[0]+a[1]+' 錯誤：'+(e&&e.message||e)); } }); }
/* 覆蓋主檔的兩個觸發器函式（名稱不變，原有觸發器直接用新版） */
function dailyReportTrigger(){ var t0=Date.now(), sig=raManifestSig_(), out=[], cache={};
  try{ out.push(raOne_('','day','day',{send:true,sig:sig},cache)); }catch(e){ out.push('日報錯誤：'+(e&&e.message||e)); }
  raWeeks_(t0,sig,out,cache); try{ out.push(reportLearningRun()); }catch(e){ out.push('評分錯誤：'+(e&&e.message||e)); } raCleanProps_(); console.log(out.join('\n')); return out.join(' · '); }
function weeklyReportTrigger(){ var t0=Date.now(), out=[]; raWeeks_(t0,raManifestSig_(),out,{}); console.log(out.join('\n')); return out.join(' · '); }

/* ── 評分 ── */
var RL_HIST_='report_learning_history.json';
function rlJson_(name){ var raw=loadFromDrive(name); if(!raw)return null; try{ return JSON.parse(raw); }catch(_){ return null; } }
function rlWeeks_(n){ var t=todayYmd_(), o=[]; for(var i=0;i<n;i++)o.push(DR.helpers.isoWeekKey(DR.helpers.addDays(t,7-i*7))); return o; }   /* 含下週：排單範本寫的是下一週 */
function rlWeekMinus_(wk){ var m=String(wk).match(/^(\d{4})-W(\d{2})$/), jan4=new Date(Date.UTC(+m[1],0,4)), mon=new Date(jan4.getTime()-((jan4.getUTCDay()+6)%7)*864e5+(+m[2]-1)*6048e5); return DR.helpers.isoWeekKey(DR.helpers.addDays(mon.toISOString().slice(0,10),-7)); }
function rlProdKey_(wk,type){ return type==='plan'?rlWeekMinus_(wk)+'-plan':wk; }
function reportLearningRun(nWeeks,tag){
  var hist=rlJson_(RL_HIST_)||{entries:[]}, done=[]; hist.entries=hist.entries||[];
  rlWeeks_(nWeeks||4).forEach(function(wk){ ['eff','plan'].forEach(function(type){ var ref=rlJson_('claude_ref_'+wk+'-'+type+'.json'); if(!ref)return; var rep=dailyReportLoad_(rlProdKey_(wk,type));
    var stamp=[rep&&rep.generatedAt||'-',RL.version,ref.generatedAt||ref.updatedAt||ref.createdAt||JSON.stringify(ref.keyFigures||{}).length].join('|'), old=hist.entries.filter(function(e){ return e.week===wk&&e.type===type; })[0]; if(old&&old.stamp===stamp)return;
    var r=RL.compare(rep,ref), e={week:wk,type:type,score:r.score,figuresOk:r.figuresOk,figuresChecked:r.figuresChecked,gaps:r.gaps.map(function(g){ return g.zh; }).slice(0,8),through:rep&&rep.dataThrough||null,missing:rep&&rep.missing||[],ver:rep&&rep.version||'',at:new Date().toISOString(),stamp:stamp,first:old?(old.first!=null?old.first:old.score):r.score};
    if(tag&&old==null)e.tag=tag; hist.entries=hist.entries.filter(function(x){ return !(x.week===wk&&x.type===type); }); hist.entries.push(e); done.push(wk+'-'+type+' '+(old?old.score+'→':'')+r.score); }); });
  if(done.length){ hist.entries.sort(function(a,b){ return a.type+a.week<b.type+b.week?-1:1; }); hist.ready={eff:RL.ready(hist.entries.filter(function(e){ return e.type==='eff'; })),plan:RL.ready(hist.entries.filter(function(e){ return e.type==='plan'; }))}; hist.updatedAt=new Date().toISOString(); var j=JSON.stringify(hist); saveToDrive(RL_HIST_,j); saveToDrive('daily_report_learning.json',j); }
  return '評分：'+(done.join('、')||'沒有新的');
}
/* ── 手動（編輯器跑；不發訊息）── */
/* 第一次：舊報告先打一次分當「之前」，再用現在的資料重算最近三週，打分當「現在」 */
function rebuildRecentWeeksNoSend(){ var out=[], t0=Date.now(), today=todayYmd_(); out.push(reportLearningRun(5)); var sig=raManifestSig_(), cache={};
  [-7,-14,-21].forEach(function(n){ ['eff','plan'].forEach(function(k){ if(Date.now()-t0>270000){ out.push(k+n+'：時間不夠，再跑一次'); return; } try{ out.push(raOne_(DR.helpers.addDays(today,n),'week',k,{send:false,sig:sig},cache)); }catch(e){ out.push(k+n+' 錯誤：'+(e&&e.message||e)); } }); });
  out.push(reportLearningRun(5)); console.log(out.join('\n')); return out.join('\n'); }
function checkReportAuto(){ var h=rlJson_(RL_HIST_)||{entries:[]}; var r={dr:DR.version,scen:RSCEN_.version,learn:RL.version,fullStop:!!DR.FULL_STOP,latestSewing:latestDataDate_('sewing',['m']),last:(h.entries||[]).slice(-6).map(function(e){ return e.week+'-'+e.type+' '+e.first+'→'+e.score; }),triggers:ScriptApp.getProjectTriggers().map(function(t){ return t.getHandlerFunction(); })}; console.log(JSON.stringify(r)); return r; }
function previewDayAutoNoSend(){ var t=todayYmd_(), d=dailyReportData_('',t,'day'), rep=raBuild_(d,t,'day','day'); console.log(rsRender_(rep).text); return rep.date; }
