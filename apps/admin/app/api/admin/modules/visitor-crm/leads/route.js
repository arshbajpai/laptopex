import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CrmLead, { CRM_LEAD_STATUS } from "@/models/CrmLead";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessVisitorCrm } from "@/config/user-access";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeLeadStatus(value) {
  const status = normalizeText(value).toLowerCase();
  return CRM_LEAD_STATUS.includes(status) ? status : "";
}

function normalizeSource(value) {
  const source = normalizeText(value).toLowerCase();
  return ["form", "whatsapp", "order"].includes(source) ? source : "";
}

function normalizePage(value, fallback = 1) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
}

function toLeadPayload(doc) {
  return {
    id: doc?._id?.toString?.() || "",
    source: normalizeText(doc?.source),
    sourceRefId: normalizeText(doc?.sourceRefId),
    rfid: normalizeText(doc?.rfid),
    sessionId: normalizeText(doc?.sessionId),
    name: normalizeText(doc?.name),
    mobile: normalizeText(doc?.mobile),
    email: normalizeText(doc?.email),
    pageUrl: normalizeText(doc?.pageUrl),
    location: {
      city: normalizeText(doc?.location?.city),
      state: normalizeText(doc?.location?.state),
      country: normalizeText(doc?.location?.country),
      pincode: normalizeText(doc?.location?.pincode),
      locationSource: normalizeText(doc?.location?.locationSource),
    },
    attribution: {
      trafficSource: normalizeText(doc?.attribution?.trafficSource),
      sourceType: normalizeText(doc?.attribution?.sourceType),
      utmSource: normalizeText(doc?.attribution?.utmSource),
      utmMedium: normalizeText(doc?.attribution?.utmMedium),
      utmCampaign: normalizeText(doc?.attribution?.utmCampaign),
      utmTerm: normalizeText(doc?.attribution?.utmTerm),
      utmContent: normalizeText(doc?.attribution?.utmContent),
      referrerUrl: normalizeText(doc?.attribution?.referrerUrl),
    },
    assignedUser: {
      id: doc?.assignedUserId ? String(doc.assignedUserId) : "",
      name: normalizeText(doc?.assignedUserName),
      phone: normalizeText(doc?.assignedUserPhone),
    },
    leadStatus: normalizeText(doc?.leadStatus || "new"),
    conversion: {
      isConverted: Boolean(doc?.conversion?.isConverted),
      conversionType: normalizeText(doc?.conversion?.conversionType),
      orderId: doc?.conversion?.orderId ? String(doc.conversion.orderId) : "",
      orderNumber: normalizeText(doc?.conversion?.orderNumber),
      orderValue: Number(doc?.conversion?.orderValue) || 0,
      convertedAt: doc?.conversion?.convertedAt
        ? new Date(doc.conversion.convertedAt).toISOString()
        : "",
    },
    notes: normalizeText(doc?.notes),
    createdAt: doc?.createdAt ? new Date(doc.createdAt).toISOString() : "",
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : "",
  };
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
  if (!canAccessVisitorCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to access Visitor CRM." },
      { status: 403 },
    );
  }

  try {
    const search = normalizeText(request.nextUrl.searchParams.get("search")).slice(0, 120);
    const source = normalizeSource(request.nextUrl.searchParams.get("source"));
    const status = normalizeLeadStatus(request.nextUrl.searchParams.get("status"));
    const page = normalizePage(request.nextUrl.searchParams.get("page"), 1);
    const limit = Math.min(100, normalizePage(request.nextUrl.searchParams.get("limit"), 20));
    const skip = (page - 1) * limit;

    // Matches the all-leads list: an unmapped WhatsApp click is not a lead.
    const query = withRealLeads({});
    if (source) {
      query.source = source;
    }
    if (status) {
      query.leadStatus = status;
    }
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [
        { name: regex },
        { email: regex },
        { mobile: regex },
        { rfid: regex },
        { "attribution.utmCampaign": regex },
        { "assignedUserName": regex },
      ];
    }

    await connectToDatabase();
    const [items, totalCount] = await Promise.all([
      CrmLead.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      CrmLead.countDocuments(query),
    ]);

    const totalPages = Math.max(1, Math.ceil((Number(totalCount) || 0) / limit));
    return NextResponse.json(
      {
        success: true,
        leads: items.map(toLeadPayload),
        page,
        limit,
        totalCount: Number(totalCount) || 0,
        totalPages,
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load CRM leads.");
  }
}
