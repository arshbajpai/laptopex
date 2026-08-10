#!/usr/bin/env node
/**
 * Cron entry point for the offline conversion queue.
 *
 * Deliberately tiny. All it does is call the admin app's drain endpoint, which
 * owns the upload logic. Putting the logic here instead would mean a second
 * copy of googleAdsConversion.js in CommonJS - the same duplication that has
 * already caused five silent production bugs in this repo (see
 * reports/FOLLOW-UP-shared-attribution-module.md).
 *
 * Suggested crontab (every minute; the endpoint is idempotent and cheap when
 * the queue is empty):
 *   * * * * * cd /var/www/laptopex/apps/admin && /usr/bin/node scripts/drain-conversion-queue.cjs >> /var/log/laptopex/conversion-queue.log 2>&1
 *
 * Exit codes: 0 drained (or nothing due), 1 could not reach the endpoint or it
 * refused. A non-zero exit is what cron mail / monitoring should alert on.
 */

const fs = require("fs");
const path = require("path");

function loadEnv(file) {
  const env = {};
  if (!fs.existsSync(file)) {
    return env;
  }
  const raw = fs.readFileSync(file, "utf8");
  raw.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      return;
    }
    const eq = trimmed.indexOf("=");
    if (eq === -1) {
      return;
    }
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  });
  return env;
}

function argValue(flag, fallback = "") {
  const index = process.argv.indexOf(flag);
  return index > -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

(async () => {
  const env = loadEnv(path.join(__dirname, "..", ".env.local"));
  const baseUrl = (
    argValue("--base-url") ||
    process.env.CONVERSION_QUEUE_DRAIN_URL ||
    env.CONVERSION_QUEUE_DRAIN_URL ||
    process.env.ADMIN_BASE_URL ||
    env.ADMIN_BASE_URL ||
    "http://127.0.0.1:3001"
  ).replace(/\/+$/, "");

  const token =
    argValue("--token") ||
    process.env.CONVERSION_QUEUE_DRAIN_TOKEN ||
    env.CONVERSION_QUEUE_DRAIN_TOKEN ||
    "";

  if (!token) {
    console.error(
      "[conversion-queue] CONVERSION_QUEUE_DRAIN_TOKEN is not set. Refusing to run - " +
        "without it the endpoint would reject every call and the queue would silently stop draining.",
    );
    process.exit(1);
  }

  const url = `${baseUrl}/api/admin/crm/conversion-queue/drain`;
  const limit = Number(argValue("--limit", "50")) || 50;

  let response;
  let payload;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ limit }),
    });
    payload = await response.json().catch(() => ({}));
  } catch (error) {
    console.error(`[conversion-queue] could not reach ${url}: ${error?.message || error}`);
    process.exit(1);
  }

  if (!response.ok || !payload?.success) {
    console.error(
      `[conversion-queue] drain refused (HTTP ${response.status}): ${payload?.message || "unknown error"}`,
    );
    process.exit(1);
  }

  const summary = payload.summary || {};
  // Quiet when there was nothing to do, so the cron log stays readable and a
  // real event is visible rather than buried.
  if (summary.claimed > 0 || summary.permanentFailed > 0) {
    console.log(
      `[conversion-queue] ${new Date().toISOString()} claimed=${summary.claimed} sent=${summary.sent} ` +
        `skipped=${summary.skipped} failed=${summary.failed} permanent=${summary.permanentFailed} ` +
        `queue=${JSON.stringify(payload.queue || {})}`,
    );
  }
  if (summary.permanentFailed > 0) {
    console.error(
      `[conversion-queue] ${summary.permanentFailed} conversion(s) exhausted every retry. These need a human.`,
    );
  }
  process.exit(0);
})();
