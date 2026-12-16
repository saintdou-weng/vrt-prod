#!/usr/bin/env node
'use strict';
/*
 * PROD 自我檢查（2026-12-16）— 不需要 AI、不需要瀏覽器、不碰任何公司資料。
 *   node qa/selfcheck.cjs          → 全部檢查，有錯 exit 1
 *   node qa/selfcheck.cjs --json   → 結果輸出 JSON（給排程／CI 讀）
 * 檢查：
 *   1. 語法：所有 .js 與 html 內嵌 <script> 能被解析（D03）
 *   2. 連結：html 用到的本地 js／css／html 檔案都存在（避免部署後 404）
 *   3. 版本號：同一支 js 在各 html 的 ?v= 一致（改 js 忘了改某頁版本號 → 手機快取舊版）
 *   4. 回歸測試：tests/*.test.cjs 全部跑過（D04）
 * 舊的 qa/run_prod_audit.js 依賴已移除的 .gs 檔，跑不起來，保留不動；以後用這支。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', 'vendor', 'work', 'qa', 'release_sources', 'inventory_sources', 'AppsScript', 'templates']);
const out = { syntax: [], missing: [], versions: [], tests: [], counts: {} };

function walk(dir, acc) {
  for (const f of fs.readdirSync(dir)) {
    if (SKIP_DIRS.has(f)) continue;
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, acc); else acc.push(p);
  }
  return acc;
}
const files = walk(ROOT, []);
const rel = p => path.relative(ROOT, p).split(path.sep).join('/');
const jsFiles = files.filter(f => /\.js$/i.test(f) && !/\.min\.js$/i.test(f));
const htmlFiles = files.filter(f => /\.html?$/i.test(f) && path.dirname(f) === ROOT);

function parses(code, label) {
  try { new vm.Script(code, { filename: label }); return null; }
  catch (e) {
    if (/\b(import|export)\b/.test(e.message)) return null; // ES module：不在這裡判
    return e.message;
  }
}

// 1. 語法
let inline = 0;
for (const f of jsFiles) {
  const e = parses(fs.readFileSync(f, 'utf8').replace(/^#!.*/, ''), rel(f));
  if (e) out.syntax.push(`${rel(f)}: ${e}`);
}
for (const f of htmlFiles) {
  const t = fs.readFileSync(f, 'utf8');
  let i = 0;
  for (const m of t.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    i++;
    if (/\bsrc\s*=/i.test(m[1]) || !m[2].trim()) continue;
    if (/type\s*=\s*["']?(module|application\/(ld\+)?json|text\/(template|x-[^"' >]+))/i.test(m[1])) continue;
    inline++;
    const e = parses(m[2], `${rel(f)}#script${i}`);
    if (e) out.syntax.push(`${rel(f)} <script#${i}>: ${e}`);
  }
}

// 2. 本地檔案存在 ＋ 3. 版本號一致
const ver = {}; // file -> { v -> [html] }
for (const f of htmlFiles) {
  const t = fs.readFileSync(f, 'utf8');
  for (const m of t.matchAll(/\b(?:src|href)\s*=\s*["']([^"'#]+?\.(?:js|css|html?))(\?v=[^"'#]*)?["']/gi)) {
    const ref = m[1];
    if (/^(https?:|\/\/|data:|mailto:|javascript:)/i.test(ref) || ref.includes('${') || ref.includes("'+")) continue;
    const target = path.resolve(path.dirname(f), ref);
    if (!target.startsWith(ROOT)) continue;
    if (!fs.existsSync(target)) out.missing.push(`${rel(f)} → ${ref}`);
    if (m[2] && /\.js$/i.test(ref)) {
      const key = rel(target);
      ((ver[key] = ver[key] || {})[m[2]] = ver[key][m[2]] || []).push(rel(f));
    }
  }
}
for (const [js, vs] of Object.entries(ver)) {
  const keys = Object.keys(vs);
  if (keys.length > 1) out.versions.push(`${js}: ` + keys.map(k => `${k}(${vs[k].length} 頁)`).join(' / '));
}

// 4. 回歸測試
const testDir = path.join(ROOT, 'tests');
for (const f of fs.existsSync(testDir) ? fs.readdirSync(testDir).filter(n => /\.test\.c?js$/.test(n)).sort() : []) {
  const r = spawnSync(process.execPath, [path.join(testDir, f)], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  const tail = ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-1)[0] || '';
  out.tests.push({ file: `tests/${f}`, ok: r.status === 0, tail: tail.slice(0, 160) });
}

out.counts = { js: jsFiles.length, html: htmlFiles.length, inlineScripts: inline, tests: out.tests.length };
// 版本號不一致只提醒（有些頁刻意停在舊版），不算失敗
const failed = out.syntax.length + out.missing.length + out.tests.filter(t => !t.ok).length;
out.ok = failed === 0;

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(out, null, 2));
} else {
  console.log(`PROD 自我檢查：js ${out.counts.js}、html ${out.counts.html}、內嵌 script ${inline}、測試 ${out.counts.tests}`);
  console.log(`  語法錯誤 ${out.syntax.length}`); out.syntax.forEach(s => console.log('   ✗ ' + s));
  console.log(`  找不到的本地檔 ${out.missing.length}`); out.missing.forEach(s => console.log('   ✗ ' + s));
  console.log(`  同一支 js 版本號不一致（提醒）${out.versions.length}`); out.versions.forEach(s => console.log('   ! ' + s));
  out.tests.forEach(t => console.log(`  ${t.ok ? '✓' : '✗'} ${t.file}  ${t.tail}`));
  console.log(out.ok ? 'RESULT: PASS' : 'RESULT: FAIL');
}
process.exit(out.ok ? 0 : 1);
