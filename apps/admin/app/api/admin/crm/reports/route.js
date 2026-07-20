import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm } from "@/config/user-access";
import {
  getRangeStart,
  normalizeDateRangeFromParams,
  normalizeText,
  toEndOfDay,
} from "@/utils/adminCrm";

function toPercent(value, total) {
  if (!Number(total)) {
    return 0;
  }
  return Number(((Number(value) / Number(total)) * 100).toFixed(1));
}

function handleDatabaseError(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to access CRM reports." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();

    const searchParams = request.nextUrl.searchParams;
    const range = normalizeText(searchParams.get("range")).toLowerCase() || "30d";
    const explicitRange = normalizeDateRangeFromParams(searchParams);

    const fromDate = explicitRange?.from || getRangeStart(range);
    const toDate = explicitRange?.to || toEndOfDay(new Date());

    const leadDateMatch = { createdAt: { $gte: fromDate, $lte: toDate } };

    const [salesRows, sourceRows] = await Promise.all([
      CrmLead.aggregate([
        { $match: leadDateMatch },
        {
          $addFields: {
            normalizedSource: { $toLower: { $ifNull: ["$source", ""] } },
            normalizedLeadStatus: { $toLower: { $ifNull: ["$leadStatus", ""] } },
            normalizedConversionType: {
              $toLower: { $ifNull: ["$conversion.conversionType", ""] },
            },
            sourceRefOrderId: {
              $cond: [
                {
                  $regexMatch: {
                    input: { $ifNull: ["$sourceRefId", ""] },
                    regex: /^[a-fA-F0-9]{24}$/,
                  },
                },
                { $toObjectId: "$sourceRefId" },
                null,
              ],
            },
          },
        },
        {
          $lookup: {
            from: "orders",
            let: {
              conversionOrderId: "$conversion.orderId",
              sourceOrderId: "$sourceRefOrderId",
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $or: [
                      { $eq: ["$_id", "$$conversionOrderId"] },
                      { $eq: ["$_id", "$$sourceOrderId"] },
                    ],
                  },
                },
              },
              { $project: { _id: 1, orderStatus: 1 } },
              { $limit: 1 },
            ],
            as: "linkedOrderDocs",
          },
        },
        {
          $addFields: {
            linkedOrderStatus: {
              $toLower: {
                $ifNull: [{ $first: "$linkedOrderDocs.orderStatus" }, ""],
              },
            },
            isOrderRelatedLead: {
              $or: [
                { $eq: ["$normalizedSource", "order"] },
                { $eq: ["$normalizedConversionType", "order"] },
              ],
            },
            isSalesQualifiedStatus: {
              $or: [
                { $eq: ["$normalizedLeadStatus", "sales_qualified"] },
                { $eq: ["$normalizedLeadStatus", "converted"] },
              ],
            },
          },
        },
        {
          $group: {
            _id: "$assignedUserName",
            leadsAssigned: { $sum: 1 },
            leadsContacted: {
              $sum: {
                $cond: [
                  {
                    $in: [
                      "$normalizedLeadStatus",
                      [
                        "contacted",
                        "interested",
                        "follow_up",
                        "negotiation",
                        "sales_qualified",
                        "converted",
                        "not_interested",
                        "lost",
                      ],
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            salesQualified: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      {
                        $and: [
                          { $eq: ["$isOrderRelatedLead", true] },
                          { $ne: ["$linkedOrderStatus", ""] },
                          { $ne: ["$linkedOrderStatus", "pending"] },
                          { $ne: ["$linkedOrderStatus", "cancelled"] },
                        ],
                      },
                      {
                        $and: [
                          { $eq: ["$isOrderRelatedLead", false] },
                          { $eq: ["$isSalesQualifiedStatus", true] },
                        ],
                      },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
        { $sort: { leadsAssigned: -1 } },
      ]),
      CrmLead.aggregate([
        { $match: leadDateMatch },
        { $group: { _id: "$source", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
    ]);

    const salesPerformance = salesRows.map((item) => {
      const leadsAssigned = Number(item?.leadsAssigned) || 0;
      const leadsContacted = Number(item?.leadsContacted) || 0;
      const salesQualified = Number(item?.salesQualified) || 0;
      return {
        salesPerson: normalizeText(item?._id) || "Unassigned",
        leadsAssigned,
        leadsContacted,
        salesQualified,
        conversionRate: toPercent(salesQualified, leadsAssigned || 1),
      };
    });

    const totalLeads = sourceRows.reduce((sum, row) => sum + (Number(row?.count) || 0), 0);
    const leadSourceDistribution = sourceRows.map((item) => ({
      source: normalizeText(item?._id) || "unknown",
      count: Number(item?.count) || 0,
      percentage: toPercent(Number(item?.count) || 0, totalLeads || 1),
    }));

    return NextResponse.json(
      {
        success: true,
        range: {
          from: fromDate.toISOString(),
          to: toDate.toISOString(),
        },
        salesPerformance,
        leadSourceDistribution,
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load CRM reports.");
  }
}
