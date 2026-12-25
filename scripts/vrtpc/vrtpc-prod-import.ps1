# VRT 公司電腦：定時把 PROD 雲端收件匣的檔案匯入 PROD（不用 AI、不用瀏覽器）。
# Paul 12/21：GitHub 的定時排程會晚好幾小時或不跑，主力改由這台電腦 10:30、14:30（週一到週五）觸發；
# GitHub 的同一個匯入留作備援（11:45、15:45），只會撿還沒匯入的檔，不會重複寫。
#
# 跑的是和 GitHub 完全同一支程式：vrt-prod 的 scripts/prod-inbox-import.mjs（自動跳過柬埔寨國定假日）。
# 每次先下載 vrt-prod main 最新版、跑過內建檢查（node --test）才換新；檢查沒過就沿用上一版。
# 週六的檔：這台週末不開機，週一 10:30 第一次會把週末進收件匣、還沒匯入的檔一起匯入（只處理 pending，已匯入的不再寫）。
#
# 需要（使用者環境變數，不寫進檔案、不進 GitHub、不貼聊天）：
#   VRT_GAS_URL            PROD 平台 GAS /exec 網址（和 GitHub Secret 同一個）
#   VRT_INBOX_WRITER_KEY   匯入寫入金鑰，要和 Apps Script 屬性 INBOX_WRITER_KEY、GitHub Secret 完全相同
# 以及 Node.js 22 以上（node -v）。
#
# 用法：
#   powershell -ExecutionPolicy Bypass -File C:\VRT\prod-mail\vrtpc-prod-import.ps1            正式匯入
#   powershell -ExecutionPolicy Bypass -File C:\VRT\prod-mail\vrtpc-prod-import.ps1 -DryRun    只預覽，不寫雲端、不改收件匣狀態
#   powershell -ExecutionPolicy Bypass -File C:\VRT\prod-mail\vrtpc-prod-import.ps1 -CheckOnly 只檢查設定（金鑰被不被接受、觸發器、通知信箱），不匯入
[CmdletBinding()]
param(
  [string]$InstallDir = $PSScriptRoot,
  [switch]$DryRun,
  [switch]$CheckOnly,
  [switch]$NoUpdate
)
$ErrorActionPreference = 'Stop'
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$Cam = [TimeZoneInfo]::CreateCustomTimeZone('ICT', [TimeSpan]::FromHours(7), 'ICT', 'ICT')
function Now-Cam { return [TimeZoneInfo]::ConvertTimeFromUtc([DateTime]::UtcNow, $Cam) }
$DataDir = Join-Path $InstallDir 'data'
$RepoDir = Join-Path $InstallDir 'repo'
$ReceiptDir = Join-Path $DataDir 'import-receipts'
$LogPath = Join-Path $DataDir 'prod-import.log'
$StatePath = Join-Path $DataDir 'import-state.json'
foreach ($d in @($DataDir, $ReceiptDir)) { if (-not (Test-Path $d)) { New-Item -ItemType Directory -Path $d | Out-Null } }
function Log([string]$Msg) {
  $line = (Now-Cam).ToString('yyyy-MM-dd HH:mm:ss') + ' [import] ' + $Msg
  [IO.File]::AppendAllText($LogPath, $line + "`r`n", $Utf8); Write-Host $line
}
function Save-State([hashtable]$S) { [IO.File]::WriteAllText($StatePath, ($S | ConvertTo-Json -Depth 6), $Utf8) }
# 白話說明，給 Report 通知用
function Explain([string]$Code) {
  switch -regex ($Code) {
    'HEADLESS_UNAUTHORIZED|writer key rejected' { return '匯入金鑰被雲端拒絕（VRT_INBOX_WRITER_KEY 和 Apps Script 的 INBOX_WRITER_KEY 不一樣）' }
    'HEADLESS_INTAKE_SETUP_INCOMPLETE' { return '雲端收件設定還沒完成（Gmail／Telegram 觸發器或通知信箱）' }
    'CONTENT_POLICY_ADAPTERS_INCOMPLETE' { return '匯入程式還沒開放正式寫入（inbox-content-policy.json 尚未 accepted）' }
    'WRITE_KEY_MISSING' { return '這台電腦沒有設 VRT_INBOX_WRITER_KEY' }
    'VRT_GAS_URL_MISSING' { return '這台電腦沒有設 VRT_GAS_URL' }
    'NODE_MISSING' { return '這台電腦沒有 Node.js 22' }
    'HOLIDAY_CALENDAR_OUT_OF_COVERAGE' { return '假日表過期，要更新 Cambodia-public-holidays.txt' }
    'QUEUE_TRUNCATED' { return '收件匣檔案太多一次讀不完' }
    'CLOUD_TRANSIENT|CLOUD_REQUEST_FAILED' { return '雲端暫時連不上' }
    default { return $Code }
  }
}

# 同一時間只跑一個（排程本身也設了 IgnoreNew）
$mutex = New-Object Threading.Mutex($false, 'Global\VRT_PROD_IMPORT')
if (-not $mutex.WaitOne(0)) { Log 'another import is running, skip'; exit 0 }
$state = @{ lastRunAt = (Now-Cam).ToString('s'); mode = $(if ($CheckOnly) { 'check' } elseif ($DryRun) { 'dry-run' } else { 'import' }); ok = $false; error = ''; explain = ''; summary = $null; codeVersion = '' }
try {
  # 1) Node
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $node) { throw 'NODE_MISSING' }
  $nv = (& $node -v).Trim(); $major = [int]($nv.TrimStart('v').Split('.')[0])
  if ($major -lt 22) { throw ('NODE_MISSING (found ' + $nv + ', need 22+)') }
  if (-not $env:VRT_GAS_URL) { throw 'VRT_GAS_URL_MISSING' }
  if (-not $DryRun -and -not $env:VRT_INBOX_WRITER_KEY) { throw 'WRITE_KEY_MISSING' }

  # 2) 取最新程式（失敗或檢查沒過就沿用舊版）
  if (-not $NoUpdate) {
    $tmp = Join-Path $env:TEMP ('vrt-prod-' + [Guid]::NewGuid().ToString('N'))
    try {
      New-Item -ItemType Directory -Path $tmp | Out-Null
      $zip = Join-Path $tmp 'main.zip'
      [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
      Invoke-WebRequest -UseBasicParsing -Uri 'https://codeload.github.com/saintdou-weng/vrt-prod/zip/refs/heads/main' -OutFile $zip -TimeoutSec 300
      Expand-Archive -LiteralPath $zip -DestinationPath $tmp -Force
      $new = Get-ChildItem -LiteralPath $tmp -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'scripts\prod-inbox-import.mjs') } | Select-Object -First 1
      if (-not $new) { throw 'ZIP_LAYOUT' }
      $tests = @(Get-ChildItem -LiteralPath (Join-Path $new.FullName 'scripts') -Filter '*.test.mjs' | ForEach-Object { $_.FullName })
      Push-Location $new.FullName
      $eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'  # node 的 stderr 不要被當成例外
      try { $out = & $node --test @tests 2>&1; $testOk = ($LASTEXITCODE -eq 0) } finally { Pop-Location; $ErrorActionPreference = $eap }
      if (-not $testOk) { Log ('new code failed self-tests, keep previous copy: ' + (($out | Select-Object -Last 5) -join ' | ')) }
      else {
        if (Test-Path $RepoDir) { Remove-Item -LiteralPath $RepoDir -Recurse -Force }
        Move-Item -LiteralPath $new.FullName -Destination $RepoDir
        Log 'code updated from vrt-prod main (self-tests passed)'
      }
    } catch { Log ('code update skipped: ' + $_.Exception.Message) }
    finally { if (Test-Path $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue } }
  }
  $importer = Join-Path $RepoDir 'scripts\prod-inbox-import.mjs'
  if (-not (Test-Path -LiteralPath $importer)) { throw 'IMPORTER_MISSING (first download failed)' }
  $state.codeVersion = (Get-Item -LiteralPath $importer).LastWriteTime.ToString('s')

  # 3) 只檢查設定
  if ($CheckOnly) {
    $body = @{ action = 'inboxHeadlessStatus'; inboxWriter = 'headless-v1'; inboxWriterKey = [string]$env:VRT_INBOX_WRITER_KEY } | ConvertTo-Json -Compress
    $r = Invoke-RestMethod -Uri $env:VRT_GAS_URL -Method Post -ContentType 'text/plain;charset=utf-8' -Body $Utf8.GetBytes($body) -TimeoutSec 90
    $d = if ($r.data) { $r.data } else { $r }
    if ($r.ok -eq $false -or $d.ok -eq $false -or -not $d.status) { throw ([string]$(if ($r.error) { $r.error } elseif ($d.error) { $d.error } else { 'CHECK_FAILED' })) }
    $s = $d.status
    $line = 'key accepted; writerKeyConfigured=' + [bool]$s.writerKeyConfigured + ' notifyConfigured=' + [bool]$s.notifyConfigured + ' gmailTriggers=' + $s.gmailTriggers + ' telegramTriggers=' + $s.telegramTriggers + ' uploadKeyConfigured=' + [bool]$s.uploadKeyConfigured
    Log $line
    $ready = $s.writerKeyConfigured -and $s.notifyConfigured -and ($s.gmailTriggers -eq 1) -and ($s.telegramTriggers -eq 1)
    if (-not $ready) { throw 'HEADLESS_INTAKE_SETUP_INCOMPLETE' }
    $policy = Get-Content -LiteralPath (Join-Path $RepoDir 'scripts\inbox-content-policy.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($policy.status -ne 'accepted' -and $policy.status -ne 'daily-modules-only') { throw 'CONTENT_POLICY_ADAPTERS_INCOMPLETE' }
    Log ('content policy: ' + $policy.status + '（車縫、裁剪、QC 開放正式寫入，其他模組先標待確認）')
    $state.ok = $true; Log 'CHECK OK: ready for import'; return
  }

  # 4) 匯入（和 GitHub 同一支程式）
  $receipt = Join-Path $ReceiptDir ((Now-Cam).ToString('yyyy-MM-dd_HHmm') + $(if ($DryRun) { '_dryrun' } else { '' }) + '.json')
  $env:VRT_HEADLESS_RECEIPT = $receipt
  $args2 = @($importer); if ($DryRun) { $args2 += '--dry-run' }
  Push-Location $RepoDir
  $eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $out = & $node @args2 2>&1; $code = $LASTEXITCODE } finally { Pop-Location; $ErrorActionPreference = $eap; Remove-Item Env:\VRT_HEADLESS_RECEIPT -ErrorAction SilentlyContinue }
  foreach ($l in $out) { Log ('  ' + [string]$l) }
  if (($out | Out-String) -match 'SKIP_NON_WORKING_DAY') { $state.ok = $true; $state.summary = 'holiday'; Log 'holiday/Sunday: skipped'; return }
  if (Test-Path -LiteralPath $receipt) { $state.summary = (Get-Content -LiteralPath $receipt -Raw -Encoding UTF8 | ConvertFrom-Json).summary }
  if ($code -ne 0) {
    $last = [string](($out | Where-Object { [string]$_ -match '^[A-Z_]{6,}' } | Select-Object -Last 1))
    throw $(if ($last) { $last } else { 'IMPORT_EXIT_' + $code })
  }
  $state.ok = $true
  Log 'import finished'
} catch {
  $state.error = [string]$_.Exception.Message
  $state.explain = Explain $state.error
  Log ('FAILED: ' + $state.error + ' → ' + $state.explain)
  $exitCode = 1
} finally {
  Save-State $state
  $mutex.ReleaseMutex()
}
if ($exitCode) { exit $exitCode }
