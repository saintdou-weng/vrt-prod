/* VRT 主輔料 PO 參考 v1（2026-12-25 Paul：主料／輔料 PO 放採購單頁當參考比較；數字以 ERP 為準，這份只當參考，不寫 ERP）
   - parse(text, fileName)：把 PO PDF 的 OCR 文字拆成 PO 號、日期、交期、供應商、客戶單號參考、品項（ERP 料號、品名、數量、單位、單價、金額）
   - 頁面用 VRTPoRef.install(opts) 掛上：自動把收件匣裡的主輔料 PO（module poref）匯成參考表，按月份查，連照片、比庫存／入庫
   OCR 文字順序常被打亂，所以品項用「料號出現順序」配「數量順序」「單價順序」，金額用 數量×單價 重算，不信 OCR 的金額。 */
(function (root) {
  'use strict';
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const UNIT = '(Pcs?|Pieces?|Yds?|Yards?|Cones?|Kgs?|Sets?|Rolls?|Gross|Pairs?|Mtrs?|Meters?|M|Dozens?|Dz|Lbs?|Boxes|Box|Ctns?|Sheets?)';
  function pad(n) { return String(n).padStart(2, '0'); }
  function day(s) {
    s = String(s || '');
    let m = s.match(/(\d{1,2})[-\s\/.]([A-Za-z]{3})[A-Za-z]*[-\s\/.,]*(20\d{2})/);
    if (m && MON[m[2].toLowerCase()]) return m[3] + '-' + pad(MON[m[2].toLowerCase()]) + '-' + pad(m[1]);
    m = s.match(/(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
    if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
    m = s.match(/(\d{1,2})\/(\d{1,2})\/(20\d{2})/);
    if (m) return m[3] + '-' + pad(m[1]) + '-' + pad(m[2]);
    return '';
  }
  function num(s) { const n = Number(String(s || '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; }
  function price(s) { // "$0.01,60" → 0.016；"$0.0240" → 0.024
    const m = String(s).match(/^\$\s*(\d+(?:[.,]\d+)*)/); if (!m) return 0;
    let t = m[1]; if (t.indexOf('.') >= 0) t = t.replace(/,/g, ''); else t = t.replace(/,/g, '.');
    const n = Number(t); return Number.isFinite(n) ? n : 0;
  }
  function round(n, d) { const p = Math.pow(10, d); return Math.round(n * p) / p; }
  function parse(text, fileName) {
    const raw = String(text || '').replace(/\\([#\]*.])/g, '$1').replace(/\r/g, '');
    const tok = raw.split('\n').map(x => x.trim()).filter(Boolean);
    const all = tok.join('\n');
    const fnNo = (String(fileName || '').match(/po\s*#\s*(\d{3}-\d{2}|\d{5,7})/i) || [])[1] || '';
    let poNo = (all.match(/Order\s*No\.?\s*:?\s*(\d{5,7})/i) || all.match(/Purchase\s*Order\s*(?:No\.?)?\s*:\s*(\d{3}-\d{2}|\d{5,7})/i) || [])[1] || fnNo;
    const date = day((all.match(/(?:^|\n)\s*Date\s*:?\s*([^\n]+)/i) || [])[1]);
    const delivery = day((all.match(/Delivery\s*Date\s*:?\s*([^\n]+)/i) || [])[1]);
    let supplier = '';
    for (let i = 0; i < tok.length; i++) {
      const m = tok[i].match(/^To\s*:?\s*(.*)$/i);
      if (!m) continue;
      let s = m[1].trim();
      for (let j = i + 1; !s && j < Math.min(tok.length, i + 4); j++) if (/[A-Za-z]{3}/.test(tok[j]) && !/^(TEL|FAX|HP|Attn)\b/i.test(tok[j])) s = tok[j];
      supplier = s.replace(/\s+/g, ' ').replace(/[.,\s]+$/, ''); break;
    }
    const attn = ((all.match(/Attn\s*:?\s*([^\n]+)/i) || [])[1] || '').trim();
    const noteRaw = ((all.match(/Note\s*:?\s*([^\n]+)/i) || [])[1] || '').trim();
    const refs = [...new Set(noteRaw.split(/[,;\s]+/).map(x => x.trim()).filter(x => x && /\d/.test(x)))];
    // 本文：Approved By／Say total 之前（後面多是簽名、標籤圖稿，會重複料號）
    let end = tok.findIndex(x => /^Approved\s*By/i.test(x)); if (end < 0) end = tok.length;
    const body = tok.slice(0, end);
    const codes = [], qtys = [], prices = [];
    for (let i = 0; i < body.length; i++) {
      const t = body[i];
      const c = t.match(/^(?:\d{1,2}\s+)?([A-Z]{4}\d{4})\b\s*(.*)$/);
      if (c) {
        let desc = c[2].trim();
        if (!desc) { const n = body[i + 1] || ''; if (/[A-Za-z]{2}/.test(n) && !/^\$|^[\d,.]+\s*[A-Za-z]{0,4}$|^(Payment|Note|Total)\b/i.test(n)) desc = n; }
        codes.push({ code: c[1], desc: desc.replace(/\s+/g, ' ') });
        continue;
      }
      if (/^Total\b/i.test(t) || /^Say\s+total/i.test(t)) continue;
      let q = t.match(new RegExp('^([\\d,]+\\.\\d{1,3})\\s*' + UNIT + '\\.?$', 'i'));
      if (q) { qtys.push({ qty: num(q[1]), unit: q[2] }); continue; }
      q = t.match(/^([\d,]+\.\d{2})$/);
      const nx = body[i + 1] || '';
      const u = nx.match(new RegExp('^' + UNIT + '\\.?$', 'i'));
      if (q && u && prices.length < codes.length + 2) { qtys.push({ qty: num(q[1]), unit: u[1] }); i++; continue; }
      if (/^\$\s*\d/.test(t)) { const p = price(t); if (p > 0 && p < 1000) prices.push(p); }
    }
    const fabric = /^\d{3}-\d{2}$/.test(poNo) || (!codes.length && /fabric|construction|yarn/i.test(all));
    const lines = codes.map((c, i) => {
      const q = qtys[i] || { qty: 0, unit: '' }, p = prices[i] || 0;
      return { code: c.code, desc: c.desc, qty: q.qty, unit: q.unit, price: p, amount: round(q.qty * p, 2) };
    });
    const total = round(lines.reduce((s, l) => s + l.amount, 0), 2);
    const warn = [];
    if (!poNo) warn.push('沒讀到 PO 號');
    if (!date) warn.push('沒讀到日期');
    if (!fabric && !lines.length) warn.push('沒讀到品項');
    if (lines.some(l => !l.qty || !l.price)) warn.push('有品項缺數量或單價');
    return { poNo, date, month: date.slice(0, 7), delivery, supplier, attn, refs, noteRaw, kind: fabric ? '主料' : '輔料', lines, total, warn, fileName: String(fileName || '') };
  }
  const api = { parse, day, price };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.VRTPoRefParse = api;

  /* ───────── 頁面部分（只在瀏覽器）───────── */
  const g = root, TOOL = 'podelivery_poref', LSK = 'vrt_poref_v1';
  const E = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const F = (n, d) => (n == null || !isFinite(n)) ? '—' : Number(n).toLocaleString(undefined, { maximumFractionDigits: d == null ? 2 : d });
  let REC = [], TRIM = null, MONTH = '', OPEN = '', BUSY = false, MSG = '', opts = {};
  function gas() { return String((g.VRTPlatform && g.VRTPlatform.getGasUrl && g.VRTPlatform.getGasUrl()) || (opts.gas && opts.gas()) || '').trim(); }
  async function post(b) { const r = await fetch(gas(), { method: 'POST', body: JSON.stringify(b) }); const j = await r.json(); return j && j.data ? j.data : j; }
  function load() { try { REC = JSON.parse(localStorage.getItem(LSK) || '[]') || []; } catch (_) { REC = []; } }
  function save() { try { localStorage.setItem(LSK, JSON.stringify(REC)); } catch (_) { } }
  async function cloudPush() { try { if (gas() && g.VRTSmartSync) await g.VRTSmartSync.push({ url: gas(), tool: TOOL, records: REC, meta: { summary: { count: REC.length } }, resumeBuckets: true, onStatus: () => { } }); } catch (e) { console.warn('[poref push]', e); } }
  async function cloudPull() {
    try {
      if (!gas() || !g.VRTSmartSync) return;
      await g.VRTSmartSync.pull({ url: gas(), tool: TOOL, localRecords: REC, apply: async recs => { if (Array.isArray(recs)) { const m = new Map(REC.map(r => [r.id, r])); recs.forEach(r => { const o = m.get(r.id); if (!o || String(r.importedAt || '') >= String(o.importedAt || '')) m.set(r.id, r); }); REC = [...m.values()]; save(); } }, onStatus: () => { } });
    } catch (e) { console.warn('[poref pull]', e); }
  }
  /* 輔料收料紀錄（布料庫存頁的「輔料收發」雲端帳 fabricstock_trim）：只讀，不寫回 */
  async function loadTrim() {
    if (TRIM) return TRIM; TRIM = [];
    try {
      const months = [...new Set(REC.filter(r => r.kind === '輔料' && r.month).map(r => r.month))].sort();
      if (!months.length) return TRIM;
      const m = await fetch(gas() + '?action=smartManifest&tool=fabricstock_trim').then(r => r.json()).then(j => j.data || j);
      const hs = (m && m.hashes) || {};
      for (const k of Object.keys(hs).filter(k => /^m:\d{4}-\d{2}$/.test(k) && k.slice(2) >= months[0])) {
        const b = await fetch(gas() + '?action=smartBucket&tool=fabricstock_trim&bucket=' + encodeURIComponent(k) + '&hash=' + hs[k]).then(r => r.json()).then(j => j.data || j);
        (b.records || []).forEach(x => { if (!x.voided && x.movement === 'receipt') TRIM.push({ d: x.date, c: String(x.itemCode || '').toUpperCase(), q: +x.quantity || 0, u: x.unit, po: String(x.po || '').replace(/[^0-9-]/g, '') }); });
      }
      TRIM.last = TRIM.reduce((a, x) => x.d > a ? x.d : a, '');
    } catch (e) { console.warn('[poref trim]', e); }
    return TRIM;
  }
  function received(rec, line) {
    if (!TRIM || !TRIM.length) return null;
    const hit = TRIM.filter(x => x.c === line.code && (x.po === rec.poNo || (!x.po && x.d >= rec.date)));
    return { q: hit.reduce((s, x) => s + x.q, 0), last: hit.reduce((a, x) => x.d > a ? x.d : a, '') };
  }
  function upsert(r) {
    const id = 'PO-' + r.poNo, o = REC.find(x => x.id === id);
    if (o && o.contentHash && o.contentHash === r.contentHash) return false;
    const rev = /rev/i.test(r.fileName) ? 1 : 0, orev = o && /rev/i.test(o.fileName) ? 1 : 0;
    if (o && orev > rev) return false; // 已有 Rev 版，不被舊版蓋掉
    const keep = REC.filter(x => x.id !== id); keep.push(Object.assign({ id }, r)); REC = keep; return true;
  }
  async function fileB64(row) { const d = await post({ action: 'inboxFile', id: row.id }); if (!d || d.ok === false) throw new Error((d && d.error) || 'inboxFile failed'); return d; }
  function b64File(d) { const bin = atob(d.base64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new File([u], d.fileName, { type: d.mime || '' }); }
  /* 收件匣（module poref）自動匯入：PDF → OCR → 拆欄位；布料採購表 xlsx → 頁面原本的「布料 PO 匯入」 */
  async function importInbox(manual) {
    if (BUSY || !gas()) return; BUSY = true; let n = 0, bad = 0;
    try {
      const L = await post({ action: 'inboxList', module: 'poref', status: 'all', limit: 200 });
      const rows = ((L && (L.rows || L.items)) || []).filter(x => x.module === 'poref' && (x.status === 'review' || x.status === 'pending'));
      for (const x of rows.slice(0, manual ? 60 : 12)) {
        try {
          MSG = '⏳ 匯入 ' + x.fileName; paint();
          if (/\.pdf$/i.test(x.fileName)) {
            const d = await post({ action: 'inboxOcrText', id: x.id });
            if (!d || d.ok === false) throw new Error((d && d.error) || 'OCR failed');
            const r = parse(d.text, x.fileName);
            if (!r.poNo) throw new Error('沒讀到 PO 號');
            r.inboxId = x.id; r.driveId = x.driveId || ''; r.contentHash = x.contentHash || ''; r.receivedAt = x.receivedAt || ''; r.importedAt = new Date().toISOString();
            upsert(r);
          } else if (/\.xlsx?$/i.test(x.fileName) && typeof g.fabPoFiles511 === 'function' && typeof g.fabPoConfirm511 === 'function') {
            await g.fabPoFiles511([b64File(await fileB64(x))]);
            await g.fabPoConfirm511();
          } else continue;
          await post({ action: 'inboxDone', id: x.id, status: 'done', note: '已匯入主輔料 PO 參考表（數字以 ERP 為準）' });
          n++;
        } catch (e) { bad++; console.warn('[poref import]', x.fileName, e); }
      }
      if (n) { save(); await cloudPush(); TRIM = null; }
      MSG = n || bad ? ('✓ 匯入 ' + n + ' 個 PO 檔' + (bad ? '｜⚠ ' + bad + ' 個沒讀到，保留在收件匣' : '')) : (manual ? '收件匣沒有新的 PO 檔' : '');
    } catch (e) { MSG = '⚠ ' + e.message; }
    BUSY = false; paint();
  }
  function fabLines(poNo) { const all = (g.FABPO511 || (typeof FABPO511 !== 'undefined' ? FABPO511 : [])) || []; return all.filter(r => String(r.fabricPO || '').replace(/\s+/g, '') === poNo); }
  function panelHtml() {
    const months = [...new Set(REC.map(r => r.month).filter(Boolean))].sort().reverse();
    if (!MONTH || (MONTH !== 'all' && months.indexOf(MONTH) < 0)) MONTH = months[0] || 'all';
    const list = REC.filter(r => MONTH === 'all' || r.month === MONTH).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.poNo).localeCompare(String(a.poNo)));
    const tot = list.reduce((s, r) => s + (+r.total || 0), 0), nT = list.filter(r => r.kind === '輔料').length;
    const chips = months.map(m => `<button class="btn btn-sm ${m === MONTH ? 'btn-p' : ''}" data-poref-m="${m}">${m}</button>`).join(' ') + ` <button class="btn btn-sm ${MONTH === 'all' ? 'btn-p' : ''}" data-poref-m="all">全部</button>`;
    const rows = list.map(r => {
      const open = OPEN === r.id;
      let sub = '';
      if (open) {
        let items = '';
        if (r.kind === '主料') {
          const fl = fabLines(r.poNo);
          items = fl.length ? `<table><thead><tr><th>ERP 料號／TCF</th><th>客戶 PO</th><th>QTY/YDS</th><th>到廠</th><th>📷</th></tr></thead><tbody>${fl.map(l => `<tr><td>${E(l.erpCode || '')}<br><span style="color:var(--muted)">${E(l.fabricItem || '')}</span></td><td>${E((l.customerPORefs || []).join(', '))}</td><td style="text-align:right">${F(l.qtyYds, 0)}</td><td>${E(l.fabArrival || '')}</td><td>${l.fabricItem ? `<button class="btn btn-sm" data-poref-ph="fabric|${E(l.fabricItem)}|${E(l.erpCode || l.fabricItem)}">📷</button>` : ''}</td></tr><tr class="poref-ph" data-for="fabric|${E(l.fabricItem)}" style="display:none"><td colspan="5"></td></tr>`).join('')}</tbody></table>` : `<div style="color:var(--muted)">布料品項從布料採購表（NEW PO#…xlsx）來；收件匣收到後會自動匯入，這張單的品項還沒進來。</div>`;
        } else {
          items = `<table><thead><tr><th>ERP 料號</th><th>品名</th><th>訂購量</th><th>單價 US$</th><th>金額 US$</th><th>已收料</th><th>未收</th><th>📷</th></tr></thead><tbody>${r.lines.map(l => { const rc = received(r, l); return `<tr><td>${E(l.code)}</td><td>${E(l.desc)}</td><td style="text-align:right">${F(l.qty, 0)} ${E(l.unit)}</td><td style="text-align:right">${F(l.price, 4)}</td><td style="text-align:right">${F(l.amount)}</td><td style="text-align:right">${rc ? F(rc.q, 0) + (rc.last ? `<br><span style="color:var(--muted)">${rc.last}</span>` : '') : '—'}</td><td style="text-align:right">${rc ? F(Math.max(0, l.qty - rc.q), 0) : '—'}</td><td><button class="btn btn-sm" data-poref-ph="accessory|${E(l.code)}|${E(l.code + ' · ' + l.desc)}">📷</button></td></tr><tr class="poref-ph" data-for="accessory|${E(l.code)}" style="display:none"><td colspan="8"></td></tr>`; }).join('')}</tbody></table>`;
          if (TRIM && TRIM.last) items += `<div style="font-size:11px;color:var(--muted);margin-top:4px">已收料來自布料庫存頁的輔料收料紀錄（最新到 ${TRIM.last}）；比對 PO 號＋料號。</div>`;
        }
        sub = `<tr><td colspan="9" style="background:var(--bg2,#f7f7f9)"><div style="font-size:12px;margin-bottom:6px">${r.attn ? 'Attn：' + E(r.attn) + '　' : ''}${r.noteRaw ? 'Note：' + E(r.noteRaw) : ''}${r.warn && r.warn.length ? `　<b style="color:#b45309">⚠ ${E(r.warn.join('、'))}，請開檔核對</b>` : ''}</div>${items}</td></tr>`;
      }
      const link = r.driveId ? `<a href="https://drive.google.com/file/d/${encodeURIComponent(r.driveId)}/view" target="_blank" rel="noopener">📄</a>` : '';
      return `<tr data-poref-row="${E(r.id)}" style="cursor:pointer"><td>${E(r.date)}</td><td><b>${E(r.poNo)}</b>${/rev/i.test(r.fileName) ? ' <span class="badge">Rev</span>' : ''}</td><td>${E(r.supplier)}</td><td>${r.kind === '主料' ? '🧵 主料' : '🧷 輔料'}</td><td style="text-align:right">${r.kind === '主料' ? fabLines(r.poNo).length || '—' : r.lines.length}</td><td style="text-align:right">${r.total ? F(r.total) : '—'}</td><td>${E(r.delivery || '')}</td><td>${E((r.refs || []).join(', '))}</td><td>${link}${r.warn && r.warn.length ? ' ⚠' : ''}</td></tr>${sub}`;
    }).join('');
    return `<div class="panel" id="porefPanel" style="margin-top:18px"><h3>📦 主輔料採購單（參考） · ${list.length} 張 · 輔料 ${nT}／主料 ${list.length - nT} · US$ ${F(tot)}</h3>
<div style="font-size:12px;color:var(--muted);margin-bottom:8px">收件匣的主輔料 PO 會自動匯進這裡；只當參考，數量和金額以 ERP 為準，不寫回 ERP。點一張單看品項、已收料和照片。</div>
<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px">${chips} <button class="btn btn-sm" data-poref-act="import">⟳ 從收件匣匯入</button> <span style="font-size:12px">${E(MSG)}</span></div>
<div class="tablewrap"><table><thead><tr><th>日期</th><th>PO#</th><th>供應商</th><th>種類</th><th>品項</th><th>金額 US$</th><th>交期</th><th>客戶單號參考</th><th>檔案</th></tr></thead><tbody>${rows || '<tr><td colspan="9" style="color:var(--muted)">還沒有資料</td></tr>'}</tbody></table></div></div>`;
  }
  function paint() {
    const host = document.getElementById('porefHost'); if (!host) return;
    host.innerHTML = panelHtml();
  }
  function bind() {
    document.addEventListener('click', async e => {
      const t = e.target.closest('[data-poref-m],[data-poref-act],[data-poref-row],[data-poref-ph]'); if (!t || !t.closest('#porefPanel')) return;
      if (t.dataset.porefM) { MONTH = t.dataset.porefM; OPEN = ''; paint(); return; }
      if (t.dataset.porefAct === 'import') { importInbox(true); return; }
      if (t.dataset.porefPh) {
        e.stopPropagation();
        const [dom, key, name] = t.dataset.porefPh.split('|'), tr = t.closest('table').querySelector(`tr.poref-ph[data-for="${dom}|${key}"]`);
        if (!tr) return; const show = tr.style.display === 'none'; tr.style.display = show ? '' : 'none';
        if (show && g.VRTPhotos && !tr.dataset.mounted) { tr.dataset.mounted = '1'; g.VRTPhotos.mount(tr.firstElementChild, { domain: dom, key, name }); }
        else if (show && !g.VRTPhotos) tr.firstElementChild.textContent = '照片模組沒有載入';
        return;
      }
      if (t.dataset.porefRow) { if (e.target.closest('a')) return; OPEN = OPEN === t.dataset.porefRow ? '' : t.dataset.porefRow; paint(); if (OPEN) { const r = REC.find(x => x.id === OPEN); if (r && r.kind === '輔料' && !TRIM) { await loadTrim(); paint(); } } }
    });
  }
  function install(o) {
    opts = o || {}; load(); bind();
    setTimeout(async () => { await cloudPull(); paint(); await importInbox(false); }, opts.delay || 4000);
  }
  g.VRTPoRef = { install, paint, html: panelHtml, importInbox, parse, _rec: () => REC, _trim: loadTrim };
})(typeof window !== 'undefined' ? window : globalThis);
