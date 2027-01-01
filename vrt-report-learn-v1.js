/* VRT 週報學習模組 v1.0（2026-12-21，Paul：平台週報要越來越接近 Claude 寫的中英週報，夠接近後才私訊他的 Telegram）
   純邏輯，不含任何公司數字：瀏覽器、Node、Apps Script 都能跑。
   - foreword(f)          → 中英前言，最後一句固定「詳細內容請見附件。/ For details, please see the attached report.」
   - compare(report, ref) → 平台週報（Drive daily_report_<週>[-plan].json）對 Claude 範本（Drive claude_ref_<週>-<類型>.json）的分數與差距
   - ready(history)       → 最近 3 週都 ≥85 分且數字全對 → 可以考慮私訊（仍要 Paul 同意才開）
   - privateMessage(rep)  → 私訊用的短訊息（中英前言＋標題），Word 版另以附件傳送
   規則與 /mnt/project-files/vrt-smart-import/prod-report-learning/compare.py 相同（同一把尺）。 */
(function (g) {
  'use strict';
  var VERSION = '1.1.0';
  var ATTACH_ZH = '詳細內容請見附件。';
  var ATTACH_EN = 'For details, please see the attached report.';
  var READY_SCORE = 85;
  var FIG = { // Claude 範本 keyFigures 欄位 → 平台 facts 路徑、容許差、是否百分點
    pieces: [['sewing', 'pieces'], 0.02, false, '件數'],
    eff: [['sewing', 'eff'], 0.5, true, '效率'],
    days: [['sewing', 'dayCount'], 0, false, '生產天數'],
    lines: [['sewing', 'lines'], 0, false, '線數'],
    manpower: [['sewing', 'manpower'], 0.03, false, '人力'],
    perDay: [['sewing', 'perDay'], 0.02, false, '日均'],
    planTotal: [['plan', 'planQty'], 0.005, false, '本月排單'],
    planDone: [['plan', 'mtd'], 0.02, false, '已完成'],
    remainingPcs: [['plan', 'remaining'], 0.02, false, '剩餘件數']
  };
  function dig(o, p) { for (var i = 0; i < p.length; i++) { if (!o || typeof o !== 'object') return null; o = o[p[i]]; } return o == null ? null : o; }
  function fmt(v) { return v == null ? '—' : (Math.round(Number(v) * 10) / 10).toLocaleString('en-US'); }
  function firstSentences(t, n, zh) {
    t = String(t || '').replace(/\s+/g, ' ').trim(); if (!t) return '';
    var parts = zh ? t.split(/(?<=[。！？])/) : t.split(/(?<=[.!?])\s+/);
    return parts.slice(0, n).join(zh ? '' : ' ').trim();
  }
  function hasZh(t) { return /[\u3400-\u9fff]/.test(String(t || '')); }

  function foreword(f) {
    f = f || {};
    var sc = (f.scenarios || [])[0];
    var zh = firstSentences(sc && sc.zh ? sc.zh : (f.conclusion && f.conclusion.zh), 2, true);
    var en = firstSentences(f.conclusion && f.conclusion.en, 2, false);
    if (!zh) zh = '本期報告如附件。';
    if (!en) en = 'The report for this period is attached.';
    zh = zh.replace(/詳細內容請見附件。?$/, '') + ATTACH_ZH;
    en = en.replace(/For details, please see the attached report\.?$/, '').trim() + ' ' + ATTACH_EN;
    return { zh: zh, en: en };
  }

  function compare(report, ref) {
    var gaps = [], rows = [], score = 0, ok = 0, n = 0;
    var kf = (ref && ref.keyFigures) || {};
    if (!report) {
      gaps.push({ kind: 'missing', zh: '平台沒有這週的週報' });
      return { version: VERSION, week: ref && ref.week, type: ref && ref.type, score: 0, figuresChecked: 0, figuresOk: 0, figures: rows, gaps: gaps };
    }
    var f = report.facts || {};
    /* 平台收到的天數比範本多（範本寫的時候日報還沒齊）→ 件數、效率這些會跟著天數變的不比，不算平台錯 */
    var pd = dig(f, ['sewing', 'dayCount']), newer = ref && ref.type !== 'plan' && kf.days != null && pd != null && pd > kf.days, DEP = { pieces: 1, eff: 1, days: 1, perDay: 1, manpower: 1 };
    Object.keys(FIG).forEach(function (k) {
      if (kf[k] == null) return; if (newer && DEP[k]) return;
      var spec = FIG[k], want = Number(kf[k]), got = dig(f, spec[0]), good = false;
      n++;
      if (got != null && isFinite(Number(got))) {
        got = Number(got);
        good = (spec[2] || spec[1] === 0) ? Math.abs(got - want) <= spec[1] : Math.abs(got - want) <= Math.max(1, Math.abs(want) * spec[1]);
      } else got = null;
      if (good) ok++;
      rows.push({ field: k, claude: want, prod: got, ok: good });
      if (!good) gaps.push({ kind: 'figure', field: k, zh: spec[3] + '：Claude ' + fmt(want) + '，平台 ' + fmt(got) });
    });
    if (newer) gaps.push({ kind: 'note', zh: '平台有 ' + pd + ' 天日報，範本當時只有 ' + kf.days + ' 天，件數和效率不比' });
    score += n ? Math.round(50 * ok / n) : 25;
    var comp = 15, days = dig(f, ['sewing', 'dayCount']);
    if (kf.days != null && days != null && days < kf.days) { comp -= 10; gaps.push({ kind: 'completeness', zh: '平台只用到 ' + fmt(days) + ' 個生產日，Claude 用了 ' + fmt(kf.days) + ' 天：資料沒齊就出報告' }); }
    var stop = dig(f, ['x', 'stopDays']) || [], shut = {};
    (kf.shutdownDates || []).forEach(function (d) { shut[d] = 1; });
    var wrong = stop.filter(function (d) { return !shut[d]; });
    var gapNoted = f.dataGap && f.dataGap.missing && f.dataGap.missing.length;
    if (wrong.length && !gapNoted && (kf.shutdownLines || (kf.missingDates || []).length || kf.days != null)) { comp -= 5; gaps.push({ kind: 'completeness', zh: '平台把沒資料的日子當成停工：' + wrong.map(function (d) { return d.slice(5); }).join('、') }); }
    score += Math.max(0, comp);
    var zhText = String(report.textZh || ''), all = String(report.text || '') + '\n' + String(report.doc || '') + '\n' + String(report.foreword ? report.foreword.zh + ' ' + report.foreword.en : '');
    var style = 0;
    if (hasZh(zhText) && (all.match(/[A-Za-z]/g) || []).length > 200) style += 10; else gaps.push({ kind: 'style', zh: '不是中英對照' });
    if (all.indexOf('詳細內容請見附件') >= 0 && all.indexOf('attached report') >= 0) style += 10; else gaps.push({ kind: 'style', zh: '前言沒有「' + ATTACH_ZH + ' / ' + ATTACH_EN + '」' });
    if (report.sentChart || String(report.doc || '').indexOf('<img') >= 0) style += 5; else gaps.push({ kind: 'style', zh: '沒有圖' });
    if (f.conclusion && f.actions) style += 10; else gaps.push({ kind: 'style', zh: '缺結論或待辦' });
    score += style;
    return { version: VERSION, week: ref && ref.week, type: ref && ref.type, score: score, figuresChecked: n, figuresOk: ok, figures: rows, gaps: gaps };
  }

  function ready(history) {
    var last = (history || []).slice(-3);
    return last.length === 3 && last.every(function (e) { return e.score >= READY_SCORE && e.figuresOk === e.figuresChecked; });
  }

  function privateMessage(report) {
    var f = (report && report.facts) || {}, fw = report && report.foreword ? report.foreword : foreword(f);
    var PL = f.kind === 'plan';
    var title = (PL ? '📋 VRT 排單週報 Planning Report' : '📅 VRT 產能效率週報 Capacity & Efficiency Report') + '｜' + String(f.label || f.date || '');
    var text = title + '\n\n' + fw.zh + '\n' + fw.en;
    var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    return { text: text, html: '<b>' + esc(title) + '</b>\n\n' + esc(fw.zh) + '\n<i>' + esc(fw.en) + '</i>' };
  }

  g.VRTReportLearn = { version: VERSION, ATTACH_ZH: ATTACH_ZH, ATTACH_EN: ATTACH_EN, READY_SCORE: READY_SCORE, foreword: foreword, compare: compare, ready: ready, privateMessage: privateMessage };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.VRTReportLearn;
})(typeof globalThis !== 'undefined' ? globalThis : this);
