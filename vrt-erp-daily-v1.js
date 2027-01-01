/* vrt-erp-daily-v1.js — 2027-01-02 ERP 每天的倉庫、成品、接單、出貨數量（給生產各部門日週報用）
   PSJERP 每天自動匯入 ERP 後呼叫 publish()，按「日期＋種類」加總成一列，推到生產平台雲端 tool=erpdaily。
   只放數量、單數、款數和前幾名料品；不放單價、金額。只讀 ERP 資料，不改。
   2027-01-02 v1.1：每列多 det＝[客人, 款, 料號, 顏色, 數量, 單位, 單號, 料樣數]（發料、接單、入庫、出貨用單號對回訂單；進貨用 BOM 找是哪些款要用的）；k=sty＝款號→客人、品名對照。
   種類 k：recv 進貨驗收、iss 發料（t＝main 主料／trim 輔料）、fgin 成品入庫、ship 出貨、ord 新接訂單、stock 庫存快照（t＝main／trim）。 */
(function (g) {
  'use strict';
  var KEEP_FROM = '2026-11-01';
  var num = function (v) { v = Number(v); return isFinite(v) ? v : 0; }, day = function (v) { var m = String(v || '').match(/^\d{4}-\d{2}-\d{2}/); return m ? m[0] : ''; };
  var r1 = function (v) { return Math.round(v * 10) / 10; };
  function build(o) {
    var M = {}, get = function (d, k, t) { var id = d + '|' + k + (t ? '|' + t : ''); return M[id] || (M[id] = { id: id, date: d, k: k, t: t || '', lines: 0, qty: {}, _doc: {}, _po: {}, _st: {}, _mat: {}, cust: {} }); };
    var oAll = o.orders || [], oBy = {}; oAll.forEach(function (r) { if (r.my_no && (!oBy[r.my_no] || (!oBy[r.my_no].style_name && r.style_name))) oBy[r.my_no] = r; });
    /* 明細：同一天同種類，按「客人＋款＋料」加總 */
    var det = function (x, c, st, m, clr, q, u, no) { x._d = x._d || {}; var k = [c, st, m, clr, u].join('|'), z = x._d[k] || (x._d[k] = { c: c, s: st, m: m, l: clr, q: 0, u: u, no: no || '', n: {} }); z.q += q; return z; };
    var ordOf = function (r) { var z = oBy[r.my_no] || {}; return { c: String(r.cust || z.cust || ''), s: String(r.style || z.style || '') }; }, cl = function (v) { v = String(v || ''); return (v.indexOf('#') >= 0 ? v.split('#').pop() : v).trim().slice(0, 24); };
    var bomBy = {}; (o.bom || []).forEach(function (b) { var d = day(b.order_date); if (!b.style || d < '2026-05-01') return; var k = String(b.material || '').toUpperCase().trim(), z = bomBy[k] || (bomBy[k] = {}); if (!(z[b.style] > d)) z[b.style] = d; });
    var forSt = function (m) { var z = bomBy[String(m || '').toUpperCase().trim()] || {}; return Object.keys(z).sort(function (a, b) { return z[a] < z[b] ? 1 : -1; }).slice(0, 4); };
    var add = function (x, unit, q) { unit = String(unit || 'PCS').toUpperCase(); x.lines++; x.qty[unit] = (x.qty[unit] || 0) + q; return unit; };
    var mat = function (x, name, unit, q, from) { var k = String(name || '—').slice(0, 60) + '|' + unit; var z = x._mat[k] || (x._mat[k] = { n: String(name || '—').slice(0, 60), u: unit, q: 0, from: from || '' }); z.q += q; };
    var T = function (r) { return r.type === 'main' ? 'main' : 'trim'; };
    (o.receiving || []).forEach(function (r) { var d = day(r.recv_date); if (!d || d < KEEP_FROM || r.deleted_at) return; var x = get(d, 'recv', T(r)), u = add(x, r.unit, num(r.qty)); x._doc[r.purchase_no || r.recv_no] = 1; mat(x, r.material, u, num(r.qty), r.supplier); det(x, '', forSt(r.material).join(','), String(r.material || '').slice(0, 44), cl(r.color_name || r.color), num(r.qty), u, r.purchase_no); });
    (o.issues || []).forEach(function (r) { var d = day(r.issue_date); if (!d || d < KEEP_FROM || r.deleted_at) return; var x = get(d, 'iss', T(r)), u = add(x, r.unit, num(r.qty)); x._doc[r.issue_no] = 1; if (r.my_no) x._po[r.my_no] = 1; if (r.style) x._st[r.style] = 1; mat(x, r.material, u, num(r.qty)); var w = ordOf(r), M0 = T(r) === 'main'; var z = det(x, w.c, w.s, M0 ? String(r.material || '').slice(0, 44) : '', M0 ? cl(r.color) : '', num(r.qty), u, r.my_no); if (!M0) { var mk = String(r.material || '').slice(0, 44); z.n[mk] = (z.n[mk] || 0) + num(r.qty); } });
    (o.fg || []).forEach(function (r) { var d = day(r.fg_date); if (!d || d < KEEP_FROM || r.deleted_at) return; var q = num(r.erp_qty), x = get(d, 'fgin'); add(x, 'PCS', q); if (r.po_no || r.my_no) x._po[r.po_no || r.my_no] = 1; if (r.style) x._st[r.style] = 1; var c = String(r.cust || '—'); x.cust[c] = (x.cust[c] || 0) + q; det(x, c, String(r.style || ''), '', '', q, 'PCS', r.po_no || r.my_no); });
    (o.shipping || []).forEach(function (r) { var d = day(r.ship_date); if (!d || d < KEEP_FROM || r.deleted_at) return; var q = num(r.qty), x = get(d, 'ship'); add(x, 'PCS', q); x._doc[r.bl_no] = 1; if (r.po_no || r.my_no) x._po[r.po_no || r.my_no] = 1; if (r.style) x._st[r.style] = 1; var c = String(r.cust || '—'); x.cust[c] = (x.cust[c] || 0) + q; det(x, c, String(r.style || ''), '', '', q, 'PCS', r.po_no || r.my_no); });
    /* ERP 訂單同一張單會從 W_COD700 和 W_COD690 各匯入一次 → 只算 W_COD700（沒有才用其他） */
    var oa = o.orders || [], o7 = oa.filter(function (r) { return /^cod700/.test(String(r.import_key || '')); }); (o7.length ? o7 : oa).forEach(function (r) { var d = day(r.order_date); if (!d || d < KEEP_FROM || r.deleted_at) return; var q = num(r.qty), x = get(d, 'ord'); add(x, 'PCS', q); if (r.po_no || r.my_no) x._po[r.po_no || r.my_no] = 1; if (r.style) x._st[r.style] = 1; var c = String(r.cust || '—'); x.cust[c] = (x.cust[c] || 0) + q; det(x, c, String(r.style || ''), '', '', q, 'PCS', r.po_no || r.my_no); });
    var rows = Object.keys(M).sort().map(function (id) { var x = M[id], q = {}; Object.keys(x.qty).forEach(function (u) { q[u] = r1(x.qty[u]); });
      return { id: id, date: x.date, k: x.k, t: x.t, lines: x.lines, docs: Object.keys(x._doc).length, pos: Object.keys(x._po).length, styles: Object.keys(x._st).length, qty: q, cust: x.cust, top: Object.keys(x._mat).map(function (k) { var z = x._mat[k]; return [z.n, r1(z.q), z.u, z.from]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5), det: Object.keys(x._d || {}).map(function (k) { var z = x._d[k], ms = Object.keys(z.n).sort(function (a, b) { return z.n[b] - z.n[a]; }); return [z.c, z.s, z.m || ms[0] || '', z.l, r1(z.q), z.u, z.no, ms.length]; }).sort(function (a, b) { return b[4] - a[4]; }).slice(0, 40), dn: Object.keys(x._d || {}).length }; });
    /* 款號 → 客人、品名（近一年有下單的款）；日期固定放 2000-01，不會混進每天的列 */
    var sty = {}; oAll.forEach(function (r) { var d = day(r.order_date); if (!r.style || d < '2025-06-01' || r.deleted_at) return; var k = String(r.style).trim(), z = sty[k] || (sty[k] = { c: '', n: '', d: '' }); if (r.style_name && (!z.n || d >= z.d)) z.n = String(r.style_name).slice(0, 60); if (r.cust && d >= z.d) { z.c = String(r.cust); z.d = d; } });
    Object.keys(sty).forEach(function (k) { rows.push({ id: '2000-01-01|sty|' + k, date: '2000-01-01', k: 'sty', s: k, c: sty[k].c, n: sty[k].n }); });
    [['main', o.fabric], ['trim', o.accessories]].forEach(function (p) { var L = p[1] || [], a = day(o.asof && o.asof[p[0]]); if (!a || !L.length) return; var q = {}, has = 0, neg = 0; L.forEach(function (r) { var b = num(r.balance), u = String(r.unit || 'PCS').toUpperCase(); if (b > 0) { has++; q[u] = (q[u] || 0) + b; } else if (b < 0) neg++; }); Object.keys(q).forEach(function (u) { q[u] = Math.round(q[u]); });
      rows.push({ id: a + '|stock|' + p[0], date: a, k: 'stock', t: p[0], items: has, neg: neg, qty: q }); });
    return rows;
  }
  async function publish(opts) {
    var DB = opts.DB; if (g.ensureDS) await g.ensureDS(['purchase', 'receiving', 'issues', 'bom']);
    var as = function (rep) { return (DB.erpfiles || []).filter(function (f) { return f.rep === rep; }).map(function (f) { return day(f.asof); }).sort().pop() || ''; };
    var rows = build({ receiving: DB.receiving, issues: DB.issues, fg: DB.fg, shipping: DB.shipping, orders: DB.orders, bom: DB.bom, fabric: DB.fabric, accessories: DB.accessories, asof: { main: as('stkmain'), trim: as('stktrim') } });
    if (rows.length < 20) throw new Error('ERP 每日資料不足（' + rows.length + ' 列），不上傳');
    /* 以前日子的庫存快照只存在雲端：先讀回來併進去，不會越推越少 */
    var old = [], jq = async function (q) { var r = await fetch(opts.url + q + '&t=' + Date.now(), { redirect: 'follow', cache: 'no-store' }), j = await r.json(); if (!j || j.ok === false) throw new Error('雲端讀取失敗'); return j.data || j; };
    var m = await jq('?action=smartManifest&tool=erpdaily'), H = m && m.hashes || {}; for (var k of Object.keys(H)) { var bk = await jq('?action=smartBucket&tool=erpdaily&bucket=' + encodeURIComponent(k) + '&hash=' + encodeURIComponent(H[k])), arr = bk.records || bk.rows; if (!Array.isArray(arr)) throw new Error('雲端分區讀不到，先不上傳'); old = old.concat(arr); }
    var have = {}; rows.forEach(function (r) { have[r.id] = 1; }); old.forEach(function (r) { if (r && r.id && !have[r.id] && (r.k === 'stock')) rows.push(r); }); rows.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    var push = await g.VRTSmartSync.push({ url: opts.url, tool: 'erpdaily', records: rows, meta: { from: KEEP_FROM }, onStatus: opts.onStatus || function () {} });
    return { rows: rows, push: push };
  }
  g.VRTErpDaily = { version: '1.1.0', build: build, publish: publish };
})(typeof window !== 'undefined' ? window : globalThis);
