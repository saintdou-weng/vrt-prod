/* 收信摘要列出「每一封」收到的信（Paul 2026-12-30「每天要給我下載跟收到 email 的摘要」）。
   公司電腦的 vrtpc-prod-mail.ps1 原本只記有生產附件的信；這裡在它收信時多記一份寄件人＋主旨清單（只讀，不搬、不刪、不寄），
   並在原本那則私訊裡加「其他來信」一段（依寄件人分組）。同一則訊息，不多發。
   只在每個插入點都剛好出現一次時才改；改完用 Windows PowerShell 檢查語法，不過就還原。 */
import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';
const MARK='# mail-digest v1';
const STEPS=[
 // 收信：每封信都記（同一封只記一次，保留 7 天）
 {at:"  foreach ($f in $folders) {\n    $isProd = Is-ProductionFolder $f.FolderPath\n",before:`  ${MARK}
  $MailListPath = Join-Path $DataDir 'mail-list.json'
  $MailList = New-Object System.Collections.ArrayList
  $mailSeen = @{}
  try { foreach ($m in @(Read-Json $MailListPath @())) { if ($m -and [string]$m.received -ge (Now-Cam).AddDays(-7).ToString('yyyyMMddHHmmss') -and -not $mailSeen[[string]$m.id]) { [void]$MailList.Add($m); $mailSeen[[string]$m.id] = $true } } } catch { }
`},
 {at:"        if ($it.ReceivedTime -lt $sinceLocal) { break }\n",after:`        try {
          $mid = Get-MessageId $it
          if (-not $mailSeen[$mid] -and [string]$it.SenderName -ne [string]$o.NS.CurrentUser.Name) {
            $mailSeen[$mid] = $true
            [void]$MailList.Add([PSCustomObject]@{ id = $mid; from = [string]$it.SenderName; subject = [string]$it.Subject; received = ([DateTime]$it.ReceivedTime).ToString('yyyyMMddHHmmss'); reported = $false })
          }
        } catch { }
`},
 {at:"  Write-Json $LedgerPath $Ledger\n  if (-not $DryRun) { Set-State 'lastScanUtc'",before:"  if (-not $DryRun) { try { Write-Json $MailListPath @($MailList) } catch { } }\n"},
 // 通知：依寄件人列出沒有生產附件的來信
 {at:"  if ($big.Count -gt 0) { [void]$lines.Add(",before:`  $MailListPath = Join-Path $DataDir 'mail-list.json'
  $mailAll = @()
  try { $mailAll = @(Read-Json $MailListPath @() | ForEach-Object { $_ } | Where-Object { $_ }) } catch { }
  $prodIds = @($mailNew | ForEach-Object { [string]$_.messageId })
  $mailUnsent = @($mailAll | Where-Object { -not $_.reported })
  $otherMail = @($mailUnsent | Where-Object { $prodIds -notcontains [string]$_.id })
  if ($otherMail.Count -gt 0) {
    [void]$lines.Add('📬 其他來信 ' + $otherMail.Count + ' 封')
    $n = 0
    foreach ($g in @($otherMail | Group-Object from | Sort-Object Count -Descending)) {
      if ($n -ge 12) { [void]$lines.Add('👤 其他寄件人…'); break }
      $subs = @($g.Group | ForEach-Object { $x = ([string]$_.subject).Trim(); if ($x.Length -gt 45) { $x = $x.Substring(0, 45) + '…' }; $x } | Select-Object -Unique)
      $tail = if ($subs.Count -gt 3) { ' 等' } else { '' }
      [void]$lines.Add('👤 ' + $g.Name + ' ' + $g.Count + '：' + (($subs | Select-Object -First 3) -join '；') + $tail); $n++
    }
  }
`},
 {at:"  $worth = $collectMissed -or",replace:"  $worth = ($otherMail.Count -gt 0) -or $collectMissed -or"},
 {at:"      foreach ($e in $failed) { $e.reported = $true }\n",after:"      if ($mailUnsent.Count -gt 0) { foreach ($e in $mailUnsent) { $e.reported = $true }; try { Write-Json $MailListPath @($mailAll) } catch { } }\n"},
];
// 工廠連假：讀 data\\pause.json（匯入程式依 factory-breaks.json 寫入），期間收信和通知都不跑；恢復後從上次收信的時間接著收
const BREAK_MARK='# factory-break v1',BREAK_AT="$Holidays = @()\n";
const BREAK_CODE=`${BREAK_MARK}
if ($Mode -ne 'Check') {
  $pause = $null
  try { $pause = Read-Json (Join-Path $DataDir 'pause.json') $null } catch { }
  $nowS = (Now-Cam).ToString('yyyyMMddHHmm')
  foreach ($b in @($pause.breaks | Where-Object { $_ })) { if ([string]$b.from -le $nowS -and $nowS -lt [string]$b.to) { Log 'factory break, skipped'; exit 0 } }
}
`;
export function patchBreak(text){
 if(text.includes(BREAK_MARK))return {changed:false,reason:'UP_TO_DATE'};
 const crlf=text.includes('\r\n'),t=text.replace(/\r\n/g,'\n');if(t.split(BREAK_AT).length!==2)return {changed:false,reason:'ANCHOR_BREAK'};
 const n=t.replace(BREAK_AT,()=>BREAK_CODE+BREAK_AT);return {changed:true,text:crlf?n.replace(/\n/g,'\r\n'):n};
}
const BREAKS=()=>JSON.parse(fs.readFileSync(new URL('./factory-breaks.json',import.meta.url),'utf8')).breaks;
export function onBreak(now=new Date(),breaks=BREAKS()){const s=new Date(now.getTime()+7*36e5).toISOString().slice(0,16);return breaks.some(b=>b.from<=s&&s<b.to)}
export function writePause(dir,breaks=BREAKS()){const c=s=>s.replace(/\D/g,'');fs.writeFileSync(path.join(dir,'data','pause.json'),JSON.stringify({breaks:breaks.map(b=>({from:c(b.from),to:c(b.to)}))}));return breaks.length}
export function patchMailDigest(text){
 if(text.includes(MARK))return {changed:false,reason:'UP_TO_DATE'};
 const crlf=text.includes('\r\n');let t=text.replace(/\r\n/g,'\n');
 for(const [i,s] of STEPS.entries()){
  if(t.split(s.at).length!==2)return {changed:false,reason:'ANCHOR_'+(i+1)};
  t=t.replace(s.at,()=>s.replace??((s.before||'')+s.at+(s.after||'')));
 }
 return {changed:true,text:crlf?t.replace(/\n/g,'\r\n'):t};
}
/* 摘要加一行「這輪匯入」（Paul 2027-01-02「別忘了發下載匯入跟email摘給我」）：讀匯入程式寫的 import-state.json，
   以前卡住、這次自動補匯的舊檔也看得到；同一輪只報一次。類別改用中文名稱。要先有上面的來信摘要才加。 */
const IMPORT_MARK='# import-summary v1';
const IMPORT_STEPS=[
 {at:"  if ($pendingReport.Count -gt 0) {\n    # Paul 12/25",before:`  ${IMPORT_MARK}
  $modZh = @{ sewing = '車縫'; cutting = '裁剪'; qc = 'QC'; finalinsp = 'Final 驗貨'; poref = '主輔料 PO'; cuttingplan = '裁剪計畫'; sample = '樣品'; prodplan = '排單'; containers = '上下櫃'; packing = '裝箱'; cutdetail = '裁剪用布明細'; fabricdelivery = '胚布庫存'; spareparts = '換針'; orders = '每週未交訂單'; monthship = '月出貨'; custstats = '客戶統計'; ie = 'OBD 工序'; supdocs = '供應商文件（參考）' }
  $impText = ''; $impAt = ''
  try {
    $impS = Read-Json (Join-Path $DataDir 'import-state.json') $null
    if ($impS -and $impS.ok -and $impS.mode -eq 'import' -and $impS.summary.modules) {
      $impAt = [string]$impS.lastRunAt
      $impSent = if ($State.PSObject.Properties['lastImportReported']) { [string]$State.lastImportReported } else { '' }
      if ($impAt -and $impAt -ne $impSent) {
        $impParts = @($impS.summary.modules.PSObject.Properties | Where-Object { ([int]$_.Value.added + [int]$_.Value.overwritten) -gt 0 } | ForEach-Object {
          $(if ($modZh[$_.Name]) { $modZh[$_.Name] } else { $_.Name }) + ' 新增 ' + [int]$_.Value.added + '、更新 ' + [int]$_.Value.overwritten })
        if ($impParts.Count -gt 0) { $impText = '🗂️ 這輪匯入（筆）：' + ($impParts -join '；'); [void]$lines.Add($impText) }
      }
    }
  } catch { $impText = '' }
`},
 {at:"ForEach-Object { $_.Name + ' ' + $_.Count }) -join '、'",replace:"ForEach-Object { $(if ($modZh[$_.Name]) { $modZh[$_.Name] } else { $_.Name }) + ' ' + $_.Count }) -join '、'"},
 {at:"  $worth = ",after:"($impText -ne '') -or "},
 {at:"      Set-State 'lastNotifyError' ''\n",after:"      if ($impText) { Set-State 'lastImportReported' $impAt }\n"},
];
export function patchImportSummary(text){
 if(text.includes(IMPORT_MARK))return {changed:false,reason:'UP_TO_DATE'};
 if(!text.includes(MARK))return {changed:false,reason:'MAIL_DIGEST_FIRST'};
 const crlf=text.includes('\r\n');let t=text.replace(/\r\n/g,'\n');
 for(const [i,s] of IMPORT_STEPS.entries()){
  if(t.split(s.at).length!==2)return {changed:false,reason:'ANCHOR_'+(i+1)};
  t=t.replace(s.at,()=>s.replace??((s.before||'')+s.at+(s.after||'')));
 }
 return {changed:true,text:crlf?t.replace(/\n/g,'\r\n'):t};
}
export const installImportSummary=(dir,check)=>installPatch(dir,patchImportSummary,'.bak-import-20270102',check);
export function checkPowerShell(file,exe='powershell.exe'){
 const cmd="$e=$null;$t=$null;[void][Management.Automation.Language.Parser]::ParseFile($env:VRT_PS_CHECK,[ref]$t,[ref]$e);if($e.Count){exit 3};exit 0";
 return spawnSync(exe,['-NoProfile','-NonInteractive','-Command',cmd],{env:{...process.env,VRT_PS_CHECK:file},timeout:60000,windowsHide:true}).status===0;
}
export const installMailDigest=(dir,check)=>installPatch(dir,patchMailDigest,'.bak-20261230',check);
export const installBreak=(dir,check)=>installPatch(dir,patchBreak,'.bak-break-20261230',check);
function installPatch(dir,patch,bak,check=checkPowerShell){
 const file=path.join(dir,'vrtpc-prod-mail.ps1'),old=fs.readFileSync(file,'utf8'),r=patch(old);
 if(!r.changed)return r.reason;
 const tmp=file.replace(/\.ps1$/,'.new.ps1');fs.writeFileSync(tmp,r.text);
 if(!check(tmp)){fs.unlinkSync(tmp);return 'SYNTAX';}
 fs.writeFileSync(file+bak,old);fs.renameSync(tmp,file);return 'ADDED';
}
