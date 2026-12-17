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

The workflow runs Mon–Sat 07:00–20:00 Asia/Bangkok, every 30 minutes including 20:00.
It uses one concurrency group. Existing data-freshness at 10:30 is unchanged.
Files and rows exist in memory only; no attachment artifacts are uploaded to GitHub.
Business dates outside the last 60 days, unknown routes, invalid files, name/hash
conflicts, and reductions are review-only. `allowShrink` is always false.
Transient failures wait 600,000 ms between three attempts, then mark error and notify
the configured owner. Receipts/errors are stored in Drive `inbox_headless_ledger.json`.

## Acceptance evidence

Unit tests are not evidence that production collection/import is deployed.
Record actual workflow run, manifest revision/count/latest date, comparison with the
existing web parser, duplicate replay, retry/notification delivery, and the following
day's 10:30 freshness result in the private shared ledger, item 8.
Do not mark the item complete while any of those checks remains pending.
