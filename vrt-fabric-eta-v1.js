/* vrt-fabric-eta-v1.js — 2027-01-01 布料到廠推算（給 AI 排單、報告用）
   資料：ERP 主料採購（W_CPU350：採購單、布號、顏色、數量、未到、ETA）＋ ERP 進貨驗收（W_CPU320：實際到廠日）＋ BOM（哪一款用哪塊布、單耗）＋ 主料庫存。
   ERP 採購單的 ETA＝台北出貨日（布 PO 上的 Fabrics Delivery），不是到廠日。
   到廠日＝台北出貨日＋「最近幾個月實際從出貨日到第一次進貨的天數」（中位數，每次重算）；已經過了還沒到的，推到 7 天後並標「晚」。
   build() 純計算；publish() 在 PSJERP 執行，算完推到生產平台雲端 tool=fabriceta，其他電腦和雲端報告都讀同一份。只讀 ERP 資料，不改。 */
(function (g) {
  'use strict';
  var KEEP_FROM = '2026-07-01';   /* 從這天起的採購單全部留著（只增不減，雲端少覆多保護不會擋） */
  var nk = function (s) { return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  var num = function (v) { v = Number(v); return isFinite(v) ? v : 0; };
  var day = function (v) { var m = String(v || '').match(/^\d{4}-\d{2}-\d{2}/); return m ? m[0] : ''; };
  var addD = function (d, n) { var x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  var diff = function (a, b) { return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5); };
  var quant = function (a, p) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : null; };
  /* BOM 顏色只有名稱（BLACK FOR AA），採購是「色號 名稱」（BLACKAA BLACK FOR AA）→ 採購的結尾要等於 BOM 的名稱 */
  var sameColor = function (buy, bom) { var a = nk(buy), b = nk(bom); return !!a && !!b && (a === b || a.slice(-b.length) === b || b.slice(-a.length) === a); };

  function build(o) {
    var today = o.today, main = function (r) { return r && r.type === 'main' && !r.deleted_at; };
    var rec = {}; (o.receiving || []).forEach(function (r) { if (!main(r)) return; var d = day(r.recv_date); if (!d) return; var k = r.purchase_no + '|' + nk(r.material); (rec[k] = rec[k] || []).push({ d: d, q: num(r.qty), c: r.color || r.color_name || '' }); });
    /* 實際天數：台北出貨日 → 第一次進貨（近 150 天的採購單；不夠 12 筆就放寬到一年） */
    var gaps = function (from) { var seen = {}, a = []; (o.purchase || []).forEach(function (p) { var e = day(p.eta); if (!main(p) || !e || e < from || e > today) return; var k = p.purchase_no + '|' + nk(p.material); if (seen[k] || !rec[k]) return; seen[k] = 1; var f = rec[k].map(function (x) { return x.d; }).sort()[0]; var n = diff(e, f); if (n >= 0 && n <= 120) a.push(n); }); return a; };
    var G = gaps(addD(today, -150)); if (G.length < 12) G = gaps(addD(today, -365));
    var days = G.length ? quant(G, 0.5) : 26;
    var stock = {}; (o.stock || []).forEach(function (f) { var k = nk(f.item || f.name) ; (stock[k] = stock[k] || []).push({ c: f.color_name || f.color || '', c2: f.color || '', q: num(f.balance) }); });
    var bomBy = {}, bomFrom = addD(today, -200); (o.bom || []).forEach(function (b) { if (!main(b) || day(b.order_date) < bomFrom) return; var k = nk(b.material); (bomBy[k] = bomBy[k] || []).push(b); });
    var rows = [], seenId = {};
    (o.purchase || []).forEach(function (p) {
      var pd = day(p.purchase_date), ship = day(p.eta); if (!main(p) || pd < KEEP_FROM || !p.purchase_no) return;
      var mk = nk(p.material), id = [p.purchase_no, mk, nk(p.color), num(p.seq)].join('|'); if (seenId[id]) return; seenId[id] = 1;
      var rc = (rec[p.purchase_no + '|' + mk] || []).filter(function (x) { return !x.c || sameColor(p.color, x.c) || sameColor(x.c, p.color); }); if (!rc.length && num(p.received) > 0) rc = rec[p.purchase_no + '|' + mk] || [];
      var qty = num(p.qty), open = Math.max(0, num(p.outstanding)), done = qty > 0 && open <= qty * 0.1, last = rc.map(function (x) { return x.d; }).sort().pop() || '';
      var eta = '', st = 'est', late = false;
      if (done) { st = 'in'; eta = last; } else if (ship && diff(ship, today) > 60) { st = 'old'; }   /* 出貨日過了兩個月還沒到齊＝多半是短交尾數，不拿來擋排單，列出來請採購結案 */
      else if (ship) { eta = addD(ship, days); if (eta < today) { late = true; eta = addD(today, 7); } }
      var cons = {}, n = 0; (bomBy[mk] || []).forEach(function (b) { if (n >= 60 || !sameColor(p.color, b.color)) return; var s = String(b.style || '').trim(); if (!s) return; if (cons[s] == null) n++; var c = num(b.cons) || (num(b.order_qty) ? num(b.total_use) / num(b.order_qty) : 0); if (!(cons[s] > c)) cons[s] = Math.round(c * 1000) / 1000; });
      var sk = (stock[mk] || []).filter(function (x) { return sameColor(p.color, x.c) || sameColor(p.color, x.c2); }).reduce(function (a, x) { return a + x.q; }, 0);
      rows.push({ id: id, po: p.purchase_no, orderDate: pd, material: p.material || '', color: p.color || '', qty: qty, unit: p.unit || '', open: Math.round(open), ship: ship, eta: eta, status: st, late: late, lastIn: last, stock: Math.round(sk), cons: cons });
    });
    rows.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    return { rows: rows, days: days, n: G.length, p25: quant(G, 0.25), p75: quant(G, 0.75), today: today };
  }
  /* 給 VRTAPS.build 的 data.fabric：只放還沒到的，按款展開 */
  function forAps(rows) { var out = []; (rows || []).forEach(function (r) { if (!r || r.status !== 'est' || !r.eta) return; var ss = Object.keys(r.cons || {}); if (!ss.length) return; var can = g.VRTAPS && g.VRTAPS.canon || nk, cons = {}; ss.forEach(function (s) { cons[can(s)] = r.cons[s]; }); ss.forEach(function (s) { out.push({ style: s, po: [], eta: r.eta, est: true, stock: r.stock, cons: cons, src: r.po }); }); }); return out; }
  async function publish(opts) {
    opts = opts || {}; var DB = opts.DB; if (!DB) throw new Error('沒有 ERP 資料');
    if (g.ensureDS) await g.ensureDS(['purchase', 'receiving', 'bom']);
    var today = opts.today || new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
    var R = build({ purchase: DB.purchase, receiving: DB.receiving, bom: DB.bom, stock: DB.fabric, today: today });
    if (R.rows.length < 20) throw new Error('採購資料不足（' + R.rows.length + ' 列），不上傳');
    if (!g.VRTSmartSync) throw new Error('缺 VRTSmartSync');
    R.push = await g.VRTSmartSync.push({ url: opts.url, tool: 'fabriceta', records: R.rows, meta: { shipToFactoryDays: R.days, sample: R.n, p25: R.p25, p75: R.p75 }, onStatus: opts.onStatus || function () {} });
    return R;
  }
  g.VRTFabricEta = { version: '1.0.0', build: build, forAps: forAps, publish: publish, sameColor: sameColor };
})(typeof window !== 'undefined' ? window : globalThis);
