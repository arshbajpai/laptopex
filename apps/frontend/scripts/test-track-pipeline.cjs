#!/usr/bin/env node

const { loadEnvConfig } = require("@next/env");
const { Pool } = require("pg");
const crypto = require("crypto");
loadEnvConfig(process.cwd());

const baseUrl = String(process.env.TRACK_PIPELINE_BASE_URL || "http://127.0.0.1:3002").trim();
const databaseUrl = String(process.env.TRACKING_DATABASE_URL || "").trim();
const pollTimeoutMs = Math.max(1_000, Number(process.env.TRACK_PIPELINE_TIMEOUT_MS || 15_000));
const pollIntervalMs = Math.max(250, Number(process.env.TRACK_PIPELINE_POLL_INTERVAL_MS || 1_000));

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  if (!databaseUrl) {
    throw new Error("TRACKING_DATABASE_URL is required.");
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    max: 2,
  });

  const eventId = `smoke-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const sessionId = `SMOKE-${Date.now().toString(36).toUpperCase()}`;
  const eventPayload = {
    eventId,
    eventType: "pageview",
    sessionId,
    pagePath: "/smoke-track-pipeline",
    timestamp: new Date().toISOString(),
    metadata: {
      source: "track-pipeline-smoke-test",
    },
  };

  try {
    const response = await fetch(`${baseUrl}/api/track`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        events: [eventPayload],
      }),
    });

    const body = await response.json().catch(() => ({}));
    if (response.status !== 202) {
      throw new Error(`Unexpected /api/track status ${response.status}: ${JSON.stringify(body)}`);
    }

    const deadline = Date.now() + pollTimeoutMs;
    while (Date.now() < deadline) {
      const result = await pool.query(
        `
          SELECT event_id, event_type, page_path, created_at
          FROM events
          WHERE event_id = $1
          LIMIT 1
        `,
        [eventId],
      );

      if (Array.isArray(result.rows) && result.rows.length > 0) {
        console.log(
          JSON.stringify(
            {
              success: true,
              status: response.status,
              provider: "sqs",
              row: result.rows[0],
            },
            null,
            2,
          ),
        );
        return;
      }

      await sleep(pollIntervalMs);
    }

    throw new Error(`Timed out waiting for event ${eventId} to appear in Postgres.`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("[test-track-pipeline] failed:", error.message || error);
  process.exit(1);
});
