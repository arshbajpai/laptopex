import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import VisitorEvent from "@/models/VisitorEvent";
import GoogleAdsCampaign from "@/models/GoogleAdsCampaign";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm } from "@/config/user-access";
import {
  getRangeStart,
  normalizeDateRangeFromParams,
  normalizeText,
  toEndOfDay,
} from "@/utils/adminCrm";
import { buildCampaignResolver, percent } from "@/utils/crmAnalytics";

/**
 * What the lead-level report cannot answer: who came back, and what they saw
 * before they converted.
 *
 * The performance report is last-touch by construction - it groups CrmLead
 * rows, and a lead carries exactly one campaign, the one that was on the URL
 * when the lead was created. That is the right shape for "which campaign
 * produced this lead" and the wrong shape for "which campaigns produced this
 * customer". Two thirds of sales come from people who visited more than once,
 * and the report credits only their last click.
 *
 * This endpoint reconstructs the journey instead, from visitorevents keyed by
 * rfid. It lives apart from the performance route on purpose: it scans a much
 * larger collection, and the main report must not get slower because this tab
 * exists. The UI only calls it when one of its tabs is opened.
 *
 * rfid is a first-party id per browser, so the same person on a phone and a
 * laptop is two visitors here. Every repeat number below is therefore a floor,
 * not a ceiling.
 */

const READ_PREFERENCE = "secondaryPreferred";
const MAX_ROWS = 60;
const MAX_JOURNEY_SAMPLES = 25;
// Past this, a "journey" is a bot or a staff browser, not a customer.
const MAX_SANE_CAMPAIGN_HOPS = 40;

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

/** Campaign id out of the stored attribution, falling back to the raw URL. */
const CAMPAIGN_EXPR = {
  $let: {
    vars: {
      stored: { $trim: { input: { $ifNull: ["$attribution.gadCampaignId", ""] } } },
    },
    in: {
      $cond: [
        { $ne: ["$$stored", ""] },
        "$$stored",
        { $trim: { input: { $ifNull: ["$attribution.campaignId", ""] } } },
      ],
    },
  },
};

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

    const eventMatch = { createdAt: { $gte: fromDate, $lte: toDate }, rfid: { $nin: ["", null] } };

    const [leadDocs, facets, campaignDocs] = await Promise.all([
      // Small and bounded: every real lead in the window that carries an rfid.
      // A visitor who converts after the window closes is not counted, which is
      // the same boundary every other number on this page uses.
      CrmLead.find({
        createdAt: { $gte: fromDate, $lte: toDate },
        rfid: { $nin: ["", null] },
        isProvisional: { $ne: true },
      })
        .select({ rfid: 1, leadStatus: 1 })
        .read(READ_PREFERENCE)
        .lean(),

      VisitorEvent.aggregate([
        { $match: eventMatch },
        {
          $project: {
            rfid: 1,
            sessionId: 1,
            createdAt: 1,
            eventType: 1,
            campaign: CAMPAIGN_EXPR,
            keyword: { $toLower: { $trim: { input: { $ifNull: ["$attribution.utmTerm", ""] } } } },
            landing: {
              $arrayElemAt: [{ $split: [{ $ifNull: ["$pagePath", ""] }, "?"] }, 0],
            },
            isPaid: {
              $or: [
                { $eq: [{ $ifNull: ["$attribution.isPaid", false] }, true] },
                { $ne: [{ $ifNull: ["$attribution.gclid", ""] }, ""] },
              ],
            },
          },
        },
        { $sort: { createdAt: 1 } },
        {
          $facet: {
            // ---- one row per visitor, campaigns in the order they were seen
            visitors: [
              {
                $group: {
                  _id: "$rfid",
                  sessions: { $addToSet: "$sessionId" },
                  campaigns: {
                    $push: { $cond: [{ $ne: ["$campaign", ""] }, "$campaign", "$$REMOVE"] },
                  },
                  whatsapp: {
                    $sum: { $cond: [{ $eq: ["$eventType", "whatsapp_click"] }, 1, 0] },
                  },
                },
              },
              {
                $project: {
                  sessionCount: { $size: "$sessions" },
                  campaigns: 1,
                  whatsapp: 1,
                },
              },
            ],
            // ---- traffic that arrives but may never ask for anything
            byCampaign: [
              { $match: { campaign: { $ne: "" } } },
              { $group: { _id: "$campaign", visitors: { $addToSet: "$rfid" }, events: { $sum: 1 } } },
              { $project: { visitors: 1, events: 1, visitorCount: { $size: "$visitors" } } },
              { $sort: { visitorCount: -1 } },
              { $limit: MAX_ROWS },
            ],
            byKeyword: [
              { $match: { keyword: { $ne: "" } } },
              { $group: { _id: "$keyword", visitors: { $addToSet: "$rfid" }, events: { $sum: 1 } } },
              { $project: { visitors: 1, events: 1, visitorCount: { $size: "$visitors" } } },
              { $sort: { visitorCount: -1 } },
              { $limit: MAX_ROWS },
            ],
            byLanding: [
              { $match: { isPaid: true, landing: { $ne: "" } } },
              { $group: { _id: "$landing", visitors: { $addToSet: "$rfid" }, events: { $sum: 1 } } },
              { $project: { visitors: 1, events: 1, visitorCount: { $size: "$visitors" } } },
              { $sort: { visitorCount: -1 } },
              { $limit: MAX_ROWS },
            ],
          },
        },
      ])
        .read(READ_PREFERENCE)
        .option({ maxTimeMS: 55000, allowDiskUse: true }),

      GoogleAdsCampaign.find({})
        .select({ campaignId: 1, campaignName: 1, advertisingChannelType: 1, status: 1 })
        .lean(),
    ]);

    const facet = facets?.[0] || {};
    const resolveCampaign = buildCampaignResolver(campaignDocs);
    const channelOf = (id) => normalizeText(resolveCampaign(id, { isPaid: true }).channelType) || "OTHER";
    const nameOf = (id) => resolveCampaign(id, { isPaid: true }).name;

    const leadRfids = new Set();
    const qualifiedRfids = new Set();
    leadDocs.forEach((lead) => {
      const rfid = normalizeText(lead.rfid);
      if (!rfid) return;
      leadRfids.add(rfid);
      if (normalizeText(lead.leadStatus) === "sales_qualified") {
        qualifiedRfids.add(rfid);
      }
    });

    // ------------------------------------------------------------- journeys
    const visitors = (facet.visitors || []).map((row) => {
      // Collapse consecutive repeats: three page views inside one campaign visit
      // are one touch, not three.
      const path = [];
      (row.campaigns || []).forEach((id) => {
        if (path[path.length - 1] !== id) path.push(id);
      });
      return {
        rfid: normalizeText(row._id),
        sessionCount: toNumber(row.sessionCount),
        path,
        distinctCampaigns: new Set(path).size,
        whatsapp: toNumber(row.whatsapp),
      };
    });

    const paid = visitors.filter((v) => v.distinctCampaigns > 0);
    const repeat = visitors.filter((v) => v.sessionCount > 1);
    const multiCampaign = paid.filter(
      (v) => v.distinctCampaigns > 1 && v.path.length <= MAX_SANE_CAMPAIGN_HOPS,
    );

    function cohort(label, rows, hint = "") {
      const leads = rows.filter((v) => leadRfids.has(v.rfid)).length;
      const qualified = rows.filter((v) => qualifiedRfids.has(v.rfid)).length;
      return {
        label,
        hint,
        visitors: rows.length,
        leads,
        leadRate: percent(leads, rows.length),
        qualified,
        qualifiedRate: percent(qualified, rows.length),
      };
    }

    const cohorts = [
      cohort("Visited once", visitors.filter((v) => v.sessionCount === 1), "single session"),
      cohort("Came back", repeat, "2+ sessions"),
      cohort("One campaign only", paid.filter((v) => v.distinctCampaigns === 1), "paid"),
      cohort("Two or more campaigns", multiCampaign, "paid"),
    ];

    // ---- campaign -> campaign, and the same collapsed to channel
    const pairCounts = new Map();
    const channelCounts = new Map();
    multiCampaign.forEach((v) => {
      for (let i = 1; i < v.path.length; i += 1) {
        const from = v.path[i - 1];
        const to = v.path[i];
        if (from === to) continue;
        pairCounts.set(`${from} ${to}`, (pairCounts.get(`${from} ${to}`) || 0) + 1);
        const cFrom = channelOf(from);
        const cTo = channelOf(to);
        if (cFrom !== cTo) {
          channelCounts.set(`${cFrom} ${cTo}`, (channelCounts.get(`${cFrom} ${cTo}`) || 0) + 1);
        }
      }
    });

    const transitions = [...pairCounts.entries()]
      .map(([key, count]) => {
        const [from, to] = key.split(" ");
        return {
          from,
          to,
          fromName: nameOf(from),
          toName: nameOf(to),
          fromChannel: channelOf(from),
          toChannel: channelOf(to),
          count,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, MAX_ROWS);

    const channelTransitions = [...channelCounts.entries()]
      .map(([key, count]) => {
        const [from, to] = key.split(" ");
        return { from, to, count };
      })
      .sort((a, b) => b.count - a.count);

    // ---- what the conversions actually looked like
    const convertedVisitors = visitors.filter((v) => qualifiedRfids.has(v.rfid));
    const conversions = {
      total: convertedVisitors.length,
      repeat: convertedVisitors.filter((v) => v.sessionCount > 1).length,
      multiCampaign: convertedVisitors.filter((v) => v.distinctCampaigns > 1).length,
      singleCampaign: convertedVisitors.filter((v) => v.distinctCampaigns === 1).length,
      noCampaign: convertedVisitors.filter((v) => v.distinctCampaigns === 0).length,
    };
    conversions.repeatShare = percent(conversions.repeat, conversions.total);

    const journeySamples = convertedVisitors
      .filter((v) => v.distinctCampaigns > 1 && v.path.length <= MAX_SANE_CAMPAIGN_HOPS)
      .sort((a, b) => b.path.length - a.path.length)
      .slice(0, MAX_JOURNEY_SAMPLES)
      .map((v) => ({
        rfid: v.rfid,
        sessions: v.sessionCount,
        steps: v.path.map((id) => ({ id, name: nameOf(id), channel: channelOf(id) })),
      }));

    // ---------------------------------------------------------------- waste
    function wasteRows(rows, labeller) {
      return (rows || [])
        .map((row) => {
          const list = row.visitors || [];
          const leads = list.filter((r) => leadRfids.has(r)).length;
          const qualified = list.filter((r) => qualifiedRfids.has(r)).length;
          const visitorCount = toNumber(row.visitorCount) || list.length;
          return {
            key: normalizeText(row._id),
            label: labeller ? labeller(row._id) : normalizeText(row._id),
            visitors: visitorCount,
            events: toNumber(row.events),
            leads,
            leadRate: percent(leads, visitorCount),
            qualified,
            // Sorted worst-first: this table exists to find what to cut.
          };
        })
        .sort((a, b) => a.leadRate - b.leadRate || b.visitors - a.visitors);
    }

    const waste = {
      campaigns: wasteRows(facet.byCampaign, (id) => nameOf(id)),
      keywords: wasteRows(facet.byKeyword),
      landingPages: wasteRows(facet.byLanding),
    };

    const summary = {
      visitors: visitors.length,
      repeatVisitors: repeat.length,
      repeatRate: percent(repeat.length, visitors.length),
      paidVisitors: paid.length,
      multiCampaignVisitors: multiCampaign.length,
      multiCampaignRate: percent(multiCampaign.length, paid.length),
      leadsMatched: visitors.filter((v) => leadRfids.has(v.rfid)).length,
      // Leads whose rfid never appears in the event window - they were captured
      // before it opened, or by a path that writes no visitor event.
      leadsWithoutEvents: leadRfids.size - visitors.filter((v) => leadRfids.has(v.rfid)).length,
    };

    return NextResponse.json({
      success: true,
      range: { from: fromDate.toISOString(), to: toDate.toISOString(), key: range },
      summary,
      cohorts,
      transitions,
      channelTransitions,
      conversions,
      journeySamples,
      waste,
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to load visitor journey analytics.");
  }
}
