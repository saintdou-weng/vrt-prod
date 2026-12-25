# VRT 公司電腦：生產郵件附件 → PROD 雲端收件匣（不用 AI、不用 Chrome）
# Windows PowerShell 5.1。只讀 Outlook：不分類、不搬信、不刪信、不寄信。
#
#   -Mode Check    只檢查 Outlook 有沒有登入、讀不讀得到信，什麼都不上傳
#   -Mode Collect  下載新附件 → 用 prod-collector-upload.ps1 送雲端收件匣（pending）
#   -Mode Report   查這批附件在雲端的匯入結果＋車縫/裁剪/QC 最新日期 → 發一則 Telegram
#
# 認不出的檔案不會卡住：雲端匯入程式會把它標成待確認（review），其他檔照常匯入。
# 需要的使用者環境變數（不寫進程式、不進 GitHub）：
#   VRT_GAS_URL            PROD 平台 GAS /exec 網址
#   VRT_INBOX_UPLOAD_KEY   上傳專用金鑰（只能上傳附件，不能改雲端資料），要和 Apps Script 屬性 INBOX_UPLOAD_KEY 相同
#   VRT_TG_BOT_TOKEN       發通知的 Telegram bot（沿用原本 PROD 群組的 bot）
#   VRT_TG_CHAT_ID         通知群組 chat id
#   VRT_INBOX_WRITER_KEY   （選用）只有 localImportFallback=true 時才需要
[CmdletBinding()]
param(
  [ValidateSet('Check','Collect','Report')][string]$Mode = 'Collect',
  [string]$ConfigPath = (Join-Path $PSScriptRoot 'vrtpc-config.json'),
  [string]$SinceDate = '',          # 補抓用，例如 2026-12-16（只在 Collect 用）
  [switch]$DryRun,                  # 只下載、算指紋，不上傳、不發通知
  [switch]$NoNotify
)
$ErrorActionPreference = 'Stop'
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$Cam = [TimeZoneInfo]::CreateCustomTimeZone('ICT', [TimeSpan]::FromHours(7), 'ICT', 'ICT')

function Read-Json([string]$Path, $Default) {
  if (-not (Test-Path -LiteralPath $Path)) { return $Default }
  $t = [IO.File]::ReadAllText($Path, $Utf8)
  if ([string]::IsNullOrWhiteSpace($t)) { return $Default }
  return ($t | ConvertFrom-Json)
}
function Write-Json([string]$Path, $Obj) {
  $tmp = $Path + '.tmp'
  [IO.File]::WriteAllText($tmp, ($Obj | ConvertTo-Json -Depth 8), $Utf8)
  Move-Item -LiteralPath $tmp -Destination $Path -Force
}
function Now-Cam { return [TimeZoneInfo]::ConvertTimeFromUtc([DateTime]::UtcNow, $Cam) }
function Log([string]$Msg) {
  $line = (Now-Cam).ToString('yyyy-MM-dd HH:mm:ss') + ' [' + $Mode + '] ' + $Msg
  Write-Host $line
  [IO.File]::AppendAllText((Join-Path $script:LogDir ((Now-Cam).ToString('yyyy-MM') + '.log')), $line + "`r`n", $Utf8)
}
function Get-Sha256([string]$Path) {
  $sha = [Security.Cryptography.SHA256]::Create()
  $fs = [IO.File]::OpenRead($Path)
  try { return ([BitConverter]::ToString($sha.ComputeHash($fs))).Replace('-','').ToLowerInvariant() }
  finally { $fs.Dispose(); $sha.Dispose() }
}
function Safe-Name([string]$Name) {
  $bad = [IO.Path]::GetInvalidFileNameChars() -join ''
  $re = '[' + [Regex]::Escape($bad) + ']'
  $n = [Regex]::Replace($Name, $re, '_')
  if ($n.Length -gt 150) { $n = $n.Substring(0,150) }
  return $n
}
function Mime-Of([string]$Ext) {
  switch ($Ext.ToLowerInvariant()) {
    '.xlsx' { return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
    '.xlsm' { return 'application/vnd.ms-excel.sheet.macroEnabled.12' }
    '.xlsb' { return 'application/vnd.ms-excel.sheet.binary.macroEnabled.12' }
    '.xls'  { return 'application/vnd.ms-excel' }
    '.csv'  { return 'text/csv' }
    '.pdf'  { return 'application/pdf' }
    default { return 'application/octet-stream' }
  }
}
function Is-Workday([DateTime]$Day, $Holidays) {
  return ($Day.DayOfWeek -ne [DayOfWeek]::Sunday) -and -not ($Holidays -contains $Day.ToString('yyyy-MM-dd'))
}

# ── 設定與資料夾 ──
$Cfg = Read-Json $ConfigPath $null
if (-not $Cfg) { throw 'CONFIG_MISSING' }
$DataDir = [Environment]::ExpandEnvironmentVariables([string]$Cfg.dataDir)
$script:LogDir = Join-Path $DataDir 'logs'
foreach ($d in @($DataDir, $script:LogDir, (Join-Path $DataDir 'attachments'))) { if (-not (Test-Path $d)) { New-Item -ItemType Directory -Path $d | Out-Null } }
$LedgerPath = Join-Path $DataDir 'ledger.json'
$StatePath  = Join-Path $DataDir 'state.json'
$Uploader   = Join-Path $PSScriptRoot 'prod-collector-upload.ps1'
$Holidays = @()
$hf = Join-Path $PSScriptRoot ([string]$Cfg.holidaysFile)
$hj = Read-Json $hf $null
if ($hj -and $hj.holidays) { $Holidays = @($hj.holidays) }

# 同一時間只跑一份（收信和通知共用）
$mutex = New-Object Threading.Mutex($false, 'Global\VRT_PROD_MAIL')
if (-not $mutex.WaitOne([TimeSpan]::FromMinutes(20))) { Log 'another run is still busy, skipped'; exit 0 }

try {
$State = Read-Json $StatePath ([PSCustomObject]@{})
$Ledger = @(Read-Json $LedgerPath @())
function Set-State([string]$Key, $Value) {
  if ($State.PSObject.Properties[$Key]) { $State.$Key = $Value } else { $State | Add-Member -NotePropertyName $Key -NotePropertyValue $Value }
}

# ── Outlook ──
function Open-Outlook {
  $app = $null
  try { $app = [Runtime.InteropServices.Marshal]::GetActiveObject('Outlook.Application') } catch { }
  if (-not $app) { $app = New-Object -ComObject Outlook.Application }
  $ns = $app.GetNamespace('MAPI')
  $stores = @()
  foreach ($s in $ns.Stores) {
    $keep = $true
    if ($Cfg.storeNameContains -and @($Cfg.storeNameContains).Count -gt 0) {
      $keep = $false
      foreach ($k in $Cfg.storeNameContains) { if ($s.DisplayName -like ('*' + $k + '*')) { $keep = $true } }
    }
    if ($keep) { $stores += $s }
  }
  if ($stores.Count -eq 0) { throw 'OUTLOOK_NOT_SIGNED_IN' }
  return @{ App = $app; NS = $ns; Stores = $stores }
}
function Get-MailFolders($Folder, [System.Collections.ArrayList]$Out) {
  foreach ($f in $Folder.Folders) {
    $skip = $false
    foreach ($n in $Cfg.skipFolders) { if ($f.Name -ieq $n) { $skip = $true } }
    if ($skip) { continue }
    if ($f.DefaultItemType -eq 0) { [void]$Out.Add($f) }
    Get-MailFolders $f $Out
  }
}
function Is-ProductionFolder([string]$Path) {
  $p = $Path.ToLowerInvariant()
  foreach ($k in $Cfg.productionFolders) { if ($p.Contains(([string]$k).ToLowerInvariant())) { return $true } }
  return $false
}
function Get-MessageId($Item) {
  try {
    $v = $Item.PropertyAccessor.GetProperty('http://schemas.microsoft.com/mapi/proptag/0x1035001F')
    if ($v) { return [string]$v }
  } catch { }
  return 'entry:' + [string]$Item.EntryID
}

if ($Mode -eq 'Check') {
  $o = Open-Outlook
  $folders = New-Object System.Collections.ArrayList
  foreach ($s in $o.Stores) { Get-MailFolders $s.GetRootFolder() $folders }
  $prod = @($folders | Where-Object { Is-ProductionFolder $_.FolderPath })
  $inbox = $o.NS.GetDefaultFolder(6)
  $newest = $null
  $items = $inbox.Items; $items.Sort('[ReceivedTime]', $true); $first = $items.GetFirst()
  if ($first) { $newest = $first.ReceivedTime }
  Log ('Outlook OK. stores=' + (($o.Stores | ForEach-Object { $_.DisplayName }) -join ' / ') + ' · mail folders=' + $folders.Count + ' · production folders=' + $prod.Count + ' · newest inbox mail=' + $newest)
  foreach ($f in $prod) { Log ('  production folder: ' + $f.FolderPath + ' (' + $f.Items.Count + ')') }
  Set-State 'lastCheck' ((Now-Cam).ToString('s')); Write-Json $StatePath $State
  exit 0
}

if ($Mode -eq 'Collect') {
  if (-not $DryRun) {
    if (-not (Test-Path -LiteralPath $Uploader)) { throw 'UPLOADER_MISSING' }
    if (-not $env:VRT_GAS_URL -or -not $env:VRT_INBOX_UPLOAD_KEY) { Set-State 'lastCollectError' 'COLLECTOR_CONFIG_MISSING'; Write-Json $StatePath $State; throw 'COLLECTOR_CONFIG_MISSING' }
  }
  $runStartUtc = [DateTime]::UtcNow
  if ($SinceDate) { $sinceUtc = [DateTime]::ParseExact($SinceDate, 'yyyy-MM-dd', $null).AddHours(-7) }
  elseif ($State.PSObject.Properties['lastScanUtc'] -and $State.lastScanUtc) { $sinceUtc = ([DateTime]::Parse([string]$State.lastScanUtc, $null, [Globalization.DateTimeStyles]::AdjustToUniversal -bor [Globalization.DateTimeStyles]::AssumeUniversal)).AddMinutes(-[int]$Cfg.overlapMinutes) }
  else { $sinceUtc = $runStartUtc.AddDays(-[int]$Cfg.firstRunLookbackDays) }
  try { $o = Open-Outlook } catch { Set-State 'lastCollectError' ([string]$_.Exception.Message); Write-Json $StatePath $State; Log ('Outlook error: ' + $_.Exception.Message); throw }
  try { $o.NS.SendAndReceive($false) } catch { }
  $exts = @($Cfg.extensions | ForEach-Object { ([string]$_).ToLowerInvariant() })
  $folders = New-Object System.Collections.ArrayList
  foreach ($s in $o.Stores) { Get-MailFolders $s.GetRootFolder() $folders }
  $seenKeys = @{}
  foreach ($e in $Ledger) { $seenKeys[[string]$e.key] = $e }
  $c = @{ mails = 0; files = 0; uploaded = 0; dup = 0; failed = 0; ignored = 0 }
  $sinceLocal = $sinceUtc.ToLocalTime()
  foreach ($f in $folders) {
    $isProd = Is-ProductionFolder $f.FolderPath
    $items = $f.Items
    try { $items.Sort('[ReceivedTime]', $true) } catch { continue }
    $it = $items.GetFirst()
    while ($it) {
      if ($it.Class -eq 43) {
        if ($it.ReceivedTime -lt $sinceLocal) { break }
        if ($it.Attachments.Count -gt 0) {
          $subject = [string]$it.Subject
          # 生產資料夾、主旨像生產報表、或附件檔名像生產報表，三個中一個就收；標籤訂單等排除
          $mailRelevant = $isProd -or ($subject -match $Cfg.subjectPattern)
          $anyFile = $false
          if (-not ($subject -match $Cfg.excludeSubjectPattern)) {
            for ($j = 1; $j -le $it.Attachments.Count; $j++) {
              $an = [string]$it.Attachments.Item($j).FileName
              if ($an -match $Cfg.excludeFilePattern) { continue }
              if ($exts -notcontains [IO.Path]::GetExtension($an).ToLowerInvariant()) { continue }
              if ($mailRelevant -or ($an -match $Cfg.filePattern)) { $anyFile = $true }
            }
          }
          if (-not $anyFile) { $c.ignored++ }
          else {
            $c.mails++
            $msgId = Get-MessageId $it
            $rt = [DateTime]$it.ReceivedTime
            $off = [TimeZoneInfo]::Local.GetUtcOffset($rt)
            $receivedIso = (New-Object DateTimeOffset($rt, $off)).ToString('yyyy-MM-ddTHH:mm:sszzz')
            $month = $rt.ToString('yyyy-MM')
            $dir = Join-Path (Join-Path $DataDir 'attachments') $month
            if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
            for ($i = 1; $i -le $it.Attachments.Count; $i++) {
              $att = $it.Attachments.Item($i)
              if ($att.Type -ne 1) { continue }
              $name = [string]$att.FileName
              $ext = [IO.Path]::GetExtension($name).ToLowerInvariant()
              if ($exts -notcontains $ext) { continue }
              if ($name -match $Cfg.excludeFilePattern) { continue }
              if (-not $mailRelevant -and -not ($name -match $Cfg.filePattern)) { continue }
              $c.files++
              $local = Join-Path $dir ($rt.ToString('yyyyMMdd_HHmmss') + '_' + $i + '_' + (Safe-Name $name))
              if (-not (Test-Path -LiteralPath $local)) { $att.SaveAsFile($local) }
              $hash = Get-Sha256 $local
              $key = $msgId + '|' + $name + '|' + $hash
              $entry = $seenKeys[$key]
              if ($entry -and $entry.status -eq 'uploaded') { $c.dup++; continue }
              if (-not $entry) {
                $entry = [PSCustomObject]@{ key = $key; messageId = $msgId; subject = $subject; folder = [string]$f.FolderPath; fileName = $name; localPath = $local; sha256 = $hash; receivedAt = $receivedIso; downloadedAt = (Now-Cam).ToString('s'); status = 'downloaded'; attempts = 0; error = ''; receiptId = ''; queueStatus = ''; uploadedAt = ''; reported = $false; cloudStatus = ''; module = '' }
                $Ledger += $entry; $seenKeys[$key] = $entry
              }
              if ($DryRun) { continue }
              if ([int]$entry.attempts -ge [int]$Cfg.maxAttempts) { $c.failed++; continue }
              $entry.attempts = [int]$entry.attempts + 1
              try {
                $ref = 'outlook:' + $msgId + '#' + $i
                if ($ref.Length -gt 500) { $ref = $ref.Substring(0,500) }
                $r = & $Uploader -Path $local -Source email -SourceRef $ref -OriginalName $name -SourceReceivedAt $receivedIso -Mime (Mime-Of $ext)
                $entry.status = 'uploaded'; $entry.error = ''; $entry.receiptId = [string]$r.receiptId; $entry.queueStatus = [string]$r.queueStatus; $entry.uploadedAt = (Now-Cam).ToString('s')
                $c.uploaded++
              } catch {
                $entry.status = 'failed'; $entry.error = [string]$_.Exception.Message; $c.failed++
                Log ('upload failed: ' + $name + ' · ' + $entry.error)
              }
            }
          }
        }
      }
      $it = $items.GetNext()
    }
  }
  Write-Json $LedgerPath $Ledger
  if (-not $DryRun) { Set-State 'lastScanUtc' ($runStartUtc.ToString('o')) }
  Set-State 'lastCollect' ((Now-Cam).ToString('s')); Set-State 'lastCollectError' ''
  Write-Json $StatePath $State
  Log ('since ' + $sinceLocal.ToString('yyyy-MM-dd HH:mm') + ' · mails ' + $c.mails + ' · files ' + $c.files + ' · uploaded ' + $c.uploaded + ' · already ' + $c.dup + ' · failed ' + $c.failed + ' · other mails ignored ' + $c.ignored + $(if ($DryRun) { ' · DRY RUN' } else { '' }))
  exit 0
}

if ($Mode -eq 'Report') {
  if (-not $env:VRT_GAS_URL) { throw 'VRT_GAS_URL_MISSING' }
  $gas = $env:VRT_GAS_URL
  function Gas-Get([hashtable]$P) {
    $q = ($P.GetEnumerator() | ForEach-Object { [Uri]::EscapeDataString($_.Key) + '=' + [Uri]::EscapeDataString([string]$_.Value) }) -join '&'
    $r = Invoke-RestMethod -Uri ($gas + '?' + $q) -Method Get -TimeoutSec 120
    if ($r.ok -eq $false) { throw [string]$r.error }
    if ($r.data) { return $r.data } else { return $r }
  }
  function Gas-Post([hashtable]$P) {
    $body = $Utf8.GetBytes(($P | ConvertTo-Json -Compress -Depth 4))
    $r = Invoke-RestMethod -Uri $gas -Method Post -ContentType 'text/plain; charset=utf-8' -Body $body -TimeoutSec 120
    if ($r.ok -eq $false) { throw [string]$r.error }
    if ($r.data) { return $r.data } else { return $r }
  }
  $todayCam = (Now-Cam).Date
  # Telegram（vrtpc-telegram.py 寫的 tg-ledger.json）跟郵件一起報
  $TgLedgerPath = Join-Path $DataDir 'tg-ledger.json'
  $TgLedger = @(Read-Json $TgLedgerPath @())
  $TgState = Read-Json (Join-Path $DataDir 'tg-state.json') ([PSCustomObject]@{})
  $mailNew = @($Ledger | Where-Object { $_.status -eq 'uploaded' -and -not $_.reported })
  $tgNew = @($TgLedger | Where-Object { ($_.status -eq 'uploaded' -or $_.status -eq 'cloud_had') -and -not $_.reported })
  $pendingReport = @($mailNew) + @($tgNew)
  $big = @($TgLedger | Where-Object { $_.status -eq 'big' -and -not $_.reported })
  $failed = @($Ledger | Where-Object { $_.status -eq 'failed' -and -not $_.reported }) + @($TgLedger | Where-Object { $_.status -eq 'failed' -and -not $_.reported })

  function Read-Cloud($Entries) {
    if ($Entries.Count -eq 0) { return }
    $hashes = @($Entries | ForEach-Object { $_.sha256 } | Select-Object -Unique)
    $res = Gas-Post @{ action = 'inboxLedger'; hashes = $hashes }
    foreach ($e in $Entries) {
      $hit = $null
      if ($res.found) { $hit = $res.found.($e.sha256) }
      if ($hit) { $e.cloudStatus = [string]$hit.status; $e.module = [string]$hit.module } else { $e.cloudStatus = 'missing' }
    }
  }
  $cloudErr = ''
  try { Read-Cloud $pendingReport } catch { $cloudErr = [string]$_.Exception.Message }

  # 選用：GitHub 排程沒跑時，在這台電腦自己匯入（需要 Node 22 和 VRT_INBOX_WRITER_KEY）
  $stillPending = @($pendingReport | Where-Object { $_.cloudStatus -eq 'pending' })
  if ($Cfg.localImportFallback -and $stillPending.Count -gt 0 -and $env:VRT_INBOX_WRITER_KEY -and (Get-Command node -ErrorAction SilentlyContinue)) {
    $importer = Join-Path $PSScriptRoot 'repo\scripts\prod-inbox-import.mjs'
    if (Test-Path -LiteralPath $importer) {
      Log 'pending files found, running local import fallback'
      & node $importer 2>&1 | ForEach-Object { Log ('  import: ' + $_) }
      try { Read-Cloud $pendingReport } catch { $cloudErr = [string]$_.Exception.Message }
    }
  }

  # 車縫/裁剪/QC 雲端最新日期（唯讀，跟斷線檢查同一套）
  $dateFields = @('date','recordDate','reportDate','testDate','effectiveDate','shipmentDate','receiveDate','useDate','snapshotDate','poDate','orderDate','etd','custShip','startDate','endDate','finishDate','as_of_date','sourceDate')
  $latest = @{}; $stale = @()
  foreach ($m in $Cfg.expectedDaily) {
    $tool = [string]$m.tool
    try {
      $man = Gas-Get @{ action = 'smartManifest'; tool = $tool }
      $keys = @($man.hashes.PSObject.Properties | Where-Object { $_.Name -like 'm:*' -and $_.Name.Substring(2,7) -le $todayCam.ToString('yyyy-MM') } | ForEach-Object { $_.Name } | Sort-Object)
      $best = $null
      if ($keys.Count -gt 0) {
        $recent = $keys[([Math]::Max(0, $keys.Count - 3))..($keys.Count - 1)]
        [array]::Reverse($recent)
        foreach ($k in $recent) {
          $b = Gas-Get @{ action = 'smartBucket'; tool = $tool; bucket = $k; hash = [string]$man.hashes.$k }
          foreach ($row in @($b.records)) {
            foreach ($fld in $dateFields) {
              $v = [string]$row.$fld
              if ($v.Length -ge 10 -and $v[4] -eq '-' -and $v[7] -eq '-') {
                $d = [DateTime]::MinValue
                if ([DateTime]::TryParseExact($v.Substring(0,10), 'yyyy-MM-dd', $null, 'None', [ref]$d)) { if ($d -le $todayCam -and ($best -eq $null -or $d -gt $best)) { $best = $d } }
                break
              }
            }
          }
          if ($best) { break }
        }
      }
      $latest[$tool] = $best
      $miss = 0
      if ($best) { $d = $best.AddDays(1); while ($d -lt $todayCam) { if (Is-Workday $d $Holidays) { $miss++ }; $d = $d.AddDays(1) } }
      if (-not $best -or $miss -gt [int]$Cfg.maxMissingWorkdays) { $stale += ([string]$m.name + '（最新 ' + $(if ($best) { $best.ToString('M/d') } else { '無' }) + '，缺 ' + $miss + ' 個工作天）') }
    } catch { $latest[$tool] = $null; $cloudErr = '雲端日期讀不到' }
  }

  # 組通知（只在有新檔、失敗、待確認或缺資料時發）
  $done = @($pendingReport | Where-Object { $_.cloudStatus -eq 'done' })
  $review = @($pendingReport | Where-Object { $_.cloudStatus -eq 'review' -or $_.cloudStatus -eq 'error' })
  $waiting = @($pendingReport | Where-Object { $_.cloudStatus -eq 'pending' -or $_.cloudStatus -eq 'missing' -or -not $_.cloudStatus })
  $lines = New-Object System.Collections.ArrayList
  [void]$lines.Add('📥 VRT 電腦收信匯入｜' + (Now-Cam).ToString('M/d HH:mm'))
  # 收信要 Windows 已登入（Outlook）；這一輪該收而沒收，多半是停電重開機後還沒人登入
  $nowC = Now-Cam
  $expected = if ($nowC.Hour -ge 14) { $nowC.Date.AddHours(14).AddMinutes(10) } else { $nowC.Date.AddHours(10).AddMinutes(10) }
  $lastC = $null; if ($State.PSObject.Properties['lastCollect'] -and $State.lastCollect) { $lastC = [DateTime]::Parse([string]$State.lastCollect) }
  $collectMissed = (Is-Workday $nowC.Date $Holidays) -and ($nowC -gt $expected.AddMinutes(20)) -and (-not $lastC -or $lastC -lt $expected.AddMinutes(-5))
  if ($collectMissed) { [void]$lines.Add('🔴 這一輪郵件沒收：公司電腦還沒登入 Windows（停電重開機後要登入一次）；Telegram 和匯入照常') }
  if ($State.PSObject.Properties['lastCollectError'] -and $State.lastCollectError) { [void]$lines.Add('🔴 收信失敗：' + $(if ($State.lastCollectError -eq 'OUTLOOK_NOT_SIGNED_IN') { 'Outlook 沒有登入信箱' } else { [string]$State.lastCollectError })) }
  if ($TgState.PSObject.Properties['lastError'] -and $TgState.lastError) { [void]$lines.Add('🔴 Telegram 沒有登入：要在這台電腦重新輸入登入碼') }
  # 這台電腦 10:30／14:30 的匯入結果（vrtpc-prod-import.ps1 寫的 import-state.json）
  $importFail = $false
  $impPath = Join-Path $DataDir 'import-state.json'
  if (Test-Path -LiteralPath $impPath) {
    try {
      $imp = Get-Content -LiteralPath $impPath -Raw -Encoding UTF8 | ConvertFrom-Json
      if (-not $imp.ok -and $imp.mode -eq 'import' -and ([string]$imp.lastRunAt).StartsWith((Now-Cam).ToString('yyyy-MM-dd'))) { $importFail = $true; [void]$lines.Add('🔴 匯入沒跑成：' + [string]$imp.explain) }
    } catch { }
  }
  if ($pendingReport.Count -gt 0) {
    # Paul 12/25：要看收了哪些信、下載了哪些檔（信件主旨＋檔名按車縫／裁剪／QC 分開）
    $mails = @($mailNew | Group-Object messageId)
    [void]$lines.Add('📨 收到 ' + $mails.Count + ' 封信、' + $mailNew.Count + ' 個附件｜💬 Telegram ' + $tgNew.Count + ' 檔')
    $shown = 0
    foreach ($g in ($mails | Select-Object -First 8)) {
      $subj = [string]$g.Group[0].subject; if ($subj.Length -gt 60) { $subj = $subj.Substring(0, 60) + '…' }
      [void]$lines.Add('✉️ ' + $subj + '（' + $g.Count + ' 檔）'); $shown++
    }
    if ($mails.Count -gt $shown) { [void]$lines.Add('✉️ 另 ' + ($mails.Count - $shown) + ' 封') }
    $modName = @{ sewing = '🧵 車縫'; cutting = '✂️ 裁剪'; qc = '🔍 QC'; finalinsp = '✅ Final 驗貨文件'; poref = '📦 主輔料 PO（採購單參考）' }
    $listed = 0; $maxFiles = 10
    foreach ($grp in @('sewing', 'cutting', 'qc', 'finalinsp', 'poref', '')) {
      $fs = @($pendingReport | Where-Object { if ($grp) { $_.module -eq $grp } else { -not $modName.ContainsKey([string]$_.module) } })
      if ($fs.Count -eq 0) { continue }
      $label = if ($grp) { $modName[$grp] } else { '📄 其他' }
      $names = @($fs | ForEach-Object { [string]$_.fileName } | Select-Object -Unique)
      $room = [Math]::Max(0, $maxFiles - $listed)
      $part = @($names | Select-Object -First $room)
      $listed += $part.Count
      $tail = if ($names.Count -gt $part.Count) { $(if ($part.Count -gt 0) { '…' } else { '' }) + '另 ' + ($names.Count - $part.Count) + ' 檔' } else { '' }
      [void]$lines.Add($label + ' ' + $names.Count + ' 檔：' + (($part -join '、') + $(if ($tail) { $(if ($part.Count -gt 0) { '、' } else { '' }) + $tail } else { '' })))
    }
  }
  if ($big.Count -gt 0) { [void]$lines.Add('🟡 大檔待人工（超過 15 MB，已存這台電腦）' + $big.Count + ' 檔：' + (($big | Select-Object -First 3 | ForEach-Object { $_.fileName }) -join '、')) }
  if ($pendingReport.Count -gt 0) {
    $byMod = ($done | Group-Object module | ForEach-Object { $_.Name + ' ' + $_.Count }) -join '、'
    [void]$lines.Add('✅ 已匯入 ' + $done.Count + ' 檔' + $(if ($byMod) { '（' + $byMod + '）' } else { '' }))
    if ($review.Count -gt 0) { [void]$lines.Add('🟡 待確認 ' + $review.Count + ' 檔：' + (($review | Select-Object -First 5 | ForEach-Object { $_.fileName }) -join '、')) }
    if ($waiting.Count -gt 0) { [void]$lines.Add('⏳ 雲端還沒匯入 ' + $waiting.Count + ' 檔（排程未跑或在排隊）') }
  }
  if ($failed.Count -gt 0) { [void]$lines.Add('🔴 上傳失敗 ' + $failed.Count + ' 檔：' + (($failed | Select-Object -First 3 | ForEach-Object { $_.fileName + ' · ' + $_.error }) -join '；')) }
  $dl = @(); foreach ($m in $Cfg.expectedDaily) { $v = $latest[[string]$m.tool]; $dl += ([string]$m.name + ' ' + $(if ($v) { $v.ToString('M/d') } else { '—' })) }
  [void]$lines.Add('📅 雲端最新：' + ($dl -join '｜'))
  if ($stale.Count -gt 0) { [void]$lines.Add('⚠️ 缺資料：' + ($stale -join '；')) }
  if ($cloudErr) { [void]$lines.Add('⚠️ ' + $cloudErr) }
  # 只有缺資料、沒有新檔時，一天只在早上那次提醒，下午不重複
  $staleWorth = ($stale.Count -gt 0) -and ((Now-Cam).Hour -lt 12)
  $worth = $collectMissed -or $importFail -or ($pendingReport.Count -gt 0) -or ($failed.Count -gt 0) -or ($big.Count -gt 0) -or ($TgState.PSObject.Properties['lastError'] -and $TgState.lastError) -or $staleWorth -or ($State.PSObject.Properties['lastCollectError'] -and $State.lastCollectError) -or $cloudErr
  $text = $lines -join "`n"
  Log ($text -replace "`n", ' · ')
  if ($worth -and -not $NoNotify -and -not $DryRun) {
    # Paul 12/25：由 PROD 雲端的機器人私訊他（這台不放機器人資料，用上傳金鑰證明是這台）；
    # 私訊對象＝Paul 自己的 Telegram 數字 id（vrtpc-telegram.py 寫的 tg-me.json，或設定檔 notify.chatId），雲端第一次收到後就固定。
    $sent = $false
    $chatId = ''
    if ($Cfg.PSObject.Properties['notify'] -and $Cfg.notify.chatId) { $chatId = [string]$Cfg.notify.chatId }
    $mePath = Join-Path $DataDir 'tg-me.json'
    if (-not $chatId -and (Test-Path -LiteralPath $mePath)) { try { $chatId = [string](Get-Content -LiteralPath $mePath -Raw -Encoding UTF8 | ConvertFrom-Json).id } catch { } }
    if ($env:VRT_INBOX_UPLOAD_KEY) {
      try {
        $r = Gas-Post @{ action = 'inboxPcReport'; inboxUploadKey = $env:VRT_INBOX_UPLOAD_KEY; chatId = $chatId; text = $text }
        # 雲端外層回 ok，真正的 Telegram 結果在裡面；Telegram 失敗（例如 Paul 還沒私訊過機器人＝chat not found）不能算已發
        if ($r -and $r.ok -eq $false) { throw ('Telegram: ' + [string]$r.error) }
        $sent = $true; Log 'notification sent via PROD bot (private chat), Telegram ok'
      } catch { Log ('PROD bot notification failed: ' + $_.Exception.Message) }
    }
    if (-not $sent -and $env:VRT_TG_BOT_TOKEN -and $env:VRT_TG_CHAT_ID) {
      $body = $Utf8.GetBytes((@{ chat_id = $env:VRT_TG_CHAT_ID; text = $text; disable_web_page_preview = $true } | ConvertTo-Json -Compress))
      Invoke-RestMethod -Uri ('https://api.telegram.org/bot' + $env:VRT_TG_BOT_TOKEN + '/sendMessage') -Method Post -ContentType 'application/json; charset=utf-8' -Body $body -TimeoutSec 60 | Out-Null
      $sent = $true
    }
    if (-not $sent) { Log 'Telegram notification not sent' ; Set-State 'lastNotifyError' 'NOT_SENT' }
    else {
      Set-State 'lastNotifyError' ''
      # 只把有結果的標成已報；還在排隊的下次再報一次
      foreach ($e in $pendingReport) { if ($e.cloudStatus -eq 'done' -or $e.cloudStatus -eq 'review' -or $e.cloudStatus -eq 'error') { $e.reported = $true } }
      foreach ($e in $failed) { $e.reported = $true }
      foreach ($e in $big) { $e.reported = $true }
    }
  }
  Write-Json $LedgerPath $Ledger
  if ($TgLedger.Count -gt 0) { Write-Json $TgLedgerPath $TgLedger }
  Set-State 'lastReport' ((Now-Cam).ToString('s')); Write-Json $StatePath $State
  exit 0
}
} finally { $mutex.ReleaseMutex() }
