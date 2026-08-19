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
import {
  buildLeadAnalyticsStages,
  percent as toPercent,
  QUALIFIED_SUM,
  withRealLeads,
} from "@/utils/crmAnalytics";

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

    // Unmapped WhatsApp clicks are assigned to an agent but cannot be worked,
    // and they land very unevenly across the team, so counting them here would
    // rank agents by clicks received rather than leads handled.
    const leadDateMatch = withRealLeads({ createdAt: { $gte: fromDate, $lte: toDate } });

    const [salesRows, sourceRows] = await Promise.all([
      // The qualified/contacted definitions live in crmAnalytics so this report
      // and the CRM performance report can never drift apart on what a sale is.
      CrmLead.aggregate([
        { $match: leadDateMatch },
        ...buildLeadAnalyticsStages(),
        {
          $group: {
            _id: "$assignedUserName",
            leadsAssigned: { $sum: 1 },
            leadsContacted: { $sum: { $cond: ["$isContactedLead", 1, 0] } },
            salesQualified: QUALIFIED_SUM,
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
