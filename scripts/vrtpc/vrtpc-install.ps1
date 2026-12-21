# 在 VRT 公司電腦登記兩個 Windows 排程（目前登入的使用者、只在登入時執行，Outlook 需要）：
#   VRT PROD 收信   週一到週六 10:10、14:10  → vrtpc-prod-mail.ps1 -Mode Collect
#   VRT PROD 匯入通知 週一到週六 10:55、14:55 → vrtpc-prod-mail.ps1 -Mode Report
# 雲端匯入本身由 GitHub（vrt-prod 的 PROD inbox headless import）在 10:30、14:30 做。
# 不動任何既有排程（ERP、BEST 等），不需要系統管理員。
[CmdletBinding()]
param(
  [string]$InstallDir = 'C:\VRT\prod-mail',
  [switch]$Uninstall
)
$ErrorActionPreference = 'Stop'
$names = @('VRT PROD 收信', 'VRT PROD 匯入通知', 'VRT PROD Telegram 收檔')
if ($Uninstall) {
  foreach ($n in $names) { Unregister-ScheduledTask -TaskName $n -TaskPath '\VRT\' -Confirm:$false -ErrorAction SilentlyContinue }
  Write-Host 'Removed the two VRT PROD tasks (files and ledger kept).'
  exit 0
}
foreach ($f in @('vrtpc-prod-mail.ps1', 'vrtpc-config.json', 'prod-collector-upload.ps1', 'data_freshness_holidays.json')) {
  if (-not (Test-Path -LiteralPath (Join-Path $InstallDir $f))) { throw ('MISSING ' + (Join-Path $InstallDir $f)) }
}
$missing = @()
foreach ($v in @('VRT_GAS_URL', 'VRT_INBOX_UPLOAD_KEY', 'VRT_TG_BOT_TOKEN', 'VRT_TG_CHAT_ID')) {
  if (-not [Environment]::GetEnvironmentVariable($v, 'User')) { $missing += $v }
}
if ($missing.Count -gt 0) { Write-Warning ('User environment variables not set yet: ' + ($missing -join ', ') + ' — tasks are registered but uploads/notifications will fail until they are set.') }

$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 40) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$days = 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'
$ps = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$script = Join-Path $InstallDir 'vrtpc-prod-mail.ps1'
function New-Task([string]$Name, [string]$Mode, [string[]]$Times) {
  $action = New-ScheduledTaskAction -Execute $ps -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $script + '" -Mode ' + $Mode) -WorkingDirectory $InstallDir
  $triggers = @(); foreach ($t in $Times) { $triggers += New-ScheduledTaskTrigger -Weekly -DaysOfWeek $days -At $t }
  Register-ScheduledTask -TaskName $Name -TaskPath '\VRT\' -Action $action -Trigger $triggers -Principal $principal -Settings $settings -Description 'VRT: production mail attachments -> PROD cloud inbox (no AI). See README_VRT電腦_收信匯入.md' -Force | Out-Null
  Write-Host ('Registered \VRT\' + $Name + ' at ' + ($Times -join ', ') + ' Mon-Sat')
}
New-Task 'VRT PROD 收信' 'Collect' @('10:10', '14:10')
# Telegram：用 Paul 自己的帳號在背景收檔（先跑過 vrtpc-telegram.py --login）
$py = (Get-Command python -ErrorAction SilentlyContinue).Source
if ($py -and (Test-Path -LiteralPath (Join-Path $InstallDir 'vrtpc-telegram.py'))) {
  $action = New-ScheduledTaskAction -Execute $py -Argument ('"' + (Join-Path $InstallDir 'vrtpc-telegram.py') + '"') -WorkingDirectory $InstallDir
  $triggers = @(); foreach ($t in @('10:05', '14:05')) { $triggers += New-ScheduledTaskTrigger -Weekly -DaysOfWeek $days -At $t }
  Register-ScheduledTask -TaskName 'VRT PROD Telegram 收檔' -TaskPath '\VRT\' -Action $action -Trigger $triggers -Principal $principal -Settings $settings -Description 'VRT: production Telegram group files -> PROD cloud inbox (own account, no AI)' -Force | Out-Null
  Write-Host 'Registered \VRT\VRT PROD Telegram 收檔 at 10:05, 14:05 Mon-Sat'
} else { Write-Warning 'python or vrtpc-telegram.py not found: Telegram task not registered' }
New-Task 'VRT PROD 匯入通知' 'Report' @('10:55', '14:55')
