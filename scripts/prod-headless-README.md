# PROD inbox headless import

Node 22+, no browser or AI. Entry: `node scripts/prod-inbox-import.mjs`.
Read-only preview: add `--dry-run`. This never marks queue entries or writes buckets.
Tests: `node --test scripts/prod-inbox-import.test.mjs`.

The HTML pages and Node load `shared/sewing-parsers.js`, `shared/cutting-parsers.js`,
`shared/orders-parsers.js`. QC continues to use the existing `vrt-import-core-v40.js`
and `vrt-qc-core-v42.js`. Parsing code was moved, not reimplemented.
The headless adapter obtains the canonical hash/bucket helpers from the original
`vrt-smart-sync-v3.js` and uses its existing wire protocol, revision check, and buckets.

## Configuration and rollout

GitHub Secrets: `VRT_GAS_URL`, `VRT_INBOX_WRITER_KEY`.
Apps Script properties: matching `INBOX_WRITER_KEY`, `INBOX_HEADLESS_NOTIFY_EMAIL`,
`INBOX_COLLECTION_START` (default 2026-12-15 00:00 +07:00).
Never commit built GAS files, tokens, attachment fixtures, or mail/company content.
The generated GAS must authenticate `payload.inboxWriter` before smart-write routing.
`build_gas.py` includes that hook; do not deploy just the inbox fragment without it.

Use the existing GAS deployment, `installInboxBotsTrigger` and `installInboxGmailTrigger`.
Do not run a second getUpdates consumer for the same bot. Retain laptop collectors as
backups, and gate their Telegram polling when cloud primary is enabled.
Verify setup with authenticated `inboxHeadlessStatus`, then inspect successful poll
timestamps and genuine new queue entries. An installed trigger is not proof of intake.

The workflow runs Mon–Sat at 10:30 and 14:30 Cambodia time (UTC+7).
It uses one concurrency group. The separate data-freshness workflow is unchanged.
Files and rows exist in memory only; no attachment artifacts are uploaded to GitHub.
Business dates outside the last 60 days, unknown routes, invalid files, name/hash
conflicts, and reductions are review-only. `allowShrink` is always false.
Transient failures wait 600,000 ms between three attempts, then mark error and notify
the configured owner. Receipts/errors are stored in Drive `inbox_headless_ledger.json`.

## Acceptance evidence

Unit tests are not evidence that production collection/import is deployed.
Record actual workflow run, manifest revision/count/latest date, comparison with the
existing web parser, duplicate replay, retry/notification delivery, and the following
day's freshness result in the private shared ledger, item 8.
Do not mark the item complete while any of those checks remains pending.

## Direct laptop collectors and historical reconciliation

Set a separate Apps Script property `INBOX_UPLOAD_KEY` and a matching protected
environment credential `VRT_INBOX_UPLOAD_KEY` on the authorized laptop. The
collector key only authorizes attachment upload, not cloud data commits. Set the
existing deployment URL in `VRT_GAS_URL`. Call `scripts/prod-collector-upload.ps1`
after each successful local attachment save (stable source reference such as
an Outlook message/attachment identity or Telegram message/file identity).
Pass the exact original attachment display name as `-OriginalName` (not the
local archive name) and the provider's original receipt time as
`-SourceReceivedAt` (ISO 8601 with an explicit offset). Never substitute upload
time or file mtime. Missing/invalid provenance stays in the local review queue.
It returns receipt ID, source, original receipt time, ingestion time and queue status; it performs no mail move,
file deletion, or web-page operation. The collector must retain failed uploads
for retry and never infer an import merely from receipt. Keep one consumer per
Telegram bot. New email/Telegram receipts always enter pending and duplicate
bytes reuse their existing Drive original without inheriting an old done mark.

For controlled historical reconciliation, store the exact private queue IDs in
Apps Script property `INBOX_REPLAY_IDS` (JSON array); no IDs in GitHub inputs,
logs, code, or artifacts. The importer reopens only allowlisted legacy done
entries and skips already verified ones. A partially valid QC daily workbook
stores only validated sheets; date-conflicting or invalid ones remain review,
with the complete original unchanged. Public workflow stdout exposes status
codes only; detailed results stay in the existing private GAS ledger. Never
change the daily output format mapping to treat fabric consumption as pieces.

## Order-exception mail intake (same inbox and schedule)

The existing attachment importer remains unchanged for spreadsheets. The exception
extension reads genuine Outlook Unicode MSG or MIME EML contents (not filenames),
classifies explicit surcharges, material-price changes, claims, freight, specification
changes and quality issues. Only a new, single explicit recovery amount with an
identified customer, PO and date may automatically create an OPEN anomaly case.
Ambiguous messages, historical events beyond 60 days, claims, multiple amounts,
and existing case updates are routed to review. No accounting entries are generated.
The original stays in private Drive; planned recovery is not actual net loss.

Install the updated Apps Script inbox fragment through the normal build/deploy
procedure (including the existing authenticated writer hook), so the anomaly route
is listed in `inboxRoutes`. No additional scheduled task is required. Existing daily
sewing/cutting/QC permissions remain unchanged; anomaly mail is a separate gate.

Outlook: the existing authorized collector must call `prod-mail-capture.ps1` in
its mail-item loop **before** the attachment-count condition, with the current
MailItem, stable Get-MessageId, original received timestamp (explicit UTC offset),
and an archive subfolder under the existing private data directory. It returns
a verified upload receipt, NOT an import receipt. Use the same collector error
and retry handling. DryRun must be passed through. Record returned receipt in
the existing collection ledger, do not create another schedule. Gmail retains
the existing approved query scope and captures matching mail as EML. No mail is
moved, modified, deleted or sent.

Private historical batches (prepared JSON, never put in GitHub):
```sh
node scripts/prod-anomaly-mail.mjs --preview-reviewed /private/approved-cases.json
node scripts/prod-anomaly-mail.mjs --apply-reviewed /private/approved-cases.json
```
The commands use the existing VRT_GAS_URL and VRT_INBOX_WRITER_KEY on the authorized
machine. They append only new, complete records; a conflicting case blocks the
batch for reconciliation. Readback of every anomaly bucket must succeed before
claiming import. Record IDs, amounts and source documents must remain private.
For local classification without upload: `node scripts/prod-anomaly-mail.mjs path.msg`.
Check `node --test scripts/prod-anomaly-mail.test.mjs` plus the existing regressions.
