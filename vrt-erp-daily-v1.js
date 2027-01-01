/* vrt-erp-daily-v1.js — 2027-01-02 ERP 每天的倉庫、成品、接單、出貨數量（給生產各部門日週報用）
   PSJERP 每天自動匯入 ERP 後呼叫 publish()，按「日期＋種類」加總成一列，推到生產平台雲端 tool=erpdaily。
   只放數量、單數、款數和前幾名料品；不放單價、金額。只讀 ERP 資料，不改。
   種類 k：recv 進貨驗收、iss 發料（t＝main 主料／trim 輔料）、fgin 成品入庫、ship 出貨、ord 新接訂單、stock 庫存快照（t＝main／trim）。 */
(function (g) {
  'use strict';
  var KEEP_FROM = '2026-11-01';
  var num = function (v) { v = Number(v); return isFinite(v) ? v : 0; }, day = function (v) { var m = String(v || '').match(/^\d{4}-\d{2}-\d{2}/); return m ? m[0] : ''; };
  var r1 = function (v) { return Math.round(v * 10) / 10; };
  function build(o) {
    var M = {}, get = function (d, k, t) { var id = d + '|' + k + (t ? '|' + t : ''); return M[id] || (M[id] = { id: id, date: d, k: k, t: t || '', lines: 0, qty: {}, _doc: {}, _po: {}, _st: {}, _mat: {}, cust: {} }); };
    var add = function (x, unit, q) { unit = String(unit || 'PCS').toUpperCase(); x.lines++; x.qty[unit] = (x.qty[unit] || 0) + q; return unit; };
    var mat = function (x, name, unit, q, from) { var k = String(name || '—').slice(0, 60) + '|' + unit; var z = x._mat[k] || (x._mat[k] = { n: String(name || '—').slice(0, 60), u: unit, q: 0, from: from || '' }); z.q += q; };
    var T = function (r) { return r.type === 'main' ? 'main' : 'trim'; };
    (o.receiving || []).forEach(function (r) { var d = day(r.recv_date); if (!d || d < KEEP_FROM || r.deleted_at) return; var x = get(d, 'recv', T(r)), u = add(x, r.unit, num(r.qty)); x._doc[r.purchase_no || r.recv_no] = 1; mat(x, r.material, u, num(r.qty), r.supplier); });
    (o.issues || []).forEach(function (r) { var d = day(r.issue_date); if (!d || d < KEEP_FROM || r.deleted_at) return; var x = get(d, 'iss', T(r)), u = add(x, r.unit, num(r.qty)); x._doc[r.issue_no] = 1; if (r.my_no) x._po[r.my_no] = 1; if (r.style) x._st[r.style] = 1; mat(x, r.material, u, num(r.qty)); });
    (o.fg || []).forEach(function (r) { var d = day(r.fg_date); if (!d || d < KEEP_FROM || r.deleted_at) return; var q = num(r.erp_qty), x = get(d, 'fgin'); add(x, 'PCS', q); if (r.po_no || r.my_no) x._po[r.po_no || r.my_no] = 1; if (r.style) x._st[r.style] = 1; var c = String(r.cust || '—'); x.cust[c] = (x.cust[c] || 0) + q; });
    (o.shipping || []).forEach(function (r) { var d = day(r.ship_date); if (!d || d < KEEP_FROM || r.deleted_at) return; var q = num(r.qty), x = get(d, 'ship'); add(x, 'PCS', q); x._doc[r.bl_no] = 1; if (r.po_no || r.my_no) x._po[r.po_no || r.my_no] = 1; if (r.style) x._st[r.style] = 1; var c = String(r.cust || '—'); x.cust[c] = (x.cust[c] || 0) + q; });
    /* ERP 訂單同一張單會從 W_COD700 和 W_COD690 各匯入一次 → 只算 W_COD700（沒有才用其他） */
    var oa = o.orders || [], o7 = oa.filter(function (r) { return /^cod700/.test(String(r.import_key || '')); }); (o7.length ? o7 : oa).forEach(function (r) { var d = day(r.order_date); if (!d || d < KEEP_FROM || r.deleted_at) return; var q = num(r.qty), x = get(d, 'ord'); add(x, 'PCS', q); if (r.po_no || r.my_no) x._po[r.po_no || r.my_no] = 1; if (r.style) x._st[r.style] = 1; var c = String(r.cust || '—'); x.cust[c] = (x.cust[c] || 0) + q; });
    var rows = Object.keys(M).sort().map(function (id) { var x = M[id], q = {}; Object.keys(x.qty).forEach(function (u) { q[u] = r1(x.qty[u]); });
      return { id: id, date: x.date, k: x.k, t: x.t, lines: x.lines, docs: Object.keys(x._doc).length, pos: Object.keys(x._po).length, styles: Object.keys(x._st).length, qty: q, cust: x.cust, top: Object.keys(x._mat).map(function (k) { var z = x._mat[k]; return [z.n, r1(z.q), z.u, z.from]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5) }; });
    [['main', o.fabric], ['trim', o.accessories]].forEach(function (p) { var L = p[1] || [], a = day(o.asof && o.asof[p[0]]); if (!a || !L.length) return; var q = {}, has = 0, neg = 0; L.forEach(function (r) { var b = num(r.balance), u = String(r.unit || 'PCS').toUpperCase(); if (b > 0) { has++; q[u] = (q[u] || 0) + b; } else if (b < 0) neg++; }); Object.keys(q).forEach(function (u) { q[u] = Math.round(q[u]); });
      rows.push({ id: a + '|stock|' + p[0], date: a, k: 'stock', t: p[0], items: has, neg: neg, qty: q }); });
    return rows;
  }
  async function publish(opts) {
    var DB = opts.DB; if (g.ensureDS) await g.ensureDS(['purchase', 'receiving', 'issues']);
    var as = function (rep) { return (DB.erpfiles || []).filter(function (f) { return f.rep === rep; }).map(function (f) { return day(f.asof); }).sort().pop() || ''; };
    var rows = build({ receiving: DB.receiving, issues: DB.issues, fg: DB.fg, shipping: DB.shipping, orders: DB.orders, fabric: DB.fabric, accessories: DB.accessories, asof: { main: as('stkmain'), trim: as('stktrim') } });
    if (rows.length < 20) throw new Error('ERP 每日資料不足（' + rows.length + ' 列），不上傳');
    /* 以前日子的庫存快照只存在雲端：先讀回來併進去，不會越推越少 */
    var old = [], jq = async function (q) { var r = await fetch(opts.url + q + '&t=' + Date.now(), { redirect: 'follow', cache: 'no-store' }), j = await r.json(); if (!j || j.ok === false) throw new Error('雲端讀取失敗'); return j.data || j; };
    var m = await jq('?action=smartManifest&tool=erpdaily'), H = m && m.hashes || {}; for (var k of Object.keys(H)) { var bk = await jq('?action=smartBucket&tool=erpdaily&bucket=' + encodeURIComponent(k) + '&hash=' + encodeURIComponent(H[k])), arr = bk.records || bk.rows; if (!Array.isArray(arr)) throw new Error('雲端分區讀不到，先不上傳'); old = old.concat(arr); }
    var have = {}; rows.forEach(function (r) { have[r.id] = 1; }); old.forEach(function (r) { if (r && r.id && !have[r.id] && (r.k === 'stock')) rows.push(r); }); rows.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    var push = await g.VRTSmartSync.push({ url: opts.url, tool: 'erpdaily', records: rows, meta: { from: KEEP_FROM }, onStatus: opts.onStatus || function () {} });
    return { rows: rows, push: push };
  }
  g.VRTErpDaily = { version: '1.0.0', build: build, publish: publish };
})(typeof window !== 'undefined' ? window : globalThis);
