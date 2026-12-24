import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
function ctx(files) { const c = vm.createContext({console, Date, Math, JSON, Intl, TextEncoder, TextDecoder}); c.window = c; c.self = c; c.globalThis = c; for (const f of ['vendor/xlsx.full.min.js', ...files]) vm.runInContext(read(f), c); return c; }

/* Cutting "Daily Output & Eff%" day-shift workbook: detail rows, the sheet's own Sub-Total row,
   and a hidden Summary (A&B) sheet that still carries an older Apron quantity. */
function cuttingBook(X, {header = 'As of December 19, 2026', pcs = 48, sub = 48, apronSummary = 8200}) {
  const a = [];
  a[0] = ['VANTAGE RIVER TEXTILES CO., LTD']; a[2] = []; a[2][13] = header;
  a[3] = ['Cutting-Day Shift (A+B)', 'Table Number', 'Item', 'Type of Fabric', 'Actual Yd/Pcs', 'Total Actual Yards/Day', 'PO', 'Style', 'SMV', 'Color', 'Color Code', 'Size', 'Actual Qty Cut (Pcs)'];
  a[5] = ['Garment', 'B812-1', 'TCF0821', 'twill', 1.5, 72, '204400', 'HA1072', 0.4, 'NAVY', 'K153', 'MD', pcs];
  for (let i = 6; i < 20; i++) a[i] = [];
  a[20] = []; a[20][2] = 'Type of Product'; a[20][9] = 'Napkin (Pcs)'; a[20][10] = 'Apron (Pcs)'; a[20][11] = 'Garment (Pcs)'; a[20][12] = 'Grand Total Output / Eff%';
  a[21] = []; a[21][6] = 'Sub-Total Daily Output/Pcs - 总产量'; a[21][9] = 0; a[21][10] = 0; a[21][11] = sub; a[21][12] = sub;
  const s = [['', 'Date:', header], [], [], [], [], [], ['Hide', 'Type', 'Style - 样式', 'Actual Qty Cut (Pcs)'], ['Hide', 'Apron', 'AP0149', apronSummary]];
  const b = X.utils.book_new();
  X.utils.book_append_sheet(b, X.utils.aoa_to_sheet(a), 'Daily Output (Day Shift-A&B)');
  X.utils.book_append_sheet(b, X.utils.aoa_to_sheet(s), 'Summary (A&B)');
  return X.read(X.write(b, {type: 'buffer', bookType: 'xlsx'}), {type: 'buffer'});
}

test('cutting: stale Summary (A&B) quantities are not added when the Sub-Total row shows none', () => {
  const c = ctx(['shared/cutting-parsers.js']); c.wb = cuttingBook(c.XLSX, {});
  const r = vm.runInContext("parseWorkbook(wb,'Daily_Output__Eff%_Cutting_Report_as_of_December_19_2026.xlsx')", c);
  assert.equal(r.summary.totalPcs, 48); assert.equal(r.summary._hold, false); assert.equal(r.summary.date, '2026-12-19');
  assert.ok(r.recs.every(x => x.src !== 'summary'));
});

test('cutting: a header left on the previous day takes the later attachment date, with a note', () => {
  const c = ctx(['shared/cutting-parsers.js']); c.wb = cuttingBook(c.XLSX, {});
  const r = vm.runInContext("parseWorkbook(wb,'Daily_Output__Eff%_Cutting_Report_as_of_December_21_2026.xlsx')", c);
  assert.equal(r.summary.date, '2026-12-21'); assert.ok(r.recs.every(x => x.date === '2026-12-21')); assert.match(r.summary._note, /採檔名日期/);
  const earlier = vm.runInContext("parseWorkbook(wb,'Daily_Output__Eff%_Cutting_Report_as_of_December_02_2026.xlsx')", c);
  assert.equal(earlier.summary._hold, true);
});

test('cutting: parsed pieces that differ from the Sub-Total row hold the file', () => {
  const c = ctx(['shared/cutting-parsers.js']); c.wb = cuttingBook(c.XLSX, {pcs: 48, sub: 50});
  const r = vm.runInContext("parseWorkbook(wb,'x.xlsx')", c);
  assert.equal(r.summary._hold, true); assert.match(r.summary._note, /原件小計/);
});

test('merge: old identical double imports stay untouched and do not block other dates', async () => {
  const {createRequire} = await import('node:module');
  const P = createRequire(import.meta.url)('../shared/inbox-content-contract.js');
  const old = {date: '2026-08-20', lineNo: 'B808-1', section: 'Garment', styleNo: 'A0882', po: '1', color: 'W', size: 'XL', pieces: 108};
  const existing = [{...old, id: 'a'}, {...old, id: 'b'}];
  const r = P.mergeDaily('cutting', existing, [{date: '2026-12-21', lineNo: 'B812-1', section: 'Garment', styleNo: 'HA1072', pieces: 120, id: 'n'}]);
  assert.equal(r.records.length, 3); assert.deepEqual(r.records.map(x => x.id).sort(), ['a', 'b', 'n']); assert.equal(r.added, 1);
  assert.throws(() => P.mergeDaily('cutting', existing, [{...old, pieces: 200, id: 'x'}]), /LEGACY_BUSINESS_KEY_COLLISION/);
});

/* QC daily line workbook Summary sheet (B5 date, per-line Inspect/Output/Reject). */
function qcBook(X, summaryDate, summaryCols) {
  const b = X.utils.book_new();
  const hdr = ['LINE#', ...summaryCols.map(x => x[0]), 'Total'];
  const s = X.utils.aoa_to_sheet([['Daily Inspection Defect Summary Report'], [], [], [], ['Date', summaryDate], hdr,
    ['Inspect Qty', ...summaryCols.map(x => x[1])], ['Actual Output Qty', ...summaryCols.map(x => x[3])], ['Reject Qty', ...summaryCols.map(x => x[2])]]);
  X.utils.book_append_sheet(b, s, 'Summary');
  return b;
}

test('qc: stale-dated line sheets never land on their old date', () => {
  // The base line-sheet reader is stubbed with fixed rows; the Summary logic under test is real.
  const fake = (date, line, inspected, rejected, output, sheet) => ({date, line, inspected, rejected, output, sourceSheet: sheet, reportKind: 'daily', issues: [], defects: [], styles: [], intervals: []});
  const c2 = ctx(['vrt-data-core-v39.js', 'vrt-import-core-v40.js']);
  const wb = qcBook(c2.XLSX, 46374, [['A1', 938, 38, 900], ['A3', 0, 0, 0], ['A5', 646, 22, 624]]);
  c2.__recs = [fake('2026-12-18', 'A1', 938, 38, 900, 'Line1'), fake('2026-12-17', 'A3', 0, 0, 0, 'Line3'), fake('2026-12-17', 'A5', 646, 22, 624, 'Line5')];
  vm.runInContext("VRTImport40.qc=function(){return {records:JSON.parse(JSON.stringify(__recs)),warnings:[]}}", c2);
  vm.runInContext(read('vrt-qc-core-v42.js'), c2); c2.wb = wb;
  const p = vm.runInContext("VRTImport40.qc(wb,'Final Qc Inspection Report by Line as of -18-December - 2026.xlsx')", c2);
  assert.deepEqual(JSON.parse(JSON.stringify(p.records.map(r => [r.line, r.date, r.inspected]).sort())), [['Line 1', '2026-12-18', 938], ['Line 5', '2026-12-18', 646]]);
  assert.ok(p.warnings.some(w => /已略過/.test(w)));
  c2.__recs = [fake('2026-12-17', 'A5', 663, 21, 642, 'Line5')];
  assert.throws(() => vm.runInContext("VRTImport40.qc(wb,'x.xlsx')", c2), /整檔暫不匯入/);
});
