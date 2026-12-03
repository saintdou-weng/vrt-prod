/* Read-only chart model; shares the production summary's source precedence and efficiency basis. */
(function(g){'use strict';
 const number=v=>{const n=Number(typeof v==='string'?v.replace(/,/g,''):v);return Number.isFinite(n)?n:0;};
 function day(v){const s=String(v||'').slice(0,10);if(!/^20\d\d-\d\d-\d\d$/.test(s))return '';const x=new Date(s+'T12:00:00Z');return Number.isFinite(+x)&&x.toISOString().slice(0,10)===s?s:'';}
 const plus=(s,n)=>{const x=new Date(s+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
 const source=r=>r.tSrc==='target'?'target':r.tSrc==='dpo'?'dpo':'norm';
 function sewing(rows){const groups=new Map();for(const r of rows||[]){if(!r||r.deleted||r.deleted_at||!day(r.date))continue;const key=day(r.date);if(!groups.has(key))groups.set(key,{norm:[],target:[],dpo:[]});groups.get(key)[source(r)].push(r.date===key?r:Object.assign({},r,{date:key}));}return [...groups.values()].flatMap(x=>x.norm.length?x.norm:x.target.length?x.target:x.dpo);}
 const lineKey=r=>String(r.section||'Other')+'|'+String(r.lineNo||'—');
 function aggregate(rows){const s=g.VRTTgSummary;if(s&&s.agg&&s.agg.sewAgg)return s.agg.sewAgg(rows);return {pieces:rows.reduce((n,r)=>n+number(r.pieces),0),eff:null,rows:rows.length,dayCount:new Set(rows.map(r=>r.date)).size};}
 const group=(rows,key)=>{const m=new Map();for(const r of rows){const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return m;};
 function build(data,options){data=data||{};const o=Object.assign({days:30,section:'all',line:''},options),days=[7,30,90].includes(+o.days)?+o.days:30;
  const normalize=r=>r.date===day(r.date)?r:Object.assign({},r,{date:day(r.date)});
  const today=day(data.today)||new Date().toISOString().slice(0,10),all=sewing(data.sewing).filter(r=>day(r.date)<=today),cut=(data.cutting||[]).filter(r=>r&&!r.deleted&&!r.deleted_at&&day(r.date)&&day(r.date)<=today&&r.src!=='ref'&&r.src!=='summary'&&!/^(Weekly Report|Monthly Summary|Summary)$/.test(r.lineNo||'')&&number(r.pieces)>=0).map(normalize);
  const max=a=>a.reduce((m,r)=>day(r.date)>m?day(r.date):m,''),sewTo=max(all),cutTo=max(cut),anchor=[sewTo,cutTo].sort().pop()||today,start=plus(anchor,1-days),dates=Array.from({length:days},(_,i)=>plus(start,i));
  const section=r=>o.section==='all'||r.section===o.section;
  const period=all.filter(r=>section(r)&&r.date>=start&&r.date<=anchor),cutPeriod=cut.filter(r=>section(r)&&r.date>=start&&r.date<=anchor),byLine=group(period,lineKey);
  const lines=[...byLine].map(([key,rows])=>({key,section:rows[0].section||'Other',name:String(rows[0].lineNo||'—'),rows,stats:aggregate(rows)})).sort((a,b)=>b.stats.pieces-a.stats.pieces||a.key.localeCompare(b.key));
  const selectedLine=lines.find(l=>l.key===o.line),selected=selectedLine?selectedLine.rows:period,byDay=group(selected,r=>r.date),byCut=group(cutPeriod,r=>r.date);
  const daily=dates.map(date=>({date,sew:byDay.has(date)?aggregate(byDay.get(date)).pieces:null,cut:!selectedLine&&byCut.has(date)?byCut.get(date).reduce((s,r)=>s+number(r.pieces),0):null,eff:byDay.has(date)?aggregate(byDay.get(date)).eff:null,rows:byDay.get(date)||[]}));
  const stats=aggregate(selected),heatDates=dates.slice(-14),heat=lines.slice(0,8).map(l=>{const m=group(l.rows,r=>r.date),cells=heatDates.map(date=>({date,value:m.has(date)?aggregate(m.get(date)).pieces:null}));return {key:l.key,name:l.name,section:l.section,cells,max:Math.max(1,...cells.map(c=>c.value||0))};});
  const styles=(data.styles||[]).filter(r=>o.section==='all'||(r.secs&&typeof r.secs.has==='function'?r.secs.has(o.section):Array.isArray(r.sections)&&r.sections.includes(o.section)));
  const statuses=['none','cut','sew','done'].map(key=>({key,count:styles.filter(r=>r.status===key).length}));
  const have=selected.length>0,cutHave=cutPeriod.length>0;return {loaded:!!data.loaded,today,anchor,start,sewTo,cutTo,days,section:o.section,line:selectedLine?selectedLine.key:'',daily,lines,stats,heat,heatDates,statuses,styleCount:styles.length,have,cutHave,sewingTotal:have?stats.pieces:null,cuttingTotal:cutHave&&!selectedLine?cutPeriod.reduce((s,r)=>s+number(r.pieces),0):null,sourceRows:selected.length,oldDays:Math.max(0,Math.floor((Date.parse(today)-Date.parse(anchor))/86400000))};
 }
 g.VRTVisualCore={build,sewing,lineKey,day,plus,aggregate};
})(typeof window==='undefined'?globalThis:window);
