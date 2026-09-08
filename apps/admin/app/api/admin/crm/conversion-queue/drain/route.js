import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm } from "@/config/user-access";
import { normalizeText } from "@/utils/adminCrm";
import { uploadQueuedConversion } from "@/utils/googleAdsConversion";
import {
  claimDueConversions,
  getConversionQueueStats,
  markConversionFailed,
  markConversionSent,
  markConversionSkipped,
} from "@/utils/conversionQueue";

export const dynamic = "force-dynamic";

/**
 * Drains the offline conversion queue.
 *
 * This lives in the admin app because that is where the Google Ads credentials
 * are. The public frontend has none and must never be given any - it writes
 * queue rows and this endpoint uploads them.
 *
 * It is a route rather than a standalone worker because googleAdsConversion.js
 * is ESM with "@/" aliases and cannot be required from a .cjs worker. The only
 * alternatives were duplicating the upload logic - the exact drift that has
 * already produced five production bugs in this repo - or an alias loader.
 *
 * Two ways in:
 *   - cron, with the CONVERSION_QUEUE_DRAIN_TOKEN bearer token
 *   - a signed-in CRM admin, for a manual re-drive
 */
const MAX_BATCH = 50;

function isAuthorizedByToken(request) {
  const expected = normalizeText(process.env.CONVERSION_QUEUE_DRAIN_TOKEN);
  if (!expected) {
    return false;
  }
  const header = normalizeText(request.headers.get("authorization"));
  const provided = header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : normalizeText(request.headers.get("x-drain-token"));

  // Length-independent comparison is unnecessary here (the token is not
  // user-supplied per-account), but a constant-time-ish check costs nothing.
  if (!provided || provided.length !== expected.length) {
    return false;
  }
  let mismatch = 0;
  for (let index = 0; index < expected.length; index += 1) {
    mismatch |= expected.charCodeAt(index) ^ provided.charCodeAt(index);
  }
  return mismatch === 0;
}

async function authorize(request) {
  if (isAuthorizedByToken(request)) {
    return { ok: true, actor: "cron" };
  }
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return { ok: false, response: auth.error };
  }
  if (!canAccessCrm(auth?.admin?.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, message: "You do not have permission to drain the conversion queue." },
        { status: 403 },
      ),
    };
  }
  return { ok: true, actor: normalizeText(auth?.admin?.id) || "admin" };
}

export async function POST(request) {
  const authorized = await authorize(request);
  if (!authorized.ok) {
    return authorized.response;
  }

  try {
    const body = await request.json().catch(() => ({}));
    const requestedLimit = Number(body?.limit);
    const limit = Number.isFinite(requestedLimit)
      ? Math.max(1, Math.min(MAX_BATCH, requestedLimit))
      : MAX_BATCH;

    const rows = await claimDueConversions(limit);
    const summary = { claimed: rows.length, sent: 0, skipped: 0, failed: 0, permanentFailed: 0 };
    const details = [];

    for (const row of rows) {
      // One bad row must never abort the batch - the rest are still due.
      let result;
      try {
        result = await uploadQueuedConversion(row);
      } catch (error) {
        result = { success: false, error: error?.message || "unknown_error" };
      }

      if (result?.success) {
        await markConversionSent(row._id, {
          requestId: result.requestId || "",
          fieldWarnings: result.fieldWarnings || [],
        });
        if (result.fieldWarnings?.length) {
          console.warn(
            `[conversion-queue] sent WITH WARNINGS lead=${row.leadId} kind=${row.conversionKind}: ` +
              result.fieldWarnings.join(" | "),
          );
        }
        summary.sent += 1;
        details.push({ leadId: String(row.leadId), kind: row.conversionKind, outcome: "sent" });
        continue;
      }

      if (result?.skipped) {
        // A skip is a decision, not a transient fault: "no click id" will not
        // become true on a retry. Park it with the reason kept.
        await markConversionSkipped(row._id, result.reason || "skipped");
        summary.skipped += 1;
        details.push({
          leadId: String(row.leadId),
          kind: row.conversionKind,
          outcome: "skipped",
          reason: result.reason || "",
        });
        continue;
      }

      const failure = await markConversionFailed(row._id, {
        error: result?.error || `api_error_${result?.status || "unknown"}`,
        attemptCount: Number(row.attemptCount) || 1,
      });
      if (failure.permanent) {
        summary.permanentFailed += 1;
      } else {
        summary.failed += 1;
      }
      details.push({
        leadId: String(row.leadId),
        kind: row.conversionKind,
        outcome: failure.permanent ? "permanent_failed" : "failed",
        reason: result?.error || "",
      });
    }

    const stats = await getConversionQueueStats();
    if (summary.permanentFailed > 0) {
      console.error(
        `[conversion-queue] ${summary.permanentFailed} conversion(s) permanently failed and will not retry. Investigate.`,
      );
    }
    console.info(
      `[conversion-queue] drain by=${authorized.actor} claimed=${summary.claimed} sent=${summary.sent} skipped=${summary.skipped} failed=${summary.failed} permanent=${summary.permanentFailed}`,
    );

    return NextResponse.json({ success: true, summary, details, queue: stats }, { status: 200 });
  } catch (error) {
    console.error("[conversion-queue] drain failed:", error?.message || error);
    return NextResponse.json(
      { success: false, message: "Failed to drain conversion queue." },
      { status: 500 },
    );
  }
}

/** Read-only queue health, for the monitor and for eyeballing after a deploy. */
export async function GET(request) {
  const authorized = await authorize(request);
  if (!authorized.ok) {
    return authorized.response;
  }
  const stats = await getConversionQueueStats();
  return NextResponse.json({ success: true, queue: stats }, { status: 200 });
}
