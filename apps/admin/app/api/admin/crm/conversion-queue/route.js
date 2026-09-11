import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import ConversionUploadQueue, {
  CONVERSION_QUEUE_STATUS,
} from "@/models/ConversionUploadQueue";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm } from "@/config/user-access";
import { normalizeText } from "@/utils/adminCrm";

export const dynamic = "force-dynamic";

/**
 * Read-only listing for the Google Conversions page.
 *
 * This route NEVER writes. It does not enqueue, drain, retry or settle
 * anything - the drain endpoint owns all of that. Adding a write here would
 * put a second author on the queue's state machine, which is exactly how the
 * skip/failure columns got overwritten the first time round.
 */

/**
 * Must stay in step with CONVERSION_KIND in utils/googleAdsConversion.js. A
 * kind missing from this list is silently unfilterable: buildQueueMatch drops
 * the unknown value and the route then answers "all types" instead of the one
 * that was asked for. whatsapp_mapped was missing here and its rows showed in
 * the table with no way to select them.
 */
const CONVERSION_KINDS = ["potential_lead", "sales_qualified", "whatsapp_mapped"];
const CLIENT_TYPES = ["individual", "corporate", "not_specified"];

/**
 * Multi-value filters arrive as a comma separated list. Unknown values are
 * dropped rather than passed to Mongo, and an all-unknown list is treated as
 * "no filter" - the same thing an empty param already meant.
 */
function parseEnumList(value, allowed) {
  return [
    ...new Set(
      normalizeText(value)
        .split(",")
        .map((item) => normalizeText(item).toLowerCase())
        .filter((item) => allowed.includes(item)),
    ),
  ];
}

/**
 * Same priority the uploader uses (googleAdsConversion.js pickClickId). It
 * matters: 22 of the current leads carry BOTH a gclid and a gbraid, and the
 * conversion was uploaded under whichever this order picks. Showing the other
 * one would misreport what Google actually received.
 */
const CLICK_ID_PRIORITY = ["gclid", "gbraid", "wbraid"];

const SORTABLE_FIELDS = {
  conversionAt: "conversionAt",
  createdAt: "createdAt",
  sentAt: "sentAt",
  value: "value",
  status: "status",
  conversionKind: "conversionKind",
  attemptCount: "attemptCount",
};

function parsePositiveInt(value, fallback, min, max) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, parsed));
}

/** Inclusive of the whole end day - a date-only "to" must not exclude that day. */
function parseDateBoundary(value, endOfDay = false) {
  const text = normalizeText(value);
  if (!text) {
    return null;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(text)) {
    parsed.setHours(23, 59, 59, 999);
  }
  return parsed;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Filters that apply to the queue row itself, so they can run before the
 * $lookup and keep the join off rows that are already excluded.
 */
function buildQueueMatch(searchParams) {
  const match = {};

  const status = normalizeText(searchParams.get("status")).toLowerCase();
  if (status && CONVERSION_QUEUE_STATUS.includes(status)) {
    match.status = status;
  }

  const kinds = parseEnumList(searchParams.get("conversionKind"), CONVERSION_KINDS);
  if (kinds.length === 1) {
    match.conversionKind = kinds[0];
  } else if (kinds.length > 1) {
    match.conversionKind = { $in: kinds };
  }

  const clientType = normalizeText(searchParams.get("clientType")).toLowerCase();
  if (clientType && CLIENT_TYPES.includes(clientType)) {
    match.clientType = clientType;
  }

  const from = parseDateBoundary(searchParams.get("dateFrom"));
  const to = parseDateBoundary(searchParams.get("dateTo"), true);
  if (from || to) {
    match.conversionAt = {};
    if (from) match.conversionAt.$gte = from;
    if (to) match.conversionAt.$lte = to;
  }

  return match;
}

/**
 * The click id is deliberately NOT stored on the queue row - it is resolved at
 * upload time from the lead. So it is joined here rather than duplicated into
 * the schema. Verified against every current row: 0 cases where the id exists
 * only on a VisitorEvent and would make this join answer "none" wrongly.
 */
function buildClickIdStage() {
  return {
    $addFields: {
      clickIdType: {
        $switch: {
          branches: CLICK_ID_PRIORITY.map((key) => ({
            case: { $gt: [{ $strLenCP: { $ifNull: [`$lead.${key}`, ""] } }, 0] },
            then: key,
          })),
          default: "",
        },
      },
      clickIdValue: {
        $switch: {
          branches: CLICK_ID_PRIORITY.map((key) => ({
            case: { $gt: [{ $strLenCP: { $ifNull: [`$lead.${key}`, ""] } }, 0] },
            then: `$lead.${key}`,
          })),
          default: "",
        },
      },
    },
  };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to access conversion uploads." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();

    const searchParams = request.nextUrl.searchParams;
    const page = parsePositiveInt(searchParams.get("page"), 1, 1, 100000);
    const limit = parsePositiveInt(searchParams.get("limit"), 25, 1, 100);
    const skip = (page - 1) * limit;

    const sortKey = SORTABLE_FIELDS[normalizeText(searchParams.get("sortBy"))] || "conversionAt";
    const sortDir = normalizeText(searchParams.get("sortDir")).toLowerCase() === "asc" ? 1 : -1;

    const queueMatch = buildQueueMatch(searchParams);
    const search = normalizeText(searchParams.get("search"));
    const clickIdType = normalizeText(searchParams.get("clickIdType")).toLowerCase();

    const pipeline = [
      { $match: queueMatch },
      {
        $lookup: {
          from: "crmleads",
          localField: "leadId",
          foreignField: "_id",
          as: "lead",
          pipeline: [
            {
              $project: {
                name: 1, mobile: 1, gclid: 1, gbraid: 1, wbraid: 1,
                leadStatus: 1, source: 1,
              },
            },
          ],
        },
      },
      { $unwind: { path: "$lead", preserveNullAndEmptyArrays: true } },
      buildClickIdStage(),
    ];

    // Post-join filters. Both read fields that only exist after the $lookup.
    const postMatch = {};
    if (clickIdType) {
      postMatch.clickIdType = clickIdType === "none" ? "" : clickIdType;
    }
    if (search) {
      const rx = new RegExp(escapeRegExp(search), "i");
      postMatch.$or = [{ "lead.name": rx }, { "lead.mobile": rx }];
    }
    if (Object.keys(postMatch).length > 0) {
      pipeline.push({ $match: postMatch });
    }

    // Summary is computed over the SAME filtered set as the table, minus
    // pagination, so the cards can never disagree with the rows below them.
    const [result] = await ConversionUploadQueue.aggregate([
      ...pipeline,
      {
        $facet: {
          rows: [
            { $sort: { [sortKey]: sortDir, _id: -1 } },
            { $skip: skip },
            { $limit: limit },
            {
              $project: {
                _id: 1, leadId: 1, conversionKind: 1, actionId: 1,
                value: 1, currency: 1, conversionAt: 1,
                clientType: 1, leadSource: 1, city: 1,
                status: 1, attemptCount: 1, lastError: 1,
                sentAt: 1, requestId: 1, context: 1, createdAt: 1,
                clickIdType: 1, clickIdValue: 1,
                leadName: "$lead.name",
                leadMobile: "$lead.mobile",
                leadStatus: "$lead.leadStatus",
              },
            },
          ],
          totalCount: [{ $count: "count" }],
          statusCounts: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
          // Only 'sent' rows represent money that actually reached Google.
          sentValue: [
            { $match: { status: "sent" } },
            { $group: { _id: null, total: { $sum: "$value" } } },
          ],
        },
      },
    ]).allowDiskUse(false);

    const totalCount = result?.totalCount?.[0]?.count || 0;
    const totalPages = totalCount > 0 ? Math.ceil(totalCount / limit) : 1;

    const byStatus = (result?.statusCounts || []).reduce((accumulator, item) => {
      accumulator[item._id] = item.count;
      return accumulator;
    }, {});

    return NextResponse.json(
      {
        success: true,
        rows: (result?.rows || []).map((row) => ({
          id: String(row._id),
          leadId: row.leadId ? String(row.leadId) : "",
          leadName: normalizeText(row.leadName),
          leadMobile: normalizeText(row.leadMobile),
          leadStatus: normalizeText(row.leadStatus),
          conversionKind: normalizeText(row.conversionKind),
          actionId: normalizeText(row.actionId),
          value: Number(row.value) || 0,
          currency: normalizeText(row.currency) || "INR",
          conversionAt: row.conversionAt || null,
          clientType: normalizeText(row.clientType) || "not_specified",
          leadSource: normalizeText(row.leadSource),
          city: normalizeText(row.city),
          status: normalizeText(row.status),
          attemptCount: Number(row.attemptCount) || 0,
          lastError: normalizeText(row.lastError),
          sentAt: row.sentAt || null,
          requestId: normalizeText(row.requestId),
          context: normalizeText(row.context),
          enqueuedAt: row.createdAt || null,
          clickIdType: normalizeText(row.clickIdType),
          clickIdValue: normalizeText(row.clickIdValue),
        })),
        summary: {
          total: totalCount,
          sent: byStatus.sent || 0,
          pending: byStatus.pending || 0,
          failed: byStatus.failed || 0,
          permanentFailed: byStatus.permanent_failed || 0,
          skipped: byStatus.skipped || 0,
          sentValue: result?.sentValue?.[0]?.total || 0,
        },
        pagination: { page, limit, totalCount, totalPages },
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("[conversion-queue-list] failed:", error?.message || error);
    return NextResponse.json(
      { success: false, message: "Failed to load conversion uploads." },
      { status: 500 },
    );
  }
}
