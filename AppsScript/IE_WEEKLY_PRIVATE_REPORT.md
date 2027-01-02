# Deterministic IE / SMV weekly report (private PROD delivery)

Separate Apps Script source; no AI API, no new bot, no source edits, no public data exports. The sole destination is the existing private chat property DR_PRIVATE_CHAT_ID, verified by Telegram getChat; the group is never used.

## Deployment (existing authorized PROD GAS project)
1. Add `ie_weekly_private_report.gs` as a new script file to the current PROD project (keep all other files unchanged). This file uses current `readSmartManifest_`, `smartBucketName_`, `loadFromDrive`, `todayYmd_`, `TG`, `tgApi_` and `CFG.TZ` helpers already present in PROD. Do not rebuild from an older base or overwrite the deployed GAS project.
2. Optional script property `IE_WEEKLY_SELECTED_SOURCES`: JSON array of exact imported file names selected by Paul. If absent, the scope is explicitly labeled all source-linked imported IE records. A selected source absent from PROD is flagged. No source name, chat ID, token or report data belongs in git.
3. Run `previewIeWeeklyNoSend` first: check actual previous-week date range, counts, missing sources and photos. This function returns only counts; it does not send.
4. After verifying the preview, run `installIeWeeklyTrigger` once; it verifies a private destination and installs a single Monday 15:30 (Cambodia time; GAS may fire within 15 minutes) trigger. Time chosen after morning inbox import.
5. Run `sendIeWeeklyToPaul` once as a live acceptance check, in the correct week; verify the Telegram private attachment opens, and verify duplicate execution sends nothing. The attachment is standalone printable bilingual HTML with embedded source thumbnails. It is not a DOCX. It includes register source references, not the original files. If a result is ambiguous, the week stays in 'sending' to avoid duplicates; inspect receipt before changing any flag. The trigger installation is not a delivery test.

Neither the existing dept-report trigger nor import automation is changed. No send on missing IE manifest. The new report does not infer the old original SMV from previousSmv, does not calculate a performance deduction from historic estimates, and does not issue official approval or update SMV. Recorded applied values, disputes, missing dates, unlinked OBDs, and images are labeled. Five-day actual evidence and original undiscounted SMV stay pending until a verified source field or separately authorized actual-data adapter is available. Detailed operation analysis remains outside this report.

## Offline regression
`node scripts/ie-weekly-private-report.test.cjs` (synthetic only; no live calls).
