/* ═══════════════════════════════════════════════════════════════
   v4.49 週報學習＋私訊（2026-12-21，Paul：平台週報學 Claude 中英週報，夠接近後才私訊他的 Telegram）
   - 前提：build 時 vrt-daily-report-v1.js 2.3.0（reassess／資料缺口）與 vrt-report-learn-v1.js 1.0 要貼在這段前面。
   - 讀：Drive 同資料夾 claude_ref_<週>-<eff|plan|biweekly>.json（Claude routine 上傳，不含程式）、daily_report_<週>[-plan].json。
   - 寫：report_learning_<週>-<類型>.json、report_learning_history.json（只寫分數和差距，不改任何週報、不改群組發送）。
   - 私訊預設「關」：要 Paul 同意後才設指令碼屬性 DR_PRIVATE_CHAT_ID（他和 PROD 機器人的私訊 chat id）與 DR_PRIVATE_ON=1。
     就算開了，也要最近 3 週對照都 ≥85 分且數字全對才發；資料沒齊（缺日報）週一不發，週二 16:00 最後一次照發並註明缺哪幾天。
   - 不動群組週報、不動 pollTelegram、不動其他觸發器；沒有金鑰在這裡。
═══════════════════════════════════════════════════════════════ */
const RL = VRTReportLearn;
const RL_REF_ = (wk, t) => 'claude_ref_' + wk + '-' + t + '.json';
const RL_OUT_ = (wk, t) => 'report_learning_' + wk + '-' + t + '.json';
const RL_HIST_ = 'report_learning_history.json';

function rlJson_(name) { const raw = loadFromDrive(name); if (!raw) return null; try { return JSON.parse(raw); } catch (_) { return null; } }
function rlWeekShift_(wk, days) { const m = String(wk).match(/^(\d{4})-W(\d{2})$/); if (!m) return ''; const y = +m[1], w = +m[2];
  const jan4 = new Date(Date.UTC(y, 0, 4)); const mon = new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 864e5 + (w - 1) * 7 * 864e5);
  return DR.helpers.isoWeekKey(DR.helpers.addDays(mon.toISOString().slice(0, 10), days)); }
/* 平台週報檔名：效率週報＝同一週；排單週報 PROD 週一產生、檔名用上一週 */
function rlProdKey_(wk, type) { return type === 'plan' ? rlWeekShift_(wk, -7) + '-plan' : wk; }

/* 對照：最近兩週有 Claude 範本、還沒對照過的都做一次 */
function reportLearningRun() {
  const today = todayYmd_(); const weeks = [DR.helpers.isoWeekKey(DR.helpers.addDays(today, -7)), DR.helpers.isoWeekKey(today)];
  const hist = rlJson_(RL_HIST_) || { entries: [] }; const done = [];
  weeks.forEach(wk => ['eff', 'plan'].forEach(type => {
    const ref = rlJson_(RL_REF_(wk, type)); if (!ref) return;
    if (rlJson_(RL_OUT_(wk, type))) return;
    const rep = dailyReportLoad_(rlProdKey_(wk, type));
    const res = RL.compare(rep, ref); res.prodKey = rlProdKey_(wk, type); res.checkedAt = new Date().toISOString();
    saveToDrive(RL_OUT_(wk, type), JSON.stringify(res));
    hist.entries = hist.entries.filter(e => !(e.week === wk && e.type === type));
    hist.entries.push({ week: wk, type, score: res.score, figuresOk: res.figuresOk, figuresChecked: res.figuresChecked, gaps: res.gaps.length, at: res.checkedAt });
    done.push(wk + '-' + type + ' ' + res.score);
  }));
  hist.entries.sort((a, b) => (a.type + a.week < b.type + b.week ? -1 : 1));
  hist.ready = { eff: RL.ready(hist.entries.filter(e => e.type === 'eff')), plan: RL.ready(hist.entries.filter(e => e.type === 'plan')) };
  hist.updatedAt = new Date().toISOString(); saveToDrive(RL_HIST_, JSON.stringify(hist));
  console.log('report learning: ' + (done.join(', ') || 'nothing new') + ' · ready ' + JSON.stringify(hist.ready));
  return { done, ready: hist.ready };
}

/* 私訊（預設關）：重新算一份完整的週報事實（不覆蓋群組那份），加中英前言，Word 版當附件 */
function reportPrivateSend(kindOpt, finalOpt) {
  const P = claudeProps_(); const chat = String(P.getProperty('DR_PRIVATE_CHAT_ID') || '').trim();
  if (P.getProperty('DR_PRIVATE_ON') !== '1' || !chat) return { sent: false, why: 'off' };
  const hist = rlJson_(RL_HIST_) || {}; const kinds = kindOpt ? [kindOpt] : ['eff', 'plan']; const out = [];
  kinds.forEach(kind => {
    if (!(hist.ready && hist.ready[kind])) { out.push(kind + ': not ready'); return; }
    const today = todayYmd_(); const anchor = DR.helpers.addDays(today, -7);
    const data = dailyReportData_(anchor, today, 'week'); const f = DR.compute(data, { date: data.date, today, period: 'week', kind });
    const key = 'private_' + f.date; if (rlJson_(key + '.json')) { out.push(kind + ': already sent'); return; }
    if (f.dataGap && f.dataGap.missing && f.dataGap.missing.length && !finalOpt) { out.push(kind + ': waiting for ' + f.dataGap.missing.join(',')); return; }
    const r = DR.render(f); const fw = RL.foreword(f); const msg = RL.privateMessage({ facts: f, foreword: fw });
    tgSendHtml_(chat, msg.html);
    const H = DR.helpers.esc; let doc = DR.docHtml(f, r.text); doc = doc.replace(/<body([^>]*)>/i, '<body$1><p style="font-size:11pt">' + H(fw.zh) + '</p><p style="font-size:10.5pt;color:#475569"><i>' + H(fw.en) + '</i></p>');
    const blob = Utilities.newBlob(doc, 'application/msword', 'VRT_' + f.date + '_' + (kind === 'plan' ? '排單週報' : '產能效率週報') + '_中英.doc');
    UrlFetchApp.fetch(TG() + '/sendDocument', { method: 'post', muteHttpExceptions: true, payload: { chat_id: chat, document: blob } });
    saveToDrive(key + '.json', JSON.stringify({ sentAt: new Date().toISOString(), kind, week: f.date, dataGap: f.dataGap || null }));
    out.push(kind + ': sent');
  });
  console.log('private report: ' + out.join(' | ')); return out;
}
function reportPrivateSendMonTue() { const d = new Date(); const dow = Number(Utilities.formatDate(d, CFG.TZ, 'u')); const h = Number(Utilities.formatDate(d, CFG.TZ, 'H')); return reportPrivateSend('', dow === 2 && h >= 16); }

/* 觸發器：對照 週二、週四 12:00（Claude 範本週一到週四進來）；私訊 週一 16:00、週二 16:00（關著就什麼都不做） */
function installReportLearningTrigger() {
  removeReportLearningTrigger();
  [ScriptApp.WeekDay.TUESDAY, ScriptApp.WeekDay.THURSDAY].forEach(d => ScriptApp.newTrigger('reportLearningRun').timeBased().onWeekDay(d).atHour(12).inTimezone(CFG.TZ).create());
  [ScriptApp.WeekDay.MONDAY, ScriptApp.WeekDay.TUESDAY].forEach(d => ScriptApp.newTrigger('reportPrivateSendMonTue').timeBased().onWeekDay(d).atHour(16).inTimezone(CFG.TZ).create());
  return 'installed 4 triggers';
}
function removeReportLearningTrigger() { let n = 0; ScriptApp.getProjectTriggers().forEach(t => { if (['reportLearningRun', 'reportPrivateSendMonTue'].indexOf(t.getHandlerFunction()) >= 0) { ScriptApp.deleteTrigger(t); n++; } }); return 'removed ' + n; }
function checkReportLearning() { const h = rlJson_(RL_HIST_) || {}; const r = { learnVersion: RL.version, drVersion: DR.version, reassess: typeof DR.reassess === 'function', privateOn: claudeProps_().getProperty('DR_PRIVATE_ON') === '1', privateChatSet: !!claudeProps_().getProperty('DR_PRIVATE_CHAT_ID'), ready: h.ready || null, last: (h.entries || []).slice(-4), triggers: ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()).filter(x => /^report(LearningRun|PrivateSend)/.test(x)) }; console.log(JSON.stringify(r, null, 2)); return r; }
