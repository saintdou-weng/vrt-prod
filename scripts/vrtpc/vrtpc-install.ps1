# 在 VRT 公司電腦登記 Windows 排程。
# 只有收信（Outlook）需要 Windows 已登入；Telegram、匯入、通知用「不論是否登入都執行、不儲存密碼」(S4U)，
# 所以停電重開機後、還沒人登入時，Telegram 收檔、匯入和通知照跑，通知會寫「郵件沒收：電腦還沒登入」。
# Paul 12/21：週六日不上班、這台週一到週五 08:00 自動開機，所以全部排週一到週五；
# 週六進來的信和 Telegram 檔，週一第一次收信會從上次收到的地方接著收（不重複）。
#   VRT PROD Telegram 收檔 10:05、14:05 → vrtpc-telegram.py
#   VRT PROD 收信          10:10、14:10 → vrtpc-prod-mail.ps1 -Mode Collect
#   VRT PROD 匯入          10:30、14:30 → vrtpc-prod-import.ps1（主力；GitHub 同一支匯入改 11:45、15:45 當備援）
#   VRT PROD 匯入通知      10:55、14:55 → vrtpc-prod-mail.ps1 -Mode Report
# 不動任何既有排程（ERP、BEST 等），不需要系統管理員。
[CmdletBinding()]
param(
  [string]$InstallDir = 'C:\VRT\prod-mail',
  [switch]$Uninstall
)
$ErrorActionPreference = 'Stop'
$names = @('VRT PROD 收信', 'VRT PROD 匯入', 'VRT PROD 匯入通知', 'VRT PROD Telegram 收檔')
if ($Uninstall) {
  foreach ($n in $names) { Unregister-ScheduledTask -TaskName $n -TaskPath '\VRT\' -Confirm:$false -ErrorAction SilentlyContinue }
  Write-Host 'Removed the VRT PROD tasks (files and ledger kept).'
  exit 0
}
foreach ($f in @('vrtpc-prod-mail.ps1', 'vrtpc-prod-import.ps1', 'vrtpc-config.json', 'prod-collector-upload.ps1', 'prod-mail-capture.ps1', 'data_freshness_holidays.json')) {
  if (-not (Test-Path -LiteralPath (Join-Path $InstallDir $f))) { throw ('MISSING ' + (Join-Path $InstallDir $f)) }
}
$missing = @()
foreach ($v in @('VRT_GAS_URL', 'VRT_INBOX_UPLOAD_KEY', 'VRT_INBOX_WRITER_KEY', 'VRT_TG_BOT_TOKEN', 'VRT_TG_CHAT_ID')) {
  if (-not [Environment]::GetEnvironmentVariable($v, 'User')) { $missing += $v }
}
if ($missing.Count -gt 0) { Write-Warning ('User environment variables not set yet: ' + ($missing -join ', ') + ' — tasks are registered but uploads/notifications will fail until they are set.') }

$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$bgPrincipal = New-ScheduledTaskPrincipal -UserId $user -LogonType S4U -RunLevel Limited
function Register-Bg([string]$Name, $Action, $Triggers, $Settings, [string]$Desc) {
  try { Register-ScheduledTask -TaskName $Name -TaskPath '\VRT\' -Action $Action -Trigger $Triggers -Principal $bgPrincipal -Settings $Settings -Description $Desc -Force -ErrorAction Stop | Out-Null; return 'background (S4U)' }
  catch { Register-ScheduledTask -TaskName $Name -TaskPath '\VRT\' -Action $Action -Trigger $Triggers -Principal $principal -Settings $Settings -Description $Desc -Force | Out-Null; Write-Warning ($Name + ': S4U not allowed here (' + $_.Exception.Message + '), registered as logged-on only'); return 'logged-on only' }
}
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 40) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$days = 'Monday','Tuesday','Wednesday','Thursday','Friday'
$ps = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$script = Join-Path $InstallDir 'vrtpc-prod-mail.ps1'
function New-Task([string]$Name, [string]$Mode, [string[]]$Times, [switch]$Background) {
  $action = New-ScheduledTaskAction -Execute $ps -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $script + '" -Mode ' + $Mode) -WorkingDirectory $InstallDir
  $triggers = @(); foreach ($t in $Times) { $triggers += New-ScheduledTaskTrigger -Weekly -DaysOfWeek $days -At $t }
  $desc = 'VRT: production mail attachments -> PROD cloud inbox (no AI). See README_VRT電腦_收信匯入.md'
  if ($Background) { $how = Register-Bg $Name $action $triggers $settings $desc }
  else { Register-ScheduledTask -TaskName $Name -TaskPath '\VRT\' -Action $action -Trigger $triggers -Principal $principal -Settings $settings -Description $desc -Force | Out-Null; $how = 'logged-on only (Outlook)' }
  Write-Host ('Registered \VRT\' + $Name + ' at ' + ($Times -join ', ') + ' Mon-Fri · ' + $how)
}
New-Task 'VRT PROD 收信' 'Collect' @('10:10', '14:10')
# 匯入：和 GitHub 同一支 prod-inbox-import.mjs（需要 Node.js 22＋VRT_INBOX_WRITER_KEY）
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) { Write-Warning 'Node.js not found: install it first (winget install OpenJS.NodeJS.LTS), then re-run this installer. Import task is registered but will fail until then.' }
$impSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 85) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$impAction = New-ScheduledTaskAction -Execute $ps -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + (Join-Path $InstallDir 'vrtpc-prod-import.ps1') + '"') -WorkingDirectory $InstallDir
$impTriggers = @(); foreach ($t in @('10:30', '14:30')) { $impTriggers += New-ScheduledTaskTrigger -Weekly -DaysOfWeek $days -At $t }
$how = Register-Bg 'VRT PROD 匯入' $impAction $impTriggers $impSettings 'VRT: PROD cloud inbox -> PROD import, same program as GitHub (no AI). Skips Cambodian holidays.'
Write-Host ('Registered \VRT\VRT PROD 匯入 at 10:30, 14:30 Mon-Fri · ' + $how)
# Telegram：用 Paul 自己的帳號在背景收檔（先跑過 vrtpc-telegram.py --login）
$py = (Get-Command python -ErrorAction SilentlyContinue).Source
if ($py -and (Test-Path -LiteralPath (Join-Path $InstallDir 'vrtpc-telegram.py'))) {
  $action = New-ScheduledTaskAction -Execute $py -Argument ('"' + (Join-Path $InstallDir 'vrtpc-telegram.py') + '"') -WorkingDirectory $InstallDir
  $triggers = @(); foreach ($t in @('10:05', '14:05')) { $triggers += New-ScheduledTaskTrigger -Weekly -DaysOfWeek $days -At $t }
  $how = Register-Bg 'VRT PROD Telegram 收檔' $action $triggers $settings 'VRT: production Telegram group files -> PROD cloud inbox (own account, no AI)'
  Write-Host ('Registered \VRT\VRT PROD Telegram 收檔 at 10:05, 14:05 Mon-Fri · ' + $how)
} else { Write-Warning 'python or vrtpc-telegram.py not found: Telegram task not registered' }
New-Task 'VRT PROD 匯入通知' 'Report' @('10:55', '14:55') -Background
