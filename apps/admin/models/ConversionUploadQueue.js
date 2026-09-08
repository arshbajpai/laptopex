import mongoose from "mongoose";

/**
 * Durable queue for every offline conversion upload.
 *
 * Why a collection and not the existing SQS pipeline:
 *
 *  - SQS caps message retention at 14 days. A conversion parked on no_click_id
 *    or an unconfigured custom variable would vanish silently at day 15, which
 *    is the exact failure class this project exists to remove. A row here waits
 *    indefinitely and stays queryable.
 *  - That worker writes to Postgres and only handles landing_page_view.
 *    Conversions live in Mongo, alongside the CrmLead they belong to.
 *  - SQS is at-least-once, so a Mongo uniqueness guard would be needed anyway.
 *    Using SQS would add a moving part without removing one.
 *  - The phase 2 retraction backfill needs a queryable list of what was
 *    uploaded. This collection is that list.
 *
 * It also fixes the older gap where a skip was permanent: there was no retry at
 * all, so one transient failure meant one conversion lost forever.
 */

export const CONVERSION_QUEUE_STATUS = [
  "pending",
  "sent",
  "failed",
  "permanent_failed",
  "skipped",
];

const conversionUploadQueueSchema = new mongoose.Schema(
  {
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: "CrmLead", required: true },
    // potential_lead | sales_qualified
    conversionKind: { type: String, trim: true, required: true },
    actionId: { type: String, trim: true, default: "" },

    // Snapshotted at enqueue time, deliberately. If an agent edits clientType
    // after the fact, the conversion that was already judged does not silently
    // change value underneath us.
    value: { type: Number, min: 0, default: 0 },
    currency: { type: String, trim: true, default: "INR" },
    // The moment the conversion happened - never the enqueue or upload time.
    conversionAt: { type: Date, required: true },
    clientType: { type: String, trim: true, default: "not_specified" },
    leadSource: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "unknown" },

    // Hashed at enqueue, never re-derived. A retry three days later must send
    // the digest of the number the lead had when the conversion was judged; if
    // an agent corrects a typo in the meantime, re-hashing would change what
    // Google is asked to match and the retry would silently stop matching.
    // Empty array = this conversion is click-id only, exactly as before.
    userIdentifiers: {
      type: [
        new mongoose.Schema(
          {
            // Data Manager API field names, stored in the shape the request
            // body wants so nothing has to translate them at upload time.
            phoneNumber: { type: String, trim: true, default: "" },
            emailAddress: { type: String, trim: true, default: "" },
          },
          { _id: false, strict: true },
        ),
      ],
      default: [],
    },
    // The consent that was true when the data was collected, snapshotted for
    // the same reason. Only "granted" ever produces userIdentifiers above.
    adUserDataConsent: { type: String, trim: true, default: "unknown" },
    adPersonalizationConsent: { type: String, trim: true, default: "unknown" },
    consentBasis: { type: String, trim: true, default: "" },

    status: { type: String, enum: CONVERSION_QUEUE_STATUS, default: "pending", index: true },
    attemptCount: { type: Number, min: 0, default: 0 },
    // Drives the backoff. A row is only claimable once this passes.
    nextAttemptAt: { type: Date, default: () => new Date(), index: true },
    lastError: { type: String, trim: true, default: "" },
    lastAttemptAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    requestId: { type: String, trim: true, default: "" },
    // Warnings Google returned on an ACCEPTED upload. Persisted because a
    // warning is the only signal for data that is quietly not arriving: every
    // conversion this pipeline ever sent carried three of them, saying the
    // custom variables were malformed, and nothing was looking. An empty array
    // is the healthy state and is what makes the unhealthy one visible.
    fieldWarnings: { type: [String], default: [] },
    // Which code path created this row, for auditing.
    context: { type: String, trim: true, default: "" },
  },
  { strict: true, timestamps: true },
);

// One conversion per lead per action. This is the real idempotency guarantee:
// a double-clicked button or a retried request cannot produce two uploads.
conversionUploadQueueSchema.index({ leadId: 1, conversionKind: 1 }, { unique: true });
// The claim query: due work, oldest first.
conversionUploadQueueSchema.index({ status: 1, nextAttemptAt: 1 });

export default mongoose.models.ConversionUploadQueue ||
  mongoose.model("ConversionUploadQueue", conversionUploadQueueSchema);
