/* ═══ GAS 檔 v445_aps_block（2027-01-01，build_report_pack.py 產生）＝ vrt-aps-v1.js 1.3 ＋ vrt-fabric-eta-v1.js 1.0 ＋ 日週報後面那一則「AI 排單比對」。關掉：指令碼屬性 APS_REPORT=0 ═══ */
/* VRT AI 排單比對 v1（2026-11-21）
   三方比對：🤖 AI 預排 ／ 📋 實際排單（Production Plan）／ 🧵 實際生產（車縫日報）
   相合度＝同一天（或同一期間）、同一組、同一款的件數重疊：Σmin(甲,乙) ÷ max(Σ甲,Σ乙)。
   純邏輯（build／range／text）不碰 DOM，瀏覽器與 GAS 都能跑；render 只在瀏覽器用。
   AI 預排只用「那一週週一以前」看得到的資料：前 5 週各組標準工時產能、各組最近做的款、排單表上的訂單與剩餘量、交期。 */
(function (g) {
  'use strict';
  var K = function (s) { return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  var num = function (v) { v = Number(v); return isFinite(v) ? v : 0; };
  var HOL = { '2026-11-09': 1, '2026-11-23': 1, '2026-11-24': 1, '2026-11-25': 1, '2027-01-01': 1, '2027-01-02': 1, '2027-01-09': 1 };   /* 12/29 和平日調到 1/2、1/7 勝利日調到 1/9 */
  /* 停工（依 11/18「12 月停工申請與生產安排」）：哪幾組、哪幾天不排。之後有新的停工在這裡加一行。 */
  var SHUT = [{ a: '2026-12-01', b: '2026-12-05', lines: ['L2', 'L5', 'L6', 'L9', 'L10'] }, { a: '2026-12-14', b: '2026-12-19', lines: ['L1', 'L3', 'L4', 'L7', 'L8'] }];
  /* v1.3（2027-01-01）款號對齊：排單寫「款號＋色碼」（RES1200BK、1450WHTMH、0882GWHT），車縫日報只寫款號（RES1200、1450MH、0882G）。
     兩邊都去掉色碼再比；布別字母（G/S/K/B）、袖型和尺寸字尾（MH/SP/SH44…）、前綴（HA/O/A）是不同款，保留不動。 */
  var COLR = '(?:WHITE|BLACK|ORANGE|NAVY|GREY|BLAK|WHT|BLK|NVY|NBL|WBL|LBL|CBL|RBL|RED|TAN|LGY|MGY|DGY|GRY|LNV|JGR|MRN|KHA|GLD|SGN|FGN|HGN|SWD|TEL|BRN|PNK|ORG)';
  var RX_TAIL = new RegExp('^(.*\\d.*?)' + COLR + '(MHSP|MHS|MH|SP|SH\\d*|HS\\d*|S|VR|SM|MD|LG|XL|[2-6]XL)?$');
  function canon(k) {
    k = K(k); if (!k) return ''; if (/^TO52/.test(k)) k = 'T052' + k.slice(4);
    var m = k.match(/^(RES\d{4})[A-Z]{2}$/) || k.match(/^(LS\d{4})(?:WH|RD|TN|BK|NB|BL|GY)$/) || k.match(/^(T052S\d{3}R)(?:WH|BK|PE|IV)$/); if (m) return m[1];
    m = k.match(/^(\d{3})WPL$/) || k.match(/^WPL(\d{3})$/); if (m) return m[1];
    m = k.match(/^(3269S)WH$/); if (m) return m[1];
    m = k.match(RX_TAIL); if (m && m[1].length >= 3) { var suf = m[2] || ''; if (/^(VR|SM|MD|LG|XL|[2-6]XL)$/.test(suf)) suf = ''; return m[1] + suf; }
    return k; }
  /* v1.3 排單表備註就有料況：「物料齐全」＝可以排；「面料预计1月6日左右到」＝到布日（年份照開工日推） */
  function remarkMat(txt, ref) {
    txt = String(txt || ''); var out = { ready: /齐全|齊全|complete|all ready/i.test(txt), eta: '' }, y = Number(String(ref).slice(0, 4)), re = /(?:预计|預計|预計|arrive[sd]?\s*(?:around|on|about)?)\s*(?:(\d{1,2})\s*月\s*(\d{1,2})\s*日?|(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s*(\d{1,2}))/gi, m;
    while ((m = re.exec(txt))) { var mo = m[1] ? Number(m[1]) : 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[3].toLowerCase()) / 3 + 1, da = Number(m[2] || m[4]); if (!(mo >= 1 && mo <= 12 && da >= 1 && da <= 31)) continue; var best = '', bd = Infinity; [y - 1, y, y + 1].forEach(function (yy) { var d = yy + '-' + ('0' + mo).slice(-2) + '-' + ('0' + da).slice(-2), gap = Math.abs(new Date(d + 'T00:00:00Z') - new Date(ref + 'T00:00:00Z')); if (gap < bd) { bd = gap; best = d; } }); if (best && best > out.eta) out.eta = best; }
    return out; }
  function isShut(l, d) { for (var i = 0; i < SHUT.length; i++) { var x = SHUT[i]; if (d >= x.a && d <= x.b && x.lines.indexOf(l) >= 0) return true; } return false; }
  function addD(d, n) { var x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function dow(d) { return new Date(d + 'T00:00:00Z').getUTCDay(); }
  function monOf(d) { return addD(d, -((dow(d) + 6) % 7)); }
  function lineN(s) { var m = String(s || '').match(/(\d+)/); return m ? 'L' + Number(m[1]) : ''; }
  function median(a) { if (!a.length) return 0; a = a.slice().sort(function (x, y) { return x - y; }); var h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2; }
  function put(M, d, l, k, q) { if (!(q > 0)) return; var a = M[d] || (M[d] = {}), b = a[l] || (a[l] = {}); b[k] = (b[k] || 0) + q; }

  function build(data) {
    var today = data.today, rs = data.resolveSk, skc = {};
    var sk = function (raw) { var k = K(raw); if (!k) return ''; if (skc[k] != null) return skc[k]; var v = ''; try { v = rs ? K(rs(raw)) : ''; } catch (e) { v = ''; } return (skc[k] = canon(v || k)); };
    var FROM = data.from || '2026-06-01';
    // Colour codes are stripped by canon() on both sides; prefixes and fabric/sleeve suffixes stay, they are different styles.
    var aliasRaw={}, aliasWarnings=[], identities={}, dataIssues=[];
    /* ── 實績 ── */
    var act = {}, sewDays = {}, rows = [], lastSew = '', custOf = {}, smvOf = {}, observed={}, remarks=[], history=[], dueOf={};
    (data.sewing || []).forEach(function (r) {
      var d = String(r.date || '').slice(0, 10); if (d < FROM || d > today) return; var q = num(r.pieces), ln=lineN(r.lineNo||r.line), rawStyle=String(r.styleNo||r.style||''), st=sk(rawStyle); if(ln&&(q>0||num(r.workers)>0||num(r.attendedMinutes)>0||r.remark)){observed[d+'|'+ln]=true;if(d>lastSew)lastSew=d;if(r.remark)remarks.push({date:d,line:ln,style:st,text:String(r.remark)});}if(st){var ar=aliasRaw[st]||(aliasRaw[st]={});ar[rawStyle]=1;} if (!(q > 0)) return;
      var l = lineN(r.lineNo || r.line); if (!l){dataIssues.push({source:'actual',date:d,qty:q,reason:'缺組別，未納入相合度'});return;} var s = sk(r.styleNo || r.style); if (!s){dataIssues.push({source:'actual',date:d,qty:q,reason:'缺款號，未納入相合度'});return;}
      var sv = num(r.smv) || 0; put(act, d, l, s, q); sewDays[d] = 1; if (d > lastSew) lastSew = d;
      history.push({date:d,line:l,style:s,qty:q});rows.push({ d: d, l: l, s: s, po: K(r.po || r.selfKey), q: q, sm: q * (sv || 6), sec: /garment/i.test(r.section || '') ? 'G' : 'A' });
      if (sv > 0) smvOf[s] = sv;
    });
    rows.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
    var isWork = function (d) { if(typeof data.isWorkday==='function')return data.isWorkday(d);if(g.VRTDailyReport&&g.VRTDailyReport.isWorkday)return g.VRTDailyReport.isWorkday(d);return dow(d)!==0&&!HOL[d]; };
    var workIn = function (a, b) { var o = [], x = a, n = 0; while (x <= b && n++ < 400) { if (isWork(x)) o.push(x); x = addD(x, 1); } return o; };
    /* ── 實際排單 ── */
    var plan = {}, jobs = [], shipOf = {};
    (data.styles || []).forEach(function (s) { if (s && s.sk && s.shipDate) { var ck = canon(s.sk), sd = String(s.shipDate).slice(0, 10); if (!shipOf[ck] || sd < shipOf[ck]) shipOf[ck] = sd; } if (s && s.sk && s.customer) custOf[canon(s.sk)] = s.customer; });
    (data.plan || []).forEach(function (r) {
      var q = num(r.sewingQty) || num(r.orderQty), a = String(r.startDate || '').slice(0, 10), b = String(r.endDate || '').slice(0, 10);
      var l = lineN(r.line), s = sk(r.style);var ident=identities[s]||(identities[s]={});ident[String(r.customer||'')+'|'+String(r.po||'')+'|'+String(r.color||'')]=1; if (!(q > 0))return;if(!/^\d{4}-\d{2}-\d{2}$/.test(a)||!l||!s){dataIssues.push({source:'plan',date:a,qty:q,reason:'缺有效日期、組別或款號，未納入相合度'});return;} if (!b || b < a){dataIssues.push({source:'plan',date:a,qty:q,reason:'完成日待核，暫按開工日分攤'});b=a;} if (b < FROM) return;
      var ds = workIn(a, b); if (!ds.length) ds = [a];
      ds.forEach(function (d) { put(plan, d, l, s, q / ds.length); });
      var due=String(r.shipmentDate||r.shipDate||r.dueDate||'').slice(0,10);if(/^\d{4}-\d{2}-\d{2}$/.test(due)){dueOf[l+'|'+s]=due;if(!dueOf[s]||due<dueOf[s])dueOf[s]=due;}if (r.customer) custOf[s] = r.customer; if (num(r.smv) > 0 && !smvOf[s]) smvOf[s] = num(r.smv);
      jobs.push({ l: l, s: s, po: K(r.po), q: q, a: a, b: b, smv: num(r.smv) || 0, kind: /garment/i.test(r.product || '') ? 'G' : 'A', daily: num(r.dailyOutput), cust: r.customer || '', ready: /齐全|齊全|complete|ready/i.test(r.remark || ''), mat: remarkMat(r.remark, a), month: String(r.month || '').slice(0, 7) });
    });
    /* ── v1.1（11/27）物料：到布日＋可上線（PLAYBOOK §5：只排 ready-to-sew；到布後 2 個工作天才上線＝48 小時內先裁第一批）──
       data.fabric＝[{po, style, eta, actual}]（布料 PO 到廠表：actual＝實際到廠，eta＝預計）；data.custDetails＝客戶統計明細 [{po, style, cuttingWip, noFabric, etd}]（只代表快照那一天，只用在本週） */
    var KP = function (v) { return K(String(v || '').replace(/^\s*(ADI|PO)\s*[-#:]*/i, '')); };
    var fabPo = {}, fabSt = {};
    (data.fabric || []).forEach(function (f) { var arr = String(f.actual || f.eta || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(arr)) return; var rec = { d: arr, real: !!f.actual, est: !!f.est, stock: num(f.stock), cons: f.cons || null, src: f.src || '' };
      /* 布料明細有寫款號的就按款等；寫 MIXED STYLES／沒寫款的才按客戶 PO 等（一張 ADI PO 有很多款，不能整張一起等） */
      var hasSt = f.style && !/MIXED|RESPOND|^\s*$/i.test(String(f.style)); var pos = hasSt ? [] : [].concat(f.po || [], f.pos || []); pos.forEach(function (x) { var k = KP(x); if (!k) return; var o = fabPo[k] || (fabPo[k] = []); o.push(rec); });
      var sts = [].concat(f.styles || [], f.style ? String(f.style).split(/[,;\/]+/) : []).map(function (x) { return String(x).trim(); }).filter(function (x) { return x && !/MIXED|RESPOND|^ALL$|TABLECLOTH|NAPKIN/i.test(x); });
      sts.forEach(function (st) { var ks = sk(st); if (ks) (fabSt[ks] || (fabSt[ks] = [])).push(rec); }); });
    var cutSnap = {}, etdOf = {};
    (data.custDetails || []).forEach(function (r) { var ks = sk(r.style); if (!ks) return; cutSnap[ks] = (cutSnap[ks] || 0) + num(r.cuttingWip); var e = String(r.etd || '').slice(0, 10); if (/^\d{4}-/.test(e) && (!etdOf[ks] || e < etdOf[ks])) etdOf[ks] = e; });
    /* 某一款在 T 時要等的最晚到布日（T 以前已到的不算） */
    var gateOf = function (p, T) { var g0 = ''; if (p.mat) { Object.keys(p.mat).forEach(function (d) { if (d >= T && d > g0) g0 = d; }); if (g0) return g0; if (p.ready) return ''; }   /* 生管在排單表寫的料況優先：有寫到布日就照它；寫齊全就不再用推算的日期擋 */
      var chk = function (list) { (list || []).forEach(function (x) { if (x.stock > 0 && x.cons && x.cons[p.s] > 0 && x.stock >= p.rem * x.cons[p.s]) return; if (x.d >= T && x.d > g0) g0 = x.d; }); }; (p.pos || []).forEach(function (po) { chk(fabPo[po]); }); chk(fabSt[p.s]); return g0; };
    var hasMat = (data.fabric || []).length > 0 || jobs.some(function (j) { return j.mat.ready || j.mat.eta; });
    /* ── AI 預排（以 T＝週一為基準，只看 T 以前的實績）── */
    function aiPlan(T, horizonDays) {
      var w0 = addD(T, -35), hist = rows.filter(function (r) { return r.d >= w0 && r.d < T; });
      var dayMin = {}, secMin = {}, recent = {}, last = {}, lastD = {};
      hist.forEach(function (r) { var a = dayMin[r.l] || (dayMin[r.l] = {}); a[r.d] = (a[r.d] || 0) + r.sm; var b = secMin[r.l] || (secMin[r.l] = { G: 0, A: 0 }); b[r.sec] += r.sm; (recent[r.l] || (recent[r.l] = {}))[r.s] = r.d; if (!lastD[r.l] || r.d >= lastD[r.l]) { lastD[r.l] = r.d; last[r.l] = r.s; } });
      var liveFrom = addD(T, -12), L = {};
      Object.keys(dayMin).forEach(function (l) { if (!lastD[l] || lastD[l] < liveFrom) return; var v = Object.keys(dayMin[l]).map(function (d) { return dayMin[l][d]; }); L[l] = { cap: median(v) || 1, kind: secMin[l].A > secMin[l].G ? 'A' : 'G', t: 0, last: last[l], recent: recent[l] || {} }; });
      var lines = Object.keys(L); if (!lines.length) return { M: {}, blocks: [], lines: [] };
      /* 訂單池以「款」為單位（車縫日報和排產表的 PO 寫法常對不上）：剩餘＝排產件數 −（排產開工日到 T 之間已做的件數） */
      var m0 = T.slice(0, 7), m1 = addD(T.slice(0, 8) + '01', 35).slice(0, 7), pool = {}, stale = addD(T, -14);
      jobs.forEach(function (j) { if (j.month && j.month !== m0 && j.month !== m1 && !(j.a <= addD(T, 28) && j.b >= T)) return; if (j.b < stale) return; var k = j.s, p = pool[k] || (pool[k] = { k: k, s: j.s, po: j.po, pos: [], q: 0, smv: j.smv, kind: j.kind, cust: j.cust, ready: false, mat: {}, a: j.a }); p.q += j.q; if (j.mat.eta) p.mat[j.mat.eta] = (p.mat[j.mat.eta] || 0) + j.q; if (j.po && p.pos.indexOf(KP(j.po)) < 0) p.pos.push(KP(j.po)); if (j.daily > (p.daily || 0)) p.daily = j.daily; if (j.ready) p.ready = true; if (j.a < p.a) p.a = j.a; if (!p.smv) p.smv = j.smv; });
      var sewn = {}; rows.forEach(function (r) { var p = pool[r.s]; if (p && r.d < T && r.d >= p.a) sewn[r.s] = (sewn[r.s] || 0) + r.q; });
      var list = Object.keys(pool).map(function (k) { var p = pool[k]; p.rem = p.q - (sewn[k] || 0); p.due = shipOf[p.s] || etdOf[p.s] || ''; p.smv = p.smv || smvOf[p.s] || 6;
        var gd = hasMat ? gateOf(p, T) : ''; p.gate = ''; p.gi = 0; p.cutNow = 0;
        if (gd) { var on = workIn(addD(gd, 1), addD(gd, 30)).slice(1, 2)[0] || addD(gd, 2); p.gate = on; p.gi = workIn(T, addD(on, -1)).length; if (T === monOf(today) && cutSnap[p.s] > 0) p.cutNow = Math.min(p.rem, cutSnap[p.s]); if (!p.cutNow) p.ready = false; }
        return p; }).filter(function (p) { return p.rem > Math.max(10, p.q * 0.02); });
      var rate = {};
      var rateOf = function (l, s2) { var x = rate && rate[l + '|' + s2]; if (!x) return 0; var v = Object.keys(x).map(function (d) { return x[d]; }); return v.length >= 2 ? median(v) : 0; };
      var blocks = [], place = function (p, l, qty, minSt) { var Li = L[l], ch = Li.last === p.s ? 0 : (qty < 200 ? 0.08 : 0.25), st = Math.max(Li.t + ch, minSt || 0), rt = rateOf(l, p.s) || p.daily || 0, dur = rt ? qty / rt : qty * p.smv / Li.cap; blocks.push({ l: l, s: p.s, po: p.po, cust: p.cust, q: qty, st: st, en: st + dur, due: p.due, wait: minSt > 0 ? p.gate : '' }); Li.t = st + dur; Li.last = p.s; Li.recent[p.s] = T; };
      /* 1) 正在做的款留在原組先做完；同一款幾組一起做的，照最近 4 天各組做的量分 */
      var d3 = addD(T, -4), done = {}, rec = {}; rate = {};
      hist.forEach(function (r) { var k = r.s; if (r.d >= d3) { var a = rec[k] || (rec[k] = {}); a[r.l] = (a[r.l] || 0) + r.q; } var x = rate[r.l + '|' + r.s] || (rate[r.l + '|' + r.s] = {}); x[r.d] = (x[r.d] || 0) + r.q; });
      Object.keys(rec).sort(function (x, y) { return (pool[y] ? pool[y].rem || 0 : 0) - (pool[x] ? pool[x].rem || 0 : 0); }).forEach(function (k) { var p = pool[k]; if (!p || !(p.rem > Math.max(10, p.q * 0.02))) return; var ls = Object.keys(rec[k]).filter(function (l) { return L[l]; }); if (!ls.length) return; var sum = ls.reduce(function (a, l) { return a + rec[k][l]; }, 0); ls.forEach(function (l) { place(p, l, p.rem * rec[k][l] / sum); }); done[k] = 1; });
      /* 2) 其餘：料齊的先、交期早的先、量大的先；挑「最早做完」的組，做過同款的組優先 */
      list.filter(function (p) { return !done[p.k]; }).sort(function (x, y) { return ((x.gi > 0 && !x.cutNow) - (y.gi > 0 && !y.cutNow)) || (x.gi > 0 && y.gi > 0 && !x.cutNow && !y.cutNow ? x.gi - y.gi : 0) || (y.ready - x.ready) || ((x.due || '9999') < (y.due || '9999') ? -1 : (x.due || '9999') > (y.due || '9999') ? 1 : 0) || (y.rem - x.rem); }).forEach(function (p) {
        var cand = lines.filter(function (l) { return L[l].kind === p.kind; }); if (!cand.length) cand = lines;
        var g1 = p.gi && !p.cutNow ? p.gi : 0;
        var sc = function (l) { var Li = L[l]; return Math.max(Li.t, g1) + (Li.last === p.s ? 0 : 0.25) + p.rem * p.smv / Li.cap - (Li.recent[p.s] ? 1.5 : 0); };
        cand.sort(function (a, b) { return sc(a) - sc(b); });
        /* 有裁片 WIP、但還有布沒到：先排裁好的量，其餘等布 */
        if (p.cutNow && p.gi && p.cutNow < p.rem) { place(p, cand[0], p.cutNow); place(p, cand[0], p.rem - p.cutNow, p.gi); return; }
        var dur = p.rem * p.smv / L[cand[0]].cap;
        if (dur > 10 && cand.length > 1) { var h = Math.round(p.rem / 2); place(p, cand[0], h, g1); place(p, cand[1], p.rem - h, g1); } else place(p, cand[0], p.rem, g1);
      });
      /* 展開成每天件數 */
      var days = workIn(T, addD(T, horizonDays || 27)), M = {};
      var ldays = {}; lines.forEach(function (l) { ldays[l] = days.filter(function (d) { return !isShut(l, d); }); });
      blocks.forEach(function (b) { var dl = ldays[b.l] || days, per = b.q / Math.max(b.en - b.st, 0.01); for (var i = Math.floor(b.st); i < dl.length && i < b.en; i++) { var lo = Math.max(b.st, i), hi = Math.min(b.en, i + 1); if (hi > lo) put(M, dl[i], b.l, b.s, per * (hi - lo)); } b.d0 = dl[Math.min(Math.floor(b.st), dl.length - 1)] || ''; b.d1 = dl[Math.min(Math.max(Math.ceil(b.en) - 1, 0), dl.length - 1)] || ''; });
      var waits = blocks.filter(function (b) { return b.wait; }).map(function (b) { return { l: b.l, s: b.s, q: b.q, on: b.wait, d0: b.d0 }; });
      return { M: M, blocks: blocks, lines: lines, T: T, waits: waits, matOn: hasMat };
    }
    /* 每週一重排一次，只取那一週的結果（＝當時的 AI 預排） */
    var firstPlan = Object.keys(plan).sort()[0] || today, wk = monOf(firstPlan < '2026-07-06' ? '2026-07-06' : firstPlan), curWk = monOf(today), ai = {}, aiObserved={}, weeks = [], fwd = null;if(data.reportStart)wk=monOf(data.reportStart);
    for (var n = 0; wk <= curWk && n < 80; n++, wk = addD(wk, 7)) { var r = aiPlan(wk, wk === curWk ? 27 : 6); var end = addD(wk, 6);for(var ad=wk;ad<=end;ad=addD(ad,1)){if(isWork(ad))(r.lines||[]).forEach(function(l){aiObserved[ad+'|'+l]=true;});} Object.keys(r.M).forEach(function (d) { if (d <= end) ai[d] = r.M[d]; }); if (wk === curWk) fwd = r; weeks.push(wk); }
    Object.keys(identities).forEach(function(k){if(Object.keys(identities[k]).length>1)aliasWarnings.push({style:k,reason:'同款涉及多客戶／PO／色號，數量須逐單核銷'});});Object.keys(aliasRaw).forEach(function(k){var names=Object.keys(aliasRaw[k]);if(names.length>1)aliasWarnings.push({style:k,raw:names});});return { dataIssues:dataIssues,aiObserved:aiObserved,observed:observed,remarks:remarks,history:history,dueOf:dueOf,isShut:isShut,aliasWarnings:aliasWarnings,planVersion:data.planVersion||'',today: today, lastSew: lastSew, act: act, plan: plan, ai: ai, weeks: weeks, fwd: fwd, custOf: custOf, smvOf: smvOf, isWork: isWork, HOL: HOL, SHUT: SHUT, etaRows: data.etaRows || [], etaMeta: data.etaMeta || null, canon: canon, matSrc: { remark: jobs.filter(function (j) { return j.mat.ready || j.mat.eta; }).length, jobs: jobs.length, erp: (data.fabric || []).length } };
  }

  /* 期間彙總＋相合度；dim: 'line' | 'style' | 'cust' */
  function range(B, a, b, opt) {
    opt = opt || {}; if (b > B.lastSew && !opt.future) b = B.lastSew;
    var cell = {}, tot = { ai: 0, plan: 0, act: 0 }, src = ['ai', 'plan', 'act'];
    src.forEach(function (sn) { var M = B[sn]; Object.keys(M).forEach(function (d) { if (d < a || d > b) return; Object.keys(M[d]).forEach(function (l) { if(!opt.future&&!(B.observed&&B.observed[d+'|'+l])&&!(B.act&&B.act[d]&&B.act[d][l]))return;if (opt.line && l !== opt.line) return; Object.keys(M[d][l]).forEach(function (s) { if (opt.cust && (B.custOf[s] || '') !== opt.cust) return; if (opt.style && s !== opt.style) return; var k = l + '|' + s, c = cell[k] || (cell[k] = { l: l, s: s, ai: 0, plan: 0, act: 0 }); c[sn] += M[d][l][s]; tot[sn] += M[d][l][s]; }); }); }); });
    var cells = Object.keys(cell).map(function (k) { return cell[k]; });
    var ov = function (x, y, keyf) { var A = {}, Bm = {}, sa = 0, sb = 0, mn = 0; cells.forEach(function (c) { var k = keyf ? keyf(c) : c.l + '|' + c.s; A[k] = (A[k] || 0) + c[x]; Bm[k] = (Bm[k] || 0) + c[y]; }); Object.keys(A).forEach(function (k) { sa += A[k]; sb += Bm[k]; mn += Math.min(A[k], Bm[k]); }); var mx = Math.max(sa, sb); return mx > 0 ? Math.round(mn / mx * 1000) / 10 : null; };
    var byS = function (c) { return c.s; };
    var ovM = function (x, y) { var sa = 0, sb = 0, mn = 0; cells.forEach(function (c) { var w = (B.smvOf && B.smvOf[c.s]) || 6; sa += c[x] * w; sb += c[y] * w; mn += Math.min(c[x], c[y]) * w; }); var mx = Math.max(sa, sb); return mx > 0 ? Math.round(mn / mx * 1000) / 10 : null; };
    var dim = opt.dim || 'line', grp = {};
    cells.forEach(function (c) { var k = dim === 'style' ? c.s : dim === 'cust' ? (B.custOf[c.s] || '（未標客戶）') : c.l, G = grp[k] || (grp[k] = { k: k, ai: 0, plan: 0, act: 0, mAP: 0, mPA: 0, mAA: 0, cells: [] }); G.ai += c.ai; G.plan += c.plan; G.act += c.act; G.mAP += Math.min(c.ai, c.plan); G.mPA += Math.min(c.plan, c.act); G.mAA += Math.min(c.ai, c.act); G.cells.push(c); });
    var rows = Object.keys(grp).map(function (k) { var G = grp[k], p = function (m, x, y) { var mx = Math.max(x, y); return mx > 0 ? Math.round(m / mx * 100) : null; }; G.sAP = p(G.mAP, G.ai, G.plan); G.sPA = p(G.mPA, G.plan, G.act); G.sAA = p(G.mAA, G.ai, G.act); return G; });
    rows.sort(dim === 'line' ? function (x, y) { return Number(x.k.slice(1)) - Number(y.k.slice(1)); } : function (x, y) { return Math.max(y.plan, y.act, y.ai) - Math.max(x.plan, x.act, x.ai); });
    var hasAi=Object.keys(B.aiObserved||{}).some(function(k){var d=k.slice(0,10),l=k.slice(11);return d>=a&&d<=b&&(!opt.line||l===opt.line);})||tot.ai>0;return { hasAi:hasAi,a: a, b: b, tot: tot, aiPlanM: hasAi?ovM('ai', 'plan'):null, planActM: ovM('plan', 'act'), aiActM: hasAi?ovM('ai', 'act'):null, aiPlan: hasAi?ov('ai', 'plan'):null, planAct: ov('plan', 'act'), aiAct: hasAi?ov('ai', 'act'):null, aiPlanS: ov('ai', 'plan', byS), planActS: ov('plan', 'act', byS), aiActS: ov('ai', 'act', byS), rows: rows, cells: cells };
  }
  function trend(B) { return B.weeks.map(function (w) { var r = range(B, w, addD(w, 6)); return { w: w, aiPlan: r.aiPlan, planAct: r.planAct, aiAct: r.aiAct, aiPlanM: r.aiPlanM, planActM: r.planActM, aiActM: r.aiActM, act: r.tot.act }; }).filter(function (x) { return x.act > 0; }); }

  /* 報告用短文字（Telegram／日報週報共用） */
  function text(B, a, b, title) {
    var N = function (v) { return Math.round(v).toLocaleString('en-US'); }, P = function (v) { return v == null ? '—' : v + '%'; }, md = function (d) { return Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10)); };
    var r = range(B, a, b), T = trend(B), prev = T.length > 1 ? T[T.length - 2] : null, L = [];
    L.push('🤖 <b>AI 排單比對</b>　' + (title || (a === r.b ? md(a) : md(a) + '–' + md(r.b))));
    L.push('　件數　　　實排↔實績 ' + P(r.planAct) + '｜AI↔實績 ' + P(r.aiAct) + '｜AI↔實排 ' + P(r.aiPlan) + '（目標 90%）');
    L.push('　標準工時　實排↔實績 ' + P(r.planActM) + '｜AI↔實績 ' + P(r.aiActM) + '｜AI↔實排 ' + P(r.aiPlanM));
    L.push('　件數　AI ' + N(r.tot.ai) + '・實排 ' + N(r.tot.plan) + '・實績 ' + N(r.tot.act));
    var gaps = r.cells.map(function (c) { return { c: c, g: Math.abs(c.plan - c.act) }; }).filter(function (x) { return x.g >= 300; }).sort(function (x, y) { return y.g - x.g; }).slice(0, 3);
    gaps.forEach(function (x) { var c = x.c; L.push('　' + c.l + ' ' + c.s + '：排 ' + N(c.plan) + '／做 ' + N(c.act) + '／AI ' + N(c.ai)); });
    var W = B.fwd && B.fwd.waits || []; if (W.length) { var by = {}; W.forEach(function (w) { var k = w.s; var o = by[k] || (by[k] = { s: w.s, q: 0, on: w.on, l: {} }); o.q += w.q; o.l[w.l] = 1; if (w.on < o.on) o.on = w.on; }); var arr = Object.keys(by).map(function (k) { return by[k]; }).sort(function (x, y) { return x.on < y.on ? -1 : 1; }).slice(0, 4); L.push('　等布才排：' + arr.map(function (o) { return o.s + ' ' + N(o.q) + ' 件 ' + md(o.on) + ' 上線（' + Object.keys(o.l).join('、') + '）'; }).join('；')); }
    else if (B.fwd && B.fwd.matOn === false) L.push('　（布料到廠資料還沒接上，預排僅作齊料假設，未核料前不可直接開工）');
    if (prev && T.length) { var cur = T[T.length - 1]; if (cur.aiAct != null && prev.aiAct != null) L.push('　AI↔實績 上週 ' + prev.aiAct + '% → 本週 ' + cur.aiAct + '%'); }
    if(g.VRTScheduleVariance)L.push(esc(g.VRTScheduleVariance.summary(g.VRTScheduleVariance.analyse(B,a,b))));return L.join('\n');
  }

  /* ── 畫面（瀏覽器）── */
  var ST = { view: 'week', dim: 'line', key: '', line: '', cust: '' }, BB = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function periods(B, view) {
    var last = B.lastSew, o = [];
    if (view === 'day') { Object.keys(B.act).sort().reverse().slice(0, 45).forEach(function (d) { o.push({ k: d, a: d, b: d, t: d }); }); }
    else if (view === 'month') { var seen = {}; Object.keys(B.act).sort().reverse().forEach(function (d) { var m = d.slice(0, 7); if (m < '2026-07' || seen[m]) return; seen[m] = 1; var e = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10); o.push({ k: m, a: m + '-01', b: e, t: m }); }); }
    else if (view === 'year') { o.push({ k: '2026', a: B.weeks[0] || '2026-07-06', b: last, t: '2026（7 月起）' }); }
    else { B.weeks.slice().reverse().forEach(function (w) { if (w > last) return; o.push({ k: w, a: w, b: addD(w, 6), t: w.slice(5).replace('-', '/') + '–' + addD(w, 5).slice(5).replace('-', '/') }); }); }
    return o;
  }
  function chart(T) {
    if (T.length < 2) return ''; var W = 760, H = 220, px = 40, py = 18, iw = W - px - 70, ih = H - py - 30, X = function (i) { return px + iw * i / (T.length - 1); }, Y = function (v) { return py + ih * (1 - v / 100); };
    var ser = [['planAct', '#2563eb', '實排↔實績'], ['aiAct', '#16a34a', 'AI↔實績'], ['aiPlan', '#f59e0b', 'AI↔實排']], s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;max-width:820px;height:auto;font-family:inherit">';
    [0, 50, 90, 100].forEach(function (v) { s += '<line x1="' + px + '" x2="' + (px + iw) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + (v === 90 ? '#dc2626' : '#e5e7eb') + '" stroke-dasharray="' + (v === 90 ? '5 4' : '') + '"/><text x="' + (px - 6) + '" y="' + (Y(v) + 4) + '" font-size="10" text-anchor="end" fill="' + (v === 90 ? '#dc2626' : '#6b7280') + '">' + v + '%</text>'; });
    s += '<text x="' + (px + iw + 4) + '" y="' + (Y(90) - 4) + '" font-size="10" fill="#dc2626">目標 90%</text>';
    T.forEach(function (t, i) { if (i % Math.ceil(T.length / 10) === 0 || i === T.length - 1) s += '<text x="' + X(i) + '" y="' + (H - 8) + '" font-size="10" text-anchor="middle" fill="#6b7280">' + Number(t.w.slice(5, 7)) + '/' + Number(t.w.slice(8, 10)) + '</text>'; });
    ser.forEach(function (S, si) { var pts = T.map(function (t, i) { return t[S[0]] == null ? null : X(i) + ',' + Y(t[S[0]]); }).filter(Boolean); s += '<polyline fill="none" stroke="' + S[1] + '" stroke-width="2.5" points="' + pts.join(' ') + '"/>'; var lt = T[T.length - 1][S[0]]; if (lt != null) s += '<circle cx="' + X(T.length - 1) + '" cy="' + Y(lt) + '" r="4" fill="' + S[1] + '"/><text x="' + (X(T.length - 1) + 8) + '" y="' + (Y(lt) + 4 + (si - 1) * 0) + '" font-size="11" font-weight="700" fill="' + S[1] + '">' + lt + '%</text>'; });
    s += '</svg><div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12px;margin-top:4px">' + ser.map(function (S) { return '<span><span style="display:inline-block;width:14px;height:3px;background:' + S[1] + ';vertical-align:middle;margin-right:4px"></span>' + S[2] + '</span>'; }).join('') + '</div>';
    return s;
  }
  /* v1.3 接下來到布：ERP 採購單推算（PSJERP 推上來的 fabriceta），一張採購單一列 */
  function etaCard(B) {
    var N = function (v) { return Math.round(num(v)).toLocaleString('en-US'); }, esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var R = (B.etaRows || []).filter(function (r) { return r && r.status === 'est' && r.eta; }); if (!R.length) return '';
    var by = {}; R.forEach(function (r) { var k = r.po + '|' + r.eta, o = by[k] || (by[k] = { po: r.po, ship: r.ship, eta: r.eta, late: r.late, q: {}, n: 0, mats: [], st: {} }); var u = r.unit || ''; o.q[u] = (o.q[u] || 0) + num(r.open); o.n++; o.mats.push(r.material + ' ' + r.color); Object.keys(r.cons || {}).forEach(function (s) { o.st[canon(s)] = 1; }); });
    var L = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a.eta < b.eta ? -1 : a.eta > b.eta ? 1 : a.po < b.po ? -1 : 1; }), dd = B.etaMeta && B.etaMeta.shipToFactoryDays;
    return '<div class="card" style="padding:12px 14px;margin-top:10px"><div class="ctit" style="margin-bottom:6px">🧶 接下來到布（ERP 採購單推算）</div><div style="font-size:12px;color:#6b7280;margin-bottom:6px">到廠日是估的：台北出貨日＋最近實際運輸天數' + (dd ? '（' + dd + ' 天）' : '') + '。排單表備註有寫到布日的，以備註為準。' + (function () { var z = {}; (B.etaRows || []).forEach(function (r) { if (r && r.status === 'old') z[r.po] = 1; }); z = Object.keys(z); return z.length ? '<br>另外 ' + z.length + ' 張出貨日過了兩個月還沒到齊（' + esc(z.join('、')) + '），多半是短交尾數，請採購確認結案。' : ''; })() + '</div><div class="tw"><table class="dt"><thead><tr><th>估到廠</th><th>台北出貨</th><th>採購單</th><th class="r">未到數量</th><th>布</th><th>會用到的款</th></tr></thead><tbody>' + L.slice(0, 40).map(function (o) { var ss = Object.keys(o.st); return '<tr><td><b>' + o.eta + '</b>' + (o.late ? ' <span style="color:#dc2626" title="過了推算的日子還沒進貨，先往後推 7 天，要問台北">⚠️晚</span>' : '') + '</td><td>' + (o.ship || '—') + '</td><td>' + esc(o.po) + '</td><td class="r">' + Object.keys(o.q).map(function (u) { return N(o.q[u]) + ' ' + esc(u); }).join('<br>') + '</td><td style="font-size:12px;max-width:260px;white-space:normal">' + esc(o.mats.slice(0, 3).join('；')) + (o.n > 3 ? '…共 ' + o.n + ' 項' : '') + '</td><td style="font-size:12px;max-width:260px;white-space:normal">' + esc(ss.slice(0, 10).join('、')) + (ss.length > 10 ? '…共 ' + ss.length + ' 款' : ss.length ? '' : '—') + '</td></tr>'; }).join('') + '</tbody></table></div></div>'; }
  function render(el, B) {
    BB = B; var N = function (v) { return Math.round(v).toLocaleString('en-US'); }, P = function (v) { return v == null ? '—' : v + '%'; };
    var ps = periods(B, ST.view); if (!ps.some(function (p) { return p.k === ST.key; })) ST.key = ps.length ? ps[0].k : '';
    var p = ps.filter(function (x) { return x.k === ST.key; })[0]; if (!p) { el.innerHTML = '<div class="card" style="padding:16px">還沒有可以比對的資料（要有排產和車縫日報）。</div>'; return; }
    var r = range(B, p.a, p.b, { dim: ST.dim, line: ST.line, cust: ST.cust }), T = trend(B), cur = T[T.length - 1] || {}, prev = T[T.length - 2] || {};
    var col = function (v) { return v == null ? '#9ca3af' : v >= 90 ? '#16a34a' : v >= 70 ? '#f59e0b' : '#dc2626'; };
    var dl = function (a, b) { if (a == null || b == null) return ''; var d = Math.round((a - b) * 10) / 10; return d > 0 ? ' <span style="color:#16a34a;font-size:12px">▲' + d + '</span>' : d < 0 ? ' <span style="color:#dc2626;font-size:12px">▼' + Math.abs(d) + '</span>' : ''; };
    var card = function (t, v, sub, pv) { return '<div style="flex:1;min-width:170px;background:var(--card,#fff);border:1px solid var(--bd,#e5e7eb);border-left:5px solid ' + col(v) + ';border-radius:10px;padding:10px 14px"><div style="font-size:12px;color:var(--muted,#6b7280)">' + t + '</div><div style="font-size:26px;font-weight:800;color:' + col(v) + '">' + P(v) + (pv === undefined ? '' : dl(v, pv)) + '</div><div style="font-size:11px;color:var(--muted,#6b7280)">' + sub + '</div></div>'; };
    var lines = {}, custs = {}; ['ai', 'plan', 'act'].forEach(function (sn) { Object.keys(B[sn]).forEach(function (d) { Object.keys(B[sn][d]).forEach(function (l) { lines[l] = 1; Object.keys(B[sn][d][l]).forEach(function (s) { if (B.custOf[s]) custs[B.custOf[s]] = 1; }); }); }); });
    var seg = function (name, cur2, opts) { return opts.map(function (o) { return '<button class="fbtn" style="' + (cur2 === o[0] ? 'background:#2563eb;color:#fff;border-color:#2563eb' : '') + '" onclick="VRTAPS.set(\'' + name + '\',\'' + o[0] + '\')">' + o[1] + '</button>'; }).join(''); };
    var h = '<div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:10px 14px;margin-bottom:10px;font-size:13px;line-height:1.7"><b>怎麼看：</b>🤖 AI 預排＝使用目前可讀的排單及歷史日報回放；未鎖定歷史排單版本時，不當作當週已保存的預測績效；📋 實排＝排產表；🧵 實績＝車縫日報。相合度＝同一期間、同一組、同一款的件數重疊（100%＝完全一樣）；大字是件數，小字「標準工時」把餐巾這類件數多、工時少的款拉回同一把尺。目標 90% 以上。12 月兩階段停工的組、12/29 調到 1/2 已算進去。比對只算有日報的線日，缺紀錄另列待查。車縫日報到 <b>' + B.lastSew + '</b>。</div>';
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">' + card('📋 實排 ↔ 🧵 實績', r.planAct, '排單準不準・<b>標準工時 ' + P(r.planActM) + '</b>・只看款 ' + P(r.planActS), ST.view === 'week' && ST.key === cur.w ? prev.planAct : undefined) + card('🤖 AI ↔ 🧵 實績', r.aiAct, 'AI 準不準・<b>標準工時 ' + P(r.aiActM) + '</b>・只看款 ' + P(r.aiActS), ST.view === 'week' && ST.key === cur.w ? prev.aiAct : undefined) + card('🤖 AI ↔ 📋 實排', r.aiPlan, 'AI 像不像生管・<b>標準工時 ' + P(r.aiPlanM) + '</b>・只看款 ' + P(r.aiPlanS), ST.view === 'week' && ST.key === cur.w ? prev.aiPlan : undefined) + '</div>';
    h += '<div class="card" style="padding:12px 14px;margin-bottom:10px"><div class="ctit" style="margin-bottom:6px">每週相合度走勢（越高越好）</div>' + chart(T) + '</div>';
    h += '<div class="fbar" style="gap:6px;flex-wrap:wrap">' + seg('view', ST.view, [['day', '日'], ['week', '週'], ['month', '月'], ['year', '年']]) + '<select onchange="VRTAPS.set(\'key\',this.value)">' + ps.map(function (x) { return '<option value="' + x.k + '"' + (x.k === ST.key ? ' selected' : '') + '>' + x.t + '</option>'; }).join('') + '</select><span style="margin-left:8px;font-size:12px;color:var(--muted,#6b7280)">分組</span>' + seg('dim', ST.dim, [['line', '組別'], ['style', '款式'], ['cust', '客戶']]) + '<select onchange="VRTAPS.set(\'line\',this.value)"><option value="">全部組</option>' + Object.keys(lines).sort(function (a, b) { return a.slice(1) - b.slice(1); }).map(function (l) { return '<option' + (l === ST.line ? ' selected' : '') + '>' + l + '</option>'; }).join('') + '</select><select onchange="VRTAPS.set(\'cust\',this.value)"><option value="">全部客戶</option>' + Object.keys(custs).sort().map(function (c) { return '<option' + (c === ST.cust ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div>';
    var mx = Math.max.apply(null, r.rows.map(function (G) { return Math.max(G.ai, G.plan, G.act); }).concat([1]));
    var bar = function (v, c) { return '<div style="display:flex;align-items:center;gap:6px;height:15px"><div style="height:9px;border-radius:3px;background:' + c + ';width:' + Math.max(v > 0 ? 2 : 0, v / mx * 100) + '%;max-width:calc(100% - 60px)"></div><span style="font-size:11px">' + N(v) + '</span></div>'; };
    var topS = function (G, sn) { return G.cells.filter(function (c) { return c[sn] > 0; }).sort(function (x, y) { return y[sn] - x[sn]; }).slice(0, 3).map(function (c) { return (ST.dim === 'line' ? c.s : c.l) + ' ' + N(c[sn]); }).join('、') || '—'; };
    var chip = function (v) { return '<span style="display:inline-block;min-width:44px;text-align:center;padding:2px 6px;border-radius:10px;font-weight:700;font-size:12px;color:#fff;background:' + col(v) + '">' + P(v) + '</span>'; };
    h += '<div class="card"><div class="tw"><table class="dt"><thead><tr><th>' + (ST.dim === 'line' ? '組別' : ST.dim === 'style' ? '款式' : '客戶') + '</th><th style="min-width:150px">件數（🤖 AI／📋 實排／🧵 實績）</th><th>🤖 AI 排了什麼</th><th>📋 實排</th><th>🧵 實際做了</th><th>排↔做</th><th>AI↔做</th><th>AI↔排</th></tr></thead><tbody>';
    r.rows.slice(0, 80).forEach(function (G) { h += '<tr><td><b>' + esc(G.k) + '</b></td><td>' + bar(G.ai, '#f59e0b') + bar(G.plan, '#2563eb') + bar(G.act, '#16a34a') + '</td><td style="font-size:12px;max-width:170px;white-space:normal;line-height:1.35">' + esc(topS(G, 'ai')) + '</td><td style="font-size:12px;max-width:170px;white-space:normal;line-height:1.35">' + esc(topS(G, 'plan')) + '</td><td style="font-size:12px;max-width:170px;white-space:normal;line-height:1.35">' + esc(topS(G, 'act')) + '</td><td>' + chip(G.sPA) + '</td><td>' + chip(G.sAA) + '</td><td>' + chip(G.sAP) + '</td></tr>'; });
    h += '<tr style="font-weight:700;background:rgba(37,99,235,.06)"><td>合計</td><td>' + bar(r.tot.ai, '#f59e0b') + bar(r.tot.plan, '#2563eb') + bar(r.tot.act, '#16a34a') + '</td><td></td><td></td><td></td><td>' + chip(r.planAct) + '</td><td>' + chip(r.aiAct) + '</td><td>' + chip(r.aiPlan) + '</td></tr></tbody></table></div></div>';
    if(g.VRTScheduleVariance)h+=g.VRTScheduleVariance.html(g.VRTScheduleVariance.analyse(B,p.a,p.b,{line:ST.line,cust:ST.cust}));
    if (B.fwd && B.fwd.blocks.length) { var bl = B.fwd.blocks.slice().sort(function (x, y) { return Number(x.l.slice(1)) - Number(y.l.slice(1)) || x.st - y.st; }); h += '<div class="card" style="padding:12px 14px;margin-top:10px"><div class="ctit" style="margin-bottom:6px">🤖 AI 本週起的預排（每週一重排，' + B.fwd.T + ' 版）</div><div style="font-size:12px;color:#6b7280;margin-bottom:6px">' + (B.fwd.matOn ? '🧶 已用布料到廠日：還沒到的布，到廠後第 2 個工作天才排上線；有裁片的先做' + (B.fwd.waits.length ? '（等布 ' + B.fwd.waits.length + ' 段，標 🧶）' : '') : '⚠️ 布料到廠資料還沒接上（PO 交期中心匯入布料 PO 表後就會用），僅作齊料假設，未核料前不可直接開工') + '</div><div class="tw"><table class="dt"><thead><tr><th>組</th><th>款</th><th>PO</th><th>客戶</th><th class="r">件數</th><th>開始</th><th>做完</th><th>交期</th></tr></thead><tbody>' + bl.filter(function (b) { return b.st < 24; }).slice(0, 120).map(function (b) { var late = b.due && b.d1 > b.due; return '<tr><td>' + b.l + '</td><td>' + esc(b.s) + (b.wait ? ' <span title="等布 ' + b.wait + ' 上線">🧶</span>' : '') + '</td><td>' + esc(b.po) + '</td><td>' + esc(b.cust) + '</td><td class="r">' + N(b.q) + '</td><td>' + (b.d0 || '') + '</td><td>' + (b.d1 || '') + '</td><td style="' + (late ? 'color:#dc2626;font-weight:700' : '') + '">' + (b.due || '—') + (late ? ' ⚠️' : '') + '</td></tr>'; }).join('') + '</tbody></table></div></div>'; }
    h += etaCard(B);
    el.innerHTML = h;
    if(g.VRTScheduleLearning&&g.VRTScheduleVariance&&ST.view==='week'&&!ST.line&&!ST.cust)g.VRTScheduleLearning.mount(el,g.VRTScheduleVariance.analyse(B,p.a,p.b),{today:B.today,scope:'aps:week'});
  }
  g.VRTAPS = { version:'1.3.0',canon: canon,remarkMat: remarkMat,build: build, range: range, trend: trend, text: text, render: render, addD: addD, monOf: monOf, set: function (k, v) { ST[k] = v; if (k === 'view') ST.key = ''; var el = document.getElementById('aps-root'); if (el && BB) render(el, BB); }, state: ST };
})(typeof window !== 'undefined' ? window : this);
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
function apsText_(rep){
  var today=todayYmd_(), per=rep&&(rep.period==='week'||rep.facts&&rep.facts.period==='week')?'week':'day';
  var anchor=rep&&rep.facts&&(rep.facts.anchor||rep.facts.start)||rep&&rep.date||'';if(!/^\d{4}-\d{2}-\d{2}$/.test(anchor))anchor='';var data=dailyReportData_(anchor,today,per);
  var S=DR.helpers.sewPick(data.sewing||[]), sew=[]; Object.keys(S).forEach(function(d){ S[d].forEach(function(r){ sew.push(r); }); });
  /* 2027-01-01：PSJERP 每天由 ERP 採購單推算的到廠日（tool=fabriceta）；排單表備註有寫料況的以備註為準 */
  var eta=[]; try{ eta=VRTFabricEta.forAps(drRowsMonths_('fabriceta',['all'],[today.slice(0,7)]).rows); }catch(e){ console.warn('fabriceta skipped: '+e); }
  var B=VRTAPS.build({sewing:sew,plan:data.prodplan||[],styles:[],today:today,from:VRTAPS.addD(today,-80),fabric:eta});
  var d=data.date, a=per==='week'?VRTAPS.monOf(d):d, b=per==='week'?VRTAPS.addD(a,6):d;
  return VRTAPS.text(B,a,b)+'\n<i>相合度＝同一組同一款件數重疊・各組明細：生產總覽 → 🤖 AI 排單比對</i>';
}
dailyReportSend_=(function(orig){ return function(rep,chatId,lang){ var r=orig(rep,chatId,lang);
  try{ var on=String(PropertiesService.getScriptProperties().getProperty('APS_REPORT')||'1')!=='0'; var k=rep&&(rep.kind||rep.facts&&rep.facts.kind)||'day';
    if(on&&!(rep&&rep.facts&&rep.facts.scheduleVariance)){ tgSendHtml_(chatId||CFG.CHAT_ID, apsText_(rep)); } }catch(e){ console.warn('aps report skipped: '+e); }
  return r; }; })(dailyReportSend_);
function previewApsV445(){ var idx=dailyReportIndex_().filter(function(x){return /^\d{4}-\d\d-\d\d$/.test(x.date)}); var rep=dailyReportLoad_(idx[0].date); var t=apsText_(rep); console.log(t); return t; }
