import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import VisitorEvent from "@/models/VisitorEvent";
import CrmLead from "@/models/CrmLead";
import LeadAssignment from "@/models/LeadAssignment";
import WhatsAppDistributionConfig from "@/models/WhatsAppDistributionConfig";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm, canManageCrmAssignments } from "@/config/user-access";
import { normalizePhone } from "@/utils/whatsappDistribution";
import {
  escapeRegex,
  normalizeDateRangeFromParams,
  normalizeText,
  parsePositiveInt,
} from "@/utils/adminCrm";

function toUpper(value) {
  return normalizeText(value).toUpperCase();
}

function toLower(value) {
  return normalizeText(value).toLowerCase();
}

function toPhone(value) {
  return normalizePhone(value);
}

function isPaidAttribution(attribution = {}) {
  const trafficType = toLower(attribution?.trafficType);
  const sourceType = toLower(attribution?.sourceType);
  const trafficSource = toLower(attribution?.trafficSource);
  const utmMedium = toLower(attribution?.utmMedium);
  const utmCampaign = normalizeText(attribution?.utmCampaign);

  if (attribution?.isPaid === true || trafficType === "paid") {
    return true;
  }
  if (sourceType === "paid") {
    return true;
  }
  if (trafficSource === "paid" || trafficSource.endsWith("_ads")) {
    return true;
  }
  if (["cpc", "ppc", "paid", "ads"].includes(utmMedium)) {
    return true;
  }
  if (utmCampaign) {
    return true;
  }
  return false;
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

function shouldRestrictToOwnAssignments(admin = {}) {
  return !admin?.isSuperAdmin && !canManageCrmAssignments(admin?.role);
}

function buildLocationText(location = {}) {
  const parts = [
    normalizeText(location?.city),
    normalizeText(location?.state),
    normalizeText(location?.country),
    normalizeText(location?.pincode),
  ].filter(Boolean);
  return parts.join(", ");
}

function buildOwnClickAssignmentMatch(admin = {}) {
  const adminId = normalizeText(admin?.id);
  const adminName = normalizeText(admin?.name);
  const phoneSet = new Set(
    [admin?.mobileNumber, admin?.whatsappNumber, admin?.phone]
      .map((value) => toPhone(value))
      .filter(Boolean),
  );
  const conditions = [];

  if (adminId) {
    conditions.push({ "metadata.assignedUserId": adminId });
  }
  if (adminName) {
    conditions.push({ "metadata.assignedUserName": new RegExp(`^${escapeRegex(adminName)}$`, "i") });
  }
  phoneSet.forEach((phone) => {
    conditions.push({ "metadata.assignedPhone": phone });
  });

  if (conditions.length === 0) {
    return { "metadata.assignedUserId": "__no_admin_scope__" };
  }
  if (conditions.length === 1) {
    return conditions[0];
  }
  return { $or: conditions };
}

function buildClicksQuery(searchParams, ownAssignmentScope = null) {
  const city = normalizeText(searchParams.get("city"));
  const campaign = normalizeText(searchParams.get("campaign"));
  const sales = normalizeText(searchParams.get("sales"));
  const search = normalizeText(searchParams.get("search")).slice(0, 120);
  const dateRange = normalizeDateRangeFromParams(searchParams);
  const andConditions = [];

  if (city) {
    andConditions.push({
      $or: [
        { "location.city": new RegExp(escapeRegex(city), "i") },
        { "location.state": new RegExp(escapeRegex(city), "i") },
        { "location.country": new RegExp(escapeRegex(city), "i") },
      ],
    });
  }

  if (campaign) {
    andConditions.push({
      "attribution.utmCampaign": new RegExp(escapeRegex(campaign), "i"),
    });
  }

  if (sales) {
    andConditions.push({
      "metadata.assignedUserName": new RegExp(escapeRegex(sales), "i"),
    });
  }

  if (dateRange?.from || dateRange?.to) {
    const eventAt = {};
    if (dateRange.from) {
      eventAt.$gte = dateRange.from;
    }
    if (dateRange.to) {
      eventAt.$lte = dateRange.to;
    }
    andConditions.push({ eventAt });
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    andConditions.push({
      $or: [
        { rfid: regex },
        { "metadata.assignedUserName": regex },
        { "metadata.assignedPhone": regex },
        { "attribution.utmCampaign": regex },
        { "attribution.utmTerm": regex },
        { "location.city": regex },
        { "location.state": regex },
        { "location.country": regex },
      ],
    });
  }
  if (ownAssignmentScope) {
    andConditions.push(ownAssignmentScope);
  }

  const query = {
    eventType: "whatsapp_click",
    "metadata.whatsappCountable": { $ne: false },
  };
  if (andConditions.length > 0) {
    query.$and = andConditions;
  }
  return query;
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to access WhatsApp clicks." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();

    const searchParams = request.nextUrl.searchParams;
    const page = parsePositiveInt(searchParams.get("page"), 1, 1, 100000);
    const limit = parsePositiveInt(searchParams.get("limit"), 20, 1, 100);
    const skip = (page - 1) * limit;
    const query = buildClicksQuery(
      searchParams,
      shouldRestrictToOwnAssignments(auth?.admin) ? buildOwnClickAssignmentMatch(auth.admin) : null,
    );

    const [events, totalCount, distributionConfig] = await Promise.all([
      VisitorEvent.find(query)
        .sort({ eventAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select({
          rfid: 1,
          eventAt: 1,
          createdAt: 1,
          location: 1,
          attribution: 1,
          metadata: 1,
        })
        .lean(),
      VisitorEvent.countDocuments(query),
      WhatsAppDistributionConfig.findOne({}).sort({ updatedAt: -1 }).lean(),
    ]);

    const rfids = [...new Set(events.map((item) => toUpper(item?.rfid)).filter(Boolean))];

    const [mappedLeads, leadAssignments] = await Promise.all([
      rfids.length > 0
        ? CrmLead.aggregate([
            {
              $match: {
                source: "whatsapp",
                rfid: { $in: rfids },
              },
            },
            { $sort: { createdAt: -1 } },
            { $group: { _id: "$rfid", lead: { $first: "$$ROOT" } } },
          ])
        : [],
      rfids.length > 0
        ? LeadAssignment.aggregate([
            {
              $match: {
                source: "whatsapp",
                rfid: { $in: rfids },
              },
            },
            { $sort: { createdAt: -1 } },
            { $group: { _id: "$rfid", assignment: { $first: "$$ROOT" } } },
          ])
        : [],
    ]);

    const leadByRfid = new Map(
      mappedLeads.map((item) => [toUpper(item?._id), item?.lead || null]),
    );
    const assignmentByRfid = new Map(
      leadAssignments.map((item) => [toUpper(item?._id), item?.assignment || null]),
    );
    const distributionUserByPhone = new Map(
      (Array.isArray(distributionConfig?.participants) ? distributionConfig.participants : [])
        .map((item) => [toPhone(item?.phone), normalizeText(item?.name)])
        .filter(([phone, name]) => Boolean(phone) && Boolean(name)),
    );

    const rows = events.map((event) => {
      const rfid = toUpper(event?.rfid);
      const attribution = event?.attribution && typeof event.attribution === "object" ? event.attribution : {};
      const location = event?.location && typeof event.location === "object" ? event.location : {};
      const metadata = event?.metadata && typeof event.metadata === "object" ? event.metadata : {};
      const assignment = assignmentByRfid.get(rfid) || null;
      const mappedLead = leadByRfid.get(rfid) || null;
      const mapped = Boolean(mappedLead);
      const assignedPhone = toPhone(metadata?.assignedPhone) || toPhone(assignment?.assignedPhone);
      const assignedUserName =
        normalizeText(metadata?.assignedUserName) ||
        normalizeText(assignment?.assignedUserName) ||
        distributionUserByPhone.get(assignedPhone) ||
        "Unassigned";
      const isPaid = isPaidAttribution(attribution);

      return {
        id: event?._id?.toString?.() || "",
        rfid,
        clickedAt:
          event?.eventAt
            ? new Date(event.eventAt).toISOString()
            : event?.createdAt
              ? new Date(event.createdAt).toISOString()
              : "",
        assignedUserName,
        location: buildLocationText(location),
        campaignName: normalizeText(attribution?.utmCampaign),
        paidUnpaid: isPaid ? "paid" : "unpaid",
        keyword: normalizeText(attribution?.utmTerm),
        mapped,
        leadStatus: mapped ? toLower(mappedLead?.leadStatus) : "",
        leadQuality: mapped ? toLower(mappedLead?.leadQuality) : "",
        customerNumber: mapped ? normalizeText(mappedLead?.mobile) : "",
      };
    });

    const totalPages = totalCount > 0 ? Math.ceil(totalCount / limit) : 1;

    return NextResponse.json(
      {
        success: true,
        clicks: rows,
        pagination: {
          page,
          limit,
          totalCount: Number(totalCount) || 0,
          totalPages,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load WhatsApp clicks.");
  }
}
