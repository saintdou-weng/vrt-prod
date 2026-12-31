/* VRT QC 人員 v1.0（2026-12-02）
   Paul：Final QC 報表每組右上角有「QC ID : 5981 & 6033」→ 智慧匯入時分到每個品管；像機修一樣有「QC 人員」分頁，一眼看誰負責哪組。
   ・匯入時：每個工號用「最新那天出現在哪幾組」當作今年的負責組（存生產人員雲端，kind mechLines、role qc、auto）；
     每天的報告有寫就用當天那幾組（品管可能每天換組）。手動設定過的不會被蓋掉。
   ・品管怎麼算（定義）：
     1) 主要效率＝負責組的車縫效率（跟車組同一把尺：生產獎金看車組達標，品管跟著組走）；在幾組就依天數平均。
     2) 品質看板＝負責組的最終檢驗瑕疵率，跟全廠平均比。瑕疵率高不一定是品管好（可能是車組做得差），低也不一定好（可能漏抓），
        所以只並列顯示、不拿來排名；以後有客戶驗貨（AQL）退貨資料，再加「漏抓率」才是品管本身的好壞。 */
(function (g) {
  'use strict';
  if (g.VRTQcStaff) return;
  const E = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pc = v => v == null || !isFinite(v) ? '—' : v.toFixed(1) + '%';
  const pr = v => v == null || !isFinite(v) ? '—' : (v * 100).toFixed(2) + '%';
  const LN = l => { const v = String(l || '').replace(/^Line\s*/i, '').replace(/^L/i, '').replace(/^0+/, ''); return /^\d{1,2}$/.test(v) ? 'L' + v : ''; };
  const byNum = (a, b) => (+a.slice(1)) - (+b.slice(1));
  function loadP() { return g.VRTPeople ? Promise.resolve(g.VRTPeople) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vrt-people-v1.js?v=20261231.d'; s.onload = () => res(g.VRTPeople); s.onerror = () => rej(new Error('vrt-people-v1.js')); document.head.appendChild(s); }); }
  /* 每個工号：最新日期出現的組、全部出現過的組（天數） */
  function assign(records) {
    const M = new Map();
    (records || []).filter(r => r && !r.deleted && Array.isArray(r.inspector) && r.inspector.length && r.reportKind !== 'sewingkpi').forEach(r => {
      const l = LN(r.line); if (!l) return;
      r.inspector.forEach(id => { const k = String(+id); const o = M.get(k) || { id: k, last: '', lastLines: new Set(), days: new Map(), dates: new Set() };
        if (r.date > o.last) { o.last = r.date; o.lastLines = new Set([l]); } else if (r.date === o.last) o.lastLines.add(l);
        o.days.set(l, (o.days.get(l) || 0) + 1); o.dates.add(r.date); M.set(k, o); });
    });
    return M;
  }
  async function fromRecords(records, tries) {
    try { return await fromRecords0(records); } catch (e) { if ((tries || 0) < 2) { await new Promise(r => setTimeout(r, 15000)); return fromRecords(records, (tries || 0) + 1); } throw e; }
  }
  async function fromRecords0(records) {
    const A = assign(records); if (!A.size) return 0;
    const P = await loadP(); await P.loadCloud(true); let rows = P.rows().slice(), n = 0;
    A.forEach(o => {
      const yr = o.last.slice(0, 4), id = 'QL_' + P.pid(o.id) + '_auto' + yr, lines = [...o.lastLines].sort(byNum);
      if (rows.some(r => r.kind === 'mechLines' && !r.deleted && !r.auto && P.pid(r.emp) === P.pid(o.id))) return; /* 手動設定的優先 */
      const old = rows.find(r => r.id === id); if (old && JSON.stringify(old.lines) === JSON.stringify(lines)) return;
      rows = P.upsert({ id, kind: 'mechLines', role: 'qc', emp: o.id, from: yr + '-01', lines, auto: true, src: 'qcreport', date: o.last }, rows); n++;
    });
    if (n) await P.save(rows);
    return n;
  }
  function css() {
    if (document.getElementById('qsCss')) return; const s = document.createElement('style'); s.id = 'qsCss';
    s.textContent = '.qs-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}.qs-c{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:10px;cursor:pointer}.qs-h{display:flex;gap:8px;align-items:center}.qs-ph{width:46px;height:46px;flex:0 0 46px;border-radius:12px;background:#e2e8f0 center/cover;display:flex;align-items:center;justify-content:center;font-size:20px}' +
      '.qs-k{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center;margin-top:6px}.qs-k div{background:#f1f5f9;border-radius:10px;padding:5px}.qs-k b{display:block;font-size:17px}.qs-k span{font-size:11px;color:#64748b}.qs-p{display:inline-block;background:#eef2ff;color:#3730a3;border-radius:99px;padding:1px 8px;margin:1px;font-size:12px}' +
      '.qs-note{background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;padding:8px 12px;font-size:12.5px;line-height:1.6;margin-bottom:10px}.qs-m{position:fixed;inset:0;background:rgba(15,23,42,.5);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px}.qs-m>div{background:#fff;border-radius:16px;max-width:720px;width:100%;max-height:90vh;overflow:auto;padding:14px}.qs-m table{width:100%;border-collapse:collapse;font-size:12.5px}.qs-m td,.qs-m th{padding:5px 7px;border-bottom:1px solid #eef2f7;text-align:left}';
    document.head.appendChild(s);
  }
  let LIST = [];
  async function render(box, records) {
    if (!box) return; css(); box.innerHTML = '<p class="muted">⏳ 讀取品管人員、負責組別、效率…</p>';
    let P; try { P = await loadP(); await P.loadCloud(); } catch (e) { box.innerHTML = '<p>⚠ ' + E(e.message || e) + '</p>'; return; }
    fromRecords(records).catch(e => console.warn('qc lines', e)); /* 雲端慢時不擋畫面 */
    const HR = await P.loadHR(), map = P.groupMap(), today = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10), yr = today.slice(0, 4), fromY = yr + '-01-01';
    const A = assign(records), set = new Map();
    (HR.people || []).forEach(p => { const d = P.deptOf(p, map); if (d === 'qc' && (!P.activeOn || P.activeOn(p, today))) set.set(P.pid(p.id), p); });
    A.forEach(o => { const p = (HR.people || []).find(x => P.pid(x.id) === P.pid(o.id)); if (p) set.set(P.pid(p.id), p); });
    LIST = [...set.values()].map(p => { const o = A.get(String(+p.id)); const ml = P.linesFor ? P.linesFor(p.id, today) : null;
      const duty=P.qcDutyFor(p.id,today);return { p, o, duty, lines: duty?(duty.lines||[]):(ml&&ml.length?ml.slice():o?[...o.lastLines].sort(byNum):[]), days: o ? o.dates.size : 0, top: o ? [...o.days].sort((a, b) => b[1] - a[1]) : [] }; });
    LIST.sort((a, b) => (b.lines.length ? 1 : 0) - (a.lines.length ? 1 : 0) || a.lines.join().localeCompare(b.lines.join(), undefined, { numeric: true }));
    const on = LIST.filter(x => x.duty||x.lines.length), off = LIST.filter(x => !x.duty&&!x.lines.length);
    const card = (x, i) => '<div class="qs-c" data-i="' + i + '"><div class="qs-h"><div class="qs-ph" data-ph="' + E(x.p.id) + '">👤</div><div style="flex:1;min-width:0"><b>' + E(x.p.name || x.p.en || x.p.id) + '</b><div style="font-size:11.5px;color:#64748b">' + E(x.p.id) + ' · ' + E(x.p.grp || '') + (P.formerOn(x.p,today)?' · 離職 '+E(x.p.exit||''):'') + '</div></div></div>' +
      '<div style="margin:6px 0">' + (x.duty ? '<b>'+E(P.qcScopeName(x.duty))+'</b> · '+E(x.duty.from)+' 起' : x.lines.length ? x.lines.map(l => '<span class="qs-p">' + E(l) + '</span>').join('') + (x.o ? ' <small style="color:#64748b">' + E(x.o.last) + '</small>' : '') : '<small style="color:#b45309">報告上還沒出現這個工號（還沒分組）</small>') + '</div>' +
      '<div class="qs-k"><div><b data-f="rate">…</b><span>負責組瑕疵率</span></div><div><b data-f="eff">…</b><span>' + yr + ' 近3個完整月份負責範圍效率</span></div><div><b>' + (x.days || '—') + '</b><span>報告天數</span></div></div></div>';
    box.innerHTML = '<div class="qs-note">👷 <b>品管人員 ' + LIST.length + '</b>（已分組 ' + on.length + '）。報告右上角「QC ID」會自動分到每個人；當天報告有寫就用當天那幾組，沒有就用最新報告的組別當今年負責組。<br>' +
      '📏 <b>怎麼算</b>：主要效率＝負責組的<b>車縫效率</b>（跟車組獎金同一把尺，在幾組就依天數平均）；旁邊並列負責組的<b>瑕疵率</b>只當品質看板，不拿來排名——高可能是車組做得差、低可能是漏抓；以後有客戶驗貨退貨資料再加「漏抓率」。</div>' +
      '<div class="qs-g">' + on.map((x, i) => card(x, i)).join('') + '</div>' +
      (off.length ? '<details style="margin-top:12px"><summary>其他品管（還沒分組）' + off.length + ' 人</summary><div class="qs-g" style="margin-top:8px">' + off.map((x, i) => card(x, on.length + i)).join('') + '</div></details>' : '');
    LIST = on.concat(off);
    box.querySelectorAll('[data-i]').forEach(c => c.onclick = () => open(+c.dataset.i));
    box.querySelectorAll('[data-ph]').forEach(async el => { try { const d = await P.photo(el.dataset.ph); if (d && el.isConnected) { el.style.backgroundImage = 'url("' + d + '")'; el.textContent = ''; } } catch (_) {} });
    for (let i = 0; i < LIST.length; i++) {
      const x = LIST[i], c = box.querySelector('[data-i="' + i + '"]'); if (!c || !c.isConnected) return;
      if (!x.duty&&!x.lines.length) { c.querySelector('[data-f="eff"]').textContent = '—'; c.querySelector('[data-f="rate"]').textContent = '—'; continue; }
      await new Promise(r => setTimeout(r, 0));
      try { const p = Object.assign({}, x.p, { d: 'qc', role: P.roleOf(x.p), line: P.lineOf(x.p) }); x.R = await P.qcThree(p,today); } catch (e) { x.R = null; }
      c.querySelector('[data-f="eff"]').textContent = pc(x.R && x.R.avg); c.querySelector('[data-f="rate"]').textContent = pr(x.R && x.R.rateAvg);
    }
  }
  function open(i) {
    const x = LIST[i]; if (!x) return; const R = x.R || { months: [], rows: [] };
    const m = document.createElement('div'); m.className = 'qs-m';
    m.innerHTML = '<div><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">' + E(x.p.name || x.p.id) + ' · ' + E(x.p.id) + '</h3><button data-x>✕</button></div>' +
      '<p>負責範圍：' + (x.duty?E(g.VRTPeople.qcScopeName(x.duty)):x.lines.join('、') || '—') + (x.top.length ? ' · 報告出現：' + x.top.map(([l, n]) => E(l) + ' ' + n + ' 天').join('、') : '') + '</p>' +
      '<p>今近3個完整月份負責範圍效率 <b>' + pc(R.avg) + '</b> · 負責組瑕疵率 <b>' + pr(R.rateAvg) + '</b> · <a href="vrt_hub_v1.html#open=emp|' + encodeURIComponent(x.p.id) + '" target="_blank" rel="noopener">完整員工卡 ↗</a></p>' +
      '<table><thead><tr><th>月份</th><th>負責組效率</th><th>瑕疵率</th><th>有算天數</th><th>缺勤</th></tr></thead><tbody>' + (R.months || []).map(mo => '<tr><td>' + E(mo.ym) + '</td><td>' + pc(mo.avg) + '</td><td>' + pr(mo.rate) + '</td><td>' + mo.counted + '</td><td>' + (mo.absent || 0) + '</td></tr>').join('') + '</tbody></table></div>';
    m.onclick = e => { if (e.target === m || e.target.hasAttribute('data-x')) m.remove(); }; document.body.appendChild(m);
  }
  g.VRTQcStaff = { version: '1.0', assign, fromRecords, render };
})(window);
