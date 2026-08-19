/**
 * A WhatsApp click must never be counted as a lead.
 *
 * `upsertProvisionalWhatsappLead` banks a CrmLead at click time so the click id
 * survives, and that row is only a lead once sales maps it by RFID. Every CRM
 * count has to exclude it, and the failure is silent: the page still renders,
 * the numbers are just wrong, and they are wrong by 56% over a recent week.
 *
 * Two checks:
 *   1. the shared guard really excludes those rows (against the live database);
 *   2. every route that counts leads still applies it (static, so a new route
 *      or a refactor that drops the guard fails here rather than in a meeting).
 *
 * Run from apps/admin:
 *   node --import ./scripts/test-alias-loader.mjs scripts/test-real-lead-guard.mjs
 */
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

const appRoot = path.resolve(import.meta.dirname, "..");
const envFile = path.join(appRoot, ".env.local");
fs.readFileSync(envFile, "utf8")
  .split(/\r?\n/)
  .forEach((line) => {
    const t = line.trim();
    if (!t || t.startsWith("#")) return;
    const eq = t.indexOf("=");
    if (eq === -1) return;
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!(t.slice(0, eq).trim() in process.env)) process.env[t.slice(0, eq).trim()] = v;
  });

const { default: connectToDatabase } = await import("@/lib/mongodb");
const { default: CrmLead } = await import("@/models/CrmLead");
const { withRealLeads, REAL_LEAD_MATCH } = await import("@/utils/crmAnalytics");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL  ${name}\n        ${error.message}`);
  }
}

await connectToDatabase();

console.log("\nReal-lead guard\n");

await test("the guard excludes every provisional row", async () => {
  const provisional = await CrmLead.countDocuments({ isProvisional: true });
  assert.ok(provisional > 0, "no provisional rows in the database - test proves nothing");
  // $and rather than merging the two: withRealLeads overrides isProvisional by
  // design, so passing it in would assert nothing.
  const leakedThrough = await CrmLead.countDocuments({
    $and: [withRealLeads({}), { isProvisional: true }],
  });
  assert.strictEqual(leakedThrough, 0, `${leakedThrough} provisional rows passed the guard`);
});

await test("the guard overrides a caller that asks for provisional rows", async () => {
  assert.deepStrictEqual(
    withRealLeads({ isProvisional: true }).isProvisional,
    REAL_LEAD_MATCH.isProvisional,
    "a caller was able to disable the guard",
  );
});

await test("the guard keeps every mapped lead", async () => {
  const all = await CrmLead.countDocuments({});
  const provisional = await CrmLead.countDocuments({ isProvisional: true });
  const kept = await CrmLead.countDocuments(withRealLeads({}));
  assert.strictEqual(kept, all - provisional, "the guard dropped rows it should have kept");
});

await test("the guard does not clobber the caller's own conditions", async () => {
  const merged = withRealLeads({ leadStatus: "lost", createdAt: { $gte: new Date(0) } });
  assert.strictEqual(merged.leadStatus, "lost");
  assert.ok(merged.createdAt, "caller condition was dropped");
  assert.deepStrictEqual(merged.isProvisional, REAL_LEAD_MATCH.isProvisional);
});

// Static: these routes all count leads and must apply the guard. whatsapp-clicks
// and journey are deliberately absent - a click is exactly what they report on.
const GUARDED_ROUTES = [
  "app/api/admin/crm/dashboard/route.js",
  "app/api/admin/crm/follow-ups/route.js",
  "app/api/admin/crm/pipeline/route.js",
  "app/api/admin/crm/reports/route.js",
  "app/api/admin/modules/visitor-crm/leads/route.js",
  "app/api/admin/modules/visitor-crm/performance/route.js",
];

for (const route of GUARDED_ROUTES) {
  await test(`${route} applies the guard`, async () => {
    const source = fs.readFileSync(path.join(appRoot, route), "utf8");
    assert.ok(source.includes("withRealLeads"), "route counts leads without the guard");
  });
}

await test("the all-leads list still filters provisional its own way", async () => {
  const source = fs.readFileSync(path.join(appRoot, "utils/adminCrm.js"), "utf8");
  assert.ok(
    source.includes("isProvisional: { $ne: true }"),
    "buildLeadQuery lost its provisional filter",
  );
});

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
