/* Paul 12/24: one clear rule for which file name goes to which category (work/file-routing.md).
   Checks the cloud inbox router (AppsScript/inbox_block.gs INBOX_ROUTES) and the web smart import (vrt-smart-import-v1.js)
   on the real file names that went to the wrong place, so the two lists cannot drift apart again. */
const assert=require('assert'),fs=require('fs'),path=require('path');
const gs=fs.readFileSync(path.join(__dirname,'..','AppsScript','inbox_block.gs'),'utf8');
const arr=gs.slice(gs.indexOf('const INBOX_ROUTES = ['),gs.indexOf('];',gs.indexOf('const INBOX_ROUTES = ['))+2);
const ROUTES=new Function(arr+';return INBOX_ROUTES')();
const gasRoute=f=>{const n=String(f).replace(/\.[a-z0-9]{1,5}$/i,'').replace(/[_\-]+/g,' ');for(const r of ROUTES)if(r.re.test(n))return r.module;return 'unrouted'};
const cases=[
  ['VRT_布料輔料_照片追蹤表_布倉_20261210.xlsx','fabricstock'],
  ['VRT_機台零件機針QC瑕疵_照片追蹤表_20261210.xlsx','spareparts'],
  ['VRT_款式照片與SMV_OBD追蹤表_20261210.xlsx','ie'],
  ['VRT_Style_Photos_PROD.xlsx','ie'],
  ['ACESSORY PICs - Copy.XLS','fabricstock'],
  ['Pending-OBD-1418B.xls','ie'],['Pending-OBD-A050-W-SP.xls','ie'],
  ['VRT_IE_Weekly_SMV_Update_Report_CN_EN_Update.xlsx','ie'],['IE Weekly Record W51.xlsx','ie'],
  ['Daily Needles Change Report 1 to 5 December 2026.xlsx','spareparts'],
  ['Daily Spare Part Change Report.xlsx','spareparts'],
  ['Production  Plan From July_2026 Until_2027.xlsx','prodplan'],
  ['Daily Output Garment Report as of December 16, 2026.xlsx','sewing'],
  ['Daily Output Eff% Cutting Report as of December 18, 2026.xlsx','cutting'],
  ['Fabric Stock Update 11-12-2026.xlsx','fabricstock'],
  ['Purchase Orders Medicine on Nov-2026.xlsx','podelivery'],
];
for(const [f,m] of cases)assert.strictEqual(gasRoute(f),m,'cloud inbox: '+f);
/* web smart import: same answer, except photo tables, which open the photo importer (it files each photo by its item code) */
const S=require(path.join(__dirname,'..','vrt-smart-import-v1.js'));
for(const [f,m] of cases){const w=S.routeName(f);const mod=w&&(w.module||w);
  if(/照片|photo|pics?\b/i.test(f))assert.strictEqual(mod,'photos','web photo table: '+f);else assert.strictEqual(mod,m,'web: '+f)}
console.log('file-name-routing: ok ('+cases.length+' names)');
