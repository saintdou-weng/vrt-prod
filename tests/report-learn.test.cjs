'use strict';
// 週報學習（2026-12-21）：資料缺口不當停工、中英前言附件句、對照分數。只用假資料，不含公司數字。
const test=require('node:test'),assert=require('node:assert/strict');
require('../vrt-daily-report-v1.js');require('../vrt-report-learn-v1.js');
const DR=globalThis.VRTDailyReport,RL=globalThis.VRTReportLearn;
function weekFacts(days){
  const sewing={rows:days.length*3,pieces:days.length*1000,eff:40,dayCount:days.length,lines:6,manpower:150,perDay:1000,byLine:[]};
  return {period:'week',kind:'eff',date:'2030-W10',start:'2030-03-04',end:'2030-03-10',today:'2030-03-11',label:'2030-W10',
    sewing,days:days.map(d=>({date:d,pieces:1000})),compare:{piecesVsPrev:-70,manpowerVsPrev:-100,effVsPrevPt:0},prevDay:{pieces:6000,lines:11,eff:40,manpower:250},
    plan:{month:'2030-03',planQty:100000,mtd:10000,remaining:90000,completion:10,elapsedShare:40,workdaysLeft:15,requiredPerDay:6000,elapsedWorkdays:10,totalWorkdays:25},
    rag:{plan:'R'},riskLines:{dual:[],quality:[],capacity:[]},hasData:true,qc:{rate:null,worstLines:[],top:[],reports:0},lines:[],shipping:{overdueRows:0},fabric:{},wip:{},maint:{needle:{flag:[]}},
    coverage:{lines:6,typicalLines:10,partial:false},cal:{},months:{},outlook:{},manpowerTrend:{vsMonthPct:-40,monthAvg:250},qcReconcile:null,actions:[{zh:'x'}]};
}
test('only 1 of 6 days reported: data gap first, no month-plan or manpower verdict',()=>{
  const f=DR.reassess(weekFacts(['2030-03-06']));
  assert.equal(f.dataGap.thin,true);assert.deepEqual(f.dataGap.missing,['2030-03-04','2030-03-05','2030-03-07','2030-03-08','2030-03-09']);
  assert.equal(f.scenarios[0].id,'dataGap');
  assert.ok(!f.scenarios.some(s=>s.id==='behind'||s.id==='manpower'));
  assert.ok(!f.anomalies.some(a=>a.kind==='plan'||a.kind==='output'));
  assert.match(f.conclusion.zh,/不是停工/);assert.match(f.conclusion.en,/not a shutdown/);
});
test('full week: no data gap, old verdicts stay',()=>{
  const f=DR.reassess(weekFacts(['2030-03-04','2030-03-05','2030-03-06','2030-03-07','2030-03-08','2030-03-09']));
  assert.equal(f.dataGap,null);assert.ok(f.anomalies.some(a=>a.kind==='plan'));
});
test('foreword is bilingual and ends with the attachment line',()=>{
  const f=DR.reassess(weekFacts(['2030-03-06']));const fw=RL.foreword(f);
  assert.ok(fw.zh.endsWith('詳細內容請見附件。'));assert.ok(fw.en.endsWith('For details, please see the attached report.'));
  assert.match(RL.privateMessage({facts:f,foreword:fw}).text,/attached report/);
});
test('compare scores figures, completeness and style; ready needs 3 good weeks',()=>{
  const f=weekFacts(['2030-03-06']);f.x={stopDays:['2030-03-04']};
  const rep={facts:f,textZh:'中文週報',text:'x'.repeat(300),doc:''};
  const ref={week:'2030-W10',type:'eff',keyFigures:{pieces:6000,eff:40,days:6}};
  const r=RL.compare(rep,ref);
  assert.equal(r.figuresChecked,3);assert.equal(r.figuresOk,1);
  assert.ok(r.gaps.some(g=>/資料沒齊/.test(g.zh)));assert.ok(r.gaps.some(g=>/當成停工/.test(g.zh)));assert.ok(r.gaps.some(g=>/附件/.test(g.zh)));
  assert.ok(r.score<60);
  assert.equal(RL.compare(null,ref).score,0);
  assert.equal(RL.ready([{score:90,figuresOk:3,figuresChecked:3},{score:88,figuresOk:3,figuresChecked:3}]),false);
  assert.equal(RL.ready([{score:90,figuresOk:3,figuresChecked:3},{score:88,figuresOk:3,figuresChecked:3},{score:86,figuresOk:2,figuresChecked:3}]),false);
  assert.equal(RL.ready([{score:90,figuresOk:3,figuresChecked:3},{score:88,figuresOk:3,figuresChecked:3},{score:86,figuresOk:3,figuresChecked:3}]),true);
});
