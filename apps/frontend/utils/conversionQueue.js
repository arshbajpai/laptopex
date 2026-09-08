import connectToDatabase from "@/lib/mongodb";
import ConversionUploadQueue from "@/models/ConversionUploadQueue";

/**
 * Enqueue/claim/settle helpers for the offline conversion queue.
 *
 * The request path never talks to Google. It writes a row here and returns.
 * The drain endpoint (called by cron) does the uploading, so a slow or failing
 * Google call can never delay an agent pressing a button, and a failure is
 * retried instead of being lost.
 */

/**
 * Backoff schedule in minutes, indexed by attempt number. After the last entry
 * the row is permanently failed rather than retried forever - a conversion that
 * has failed six times needs a human, not a seventh attempt.
 */
const BACKOFF_MINUTES = [1, 5, 30, 120, 720];
export const MAX_ATTEMPTS = BACKOFF_MINUTES.length + 1;

function nextAttemptDelayMs(attemptCount) {
  const index = Math.min(Math.max(attemptCount - 1, 0), BACKOFF_MINUTES.length - 1);
  return BACKOFF_MINUTES[index] * 60 * 1000;
}

/**
 * Idempotent by construction: the unique (leadId, conversionKind) index means a
 * second enqueue for the same conversion updates nothing and uploads nothing.
 *
 * A row that already succeeded is never resurrected.
 */
export async function enqueueConversion({
  leadId,
  conversionKind,
  actionId = "",
  value = 0,
  currency = "INR",
  conversionAt,
  clientType = "not_specified",
  leadSource = "",
  city = "unknown",
  context = "",
  userIdentifiers = [],
  adUserDataConsent = "unknown",
  adPersonalizationConsent = "unknown",
  consentBasis = "",
} = {}) {
  if (!leadId || !conversionKind || !conversionAt) {
    return { queued: false, reason: "invalid_enqueue_input" };
  }

  await connectToDatabase();

  const existing = await ConversionUploadQueue.findOne({ leadId, conversionKind })
    .select("status attemptCount")
    .lean();

  if (existing) {
    return { queued: false, reason: `already_${existing.status}`, status: existing.status };
  }

  try {
    await ConversionUploadQueue.create({
      leadId,
      conversionKind,
      actionId,
      value,
      currency,
      conversionAt,
      clientType,
      leadSource,
      city,
      context,
      userIdentifiers: Array.isArray(userIdentifiers) ? userIdentifiers : [],
      adUserDataConsent,
      adPersonalizationConsent,
      consentBasis,
      status: "pending",
      nextAttemptAt: new Date(),
    });
    return { queued: true, reason: "" };
  } catch (error) {
    // Duplicate key: another request won the race. That is the guard working.
    if (error?.code === 11000) {
      return { queued: false, reason: "already_queued" };
    }
    throw error;
  }
}

/**
 * Claim due rows. Each is flipped out of the claimable set by pushing
 * nextAttemptAt forward before the upload runs, so two overlapping drains
 * cannot pick up the same row.
 */
export async function claimDueConversions(limit = 25) {
  await connectToDatabase();
  const claimed = [];
  const now = new Date();

  for (let index = 0; index < limit; index += 1) {
    const row = await ConversionUploadQueue.findOneAndUpdate(
      {
        status: { $in: ["pending", "failed"] },
        nextAttemptAt: { $lte: now },
      },
      {
        $set: {
          lastAttemptAt: now,
          // Hold it out of the claimable set for the duration of this attempt.
          nextAttemptAt: new Date(now.getTime() + 5 * 60 * 1000),
        },
        $inc: { attemptCount: 1 },
      },
      { sort: { nextAttemptAt: 1, createdAt: 1 }, returnDocument: "after" },
    ).lean();

    if (!row) {
      break;
    }
    claimed.push(row);
  }

  return claimed;
}

export async function markConversionSent(rowId, { requestId = "", fieldWarnings = [] } = {}) {
  await ConversionUploadQueue.updateOne(
    { _id: rowId },
    {
      $set: {
        status: "sent",
        sentAt: new Date(),
        lastError: "",
        requestId,
        // A successful upload can still be quietly wrong. Recorded on the row
        // so the health check can count them.
        fieldWarnings: Array.isArray(fieldWarnings) ? fieldWarnings : [],
      },
    },
  );
}

/**
 * A skip is a decision, not a failure: "this lead has no click id" will not
 * change on retry. It is parked as skipped with the reason kept, so it shows up
 * in reporting instead of consuming attempts forever.
 */
export async function markConversionSkipped(rowId, reason) {
  await ConversionUploadQueue.updateOne(
    { _id: rowId },
    { $set: { status: "skipped", lastError: reason || "" } },
  );
}

export async function markConversionFailed(rowId, { error = "", attemptCount = 1 } = {}) {
  const exhausted = attemptCount >= MAX_ATTEMPTS;
  await ConversionUploadQueue.updateOne(
    { _id: rowId },
    {
      $set: {
        status: exhausted ? "permanent_failed" : "failed",
        lastError: String(error || "").slice(0, 2000),
        ...(exhausted ? {} : { nextAttemptAt: new Date(Date.now() + nextAttemptDelayMs(attemptCount)) }),
      },
    },
  );
  return { permanent: exhausted };
}

/** Counts by status, for the drain response and the monitor. */
export async function getConversionQueueStats() {
  await connectToDatabase();
  const rows = await ConversionUploadQueue.aggregate([
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);
  return rows.reduce((accumulator, row) => {
    accumulator[row._id] = row.count;
    return accumulator;
  }, {});
}
