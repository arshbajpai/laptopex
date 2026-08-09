# Follow-up: extract the attribution layer into a shared module (Option B)

**Status:** open · **Priority:** high · **Logged:** 2026-08-10
**Deferred from:** the landing_page_view gclid P0 fix (Option A was chosen deliberately to keep the blast radius small during a P0).

## Why this exists

`apps/admin` and `apps/frontend` do not share code. They each carry their own
`models/`, `utils/`, and even their own `app/api/contact/route.js`. The
attribution logic alone now exists in **five** places:

| Concern | Copies |
|---|---|
| Traffic classifier | `apps/frontend/utils/visitorAttribution.js`, `apps/admin/utils/visitorAttribution.js`, `apps/frontend/scripts/workers/traffic-classification.cjs`, `apps/admin/scripts/workers/traffic-classification.cjs` |
| Lead attribution normaliser | `apps/frontend/utils/crmLead.js`, `apps/admin/utils/crmLead.js` |
| Click-id parsing | the four classifier copies + `apps/*/utils/trackingEventSchema.js` |
| CrmLead schema | `apps/frontend/models/CrmLead.js`, `apps/admin/models/CrmLead.js` |
| VisitorEvent schema | `apps/frontend/models/VisitorEvent.js`, `apps/admin/models/VisitorEvent.js` |

## This duplication already caused production bugs

Found while diagnosing the P0, all pre-existing:

1. **`apps/admin/utils/visitorAttribution.js` did not parse `gclid` at all** — three
   lines behind the frontend copy. Any lead created through the admin app
   silently discarded the click id.
2. **`apps/admin/utils/crmLead.js` had no `gclid` parameter** and never persisted it,
   so the manual-entry path could not carry attribution even when supplied.
3. **The two `models/CrmLead.js` copies had diverged**: admin had `address`,
   `clientType`, `clientBudgets`, `shortNotes`, `lostReasons` and four indexes
   that the frontend copy lacked.
4. **`apps/frontend/utils/visitorTrackingServer.js` allowed `call_click`**, the admin
   copy did not.
5. **A CRLF/LF mismatch silently broke a patch during the fix itself.** An edit
   that inserted `const normalizedAttribution = ...` into `createCrmLeadEntry`
   matched nothing because the file uses CRLF, while a second edit referencing
   that variable did apply. `node --check` passed — it is a ReferenceError, not
   a syntax error — so every form-lead creation would have thrown at runtime.
   Only the Tier B integration test caught it. Two copies of the same file with
   different line endings is its own hazard.

Every one of these is a silent data-loss bug produced purely by drift. The P0
itself needed edits in **11 files** that should have been 4.

## Proposed work

Create `packages/attribution/` (or `packages/crm-core/`) exporting:

- `classifyTrafficContext()` / `normalizeAttributionPayload()`
- `normalizeClickIds()`, `resolveCampaignId()`, `CLICK_ID_PARAMS`
- `normalizeLeadAttribution()`
- the `CrmLead` and `VisitorEvent` schema definitions

Consumed by `apps/frontend`, `apps/admin`, and the SQS workers.

### Known obstacle

The workers are CommonJS (`.cjs`) while the apps are ESM. The package needs
either a dual build (`exports` map with `import`/`require` conditions) or the
workers migrated to ESM. Budget for this explicitly — it is the reason the
worker classifier was a separate copy in the first place.

### Acceptance criteria

- [ ] Exactly one implementation of the classifier; the three current copies deleted
- [ ] Exactly one `CrmLead` and one `VisitorEvent` schema definition
- [ ] A CI check that fails if `apps/admin/utils/*` and `apps/frontend/utils/*`
      contain byte-divergent files with the same name
- [ ] `scripts/test-attribution-pipeline.cjs` still passes unchanged

## Guard in place until then

`apps/admin/scripts/monitor-attribution-capture.cjs` runs daily and alerts if
click-id capture drops below 80%. It detects the *symptom* of drift, not the
drift itself — it is not a substitute for this refactor.
