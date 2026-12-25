#!/usr/bin/env python3
"""VRT 公司電腦：用 Paul 自己的 Telegram 帳號在背景收生產群組檔案 → PROD 雲端收件匣（不用 AI、不用開 Telegram 視窗）。

  python vrtpc-telegram.py --login     第一次：在這台電腦輸入手機收到的登入碼（有兩步驟密碼也要輸入）
  python vrtpc-telegram.py             收檔＋按表情＋送雲端（排程用，跟郵件收信同一時段）
  python vrtpc-telegram.py --dry-run   只下載、算指紋，不上傳、不按表情

- 登入檔（session）只存在這台電腦 C:\\VRT\\prod-mail\\tg\\，不上傳、不進 GitHub。
- 雲端已有同指紋的檔（GAS 機器人已收到的）不再上傳；超過 15 MB 的檔先存本機，在通知列為「大檔待人工」。
- 每個新檔按一個表情：只從正面表情（讚、加油、收到、感謝這類）隨機挑，Paul 已經按過的不再按。
- 結果寫進 data\\tg-ledger.json，匯入通知（vrtpc-prod-mail.ps1 -Mode Report）會跟郵件一起報。
需要：pip install telethon；使用者環境變數 VRT_TG_API_ID、VRT_TG_API_HASH（my.telegram.org 的 App），VRT_GAS_URL、VRT_INBOX_UPLOAD_KEY。
"""
import argparse
import asyncio
import datetime as dt
import hashlib
import json
import os
import random
import re
import subprocess
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CFG = json.load(open(os.path.join(HERE, 'vrtpc-config.json'), encoding='utf-8'))
TG = CFG.get('telegram', {})
DATA = os.path.expandvars(CFG['dataDir'])
TG_DIR = os.path.join(os.path.dirname(DATA), 'tg')
LEDGER = os.path.join(DATA, 'tg-ledger.json')
STATE = os.path.join(DATA, 'tg-state.json')
UPLOADER = os.path.join(HERE, 'prod-collector-upload.ps1')
MAX_UPLOAD = 15 * 1024 * 1024
CAM = dt.timezone(dt.timedelta(hours=7))
# Paul 12/21：只按正面表情（讚、加油、收到、感謝這類）。設定檔裡不在這份清單的表情一律不用。
POSITIVE = {'👍', '👌', '🙏', '👏', '🔥', '💯', '🤝', '🏆', '🎉', '🫡', '✍', '🆒', '❤', '🤗', '🤩'}


def load(path, default):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except (FileNotFoundError, ValueError):
        return default


def save(path, obj):
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def log(msg):
    line = dt.datetime.now(CAM).strftime('%Y-%m-%d %H:%M:%S') + ' [Telegram] ' + msg
    print(line)
    os.makedirs(os.path.join(DATA, 'logs'), exist_ok=True)
    with open(os.path.join(DATA, 'logs', dt.datetime.now(CAM).strftime('%Y-%m') + '.log'), 'a', encoding='utf-8') as f:
        f.write(line + '\n')


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def cloud_known(hashes):
    """唯讀：雲端收件匣已有哪些指紋（GAS inboxLedger）。"""
    url = os.environ.get('VRT_GAS_URL', '')
    if not url or not hashes:
        return {}
    body = json.dumps({'action': 'inboxLedger', 'hashes': hashes}).encode('utf-8')
    req = urllib.request.Request(url, data=body, headers={'Content-Type': 'text/plain; charset=utf-8'})
    with urllib.request.urlopen(req, timeout=120) as r:
        j = json.loads(r.read().decode('utf-8'))
    j = j.get('data', j) if isinstance(j, dict) else {}
    return j.get('found') or {}


def upload(path, ref, name, received_iso, mime):
    ps = os.path.join(os.environ.get('WINDIR', r'C:\Windows'), r'System32\WindowsPowerShell\v1.0\powershell.exe')
    cmd = [ps, '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', UPLOADER,
           '-Path', path, '-Source', 'telegram', '-SourceRef', ref, '-OriginalName', name,
           '-SourceReceivedAt', received_iso, '-Mime', mime]
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    if p.returncode != 0:
        msg = (p.stderr or p.stdout or 'upload failed').strip().splitlines()
        raise RuntimeError(next((m for m in msg if 'COLLECTOR_' in m), msg[-1] if msg else 'upload failed')[:200])
    m = re.search(r'receiptId\s*:\s*(\S+)', p.stdout)
    q = re.search(r'queueStatus\s*:\s*(\S+)', p.stdout)
    return (m.group(1) if m else ''), (q.group(1) if q else '')


def mime_of(name):
    ext = os.path.splitext(name)[1].lower()
    return {'.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.xls': 'application/vnd.ms-excel',
            '.xlsm': 'application/vnd.ms-excel.sheet.macroEnabled.12', '.xlsb': 'application/vnd.ms-excel.sheet.binary.macroEnabled.12',
            '.csv': 'text/csv', '.pdf': 'application/pdf', '.zip': 'application/zip'}.get(ext, 'application/octet-stream')


def already_reacted(msg):
    r = getattr(msg, 'reactions', None)
    if not r:
        return False
    for res in getattr(r, 'results', None) or []:
        if getattr(res, 'chosen_order', None) is not None:
            return True
    return False


async def react(client, chat, msg, functions, types):
    pool = [x for x in (TG.get('reactions') or []) if x in POSITIVE] or ['👍']
    random.shuffle(pool)
    for emo in pool[:6]:  # 群組限制某些表情時換下一個
        try:
            await client(functions.messages.SendReactionRequest(peer=chat, msg_id=msg.id, reaction=[types.ReactionEmoji(emoticon=emo)]))
            return emo
        except Exception as e:  # REACTION_INVALID 等
            last = str(e)
    log('reaction skipped: ' + last[:80])
    return ''


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--login', action='store_true')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--since', default='')  # 補抓，例如 2026-12-16
    a = ap.parse_args()
    from telethon import TelegramClient, functions, types  # pip install telethon

    api_id, api_hash = os.environ.get('VRT_TG_API_ID'), os.environ.get('VRT_TG_API_HASH')
    if not api_id or not api_hash:
        sys.exit('VRT_TG_API_ID / VRT_TG_API_HASH not set')
    os.makedirs(TG_DIR, exist_ok=True)
    os.makedirs(DATA, exist_ok=True)
    client = TelegramClient(os.path.join(TG_DIR, 'paul'), int(api_id), api_hash)
    if a.login:
        await client.start()  # 在主控台輸入手機號碼、登入碼（和兩步驟密碼）
        me = await client.get_me()
        save(os.path.join(DATA, 'tg-me.json'), {'id': me.id, 'savedAt': dt.datetime.now(CAM).isoformat(timespec='seconds')})
        log('login OK as ' + (me.first_name or '') + ' — session kept only on this PC')
        await client.disconnect()
        return
    await client.connect()
    if not await client.is_user_authorized():
        st = load(STATE, {}); st['lastError'] = 'TELEGRAM_NOT_LOGGED_IN'; save(STATE, st)
        log('not logged in — run with --login once on this PC')
        return
    # Paul 12/25：收信摘要由 PROD 機器人私訊他；他的私訊 chat id 就是他自己的 Telegram 數字 id（只存這台電腦）
    try:
        me = await client.get_me()
        save(os.path.join(DATA, 'tg-me.json'), {'id': me.id, 'savedAt': dt.datetime.now(CAM).isoformat(timespec='seconds')})
    except Exception as ex:
        log('could not read own id: ' + str(ex)[:120])

    ledger = load(LEDGER, [])
    seen = {e['key']: e for e in ledger}
    state = load(STATE, {})
    exts = set(x.lower() for x in CFG['extensions']) | set(x.lower() for x in TG.get('extraExtensions', []))
    lookback = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=int(TG.get('firstRunLookbackDays', 3)))
    if a.since:
        lookback = dt.datetime.fromisoformat(a.since).replace(tzinfo=CAM).astimezone(dt.timezone.utc)
    out_dir = os.path.join(DATA, 'telegram', dt.datetime.now(CAM).strftime('%Y-%m'))
    os.makedirs(out_dir, exist_ok=True)

    wanted_ids = set(str(x) for x in TG.get('chatIds', []))
    wanted_titles = [t.lower() for t in TG.get('chatTitles', [])]
    # Paul 12/24: never collect from these groups, even if their id is in chatIds
    skip_titles = [t.lower() for t in TG.get('excludeTitles', [])]
    chats = []
    async for d in client.iter_dialogs():
        if not (d.is_group or d.is_channel):
            continue
        title = (d.name or '').lower()
        if any(t in title for t in skip_titles):
            continue
        if str(d.id) in wanted_ids or any(t in title for t in wanted_titles):
            chats.append(d)
    log('groups: ' + ', '.join(d.name for d in chats))

    counts = {'files': 0, 'uploaded': 0, 'cloudHad': 0, 'big': 0, 'failed': 0, 'reacted': 0}
    new_entries = []
    for d in chats:
        last_id = 0 if a.since else int(state.get('lastId', {}).get(str(d.id), 0))
        async for msg in client.iter_messages(d.entity, min_id=last_id, reverse=True, offset_date=None if last_id else lookback):
            if last_id == 0 and msg.date < lookback:
                continue
            state.setdefault('lastId', {})[str(d.id)] = msg.id
            if not msg.document:
                continue
            name = (msg.file.name if msg.file else '') or ('file_%d' % msg.id)
            if os.path.splitext(name)[1].lower() not in exts:
                continue
            key = '%s:%s:%s' % (d.id, msg.id, name)
            if key in seen and seen[key]['status'] in ('uploaded', 'cloud_had', 'big'):
                continue
            counts['files'] += 1
            local = os.path.join(out_dir, msg.date.astimezone(CAM).strftime('%Y%m%d_%H%M%S') + '_%d_' % msg.id + re.sub(r'[\\/:*?"<>|]', '_', name)[:150])
            if not os.path.exists(local):
                await client.download_media(msg, file=local)
            e = seen.get(key) or {'key': key, 'chat': d.name, 'chatId': d.id, 'messageId': msg.id, 'fileName': name, 'localPath': local,
                                  'receivedAt': msg.date.astimezone(CAM).isoformat(timespec='seconds'), 'status': 'downloaded', 'attempts': 0,
                                  'error': '', 'receiptId': '', 'queueStatus': '', 'reported': False, 'cloudStatus': '', 'module': '', 'reaction': ''}
            e['sha256'] = sha256(local)
            e['size'] = os.path.getsize(local)
            if key not in seen:
                ledger.append(e); seen[key] = e
            new_entries.append(e)
            if a.dry_run and e['size'] > MAX_UPLOAD:
                counts['big'] += 1  # 試跑也列出大檔數
            if not a.dry_run and TG.get('react', True) and not msg.out and not already_reacted(msg) and not e['reaction']:
                e['reaction'] = await react(client, d.entity, msg, functions, types)
                if e['reaction']:
                    counts['reacted'] += 1

    if not a.dry_run and new_entries:
        try:
            known = cloud_known(sorted(set(e['sha256'] for e in new_entries)))
        except Exception as ex:
            known = {}; log('inboxLedger read failed: ' + str(ex)[:120])
        for e in new_entries:
            if e['sha256'] in known:  # GAS 的機器人已經收過同一個檔
                e['status'] = 'cloud_had'; e['cloudStatus'] = known[e['sha256']].get('status', ''); counts['cloudHad'] += 1
                continue
            if e['size'] > MAX_UPLOAD:
                e['status'] = 'big'; counts['big'] += 1
                continue
            if e['attempts'] >= int(CFG.get('maxAttempts', 5)):
                counts['failed'] += 1; continue
            e['attempts'] += 1
            try:
                ref = 'telegram:%s:%s' % (e['chatId'], e['messageId'])
                received = dt.datetime.fromisoformat(e['receivedAt']).isoformat(timespec='seconds')
                e['receiptId'], e['queueStatus'] = upload(e['localPath'], ref, e['fileName'], received, mime_of(e['fileName']))
                e['status'] = 'uploaded'; e['error'] = ''; counts['uploaded'] += 1
            except Exception as ex:
                e['status'] = 'failed'; e['error'] = str(ex)[:200]; counts['failed'] += 1
                log('upload failed: %s · %s' % (e['fileName'], e['error']))
    save(LEDGER, ledger)
    if not a.dry_run:
        state['lastRun'] = dt.datetime.now(CAM).isoformat(timespec='seconds'); state['lastError'] = ''
        save(STATE, state)
    log(' · '.join('%s %d' % kv for kv in counts.items()) + (' · DRY RUN' if a.dry_run else ''))
    await client.disconnect()


if __name__ == '__main__':
    asyncio.run(main())
