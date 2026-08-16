#!/usr/bin/env node
/**
 * One-off cleanup for the `customer_feeds` city column.
 *
 * Three things go wrong in that column, all from free-text entry:
 *   1. Case and spelling variants — "noida", "New delhi", "Newdelhi", "Deihi",
 *      "Gaziabad", "ghaziabaad" — which split one city across many buckets and
 *      break the exact-match priorityCity ranking the landing pages rely on
 *      (see apps/frontend/app/api/instagram-feed/route.js).
 *   2. Localities typed in as cities — "Dwarka", "Rajender Nagar", "Vaishali",
 *      "Loni". These are moved to the new `address` field and the real city is
 *      filled in.
 *   3. States typed in as cities — "Haryana", "Punjab", "Bihar". A state names
 *      dozens of cities, so guessing one would be inventing data. The state moves
 *      to `address` and `city` is left BLANK for the team to fill in by hand.
 *   4. Rows with no `address` field at all, from before the field existed.
 *
 * Greater Noida is NEVER folded into Noida. They are separate markets with
 * different delivery tiers; see config/ncr-lp-content.js.
 *
 * DRY RUN BY DEFAULT. It prints the full change list and writes nothing.
 * Pass --apply to commit, and only after reading the dry-run output:
 *
 *   node scripts/normalize-customer-feed-cities.cjs            # preview
 *   node scripts/normalize-customer-feed-cities.cjs --apply    # write
 *
 * The rules live in utils/customerFeeds.js, so the script and the live API
 * cannot drift apart — anything saved through the admin UI is already run
 * through the same resolveCityAndAddress().
 */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

const APPLY = process.argv.includes("--apply");

function loadEnv(file) {
  const out = {};
  fs.readFileSync(file, "utf8")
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
      out[t.slice(0, eq).trim()] = v;
    });
  return out;
}

/**
 * utils/customerFeeds.js is ESM and this script is CJS, so the module is read
 * and evaluated rather than imported. Ugly, but the alternative is a second
 * copy of the mapping tables, and a second copy is how the rules drift.
 */
function loadFeedUtils() {
  const source = fs
    .readFileSync(path.join(__dirname, "..", "utils", "customerFeeds.js"), "utf8")
    .replace(/^export (const|function) /gm, "$1 ")
    .replace(/^export \{[^}]*\};?$/gm, "");
  const sandbox = {};
  // eslint-disable-next-line no-new-func
  new Function(
    "exports",
    `${source}\nexports.resolveCityAndAddress = resolveCityAndAddress;\nexports.normalizeCustomerCity = normalizeCustomerCity;`,
  )(sandbox);
  return sandbox;
}

(async () => {
  const env = loadEnv(path.join(__dirname, "..", ".env.local"));
  const { resolveCityAndAddress } = loadFeedUtils();

  const client = new MongoClient(env.MONGODB_URI);
  await client.connect();
  const col = client.db(env.MONGODB_DB || "laptopex").collection("customer_feeds");

  const docs = await col.find({}, { projection: { city: 1, address: 1 } }).toArray();
  console.log(`${APPLY ? "APPLY" : "DRY RUN"} — ${docs.length} documents\n`);

  const ops = [];
  const cityMoves = new Map(); // "old -> new" : count
  const localityMoves = new Map();
  const stateMoves = new Map();

  docs.forEach((doc) => {
    const beforeCity = typeof doc.city === "string" ? doc.city : "";
    const beforeAddress = typeof doc.address === "string" ? doc.address : "";
    const { city, address, movedFromCity, isState } = resolveCityAndAddress(
      beforeCity,
      beforeAddress,
    );

    const cityChanged = city !== beforeCity;
    // `address` missing entirely also counts: every row should carry the field.
    const addressChanged = address !== beforeAddress || typeof doc.address !== "string";
    if (!cityChanged && !addressChanged) {
      return;
    }

    if (cityChanged) {
      const key = `${JSON.stringify(beforeCity)} -> city ${JSON.stringify(city)} / address ${JSON.stringify(address)}`;
      const bucket = isState ? stateMoves : movedFromCity ? localityMoves : cityMoves;
      bucket.set(key, (bucket.get(key) || 0) + 1);
    }

    ops.push({
      updateOne: { filter: { _id: doc._id }, update: { $set: { city, address } } },
    });
  });

  const table = (title, map) => {
    if (map.size === 0) return;
    console.log(title);
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .forEach(([k, n]) => console.log(`  ${String(n).padStart(4)}  ${k}`));
    console.log("");
  };

  table("City spelling / case normalised:", cityMoves);
  table("Locality moved out of city into address:", localityMoves);
  table("STATE moved to address, city left BLANK for manual validation:", stateMoves);

  console.log(`documents to update: ${ops.length}`);

  if (!APPLY) {
    console.log("\nNothing written. Re-run with --apply to commit these changes.");
    await client.close();
    return;
  }

  if (ops.length === 0) {
    console.log("Nothing to do.");
    await client.close();
    return;
  }

  const result = await col.bulkWrite(ops, { ordered: false });
  console.log(`\nmodified: ${result.modifiedCount}`);

  const after = await col
    .aggregate([{ $group: { _id: "$city", n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }])
    .toArray();
  console.log(`\ndistinct cities after cleanup: ${after.length}`);
  after.forEach((r) => console.log(`  ${String(r.n).padStart(4)}  ${JSON.stringify(r._id)}`));

  await client.close();
})().catch((error) => {
  console.error("FAILED:", error.message);
  process.exit(1);
});
