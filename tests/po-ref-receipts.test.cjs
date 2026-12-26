// 採購單已收料比對、雲端存好才標已處理（全部假資料）
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const P = require('../vrt-po-ref-v1.js');
const L = (code, desc, qty, unit) => ({ code, desc, qty, unit, price: 1, amount: qty });
const po = (poNo, date, lines) => ({ poNo, date, lines });
const R = (po, c, q, o) => Object.assign({ d: '2027-01-25', c, q, u: 'PCS', po, color: '', size: '' }, o);
const A = po('260001', '2027-01-21', [L('TEST0001', 'BTN', 100, 'Pcs')]), B = po('260002', '2027-01-22', [L('TEST0001', 'BTN', 100, 'Pcs')]);
let m = P.matchReceipts(A, 0, [R('', 'TEST0001', 100)]), n = P.matchReceipts(B, 0, [R('', 'TEST0001', 100)]);
assert.deepStrictEqual([m.q, n.q, m.openQ, n.openQ], [0, 0, 100, 100], '沒寫 PO：兩張都不算已收，列未分配');
const one = [R('260001', 'TEST0001', 60)];
assert.strictEqual(P.matchReceipts(A, 0, one).q, 60); assert.strictEqual(P.matchReceipts(B, 0, one).q, 0); assert.strictEqual(P.matchReceipts(B, 0, one).open, 0);
m = P.matchReceipts(A, 0, [R('260001', 'TEST0001', 5, { u: 'CONES' })]); assert.deepStrictEqual([m.q, m.openQ], [0, 5], '單位不同不算');
const S = po('260003', '2027-01-21', [L('TEST0002', 'ZIP 7" RED', 50, 'Pcs'), L('TEST0002', 'ZIP 9" RED', 50, 'Pcs')]);
const s7 = [R('260003', 'TEST0002', 50, { size: '7"', color: 'RED' })];
assert.deepStrictEqual([0, 1].map(i => P.matchReceipts(S, i, s7).q), [50, 0], '同碼不同尺寸只算一行');
assert.deepStrictEqual([0, 1].map(i => P.matchReceipts(S, i, [R('260003', 'TEST0002', 50)]).q), [0, 0], '分不清哪一行就不算');

(async () => {
  const src = fs.readFileSync(path.join(__dirname, '../vrt-po-ref-v1.js'), 'utf8');
  const run = async push => {
    const done = []; const host = { innerHTML: '' };
    const w = { console: { warn() { } }, localStorage: { getItem: () => null, setItem() { } }, document: { getElementById: () => host, addEventListener() { } }, setTimeout, VRTPlatform: { getGasUrl: () => 'x' },
      VRTSmartSync: { push, pull: async () => ({}) },
      fetch: async (u, o) => ({ json: async () => { const b = JSON.parse(o.body); if (b.action === 'inboxList') return { data: { rows: [{ id: 'i1', module: 'poref', status: 'pending', fileName: 'PO#123456.pdf' }] } }; if (b.action === 'inboxOcrText') return { data: { ok: true, text: 'Order No.: 123456\nDate: 03-Jan-2027' } }; if (b.action === 'inboxDone') { done.push(b.id); return { ok: true }; } } }) };
    w.window = w; vm.runInNewContext(src, w); await w.VRTPoRef.importInbox(true); return { done, html: host.innerHTML, n: w.VRTPoRef._rec().length };
  };
  let r = await run(async () => ({ ok: true })); assert.deepStrictEqual(r.done, ['i1']);
  r = await run(async () => { throw new Error('down'); }); assert.deepStrictEqual(r.done, []); assert.strictEqual(r.n, 1); assert.ok(r.html.includes('還沒存好'));
  r = await run(async () => ({ ok: false })); assert.deepStrictEqual(r.done, []);
  let k = 0; r = await run(async () => k++ ? { ok: true } : { ok: false, needsPull: true }); assert.deepStrictEqual(r.done, ['i1']);
  console.log('po-ref-receipts: ok');
})().catch(e => { console.error(e); process.exit(1); });
