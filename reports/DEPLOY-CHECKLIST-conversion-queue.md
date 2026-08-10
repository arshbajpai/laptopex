# Deploy checklist — conversion queue, potential lead, flat values

**Change set:** PotentialLead_Offline conversion, flat controlled values, client-type gate,
conversion upload queue, Google Ads API v25, Order_Placement tag removal.

Deploy method: build locally → tar `.next public scripts utils models lib` → ship → `pm2 restart`.

Copy-paste each block in order. Every step has a verification that must pass before the next one.

---

## 0. Before you build — the one that has burned us twice

`NEXT_PUBLIC_*` variables are **inlined at build time**. The build happens on *your local machine*,
so the value that ships is the one in **local** `apps/frontend/.env.local`. The server's value is
irrelevant for these. A wrong value here is exactly how the gclid bug shipped.

```bash
cd /c/xampp/htdocs/laptopex/laptopex
grep -E '^NEXT_PUBLIC_' apps/frontend/.env.local | sort
```

**Verify — must match the server exactly:**

| Variable | Required value | Why it matters |
|---|---|---|
| `NEXT_PUBLIC_TRACKING_QUEUE_ENABLED` | `true` | Gates the whole tracking bootstrap in `app/layout.tsx` and `BlogReadTracker`. Wrong ⇒ no click ids captured. |
| `NEXT_PUBLIC_SITE_URL` | production URL | Absolute/landing URLs in `utils/siteBaseUrl.js`. |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | prod client id | Auth only, no tracking impact. |
| `NEXT_PUBLIC_ENABLE_PUBLIC_INLINE_EDIT` | `false` in prod | Editor UI only, no tracking impact. |

Stop if `NEXT_PUBLIC_TRACKING_QUEUE_ENABLED` is anything other than `true`.

---

## 1. Add the two new server variables (server side, before deploy)

```bash
# on the server
cd /var/www/laptopex/apps/admin

# Generate once, keep it secret. This authorises the cron -> drain endpoint call.
openssl rand -hex 32
```

Add to `apps/admin/.env.local`:

```
CONVERSION_QUEUE_DRAIN_TOKEN=<the value you just generated>
CONVERSION_QUEUE_DRAIN_URL=http://127.0.0.1:3004
```

`GOOGLE_ADS_API_VERSION` is **not** required — the code defaults to `v25`. Only set it to pin a
different version deliberately.

**Do NOT add any `GOOGLE_ADS_*` variable to `apps/frontend/.env.local`.** The public app is not
supposed to hold ad credentials; it writes queue rows and the admin app uploads them.

**Verify:**
```bash
grep -c CONVERSION_QUEUE_DRAIN_TOKEN /var/www/laptopex/apps/admin/.env.local   # must print 1
grep -c GOOGLE_ADS /var/www/laptopex/apps/frontend/.env.local                  # must print 0
```

---

## 2. Build locally and run both test tiers

```bash
cd /c/xampp/htdocs/laptopex/laptopex/apps/admin
node scripts/test-attribution-pipeline.cjs --e2e
```

**Verify:** `17 passed, 0 failed, 0 skipped`. Tier B is not optional — it runs the real modules
against the real database and is the only tier that catches missing imports and cross-app drift.
It has now caught three separate runtime bugs that `node --check` passed.

```bash
cd /c/xampp/htdocs/laptopex/laptopex/apps/admin   && npm run build
cd /c/xampp/htdocs/laptopex/laptopex/apps/frontend && npm run build
```

**Verify:** both exit 0.

---

## 3. Ship

Your tar list — `.next public scripts utils models lib` — **is correct and sufficient**. Confirmed
against every file this change touches:

- `app/`, `components/`, `config/` are compiled **into** `.next`, so they ride along.
- `scripts/` is never bundled and must be shipped raw. ✅ in your list.
- `utils/` and `models/` are bundled **and** read raw from disk by the `.cjs` scripts
  (`test-attribution-pipeline.cjs` does `readFileSync` on `utils/googleAdsConversion.js` and
  `utils/cityNormalizer.js`). Shipping them raw is what makes the harness and monitor work on the
  server. ✅ in your list.
- `lib/` is bundled; harmless and cheap to include. ✅
- **No new npm dependency was added**, so `node_modules` does not need to change.

Nothing else is required.

**Verify after upload:**
```bash
cd /var/www/laptopex/apps/admin
ls -la utils/cityNormalizer.js utils/googleAdsApiVersion.js utils/conversionQueue.js \
       models/ConversionUploadQueue.js \
       scripts/create-conversion-indexes.cjs scripts/drain-conversion-queue.cjs
ls -la ../frontend/utils/cityNormalizer.js ../frontend/utils/googleAdsApiVersion.js
```
All eight must exist. A missing file here is precisely the failure that made the
`ATTRIBUTION_FIX_DEPLOYED_AT` marker meaningless last time.

---

## 4. Restart, then reset the deploy marker

Order matters: restart first so the new code is live, then stamp the marker to *now*.

```bash
cd /var/www/laptopex/apps/admin

# marker must be the moment the new code went live, not before
export NOW=$(date -u +%Y-%m-%dT%H:%M:%SZ)
sed -i "/^ATTRIBUTION_FIX_DEPLOYED_AT=/d" .env.local
echo "ATTRIBUTION_FIX_DEPLOYED_AT=$NOW" >> .env.local

pm2 restart laptopex-admin --update-env
pm2 restart laptopex-frontend --update-env
pm2 save
```

**Verify — read it back from the file the reader actually uses:**
```bash
cd /var/www/laptopex/apps/admin && node scripts/monitor-attribution-capture.cjs --days 1 | head -3
```
The header must print `post-deploy only (since <the timestamp you just wrote>)`. If it prints
`post-deploy: NOT CONFIGURED`, the marker did not land in `.env.local`.

> **Do not verify this one with `pm2 env`.** `ATTRIBUTION_FIX_DEPLOYED_AT` is read by
> `scripts/monitor-attribution-capture.cjs`, a standalone cron script that parses `.env.local`
> itself, and by Next, which also loads `.env.local` at runtime. Neither reads pm2's environment,
> so `pm2 env` shows nothing for it and that is expected — not a failure. Checked on 10 Aug 2026:
> the marker was absent from `pm2 env` while the monitor was resolving it correctly.
>
> `pm2 env` **is** the right check for variables the process reads straight from its own
> environment rather than from `.env.local` — the `GOOGLE_ADS_*` credentials, for instance. Use it
> there, not here.

`pm2 save` is still required so the process list survives a reboot.

---

## 5. Create the indexes — required, not optional

`apps/admin/lib/mongodb.js` sets `autoIndex: process.env.NODE_ENV !== "production"`, so **Mongoose
creates no indexes on the server**. Without this step the queue's unique index does not exist and a
double-clicked button can produce two conversions.

```bash
cd /var/www/laptopex/apps/admin
node scripts/create-conversion-indexes.cjs --dry-run   # look first
node scripts/create-conversion-indexes.cjs             # then create
```

**Verify:** the script prints a verification block and ends with `0 failed`. The line that matters:

```
conversionuploadqueues.leadId_1_conversionKind_1  {"leadId":1,"conversionKind":1}  [unique]
```

If `conversionuploadqueues` does not exist yet, that is expected before the first conversion is
queued — queue one (step 7) and re-run this script.

---

## 6. Start the drain cron

```bash
crontab -e
```

```cron
* * * * * cd /var/www/laptopex/apps/admin && /usr/bin/node scripts/drain-conversion-queue.cjs >> /var/log/laptopex/conversion-queue.log 2>&1
```

**Verify:**
```bash
cd /var/www/laptopex/apps/admin && node scripts/drain-conversion-queue.cjs
echo "exit=$?"   # must be 0
```
Exit 1 with a token complaint means step 1 was skipped. Exit 1 with a connection error means the
admin app is not listening on `CONVERSION_QUEUE_DRAIN_URL` (admin runs on port 3004, frontend on 3006).

---

## 7. Smoke test, in this order

```bash
# a. queue health endpoint answers
curl -s -X GET http://127.0.0.1:3004/api/admin/crm/conversion-queue/drain \
  -H "Authorization: Bearer $CONVERSION_QUEUE_DRAIN_TOKEN" | head -c 400; echo
```

Then in the admin UI:

1. Open any lead with a `gclid` whose client type is **not** set.
2. Press **Mark as Potential Lead** → the client-type dialog must appear and block the action.
3. Choose **Corporate** → badge becomes `Marked - queued`.
4. Run the drain: `node scripts/drain-conversion-queue.cjs` → log shows `claimed=1 sent=1`.
5. Reload the lead → badge becomes `Marked - uploaded`.
6. Repeat the same client-type gate check on: the list-view status dropdown, the kanban drag into
   Sales Qualified, and the manual-lead form created at Sales Qualified. All four must prompt.

**Verify the value that was sent:**
```bash
pm2 logs laptopex-admin --lines 200 --nostream | grep google-ads-conversion
```
A corporate potential lead must log `value=2000 mode=corporate`.

---

## 8. Verify the monitor is honest again

```bash
cd /var/www/laptopex/apps/admin && node scripts/monitor-attribution-capture.cjs --days 3
```

**Verify:** status is `PENDING` or `OK`, **not** `INVALID_MARKER`. If it prints `INVALID_MARKER`
the marker is older than the deployed code — redo step 4. The monitor now refuses to print a
capture percentage in that state rather than showing a number that looks authoritative.

---

## 9. Confirm Order_Placement has stopped firing

Code side is done (both `dataLayer.push` calls removed). Two manual confirmations:

1. On the live site, place a test COD order and confirm no `order_placed` event appears in GTM
   Preview and no conversion is attributed to `Order_Placement_Arsh_120726` (id `7681234205`).
2. **Pause the Order_Placement tag inside GTM container `GTM-5FNDJQT`.** The code change removes
   the trigger; the tag itself lives in GTM and is outside this repo.

The action is already Secondary in Google Ads (`primary_for_goal: false`, verified via API), so its
history stays in reporting.

---

## Rollback

The queue makes both directions safe, which is the point of the design:

| Situation | Effect | Action |
|---|---|---|
| Frontend new, admin old | Queue rows are written, nobody drains | Conversions **delayed, not lost**. Deploy admin. |
| Admin new, frontend old | Drain finds an empty collection | No-op. |
| Need to roll back code | Queue rows persist | Roll back `.next`; rows drain when the new code returns. |

**Therefore: deploy admin first, then frontend.** Neither order loses data, but admin-first means
the drain is ready the moment rows start appearing.

Nothing in this change deletes or rewrites existing conversion data. `qualifiedAt`,
`googleConversionSent` and the historical upload file are all untouched.

---

## Still owned by you, not by this deploy

1. Create `client_type`, `lead_source`, `city` as conversion custom variables in Google Ads and
   enable them. Until then the pre-flight logs a loud `CUSTOM VARIABLE PRE-FLIGHT FAILED` on every
   drain and Google silently discards the segmentation. Conversions still upload.
2. Pause the Order_Placement tag in GTM (step 9.2).
3. Review `reports/crm-exports/google-ads-offline-conversions-upload-flat-values.csv`. **Do not
   upload it yet.**
4. Separate ticket: the `ads-mcp.laptopex.com` MCP server pins `query_campaigns` to v21 and is
   failing. That code is not in this repo.
