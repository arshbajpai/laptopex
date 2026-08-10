/**
 * Daily attribution-capture monitor.
 *
 * Compares ground truth (a click identifier present in the landing URL, which
 * is preserved on pagePath) against what we actually persisted into
 * attribution.*. This is the exact ratio that sat at 0% for months without
 * anyone noticing, because nothing was watching it.
 *
 * Exits 1 when capture drops below the threshold so cron/CI can alert.
 *
 * Usage:
 *   node scripts/monitor-attribution-capture.cjs
 *   node scripts/monitor-attribution-capture.cjs --days 7 --threshold 80
 *   node scripts/monitor-attribution-capture.cjs --json
 */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

const argValue = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  return i === -1 ? fallback : process.argv[i + 1];
};
const DAYS = Number(argValue("--days", 1)) || 1;
const THRESHOLD = Number(argValue("--threshold", 80)) || 80;
const AS_JSON = process.argv.includes("--json");

function loadEnv(file) {
  const out = {};
  fs.readFileSync(file, "utf8").split(/\r?\n/).forEach((line) => {
    const t = line.trim();
    if (!t || t.startsWith("#")) return;
    const eq = t.indexOf("=");
    if (eq === -1) return;
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    const k = t.slice(0, eq).trim();
    out[k] = v;
    // Also publish to process.env. Without this the deploy marker in
    // .env.local was invisible, the monitor reported PENDING forever, and the
    // cron could never alert - the same silent failure this script exists to
    // catch. A real value already in the environment still wins.
    if (!(k in process.env)) {
      process.env[k] = v;
    }
  });
  return out;
}

/**
 * The backfill filled the very rows this monitor reads, so a 100% rate across
 * historical data proves nothing - it is circular by construction. Only events
 * written AFTER the fix shipped are evidence that capture works.
 *
 * Resolved AFTER loadEnv() has run, not at module load, so .env.local is
 * actually visible. Precedence: --deployed-at, then the environment.
 */
function resolveDeployedAt(env = {}) {
  const raw =
    argValue("--deployed-at", "") ||
    process.env.ATTRIBUTION_FIX_DEPLOYED_AT ||
    env.ATTRIBUTION_FIX_DEPLOYED_AT ||
    "";
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Newest timestamp among the deployed artefacts.
 *
 * The deploy ships a locally-built .next plus raw scripts/ and utils/. If any
 * of those is NEWER than ATTRIBUTION_FIX_DEPLOYED_AT, then the marker was set
 * before the code it is supposed to be measuring - which is exactly what
 * happened on 10 Aug 2026, when the marker was reset but scripts/ and utils/
 * were never shipped. The monitor then measured a window in which the fix was
 * not live and reported a number that looked authoritative.
 */
function resolveBuildAt() {
  const candidates = [
    path.join(__dirname, "..", ".next", "BUILD_ID"),
    path.join(__dirname, "..", "utils", "googleAdsConversion.js"),
    path.join(__dirname, "..", "utils", "crmLead.js"),
    __filename,
  ];
  let newest = null;
  const seen = [];
  candidates.forEach((file) => {
    try {
      const stat = fs.statSync(file);
      seen.push({ file, mtime: stat.mtime });
      if (!newest || stat.mtime > newest) {
        newest = stat.mtime;
      }
    } catch {
      // Missing artefact is itself informative - reported below.
      seen.push({ file, mtime: null });
    }
  });
  return { at: newest, artefacts: seen };
}

/**
 * A marker older than the deployed code is worse than no marker: it produces a
 * confident number for a window the code was not live in.
 */
function validateMarker(deployedAt, buildAt) {
  if (!deployedAt) {
    return { valid: false, code: "MISSING_MARKER" };
  }
  if (!buildAt) {
    return { valid: true, code: "" };
  }
  // One minute of slack: the tar is unpacked seconds after the marker is set.
  if (deployedAt.getTime() < buildAt.getTime() - 60 * 1000) {
    return { valid: false, code: "INVALID_MARKER", buildAt };
  }
  return { valid: true, code: "" };
}

const CLICK_PARAMS = ["gclid", "gbraid", "wbraid"];

function urlHasClickId(pagePath) {
  const text = String(pagePath || "");
  return CLICK_PARAMS.some((p) => new RegExp(`[?&]${p}=[^&]+`).test(text));
}

(async () => {
  const env = loadEnv(path.join(__dirname, "..", ".env.local"));
  const DEPLOYED_AT = resolveDeployedAt(env);
  const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 20000, family: 4 });
  await client.connect();
  const db = client.db(env.MONGODB_DB || "laptopex");

  const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000);
  const events = await db
    .collection("visitorevents")
    // Windowed on createdAt, the server write time, NOT eventAt. eventAt is
    // supplied by the browser and is wrong on ~0.3% of events, by up to 24h.
    // "Written after the deploy" is a server-side fact, so ask the server.
    .find({ eventType: "landing_page_view", createdAt: { $gte: since } })
    .project({ pagePath: 1, eventAt: 1, createdAt: 1, "attribution.gclid": 1, "attribution.gbraid": 1, "attribution.wbraid": 1 })
    .toArray();

  function measure(list) {
    let expected = 0;
    let captured = 0;
    const missingSamples = [];
    list.forEach((e) => {
      if (!urlHasClickId(e.pagePath)) return;
      expected += 1;
      const stored = CLICK_PARAMS.some((k) => String(e.attribution?.[k] || "").trim());
      if (stored) {
        captured += 1;
      } else if (missingSamples.length < 5) {
        missingSamples.push(String(e.pagePath || "").slice(0, 140));
      }
    });
    return {
      events: list.length,
      expected,
      captured,
      rate: expected === 0 ? null : Number(((captured / expected) * 100).toFixed(2)),
      missingSamples,
    };
  }

  const overall = measure(events);
  const postDeploy = DEPLOYED_AT
    ? measure(events.filter((e) => new Date(e.createdAt) >= DEPLOYED_AT))
    : null;

  const build = resolveBuildAt();
  const marker = validateMarker(DEPLOYED_AT, build.at);

  // The alert is judged on post-deploy data when it exists, because the
  // historical window was written by the backfill and cannot fail.
  // A stale marker disqualifies the measurement entirely - no number is
  // printed, because a wrong number here reads as reassurance.
  const judged =
    marker.valid && postDeploy && postDeploy.expected > 0 ? postDeploy : null;
  const ok = judged ? judged.rate >= THRESHOLD : true;

  const report = {
    windowDays: DAYS,
    since: since.toISOString(),
    deployedAt: DEPLOYED_AT ? DEPLOYED_AT.toISOString() : null,
    overall: {
      landingPageViews: overall.events,
      paidLandingViews: overall.expected,
      withClickIdStored: overall.captured,
      captureRatePct: overall.rate,
      note: "includes backfilled rows - not evidence that live capture works",
    },
    postDeploy: postDeploy
      ? {
          landingPageViews: postDeploy.events,
          paidLandingViews: postDeploy.expected,
          withClickIdStored: postDeploy.captured,
          captureRatePct: postDeploy.rate,
        }
      : null,
    thresholdPct: THRESHOLD,
    judgedOn: judged ? "postDeploy" : "nothing yet",
    markerValid: marker.valid,
    buildAt: build.at ? build.at.toISOString() : null,
    status: !marker.valid && marker.code === "INVALID_MARKER"
      ? "INVALID_MARKER"
      : judged
        ? (ok ? "OK" : "ALERT")
        : "PENDING",
  };

  if (marker.code === "INVALID_MARKER") {
    // Suppress the post-deploy numbers entirely rather than let a stale
    // window be read as a real result.
    report.postDeploy = null;
  }

  if (AS_JSON) {
    console.log(JSON.stringify({ ...report, missingSamples: (judged || overall).missingSamples }, null, 2));
  } else {
    if (marker.code === "INVALID_MARKER") {
      console.log("");
      console.log("  !!  INVALID_MARKER - capture rate NOT reported  !!");
      console.log("");
      console.log(`      ATTRIBUTION_FIX_DEPLOYED_AT = ${DEPLOYED_AT.toISOString()}`);
      console.log(`      newest deployed artefact    = ${build.at.toISOString()}`);
      console.log("");
      console.log("      The marker predates the deployed code, so the post-deploy window");
      console.log("      covers time when this fix was not live. Any percentage from it");
      console.log("      would be meaningless, so none is shown.");
      console.log("");
      console.log("      Fix: reset the marker to the actual deploy time, then");
      console.log("           pm2 restart <app> --update-env && pm2 save");
      console.log("      Note: pm2 keeps its own saved env. If the value persists after");
      console.log("            editing .env.local, it is coming from the pm2 dump.");
      console.log("");
      build.artefacts.forEach((item) => {
        console.log(`      ${item.mtime ? item.mtime.toISOString() : "MISSING            "}  ${item.file}`);
      });
      console.log("");
    }

    console.log(`attribution capture - last ${DAYS} day(s)`);
    console.log(`\n  overall (includes backfilled rows - circular, informational only)`);
    console.log(`    landing_page_view events   : ${overall.events}`);
    console.log(`    with a click id in the URL : ${overall.expected}`);
    console.log(`    click id actually stored   : ${overall.captured}`);
    console.log(`    capture rate               : ${overall.rate === null ? "n/a" : `${overall.rate}%`}`);

    if (marker.code === "INVALID_MARKER") {
      console.log(`\n  post-deploy: SUPPRESSED (see INVALID_MARKER above)`);
    } else if (!DEPLOYED_AT) {
      console.log(`\n  post-deploy: NOT CONFIGURED`);
      console.log(`    Set ATTRIBUTION_FIX_DEPLOYED_AT (or --deployed-at) to the deploy`);
      console.log(`    timestamp. Until then the number above proves nothing, because the`);
      console.log(`    backfill wrote the very rows being measured.`);
    } else {
      console.log(`\n  post-deploy only (since ${DEPLOYED_AT.toISOString()}) - the real signal`);
      console.log(`    landing_page_view events   : ${postDeploy.events}`);
      console.log(`    with a click id in the URL : ${postDeploy.expected}`);
      console.log(`    click id actually stored   : ${postDeploy.captured}`);
      console.log(
        `    capture rate               : ${postDeploy.rate === null ? "no paid clicks yet" : `${postDeploy.rate}%`}`,
      );
    }

    console.log(`\n  threshold : ${THRESHOLD}%`);
    console.log(`  judged on : ${report.judgedOn}`);
    console.log(`  status    : ${report.status}`);

    if (report.status === "ALERT") {
      console.error(
        `\nALERT: post-deploy attribution capture is ${judged.rate}%, below the ${THRESHOLD}% threshold.`,
      );
      console.error("Sample URLs whose click id was not persisted:");
      judged.missingSamples.forEach((s) => console.error(`  ${s}`));
    }
  }

  await client.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("FAILED:", error.message);
  process.exit(2);
});
