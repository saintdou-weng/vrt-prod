'use strict';
/* 2026-12-16：客戶開發郵件 → 💡 開發樣（合成資料，不含公司資料） */
const assert=require('assert');
require('../vrt-sample-workflow-v2.js');
const W=globalThis.VRTSampleWorkflow;
const text=['Hello,','','We are working on a new development for JACKET for Acme.','','From: Buyer One [mailto:b1@acme-industries.example]','Sent: Wednesday, December 9, 2026 4:50 PM','Subject: New Opportunity - Jacket','','Hi team, link https://example.com/products/rain-jacket?variant=1234','5678 They want 2,500 but they wanted to have them in hand by late March. Thanks'].join('\n');
const M={subject:'RE: New Opportunity - Jacket',from:'Pattern Maker',date:'2026-12-14T06:00:00Z',text,attachments:[{name:'image001.png',inline:true,data:new Uint8Array(10)},{name:'12-CUTTING PLAN DECEMBER.xlsx',inline:false,data:new Uint8Array(10)},{name:'front.jpg',inline:false,mime:'image/jpeg',data:new Uint8Array(10)}]};
const r=W.devMail(M,'RE.msg',['Acme','ADI','VRT']);
assert.strictEqual(r.cust,'Acme');
assert.strictEqual(r.style,'DEV-JACKET');
assert.strictEqual(r.kind,'proto');assert.ok(W.dev(r));
assert.strictEqual(r.receivedDate,'2026-12-09');
assert.strictEqual(r.devTargetQty,'2,500');
assert.strictEqual(r.devWantedBy,'late March');
assert.strictEqual(r.devLink,'https://example.com/products/rain-jacket?variant=12345678');
assert.deepStrictEqual(r.devAttachments.map(a=>a.to),['cutplan','photo']);
// FW and RE of the same thread are one record
const fw=W.devMail({...M,subject:'FW: New Opportunity - Jacket',text:text.slice(text.indexOf('From:'))},'FW.msg',['Acme']);
assert.strictEqual(fw.importKey,r.importKey);
const id=x=>'ID-'+x.style;
const m1=W.merge([],[fw],id);assert.strictEqual(m1.added,1);
const m2=W.merge(m1.out,[r],id);assert.strictEqual(m2.added,0);assert.strictEqual(m2.out.length,1);
assert.ok(m2.out[0].developmentNotes.length>=r.developmentNotes.length,'longer notes kept');
const m3=W.merge(m2.out,[fw],id);assert.strictEqual(m3.added,0);assert.ok(m3.out[0].developmentNotes.length>=r.developmentNotes.length,'shorter FW does not overwrite');
// older categories that are development in nature
for(const c of ['New Pattern','Test New Pattern',"New Customer's Sample",'Counter Sample'])assert.ok(W.dev({kind:'other',category:c,style:'X'}),c);
assert.ok(!W.dev({kind:'other',category:"ADI's Sample",style:'X'}));
assert.ok(!W.dev({kind:'pp',category:'PP Sample',style:'X'}));
assert.ok(W.DEV_MAIL.test('New Opportunity - Vest'));assert.ok(!W.DEV_MAIL.test('Daily Output Report'));
console.log('sample-dev-mail: ok');
