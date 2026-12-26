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
  const CODE = /\b([A-Z]{4}\d{4})\b/g;
  const HDR = /^(No\.?|ERP|Code|ERP Code|Description|Order Quantity|Unit Price.*|Amount.*|\(US\$\)|Purchase Order|Total)$/i;
  function parse(text, fileName, opt) {
    opt = opt || {};
    const raw = String(text || '').replace(/\\([#\]*.])/g, '$1').replace(/\r/g, '').replace(/\t/g, ' ');
    const tok = raw.split('\n').map(x => x.trim()).filter(Boolean);
    const all = tok.join('\n');
    const fnNo = (String(fileName || '').match(/po\s*#\s*(\d{3}-\d{2}|\d{5,7})/i) || [])[1] || '';
    const hasHead = /Order\s*No\.?\s*:?\s*\d{5,7}|Purchase\s*Order\s*:\s*\d/i.test(all);
    let poNo = (all.match(/Order\s*No\.?\s*:?\s*(\d{5,7})/i) || all.match(/Purchase\s*Order\s*(?:No\.?)?\s*:\s*(\d{3}-\d{2}|\d{5,7})/i) || [])[1] || fnNo;
    const warn = [];
    let date = day((all.match(/(?:^|\n)\s*Date\s*:\s*(\d{1,2}[-\s][A-Za-z]{3}[^\n]*)/i) || [])[1]);
    if (!date) date = day((all.match(/(?:^|\n)\s*DATE\s*:?\s*([^\n]+)/) || [])[1]);
    if (!date && opt.fallbackDate) { date = String(opt.fallbackDate).slice(0, 10); warn.push('單上沒讀到日期，用收信日'); }
    const delivery = day((all.match(/Delivery\s*Date\s*:?\s*([^\n]+)/i) || [])[1]);
    let supplier = '';
    for (let i = 0; i < tok.length; i++) {
      const m = tok[i].match(/^To\s*:\s*(.*)$/i);
      if (!m) continue;
      let s = m[1].trim();
      for (let j = i + 1; !s && j < Math.min(tok.length, i + 4); j++) if (/[A-Za-z]{3}/.test(tok[j]) && !/^(TEL|FAX|HP|Attn)\b/i.test(tok[j])) s = tok[j];
      supplier = s.replace(/\s+/g, ' ').replace(/\s*\(\d{2,4}\)?\s*$/, '').replace(/[.,\s]+$/, ''); break;
    }
    const attn = ((all.match(/Attn\s*:[ \t]*([^\n]*)/i) || [])[1] || '').trim();
    const noteRaw = ((all.match(/Note\s*:?\s*([^\n]+)/i) || [])[1] || '').trim();
    const refs = [...new Set(noteRaw.split(/[,;\s]+/).map(x => x.trim()).filter(x => x && /\d/.test(x)))];
    let lines = [], kind = '輔料', source = 'po';
    if (/FABRIC\s+PU\w*CHASING\s+LIST/i.test(all)) {
      /* 布料採購單：附的「VRT-FABRIC PURCHASING LIST」頁（ERP 料號、顏色、庫存、建議採購量、客戶單號、款號） */
      kind = '主料'; source = 'fabric-list';
      const yd = t => { const m = t.match(/^([\d,]+(?:\.\d+)?)\s*Yds?$/i); return m ? num(m[1]) : null; };
      for (let i = 0; i < tok.length; i++) {
        if (!/^C[A-Z0-9][A-Z0-9-]{5,}$/.test(tok[i]) || yd(tok[i + 3] || '') == null) continue;
        const v = []; let k = i + 3; while (v.length < 7 && yd(tok[k] || '') != null) { v.push(yd(tok[k])); k++; }
        if (v.length < 7) continue;
        let cust = []; while (k < tok.length && !/^\d{3}-\d{2}$/.test(tok[k]) && cust.length < 4) cust.push(tok[k++]);
        const fpo = /^\d{3}-\d{2}$/.test(tok[k] || '') ? tok[k++] : '';
        const style = tok[k] && !/^C[A-Z0-9][A-Z0-9-]{5,}$/.test(tok[k]) && !/^TOTAL/i.test(tok[k]) ? tok[k] : '';
        lines.push({ code: tok[i], desc: tok[i + 1], color: tok[i + 2], onHand: v[0], onOrder: v[1], stock: v[2], needed: v[3], shortage: v[5], qty: v[6], unit: 'Yds', price: 0, amount: 0, customer: cust.join(' ').replace(/\s*,\s*/g, ', ').replace(/,\s*$/, ''), fabricPO: fpo, style });
        if (fpo && !poNo) poNo = fpo;
        i = k - 1;
      }
      if (!supplier) warn.push('主頁是圖片，供應商和單價請開檔看');
    } else {
      let end = tok.findIndex(x => /^Approved\s*B/i.test(x)); if (end < 0) end = tok.length;
      const body = tok.slice(0, end);
      const codes = [], qtys = [], prices = [], bare = [];
      for (let i = 0; i < body.length; i++) {
        const t = body[i];
        const found = [...t.matchAll(/(?<=^|\s)(?:\d{1,2}\s+)?([A-Z]{4}\d{4})\b\s*((?:(?![A-Z]{4}\d{4}\b).)*)/g)];
        if (found.length && /^(?:\d{1,2}\s+)?[A-Z]{4}\d{4}\b/.test(t)) {
          found.forEach(f => {
            let desc = f[2].trim();
            if (!desc && found.length === 1) {
              const n = body[i + 1] || '', pv = body[i - 1] || '', pv2 = body[i - 2] || '';
              if (/[A-Za-z]{2}/.test(n) && !HDR.test(n) && !/^\$|^[\d,.]+\s*[A-Za-z/]{0,6}$|^(Payment|Note|Total|To\s*:)/i.test(n)) desc = n;
              else { const c = /^\d{1,2}$/.test(pv) ? pv2 : pv; if (/[A-Za-z]{3}/.test(c) && !HDR.test(c) && !/:/.test(c)) desc = c; }
            }
            codes.push({ code: f[1], desc: desc.replace(/\s+/g, ' ') });
          });
          continue;
        }
        if (/^Total\b|^\$\s*Total|^Say\s+total/i.test(t)) continue;
        let q = t.match(new RegExp('^([\\d,]+\\.\\d{1,3})\\s*' + UNIT + '(?:/\\w+)?\\.?$', 'i'));
        if (q) { qtys.push({ qty: num(q[1]), unit: q[2] }); continue; }
        q = t.match(/^([\d,]+\.\d{2})$/);
        const u = (body[i + 1] || '').match(new RegExp('^' + UNIT + '(?:/\\w+)?\\.?$', 'i'));
        if (q && u) { qtys.push({ qty: num(q[1]), unit: u[1] }); i++; continue; }
        const pz = t.match(/^\$?\s*(\d{1,3}\.\d{3,4})\s*\$?$/) || (/^\$\s*\d/.test(t) && [0, String(price(t))]);
        if (pz) { const p = Number(pz[1]); if (p > 0 && p < 1000) { prices.push(p); continue; } }
        if (q && !prices.length) bare.push(num(q[1]));
      }
      if (qtys.length < codes.length && bare.length >= codes.length) bare.forEach((b, i) => { if (i >= qtys.length) qtys.push({ qty: b, unit: '' }); });
      lines = codes.map((c, i) => { const q = qtys[i] || { qty: 0, unit: '' }, p = prices[i] || 0; return { code: c.code, desc: c.desc, qty: q.qty, unit: q.unit, price: p, amount: round(q.qty * p, 2) }; });
      if (!hasHead && /LABEL\s+PURCHASING\s+ORDER/i.test(all)) {
        /* 主頁是圖片、只讀到標籤圖稿頁：照料號加總數量，單價／供應商請開檔看 */
        source = 'label-sheet'; const pc = [], pq = [], agg = new Map(), add = (c, q) => { const o = agg.get(c) || { code: c, desc: 'Label', qty: 0, unit: 'Pcs', price: 0, amount: 0 }; o.qty = (o.qty || 0) + q; agg.set(c, o); };
        for (const t of tok) {
          const inl = t.match(/^(?:ITEM\s*:\s*)?([A-Z]{4}\d{4})\b.*?(?:QTY\s*:\s*)?\b(\d[\d,]*)\s*Pcs\b/i);
          if (inl && !/TOTAL/i.test(t.slice(0, inl.index + inl[0].length))) { add(inl[1], num(inl[2])); continue; }
          const c = t.match(/^(?:ITEM\s*:\s*)?([A-Z]{4}\d{4})$/i); if (c) { pc.push(c[1]); continue; }
          const q = t.match(/^(?:QTY\s*:\s*)?(\d[\d,]*)\s*Pcs$/i); if (q) pq.push(num(q[1]));
        }
        if (pc.length && pc.length === pq.length) pc.forEach((c, i) => add(c, pq[i]));
        else if (pc.length) { pc.forEach(c => { if (!agg.has(c)) agg.set(c, { code: c, desc: 'Label', qty: null, unit: 'Pcs', price: 0, amount: 0 }); }); warn.push('部分標籤數量對不上，請開檔看'); }
        lines = [...agg.values()];
        warn.push('主頁是圖片，只讀到標籤圖稿頁：單價、供應商請開檔看');
      }
      if (/^\d{3}-\d{2}$/.test(poNo) && !lines.length) kind = '主料';
    }
    const total = round(lines.reduce((s, l) => s + (l.amount || 0), 0), 2);
    const qtyTotal = round(lines.reduce((s, l) => s + (l.qty || 0), 0), 2);
    if (!poNo) warn.push('沒讀到 PO 號');
    if (!date) warn.push('沒讀到日期');
    if (!lines.length) warn.push('沒讀到品項');
    if (source === 'po' && lines.some(l => !l.qty || !l.price)) warn.push('有品項缺數量或單價');
    return { poNo, date, month: date.slice(0, 7), delivery, supplier, attn, refs, noteRaw, kind, source, lines, total, qtyTotal, warn, fileName: String(fileName || '') };
  }
  /* 收料對採購單（2026-12-27）：同 PO 號＋同料號＋同單位才算「已收」。沒寫 PO 的收料不猜是哪一張，只列「未分配」；
     同一張單有兩行同料號時，要靠顏色／尺寸分得出唯一一行才算。每筆收料最多只算到一行。 */
  function poKey(v) { return String(v == null ? '' : v).replace(/[^0-9-]/g, '').replace(/^-+|-+$/g, ''); }
  const UNITS = [['PCS', /^(PCS?|PIECES?|EA)$/], ['YDS', /^(YDS?|YARDS?)$/], ['CONE', /^CONES?$/], ['KG', /^KGS?$/], ['SET', /^SETS?$/], ['ROLL', /^ROLLS?$/], ['GROSS', /^(GROSS|GRS)$/], ['PAIR', /^(PAIRS?|PRS?)$/], ['M', /^(M|MTRS?|METERS?)$/], ['DZ', /^(DOZENS?|DZ)$/], ['LB', /^LBS?$/], ['BOX', /^(BOX|BOXES)$/], ['CTN', /^CTNS?$/], ['SHEET', /^SHEETS?$/]];
  function unitKey(v) { const t = String(v || '').toUpperCase().replace(/[^A-Z]/g, ''), u = UNITS.find(x => x[1].test(t)); return u ? u[0] : t; }
  function hasWord(desc, w) { w = String(w || '').toUpperCase().trim(); if (!w) return true; const i = (' ' + String(desc || '').toUpperCase().replace(/[^A-Z0-9."\/#]+/g, ' ') + ' ').indexOf(' ' + w.replace(/[^A-Z0-9."\/#]+/g, ' ').trim() + ' '); return i >= 0; }
  function owner(rec, x) { // 這筆收料屬於這張單的哪一行；-1＝不能確定
    const c = (rec.lines || []).map((l, i) => ({ l, i })).filter(o => String(o.l.code).toUpperCase() === x.c);
    if (!c.length || !x.po || x.po !== poKey(rec.poNo)) return -1;
    const same = c.filter(o => unitKey(o.l.unit) && unitKey(o.l.unit) === unitKey(x.u));
    if (c.length === 1) return same.length ? c[0].i : -1;
    if (!x.color && !x.size) return -1;
    const hit = same.filter(o => hasWord(o.l.desc, x.color) && hasWord(o.l.desc, x.size));
    return hit.length === 1 ? hit[0].i : -1;
  }
  function matchReceipts(rec, idx, trim) {
    const line = rec.lines[idx], code = String(line.code).toUpperCase(), rows = (trim || []).filter(x => x.c === code);
    const hit = rows.filter(x => owner(rec, x) === idx);
    const open = rows.filter(x => (!x.po && x.d >= rec.date) || (x.po && x.po === poKey(rec.poNo) && owner(rec, x) < 0));
    const sum = a => round(a.reduce((s, x) => s + x.q, 0), 2), last = a => a.reduce((m, x) => x.d > m ? x.d : m, '');
    return { q: sum(hit), last: last(hit), open: open.length, openQ: new Set(open.map(x => unitKey(x.u))).size === 1 ? sum(open) : null, openUnit: open.length ? open[0].u : '' };
  }
  const api = { parse, day, price, matchReceipts };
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
  /* 回傳 true 才代表雲端真的存好 */
  async function cloudPush() {
    try {
      if (!gas() || !g.VRTSmartSync) return false;
      const go = () => g.VRTSmartSync.push({ url: gas(), tool: TOOL, records: REC, meta: { summary: { count: REC.length } }, resumeBuckets: true, onStatus: () => { } });
      let r = await go();
      if (r && r.needsPull) { await cloudPull(); r = await go(); }
      return !!(r && r.ok === true);
    } catch (e) { console.warn('[poref push]', e); return false; }
  }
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
        (b.records || []).forEach(x => { if (!x.voided && x.movement === 'receipt') TRIM.push({ d: x.date, c: String(x.itemCode || '').toUpperCase(), q: +x.quantity || 0, u: x.unit, po: poKey(x.po), color: x.color || '', size: x.size || '' }); });
      }
      TRIM.last = TRIM.reduce((a, x) => x.d > a ? x.d : a, '');
    } catch (e) { console.warn('[poref trim]', e); }
    return TRIM;
  }
  function received(rec, idx) {
    if (!TRIM || !TRIM.length || (TRIM.last && TRIM.last < rec.date)) return null; // 收料資料還沒到這張單的日期，不顯示 0
    return matchReceipts(rec, idx, TRIM);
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
    if (BUSY || !gas()) return; BUSY = true; let n = 0, bad = 0, wait = 0; const pdfs = [];
    try {
      const L = await post({ action: 'inboxList', module: 'poref', status: 'all', limit: 200 });
      const rows = ((L && (L.rows || L.items)) || []).filter(x => x.module === 'poref' && (x.status === 'review' || x.status === 'pending'));
      for (const x of rows.slice(0, manual ? 60 : 12)) {
        try {
          MSG = '⏳ 匯入 ' + x.fileName; paint();
          if (/\.pdf$/i.test(x.fileName)) {
            const d = await post({ action: 'inboxOcrText', id: x.id });
            if (!d || d.ok === false) throw new Error((d && d.error) || 'OCR failed');
            const r = parse(d.text, x.fileName, { fallbackDate: x.receivedAt });
            if (!r.poNo) throw new Error('沒讀到 PO 號');
            r.inboxId = x.id; r.driveId = x.driveId || ''; r.contentHash = x.contentHash || ''; r.receivedAt = x.receivedAt || ''; r.importedAt = new Date().toISOString();
            upsert(r); pdfs.push(x); continue; // 等雲端存好才標已處理（下面）
          } else if (/\.xlsx?$/i.test(x.fileName) && typeof g.fabPoFiles511 === 'function' && typeof g.fabPoConfirm511 === 'function') {
            await g.fabPoFiles511([b64File(await fileB64(x))]);
            const ok = await g.fabPoConfirm511(); // 沒讀到品項或雲端沒存好，都不標已處理
            if (!ok || ok.ok !== true) throw new Error('布料採購表沒讀到品項或雲端還沒存好');
          } else continue;
          await post({ action: 'inboxDone', id: x.id, status: 'done', note: '已匯入主輔料 PO 參考表（數字以 ERP 為準）' });
          n++;
        } catch (e) { bad++; console.warn('[poref import]', x.fileName, e); }
      }
      if (pdfs.length) {
        save(); TRIM = null;
        if (await cloudPush()) {
          for (const x of pdfs) {
            try { const d = await post({ action: 'inboxDone', id: x.id, status: 'done', note: '已匯入主輔料 PO 參考表（數字以 ERP 為準）' }); if (d && d.ok === false) throw new Error(d.error || 'inboxDone failed'); n++; }
            catch (e) { wait++; console.warn('[poref done]', x.fileName, e); }
          }
        } else wait = pdfs.length;
      }
      MSG = n || bad || wait ? ((n ? '✓' : '⚠') + ' 匯入 ' + n + ' 個 PO 檔' + (wait ? '｜⚠ ' + wait + ' 個雲端還沒存好，留在收件匣，下次開頁再試' : '') + (bad ? '｜⚠ ' + bad + ' 個沒讀到，保留在收件匣' : '')) : (manual ? '收件匣沒有新的 PO 檔' : '');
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
          if (r.source === 'fabric-list' && r.lines.length) items = `<table><thead><tr><th>ERP 料號</th><th>品名／顏色</th><th>現有庫存</th><th>已訂未到</th><th>生產需求</th><th>建議採購</th><th>客戶單號</th><th>款號</th></tr></thead><tbody>${r.lines.map(l => `<tr><td>${E(l.code)}</td><td>${E(l.desc)}<br><span style="color:var(--muted)">${E(l.color)}</span></td><td style="text-align:right">${F(l.onHand, 0)}</td><td style="text-align:right">${F(l.onOrder, 0)}</td><td style="text-align:right">${F(l.needed, 0)}</td><td style="text-align:right"><b>${F(l.qty, 0)}</b> Yds</td><td>${E(l.customer)}</td><td>${E(l.style)}</td></tr>`).join('')}</tbody></table><div style="font-size:11px;color:var(--muted);margin-top:4px">數量來自單上附的布料採購表（庫存是開單當時的數字）；到廠和 ERP 實數以 ERP 為準。</div>` + (fl.length ? '<div style="margin-top:8px"><b>布料 PO 明細（布料採購表匯入）</b></div>' : '');
          if (fl.length || !(r.source === 'fabric-list' && r.lines.length)) items += fl.length ? `<table><thead><tr><th>ERP 料號／TCF</th><th>客戶 PO</th><th>QTY/YDS</th><th>到廠</th><th>📷</th></tr></thead><tbody>${fl.map(l => `<tr><td>${E(l.erpCode || '')}<br><span style="color:var(--muted)">${E(l.fabricItem || '')}</span></td><td>${E((l.customerPORefs || []).join(', '))}</td><td style="text-align:right">${F(l.qtyYds, 0)}</td><td>${E(l.fabArrival || '')}</td><td>${l.fabricItem ? `<button class="btn btn-sm" data-poref-ph="fabric|${E(l.fabricItem)}|${E(l.erpCode || l.fabricItem)}">📷</button>` : ''}</td></tr><tr class="poref-ph" data-for="fabric|${E(l.fabricItem)}" style="display:none"><td colspan="5"></td></tr>`).join('')}</tbody></table>` : `<div style="color:var(--muted)">布料品項從布料採購表（NEW PO#…xlsx）來；收件匣收到後會自動匯入，這張單的品項還沒進來。</div>`;
        } else {
          items = `<table><thead><tr><th>ERP 料號</th><th>品名</th><th>訂購量</th><th>單價 US$</th><th>金額 US$</th><th>已收料</th><th>未收</th><th>📷</th></tr></thead><tbody>${r.lines.map((l, li) => { const rc = received(r, li), un = rc && rc.open ? `<br><span style="color:#b45309">未分配 ${rc.openQ == null ? rc.open + ' 筆' : F(rc.openQ, 0) + ' ' + E(rc.openUnit)}</span>` : ''; return `<tr><td>${E(l.code)}</td><td>${E(l.desc)}</td><td style="text-align:right">${F(l.qty, 0)} ${E(l.unit)}</td><td style="text-align:right">${F(l.price, 4)}</td><td style="text-align:right">${F(l.amount)}</td><td style="text-align:right">${rc ? F(rc.q, 0) + (rc.last ? `<br><span style="color:var(--muted)">${rc.last}</span>` : '') + un : '—'}</td><td style="text-align:right">${rc ? F(Math.max(0, l.qty - rc.q), 0) : '—'}</td><td><button class="btn btn-sm" data-poref-ph="accessory|${E(l.code)}|${E(l.code + ' · ' + l.desc)}">📷</button></td></tr><tr class="poref-ph" data-for="accessory|${E(l.code)}" style="display:none"><td colspan="8"></td></tr>`; }).join('')}</tbody></table>`;
          if (TRIM) items += `<div style="font-size:11px;color:var(--muted);margin-top:4px">已收料來自布料庫存頁的輔料收料紀錄（最新到 ${TRIM.last || '—'}）；PO 號、料號、單位都一樣才算已收；沒寫 PO 或分不清哪一行的，只列「未分配」，不算進任何一張單。${TRIM.last && TRIM.last < r.date ? '收料紀錄還沒更新到這張單的日期，所以先顯示 —。' : ''}</div>`;
        }
        sub = `<tr><td colspan="9" style="background:var(--bg2,#f7f7f9)"><div style="font-size:12px;margin-bottom:6px">${r.attn ? 'Attn：' + E(r.attn) + '　' : ''}${r.noteRaw ? 'Note：' + E(r.noteRaw) : ''}${r.warn && r.warn.length ? `　<b style="color:#b45309">⚠ ${E(r.warn.join('、'))}，請開檔核對</b>` : ''}</div>${items}</td></tr>`;
      }
      const link = r.driveId ? `<a href="https://drive.google.com/file/d/${encodeURIComponent(r.driveId)}/view" target="_blank" rel="noopener">📄</a>` : '';
      return `<tr data-poref-row="${E(r.id)}" style="cursor:pointer"><td>${E(r.date)}</td><td><b>${E(r.poNo)}</b>${/rev/i.test(r.fileName) ? ' <span class="badge">Rev</span>' : ''}</td><td>${E(r.supplier)}</td><td>${r.kind === '主料' ? '🧵 主料' : '🧷 輔料'}</td><td style="text-align:right">${r.lines.length || fabLines(r.poNo).length || '—'}</td><td style="text-align:right">${r.total ? F(r.total) : (r.kind === '主料' && r.qtyTotal ? F(r.qtyTotal, 0) + ' Yds' : '—')}</td><td>${E(r.delivery || '')}</td><td>${E((r.refs || []).join(', '))}</td><td>${link}${r.warn && r.warn.length ? ' ⚠' : ''}</td></tr>${sub}`;
    }).join('');
    return `<div class="panel" id="porefPanel" data-keynote="off" style="margin-top:18px"><h3>📦 主輔料採購單（參考） · ${list.length} 張 · 輔料 ${nT}／主料 ${list.length - nT} · US$ ${F(tot)}</h3>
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
