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

**1. Record the deploy timestamp.** The monitor cannot produce a meaningful
number without it, because the backfill wrote the very rows it reads.

```
ATTRIBUTION_FIX_DEPLOYED_AT=<ISO timestamp of the deploy>
```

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
