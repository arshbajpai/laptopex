import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import VisitorEvent from "@/models/VisitorEvent";
import CrmLead from "@/models/CrmLead";
import CustomerRfidLink from "@/models/CustomerRfidLink";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm, canManageCrmAssignments } from "@/config/user-access";
import { enrichCrmLeadsWithCampaignNames, normalizeText, parsePositiveInt } from "@/utils/adminCrm";

/**
 * One visitor's arrival history, oldest first.
 *
 * The two attribution blocks on each event answer different questions and are
 * reported separately here rather than being reconciled into one:
 *
 *   source  - how the visitor arrived THIS time. Organic stays organic.
 *   credited - the click still being carried, i.e. which campaign gets paid if
 *              this visitor converts now.
 *
 * They agree on a paid landing and diverge on every organic or direct return,
 * which is the whole point: a visitor who arrived on an ad in March and came
 * back through Google search in April shows one paid visit and one organic
 * visit, with March's click still credited.
 *
 * Only landing_page_view is written per visit, so a visit here means one
 * browser session, not one page. The conversion events (whatsapp_click,
 * form_submit, order_created, sales_qualified) carry the same sessionId and are
 * nested into the visit they happened in.
 */

const VISIT_EVENT_TYPE = "landing_page_view";
const MAX_EVENTS = 500;

function toLower(value) {
  return normalizeText(value).toLowerCase();
}

function toIso(value) {
  if (!value) {
    return "";
  }
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
}

function normalizeRfid(value) {
  const text = normalizeText(value).toUpperCase();
  return /^LAPX-[A-Z0-9]{6,32}$/.test(text) ? text : "";
}

function shouldRestrictToOwnAssignments(admin = {}) {
  return !admin?.isSuperAdmin && !canManageCrmAssignments(admin?.role);
}

function isLeadAssignedToAdmin(lead, admin = {}) {
  const leadAssignedId = String(lead?.assignedUserId || "");
  const adminId = normalizeText(admin?.id);
  const assignedName = toLower(lead?.assignedUserName);
  const adminName = toLower(admin?.name);

  return Boolean(
    (leadAssignedId && adminId && leadAssignedId === adminId) ||
      (assignedName && adminName && assignedName === adminName),
  );
}

function pickClickId(source = {}) {
  for (const key of ["gclid", "gbraid", "wbraid"]) {
    const value = normalizeText(source?.[key]);
    if (value) {
      return { type: key, value };
    }
  }
  return null;
}

function buildSource(attribution = {}) {
  return {
    trafficType: toLower(attribution?.trafficType) || "direct",
    isPaid: Boolean(attribution?.isPaid),
    trafficSource: toLower(attribution?.trafficSource),
    searchEngine: toLower(attribution?.searchEngine),
    referrerHost: toLower(attribution?.referrerHost),
    referrerUrl: normalizeText(attribution?.referrerUrl),
    campaignId: normalizeText(attribution?.campaignId),
    campaignName: normalizeText(attribution?.campaignName),
    utmSource: toLower(attribution?.utmSource),
    utmMedium: toLower(attribution?.utmMedium),
    utmCampaign: toLower(attribution?.utmCampaign),
    utmTerm: toLower(attribution?.utmTerm),
    gclid: normalizeText(attribution?.gclid),
    gbraid: normalizeText(attribution?.gbraid),
    wbraid: normalizeText(attribution?.wbraid),
    msclkid: normalizeText(attribution?.msclkid),
    adGroupId: normalizeText(attribution?.adGroupId),
    landingPage: normalizeText(attribution?.landingPage),
  };
}

function buildCredited(carried = {}) {
  return {
    trafficType: toLower(carried?.trafficType),
    isPaid: Boolean(carried?.isPaid),
    campaignId: normalizeText(carried?.campaignId),
    campaignName: normalizeText(carried?.campaignName),
    utmSource: toLower(carried?.utmSource),
    utmMedium: toLower(carried?.utmMedium),
    utmCampaign: toLower(carried?.utmCampaign),
    gclid: normalizeText(carried?.gclid),
    gbraid: normalizeText(carried?.gbraid),
    wbraid: normalizeText(carried?.wbraid),
    msclkid: normalizeText(carried?.msclkid),
    landingPage: normalizeText(carried?.landingPage),
  };
}

/**
 * Rows written before the carried block existed have only `attribution`, and on
 * those the two are the same thing by construction - the old merge wrote the
 * carried values into attribution. Falling back keeps the timeline continuous
 * across the change instead of showing a blank credit for every historic visit.
 */
function resolveCarried(event = {}) {
  const carried = event?.carried || {};
  if (pickClickId(carried) || normalizeText(carried?.campaignId)) {
    return carried;
  }
  return event?.attribution || {};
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
      { success: false, message: "You do not have permission to access CRM." },
      { status: 403 },
    );
  }

  try {
    const params = request.nextUrl.searchParams;
    const leadIdParam = normalizeText(params.get("leadId"));
    const limit = parsePositiveInt(params.get("limit"), 200, 1, MAX_EVENTS);

    await connectToDatabase();

    let rfid = normalizeRfid(params.get("rfid"));
    let sessionIdFallback = "";
    let sourceLead = null;

    if (leadIdParam) {
      if (!mongoose.Types.ObjectId.isValid(leadIdParam)) {
        return NextResponse.json({ success: false, message: "Invalid lead id." }, { status: 400 });
      }
      sourceLead = await CrmLead.findById(leadIdParam)
        .select("rfid sessionId assignedUserId assignedUserName")
        .lean();
      if (!sourceLead) {
        return NextResponse.json({ success: false, message: "Lead not found." }, { status: 404 });
      }
      // A restricted agent may only walk the journey of a lead they own.
      if (
        shouldRestrictToOwnAssignments(auth.admin) &&
        !isLeadAssignedToAdmin(sourceLead, auth.admin)
      ) {
        return NextResponse.json(
          { success: false, message: "You do not have access to this lead." },
          { status: 403 },
        );
      }
      rfid = rfid || normalizeRfid(sourceLead.rfid);
      sessionIdFallback = normalizeText(sourceLead.sessionId);
    } else if (shouldRestrictToOwnAssignments(auth.admin)) {
      // Without a lead there is nothing to check ownership against, so an RFID
      // lookup stays with the roles that can already see every lead.
      return NextResponse.json(
        { success: false, message: "Look up a journey through one of your assigned leads." },
        { status: 403 },
      );
    }

    if (!rfid && !sessionIdFallback) {
      return NextResponse.json(
        { success: false, message: "An rfid or a leadId with tracking data is required." },
        { status: 400 },
      );
    }

    const match = rfid ? { rfid } : { sessionId: sessionIdFallback };

    // Oldest first: a journey reads forward. The limit takes the most recent
    // events, so a very long history is truncated at its start, not its end.
    const [events, linkedCustomer, leads] = await Promise.all([
      VisitorEvent.find(match)
        .sort({ eventAt: -1 })
        .limit(limit)
        .select(
          "eventType eventAt sessionId pagePath pageUrl pageTitle attribution carried location visitor metadata",
        )
        .lean(),
      rfid
        ? CustomerRfidLink.findOne({ rfid })
            .select("customerUserId customerEmail customerName firstMappedAt loginCount")
            .lean()
        : null,
      CrmLead.find(rfid ? { rfid } : { sessionId: sessionIdFallback })
        .sort({ createdAt: 1 })
        .select(
          "source leadStatus name mobile gclid gbraid wbraid attribution conversion " +
            "qualifiedAt createdAt attributionUpdatedAt googleConversionSent isProvisional",
        )
        .lean(),
    ]);

    const ordered = [...events].reverse();
    const totalEvents = await VisitorEvent.countDocuments(match);

    const enrichedLeads = await enrichCrmLeadsWithCampaignNames(leads);

    // Campaign ids are numeric on auto-tagged traffic, so both blocks are run
    // through the same lookup the CRM list uses to turn them into names.
    const nameCarrier = ordered.flatMap((event) => [
      { attribution: event?.attribution || {} },
      { attribution: resolveCarried(event) },
    ]);
    const named = await enrichCrmLeadsWithCampaignNames(nameCarrier);

    const visits = [];
    const visitBySession = new Map();
    const looseEvents = [];

    ordered.forEach((event, index) => {
      const attribution = named[index * 2]?.attribution || event?.attribution || {};
      const carried = named[index * 2 + 1]?.attribution || resolveCarried(event);
      const eventType = toLower(event?.eventType);
      const sessionId = normalizeText(event?.sessionId);

      if (eventType === VISIT_EVENT_TYPE) {
        const visit = {
          visitNumber: visits.length + 1,
          sessionId,
          at: toIso(event?.eventAt),
          pagePath: normalizeText(event?.pagePath),
          pageUrl: normalizeText(event?.pageUrl),
          pageTitle: normalizeText(event?.pageTitle),
          source: buildSource(attribution),
          credited: buildCredited(carried),
          device: {
            deviceType: normalizeText(event?.visitor?.deviceType),
            browser: normalizeText(event?.visitor?.browser),
            os: normalizeText(event?.visitor?.os),
          },
          location: {
            city: normalizeText(event?.location?.city),
            state: normalizeText(event?.location?.state),
            pincode: normalizeText(event?.location?.pincode),
          },
          events: [],
        };
        visits.push(visit);
        if (sessionId) {
          visitBySession.set(sessionId, visit);
        }
        return;
      }

      const entry = {
        eventType,
        at: toIso(event?.eventAt),
        pagePath: normalizeText(event?.pagePath),
        sessionId,
      };

      // A conversion belongs to the visit it happened in. Without a matching
      // landing_page_view - tracking blocked, or a session that started before
      // this was recorded - it is reported separately rather than guessed onto
      // the nearest visit.
      const visit = sessionId ? visitBySession.get(sessionId) : null;
      if (visit) {
        visit.events.push(entry);
      } else {
        looseEvents.push(entry);
      }
    });

    const paidVisits = visits.filter((visit) => visit.source.isPaid);
    const lastPaid = paidVisits.length > 0 ? paidVisits[paidVisits.length - 1] : null;
    const newest = visits.length > 0 ? visits[visits.length - 1] : null;
    const creditedClick = newest ? pickClickId(newest.credited) : null;

    const byTrafficType = visits.reduce((accumulator, visit) => {
      const key = visit.source.trafficType || "direct";
      accumulator[key] = (accumulator[key] || 0) + 1;
      return accumulator;
    }, {});

    return NextResponse.json({
      success: true,
      rfid,
      sessionId: rfid ? "" : sessionIdFallback,
      truncated: totalEvents > ordered.length,
      totalEvents,
      linkedCustomer: linkedCustomer
        ? {
            customerUserId: String(linkedCustomer.customerUserId || ""),
            customerEmail: normalizeText(linkedCustomer.customerEmail),
            customerName: normalizeText(linkedCustomer.customerName),
            firstMappedAt: toIso(linkedCustomer.firstMappedAt),
            loginCount: Number(linkedCustomer.loginCount) || 0,
          }
        : null,
      visits,
      unmatchedEvents: looseEvents,
      summary: {
        totalVisits: visits.length,
        firstVisitAt: visits[0]?.at || "",
        lastVisitAt: newest?.at || "",
        visitsByTrafficType: byTrafficType,
        paidVisits: paidVisits.length,
        firstTouch: visits[0]
          ? {
              at: visits[0].at,
              trafficType: visits[0].source.trafficType,
              campaignId: visits[0].source.campaignId,
              campaignName: visits[0].source.campaignName,
            }
          : null,
        lastPaidTouch: lastPaid
          ? {
              at: lastPaid.at,
              campaignId: lastPaid.source.campaignId,
              campaignName: lastPaid.source.campaignName,
              gclid: lastPaid.source.gclid,
              gbraid: lastPaid.source.gbraid,
              wbraid: lastPaid.source.wbraid,
            }
          : null,
        // What a conversion recorded right now would actually be sent with.
        creditedClickId: creditedClick
          ? { type: creditedClick.type, value: creditedClick.value }
          : null,
        creditedCampaignId: newest?.credited?.campaignId || "",
        creditedCampaignName: newest?.credited?.campaignName || "",
      },
      leads: enrichedLeads.map((lead) => ({
        id: String(lead._id),
        source: normalizeText(lead.source),
        leadStatus: normalizeText(lead.leadStatus),
        name: normalizeText(lead.name),
        mobile: normalizeText(lead.mobile),
        isProvisional: Boolean(lead.isProvisional),
        createdAt: toIso(lead.createdAt),
        qualifiedAt: toIso(lead.qualifiedAt),
        attributionUpdatedAt: toIso(lead.attributionUpdatedAt),
        googleConversionSent: Boolean(lead.googleConversionSent),
        clickId: pickClickId(lead) || pickClickId(lead.attribution) || null,
        campaignId: normalizeText(lead?.attribution?.campaignId),
        campaignName: normalizeText(lead?.attribution?.campaignName),
        orderNumber: normalizeText(lead?.conversion?.orderNumber),
        orderValue: Number(lead?.conversion?.orderValue) || 0,
      })),
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to load visitor journey.");
  }
}
