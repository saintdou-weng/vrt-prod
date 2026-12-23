# Existing Outlook collector hook. Pass the current MailItem before the attachment loop.
# Does not move, mark read, send, delete or modify the message. No separate scheduler.
[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][object]$Mail,
 [Parameter(Mandatory=$true)][string]$ArchiveDirectory,
 [Parameter(Mandatory=$true)][string]$MessageIdentity,
 [Parameter(Mandatory=$true)][string]$SourceReceivedAt,
 [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
# Limit capture to content explicitly suggestive of an exception; quotes alone do not
# trigger. The server's stricter parser determines classification and writes.
$body = [string]$Mail.Body
$latest = ($body -split '(?im)^\s*(?:From:|寄件者[：:]|寄件人[：:]|On .{1,200} wrote:|[- ]{2,}Original Message[- ]*|>)',2)[0]
$text = [string]$Mail.Subject + "`n" + $latest
$pattern = '(?is)chargeback|dye\s?lot\s*(?:cost|charge|fee)|small\s*dye.?lot|surcharge|MOQ.{0,40}(?:fee|charge|cost)|mou?ld fee|extra cost|additional cost|debit note|(?:fabric|trim|material|label).{0,65}(?:price increase|cost increase|price difference|cost difference|price correction)|(?:absorb|pay|charge|cover|bear).{0,70}(?:air.?freight|freight cost)|quality complaint|customer complaint|SCAR|CAPA|小缸費|扣款|索賠|額外費用|布價.{0,15}(?:上漲|加價|更改)|客訴'
if ($text -notmatch $pattern) { return [pscustomobject]@{candidate=$false} }
if (-not $MessageIdentity.Trim()) { throw 'MAIL_SOURCE_ID_REQUIRED' }
if ($DryRun) { return [pscustomobject]@{candidate=$true;received=$false;preview=$true} }
if (-not $env:VRT_GAS_URL -or -not $env:VRT_INBOX_UPLOAD_KEY) { throw 'COLLECTOR_CONFIG_MISSING' }
$sha=[Security.Cryptography.SHA256]::Create()
try { $id=([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($MessageIdentity)))).Replace('-','').ToLowerInvariant() }
finally { $sha.Dispose() }
if (-not (Test-Path -LiteralPath $ArchiveDirectory)) { New-Item -ItemType Directory -Path $ArchiveDirectory -Force | Out-Null }
$name='exception-message-'+$id.Substring(0,24)+'.msg'
$local=Join-Path $ArchiveDirectory $name
$receipt=$local+'.receipt.json'
if ((Test-Path -LiteralPath $local) -and (Test-Path -LiteralPath $receipt)) {
 try {
  $r=Get-Content -LiteralPath $receipt -Raw | ConvertFrom-Json
  if ($r.received -eq $true -and $r.receiptId -and $r.fileName -and $r.localPath -and $r.contentHash -eq (Get-FileHash -LiteralPath $local -Algorithm SHA256).Hash.ToLowerInvariant()) { return $r }
 } catch { }
}
if (-not (Test-Path -LiteralPath $local)) { $Mail.SaveAs($local,9) } # olMSGUnicode
# Use the existing scoped transport. Retry by calling again on the same stable message.
$uploader=Join-Path $PSScriptRoot 'prod-collector-upload.ps1'
$r=& $uploader -Path $local -Source email -SourceRef ('outlook-message:'+ $id) -OriginalName $name -SourceReceivedAt $SourceReceivedAt -Mime 'application/vnd.ms-outlook'
if (-not $r.received -or -not $r.receiptId) { throw 'MAIL_RECEIPT_UNVERIFIED' }
$r | Add-Member -NotePropertyName fileName -NotePropertyValue $name -Force
$r | Add-Member -NotePropertyName localPath -NotePropertyValue $local -Force
$r | Add-Member -NotePropertyName candidate -NotePropertyValue $true -Force
$tmp=$receipt+'.tmp'
$r | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $tmp -Encoding UTF8
Move-Item -LiteralPath $tmp -Destination $receipt -Force
return $r
