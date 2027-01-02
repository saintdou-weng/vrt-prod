// 供應商出貨／品質文件參考：純函式測試（只用假資料，不含真實公司資料）
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), vm = require('vm'), path = require('path');
const P = require('../vrt-supplier-docs-v1.js');
const ctx = vm.createContext({ console }); ctx.window = ctx; ctx.self = ctx;
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'vendor', 'xlsx.full.min.js'), 'utf8'), ctx);
const X = ctx.XLSX;

test('batchKey / docType 認檔名', () => {
  assert.strictEqual(P.batchKey('TCVRT-990001.XLS'), 'TCVRT-990001');
  assert.strictEqual(P.batchKey('TCVRT-990001 DATA  COLOR SHEET-1.pdf'), 'TCVRT-990001');
  assert.strictEqual(P.batchKey('ETD Jan.5 2030 MORITO PO NO.1 INVOICE.pdf'), 'MORITO-ETD-2030-01-05');
  assert.strictEqual(P.batchKey('greige inventory 20300101.xlsx'), '');
  // 檔名沒有年份：用收件日推
  assert.strictEqual(P.batchKey('ETD Oct.16  MORITO PO NO.1 INVOICE.pdf', '2030-10-20T01:00:00Z'), 'MORITO-ETD-2030-10-16');
  assert.strictEqual(P.batchKey('ETD Dec. 28  MORITO PO NO.1 INVOICE.pdf', '2030-01-03T01:00:00Z'), 'MORITO-ETD-2029-12-28');
  assert.strictEqual(P.batchKey('ETD Jan. 2 MORITO PO NO.1 INVOICE.pdf', '2029-12-30T01:00:00Z'), 'MORITO-ETD-2030-01-02');
  assert.strictEqual(P.batchKey('ETD Oct.16  MORITO PO NO.1 INVOICE.pdf'), '');
  assert.strictEqual(P.docType('TCVRT-990001.XLS'), 'invoice');
  assert.strictEqual(P.docType('TCVRT-990001 BL.pdf'), 'bl');
  assert.strictEqual(P.docType('X PACKING LIST.pdf'), 'packing');
  assert.strictEqual(P.docType('TCVRT-990001 DATA COLOR SHEET.pdf'), 'color');
  assert.strictEqual(P.docType('TCVRT-990001 INSPECTION REPORT-3.zip'), 'inspection');
});

test('parseMoritoText 合計對得上才收品項', () => {
  const txt = ['INVOICE  No: F990000001', 'DATE : 2030-01-05', 'ORDER NO. 999001',
    '  99AB01-0001   10,000   1000   12.50   125.00',
    '  99AB01-0002    2,000   1000   10.00    20.00',
    'TOTAL 12,000 PCS. USD 145.00'].join('\n');
  const r = P.parseMoritoText(txt);
  assert.strictEqual(r.invoice, 'F990000001');
  assert.strictEqual(r.lines.length, 2);
  assert.strictEqual(r.totalQty, 12000);
  assert.strictEqual(r.totalAmount, 145);
  const bad = P.parseMoritoText(txt.replace('USD 145.00', 'USD 999.00'));
  assert.strictEqual(bad.lines.length, 0);
  assert.ok(bad.warn.length > 0);
});

test('parseTcInvoice 讀假發票表', () => {
  const blank = () => Array(14).fill('');
  const rows = [blank(), blank(), blank(), blank()];
  rows[0][0] = 'TEST SUPPLY CO., LTD.'; rows[1][0] = 'No.'; rows[1][2] = 'TCVRT-990001'; rows[1][12] = '2030-01-02';
  const l1 = blank(); l1[4] = '100% POLYESTER FABRIC 099-30TEST01 FABRIC WEIGHT:6.0 WIDTH:60" COLOR:TEST WHITE'; l1[8] = 100; l1[9] = 'YDS'; l1[11] = 2; l1[13] = 200;
  const l2 = blank(); l2[4] = '100% POLYESTER FABRIC 099-30TEST02 FABRIC WEIGHT:6.0 WIDTH:60" COLOR:TEST BLACK'; l2[8] = 50; l2[9] = 'YDS'; l2[11] = 3; l2[13] = 150;
  const t = blank(); t[8] = 150; t[9] = 'YDS'; t[13] = 350;
  rows.push(l1, l2, t);
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), 'IV');
  const r = P.parseTcInvoice(X, wb);
  assert.strictEqual(r.invoice, 'TCVRT-990001');
  assert.strictEqual(r.lines.length, 2);
  assert.strictEqual(r.totalQty, 150);
  assert.strictEqual(r.totalAmount, 350);
  assert.strictEqual(r.lines[0].color, 'TEST WHITE');
  assert.strictEqual(r.lines[0].supplierPo, '099-30');
  assert.deepStrictEqual(r.warn, []);
});

test('mergeBatch 已對上 ERP 的品項不被覆蓋，只加文件', () => {
  const old = { id: 'SD-A', lines: [{ code: 'A', qty: 1 }], erp: { status: 'matched' }, docs: [{ type: 'invoice', fileName: 'a.xls', contentHash: 'h1' }] };
  const n = P.mergeBatch(old, { lines: [{ code: 'B', qty: 9 }], docs: [{ type: 'bl', fileName: 'a bl.pdf', contentHash: 'h2' }, { type: 'invoice', fileName: 'a.xls', contentHash: 'h1' }] });
  assert.deepStrictEqual(n.lines, [{ code: 'A', qty: 1 }]);
  assert.strictEqual(n.docs.length, 2);
  assert.strictEqual(n.erp.status, 'matched');
});
