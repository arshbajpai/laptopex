/**
 * Fetch live Google Business Profile ratings and store them for the hero pills.
 *
 *   node scripts/sync-gbp-ratings.cjs           # dry run — fetches, writes nothing
 *   node scripts/sync-gbp-ratings.cjs --apply   # fetch and persist
 *   node scripts/sync-gbp-ratings.cjs --show    # print stored values, no network
 *
 * Intended to run once a day from system crontab, e.g.
 *   17 4 * * * cd /srv/laptopex/apps/frontend && /usr/bin/node scripts/sync-gbp-ratings.cjs --apply >> /var/log/laptopex/gbp-ratings.log 2>&1
 *
 * Requires GOOGLE_PLACES_API_KEY in the environment (or .env.local). The key is
 * IP-restricted to the production server, so this WILL fail locally — that is
 * expected and handled: no key means "skip, exit 0", never a crash.
 *
 * FAILURE BEHAVIOUR — the important part.
 * On any failure (missing key, HTTP error, timeout, missing rating field) the
 * previously stored value is LEFT UNTOUCHED and the page keeps showing the last
 * known good number. Nothing is ever substituted. There is no default rating
 * anywhere in this pipeline: a wrong number on an indexed page is worse than no
 * number, and we deleted a fabricated 4.7/171 fallback for that exact reason.
 *
 * COST. The field mask is `rating,userRatingCount` only — the Places API (New)
 * bills per requested field, and asking for `reviews` or `displayName` would
 * move this from the Essentials SKU to a paid one for data we do not use.
 * Three locations once a day is ~90 calls/month.
 */

const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const APP_DIR = path.resolve(__dirname, "..");
const mongoose = require(path.join(APP_DIR, "node_modules", "mongoose"));

const APPLY = process.argv.includes("--apply");
const SHOW_ONLY = process.argv.includes("--show");
const REQUEST_TIMEOUT_MS = 15000;
// Only what we display. Do not widen this without checking the SKU it lands in.
const FIELD_MASK = "rating,userRatingCount";

/* ------------------------------- env + db -------------------------------- */

function readEnvFile() {
  const envPath = path.join(APP_DIR, ".env.local");
  const out = {};
  try {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (match) out[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* no .env.local — rely on the real environment */
  }
  return out;
}

const fileEnv = readEnvFile();
const env = (name) => process.env[name] || fileEnv[name] || "";

async function connect() {
  const uri = env("MONGODB_URI");
  if (!uri) throw new Error("MONGODB_URI not found in environment or .env.local");
  await mongoose.connect(uri, {
    dbName: env("MONGODB_DB") || "laptopex",
    serverSelectionTimeoutMS: 20000,
    connectTimeoutMS: 20000,
    family: 4,
  });
  return mongoose.connection.collection("gbpratings");
}

/* ----------------------------- listing config ----------------------------- */
/**
 * Read the listings straight from the app config so this script can never drift
 * from what the site renders. Copied to a temp .mjs with the "@/" alias
 * rewritten, then imported natively — the same trick the city-page migrations
 * use, and it throws rather than silently producing partial data if the config
 * gains an unresolvable import.
 */
async function loadListings() {
  const source = path.join(APP_DIR, "config", "gbp-listings.js");
  const tmpDir = fs.mkdtempSync(path.join(require("os").tmpdir(), "gbp-"));
  try {
    const code = fs.readFileSync(source, "utf8");
    const stragglers = code.match(/from\s+["']@\/[^"']+["']/g);
    if (stragglers) {
      throw new Error(
        `config/gbp-listings.js now imports ${stragglers.join(", ")}, which this ` +
          "script cannot resolve. Extend loadListings().",
      );
    }
    const file = path.join(tmpDir, "gbp-listings.mjs");
    fs.writeFileSync(file, code, "utf8");
    const mod = await import(pathToFileURL(file).href);
    return Object.values(mod.GBP_LISTINGS);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/* --------------------------------- fetch ---------------------------------- */

async function fetchRating(placeId, apiKey) {
  const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: {
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": FIELD_MASK,
      },
      signal: controller.signal,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = body?.error?.message || `HTTP ${response.status}`;
      throw new Error(detail);
    }
    const rating = Number(body?.rating);
    const count = Number(body?.userRatingCount);
    if (!Number.isFinite(rating) || !Number.isFinite(count)) {
      throw new Error(`response carried no rating/userRatingCount (got ${JSON.stringify(body)})`);
    }
    return { rating, userRatingCount: count };
  } finally {
    clearTimeout(timer);
  }
}

/* ---------------------------------- main ---------------------------------- */

async function main() {
  const col = await connect();
  const listings = await loadListings();

  if (SHOW_ONLY) {
    const rows = await col.find({}).toArray();
    console.log(`\nStored ratings (${rows.length}):`);
    if (rows.length === 0) console.log("  (none yet — the job has never succeeded)");
    rows.forEach((r) => {
      const age = r.lastFetchedAt
        ? `${Math.floor((Date.now() - new Date(r.lastFetchedAt).getTime()) / 86400000)}d ago`
        : "never";
      console.log(
        `  ${String(r.key).padEnd(10)} ${r.rating ?? "—"} / ${r.userRatingCount ?? "—"}  ` +
          `fetched ${age}  status=${r.lastStatus}${r.lastError ? `  err=${r.lastError}` : ""}`,
      );
    });
    await mongoose.disconnect();
    return 0;
  }

  const apiKey = env("GOOGLE_PLACES_API_KEY");
  if (!apiKey) {
    // Expected locally: the key is IP-restricted to the production server.
    // Exit 0 so a local build or a dev machine is never blocked by this.
    console.warn(
      "\n[gbp-ratings] GOOGLE_PLACES_API_KEY is not set — skipping fetch.\n" +
        "  Stored values are left untouched and pages keep their last known good\n" +
        "  rating. This is expected on a local machine; on the server it means\n" +
        "  the key is missing from the environment.\n",
    );
    await mongoose.disconnect();
    return 0;
  }

  console.log(`\n${APPLY ? "APPLY" : "DRY RUN"} — field mask: ${FIELD_MASK}`);
  console.log("=".repeat(74));

  let failures = 0;
  for (const listing of listings) {
    const { key, placeId } = listing;
    if (!placeId) {
      console.error(`  FAIL  ${key}: no placeId in config/gbp-listings.js`);
      failures += 1;
      continue;
    }

    const existing = await col.findOne({ key });
    const previous = existing
      ? `${existing.rating ?? "—"} / ${existing.userRatingCount ?? "—"}`
      : "(nothing stored)";

    try {
      const fresh = await fetchRating(placeId, apiKey);
      const changed =
        !existing || existing.rating !== fresh.rating || existing.userRatingCount !== fresh.userRatingCount;
      console.log(
        `  OK    ${key.padEnd(10)} ${previous.padEnd(16)} -> ${fresh.rating} / ${fresh.userRatingCount}` +
          `${changed ? "" : "   (unchanged)"}`,
      );

      if (APPLY) {
        await col.updateOne(
          { key },
          {
            $set: {
              key,
              placeId,
              rating: fresh.rating,
              userRatingCount: fresh.userRatingCount,
              lastFetchedAt: new Date(),
              lastAttemptedAt: new Date(),
              lastStatus: "ok",
              lastError: "",
              updatedAt: new Date(),
            },
            $setOnInsert: { createdAt: new Date() },
          },
          { upsert: true },
        );
      }
    } catch (error) {
      failures += 1;
      // console.error, with the location key, so a stale value is visible in the
      // cron log rather than failing silently.
      console.error(
        `  FAIL  ${key.padEnd(10)} ${error?.message || error}\n` +
          `        keeping last known good value: ${previous}`,
      );
      if (APPLY) {
        // Record the failure WITHOUT touching rating/userRatingCount/lastFetchedAt,
        // so the stored value stays exactly as it was and its age keeps climbing.
        await col.updateOne(
          { key },
          {
            $set: {
              key,
              placeId,
              lastAttemptedAt: new Date(),
              lastStatus: "failed",
              lastError: String(error?.message || error).slice(0, 300),
            },
            $setOnInsert: {
              rating: null,
              userRatingCount: null,
              lastFetchedAt: null,
              createdAt: new Date(),
            },
          },
          { upsert: true },
        );
      }
    }
  }

  console.log("=".repeat(74));
  if (!APPLY) console.log("DRY RUN — nothing written. Re-run with --apply.");
  if (failures > 0) {
    console.error(`\n${failures} of ${listings.length} location(s) FAILED. Stored values kept.`);
  } else {
    console.log(`\nAll ${listings.length} locations fetched successfully.`);
  }

  await mongoose.disconnect();
  // Non-zero only when every location failed — a partial failure still leaves
  // the site correct, and a noisy cron that pages on transient errors gets muted.
  return failures === listings.length ? 1 : 0;
}

main()
  .then((code) => process.exit(code))
  .catch(async (error) => {
    console.error("\n[gbp-ratings] ERROR:", error?.message || error);
    try {
      await mongoose.disconnect();
    } catch {}
    process.exit(1);
  });
