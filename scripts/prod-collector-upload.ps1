# PowerShell 5.1+; call directly after the existing Outlook/Telegram collector
# has saved one genuine attachment. This script NEVER moves or deletes mail/files.
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$Path,
  [Parameter(Mandatory=$true)][ValidateSet('email','telegram')][string]$Source,
  [Parameter(Mandatory=$true)][string]$SourceRef,
  [string]$Mime = 'application/octet-stream'
)
$ErrorActionPreference = 'Stop'
if (-not $env:VRT_GAS_URL -or -not $env:VRT_INBOX_UPLOAD_KEY) { throw 'COLLECTOR_CONFIG_MISSING' }
$uri = [Uri]$env:VRT_GAS_URL
if ($uri.Scheme -ne 'https' -or $uri.Host -ne 'script.google.com' -or $uri.AbsolutePath -notmatch '^/macros/s/[^/]+/exec$') { throw 'COLLECTOR_ENDPOINT_INVALID' }
$file = Get-Item -LiteralPath $Path
if ($file.PSIsContainer -or $file.Length -le 0 -or $file.Length -gt 15MB) { throw 'COLLECTOR_FILE_SIZE_INVALID' }
$bytes = [System.IO.File]::ReadAllBytes($file.FullName)
$sha = [System.Security.Cryptography.SHA256]::Create()
try { $hash = ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-','').ToLowerInvariant() }
finally { $sha.Dispose() }
$payload = @{
  action='inboxUpload'; source=$Source; sourceRef=$SourceRef;
  inboxUploadKey=$env:VRT_INBOX_UPLOAD_KEY; fileName=$file.Name; mime=$Mime;
  contentHash=$hash; base64=[Convert]::ToBase64String($bytes); status='pending'
}
try {
  $body = [System.Text.Encoding]::UTF8.GetBytes(($payload | ConvertTo-Json -Compress -Depth 4))
  $response = Invoke-RestMethod -Uri $uri -Method Post -ContentType 'text/plain; charset=utf-8' -Body $body -TimeoutSec 120
} catch { throw 'COLLECTOR_UPLOAD_TRANSPORT_FAILED' }
if ($response.data) { $response=$response.data }
$row = $response.row
if (-not $response.ok -or -not $row.id -or -not $row.driveId -or $row.source -ne $Source -or $row.contentHash -ne $hash) { throw 'COLLECTOR_UPLOAD_UNVERIFIED' }
# An existing done row only means the server already knows the source attachment.
# Report receipt, never claim an import or authorize mail movement here.
[PSCustomObject]@{ receiptId=$row.id; source=$row.source; received=$true; queueStatus=$row.status; contentHash=$hash }
