# Deterministic mail summary core (standalone, no AI)
This is an isolated, network-free Node.js 22+ library, not a deployed Outlook collector.
It does not read mailboxes, transmit data, send notifications, move messages, schedule jobs or write PROD. Use the existing authorized collector (one writer and existing notification path), not another scheduler or bot.

## Integration contract
The collector reads only the relevant authorized company Outlook account and folders (including important messages without attachments and relevant Sent Items). Export a batch of objects:
- `internetMessageId` (preferred), `sourceRef` (stable private identifier or original link), `receivedAt` (ISO timestamp with offset), `direction` (`inbound` / `outbound`)
- `subject`, `body` (plain text, undefined if not obtained), `sender` and `recipients` (SMTP addresses, not display names)
- optionally `conversationId`, `inReplyTo`, `references` (array or whitespace-separated Message-IDs), `businessKeys` (validated canonical keys such as PO:123456), `attachments` (names or objects with a name)
- supply company mailbox owner addresses as `ownerAddresses`. Don't use the mailbox owner alone as a shared participant match.

Under the existing single-writer lock, read a validated private state (initialize with newState only for a new state, not after a read error). Run `ingest(state, messages, {ownerAddresses})`; preserve its state atomically before notification. Invalid input remains in review and must not move the collector watermark past uncaptured original messages. The core retains source references and extracts only literal evidence; original full messages stay in Outlook/private authorized storage. Do not place live state, mail inputs, message contents, credentials or private receipts in Git/source control. Avoid writing logs containing content. Access must stay limited to authorized recipients.

Use `pendingDigest(state)` and `renderDigest(digest)`. The digest includes per-case events with source references and literal text; there is no inferred translation, deadline, approval or decision. An explicit reference wins only if consistent; a title alone is insufficient. Different PO keys or routine report periods remain separate. Ambiguities and missing important bodies require review. Rules are deliberately conservative; new formats and case types can be configured through validated input keys. A reply that repeats identical content by the same sender/direction is not another update, whereas a meaningful new reply is.

Use the existing private delivery mechanism to send compact groups; if splitting provider-size-limited messages, confirm only the exact event IDs in the delivered chunk. Escape content or use plain text to avoid treating email as markup. Only after a confirmed actual provider receipt call `confirmDelivery(state, eventIds, {status:'delivered',receiptId})` and atomically persist. On a send timeout with uncertain delivery, call `holdUncertainDelivery`; reconcile the actual provider receipt before confirming or using `releaseUndelivered(...,{confirmedNotDelivered:true})`. For a known no-send failure, pending may be retried. An uncertain delivery is not automatically retried. Never send samples to a live group. No automatic mail reply, case approval, or false import completion.
 
## Test
`node --test scripts/mail-summary-core/mail-summary.test.mjs`
The synthetic tests use example.invalid, no actual mail. Live validation requires the collector owner's Windows integration, verification of account scope, actual originals, authorized private delivery receipt, retry/restart and duplicate behavior, and an independent reviewer. Neither this library nor a successful synthetic test is proof of deployment.
