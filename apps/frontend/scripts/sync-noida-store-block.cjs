/**
 * Re-sync ONLY the store block of the live Noida city page from config.
 *
 *   node scripts/sync-noida-store-block.cjs            # backup + dry-run diff
 *   node scripts/sync-noida-store-block.cjs --apply    # write, then verify
 *
 * Narrower than migrate-noida-city-page.cjs on purpose: office details (map
 * embed, directions link, address lines, phone, hours) change independently of
 * the page copy, and re-running the full migration to fix a map URL would also
 * revert any editing an admin has done elsewhere on the page.
 *
 * Only `content.store` is touched. Everything else on the row is left alone.
 */

const fs = require("fs");
const path = require("path");
const os = require("os");
const { pathToFileURL } = require("url");
const mongoose = require("mongoose");

const SLUG = "second-hand-laptop-in-noida";
const APP_DIR = path.resolve(__dirname, "..");
const BACKUP_DIR = path.join(APP_DIR, "tmp", "noida-migration");
const APPLY = process.argv.includes("--apply");

function readUri() {
  const raw = fs.readFileSync(path.join(APP_DIR, ".env.local"), "utf8");
  const uri = raw.match(/^MONGODB_URI=(.*)$/m);
  if (!uri) throw new Error("MONGODB_URI not found in .env.local");
  const db = raw.match(/^MONGODB_DB=(.*)$/m);
  return { uri: uri[1].trim(), db: (db ? db[1].trim() : "") || "laptopex" };
}

// Same dependency-free ESM load the migration script uses.
async function loadConfigStore() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "noida-cfg-"));
  try {
    for (const [name, src] of Object.entries({
      "gbp-listings.mjs": "config/gbp-listings.js",
      "ncr-lp-content.mjs": "config/ncr-lp-content.js",
      "noida-page-content.mjs": "config/noida-page-content.js",
    })) {
      const code = fs
        .readFileSync(path.join(APP_DIR, src), "utf8")
        .replace(/(["'])@\/config\/ncr-lp-content\1/g, '"./ncr-lp-content.mjs"')
        .replace(/(["'])@\/config\/gbp-listings\1/g, '"./gbp-listings.mjs"');
      const straggler = code.match(/from\s+["']@\/[^"']+["']/g);
      if (straggler) {
        throw new Error(`Unresolvable alias import in ${src}: ${straggler.join(", ")}`);
      }
      fs.writeFileSync(path.join(tmp, name), code, "utf8");
    }
    const mod = await import(pathToFileURL(path.join(tmp, "noida-page-content.mjs")).href);
    const content = mod.resolveNoidaPageContent(`/${SLUG}`);
    if (!content?.store) throw new Error("config produced no store block");
    return content.store;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

(async () => {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const { uri, db } = readUri();
  await mongoose.connect(uri, {
    dbName: db,
    serverSelectionTimeoutMS: 20000,
    connectTimeoutMS: 20000,
    family: 4,
  });
  const col = mongoose.connection.collection("citypages");

  const before = await col.findOne({ slug: SLUG });
  if (!before) {
    console.error(`No CityPage row with slug "${SLUG}". Nothing changed.`);
    await mongoose.disconnect();
    process.exit(1);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(BACKUP_DIR, `noida-store-${stamp}.json`);
  fs.writeFileSync(backupPath, JSON.stringify(before, null, 2), "utf8");
  console.log(`Backup: ${backupPath}\n`);

  const nextStore = await loadConfigStore();
  const oldStore = before.content?.store?.stores?.[0] || {};
  const newStore = nextStore.stores?.[0] || {};

  const fields = ["name", "phone", "hours", "mapEmbedUrl", "mapHref", "directionsHref"];
  console.log("=".repeat(78));
  console.log("content.store — PROPOSED CHANGES");
  console.log("=".repeat(78));
  let changes = 0;
  for (const f of fields) {
    const same = String(oldStore[f] || "") === String(newStore[f] || "");
    if (!same) changes += 1;
    console.log(`\n  ${f}${same ? "  (unchanged)" : ""}`);
    console.log(`    before : ${oldStore[f] || "(empty)"}`);
    console.log(`    after  : ${newStore[f] || "(empty)"}`);
  }
  const addrSame =
    JSON.stringify(oldStore.addressLines || []) === JSON.stringify(newStore.addressLines || []);
  if (!addrSame) changes += 1;
  console.log(`\n  addressLines${addrSame ? "  (unchanged)" : ""}`);
  console.log(`    before : ${JSON.stringify(oldStore.addressLines || [])}`);
  console.log(`    after  : ${JSON.stringify(newStore.addressLines || [])}`);

  if (!APPLY) {
    console.log(`\n${"=".repeat(78)}`);
    console.log(`DRY RUN — nothing written. ${changes} field(s) would change.`);
    console.log("Re-run with --apply to write.");
    console.log("=".repeat(78));
    await mongoose.disconnect();
    return;
  }

  const result = await col.updateOne({ slug: SLUG }, { $set: { "content.store": nextStore } });
  console.log(`\nAPPLIED — matched ${result.matchedCount}, modified ${result.modifiedCount}`);

  const after = await col.findOne({ slug: SLUG });
  const live = after.content?.store?.stores?.[0] || {};
  const checks = [
    ["map embed targets LaptopEx by name", /LaptopEx/i.test(live.mapEmbedUrl || "")],
    ["map embed is an embed URL", /output=embed/.test(live.mapEmbedUrl || "")],
    ["map embed has no 224km viewport", !/1d2243/.test(live.mapEmbedUrl || "")],
    ["address lines intact", (live.addressLines || []).length === 2],
    ["phone intact", Boolean(live.phone)],
    ["rest of page untouched", (after.faq || []).length === 14],
  ];
  console.log(`\n${"=".repeat(78)}\nVERIFICATION\n${"=".repeat(78)}`);
  let failed = 0;
  for (const [label, ok] of checks) {
    if (!ok) failed += 1;
    console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  }
  console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} FAILED — restore from backup.`);

  await mongoose.disconnect();
  process.exit(failed === 0 ? 0 : 1);
})().catch(async (e) => {
  console.error("\nERROR:", e.message);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
