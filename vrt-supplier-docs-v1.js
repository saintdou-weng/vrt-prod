/* VRT 供應商出貨／品質文件（參考）v1（2026-12-29 Paul：「加參考區」）
   - 供應商的發票、裝箱單、提單、色差表、驗貨報告只當參考；採購、入庫、庫存、應付、QC 的正式數字一律以 ERP／VRT 自己的紀錄為準，這裡不寫回。
   - 同一份資料只存一處（雲端 podelivery_supdocs），PO 交期頁（待布料）和胚布中心（大江交期）都讀這一份，PSJERP 採購／進貨卡只讀。
   - 純函式（node 可測）：parseTcInvoice(XLSX, wb)、parseMoritoText(text)、batchKey(fileName)、docType(fileName)、mergeBatch(old, add)
   - 頁面：VRTSupDocs.install({host:'supdocHost'})；VRTSupDocs.html() 給頁面嵌入。收件匣裡認得的供應商文件會自動收進來，雲端存好才標已處理。 */
(function (root) {
  'use strict';
  const num = v => { const n = Number(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
  const r2 = n => Math.round(n * 100) / 100;
  const MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
  const pad = n => String(n).padStart(2, '0');
  function day(s) {
    s = String(s || '').toUpperCase();
    let m = s.match(/([A-Z]{3})[A-Z]*\.?\s*(\d{1,2}),?\s*(20\d{2})/); if (m && MON[m[1]]) return m[3] + '-' + pad(MON[m[1]]) + '-' + pad(m[2]);
    m = s.match(/(20\d{2})-([A-Z]{3})-(\d{1,2})/); if (m && MON[m[2]]) return m[1] + '-' + pad(MON[m[2]]) + '-' + pad(m[3]);
    m = s.match(/(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})/); if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
    return '';
  }
  /* 檔名 → 哪一批（同一批的發票、提單、色卡、驗貨報告放在一起） */
  function batchKey(fileName, receivedAt) {
    const n = String(fileName || '').toUpperCase().replace(/_/g, ' ');
    let m = n.match(/TCVRT[-\s]?(\d{6})/); if (m) return 'TCVRT-' + m[1];
    m = n.match(/ETD\s*([A-Z]{3})[A-Z]*\.?\s*(\d{1,2})\s*(20\d{2}).*MORITO/); if (m && MON[m[1]]) return 'MORITO-ETD-' + m[3] + '-' + pad(MON[m[1]]) + '-' + pad(m[2]);
    // 檔名沒寫年份：用收件日推（1 月收到 12 月的船＝前一年；12 月收到 1 月的船＝後一年）
    m = n.match(/ETD\s*([A-Z]{3})[A-Z]*\.?\s*(\d{1,2})(?!\d).*MORITO/); const at = String(receivedAt || '').match(/^(20\d{2})-(\d{2})/);
    if (m && MON[m[1]] && at) { const gap = MON[m[1]] - Number(at[2]), y = Number(at[1]) + (gap > 2 ? -1 : gap < -9 ? 1 : 0); return 'MORITO-ETD-' + y + '-' + pad(MON[m[1]]) + '-' + pad(m[2]); }
    return '';
  }
  function docType(fileName) {
    const n = String(fileName || '').toUpperCase();
    if (/COLOU?R\s*SHEET/.test(n)) return 'color';
    if (/INSPECTION/.test(n)) return 'inspection';
    if (/PACKING/.test(n)) return 'packing';
    if (/\bB\s*\/?\s*L\b|\bBL[\s._]/.test(n) || /\bBL\.PDF$/.test(n)) return 'bl';
    if (/INVOICE/.test(n) || /TCVRT[-\s]?\d{6}\.XLSX?$/.test(n)) return 'invoice';
    return 'other';
  }
  /* 大江 TCVRT 發票 Excel（分頁 IV＝發票、PAKG＝裝箱單） */
  function parseTcInvoice(X, wb) {
    const sh = wb.Sheets['IV'] || wb.Sheets[wb.SheetNames.find(n => /^IV|INVOICE/i.test(n)) || ''];
    if (!sh) throw new Error('沒有發票分頁');
    const rows = X.utils.sheet_to_json(sh, { header: 1, raw: true, defval: '' });
    const out = { supplier: '', invoice: '', invoiceDate: '', vessel: '', currency: 'USD', lines: [], total: null, warn: [] };
    let desc = [];
    for (const r of rows) {
      const t = r.map(x => typeof x === 'string' ? x.trim() : x), j = t.filter(x => x !== '').join(' ');
      if (!out.supplier && /CO\.,?\s*LTD/i.test(j) && !/VANTAGE/i.test(j)) out.supplier = String(t.find(x => /LTD/i.test(String(x))) || '').trim();
      if (t[0] === 'No.' || /^No\.?$/.test(String(t[0]))) { out.invoice = String(t.find(x => /TCVRT/i.test(String(x))) || out.invoice); const d = t.filter(x => x !== '').pop(); out.invoiceDate = day(d) || out.invoiceDate; }
      const pi = t.indexOf('per'); if (pi >= 0 && !out.vessel) out.vessel = String(t[pi + 1] || '');
      const qtyIdx = t.findIndex((x, i) => i >= 5 && typeof x === 'number');
      const unitAt = qtyIdx >= 0 ? String(t[qtyIdx + 1] || '').toUpperCase() : '';
      if (typeof t[4] === 'string' && t[4] && !/^-+$/.test(t[4])) desc.push(t[4]);
      if (qtyIdx >= 0 && /^(YDS?|PCS|M|KGS?)$/.test(unitAt) && t[4] !== '') {
        const nums = t.slice(qtyIdx + 2).filter(x => typeof x === 'number');
        const d = desc.join(' ').replace(/\s+/g, ' ');
        const code = (d.match(/\b(\d{3}-\d{2}[A-Z0-9#\-]*)/) || [])[1] || '';
        const po = (code.match(/^(\d{3}-\d{2})/) || d.match(/PO#\s*(\d+)/i) || [])[1] || '';
        out.lines.push({ supplierPo: po, code: code || (d.match(/PO#\s*\d+[^]*/i) || [d])[0].slice(0, 60), desc: d.slice(0, 160), color: ((d.match(/COLOR:\s*(.+)$/i) || [])[1] || '').trim(), width: num((d.match(/WIDTH:\s*([\d.]+)/i) || [])[1]) || null, oz: num((d.match(/FABRIC WEIGHT:\s*([\d.]+)/i) || [])[1]) || null, qty: t[qtyIdx], unit: unitAt.replace(/^YD$/, 'YDS'), price: nums[0] == null ? null : nums[0], amount: nums[1] == null ? null : nums[1] });
        desc = []; continue;
      }
      if (qtyIdx >= 0 && t[4] === '' && /^(YDS?)$/.test(unitAt)) { const nums = t.slice(qtyIdx + 2).filter(x => typeof x === 'number'); out.total = { qty: t[qtyIdx], unit: 'YDS', amount: nums.length ? nums[nums.length - 1] : null }; }
    }
    const pk = wb.Sheets['PAKG'] ? X.utils.sheet_to_json(wb.Sheets['PAKG'], { header: 1, raw: true, defval: '' }) : [];
    out.rolls = pk.filter(r => /^L\d{4}$/.test(String(r[0]).trim())).length || null;
    const yds = r2(out.lines.filter(l => l.unit === 'YDS').reduce((s, l) => s + num(l.qty), 0)), amt = r2(out.lines.reduce((s, l) => s + num(l.amount), 0));
    out.totalQty = yds; out.qtyUnit = 'YDS'; out.totalAmount = amt;
    if (!out.lines.length) out.warn.push('沒讀到品項');
    if (out.total && (r2(out.total.qty) !== yds || (out.total.amount != null && r2(out.total.amount) !== amt))) out.warn.push('品項加總和發票合計不符');
    for (const l of out.lines) if (l.price != null && l.amount != null && Math.abs(r2(num(l.qty) * num(l.price)) - r2(l.amount)) > 0.05) out.warn.push('有一行數量×單價≠金額');
    return out;
  }
  /* Morito 發票（PDF 轉文字）：ORDER NO. 區塊 → 料號、數量、每 1000、單價、金額。合計對不上就整份待核，不填品項。 */
  function parseMoritoText(text) {
    const s = String(text || '').replace(/\r/g, '');
    const out = { supplier: 'Morito Scovill HK', invoice: (s.match(/No:\s*(F\d{6,})/i) || [])[1] || '', invoiceDate: day((s.match(/DATE\s*:\s*([^\n]+)/i) || [])[1]), currency: 'USD', lines: [], warn: [] };
    out.etd = day((s.match(/SAILING ON\/ABT\s*:\s*([^\n]+)/i) || [])[1]);
    out.bl = (s.match(/B\/L NO\.?\s*:\s*([A-Z0-9]+)/i) || [])[1] || '';
    out.vessel = ((s.match(/VESSEL#\s*([^\n]+?)(?:\s{2,}|\n|$)/i) || [])[1] || '').replace(/\//g, ' ').trim();
    let po = '';
    for (const line of s.split('\n')) {
      const o = line.match(/ORDER NO\.?\s*(\d{5,7})/i); if (o) { po = o[1]; continue; }
      const m = line.match(/^\s*([0-9]{2}[A-Z0-9]{2,}-\d{4})\s+([\d,]+)\s+(1000|100|1)\s+([\d.]+)\s+([\d,]+\.\d{2})\s*$/);
      if (m && po) out.lines.push({ supplierPo: po, code: m[1], qty: num(m[2]), unit: 'PCS', per: num(m[3]), price: num(m[4]), amount: num(m[5]) });
    }
    const tot = s.match(/\n\s*TOTAL\s+([\d,]+)\s+PCS\.?\s+USD\s+([\d,]+\.\d{2})/i);
    out.totalQty = out.lines.reduce((a, l) => a + l.qty, 0); out.qtyUnit = 'PCS'; out.totalAmount = r2(out.lines.reduce((a, l) => a + l.amount, 0));
    if (!out.lines.length) out.warn.push('沒讀到品項');
    else if (!tot) out.warn.push('沒讀到發票合計');
    else if (num(tot[1]) !== out.totalQty || r2(num(tot[2])) !== out.totalAmount) out.warn.push('品項加總和發票合計不符');
    for (const l of out.lines) if (Math.abs(r2(l.qty / (l.per || 1) * l.price) - l.amount) > 0.05) out.warn.push('有一行數量×單價≠金額');
    if (out.warn.length) out.lines = [];
    return out;
  }
  /* 合併：同一批的新文件只加不刪；人工／核對過的欄位（erp、qc、notes）不被自動匯入蓋掉 */
  function mergeBatch(old, add) {
    if (!old) return Object.assign({ docs: [] }, add);
    const o = Object.assign({}, old), docs = (old.docs || []).slice();
    for (const d of add.docs || []) if (!docs.some(x => (x.contentHash && x.contentHash === d.contentHash) || (x.inboxId && x.inboxId === d.inboxId))) docs.push(d);
    o.docs = docs;
    const lockedLines = old.erp && /matched|in-transit/.test(old.erp.status || '');
    for (const k of ['supplier', 'kind', 'invoice', 'invoiceDate', 'etd', 'eta', 'vessel', 'bl', 'container', 'currency', 'totalQty', 'qtyUnit', 'totalAmount', 'rolls', 'month'])
      if ((o[k] == null || o[k] === '') && add[k] != null && add[k] !== '') o[k] = add[k];
    const took = !lockedLines && add.lines && add.lines.length && !(old.lines || []).length;
    if (took) o.lines = add.lines;
    o.warn = took ? (add.warn || []).slice() : [...new Set([...(old.warn || []), ...(add.warn || [])])];
    // 色差表、驗貨報告已經收到，就不再寫「還沒收到」
    if (old.qc && Array.isArray(old.qc.items) && docs.some(d => d.type === 'color' || d.type === 'inspection')) {
      const items = old.qc.items.filter(i => !/還沒收到/.test(i)); if (items.length !== old.qc.items.length) o.qc = Object.assign({}, old.qc, { items });
    }
    return o;
  }
  /* 把一份文件收進資料列（網頁和自動匯入共用）；沒有變化回傳 null */
  function applyDoc(records, key, add, now) {
    const o = records.find(r => r.id === 'SD-' + key || (r.docKeys || []).indexOf(key) >= 0);
    const n = mergeBatch(o, Object.assign({ id: 'SD-' + key, docKeys: [key] }, add));
    if (o && JSON.stringify(o) === JSON.stringify(Object.assign({}, n, { updatedAt: o.updatedAt }))) return null;
    n.updatedAt = now; return { old: o || null, record: n, records: records.filter(r => r !== o).concat([n]) };
  }
  const api = { applyDoc, parseTcInvoice, parseMoritoText, batchKey, docType, mergeBatch, day };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.VRTSupDocsParse = api;

  /* ───────── 頁面部分（只在瀏覽器）───────── */
  const g = root, TOOL = 'podelivery_supdocs', LSK = 'vrt_supdocs_v1';
  const E = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const F = (n, d) => (n == null || n === '' || !isFinite(n)) ? '—' : Number(n).toLocaleString(undefined, { maximumFractionDigits: d == null ? 2 : d });
  const TYPE = { invoice: '發票', packing: '裝箱單', bl: '提單', color: '色差表', inspection: '驗貨報告', other: '其他' };
  let REC = [], OPEN = '', BUSY = false, MSG = '', opts = {}, Q = '';
  function gas() { return String((g.VRTPlatform && g.VRTPlatform.getGasUrl && g.VRTPlatform.getGasUrl()) || (g.VRT_DEPLOY_CONFIG && g.VRT_DEPLOY_CONFIG.gasUrl) || '').trim(); }
  async function post(b) { const r = await fetch(gas(), { method: 'POST', body: JSON.stringify(b) }); const j = await r.json(); return j && j.data ? j.data : j; }
  function load() { try { REC = JSON.parse(localStorage.getItem(LSK) || '[]') || []; } catch (_) { REC = []; } }
  function save() { try { localStorage.setItem(LSK, JSON.stringify(REC)); } catch (_) { } }
  async function cloudPull() {
    if (!gas() || !g.VRTSmartSync) return false;
    try {
      await g.VRTSmartSync.pull({ url: gas(), tool: TOOL, localRecords: REC, apply: async recs => { if (Array.isArray(recs)) { const m = new Map(REC.map(r => [r.id, r])); recs.forEach(r => { const o = m.get(r.id); if (!o || String(r.updatedAt || '') >= String(o.updatedAt || '')) m.set(r.id, r); }); REC = [...m.values()]; save(); } }, onStatus: () => { } });
      return true;
    } catch (e) { console.warn('[supdocs pull]', e); return false; }
  }
  /* 回傳 true 才代表雲端真的存好 */
  async function cloudPush() {
    if (!gas() || !g.VRTSmartSync) return false;
    try {
      const go = () => g.VRTSmartSync.push({ url: gas(), tool: TOOL, records: REC, meta: { summary: { count: REC.length } }, resumeBuckets: true, onStatus: () => { } });
      let r = await go(); if (r && r.needsPull) { await cloudPull(); r = await go(); }
      return !!(r && r.ok === true);
    } catch (e) { console.warn('[supdocs push]', e); return false; }
  }
  function upsert(key, add) { const r = applyDoc(REC, key, add, new Date().toISOString()); if (!r) return false; REC = r.records; return true; }
  async function fileB64(id) { const d = await post({ action: 'inboxFile', id }); if (!d || d.ok === false) throw new Error((d && d.error) || 'inboxFile failed'); return d; }
  function bytes(d) { const bin = atob(d.base64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  /* 收件匣裡認得的供應商文件：發票拆品項，其他文件只掛原件連結。雲端存好才標已處理；沒讀懂的留在收件匣。 */
  async function importInbox(manual) {
    if (BUSY || !gas()) return; BUSY = true; let n = 0, bad = 0; const done = [];
    try {
      const L = await post({ action: 'inboxList', status: 'all', limit: 400 });
      const rows = ((L && (L.rows || L.items)) || []).filter(x => (x.status === 'pending' || x.status === 'review') && batchKey(x.fileName, x.receivedAt));
      for (const x of rows.slice(0, manual ? 40 : 15)) {
        try {
          const key = batchKey(x.fileName, x.receivedAt), type = docType(x.fileName);
          MSG = '⏳ ' + x.fileName; paint();
          const doc = { type, fileName: x.fileName, inboxId: x.id, driveId: x.driveId || '', contentHash: x.contentHash || '', receivedAt: x.receivedAt || '' };
          let add = { docs: [doc], kind: /^TCVRT/.test(key) ? '主料' : '輔料' };
          if (type === 'invoice' && /\.xlsx?$/i.test(x.fileName) && g.XLSX) {
            const p = parseTcInvoice(g.XLSX, g.XLSX.read(bytes(await fileB64(x.id)), { type: 'array' }));
            add = Object.assign(add, p, { warn: p.warn });
          } else if (type === 'invoice' && /\.pdf$/i.test(x.fileName)) {
            const d = await post({ action: 'inboxOcrText', id: x.id });
            if (d && d.ok !== false && d.text) { const p = parseMoritoText(d.text); add = Object.assign(add, p, { warn: p.warn }); }
            else add.warn = ['發票文字讀不到，品項待人工核']; // 雲端只給 PO 參考檔做文字辨識；發票照樣掛原件，不留在機修零件
          }
          if (add.invoiceDate) add.month = add.invoiceDate.slice(0, 7);
          upsert(key, add); done.push(x);
        } catch (e) { bad++; console.warn('[supdocs import]', x.fileName, e); }
      }
      if (done.length) {
        save();
        if (await cloudPush()) {
          for (const x of done) {
            try { const body = { action: 'inboxDone', id: x.id, status: 'done', note: '已收為供應商文件參考（不寫正式採購／入庫／庫存／QC）' }; let d = await post(body).catch(() => null); if (!d || d.ok === false) { await new Promise(r => setTimeout(r, 2500)); d = await post(body); } if (!d || d.ok === false) throw new Error((d && d.error) || 'inboxDone failed'); n++; }
            catch (e) { console.warn('[supdocs done]', x.fileName, e); }
          }
          MSG = '✓ 收進 ' + n + ' 個供應商文件' + (bad ? '｜⚠ ' + bad + ' 個沒讀懂，留在收件匣' : '');
        } else MSG = '⚠ 雲端還沒存好，文件留在收件匣，下次開頁再試';
      } else MSG = bad ? '⚠ ' + bad + ' 個沒讀懂，留在收件匣' : (manual ? '收件匣沒有新的供應商文件' : '');
    } catch (e) { MSG = '⚠ ' + e.message; }
    BUSY = false; paint();
  }
  function docLinks(r) {
    return (r.docs || []).map(d => d.driveId ? `<a href="https://drive.google.com/file/d/${encodeURIComponent(d.driveId)}/view" target="_blank" rel="noopener" title="${E(d.fileName)}">📄${E(TYPE[d.type] || d.type)}</a>` : `<span title="${E(d.fileName)}">📄${E(TYPE[d.type] || d.type)}</span>`).join(' ');
  }
  function erpTag(r) {
    const s = (r.erp && r.erp.status) || '';
    if (s === 'matched') return '<span style="color:var(--ok,#15803d);font-weight:700">✓ 對上 ERP</span>';
    if (s === 'in-transit') return '<span style="color:#b45309;font-weight:700">🚢 在途（ERP 未入庫）</span>';
    if (s === 'diff') return '<span style="color:#b91c1c;font-weight:700">⚠ 有差異</span>';
    return '<span style="color:var(--muted,#6b7280)">待核</span>';
  }
  function qcTag(r) {
    const s = (r.qc && r.qc.status) || '';
    if (s === 'supplier-pass') return '<span style="color:var(--ok,#15803d)">供應商檢驗全過</span>';
    if (s === 'partial') return '<span style="color:#b45309">部分待核</span>';
    if (s === 'fail') return '<span style="color:#b91c1c">供應商檢驗有不合格</span>';
    return (r.docs || []).some(d => d.type === 'color' || d.type === 'inspection') ? '<span style="color:var(--muted,#6b7280)">有文件，待核</span>' : '<span style="color:var(--muted,#6b7280)">—</span>';
  }
  function detail(r) {
    const L = r.lines || [];
    const lines = L.length ? `<table><thead><tr><th>供應商 PO</th><th>料號／布號</th><th>顏色</th><th>幅寬</th><th>數量</th><th>單價</th><th>金額</th><th>ERP 採購單</th><th>ERP 入庫</th></tr></thead><tbody>${L.map(l => `<tr><td>${E(l.supplierPo)}</td><td>${E(l.code)}</td><td>${E(l.color || '')}</td><td>${l.width ? E(l.width) + '"' : ''}</td><td style="text-align:right">${F(l.qty, 0)} ${E(l.unit || '')}</td><td style="text-align:right">${l.price == null ? '—' : F(l.price, 4) + (l.per && l.per > 1 ? '/' + l.per : '')}</td><td style="text-align:right">${F(l.amount)}</td><td>${E(l.erpPo || '—')}</td><td>${E(l.erpRecv || '—')}${l.erpRecvDate ? `<br><span style="color:var(--muted)">${E(l.erpRecvDate)}</span>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div style="color:var(--muted)">發票品項還沒讀到（或讀到的合計對不上，已留待核）。</div>';
    const qc = r.qc && (r.qc.items || []).length ? `<div style="margin-top:8px"><b>供應商品質文件摘要</b>（${E(r.qc.source || '')}）<ul style="margin:4px 0 0 18px;padding:0">${r.qc.items.map(i => `<li>${E(i)}</li>`).join('')}</ul></div>` : '';
    const notes = [...(r.erp && r.erp.notes || []), ...(r.notes || []), ...(r.warn || []).map(w => '⚠ ' + w)];
    return `<tr><td colspan="9" style="background:var(--bg2,#f7f7f9)"><div style="font-size:12px;margin-bottom:6px">${r.vessel ? '船名：' + E(r.vessel) + '　' : ''}${r.bl ? '提單：' + E(r.bl) + '　' : ''}${r.container ? '櫃號：' + E(r.container) + '　' : ''}${r.rolls ? '卷數：' + F(r.rolls, 0) + '　' : ''}${r.erp && r.erp.recv ? 'ERP 入庫：' + E(r.erp.recv) + '　' : ''}${r.erp && r.erp.checkedAt ? '核對日：' + E(r.erp.checkedAt) : ''}</div>${lines}${qc}${notes.length ? `<div style="font-size:11px;color:var(--muted);margin-top:6px">${notes.map(E).join('<br>')}</div>` : ''}<div style="font-size:12px;margin-top:6px">原件：${docLinks(r)}</div></td></tr>`;
  }
  function panelHtml() {
    const q = Q.trim().toLowerCase();
    const list = REC.filter(r => !q || JSON.stringify([r.invoice, r.supplier, (r.lines || []).map(l => [l.supplierPo, l.code, l.erpPo, l.color])]).toLowerCase().includes(q)).sort((a, b) => String(b.invoiceDate || '').localeCompare(String(a.invoiceDate || '')));
    const rows = list.map(r => `<tr data-supdoc-row="${E(r.id)}" style="cursor:pointer"><td>${E(r.invoiceDate || r.etd || '')}</td><td><b>${E(r.invoice || r.id.replace(/^SD-/, ''))}</b></td><td>${E(r.supplier || '')}</td><td>${r.kind === '主料' ? '🧵 主料' : '🧷 輔料'}</td><td style="text-align:right">${F(r.totalQty, 0)} ${E(r.qtyUnit || '')}</td><td style="text-align:right">${r.totalAmount ? E(r.currency || '') + ' ' + F(r.totalAmount) : '—'}</td><td>${erpTag(r)}</td><td>${qcTag(r)}</td><td>${docLinks(r)}</td></tr>${OPEN === r.id ? detail(r) : ''}`).join('');
    return `<div class="panel" id="supdocPanel" data-keynote="off" style="margin-top:18px"><h3>📑 供應商出貨／品質文件（參考） · ${list.length} 批</h3>
<div style="font-size:12px;color:var(--muted);margin-bottom:8px">發票、裝箱單、提單、色差表、驗貨報告只當參考；數量、金額、入庫和 QC 以 ERP 和 VRT 自己的紀錄為準，不寫回。供應商檢驗合格不等於 VRT 到廠 QC 合格；ETA 不等於實際入庫或可投產。</div>
<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px"><input type="search" data-supdoc-q placeholder="搜尋發票、PO、布號、顏色" value="${E(Q)}" style="padding:5px 8px;border:1px solid var(--line,#ccd);border-radius:6px;min-width:200px"> ${opts.readOnly ? '' : '<button class="btn btn-sm" data-supdoc-act="import">⟳ 從收件匣收文件</button>'} <span style="font-size:12px">${E(MSG)}</span></div>
<div class="tablewrap tblwrap" style="overflow:auto"><table><thead><tr><th>日期</th><th>發票</th><th>供應商</th><th>種類</th><th>數量</th><th>金額</th><th>ERP 入庫</th><th>品質文件</th><th>原件</th></tr></thead><tbody>${rows || '<tr><td colspan="9" style="color:var(--muted)">還沒有資料</td></tr>'}</tbody></table></div></div>`;
  }
  function paint() { const host = document.getElementById(opts.host || 'supdocHost'); if (host) host.innerHTML = panelHtml(); }
  let bound = false;
  function bind() {
    if (bound) return; bound = true;
    document.addEventListener('click', e => {
      const t = e.target.closest('[data-supdoc-act],[data-supdoc-row]'); if (!t || !t.closest('#supdocPanel')) return;
      if (t.dataset.supdocAct === 'import') { if (!opts.readOnly) importInbox(true); return; }
      if (t.dataset.supdocRow) { if (e.target.closest('a')) return; OPEN = OPEN === t.dataset.supdocRow ? '' : t.dataset.supdocRow; paint(); }
    });
    document.addEventListener('input', e => { const t = e.target.closest('[data-supdoc-q]'); if (!t) return; Q = t.value; const pos = t.selectionStart; paint(); const n = document.querySelector('[data-supdoc-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) { } } });
  }
  function install(o) {
    opts = Object.assign({}, opts, o || {}); load(); bind();
    if (install.started) { paint(); return; } install.started = true;
    setTimeout(async () => { await cloudPull(); paint(); if (opts.autoImport !== false && !opts.readOnly) await importInbox(false); }, opts.delay || 4500);
  }
  /* 人工核對過的整批資料（ERP 比對、品質摘要）由這裡寫入；只加或補，不刪別批 */
  async function seed(list) {
    for (const s of list || []) { const o = REC.find(r => r.id === s.id); const n = Object.assign({}, o || {}, s, { docs: mergeBatch(o, { docs: s.docs || [] }).docs, updatedAt: new Date().toISOString() }); REC = REC.filter(r => r.id !== s.id).concat([n]); }
    save(); const ok = await cloudPush(); paint(); return ok;
  }
  g.VRTSupDocs = { install, paint, html: panelHtml, importInbox, seed, pull: cloudPull, _rec: () => REC, TOOL };
})(typeof window !== 'undefined' ? window : globalThis);
