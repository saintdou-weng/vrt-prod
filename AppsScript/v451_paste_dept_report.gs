/* vrt-dept-report-v1.js — 2027-01-02 生產各部門日報／週報（訂單、排單、主料倉、輔料倉、裁剪、IE、樣品、車縫、QC、機修、包裝成品倉、出貨、上下櫃）
   Paul 1/2：管理那邊都有私信了，差生產部。一天一則、一週一則私訊，網頁放在生產總覽「📰 生產日報」頁裡，不另開新頁。
   純計算：瀏覽器、Node、Apps Script 都能跑。每個部門用自己最近一次資料的日期（寫在標題後面），資料停太久寫「還沒收到」，不寫成沒做。
   facts(D,{period,anchor,today}) → {period,start,end,depts:[{key,icon,zh,page,date,state,head,lines,todo}]}；text(f)＝Telegram；html(f)＝網頁。
   D：{sewing,cutting,cutdetail,cuttingplan,qc:{records},packing,prodplan,ie:{updates,styles,ops},sample,needle,part,cont,erp,eta,custstats:{overall,snapshotDate,details}} */
(function (g) {
  'use strict';
  var DR = function () { return g.VRTDailyReport; };
  var num = function (v) { v = Number(v); return isFinite(v) ? v : 0; }, day = function (v) { var m = String(v || '').match(/^\d{4}-\d{2}-\d{2}/); return m ? m[0] : ''; };
  var N = function (v) { v = num(v); return (Math.abs(v) < 10 && v % 1 ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString('en-US'); }, P = function (v) { return v == null || !isFinite(v) ? '—' : Math.round(v) + '%'; }, P1 = function (v) { return v == null || !isFinite(v) ? '—' : (Math.round(v * 10) / 10) + '%'; };
  var S2 = function (v) { return (Math.round(num(v) * 100) / 100).toString(); };
  var md = function (d) { return d ? Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10)) : '—'; }, DOW = ['日', '一', '二', '三', '四', '五', '六'], dow = function (d) { return DOW[new Date(d + 'T00:00:00Z').getUTCDay()]; };
  var add = function (d, n) { var x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }, mon = function (d) { return add(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7)); };
  var key = function (s) { var d = DR(); return d && d.styleKey ? d.styleKey(s) : String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  var ln = function (v) { var m = String(v || '').match(/\d+/); return m ? 'L' + Number(m[0]) : ''; }, lno = function (l) { return Number(String(l).slice(1)) || 99; };
  var uniq = function (a) { var o = {}; a.forEach(function (x) { if (x) o[x] = 1; }); return Object.keys(o); }, sum = function (a, f) { return a.reduce(function (s, r) { return s + num(f(r)); }, 0); };
  var group = function (a, f) { var o = {}; a.forEach(function (r) { var k = f(r); if (k) (o[k] = o[k] || []).push(r); }); return o; };
  var topN = function (o, n) { return Object.keys(o).map(function (k) { return [k, o[k]]; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, n); };
  var list = function (a, n) { n = n || 4; return a.slice(0, n).join('、') + (a.length > n ? '…共 ' + a.length : ''); };
  var qtyTxt = function (q) { var U = { YD: '碼', PCS: '個', M: '米', ROLL: '捲', CONE: '個（線）', SET: '套' }; return Object.keys(q || {}).sort(function (a, b) { return q[b] - q[a]; }).slice(0, 2).map(function (u) { return N(q[u]) + ' ' + (U[u] || u); }).join('＋') || '0'; };
  var light = function (v, gd, ok) { return v == null ? '⚪' : v >= gd ? '🟢' : v >= ok ? '🟡' : '🔴'; };
  var isWork = function (d) { var x = DR(); return x && x.isWorkday ? x.isWorkday(d) : new Date(d + 'T00:00:00Z').getUTCDay() !== 0; };
  var gapDays = function (a, b) { var n = 0; for (var d = add(a, 1); d <= b && n < 99; d = add(d, 1)) if (isWork(d)) n++; return n; };

  var DEPTS = [['ord', '📦', '訂單', 'orders_v3.html'], ['plan', '📋', '排單', 'production_plan_capacity_v1.html'], ['fab', '🧶', '主料倉', 'vrt_fabric_stock_control_v1.html'], ['trim', '🧷', '輔料倉', 'vrt_fabric_stock_control_v1.html'], ['cut', '✂️', '裁剪', 'cutting_v3.html'], ['ie', '📐', 'IE／SMV', 'ie_smv_report_v2_1.html'], ['smp', '🧪', '樣品', 'vrt_sample_v1.html'], ['sew', '🪡', '車縫', 'sewing_v5.html'], ['qc', '🔍', 'QC', 'vrt_final_qc_v1.html'], ['mnt', '🔧', '機修', 'vrt_spare_parts_v2.html'], ['fg', '📮', '包裝／成品倉', 'VRT_FG_Inventory_Management_v1.html'], ['ship', '🚚', '出貨', 'vrt_monthly_shipping_control_center_v1.html'], ['cont', '🚛', '上下櫃', 'vrt_containers_v1.html']];

  function facts(D, o) {
    var W = o.period === 'week', today = o.today, anchor = o.anchor || today, A = W ? mon(anchor) : '', B = W ? add(A, 6) : '', pA = W ? add(A, -7) : '', pB = W ? add(A, -1) : '';
    var F = { period: W ? 'week' : 'day', start: A, end: B, anchor: anchor, today: today, depts: [] };
    /* 取這一期的列：週＝整週；日＝這個部門最近有資料的那一天（不超過 anchor） */
    var pick = function (rows, f) { var L = (rows || []).filter(function (r) { var d = day(f(r)); return d && d <= today; }), last = L.reduce(function (m, r) { var d = day(f(r)); return d > m ? d : m; }, ''); var upto = W ? B : anchor, d0 = L.reduce(function (m, r) { var d = day(f(r)); return d <= upto && d > m ? d : m; }, '');
      var cur = L.filter(function (r) { var d = day(f(r)); return W ? d >= A && d <= B : d === d0; }), prevD = W ? '' : L.reduce(function (m, r) { var d = day(f(r)); return d < d0 && d > m ? d : m; }, ''), prev = L.filter(function (r) { var d = day(f(r)); return W ? d >= pA && d <= pB : d === prevD; });
      return { rows: cur, prev: prev, date: d0, last: last, days: uniq(cur.map(function (r) { return day(f(r)); })).sort() }; };
    var ref = ''; /* 全廠最近的資料日（車縫、裝箱、裁剪取最大），拿來判斷誰落後 */
    [['sewing', 'date'], ['packing', 'date'], ['cutting', 'date']].forEach(function (x) { (D[x[0]] || []).forEach(function (r) { var d = day(r[x[1]]); if (d <= (W ? B : anchor) && d <= today && d > ref) ref = d; }); });
    F.ref = ref;
    var put = function (k, X) { var z = DEPTS.filter(function (q) { return q[0] === k; })[0]; X = X || {}; var lag = X.date && ref && X.date < ref ? gapDays(X.date, ref) : 0; X.state = X.state || (!X.date ? 'none' : (W ? (X.empty ? 'late' : 'ok') : lag >= 3 ? 'late' : 'ok')); F.depts.push({ key: k, icon: z[1], zh: z[2], page: z[3], date: X.date || '', days: X.days || 0, state: X.state, lag: lag, head: X.head || '', lines: X.lines || [], todo: X.todo || [], tone: X.tone || '' }); };
    var erp = D.erp || [], E = function (k, t) { return pick(erp.filter(function (r) { return r.k === k && (!t || r.t === t); }), function (r) { return r.date; }); };
    var span = W ? '這週' : '', cmp = function (c, p) { if (!W || !p) return ''; var d = (c - p) / p * 100; return '（上週 ' + N(p) + '，' + (d >= 0 ? '▲' : '▼') + Math.abs(Math.round(d)) + '%）'; };
    var custTxt = function (rs) { var c = {}; rs.forEach(function (r) { Object.keys(r.cust || {}).forEach(function (k) { c[k] = (c[k] || 0) + r.cust[k]; }); }); return topN(c, 3).map(function (x) { return x[0] + ' ' + N(x[1]); }).join('・'); };
    var pcs = function (rs) { return sum(rs, function (r) { return r.qty && r.qty.PCS; }); };

    /* ── 車縫（其他部門會用到現在在做哪些款） ── */
    var sp = DR().helpers.sewPick(D.sewing || []), sewAll = []; Object.keys(sp).forEach(function (d) { sp[d].forEach(function (r) { sewAll.push(r); }); });
    var SW = pick(sewAll, function (r) { return r.date; }), sg = DR().helpers.sewAgg(SW.rows), sgp = DR().helpers.sewAgg(SW.prev);
    var nowDay = SW.days[SW.days.length - 1] || '', nowRows = SW.rows.filter(function (r) { return day(r.date) === nowDay; }), nowSty = {};
    var eachStyle = function (rs, fn) { rs.forEach(function (r) { var b = r.styleBreakdown; if (b && b.length && !r.styleNo) b.forEach(function (x) { fn(x.style, num(x.qty), r, num(x.smv), x.po || r.po); }); else if (r.styleNo && num(r.pieces) > 0) fn(r.styleNo, num(r.pieces), r, num(r.smv), r.po); }); };
    eachStyle(nowRows, function (s, q, r, smv) { var k = key(s); if (!k) return; var x = nowSty[k] || (nowSty[k] = { s: s, q: 0, lines: {}, smv: 0 }); x.q += q; x.lines[ln(r.lineNo)] = 1; if (smv > 0) x.smv = smv; });

    /* ── 訂單 ── */
    (function () { var X = E('ord'), cs = D.custstats || {}, L = [], ov = cs.overall || {}; var mo = (X.date || anchor).slice(0, 7), M = erp.filter(function (r) { return r.k === 'ord' && r.date.slice(0, 7) === mo && r.date <= (W ? B : anchor); });
      var q = pcs(X.rows), po = sum(X.rows, function (r) { return r.pos; }), head = X.rows.length ? '新接 ' + N(po) + ' 張單・' + N(q) + ' 件' + cmp(q, pcs(X.prev)) : '這週沒有新單';
      if (X.rows.length) { var c = custTxt(X.rows); if (c) L.push('客戶：' + c); }
      if (M.length) L.push(Number(mo.slice(5)) + ' 月到 ' + md(W ? (X.date || B) : X.date) + ' 共接 ' + N(pcs(M)) + ' 件');
      if (ov.balanceQty || ov.openOrder) L.push('還沒交 ' + N(ov.balanceQty || ov.openOrder) + ' 件' + (ov.noFabric ? '・其中沒布 ' + N(ov.noFabric) : '') + '（客戶統計 ' + md(cs.snapshotDate) + '）');
      put('ord', { date: X.date, head: head, lines: L, empty: W && !X.rows.length, state: X.date ? 'ok' : 'none' }); })();

    /* ── 排單 ── */
    (function () { var R = (D.prodplan || []).filter(function (r) { return num(r.sewingQty) > 0 && day(r.startDate); }), L = [], T = []; if (!R.length) { put('plan', {}); return; }
      var base = W ? add(B, 1) : add(anchor, 0), a = W ? base : anchor, b = W ? add(base, 6) : anchor; if (!W && !isWork(a)) { while (!isWork(a)) a = add(a, 1); b = a; }
      var run = R.filter(function (r) { var e = day(r.endDate) || day(r.startDate); return day(r.startDate) <= b && e >= a && ln(r.line) !== 'L12'; }), on = uniq(run.map(function (r) { return ln(r.line); })).sort(function (x, y) { return lno(x) - lno(y); });
      var allL = uniq(R.filter(function (r) { return String(r.month).slice(0, 7) >= a.slice(0, 7); }).map(function (r) { return ln(r.line); })).filter(function (x) { return x && x !== 'L12'; }), did = uniq(sewAll.filter(function (r) { var d = day(r.date); return d >= a && d <= b && num(r.pieces) > 0; }).map(function (r) { return ln(r.lineNo); })), off = allL.filter(function (x) { return on.indexOf(x) < 0 && did.indexOf(x) < 0; }).sort(function (x, y) { return lno(x) - lno(y); });
      var mb = b.slice(0, 7), inMb = uniq(R.filter(function (r) { return String(r.month).slice(0, 7) === mb; }).map(function (r) { return ln(r.line); })); if (inMb.length >= 6) off = off.filter(function (x) { return inMb.indexOf(x) >= 0; }); /* 整個月表上都沒有的組＝併組，不算沒排 */
      var mo = (SW.date || anchor).slice(0, 7), mq = sum((D.prodplan || []).filter(function (r) { return String(r.month).slice(0, 7) === mo; }), function (r) { return num(r.sewingQty) || num(r.orderQty); }), done = sum(sewAll.filter(function (r) { return day(r.date).slice(0, 7) === mo && day(r.date) <= (SW.date || anchor); }), function (r) { return r.pieces; });
      var head = (W ? '下週（' + md(a) + '–' + md(b) + '）' : md(a) + ' ') + '排 ' + N(on.length) + ' 組・' + N(uniq(run.map(function (r) { return key(r.style); })).length) + ' 款';
      if (mq) L.push(Number(mo.slice(5)) + ' 月排單 ' + N(mq) + ' 件，做到 ' + md(SW.date) + ' ' + N(done) + ' 件（' + P(done / mq * 100) + '）');
      var nm = add(mo + '-28', 5).slice(0, 7), nq = sum(R.filter(function (r) { return String(r.month).slice(0, 7) === nm; }), function (r) { return r.sewingQty; }); if (nq) L.push(Number(nm.slice(5)) + ' 月已排 ' + N(nq) + ' 件');
      if (off.length) { L.push('沒排到的組：' + off.join('、')); T.push(['生管', off.join('、') + ' ' + (W ? '下週' : md(a)) + '沒排單，先補有布的單']); }
      var wait = R.filter(function (r) { var z = g.VRTAPS && g.VRTAPS.remarkMat ? g.VRTAPS.remarkMat(r.remark, day(r.startDate)) : null; return z && z.eta && z.eta >= anchor && !z.ready; }); if (wait.length) L.push('等布的單 ' + N(wait.length) + ' 筆・' + N(sum(wait, function (r) { return r.sewingQty; })) + ' 件（生管備註）');
      put('plan', { date: anchor > today ? today : (W ? B : anchor), head: head, lines: L, todo: T, state: 'ok' }); })();

    /* ── 主料倉、輔料倉（ERP） ── */
    [['fab', 'main', '布'], ['trim', 'trim', '輔料']].forEach(function (c) { var rv = E('recv', c[1]), is = E('iss', c[1]), st = E('stock', c[1]), L = [], T = []; var q = function (rs) { var z = {}; rs.forEach(function (r) { Object.keys(r.qty || {}).forEach(function (u) { z[u] = (z[u] || 0) + r.qty[u]; }); }); return z; };
      var d = [rv.date, is.date, st.date].sort().pop() || ''; var s = st.rows[st.rows.length - 1] || erp.filter(function (r) { return r.k === 'stock' && r.t === c[1]; }).sort(function (x, y) { return x.date < y.date ? -1 : 1; }).pop();
      var when = function (X) { return W ? '' : X.date && X.date !== d ? '（' + md(X.date) + '）' : ''; };
      var head = '發料 ' + (is.rows.length ? qtyTxt(q(is.rows)) + when(is) : '0') + '・進料 ' + (rv.rows.length ? qtyTxt(q(rv.rows)) + when(rv) : '0');
      if (s) L.push('庫存 ' + N(s.items) + ' 項・' + qtyTxt(s.qty) + '（' + md(s.date) + '）' + (s.neg ? '・負數 ' + N(s.neg) + ' 項' : ''));
      if (is.rows.length) { var t = {}; is.rows.forEach(function (r) { (r.top || []).forEach(function (x) { t[x[0]] = (t[x[0]] || 0) + x[1]; }); }); L.push('發給 ' + N(W ? Math.max.apply(null, is.rows.map(function (r) { return r.styles; })) : is.rows[0].styles) + (W ? ' 款（最多的一天）' : ' 款') + '；最多：' + topN(t, 2).map(function (x) { return x[0].slice(0, 26) + ' ' + N(x[1]); }).join('、')); }
      if (rv.rows.length) { var t2 = {}; rv.rows.forEach(function (r) { (r.top || []).forEach(function (x) { t2[x[0]] = (t2[x[0]] || 0) + x[1]; }); }); L.push('進料 ' + N(sum(rv.rows, function (r) { return r.docs; })) + ' 張採購單；最多：' + topN(t2, 2).map(function (x) { return x[0].slice(0, 26) + ' ' + N(x[1]); }).join('、')); }
      if (c[0] === 'fab') { var nx = (D.eta || []).filter(function (r) { return r.status === 'est' && r.eta >= anchor && r.eta <= add(anchor, W ? 14 : 7); }); if (nx.length) { var by = group(nx, function (r) { return r.eta; }); L.push('快到的布：' + Object.keys(by).sort().slice(0, 3).map(function (e) { return md(e) + ' ' + N(sum(by[e], function (r) { return r.open; })) + ' 碼'; }).join('、') + '（估）'); } var lt = uniq((D.eta || []).filter(function (r) { return r.status === 'est' && r.late; }).map(function (r) { return r.po; })); if (lt.length) T.push(['採購', list(lt, 3) + ' 過了到廠日還沒進，問台北']); }
      if (s && s.neg > 20) T.push(['倉庫', c[2] + '庫存負數 ' + N(s.neg) + ' 項，要對帳']);
      put(c[0], { date: d, head: head, lines: L, todo: T, empty: W && !rv.rows.length && !is.rows.length }); });

    /* ── 裁剪 ── */
    (function () { var det = pick(D.cutdetail, function (r) { return r.date; }), c0 = (D.cutting || []).filter(DR().helpers.cutAgg ? function (r) { return r && r.src !== 'ref' && r.src !== 'summary' && num(r.pieces) > 0 && !/Report|Summary/i.test(String(r.lineNo)); } : function () { return true; }), X = pick(c0, function (r) { return r.date; }), L = [], T = []; if (!X.date) { put('cut', {}); return; }
      var q = sum(X.rows, function (r) { return r.pieces; }), st = {}; var cs0 = function (v) { return String(v || '—').replace(/-MC$/i, ''); }; X.rows.forEach(function (r) { st[cs0(r.styleNo)] = (st[cs0(r.styleNo)] || 0) + num(r.pieces); }); var beds = uniq(X.rows.map(function (r) { return day(r.date) + r.lineNo; })).length, yd = sum(X.rows, function (r) { return r.totalYds; });
      var head = '裁 ' + N(Object.keys(st).length) + ' 款・' + N(q) + ' 件・' + N(beds) + ' 床' + cmp(q, sum(X.prev, function (r) { return r.pieces; }));
      L.push('款：' + topN(st, 4).map(function (x) { return x[0] + ' ' + N(x[1]); }).join('、') + (Object.keys(st).length > 4 ? '…' : ''));
      var ds = det.rows.filter(function (r) { return num(r.qty) > 0; }), crew = {}; ds.forEach(function (r) { String(r.cutter || '').split(/[\s,，、\/]+/).forEach(function (e) { if (/^\d{2,6}$/.test(e)) crew[e] = 1; }); }); var pl = sum(ds, function (r) { return r.planYds; }), ac = sum(ds, function (r) { return r.actYds; }), mk = ds.filter(function (r) { return num(r.markerEff) > 0; }); var me = mk.length ? sum(mk, function (r) { return num(r.markerEff) * num(r.qty); }) / sum(mk, function (r) { return r.qty; }) * 100 : null;
      L.push('用布 ' + N(ac || yd) + ' 碼' + (pl && ac ? '（' + (ac >= pl ? '比預計多 ' : '比預計少 ') + P1(Math.abs(ac - pl) / pl * 100) + '）' : '') + (me ? '・馬克利用率 ' + P1(me) : '') + (Object.keys(crew).length ? '・刀手 ' + Object.keys(crew).length + ' 人' : ''));
      var cs = D.custstats || {}; if (cs.overall && cs.overall.cuttingWip) L.push('已裁未車 ' + N(cs.overall.cuttingWip) + ' 件（客戶統計 ' + md(cs.snapshotDate) + '）');
      var np = (D.cuttingplan || []).filter(function (r) { return day(r.date) > X.date && num(r.planQty) > 0; }); if (np.length) { var nd = np.map(function (r) { return day(r.date); }).sort()[0], nr = np.filter(function (r) { return day(r.date) === nd; }); L.push('接著裁（' + md(nd) + ' 計劃）：' + N(uniq(nr.map(function (r) { return key(r.style); })).length) + ' 款 ' + N(sum(nr, function (r) { return r.planQty; })) + ' 件'); }
      if (pl && ac && ac > pl * 1.03) T.push(['裁剪', '用布比預計多 ' + P1((ac - pl) / pl * 100) + '，查拉布損耗']);
      put('cut', { date: X.date, head: head, lines: L, todo: T, empty: W && !X.rows.length }); })();

    /* ── IE／SMV ── */
    (function () { var ie = D.ie || {}, seen = {}, U = []; (ie.updates || []).filter(function (r) { return r && !r.deleted && r.style; }).forEach(function (r) { var d = day(r.testDate) || day(r.effectiveDate), k = key(r.style) + '|' + d, x = seen[k]; if (!x) { seen[k] = r; U.push(k); } else if (String(r.approval) === 'approved' && String(x.approval) !== 'approved' || (!x.detailId && r.detailId && String(r.approval) === String(x.approval))) seen[k] = r; });
      U = U.map(function (k) { return seen[k]; }); var X = pick(U, function (r) { return day(r.testDate) || day(r.effectiveDate); }), L = [], T = []; if (!X.date) { put('ie', {}); return; }
      /* 週報裡同一款會在待核、核可各出現一次 → 一款算一次，核可優先 */
      var by = {}; X.rows.forEach(function (r) { var k = key(r.style), x = by[k]; if (!x || (x.approval !== 'approved' && r.approval === 'approved')) by[k] = r; }); var R = Object.keys(by).map(function (k) { return by[k]; }), ap = R.filter(function (r) { return r.approval === 'approved'; }), nw = R.filter(function (r) { return r.styleType === 'new'; });
      var up = [], dn = [], same = 0; R.forEach(function (r) { var a = num(r.previousSmv), b = num(r.currentSmv); if (!(a > 0 && b > 0)) return; var p = (b - a) / a * 100; if (Math.abs(p) < 1) same++; else (p > 0 ? up : dn).push([r.style, a, b, p]); });
      var head = '進 ' + N(R.length) + ' 款' + (nw.length ? '（新款 ' + nw.length + '）' : '') + '・已核 ' + N(ap.length) + '・待核 ' + N(R.length - ap.length);
      var show = function (a) { return a.sort(function (x, y) { return Math.abs(y[3]) - Math.abs(x[3]); }).slice(0, 3).map(function (x) { return x[0] + ' ' + S2(x[1]) + '→' + S2(x[2]); }).join('、'); };
      L.push('跟舊 SMV 比：相同 ' + same + '・變高 ' + up.length + '・變低 ' + dn.length); if (up.length) L.push('變高：' + show(up)); if (dn.length) L.push('變低：' + show(dn));
      /* 現在車上的款：IE 核可的 SMV 跟車縫日報用的比 */
      var off = {}; U.slice().sort(function (a, b) { return (day(a.testDate) || '') < (day(b.testDate) || '') ? -1 : 1; }).forEach(function (r) { if (r.approval === 'approved' && num(r.currentSmv) > 0) off[key(r.style)] = num(r.currentSmv); }); (ie.styles || []).forEach(function (r) { var k = key(r.style); if (!off[k] && r.approval === 'approved' && num(r.currentSmv) > 0) off[k] = num(r.currentSmv); });
      var ks = Object.keys(nowSty), eq = 0, ded = 0, df = [], no = []; ks.forEach(function (k) { var o1 = off[k], s1 = nowSty[k].smv; if (!o1) no.push(nowSty[k].s); else if (!s1 || Math.abs(s1 - o1) / o1 < 0.02) eq++; else if (s1 < o1 && (o1 - s1) / o1 <= 0.105) ded++; else df.push([nowSty[k].s, s1, o1, (s1 - o1) / o1 * 100]); });
      if (ks.length) { L.push('現在車上 ' + ks.length + ' 款（' + md(nowDay) + '）：IE 有核可 ' + (eq + ded + df.length) + '，日報 SMV 一樣 ' + eq + '・扣 10% 內 ' + ded + '・差太多 ' + df.length + (no.length ? '；IE 還沒有 ' + no.length + '（' + list(no, 4) + '）' : '')); if (df.length) L.push('差太多：' + df.sort(function (x, y) { return Math.abs(y[3]) - Math.abs(x[3]); }).slice(0, 3).map(function (x) { return x[0] + ' 日報 ' + S2(x[1]) + '／IE ' + S2(x[2]); }).join('、')); if (df.length) T.push(['IE', df.slice(0, 3).map(function (x) { return x[0]; }).join('、') + ' 日報 SMV 跟核可的差超過 10%，要對']); if (no.length) T.push(['IE', list(no, 4) + ' 正在車但沒有核可 SMV']); }
      var od = opsDiff(ie.ops, R); od.slice(0, W ? 4 : 2).forEach(function (t) { L.push(t); });
      put('ie', { date: X.date, head: head, lines: L, todo: T, empty: W && !X.rows.length }); })();

    /* ── 樣品 ── */
    (function () { var A0 = (D.sample || []).filter(function (r) { return r && !r.deleted && r.workflow !== 'spec'; }), X = pick(A0, function (r) { return r.date; }), L = []; if (!X.date) { put('smp', {}); return; }
      var s = X.rows.filter(function (r) { return r.workflow !== 'support'; }), p = X.rows.filter(function (r) { return r.workflow === 'support'; }), q = function (a) { return sum(a, function (r) { return num(r.completedQty) || num(r.qty); }); };
      var head = '打樣 ' + N(s.length) + ' 筆' + (q(s) ? '・' + N(q(s)) + ' 件' : '') + '・幫車縫 ' + N(p.length) + ' 筆' + (q(p) ? '・' + N(q(p)) + ' 件' : ''); if (X.rows.length) L.push('款：' + list(uniq(X.rows.map(function (r) { return r.style; })), 5));
      var doing = A0.filter(function (r) { return r.status === 'doing' && day(r.date) >= add(today, -60); }); if (doing.length) L.push('還在做 ' + doing.length + ' 筆：' + list(uniq(doing.map(function (r) { return r.style; })), 4)); put('smp', { date: X.date, head: head, lines: L, empty: W && !X.rows.length }); })();

    /* ── 車縫 ── */
    (function () { var X = SW, L = [], T = []; if (!X.date) { put('sew', {}); return; } var st = {}, po = {}; eachStyle(X.rows, function (s, q, r, v, p) { st[key(s)] = (st[key(s)] || 0) + q; if (p) po[String(p)] = 1; });
      var e = sg.eff, days = X.days.length, head = N(Object.keys(st).length) + ' 款・' + N(sg.lineCount) + ' 組・' + (Object.keys(po).length ? N(Object.keys(po).length) + ' 張 PO・' : '') + N(sg.pieces) + ' 件' + cmp(sg.pieces, sgp.pieces);
      L.push((W ? '平均每天 ' + N(days ? sg.pieces / days : 0) + ' 件（' + days + ' 天）・' : '') + N(sg.manpower) + ' 人・每組平均 ' + N(sg.lineCount ? sg.manpower / sg.lineCount : 0) + ' 人・效率 ' + light(e, 35, 25) + P1(e) + (sgp.eff != null ? '（' + (W ? '上週' : md(X.prev[0] && day(X.prev[0].date))) + ' ' + P1(sgp.eff) + '）' : ''));
      var bl = sg.byLine.slice().sort(function (a, b) { return lno(ln(a.line)) - lno(ln(b.line)); }); L.push(bl.map(function (z) { return light(z.eff, 30, 25) + ln(z.line) + ' ' + (z.eff == null ? '—' : Math.round(z.eff)); }).join('　'));
      var fl = {}, rm = []; (D.sewing || []).filter(function (r) { var d = day(r.date); return (W ? d >= A && d <= B : d === X.date) && r.remark; }).forEach(function (r) { var t = String(r.remark).replace(/\s+/g, ' ').trim(); if (t && !fl[ln(r.lineNo) + t.slice(0, 12)]) { fl[ln(r.lineNo) + t.slice(0, 12)] = 1; rm.push(ln(r.lineNo) + ' ' + t.slice(0, 46)); } }); if (rm.length) L.push('現場寫：' + rm.slice(0, 2).join('；'));
      var low = bl.filter(function (z) { return z.eff != null && z.eff < 25; }); if (low.length) T.push(['車縫', low.map(function (z) { return ln(z.line) + ' ' + Math.round(z.eff) + '%'; }).join('、') + ' 偏低，看是換款、缺料還是人手']);
      if (W) { var miss = []; for (var d = A; d <= B && d < today; d = add(d, 1)) if (isWork(d) && X.days.indexOf(d) < 0 && !(DR().FULL_STOP || {})[d]) miss.push(md(d)); if (miss.length) { L.push('⏳ ' + miss.join('、') + ' 日報還沒收到'); F.missing = miss; } }
      put('sew', { date: X.date, days: days, head: head, lines: L, todo: T, empty: W && !X.rows.length, tone: e == null ? '' : e >= 35 ? 'G' : e >= 25 ? 'A' : 'R' }); })();

    /* ── QC ── */
    (function () { var X = pick((D.qc && D.qc.records || []).filter(function (r) { return !r.deleted && r.reportKind !== 'weekly'; }), function (r) { return r.date; }), L = [], T = []; if (!X.date) { put('qc', {}); return; } var q = DR().helpers.qcAgg(X.rows), p = DR().helpers.qcAgg(X.prev);
      var head = '驗 ' + N(q.inspected) + ' 件・退修 ' + N(q.rejected) + '・退修率 ' + (q.rate == null ? '⚪' : q.rate <= 5 ? '🟢' : q.rate <= 10 ? '🟡' : '🔴') + P1(q.rate) + (p.rate != null ? '（' + (W ? '上週' : '前一天') + ' ' + P1(p.rate) + '）' : '');
      if (q.top && q.top.length) L.push('前三名：' + q.top.slice(0, 3).map(function (x) { return x.name + ' ' + N(x.qty); }).join('、')); if (q.worstLines && q.worstLines.length) L.push('偏高的組：' + q.worstLines.slice(0, 3).map(function (x) { return ln(x.line) + ' ' + P1(x.rate); }).join('、'));
      var bad = (q.byLine || []).filter(function (x) { return x.rate > 6 && x.inspected > 50; }); if (bad.length) T.push(['QC', bad.slice(0, 3).map(function (x) { return ln(x.line) + ' ' + P1(x.rate); }).join('、') + ' 退修超過 6%，查主要缺點']); put('qc', { date: X.date, head: head, lines: L, todo: T, empty: W && !X.rows.length }); })();

    /* ── 機修 ── */
    (function () { var X = pick((D.needle || []).filter(function (r) { return !r.deleted; }), function (r) { return r.date; }), Y = pick((D.part || []).filter(function (r) { return !r.deleted; }), function (r) { return r.date; }), L = []; var d = X.date > Y.date ? X.date : Y.date; if (!d) { put('mnt', {}); return; }
      var q = sum(X.rows, function (r) { return r.qty; }), bad = sum(X.rows.filter(function (r) { return r.reasonClass !== 'changeover'; }), function (r) { return r.qty; }), head = '換針 ' + N(q) + ' 支（斷針損壞 ' + N(bad) + '）・換零件 ' + N(sum(W || Y.date === d ? Y.rows : [], function (r) { return r.qty; })) + ' 個';
      var l = {}; X.rows.forEach(function (r) { if (r.line) l[ln(r.line)] = (l[ln(r.line)] || 0) + num(r.qty); }); if (Object.keys(l).length) L.push('換針最多：' + topN(l, 3).map(function (x) { return x[0] + ' ' + N(x[1]); }).join('、')); if (!W && Y.date && Y.date !== d) L.push('零件最後一次 ' + md(Y.date)); put('mnt', { date: d, head: head, lines: L, empty: W && !X.rows.length && !Y.rows.length }); })();

    /* ── 包裝／成品倉 ── */
    (function () { var X = pick(D.packing, function (r) { return r.date; }), G = E('fgin'), L = []; var d = X.date > G.date ? X.date : G.date; if (!d) { put('fg', {}); return; } var q = sum(X.rows, function (r) { return r.qty; }), c = sum(X.rows, function (r) { return r.ctns; });
      var head = '裝箱 ' + N(c) + ' 箱・' + N(q) + ' 件・' + N(uniq(X.rows.map(function (r) { return key(r.style); })).length) + ' 款' + cmp(q, sum(X.prev, function (r) { return r.qty; })); if (G.date) L.push('成品入庫' + (W ? '' : '（' + md(G.date) + '）') + ' ' + N(pcs(G.rows)) + ' 件' + (custTxt(G.rows) ? '：' + custTxt(G.rows) : '')); put('fg', { date: X.date || d, head: head, lines: L, empty: W && !X.rows.length && !G.rows.length }); })();

    /* ── 出貨 ── */
    (function () { var X = E('ship'), L = []; var head = X.rows.length ? '出 ' + N(pcs(X.rows)) + ' 件・' + N(sum(X.rows, function (r) { return r.docs; })) + ' 張出貨單' : '這週 ERP 沒有出貨'; if (X.rows.length) L.push('客戶：' + custTxt(X.rows));
      var mo = (W ? B : anchor).slice(0, 7), M = erp.filter(function (r) { return r.k === 'ship' && r.date.slice(0, 7) === mo && r.date <= (W ? B : anchor); }); if (M.length) L.push(Number(mo.slice(5)) + ' 月共出 ' + N(pcs(M)) + ' 件');
      var nx = (D.monthship || []).filter(function (r) { var d = day(r.date); var b0 = W ? (B > today ? B : today) : anchor; return d > b0 && d <= add(b0, 21) && !/SHIPPED|DONE/i.test(String(r.status)); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }); if (nx.length) L.push('接下來：' + nx.slice(0, 3).map(function (r) { return md(r.date) + ' ' + String(r.customer || '').slice(0, 14) + ' ' + (r.size ? r.size + '呎 ' : '') + (num(r.cartons) ? N(r.cartons) + ' 箱' : ''); }).join('、'));
      put('ship', { date: X.date, head: head, lines: L, state: X.date || nx.length ? 'ok' : 'none' }); })();

    /* ── 上下櫃（進出口） ── */
    (function () { var X = pick((D.cont || []).filter(function (r) { return !r.deleted; }), function (r) { return r.date; }), L = []; if (!X.date) { put('cont', {}); return; } var i = X.rows.filter(function (r) { return r.io === 'in'; }), ot = X.rows.filter(function (r) { return r.io !== 'in'; }), who = {}; var mins = 0, mn = 0;
      X.rows.forEach(function (r) { String(r.crew || '').split(/[\s,，、;]+/).forEach(function (e) { if (e) who[e] = (who[e] || 0) + 1; }); var t = function (v) { var m = String(v || '').match(/(\d+):(\d+)/); return m ? +m[1] * 60 + +m[2] : null; }, a = t(r.from), b = t(r.to); if (a != null && b > a) { mins += b - a; mn++; } });
      var head = !X.rows.length ? '這週沒有櫃子進出的紀錄' : '進櫃 ' + i.length + '・出櫃 ' + ot.length + '・搬貨 ' + Object.keys(who).length + ' 人' + (mn ? '・平均 ' + S2(mins / mn / 60) + ' 小時一櫃' : ''); X.rows.slice(0, 3).forEach(function (r) { L.push((r.io === 'in' ? '進 ' : '出 ') + (W ? md(r.date) + ' ' : '') + r.no + (r.size ? ' ' + r.size + '呎' : '') + (r.from ? ' ' + r.from + '–' + r.to : '') + (r.cargo ? '・' + String(r.cargo).slice(0, 40) : '')); }); var ids = topN(who, 12).map(function (x) { return x[0] + (x[1] > 1 ? '×' + x[1] : ''); }); if (ids.length) L.push('人員工號：' + ids.join('、')); put('cont', { date: X.date, head: head, lines: L, empty: W && !X.rows.length, state: W && !X.rows.length ? 'quiet' : 'ok' }); })();

    /* 結論：車縫＋最該處理的 */
    var todo = []; F.depts.forEach(function (d) { if (d.state !== 'late' && d.state !== 'none') d.todo.forEach(function (t) { todo.push(t); }); }); F.todo = todo.slice(0, W ? 7 : 5); F.late = F.depts.filter(function (d) { return d.state === 'late' || d.state === 'none'; }).map(function (d) { return { zh: d.zh, date: d.date, none: d.state === 'none' }; });
    var sd = F.depts.filter(function (d) { return d.key === 'sew'; })[0]; F.sew = { pieces: sg.pieces, eff: sg.eff, lines: sg.lineCount, mp: sg.manpower, tone: sd && sd.tone, date: SW.date };
    return F; }

  /* 工序比對：這次進來的款，有工序明細的 → 先跟同一款上一份 OBD 比；沒有舊的，跟工序最像的款比 */
  function opsDiff(ops, R) { ops = (ops || []).filter(function (x) { return x && !x.deleted && x.detailId && num(x.smv) > 0; }); if (!ops.length) return []; var nk = function (x) { return String(x.description || x.descriptionZh || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ').trim(); };
    var by = {}; ops.forEach(function (x) { var z = by[x.detailId] || (by[x.detailId] = { id: x.detailId, style: x.style, m: {}, n: 0 }); var k = nk(x); if (!k) return; z.m[k] = { v: (z.m[k] ? z.m[k].v : 0) + num(x.smv), zh: x.descriptionZh || x.description }; z.n++; }); var ids = Object.keys(by), out = [];
    R.forEach(function (r) { var a = by[r.detailId]; if (!a || a.n < 4) return; var ka = Object.keys(a.m), best = null; ids.forEach(function (id) { if (id === r.detailId) return; var b = by[id]; if (b.n < 4) return; var same = ka.filter(function (k) { return b.m[k]; }).length, sm = key(b.style) === key(a.style); if (same < 4) return; var sc = same / Math.max(ka.length, Object.keys(b.m).length) + (sm ? 1 : 0); if (!best || sc > best.sc) best = { b: b, sc: sc, same: same, sm: sm }; }); if (!best || best.sc < 0.35) return;
      var df = [], eq = 0; ka.forEach(function (k) { var x = best.b.m[k]; if (!x) return; var d = a.m[k].v - x.v; if (Math.abs(d) / Math.max(x.v, 0.05) < 0.03) eq++; else df.push([a.m[k].zh, x.v, a.m[k].v, Math.abs(d)]); }); var add1 = ka.length - eq - df.length, less = Object.keys(best.b.m).length - eq - df.length; df.sort(function (x, y) { return y[3] - x[3]; });
      out.push([best.sm ? 1 : 0, df.length, '工序 ' + r.style + ' 跟' + (best.sm ? '上一版' : ' ' + best.b.style) + '比：相同 ' + eq + '・SMV 不同 ' + df.length + (add1 ? '・多 ' + add1 + ' 道' : '') + (less ? '・少 ' + less + ' 道' : '') + (df.length ? '（' + df.slice(0, 2).map(function (x) { return String(x[0]).slice(0, 14) + ' ' + S2(x[1]) + '→' + S2(x[2]); }).join('、') + '）' : '')]); });
    return out.sort(function (x, y) { return y[0] - x[0] || y[1] - x[1]; }).map(function (x) { return x[2]; }); }

  var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  function title(f) { return f.period === 'week' ? '🏭 生產各部門週報　' + md(f.start) + '–' + md(f.end) : '🏭 生產各部門日報　' + md(f.anchor) + '（' + dow(f.anchor) + '）'; }
  function text(f) { var W = f.period === 'week', o = ['<b>' + title(f) + '</b>'], s = f.sew || {}; if (s.pieces) o.push((s.tone === 'G' ? '🟢' : s.tone === 'R' ? '🔴' : '🟡') + ' 車縫 ' + N(s.pieces) + ' 件・效率 ' + P1(s.eff) + '・' + N(s.lines) + ' 組 ' + N(s.mp) + ' 人' + (W ? '' : '（' + md(s.date) + '）'));
    o.push('━━━━━━━━━━'); f.depts.forEach(function (d) { if (d.state === 'none' || d.state === 'late') return; o.push(d.icon + ' <b>' + d.zh + '</b>' + (!W && d.date ? ' ' + md(d.date) : '') + '　' + esc(d.head)); d.lines.forEach(function (l) { o.push('　' + esc(l)); }); });
    if (f.todo.length) { o.push('━━━━━━━━━━'); o.push('⚠️ <b>要處理</b>'); f.todo.forEach(function (t, i) { o.push((i + 1) + '. ' + esc(t[0]) + '：' + esc(t[1])); }); }
    if (f.late.length) o.push('⏳ 還沒收到' + (W ? '這週的' : '新') + '資料：' + f.late.map(function (x) { return x.zh + (x.none ? '（沒有資料）' : '（只到 ' + md(x.date) + '）'); }).join('、')); return o.join('\n'); }
  /* 超過 Telegram 一則上限就在部門之間分成兩則 */
  function chunks(f, max) { max = max || 3800; var t = text(f); if (t.length <= max) return [t]; var L = t.split('\n'), out = [''], n = 0; L.forEach(function (l) { var b = /^(?!　)/.test(l); if (b && out[n].length + l.length > max * 0.9 || out[n].length + l.length + 1 > max) { out.push(''); n++; } out[n] += (out[n] ? '\n' : '') + l; }); return out; }
  function html(f) { var col = { ok: '#2E7D32', late: '#F9A825', none: '#94a3b8', quiet: '#94a3b8' }, W = f.period === 'week'; var h = '<div style="font-weight:700;font-size:15px;margin-bottom:8px">' + esc(title(f)) + '</div>'; if (f.todo.length) h += '<div style="border-left:4px solid #C62828;padding:6px 10px;margin-bottom:10px"><b>⚠️ 要處理</b>' + f.todo.map(function (t, i) { return '<div style="font-size:13px;margin-top:3px">' + (i + 1) + '. <b>' + esc(t[0]) + '</b>　' + esc(t[1]) + '</div>'; }).join('') + '</div>';
    h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:10px">' + f.depts.map(function (d) { var late = d.state === 'late' || d.state === 'none'; return '<a href="' + d.page + '" style="display:block;text-decoration:none;color:inherit;border:1px solid rgba(100,116,139,.35);border-top:4px solid ' + col[d.state] + ';border-radius:10px;padding:10px 12px"><div style="display:flex;justify-content:space-between;gap:8px"><b>' + d.icon + ' ' + d.zh + '</b><span style="font-size:12px;opacity:.75">' + (late ? '⏳ ' + (d.date ? '只到 ' + md(d.date) : '沒有資料') : W ? '' : md(d.date)) + ' ›</span></div><div style="font-weight:600;font-size:13.5px;margin:5px 0">' + esc(d.head) + '</div>' + d.lines.map(function (l) { return '<div style="font-size:12.5px;line-height:1.55;opacity:.9">' + esc(l) + '</div>'; }).join('') + '</a>'; }).join('') + '</div>'; return h; }
  /* 要讀哪些雲端分區：名稱 → [工具, 分區名稱規則]。瀏覽器與 Apps Script 共用 */
  function spec(o) { var W = o.period === 'week', a = o.anchor, m = uniq([a, add(a, -14), add(a, -35), add(a, 14), o.today].map(function (d) { return d.slice(0, 7); })), M = '(?:' + m.join('|') + ')', Y = '(?:' + uniq(m.map(function (x) { return x.slice(0, 4); })).join('|') + ')'; var mm = new RegExp('^m:' + M + '$');
    return { sewing: ['sewing', mm], cutting: ['cutting', mm], cutdetail: ['cutdetail', mm], cuttingplan: ['cuttingplan', mm], qc: ['qc', mm], packing: ['packing', mm], prodplan: ['prodplan', mm], monthship: ['monthship', mm], erp: ['erpdaily', mm], eta: ['fabriceta', /^m:/], needle: ['spareparts', new RegExp('maint_needle_' + M)], part: ['spareparts', new RegExp('maint_part_' + M)], ieUpdates: ['smv', /ie_updates_/], ieStyles: ['smv', /ie_styles_/], ieOps: ['smv', /ie_operations_/], sample: ['sample', new RegExp('sample_' + Y)], people: ['people', new RegExp('people_' + Y)] }; }
  function shape(raw, csMeta) { var u = function (a) { return (a || []).map(function (r) { return r && r._vrtValue || r; }); }, cs = csMeta || {};
    return { sewing: u(raw.sewing), cutting: u(raw.cutting), cutdetail: u(raw.cutdetail), cuttingplan: u(raw.cuttingplan), qc: { records: u(raw.qc) }, packing: u(raw.packing), prodplan: u(raw.prodplan), monthship: u(raw.monthship), erp: u(raw.erp), eta: u(raw.eta), needle: u(raw.needle), part: u(raw.part), ie: { updates: u(raw.ieUpdates), styles: u(raw.ieStyles), ops: u(raw.ieOps) }, sample: u(raw.sample), cont: u(raw.people).filter(function (r) { return r.kind === 'cont'; }), custstats: { overall: cs.overall || {}, snapshotDate: cs.snapshotDate || '' } }; }
  /* 瀏覽器：直接讀雲端算一份（不存、不發） */
  async function load(url, o) { var jq = async function (q) { var r = await fetch(url + q + '&t=' + Date.now(), { redirect: 'follow', cache: 'no-store' }), j = await r.json(); return j.data || j; }, sp = spec(o), mf = {}, raw = {}, bad = [];
    await Promise.all(uniq(Object.keys(sp).map(function (k) { return sp[k][0]; }).concat('custstats')).map(async function (t) { try { mf[t] = await jq('?action=smartManifest&tool=' + t); } catch (e) { bad.push(t); } }));
    await Promise.all(Object.keys(sp).map(async function (k) { var t = sp[k][0], H = mf[t] && mf[t].hashes || {}, out = []; await Promise.all(Object.keys(H).filter(function (b) { return sp[k][1].test(b); }).map(async function (b) { try { var x = await jq('?action=smartBucket&tool=' + t + '&bucket=' + encodeURIComponent(b) + '&hash=' + encodeURIComponent(H[b])); out = out.concat(x.records || x.rows || []); } catch (e) { bad.push(k); } })); raw[k] = out; }));
    var D = shape(raw, mf.custstats && mf.custstats.meta && mf.custstats.meta.summaryData); D.bad = uniq(bad); return D; }
  g.VRTDept = { spec: spec, shape: shape, load: load, version: '1.0.0', DEPTS: DEPTS, facts: facts, text: text, chunks: chunks, html: html, opsDiff: opsDiff };
})(typeof window !== 'undefined' ? window : globalThis);
/* ═══ GAS 檔 v451_dept_report（2027-01-02）＝ vrt-dept-report-v1.js ＋ 這一段 ═══
   Paul 1/2：管理那邊都有私信了，差生產部。→ 一天一則「生產各部門日報」、一週一則「生產各部門週報」，只私訊 Paul，不進群組。
   網頁同一份：生產總覽 → 📰 生產日報 → 「🏭 各部門日報／週報」（daily_report_dept-<日期或週>.json，清單 daily_report_deptindex.json）。
   - deptReportTrigger：每天 15:30–16:00 之間跑一次；假日不跑；跟上次一樣沒有新資料就不發。
   - 週報：上一週車縫日報齊了（週一）就發，最晚週二發，缺的寫出來。
   - 放在專案最後；不動 pollTelegram、群組報告、Token。收訊人：指令碼屬性 DR_PRIVATE_CHAT_ID（installDeptReportTrigger 會寫）。 */
function deptChat_(){ return String(rsProps_().getProperty('DR_PRIVATE_CHAT_ID')||'').trim(); }
function deptLoad_(o){ var sp=VRTDept.spec(o), raw={}, mf={}, bad=[]; Object.keys(sp).forEach(function(k){ var t=sp[k][0], out=[]; try{ if(!(t in mf))mf[t]=(t in RA_MF_)?RA_MF_[t]:(RA_MF_[t]=readSmartManifest_(t)); var m=mf[t]; if(m)Object.keys(m.buckets||{}).filter(function(b){ return sp[k][1].test(b); }).forEach(function(b){ var n=smartBucketName_(t,m.buckets[b].source,b); if(!(n in RA_BK_)){ var r=loadFromDrive(n); if(!r)bad.push(k); RA_BK_[n]=r||'[]'; } JSON.parse(RA_BK_[n]).forEach(function(x){ out.push(x); }); }); }catch(e){ bad.push(k+':'+(e&&e.message||e)); } raw[k]=out; });
  var cs=null; try{ cs=readSmartManifest_('custstats'); }catch(e){} var D=VRTDept.shape(raw,cs&&cs.meta&&cs.meta.summaryData); D.bad=bad; return D; }
function deptBuild_(period,anchor){ var o={period:period,anchor:anchor,today:todayYmd_()}, D=deptLoad_(o), f=VRTDept.facts(D,o), k=period==='week'?DR.helpers.isoWeekKey(anchor):anchor; return {key:k,period:period,facts:f,text:VRTDept.text(f),bad:D.bad,generatedAt:new Date().toISOString(),version:VRTDept.version}; }
function deptSave_(rep){ saveToDrive(DR_FILE_('dept-'+rep.key),JSON.stringify(rep)); var raw=loadFromDrive('daily_report_deptindex.json'), ix={keys:[]}; try{ ix=raw?JSON.parse(raw):ix; }catch(e){} if(ix.keys.indexOf(rep.key)<0)ix.keys.push(rep.key); ix.keys=ix.keys.sort().slice(-400); ix.updatedAt=rep.generatedAt; saveToDrive('daily_report_deptindex.json',JSON.stringify(ix)); return rep; }
function deptSig_(f){ return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5,JSON.stringify(f.depts.filter(function(d){ return d.key!=='plan'&&d.key!=='ship'; }).map(function(d){ return [d.key,d.date,d.head]; })),Utilities.Charset.UTF_8)).slice(0,12); }
function deptSend_(rep){ var c=deptChat_(); if(!c)throw new Error('DR_PRIVATE_CHAT_ID not set'); var P=VRTDept.chunks(rep.facts), kb={inline_keyboard:[[{text:'🏭 看各部門完整報告',url:PROD_SITE_+'production_v4.html#dept'+(rep.period==='week'?'week':'')+'='+rep.key}]]}; var r=null; P.forEach(function(t,i){ r=tgSendHtml_(c,t,i===P.length-1?kb:undefined); }); rep.sentAt=new Date().toISOString(); return r; }
function deptReportTrigger(){ var today=todayYmd_(), P=rsProps_(), out=[]; if(!DR.isWorkday(today))return 'holiday';
  try{ var d=deptBuild_('day',today), s=deptSig_(d.facts); if(P.getProperty('DEPT_SIG')!==s){ deptSend_(d); P.setProperty('DEPT_SIG',s); out.push('day sent'); }else out.push('day: no new data'); deptSave_(d); }catch(e){ out.push('day error '+(e&&e.message||e)); }
  try{ var u=Number(Utilities.formatDate(new Date(),CFG.TZ,'u')), a=DR.helpers.addDays(today,-7), wk=DR.helpers.isoWeekKey(a); if(P.getProperty('DEPT_WK')!==wk){ var w=deptBuild_('week',a); if(u>=2||!(w.facts.missing||[]).length){ deptSend_(w); P.setProperty('DEPT_WK',wk); out.push('week '+wk+' sent'); }else out.push('week waits for '+w.facts.missing.join(',')); deptSave_(w); } }catch(e){ out.push('week error '+(e&&e.message||e)); }
  console.log(out.join(' · ')); return out.join(' · '); }
function installDeptReportTrigger(){ var id='__PAUL_CHAT__'; if(/^\d+$/.test(id))rsProps_().setProperty('DR_PRIVATE_CHAT_ID',id); var has=ScriptApp.getProjectTriggers().some(function(t){ return t.getHandlerFunction()==='deptReportTrigger'; }); if(!has)ScriptApp.newTrigger('deptReportTrigger').timeBased().atHour(15).nearMinute(45).everyDays(1).inTimezone(CFG.TZ).create(); var a=tgApi_('sendChatAction',{chat_id:deptChat_(),action:'typing'}); var r={trigger:has?'exists':'created 15:45 daily',canMessage:JSON.stringify(a).slice(0,200)}; console.log(JSON.stringify(r)); return r; }
/* 不發訊息：把今天和上週的報告算好存雲端，網頁就看得到 */
function rebuildDeptNoSend(){ var t=todayYmd_(), t0=Date.now(), d=deptSave_(deptBuild_('day',t)), w=deptSave_(deptBuild_('week',DR.helpers.addDays(t,-7))); console.log(d.text); console.log(w.text); console.log('bad',JSON.stringify(d.bad),JSON.stringify(w.bad),'sec',Math.round((Date.now()-t0)/1000)); }
/* 發一次給 Paul 看（只私訊） */
function sendDeptNowToPaul(){ var t=todayYmd_(), d=deptBuild_('day',t), w=deptBuild_('week',DR.helpers.addDays(t,-7)); deptSend_(d); deptSend_(w); rsProps_().setProperty('DEPT_SIG',deptSig_(d.facts)); deptSave_(d); deptSave_(w); console.log('sent'); }
