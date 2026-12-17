#!/usr/bin/env python3
"""每天檢查車縫、裁剪、QC 的雲端最新資料日期（不用 AI）。

讀 PROD 雲端（GAS /exec 的 smartManifest、smartBucket，跟網頁同步用的是同一組唯讀動作），
找出每個模組最後一天有資料的日期，算出中間少了幾個工作天（週一到週六，扣掉假日清單）。
超過 1 個工作天沒有新資料，就標成「斷線」。結果只寫日期和天數，不寫任何生產數字。
2026-12-17 Paul 要求：資料斷了一天就要知道；能用程式就不用 AI。
"""
import datetime as dt
import json
import os
import sys
import time
import urllib.parse
import urllib.request

GAS_URL = os.environ.get('VRT_GAS_URL', '').strip()
TZ = dt.timezone(dt.timedelta(hours=7))  # Asia/Phnom_Penh
MODULES = [('sewing', '車縫 Sewing'), ('cutting', '裁剪 Cutting'), ('qc', 'QC')]
MAX_MISSING_WORKDAYS = 1
# 跟網頁同步（vrt-smart-sync-v3.js）同一組日期欄位，取第一個有效的
DATE_FIELDS = ['date', 'recordDate', 'reportDate', 'testDate', 'effectiveDate', 'shipmentDate', 'receiveDate',
               'useDate', 'snapshotDate', 'poDate', 'orderDate', 'etd', 'custShip', 'startDate', 'endDate',
               'finishDate', 'as_of_date', 'sourceDate']


def load_holidays(path):
    try:
        with open(path, encoding='utf-8') as f:
            return set(json.load(f).get('holidays', []))
    except FileNotFoundError:
        return set()


def get_json(params, tries=3):
    url = GAS_URL + ('&' if '?' in GAS_URL else '?') + urllib.parse.urlencode(params)
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'vrt-data-freshness'})
            with urllib.request.urlopen(req, timeout=90) as r:
                j = json.loads(r.read().decode('utf-8'))
            if isinstance(j, dict) and j.get('ok') is False:
                raise RuntimeError(j.get('error') or 'cloud error')
            return j.get('data', j) if isinstance(j, dict) else j
        except Exception as e:  # retry on busy / timeout
            last = e
            time.sleep(10 * (i + 1))
    raise RuntimeError(f"{params.get('action')} {params.get('tool')}: {last}")


def norm_date(v):
    s = str(v or '').strip()
    if len(s) >= 10 and s[4] == '-' and s[7] == '-':
        try:
            return dt.date.fromisoformat(s[:10])
        except ValueError:
            return None
    return None


def latest_date(tool, today):
    m = get_json({'action': 'smartManifest', 'tool': tool})
    hashes = m.get('hashes') or {}
    months = sorted(k for k in hashes if k.startswith('m:') and k[2:9] <= today.isoformat()[:7])
    for k in reversed(months[-3:]):  # newest month first, look back at most 3 months
        b = get_json({'action': 'smartBucket', 'tool': tool, 'bucket': k, 'hash': hashes[k]})
        rows = b.get('records') if isinstance(b, dict) else None
        if not isinstance(rows, list):
            raise RuntimeError(f'{tool} {k}: bucket format')
        days = []
        for r in rows:
            for f in DATE_FIELDS:
                d = norm_date(r.get(f) if isinstance(r, dict) else None)
                if d:
                    days.append(d)
                    break
        days = [d for d in days if d <= today]
        if days:
            return max(days)
    return None


def missing_workdays(latest, today, holidays):
    """工作天：latest 之後、今天之前（不含今天，今天的報表通常隔天才到）。"""
    if latest is None:
        return None
    n, d = 0, latest + dt.timedelta(days=1)
    while d < today:
        if d.weekday() != 6 and d.isoformat() not in holidays:
            n += 1
        d += dt.timedelta(days=1)
    return n


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else 'freshness.json'
    holidays = load_holidays(os.path.join(os.path.dirname(__file__), 'data_freshness_holidays.json'))
    now = dt.datetime.now(TZ)
    today = now.date()
    result = {'checkedAt': now.isoformat(timespec='minutes'), 'today': today.isoformat(),
              'rule': f'超過 {MAX_MISSING_WORKDAYS} 個工作天沒有新資料＝斷線（週日與假日不算）',
              'modules': [], 'stale': [], 'errors': []}
    if not GAS_URL:
        result['errors'].append('VRT_GAS_URL 沒設定')
    for tool, name in MODULES:
        item = {'tool': tool, 'name': name, 'latestDate': None, 'missingWorkdays': None, 'stale': False}
        if GAS_URL:
            try:
                ld = latest_date(tool, today)
                item['latestDate'] = ld.isoformat() if ld else None
                item['missingWorkdays'] = missing_workdays(ld, today, holidays)
                item['stale'] = ld is None or item['missingWorkdays'] > MAX_MISSING_WORKDAYS
            except Exception as e:
                item['error'] = str(e)[:200]
                result['errors'].append(f'{name}: 讀不到雲端')
        if item['stale']:
            result['stale'].append(tool)
        result['modules'].append(item)
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    # 讀不到雲端才讓這次執行失敗（GitHub 會寄信）；資料斷線由台帳複驗排程通知，不重複寄信。
    return 1 if result['errors'] else 0


if __name__ == '__main__':
    sys.exit(main())
