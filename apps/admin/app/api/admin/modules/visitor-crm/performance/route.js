import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import GoogleAdsCampaign from "@/models/GoogleAdsCampaign";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm, canManageCrmAssignments } from "@/config/user-access";
import {
  escapeRegex,
  getRangeStart,
  normalizeDateRangeFromParams,
  normalizeText,
  toEndOfDay,
} from "@/utils/adminCrm";
import {
  buildCampaignResolver,
  buildLeadAnalyticsStages,
  foldRows,
  humanizeKey,
  percent,
  QUALIFIED_SUM,
  REVENUE_SUM,
  resolveCityLabel,
  withRealLeads,
} from "@/utils/crmAnalytics";

/**
 * Everything the CRM performance report needs, in one pass over the leads.
 *
 * A $facet rather than a dozen round trips: the order lookup that decides
 * whether a lead really converted is the expensive part of this pipeline, and
 * running it once for every breakdown is the difference between one query and
 * thirteen.
 *
 * Only the low-cardinality reshaping happens in JS - resolving campaign ids to
 * names and folding city spellings together. Both need a lookup table the
 * aggregation cannot see, and both operate on tens of rows, not thousands.
 */

const READ_PREFERENCE = "secondaryPreferred";
const MAX_TABLE_ROWS = 60;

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

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Sorts descending by qualified, then by volume, then alphabetically. */
function byImpact(a, b) {
  return (
    b.qualified - a.qualified ||
    b.leads - a.leads ||
    String(a.name || a.label || "").localeCompare(String(b.name || b.label || ""))
  );
}

function shareOf(rows, field = "count") {
  const total = rows.reduce((sum, row) => sum + toNumber(row[field]), 0);
  return rows.map((row) => ({ ...row, share: percent(row[field], total) }));
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to access CRM analytics." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();

    const params = request.nextUrl.searchParams;
    const range = normalizeText(params.get("range")).toLowerCase() || "30d";
    const explicitRange = normalizeDateRangeFromParams(params);
    const fromDate = explicitRange?.from || getRangeStart(range);
    const toDate = explicitRange?.to || toEndOfDay(new Date());

    const tzOffsetMinutes = toNumber(params.get("tzOffsetMinutes")) || 330;
    const trafficGroup = normalizeText(params.get("trafficGroup")).toLowerCase();
    const campaignFilter = normalizeText(params.get("campaign"));
    const keywordFilter = normalizeText(params.get("keyword"));
    const cityFilter = normalizeText(params.get("city"));
    const statusFilter = normalizeText(params.get("status")).toLowerCase();
    const qualityFilter = normalizeText(params.get("quality")).toLowerCase();
    const sourceFilter = normalizeText(params.get("source")).toLowerCase();
    let salesFilter = normalizeText(params.get("salesUser"));

    // An agent who cannot manage assignments only ever sees their own numbers,
    // and cannot widen the filter to somebody else's.
    const restricted = !auth.admin?.isSuperAdmin && !canManageCrmAssignments(auth.admin?.role);
    if (restricted) {
      salesFilter = normalizeText(auth.admin?.name);
    }

    // Unmapped WhatsApp clicks are excluded from every number on this page.
    // They are reported on their own, below, as the ops queue they are.
    const match = withRealLeads({ createdAt: { $gte: fromDate, $lte: toDate } });
    if (statusFilter) {
      match.leadStatus = statusFilter;
    }
    if (qualityFilter) {
      match.leadQuality = qualityFilter;
    }
    if (sourceFilter) {
      match.source = sourceFilter;
    }
    if (salesFilter) {
      match.assignedUserName = new RegExp(`^${escapeRegex(salesFilter)}$`, "i");
    }
    if (cityFilter) {
      match["location.city"] = new RegExp(escapeRegex(cityFilter), "i");
    }
    if (keywordFilter) {
      match["attribution.utmTerm"] = new RegExp(escapeRegex(keywordFilter), "i");
    }
    if (campaignFilter) {
      const campaignPattern = new RegExp(escapeRegex(campaignFilter), "i");
      match.$or = [
        { "attribution.campaignId": campaignPattern },
        { "attribution.utmCampaign": campaignPattern },
      ];
    }

    // Applied after the computed fields exist, so it can use isPaidLead rather
    // than re-deriving "paid" from raw columns a second time.
    const trafficMatch =
      trafficGroup === "paid"
        ? [{ $match: { isPaidLead: true } }]
        : trafficGroup === "unpaid"
          ? [{ $match: { isPaidLead: false } }]
          : [];

    const dayGroup = {
      $dateToString: {
        format: "%Y-%m-%d",
        date: "$createdAt",
        timezone: `${tzOffsetMinutes >= 0 ? "+" : "-"}${String(
          Math.floor(Math.abs(tzOffsetMinutes) / 60),
        ).padStart(2, "0")}:${String(Math.abs(tzOffsetMinutes) % 60).padStart(2, "0")}`,
      },
    };

    // Counted separately, never mixed into the lead totals. It is a work queue:
    // every one of these is a click carrying ad attribution that no agent has
    // mapped to a customer yet.
    const unmappedClicksQuery = {
      createdAt: { $gte: fromDate, $lte: toDate },
      isProvisional: true,
      provisionalArchivedAt: null,
      ...(salesFilter ? { assignedUserName: match.assignedUserName } : {}),
    };

    const [facets, campaignDocs, unmappedClicks] = await Promise.all([
      CrmLead.aggregate([
        { $match: match },
        ...buildLeadAnalyticsStages(),
        ...trafficMatch,
        {
          $facet: {
            summary: [
              {
                $group: {
                  _id: null,
                  leads: { $sum: 1 },
                  qualified: QUALIFIED_SUM,
                  revenue: REVENUE_SUM,
                  contacted: { $sum: { $cond: ["$isContactedLead", 1, 0] } },
                  lost: { $sum: { $cond: ["$isLostLead", 1, 0] } },
                  paidLeads: { $sum: { $cond: ["$isPaidLead", 1, 0] } },
                  paidQualified: {
                    $sum: { $cond: [{ $and: ["$isPaidLead", "$isQualifiedLead"] }, 1, 0] },
                  },
                  paidRevenue: {
                    $sum: {
                      $cond: [
                        { $and: ["$isPaidLead", "$isQualifiedLead"] },
                        { $ifNull: ["$conversion.orderValue", 0] },
                        0,
                      ],
                    },
                  },
                  hot: {
                    $sum: { $cond: [{ $eq: ["$normalizedLeadQuality", "hot"] }, 1, 0] },
                  },
                },
              },
            ],
            trend: [
              {
                $group: {
                  _id: dayGroup,
                  leads: { $sum: 1 },
                  qualified: QUALIFIED_SUM,
                  paid: { $sum: { $cond: ["$isPaidLead", 1, 0] } },
                  revenue: REVENUE_SUM,
                },
              },
              { $sort: { _id: 1 } },
            ],
            statusTotals: [
              {
                $group: {
                  _id: "$normalizedLeadStatus",
                  count: { $sum: 1 },
                  qualified: QUALIFIED_SUM,
                },
              },
              { $sort: { count: -1 } },
            ],
            qualityTotals: [
              { $group: { _id: "$normalizedLeadQuality", count: { $sum: 1 }, qualified: QUALIFIED_SUM } },
              { $sort: { count: -1 } },
            ],
            lostReasons: [
              { $unwind: "$lostReasons" },
              { $group: { _id: { $toLower: "$lostReasons" }, count: { $sum: 1 } } },
              { $sort: { count: -1 } },
              { $limit: 20 },
            ],
            sources: [
              {
                $group: {
                  _id: "$normalizedSource",
                  count: { $sum: 1 },
                  qualified: QUALIFIED_SUM,
                  revenue: REVENUE_SUM,
                },
              },
              { $sort: { count: -1 } },
            ],
            campaignByStatus: [
              {
                $group: {
                  _id: {
                    campaign: "$campaignKey",
                    status: "$normalizedLeadStatus",
                    trafficType: "$trafficTypeKey",
                    isPaid: "$isPaidLead",
                  },
                  count: { $sum: 1 },
                  qualified: QUALIFIED_SUM,
                  revenue: REVENUE_SUM,
                  hot: { $sum: { $cond: [{ $eq: ["$normalizedLeadQuality", "hot"] }, 1, 0] } },
                  contacted: { $sum: { $cond: ["$isContactedLead", 1, 0] } },
                },
              },
            ],
            campaignByQuality: [
              {
                $group: {
                  _id: { campaign: "$campaignKey", quality: "$normalizedLeadQuality", isPaid: "$isPaidLead" },
                  count: { $sum: 1 },
                },
              },
            ],
            keywords: [
              { $match: { keywordKey: { $ne: "" } } },
              {
                $group: {
                  _id: { keyword: "$keywordKey", campaign: "$campaignKey" },
                  leads: { $sum: 1 },
                  qualified: QUALIFIED_SUM,
                  revenue: REVENUE_SUM,
                  hot: { $sum: { $cond: [{ $eq: ["$normalizedLeadQuality", "hot"] }, 1, 0] } },
                  lost: { $sum: { $cond: ["$isLostLead", 1, 0] } },
                },
              },
              { $sort: { leads: -1 } },
              { $limit: 400 },
            ],
            salesByStatus: [
              {
                $group: {
                  _id: { agent: "$assignedUserName", status: "$normalizedLeadStatus" },
                  count: { $sum: 1 },
                  qualified: QUALIFIED_SUM,
                  revenue: REVENUE_SUM,
                  contacted: { $sum: { $cond: ["$isContactedLead", 1, 0] } },
                },
              },
            ],
            salesByQuality: [
              {
                $group: {
                  _id: { agent: "$assignedUserName", quality: "$normalizedLeadQuality" },
                  count: { $sum: 1 },
                },
              },
            ],
            locations: [
              {
                $group: {
                  _id: "$cityKey",
                  leads: { $sum: 1 },
                  qualified: QUALIFIED_SUM,
                  revenue: REVENUE_SUM,
                  paid: { $sum: { $cond: ["$isPaidLead", 1, 0] } },
                },
              },
              { $sort: { leads: -1 } },
              { $limit: 300 },
            ],
            filterValues: [
              {
                $group: {
                  _id: null,
                  campaignIds: { $addToSet: "$attribution.campaignId" },
                  campaignNames: { $addToSet: "$attribution.utmCampaign" },
                  keywords: { $addToSet: "$attribution.utmTerm" },
                  cities: { $addToSet: "$location.city" },
                  agents: { $addToSet: "$assignedUserName" },
                  statuses: { $addToSet: "$normalizedLeadStatus" },
                  qualities: { $addToSet: "$normalizedLeadQuality" },
                  sources: { $addToSet: "$normalizedSource" },
                },
              },
            ],
          },
        },
      ])
        .read(READ_PREFERENCE)
        .option({ maxTimeMS: 25000 }),
      GoogleAdsCampaign.find({})
        .select({ campaignId: 1, campaignName: 1, advertisingChannelType: 1, status: 1 })
        .lean(),
      CrmLead.countDocuments(unmappedClicksQuery),
    ]);

    const facet = facets?.[0] || {};
    const resolveCampaign = buildCampaignResolver(campaignDocs);

    const summaryRow = facet.summary?.[0] || {};
    const leads = toNumber(summaryRow.leads);
    const qualified = toNumber(summaryRow.qualified);
    const paidLeads = toNumber(summaryRow.paidLeads);
    const paidQualified = toNumber(summaryRow.paidQualified);
    const unpaidLeads = leads - paidLeads;
    const unpaidQualified = qualified - paidQualified;
    const revenue = toNumber(summaryRow.revenue);

    const summary = {
      leads,
      qualified,
      qualifiedRate: percent(qualified, leads),
      lost: toNumber(summaryRow.lost),
      lostRate: percent(toNumber(summaryRow.lost), leads),
      contacted: toNumber(summaryRow.contacted),
      contactedRate: percent(toNumber(summaryRow.contacted), leads),
      hot: toNumber(summaryRow.hot),
      revenue,
      avgOrderValue: qualified ? Math.round(revenue / qualified) : 0,
      paidLeads,
      paidQualified,
      paidQualifiedRate: percent(paidQualified, paidLeads),
      paidRevenue: toNumber(summaryRow.paidRevenue),
      unpaidLeads,
      unpaidQualified,
      unpaidQualifiedRate: percent(unpaidQualified, unpaidLeads),
      unpaidRevenue: revenue - toNumber(summaryRow.paidRevenue),
      // Not part of any rate above - see REAL_LEAD_MATCH.
      unmappedClicks: toNumber(unmappedClicks),
    };

    const trend = (facet.trend || []).map((row) => ({
      date: normalizeText(row._id),
      leads: toNumber(row.leads),
      qualified: toNumber(row.qualified),
      paid: toNumber(row.paid),
      unpaid: toNumber(row.leads) - toNumber(row.paid),
      revenue: toNumber(row.revenue),
    }));

    const statusBreakdown = shareOf(
      (facet.statusTotals || []).map((row) => ({
        key: normalizeText(row._id) || "unspecified",
        label: humanizeKey(row._id),
        count: toNumber(row.count),
      })),
    );

    const qualityBreakdown = shareOf(
      (facet.qualityTotals || []).map((row) => ({
        key: normalizeText(row._id) || "unspecified",
        label: humanizeKey(row._id),
        count: toNumber(row.count),
        qualified: toNumber(row.qualified),
      })),
    );

    const lostReasons = shareOf(
      (facet.lostReasons || []).map((row) => ({
        key: normalizeText(row._id),
        label: humanizeKey(row._id),
        count: toNumber(row.count),
      })),
    );

    const sources = shareOf(
      (facet.sources || []).map((row) => ({
        key: normalizeText(row._id) || "unknown",
        label: humanizeKey(row._id),
        count: toNumber(row.count),
        qualified: toNumber(row.qualified),
        revenue: toNumber(row.revenue),
      })),
    );

    // ---------------------------------------------------------------- campaigns
    const campaignQualityByKey = new Map();
    (facet.campaignByQuality || []).forEach((row) => {
      const resolved = resolveCampaign(row._id?.campaign, { isPaid: Boolean(row._id?.isPaid) });
      const bucket = campaignQualityByKey.get(resolved.key) || {};
      const qualityKey = normalizeText(row._id?.quality) || "unspecified";
      bucket[qualityKey] = (bucket[qualityKey] || 0) + toNumber(row.count);
      campaignQualityByKey.set(resolved.key, bucket);
    });

    const campaignRaw = (facet.campaignByStatus || []).map((row) => {
      const resolved = resolveCampaign(row._id?.campaign, {
        isPaid: Boolean(row._id?.isPaid),
        trafficType: row._id?.trafficType,
      });
      return {
        key: resolved.key,
        name: resolved.name,
        channelType: resolved.channelType,
        campaignStatus: resolved.campaignStatus,
        isTracked: resolved.isTracked,
        isPaid: Boolean(row._id?.isPaid),
        statusKey: normalizeText(row._id?.status) || "unspecified",
        leads: toNumber(row.count),
        qualified: toNumber(row.qualified),
        revenue: toNumber(row.revenue),
        hot: toNumber(row.hot),
        contacted: toNumber(row.contacted),
      };
    });

    const campaignMap = new Map();
    campaignRaw.forEach((row) => {
      const existing = campaignMap.get(row.key) || {
        key: row.key,
        name: row.name,
        channelType: row.channelType,
        campaignStatus: row.campaignStatus,
        isTracked: row.isTracked,
        isPaid: row.isPaid,
        leads: 0,
        qualified: 0,
        revenue: 0,
        hot: 0,
        contacted: 0,
        statuses: {},
      };
      existing.leads += row.leads;
      existing.qualified += row.qualified;
      existing.revenue += row.revenue;
      existing.hot += row.hot;
      existing.contacted += row.contacted;
      existing.statuses[row.statusKey] = (existing.statuses[row.statusKey] || 0) + row.leads;
      // One paid landing is enough to call the campaign paid.
      existing.isPaid = existing.isPaid || row.isPaid;
      campaignMap.set(row.key, existing);
    });

    const campaigns = [...campaignMap.values()]
      .map((row) => ({
        ...row,
        qualities: campaignQualityByKey.get(row.key) || {},
        qualifiedRate: percent(row.qualified, row.leads),
        contactedRate: percent(row.contacted, row.leads),
        costPerLeadKnown: false,
      }))
      .sort(byImpact)
      .slice(0, MAX_TABLE_ROWS);

    // ---------------------------------------------------------------- keywords
    const keywords = foldRows(
      (facet.keywords || []).map((row) => {
        const resolved = resolveCampaign(row._id?.campaign, { isPaid: true });
        return {
          keyword: normalizeText(row._id?.keyword),
          campaignName: resolved.name,
          leads: toNumber(row.leads),
          qualified: toNumber(row.qualified),
          revenue: toNumber(row.revenue),
          hot: toNumber(row.hot),
          lost: toNumber(row.lost),
        };
      }),
      (row) => `${row.keyword}::${row.campaignName}`,
    )
      .map((row) => ({ ...row, qualifiedRate: percent(row.qualified, row.leads) }))
      .sort((a, b) => b.qualified - a.qualified || b.leads - a.leads)
      .slice(0, MAX_TABLE_ROWS);

    // -------------------------------------------------------------- sales team
    const salesQualityByAgent = new Map();
    (facet.salesByQuality || []).forEach((row) => {
      const agent = normalizeText(row._id?.agent) || "Unassigned";
      const bucket = salesQualityByAgent.get(agent) || {};
      const qualityKey = normalizeText(row._id?.quality) || "unspecified";
      bucket[qualityKey] = (bucket[qualityKey] || 0) + toNumber(row.count);
      salesQualityByAgent.set(agent, bucket);
    });

    const salesMap = new Map();
    (facet.salesByStatus || []).forEach((row) => {
      const agent = normalizeText(row._id?.agent) || "Unassigned";
      const existing = salesMap.get(agent) || {
        name: agent,
        leads: 0,
        qualified: 0,
        revenue: 0,
        contacted: 0,
        statuses: {},
      };
      const statusKey = normalizeText(row._id?.status) || "unspecified";
      existing.leads += toNumber(row.count);
      existing.qualified += toNumber(row.qualified);
      existing.revenue += toNumber(row.revenue);
      existing.contacted += toNumber(row.contacted);
      existing.statuses[statusKey] = (existing.statuses[statusKey] || 0) + toNumber(row.count);
      salesMap.set(agent, existing);
    });

    const salesTeam = [...salesMap.values()]
      .map((row) => ({
        ...row,
        qualities: salesQualityByAgent.get(row.name) || {},
        qualifiedRate: percent(row.qualified, row.leads),
        contactedRate: percent(row.contacted, row.leads),
        avgOrderValue: row.qualified ? Math.round(row.revenue / row.qualified) : 0,
      }))
      .sort(byImpact);

    // -------------------------------------------------------------- locations
    const locations = foldRows(
      (facet.locations || []).map((row) => ({
        city: resolveCityLabel(row._id),
        leads: toNumber(row.leads),
        qualified: toNumber(row.qualified),
        revenue: toNumber(row.revenue),
        paid: toNumber(row.paid),
      })),
      (row) => row.city,
    )
      .map((row) => ({ ...row, qualifiedRate: percent(row.qualified, row.leads) }))
      .sort((a, b) => b.qualified - a.qualified || b.leads - a.leads)
      .slice(0, MAX_TABLE_ROWS);

    // ---------------------------------------------------------- filter options
    const filterRow = facet.filterValues?.[0] || {};
    const uniqueSorted = (values = []) =>
      [...new Set(values.map(normalizeText).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "en", { sensitivity: "base" }),
      );

    const campaignOptions = uniqueSorted([
      ...(filterRow.campaignIds || []),
      ...(filterRow.campaignNames || []),
    ]).map((value) => ({ value, label: resolveCampaign(value, { isPaid: true }).name }));

    return NextResponse.json({
      success: true,
      range: { from: fromDate.toISOString(), to: toDate.toISOString(), key: range },
      restrictedToSelf: restricted,
      summary,
      trend,
      statusBreakdown,
      qualityBreakdown,
      lostReasons,
      sources,
      campaigns,
      keywords,
      salesTeam,
      locations,
      filterOptions: {
        campaigns: campaignOptions,
        keywords: uniqueSorted(filterRow.keywords),
        cities: uniqueSorted(filterRow.cities),
        salesUsers: uniqueSorted(filterRow.agents),
        statuses: uniqueSorted(filterRow.statuses).map((value) => ({
          value,
          label: humanizeKey(value),
        })),
        qualities: uniqueSorted(filterRow.qualities).map((value) => ({
          value,
          label: humanizeKey(value),
        })),
        sources: uniqueSorted(filterRow.sources).map((value) => ({
          value,
          label: humanizeKey(value),
        })),
      },
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to load CRM performance analytics.");
  }
}
