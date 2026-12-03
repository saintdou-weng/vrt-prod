// Synthetic inputs only. Run: node tests/visual-overview.test.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..'),ctx=vm.createContext({console});
for(const f of ['vrt-tg-summary-v1.js','vrt-visual-overview-core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
const C=ctx.VRTVisualCore;
const row=(date,pieces,extra={})=>({date,pieces,section:'Garment',lineNo:'L1',...extra});
const input={loaded:true,today:'2026-12-03',sewing:[
 row('2026-12-01T08:00:00',100,{producedMinutes:60,attendedMinutes:100}),
 row('2026-12-01',40,{section:'Apron',producedMinutes:20,attendedMinutes:100}),
 row('2026-12-01',999,{tSrc:'target'}),row('2026-12-01',888,{tSrc:'dpo'}),
 row('2026-12-03',60,{tSrc:'target',producedMinutes:30,attendedMinutes:50}),row('2026-12-03',777,{tSrc:'dpo'}),
 row('2026-12-04',500),row('2026-02-30',1000),row('bad',1000),row('2026-12-02',500,{deleted:true})
],cutting:[row('2026-12-03T09:00:00',110),row('2026-12-03',900,{src:'ref'}),row('2026-12-03',900,{lineNo:'Weekly Report'})],styles:[{status:'sew',sections:['Garment']},{status:'done',sections:['Apron']}]};
const original=JSON.stringify(input),m=C.build(input,{days:7});
assert.equal(m.sewingTotal,200,'daily source precedence prevents double counting');
assert.equal(m.cuttingTotal,110,'reference rows excluded, ISO date normalized');
assert.equal(m.stats.eff,44,'efficiency uses produced / attended minutes');
assert.equal(m.lines.length,2,'same line number in different sections stays separate');
assert.equal(m.daily.find(x=>x.date==='2026-12-02').sew,null,'missing report is not zero');
assert.equal(m.daily.find(x=>x.date==='2026-12-01').sew,140);
assert.equal(m.daily.length,7,'calendar period includes gaps');
const line=C.build(input,{days:7,line:'Garment|L1'});
assert.equal(line.sewingTotal,160);assert.equal(line.cuttingTotal,null,'cutting line is not a sewing-line comparison');
assert.equal(line.stats.eff,60);assert.ok(line.daily.every(x=>x.cut===null));
const section=C.build(input,{days:7,section:'Apron'});
assert.equal(section.sewingTotal,40);assert.equal(section.styleCount,1);
assert.equal(section.statuses.find(x=>x.key==='done').count,1);
assert.equal(C.build({loaded:true,today:'2026-12-03'}).sewingTotal,null);
assert.equal(C.build({loaded:true,today:'2026-12-03',sewing:[row('2026-12-03',0)]}).sewingTotal,0,'recorded zero stays zero');
assert.equal(C.build({loaded:true,today:'2026-12-03',sewing:[row('2026-12-01',10)],cutting:[row('2026-12-03',20)]}).anchor,'2026-12-03','newer cutting data is included');
assert.equal(JSON.stringify(input),original,'chart model never mutates source data');
assert.equal(C.build({today:'2026-12-03',sewing:[row('2026-11-01',10)]}).oldDays,32);
assert.equal(C.build({today:'2026-12-03',sewing:[row('2026-12-03',10,{workers:2,efficiency:80}),row('2026-12-03',10,{workers:1,efficiency:20})]}).stats.eff,60);
console.log('PASS: source precedence, weighted efficiency, gaps/zeros, date normalization, section/line filters, reference exclusion, staleness and immutability');
