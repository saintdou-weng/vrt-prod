/* VRT 部門人員列表 v1.0（2026-12-02）
   Paul 12/02：裁剪也要像品管、車縫一樣有人員列表可以看效率；整燙、包裝、成品、樣本也先列人員，算法以後再想；
   手上有資料可以先試算的就先放。
   ・裁剪：裁剪日報的效率（同一天全裁剪部門同一個值，推算，不是個人計件）；依《生產獎金辦法》55% 起有獎金，65% 起 $30。
   ・樣本：樣品記錄（雲端 'sample'）的「打樣人 maker」→ 期間打了幾筆、幾件（試算，不是 %）。
   ・整燙、包裝、成品：只列人員、出勤天數，效率「算法待定」。
   用法：VRTDeptStaff.render(box, 'cut'|'iron'|'pack'|'fg'|'sample') */
(function (g) {
  'use strict';
  if (g.VRTDeptStaff) return;
  const E = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pc = v => v == null || !isFinite(v) ? '—' : v.toFixed(1) + '%';
  const U = s => String(s == null ? '' : s).toUpperCase();
  const today = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
  const addD = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const IRON = /IRON|PRESS|整燙|燙|អ៊ុត/i, PACK = /PACK|包裝|វេចខ្ចប់/i, SAMPLE = /SAMPLE|樣品|樣衣|DEVELOP|គំរូ/i;
  const txt = p => [p.grp, p.pos, p.dept, p.job].join(' ');
  const DEFS = {
    cut: { ic: '✂️', zh: '裁剪人員', match: (p, d) => d === 'cut', algo: 'cut', note: '效率＝裁剪日報當天的效率（整個裁剪部門同一個值，推算，不是個人計件）；沒來的日子不算。依《生產獎金辦法》2020.06：55% 起有獎金 $15，65% 起 $30，之後每多 5% 加 $5。' },
    iron: { ic: '♨️', zh: '整燙人員', match: (p, d) => IRON.test(txt(p)), algo: 'sew', note: '效率跟車縫走：有負責組（機修／品管一樣的 MECH LINES 或報告）就用那幾組的車縫效率，沒有就用全廠車縫平均；沒來的日子不算。推算，不是個人計件。' },
    pack: { ic: '🎁', zh: '包裝人員', match: (p, d) => PACK.test(txt(p)) && !IRON.test(txt(p)), algo: 'sew', note: '效率跟車縫走：有負責組就用那幾組的車縫效率，沒有就用全廠車縫平均；沒來的日子不算。推算，不是個人計件。' },
    fg: { ic: '📦', zh: '成品人員', match: (p, d) => d === 'fg' && !PACK.test(txt(p)) && !IRON.test(txt(p)), algo: '', note: '先列人員和出勤；成品倉效率（入庫／出貨件數、搬櫃數）以後再定。' },
    sample: { ic: '🧪', zh: '樣本人員', match: (p, d) => SAMPLE.test(txt(p)), algo: 'sample', note: '試算：樣品記錄裡「打樣人」是他的筆數、件數（不是 %）。打樣人要填工號或姓名才對得上。' }
  };
  function loadP() { return g.VRTPeople ? Promise.resolve(g.VRTPeople) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vrt-people-v1.js?v=20261231.d'; s.onload = () => res(g.VRTPeople); s.onerror = () => rej(new Error('vrt-people-v1.js')); document.head.appendChild(s); }); }
  function loadS() { return g.VRTSample ? Promise.resolve(g.VRTSample) : new Promise(res => { const s = document.createElement('script'); s.src = 'vrt-sample-v1.js?v=1.0.0'; s.onload = () => res(g.VRTSample || null); s.onerror = () => res(null); document.head.appendChild(s); }); }
  function css() {
    if (document.getElementById('dsCss')) return; const s = document.createElement('style'); s.id = 'dsCss';
    s.textContent = '.ds-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}.ds-c{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:10px;cursor:pointer;color:#0f172a}.ds-c:hover{border-color:#6366f1}.ds-h{display:flex;gap:8px;align-items:center}.ds-ph{width:46px;height:46px;flex:0 0 46px;border-radius:12px;background:#e2e8f0 center/cover;display:flex;align-items:center;justify-content:center;font-size:20px}' +
      '.ds-k{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center;margin-top:6px}.ds-k div{background:#f1f5f9;border-radius:10px;padding:5px}.ds-k b{display:block;font-size:17px}.ds-k span{font-size:11px;color:#64748b}.ds-k b.ok{color:#059669}.ds-k b.hi{color:#b45309}' +
      '.ds-note{background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;padding:8px 12px;font-size:12.5px;line-height:1.6;margin-bottom:10px;color:#0f172a}.ds-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px}.ds-bar button{border:1px solid #cbd5e1;background:#fff;border-radius:99px;padding:5px 12px;cursor:pointer;font:inherit}.ds-bar button.on{background:#4f46e5;color:#fff;border-color:#4f46e5}.ds-bar input{font:inherit;padding:5px 8px;border:1px solid #cbd5e1;border-radius:8px}' +
      '.ds-m{position:fixed;inset:0;background:rgba(15,23,42,.5);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px}.ds-m>div{background:#fff;color:#0f172a;border-radius:16px;max-width:760px;width:100%;max-height:90vh;overflow:auto;padding:14px}.ds-m table{width:100%;border-collapse:collapse;font-size:12.5px}.ds-m td,.ds-m th{padding:5px 7px;border-bottom:1px solid #eef2f7;text-align:left}.ds-grp{margin:12px 0 6px;font-weight:800;color:#334155}';
    document.head.appendChild(s);
  }
  const ST = {};
  function range(per, day) {
    if (per === 'd') return [day, day];
    if (per === 'w') { const t = new Date(day + 'T00:00:00Z'), wd = (t.getUTCDay() + 6) % 7, a = addD(day, -wd); return [a, addD(a, 6)]; }
    if (per === 'm') { const y = +day.slice(0, 4), m = +day.slice(5, 7), ld = new Date(Date.UTC(y, m, 0)).getUTCDate(); return [day.slice(0, 7) + '-01', day.slice(0, 7) + '-' + String(ld).padStart(2, '0')]; }
    return [day.slice(0, 4) + '-01-01', day.slice(0, 4) + '-12-31'];
  }
  const bonusCut = v => v == null || v < 55 ? 0 : v >= 65 ? 30 + 5 * Math.floor((v - 65) / 5) : 15 + 5 * Math.floor((v - 55) / 5);
  async function render(box, key) {
    if (!box) return; const D = DEFS[key]; if (!D) { box.innerHTML = '?'; return; } css();
    const st = ST[key] || (ST[key] = { per: 'm', day: today() }); const [a, b0] = range(st.per, st.day), b = b0 > today() ? today() : b0;
    box.innerHTML = '<p style="color:#64748b">⏳ 讀取' + D.zh + '、出勤…</p>';
    let P; try { P = await loadP(); await P.loadCloud(); } catch (e) { box.innerHTML = '<p>⚠ ' + E(e.message || e) + '</p>'; return; }
    const HR = await P.loadHR(), map = P.groupMap(), t0 = today();
    const ppl = (HR.people || []).filter(p => {
      const inRoster=st.former ? !!(P.formerOn(p,t0)) : st.per==='d'&&st.day===t0 ? P.activeOn(p,t0) : P.employedDuring(p,a,b);
      return inRoster&&D.match(p,P.deptOf(p,map));
    });
    ppl.sort((x, y) => String(x.grp || '').localeCompare(String(y.grp || ''), undefined, { numeric: true }) || String(x.id).localeCompare(String(y.id), undefined, { numeric: true }));
    let S = null; if (D.algo === 'sample') { try { const SM = await loadS(); if (SM) { if (SM.load) await SM.load(); S = (SM.rows ? SM.rows() : []).filter(r => !r.deleted); } } catch (_) { S = null; } }
    const per = [['d', '日'], ['w', '週'], ['m', '月'], ['y', '年']];
    let h = '<div class="ds-bar">' + per.map(([k, l]) => '<button data-per="' + k + '" class="' + (st.per === k ? 'on' : '') + '">' + l + '</button>').join('') +
      '<input type="date" data-day value="' + E(st.day) + '" max="' + t0 + '"><label><input type="checkbox" data-former '+(st.former?'checked':'')+'> 離職人員</label><b style="margin-left:6px">' + E(a) + ' ～ ' + E(b0) + '</b></div>';
    h += '<div class="ds-note">' + D.ic + ' <b>' + D.zh + ' ' + ppl.length + ' 人</b>（PSJHR 工號與任職日期）。<br>📏 ' + E(D.note) + '</div>';
    if (!ppl.length) { box.innerHTML = h + '<p>這次查詢沒有符合的人員（組別／職位要有 ' + E({ cut: 'CUT', iron: 'IRON／PRESS', pack: 'PACK', fg: 'FINISHED GOODS／FG', sample: 'SAMPLE' }[key]) + ' 字樣）。</p>'; bind(); return; }
    const L = ppl.map(p => ({ p })); const grps = [...new Set(ppl.map(p => p.grp || '—'))];
    const lab = D.algo === 'cut' || D.algo === 'sew' ? ['期間效率', '今年平均', '出勤天數'] : D.algo === 'sample' ? ['期間打樣筆數', '件數', '出勤天數'] : ['效率', '今年出勤', '期間出勤'];
    const card = (x, i) => '<div class="ds-c" data-i="' + i + '"><div class="ds-h"><div class="ds-ph" data-ph="' + E(x.p.id) + '">👤</div><div style="flex:1;min-width:0"><b>' + E(x.p.name || x.p.en || x.p.id) + '</b><div style="font-size:11.5px;color:#64748b">' + E(x.p.id) + ' · ' + E(x.p.pos || x.p.grp || '') + (x.p.exit?' · 離職 '+E(x.p.exit):'') + '</div></div></div>' +
      '<div class="ds-k"><div><b data-f="a">…</b><span>' + lab[0] + '</span></div><div><b data-f="b">…</b><span>' + lab[1] + '</span></div><div><b data-f="c">…</b><span>' + lab[2] + '</span></div></div></div>';
    let idx = 0; h += grps.map(gp => '<div class="ds-grp">' + E(gp) + ' <small style="color:#64748b">' + ppl.filter(p => (p.grp || '—') === gp).length + ' 人</small></div><div class="ds-g">' + L.filter(x => (x.p.grp || '—') === gp).map(x => { x.i = idx++; return card(x, x.i); }).join('') + '</div>').join('');
    box.innerHTML = h; const LL = L.slice().sort((x, y) => x.i - y.i); bind();
    box.querySelectorAll('[data-i]').forEach(c => c.onclick = () => open(LL[+c.dataset.i], key, a, b0, S));
    box.querySelectorAll('[data-ph]').forEach(async el => { try { const d = await P.photo(el.dataset.ph); if (d && el.isConnected) { el.style.backgroundImage = 'url("' + d + '")'; el.textContent = ''; } } catch (_) {} });
    const yA = st.day.slice(0, 4) + '-01-01';
    for (const x of LL) {
      const c = box.querySelector('[data-i="' + x.i + '"]'); if (!c || !c.isConnected) return; const f = k => c.querySelector('[data-f="' + k + '"]');
      await new Promise(r => setTimeout(r, 0));
      try {
        const att = await P.attRange(x.p.id, a, b); x.att = att.filter(([d, o]) => o && (o.tin || o.tout || o.hrs > 0)).length;
        if (D.algo === 'cut' || D.algo === 'sew') {
          const pp = Object.assign({}, x.p, { d: D.algo === 'cut' ? 'cut' : P.deptOf(x.p, P.groupMap()), role: P.roleOf(x.p), line: P.lineOf(x.p) });
          x.R = await P.effPerson(pp, yA < a ? yA : a, b);
          const inP = x.R.rows.filter(r => r.d >= a && r.d <= b && r.eff != null && r.present !== false && !r.stop);
          x.eff = inP.length ? inP.reduce((s, r) => s + r.eff, 0) / inP.length : null;
          const ys = x.R.rows.filter(r => r.d >= yA && r.eff != null && r.present !== false && !r.stop); x.effY = ys.length ? ys.reduce((s, r) => s + r.eff, 0) / ys.length : null;
          f('a').textContent = pc(x.eff); f('a').className = D.algo === 'cut' ? (x.eff >= 65 ? 'hi' : x.eff >= 55 ? 'ok' : '') : (x.eff >= 45 ? 'ok' : ''); f('b').textContent = pc(x.effY); f('c').textContent = x.att || '—';
        } else if (D.algo === 'sample') {
          const ids = [U(x.p.id), U(+x.p.id)], nm = U(x.p.name || x.p.en || ''); x.S = (S || []).filter(r => r.date >= a && r.date <= b0 && r.maker && (ids.includes(U(String(r.maker).trim())) || (nm && U(r.maker).includes(nm))));
          f('a').textContent = S ? x.S.length : '—'; f('b').textContent = S ? x.S.reduce((s, r) => s + (+r.qty || 0), 0) : '—'; f('c').textContent = x.att || '—';
        } else {
          const ay = await P.attRange(x.p.id, yA, b); x.attY = ay.filter(([d, o]) => o && (o.tin || o.tout || o.hrs > 0)).length;
          f('a').textContent = '待定'; f('a').style.fontSize = '13px'; f('b').textContent = x.attY || '—'; f('c').textContent = x.att || '—';
        }
      } catch (e) { f('a').textContent = '—'; }
    }
    function bind() {
      box.querySelectorAll('[data-per]').forEach(bt => bt.onclick = () => { st.per = bt.dataset.per; render(box, key); });
      const former=box.querySelector('[data-former]');if(former)former.onchange=()=>{st.former=former.checked;render(box,key);};
      const di = box.querySelector('[data-day]'); if (di) di.onchange = () => { st.day = di.value || today(); render(box, key); };
    }
  }
  function open(x, key, a, b, S) {
    if (!x) return; const D = DEFS[key], R = x.R || { months: [], rows: [] };
    const m = document.createElement('div'); m.className = 'ds-m'; let body = '';
    if (D.algo === 'cut' || D.algo === 'sew') {
      const cutA = D.algo === 'cut';
      body = '<p>期間 ' + E(a) + '～' + E(b) + ' 效率 <b>' + pc(x.eff) + '</b> · 今年平均 <b>' + pc(x.effY) + '</b>' + (cutA && x.eff != null ? ' · 依辦法估 <b>$' + bonusCut(x.eff) + '</b>' : '') + '</p>' +
        '<table><thead><tr><th>月份</th><th>平均效率</th><th>最高</th><th>有算天數</th><th>缺勤</th><th>達標</th></tr></thead><tbody>' + (R.months || []).map(mo => '<tr><td>' + E(mo.ym) + '</td><td><b>' + pc(mo.avg) + '</b></td><td>' + pc(mo.best) + '</td><td>' + mo.counted + '</td><td>' + (mo.absent || 0) + '</td><td>' + (cutA ? (mo.avg >= 55 ? '✅ $' + bonusCut(mo.avg) : '—') : (mo.avg >= 45 ? '✅' : '—')) + '</td></tr>').join('') + '</tbody></table>' +
        '<h4>每天</h4><table><thead><tr><th>日期</th><th>效率</th><th>出勤</th><th>工時</th></tr></thead><tbody>' + (R.rows || []).filter(r => r.d >= a && r.d <= b).slice().reverse().map(r => '<tr style="' + (r.present === false || r.stop ? 'opacity:.5' : '') + '"><td>' + E(r.d) + '</td><td>' + pc(r.eff) + '</td><td>' + (r.stop ? '🛑' : r.present === true ? '✅' : r.present === false ? '—' : '') + '</td><td>' + (r.hrs || '—') + '</td></tr>').join('') + '</tbody></table>';
    } else if (D.algo === 'sample') {
      body = '<p>期間 ' + E(a) + '～' + E(b) + ' 打樣 <b>' + (x.S ? x.S.length : 0) + '</b> 筆 · 出勤 ' + (x.att || 0) + ' 天</p><table><thead><tr><th>日期</th><th>種類</th><th>客戶</th><th>款號</th><th>件數</th><th>狀態</th></tr></thead><tbody>' +
        (x.S || []).slice().sort((p, q) => String(q.date).localeCompare(String(p.date))).map(r => '<tr><td>' + E(r.date) + '</td><td>' + E(r.kind || '') + '</td><td>' + E(r.cust || '') + '</td><td>' + E(r.style || '') + '</td><td>' + E(r.qty || '') + '</td><td>' + E(r.status || '') + '</td></tr>').join('') + '</tbody></table>' + (x.S && x.S.length ? '' : '<p style="color:#64748b">樣品記錄裡沒有寫他是打樣人（打樣人欄要填工號或姓名）。</p>');
    } else body = '<p>期間 ' + E(a) + '～' + E(b) + ' 出勤 <b>' + (x.att || 0) + '</b> 天 · 今年 ' + (x.attY || 0) + ' 天。效率算法待定。</p>';
    m.innerHTML = '<div><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">' + D.ic + ' ' + E(x.p.name || x.p.id) + ' · ' + E(x.p.id) + '</h3><button data-x>✕</button></div><p style="color:#64748b">' + E([x.p.grp, x.p.pos].filter(Boolean).join(' · ')) + ' · <a href="vrt_hub_v1.html#open=emp|' + encodeURIComponent(x.p.id) + '" target="_blank" rel="noopener">完整員工卡 ↗</a></p>' + body + '</div>';
    m.onclick = e => { if (e.target === m || e.target.hasAttribute('data-x')) m.remove(); }; document.body.appendChild(m);
  }
  g.VRTDeptStaff = { version: '1.1', render, DEFS, bonusCut };
})(window);
