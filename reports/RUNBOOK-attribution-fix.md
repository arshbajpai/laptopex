# Runbook: attribution fix deploy and verification

All backfills below have already been applied to production. This runbook covers
what happens around the code deploy.

## Before deploy

Nothing required. The server and worker both re-read click identifiers from the
query string still stored on `pagePath`, so capture works even for browsers
running a cached older bundle.

## Deploy

Deploy `apps/frontend` and `apps/admin` together. They carry duplicated copies
of the attribution modules (see FOLLOW-UP-shared-attribution-module.md); a
partial deploy leaves the two out of sync.

Restart the SQS tracking worker — `tracking-sqs-worker.cjs` and
`tracking-mongo-compat.cjs` both changed.

## Immediately after deploy

**1. Reset the deploy timestamp — every single deploy, immediately after the
restart.** The monitor cannot produce a meaningful number without it, because
the backfill wrote the very rows it reads.

```
ATTRIBUTION_FIX_DEPLOYED_AT=<ISO timestamp of the deploy>
```

This is not a set-once value. It must be re-stamped on **every** deploy, and it
must be stamped **after** the restart, never before.

On 10 Aug 2026 it was set to `2026-08-10T00:16:20Z` while `scripts/` and
`utils/` were never shipped in that deploy. The marker therefore described a
window in which the fix was not live, and the monitor reported a confident
capture rate for it. The monitor now detects this itself: if the marker is older
than the newest deployed artefact it reports `INVALID_MARKER`, prints the
offending file timestamps, and **refuses to print a capture rate at all** —
because a wrong number here reads as reassurance.

Restart so the new code is live, then stamp the marker to a time after the
restart. Stamping first would make the marker cover seconds in which the old
code was still serving:

```bash
pm2 restart laptopex-admin --update-env
pm2 restart laptopex-frontend --update-env
pm2 restart laptopex-track-worker --update-env
pm2 save
```

Verify by reading it back through the thing that actually consumes it:

```bash
cd /var/www/laptopex/apps/admin && node scripts/monitor-attribution-capture.cjs --days 1 | head -3
```

The header must show `post-deploy only (since <your timestamp>)`. If it shows
`post-deploy: NOT CONFIGURED`, the marker did not land in `.env.local`.

> **Do not check this with `pm2 env`.** `ATTRIBUTION_FIX_DEPLOYED_AT` is read by
> the monitor script, which parses `.env.local` directly, and by Next, which
> also loads `.env.local` at runtime. Neither reads pm2's environment, so
> `pm2 env` shows nothing for it — expected, not a failure. Verified on
> 10 Aug 2026: absent from `pm2 env`, resolving correctly in the monitor.
>
> `pm2 env` is the right check for variables a process reads from its own
> environment rather than from `.env.local` — the `GOOGLE_ADS_*` credentials,
> for example. Use it there, not here.

**2. Real ad-click check** (this is separate from the backfill — it verifies the
live pipeline, not the repaired history):

- On a phone, in incognito, click a live Google ad
- Land on the site, then find the event:

```
node apps/admin/scripts/monitor-attribution-capture.cjs --days 1 --deployed-at "<deploy ISO>" --json
```

Expect `postDeploy.captureRatePct` at 100 with at least one paid landing view.

## Daily cron

```
node apps/admin/scripts/monitor-attribution-capture.cjs --days 1
```

Exit 1 means capture dropped below 80% on post-deploy events. Exit 0 with
status `PENDING` means the deploy timestamp is not set yet.

Status `INVALID_MARKER` means `ATTRIBUTION_FIX_DEPLOYED_AT` predates the
deployed code. No capture rate is reported in that state — treat it as "the
monitor is blind", not as "capture is fine". Fix it by redoing step 1 above.

## Conversion upload queue

Offline conversions are no longer uploaded from the request path. They are
written to the `conversionuploadqueues` collection and uploaded by a cron that
calls the admin app's drain endpoint. See
`reports/DEPLOY-CHECKLIST-conversion-queue.md` for the full deploy sequence.

Queue health:

```bash
node apps/admin/scripts/drain-conversion-queue.cjs          # drain now
```

A row in `permanent_failed` has exhausted all six attempts and needs a human —
the drain logs an error line for these. A row in `skipped` was a decision, not a
failure (`no_click_id` will not become true on a retry).

```
node apps/admin/scripts/archive-orphan-provisional-leads.cjs --apply
```

Archives provisional WhatsApp leads that never gained a phone number after 30
days. Sets `provisionalArchivedAt` only — nothing is ever deleted.

## Regression harness

```
node apps/admin/scripts/test-attribution-pipeline.cjs --e2e
```

12 assertions. Tier B writes to the real database and deletes what it wrote.
Run it before every deploy that touches tracking, attribution or CRM leads.

## Still outstanding

**Campaign names.** `apps/admin/scripts/seed-google-ads-campaigns.cjs` and the
`GoogleAdsCampaign` model are ready but the id→name CSV has not been received.
Once it lands:

```
node apps/admin/scripts/seed-google-ads-campaigns.cjs --file <path>          # dry run
node apps/admin/scripts/seed-google-ads-campaigns.cjs --file <path> --apply
```

There are 12 distinct numeric campaign ids on visitor events and 7 on CRM leads,
so an 81-campaign map covers everything stored.

**Offline conversions.** `reports/crm-exports/google-ads-offline-conversions-upload.csv`
holds 16 rows, 12 pending upload. Not pushed to Google — awaiting review.
