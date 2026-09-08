#!/usr/bin/env node

const { loadEnvConfig } = require("@next/env");
const { SQSClient, ReceiveMessageCommand, DeleteMessageBatchCommand, ChangeMessageVisibilityCommand } = require("@aws-sdk/client-sqs");
const { Pool } = require("pg");
loadEnvConfig(process.cwd());
const {
  isMongoCompatEnabled,
  writeTrackingEventsToMongoCompat,
} = require("./tracking-mongo-compat.cjs");
const {
  classifyTrafficContext,
  normalizeClickIds,
  resolveCampaignId,
} = require("./traffic-classification.cjs");

const REQUIRED_ENV = ["TRACKING_SQS_QUEUE_URL", "TRACKING_DATABASE_URL"];
const ALLOWED_EVENT_TYPES = new Set(["landing_page_view"]);

const queueUrl = String(process.env.TRACKING_SQS_QUEUE_URL || "").trim();
const region = String(process.env.AWS_REGION || process.env.S3_REGION || "ap-south-1").trim();
const accessKeyId = process.env.AWS_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || process.env.S3_SECRET_KEY;
const endpoint = process.env.AWS_SQS_ENDPOINT || undefined;

const maxMessages = Math.max(1, Math.min(10, Number(process.env.TRACKING_WORKER_BATCH_SIZE || 10)));
const waitTimeSeconds = Math.max(1, Math.min(20, Number(process.env.TRACKING_WORKER_WAIT_SECONDS || 20)));
const maxReceiveBeforeDlq = Math.max(2, Number(process.env.TRACKING_MAX_RECEIVE_COUNT || 5));

let shutdownRequested = false;

function normalizeText(value) {
  return String(value || "").trim();
}

function validateEnv() {
  const missing = REQUIRED_ENV.filter((key) => !normalizeText(process.env[key]));
  if (missing.length > 0) {
    throw new Error(`Missing required env vars: ${missing.join(", ")}`);
  }
}

function normalizeEvent(raw = {}) {
  const eventId = normalizeText(raw.eventId || raw.event_id).slice(0, 128);
  const eventType = normalizeText(raw.eventType || raw.event_type).toLowerCase();
  const sessionId = normalizeText(raw.sessionId || raw.session_id).slice(0, 120);
  const pagePath = normalizeText(raw.pagePath || raw.page_path || "/");
  const pageUrl = normalizeText(raw.pageUrl || raw.page_url || "");
  const timestamp = normalizeText(raw.timestamp);

  if (!eventId || !eventType || !sessionId || !pagePath) {
    return null;
  }
  if (!ALLOWED_EVENT_TYPES.has(eventType)) {
    return null;
  }

  const createdAt = new Date(timestamp);
  const safeCreatedAt = Number.isNaN(createdAt.getTime()) ? new Date() : createdAt;
  const utm = raw.utm && typeof raw.utm === "object" ? raw.utm : {};
  const metadata =
    raw.metadata && typeof raw.metadata === "object" && !Array.isArray(raw.metadata)
      ? raw.metadata
      : {};
  const normalizedPagePath = pagePath.startsWith("/") ? pagePath : `/${pagePath.replace(/^\/+/, "")}`;
  const normalizedReferrer = normalizeText(raw.referrer || raw.referrerUrl || raw.referrer_url)
    .slice(0, 1000);
  const normalizedUtm = {
    source: normalizeText(utm.source || utm.utm_source || raw.utmSource || raw.utm_source)
      .toLowerCase()
      .slice(0, 120),
    medium: normalizeText(utm.medium || utm.utm_medium || raw.utmMedium || raw.utm_medium)
      .toLowerCase()
      .slice(0, 120),
    campaign: normalizeText(utm.campaign || utm.utm_campaign || raw.utmCampaign || raw.utm_campaign)
      .toLowerCase()
      .slice(0, 160),
    term: normalizeText(utm.term || utm.utm_term || raw.utmTerm || raw.utm_term)
      .toLowerCase()
      .slice(0, 160),
    content: normalizeText(utm.content || utm.utm_content || raw.utmContent || raw.utm_content)
      .toLowerCase()
      .slice(0, 160),
    // utm_id is an identifier, not a label - it keeps its original case.
    id: normalizeText(utm.id || utm.utm_id || raw.utmId || raw.utm_id).slice(0, 160),
  };
  const clickIds = normalizeClickIds(raw, normalizedPagePath);
  const campaignId = resolveCampaignId({
    utmId: normalizedUtm.id,
    utmCampaign: normalizedUtm.campaign,
    gadCampaignId: clickIds.gadCampaignId,
  });
  const classification = classifyTrafficContext({
    utm: normalizedUtm,
    clickIds,
    referrerUrl: normalizedReferrer,
    pageUrl,
    pagePath: normalizedPagePath,
  });

  return {
    eventId,
    eventType,
    sessionId,
    userId: normalizeText(raw.userId || raw.user_id).slice(0, 120) || null,
    pagePath: normalizedPagePath,
    pageUrl: pageUrl || null,
    referrer: normalizedReferrer || null,
    utm: normalizedUtm,
    utmSource: normalizedUtm.source || null,
    utmMedium: normalizedUtm.medium || null,
    utmCampaign: normalizedUtm.campaign || null,
    utmTerm: normalizedUtm.term || null,
    utmContent: normalizedUtm.content || null,
    // Carried through verbatim so the Mongo-compat writer can persist them.
    clickIds,
    // Same reasoning as clickIds: stamped server-side at /api/track and passed
    // through untouched. Absent on events from a bundle older than the consent
    // banner, and the writer defaults those to "unknown".
    consent: raw.consent && typeof raw.consent === "object" ? raw.consent : null,
    // This visit's own source, untouched. Passed straight through rather than
    // re-normalized here: re-reading click ids off pagePath is exactly what the
    // carried block above already does, and doing it again would collapse the
    // two back into one. Absent on events from an older bundle, and the writer
    // falls back to the carried block for those.
    visit: raw.visit && typeof raw.visit === "object" ? raw.visit : null,
    campaignId,
    landingPageUrl: normalizeText(raw.landingPageUrl || raw.landing_page_url).slice(0, 1000),
    trafficType: classification.trafficType || "direct",
    isPaid: Boolean(classification.isPaid),
    metadata,
    createdAt: safeCreatedAt,
  };
}

function buildDeleteEntries(messages = []) {
  return messages.map((message, index) => ({
    Id: `${index + 1}`,
    ReceiptHandle: message.ReceiptHandle,
  }));
}

async function deleteMessages(sqsClient, messages = []) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return;
  }
  const chunks = [];
  for (let index = 0; index < messages.length; index += 10) {
    chunks.push(messages.slice(index, index + 10));
  }

  for (const chunk of chunks) {
    await sqsClient.send(
      new DeleteMessageBatchCommand({
        QueueUrl: queueUrl,
        Entries: buildDeleteEntries(chunk),
      }),
    );
  }
}

function buildInsertQuery(events = []) {
  const values = [];
  const placeholders = [];

  events.forEach((event, index) => {
    const base = index * 15;
    placeholders.push(
      `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11}, $${base + 12}::jsonb, $${base + 13}, $${base + 14}, $${base + 15})`,
    );
    values.push(
      event.eventId,
      event.eventType,
      event.sessionId,
      event.userId,
      event.pagePath,
      event.referrer,
      event.utmSource,
      event.utmMedium,
      event.utmCampaign,
      event.utmTerm,
      event.utmContent,
      JSON.stringify(event.metadata || {}),
      event.createdAt.toISOString(),
      event.trafficType || "direct",
      Boolean(event.isPaid),
    );
  });

  return {
    text: `
      INSERT INTO events (
        event_id,
        event_type,
        session_id,
        user_id,
        page_path,
        referrer,
        utm_source,
        utm_medium,
        utm_campaign,
        utm_term,
        utm_content,
        metadata,
        created_at,
        traffic_type,
        is_paid
      ) VALUES ${placeholders.join(", ")}
      ON CONFLICT (event_id) DO NOTHING
    `,
    values,
  };
}

async function ensureTrackingSchema(pool) {
  await pool.query(`
    ALTER TABLE events
      ADD COLUMN IF NOT EXISTS traffic_type VARCHAR(32),
      ADD COLUMN IF NOT EXISTS is_paid BOOLEAN;
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_events_traffic_type_created_at
      ON events (traffic_type, created_at DESC);
  `);
}

function calculateBackoffSeconds(receiveCount) {
  const attempts = Math.max(1, Number(receiveCount) || 1);
  return Math.min(900, Math.pow(2, Math.min(10, attempts)) * 2);
}

async function handleProcessingFailure(sqsClient, message) {
  const receiveCount = Number(message?.Attributes?.ApproximateReceiveCount || 1);
  if (receiveCount >= maxReceiveBeforeDlq) {
    return;
  }
  const delaySeconds = calculateBackoffSeconds(receiveCount);
  await sqsClient.send(
    new ChangeMessageVisibilityCommand({
      QueueUrl: queueUrl,
      ReceiptHandle: message.ReceiptHandle,
      VisibilityTimeout: delaySeconds,
    }),
  );
}

async function run() {
  validateEnv();
  const sqsClient = new SQSClient({
    region,
    endpoint,
    credentials:
      accessKeyId && secretAccessKey
        ? {
            accessKeyId,
            secretAccessKey,
          }
        : undefined,
  });

  const pool = new Pool({
    connectionString: process.env.TRACKING_DATABASE_URL,
    max: Math.max(2, Number(process.env.TRACKING_DB_POOL_SIZE || 8)),
  });
  await ensureTrackingSchema(pool);

  console.log("[tracking-worker] started");

  while (!shutdownRequested) {
    const response = await sqsClient.send(
      new ReceiveMessageCommand({
        QueueUrl: queueUrl,
        MaxNumberOfMessages: maxMessages,
        WaitTimeSeconds: waitTimeSeconds,
        AttributeNames: ["ApproximateReceiveCount"],
      }),
    );

    const messages = Array.isArray(response.Messages) ? response.Messages : [];
    if (messages.length === 0) {
      continue;
    }

    const validRows = [];
    const validMessages = [];
    const invalidMessages = [];
    const dedupeSet = new Set();

    for (const message of messages) {
      try {
        const payload = JSON.parse(message.Body || "{}");
        const normalized = normalizeEvent(payload);
        if (!normalized || normalized.eventType !== "landing_page_view") {
          invalidMessages.push(message);
          continue;
        }
        if (dedupeSet.has(normalized.eventId)) {
          invalidMessages.push(message);
          continue;
        }
        dedupeSet.add(normalized.eventId);
        validRows.push(normalized);
        validMessages.push(message);
      } catch {
        invalidMessages.push(message);
      }
    }

    if (invalidMessages.length > 0) {
      await deleteMessages(sqsClient, invalidMessages);
    }

    if (validRows.length === 0) {
      continue;
    }

    try {
      const query = buildInsertQuery(validRows);
      await pool.query(query.text, query.values);
      if (isMongoCompatEnabled()) {
        await writeTrackingEventsToMongoCompat(validRows);
      }
      await deleteMessages(sqsClient, validMessages);
    } catch (error) {
      console.error("[tracking-worker] failed to insert batch:", error);
      await Promise.all(validMessages.map((message) => handleProcessingFailure(sqsClient, message)));
    }
  }

  await pool.end();
  console.log("[tracking-worker] stopped");
}

process.on("SIGINT", () => {
  shutdownRequested = true;
});
process.on("SIGTERM", () => {
  shutdownRequested = true;
});

// Guarded so the module can be required by the regression harness without
// opening an SQS poller and a Postgres pool. pm2 runs this file directly
// (`node scripts/workers/tracking-sqs-worker.cjs`), so the guard is true there.
if (require.main === module) {
  run().catch((error) => {
    console.error("[tracking-worker] fatal error:", error);
    process.exit(1);
  });
}

module.exports = { __testables: { normalizeEvent } };
