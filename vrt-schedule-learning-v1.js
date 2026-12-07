/* Compare saved observations; never rewrite schedules or send notifications. */
(function(g){'use strict';
const VERSION='2026.12.08.1',DB='VRT_ScheduleLearning',STORE='observations';
const esc=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const days=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);
function hash(s){let x=2166136261;for(let i=0;i<s.length;i++)x=Math.imul(x^s.charCodeAt(i),16777619);return(x>>>0).toString(16)}
function snapshot(v,opt){opt=opt||{};if(!v||!v.hasActual||!v.start||!v.cutoff||v.cutoff<v.start)return null;
 const coverage=v.coverage||{},seen=coverage.reportedLineDays||0,missing=coverage.missingLineDays||0;
 const s={capturedOn:opt.today||null,schema:1,engine:v.version,scope:opt.scope||'all',start:v.start,end:v.end,asOf:v.cutoff,span:days(v.start,v.end),elapsed:days(v.start,v.cutoff),closed:!!(opt.today&&opt.today>v.end),target:v.target,metrics:JSON.parse(JSON.stringify(v.metrics)),coverage:{seen,missing,complete:seen+missing?seen/(seen+missing):0,aiShare:seen?(coverage.aiReportedLineDays||0)/seen:0},differences:v.differenceCount||0,issues:(v.dataIssues||[]).length,aliasWarnings:(v.aliasWarnings||[]).length,planVersion:v.baseline||'',issueKeys:(v.differences||[]).map(x=>x.line+'|'+x.style+'|'+x.category),issueListComplete:(v.differenceCount||0)<=(v.differences||[]).length,categories:{},next:[]};
 (v.differences||[]).forEach(x=>s.categories[x.category]=(s.categories[x.category]||0)+1);
 s.next=(v.differences||[]).slice(0,3).map(x=>({line:x.line,style:x.style,category:x.category,action:x.action,owner:x.owner}));
 const identity=JSON.stringify(Object.assign({},s,{capturedOn:undefined}));s.id=[s.scope,s.start,s.asOf,hash(identity)].join('|');return s;
}
function compare(cur,records){if(!cur)return {status:'waiting',message:'還沒有可核的本期實績，先補資料。',rows:[],next:[]};
 const history=(records||[]).filter(x=>x.schema===1&&x.scope===cur.scope&&x.start<cur.start&&x.span===cur.span).sort((a,b)=>b.start.localeCompare(a.start)||b.asOf.localeCompare(a.asOf));
 // Compare the same elapsed day, or two closed periods. Same-period corrections are revisions, not progress.
 const prev=history.find(x=>x.capturedOn&&x.capturedOn<=cur.start&&x.engine===cur.engine&&x.target===cur.target&&(x.closed&&cur.closed||x.elapsed===cur.elapsed));
 if(!prev)return {status:'baseline',message:'已留存本期基準；累積下一期同進度資料後，再判斷有沒有改善。歷史回放不當作當期已保存的改善證據。',rows:[],next:cur.next,current:cur};
 const coverageOk=Math.abs(prev.coverage.complete-cur.coverage.complete)<=.05;
 const labels={planActual:'正式排單與實績',aiActual:'建議排單與實績',aiPlan:'建議與正式排單'};
 const rows=Object.keys(labels).map(k=>{const a=prev.metrics[k],b=cur.metrics[k];let reason='';if(!coverageOk)reason='兩期資料覆蓋差超過5個百分點';if(k!=='planActual'&&Math.abs(prev.coverage.aiShare-cur.coverage.aiShare)>.05)reason='兩期可核的建議範圍不同';if(!a||!b||a.score==null||b.score==null)reason='缺少可核的相合度';if(prev.issues||cur.issues)reason='款號、日期或來源對應仍待核';const delta=!reason?Math.round((b.score-a.score)*10)/10:null;return {key:k,label:labels[k],before:a&&a.score,now:b&&b.score,delta,status:reason?'待核':delta>0?'進步':delta<0?'退步':'持平',reason,target:cur.target};});
 const valid=rows.filter(x=>x.delta!=null),up=valid.filter(x=>x.delta>0),down=valid.filter(x=>x.delta<0);
 const status=!valid.length?'notComparable':down.length?'review':up.length?'improving':'steady';
 const message=status==='notComparable'?'兩期口徑尚不能直接比，先補資料或確認版本。':status==='review'?'有指標退步，優先追仍重複發生的差異。':status==='improving'?'相合度有提高；仍需核款式、組別及工作量變化，不能直接歸因模型已學會。':'本期與上期持平，先完成未解差異的改善作法。';
 const common=(cur.issueKeys||[]).filter(k=>(prev.issueKeys||[]).includes(k));const notSeen=cur.issueListComplete&&prev.issueListComplete?(prev.issueKeys||[]).filter(k=>!(cur.issueKeys||[]).includes(k)).length:null;
 return {repeatIssues:common.length,previousNotSeen:notSeen,status,message,previous:{start:prev.start,asOf:prev.asOf,id:prev.id},current:cur,rows,next:cur.next,changes:{previous:prev.differences,current:cur.differences},note:'只比較留存時的觀測值；不同產品、人力及料況可能影響結果。紀錄保存在目前裝置。'};
}
let cache=[],loaded=false,loading=null,queue=Promise.resolve();
function adapter(){const s=g.VRTProdStorage;if(!s)return null;return {all:()=>s.all(DB,STORE,{keyPath:'id'}),put:x=>s.put(DB,STORE,x,undefined,{keyPath:'id'})}}
async function hydrate(store){if(loaded&&!store)return cache;if(loading&&!store)return loading;const st=store||adapter();if(!st)return [];const work=(async()=>{const rows=await st.all();if(!store){cache=rows||[];loaded=true}return rows||[]})();if(!store)loading=work;try{return await work}finally{if(!store)loading=null}}
async function observe(v,opt){opt=opt||{};const cur=snapshot(v,opt);if(!cur)return compare(null,[]);const st=opt.store||adapter();if(!st)return {...compare(cur,[]),status:'unsaved',message:'目前無法保存追蹤基準，先顯示本次差異；尚不能判定跨期進步。'};
 const job=async()=>{const rows=await hydrate(opt.store);const result=compare(cur,rows);if(!rows.some(x=>x.id===cur.id)){await st.put(cur);if(!opt.store)cache=rows.concat([cur]);}return result;};const task=queue.then(job,job);queue=task.catch(()=>{});return task;
}
function text(p){if(!p)return '';const f=v=>v==null?'待資料':v.toFixed(1)+'%';return ['改善追蹤：'+p.message,...(p.rows||[]).map(x=>x.label+'：'+f(x.before)+' → '+f(x.now)+'，'+(x.delta==null?'待核（'+x.reason+'）':(x.delta>0?'+':'')+x.delta+' 個百分點，'+x.status)),...(p.repeatIssues!=null?['上期差異本期仍見 '+p.repeatIssues+' 項'+(p.previousNotSeen!=null?'；本期未再出現 '+p.previousNotSeen+' 項（須排除換款因素，尚不等於結案）。':'；未列完整明細時不推算改善件數。')]:[]),...(p.next||[]).slice(0,2).map(x=>'下次先改 '+x.line+' '+x.style+'：'+x.action+'（'+x.owner+'）')].join('\n')}
function html(p){const color=p.status==='improving'?'#21875B':p.status==='review'?'#C83F3F':'#D99A24';return '<section data-vrt-learning="'+VERSION+'" style="border:1px solid #d7e0e9;border-left:5px solid '+color+';border-radius:8px;padding:14px;margin:12px 0;background:#fff;color:#1f2937"><h3 style="margin:0 0 8px;color:#203864">改善有沒有進步</h3><div style="white-space:pre-wrap;line-height:1.7">'+esc(text(p))+'</div><p style="font-size:12px;color:#64748b">'+esc(p.note||'先保存目前裝置的基準，不用當期回放數字冒充過去已驗證的改善。')+'</p></section>'}
async function mount(el,v,opt){if(!el||!v)return;const old=el.querySelector&&el.querySelector('[data-vrt-learning]');if(old)old.remove();const host=(el.ownerDocument||g.document).createElement('div');const anchor=el.querySelector&&el.querySelector('[data-vrt-variance]');if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(host,anchor);else el.appendChild(host);try{host.innerHTML=html(await observe(v,opt));}catch(e){host.textContent='改善追蹤基準暫未保存：'+String(e.message||e);}}
g.VRTScheduleLearning={version:VERSION,snapshot,compare,observe,hydrate,text,html,mount};
})(typeof globalThis!=='undefined'?globalThis:this);
