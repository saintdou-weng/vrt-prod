const test=require('node:test'),assert=require('node:assert');require('../vrt-daily-report-v1.js');const H=globalThis.VRTDailyReport.helpers;
test('a week where only one day carries minutes still weights every day',()=>{const rows=[{date:'2026-12-14',section:'Garment',lineNo:'Line 1',styleNo:'A',pieces:100,workers:25,efficiency:20,producedMinutes:2400,attendedMinutes:12000}];for(let i=15;i<=19;i++)rows.push({date:'2026-12-'+i,section:'Garment',lineNo:'Line 1',styleNo:'A',pieces:200,workers:25,efficiency:40});
  const o=H.sewAgg(rows);assert(Math.abs(o.eff-(20+40*5)/6)<0.01,String(o.eff));assert(Math.abs(o.byLine[0].eff-o.eff)<0.01);
  assert.equal(H.sewAgg(rows.slice(0,1)).eff,20);assert.equal(H.sewAgg(rows.slice(1)).eff,40)});
