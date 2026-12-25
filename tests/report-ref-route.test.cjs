// 12/17 報告參考：Word／信件生產報告自動分類；Excel 與日報不受影響；analyze 認出類型、期間、章節（合成資料）
const assert=require('assert'),fs=require('fs');
const src=fs.readFileSync(__dirname+'/../vrt-smart-import-v1.js','utf8');
const i=src.indexOf('const ROUTES=[');let d=0,j=i+13;for(;j<src.length;j++){if(src[j]=='[')d++;if(src[j]==']'){d--;if(d==0)break}}
const ROUTES=eval(src.slice(i+13,j+1)),normName=n=>String(n).replace(/\.[^.]+$/,'').replace(/_+/g,' '),extOf=n=>(n.split('.').pop()||'').toLowerCase();
const route=name=>{const n=normName(name),e=extOf(name);for(const r of ROUTES){if(r.onlyExt&&r.onlyExt.indexOf(e)<0)continue;if(r.not&&r.not.test(n))continue;if(r.re.test(n))return r.ext&&r.ext[e]||r.module}return ''};
assert.strictEqual(route('VRT_排單現況與縮組方案_X月X日_CN_EN.docx'),'reportref');
assert.strictEqual(route('VRT_X月產能效率報告_CN_EN_2.docx'),'reportref');
assert.strictEqual(route('Production planning update.msg'),'reportref');
assert.notStrictEqual(route('Daily Production Output Report.msg'),'reportref');
assert.notStrictEqual(route('Production Plan From July Until January.xlsx'),'reportref');
globalThis.XLSX={};require('../vrt-report-source-archive-v1.js');
const t=['SAMPLE CAPACITY & EFFICIENCY REVIEW','2026/12/01–12/15 報告日 / Issued: 17 Dec 2026','管理前言：測試前言 / Executive view','一、甲：結論 / 01 | A','二、乙：結論 / 02 | B'].join('\n');
const a=globalThis.VRTReportSources.analyze(t,'x.docx');
assert.strictEqual(a.type,'capacityFortnight');assert.strictEqual(a.issued,'2026-12-17');assert.strictEqual(a.period,'2026-12-01~2026-12-15');assert.strictEqual(a.sections.length,2);
console.log('report-ref-route ok');
