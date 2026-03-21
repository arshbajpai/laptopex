import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import VisitorSession from "@/models/VisitorSession";
import VisitorEvent from "@/models/VisitorEvent";
import CrmLead from "@/models/CrmLead";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessVisitorCrm } from "@/config/user-access";
import {
  listExcludedTrackingIps,
  normalizeIpAddress,
} from "@/utils/trackingIpExclusions";

function normalizeText(value) {
  return String(value || "").trim();
}

function toLower(value) {
  return normalizeText(value).toLowerCase();
}

function mapEventType(eventType) {
  const normalized = toLower(eventType);
  if (normalized === "pageview") {
    return "page_view";
  }
  return normalized;
}

function buildExcludedIpCandidates(items = []) {
  const values = new Set();
  items.forEach((item) => {
    const ip = normalizeIpAddress(item?.ipAddress);
    if (!ip) {
      return;
    }
    values.add(ip);
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
      values.add(`::ffff:${ip}`);
    }
  });
  return values;
}

function buildEventLabel(event) {
  const type = mapEventType(event?.eventType);
  if (type === "page_view") return "Page View";
  if (type === "product_view") return "Product View";
  if (type === "category_view") return "Category View";
  if (type === "city_page_view") return "City Page View";
  if (type === "video_call_click") return "Video Call Click";
  if (type === "whatsapp_click") return "WhatsApp Click";
  if (type === "form_submit") return "Form Submit";
  if (type === "add_to_cart") return "Add to Cart";
  if (type === "order_created") return "Order Created";
  if (type === "sales_qualified") return "Sales Qualified";
  if (type === "search_query") return "Search Query";
  if (type === "blog_read") return "Blog Read";
  if (type === "page_exit") return "Page Exit";
  return normalizeText(type).replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase()) || "Event";
}

function parseRange(searchParams) {
  const range = toLower(searchParams.get("range")) || "30d";
  const now = new Date();
  const toDate = new Date(now);
  toDate.setHours(23, 59, 59, 999);

  const fromDate = new Date(now);
  if (range === "today") {
    fromDate.setHours(0, 0, 0, 0);
  } else if (range === "7d") {
    fromDate.setDate(fromDate.getDate() - 6);
    fromDate.setHours(0, 0, 0, 0);
  } else {
    fromDate.setDate(fromDate.getDate() - 29);
    fromDate.setHours(0, 0, 0, 0);
  }

  return { range, fromDate, toDate };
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

export async function GET(request, { params }) {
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
    await connectToDatabase();
    const sessionId = normalizeText(params?.sessionId).toUpperCase();
    if (!sessionId) {
      return NextResponse.json({ success: false, message: "Invalid session id." }, { status: 400 });
    }

    const { fromDate, toDate } = parseRange(request.nextUrl.searchParams);
    const excludedIpSet = buildExcludedIpCandidates(await listExcludedTrackingIps());

    const session = await VisitorSession.findOne({ sessionId })
      .select({
        sessionId: 1,
        rfid: 1,
        firstSeenAt: 1,
        lastSeenAt: 1,
        attribution: 1,
        location: 1,
        visitor: 1,
        metrics: 1,
      })
      .lean();

    if (!session) {
      return NextResponse.json({ success: false, message: "Session not found." }, { status: 404 });
    }
    if (excludedIpSet.has(normalizeIpAddress(session?.visitor?.ipAddress))) {
      return NextResponse.json({ success: false, message: "Session not found." }, { status: 404 });
    }

    const events = await VisitorEvent.find({
      sessionId,
      eventAt: { $gte: fromDate, $lte: toDate },
    })
      .sort({ eventAt: 1 })
      .select({
        eventType: 1,
        eventAt: 1,
        pagePath: 1,
        metadata: 1,
      })
      .lean();

    const rfid = normalizeText(session?.rfid).toUpperCase();
    const leadSummary = rfid
      ? await CrmLead.aggregate([
          { $match: { rfid } },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              hot: { $sum: { $cond: [{ $eq: [{ $toLower: "$leadQuality" }, "hot"] }, 1, 0] } },
              warm: { $sum: { $cond: [{ $eq: [{ $toLower: "$leadQuality" }, "warm"] }, 1, 0] } },
              cold: { $sum: { $cond: [{ $eq: [{ $toLower: "$leadQuality" }, "cold"] }, 1, 0] } },
            },
          },
        ])
      : [];

    return NextResponse.json(
      {
        success: true,
        session: {
          sessionId,
          rfid,
          source:
            normalizeText(session?.attribution?.trafficSource || session?.attribution?.utmSource).toLowerCase() ||
            "direct",
          campaign: normalizeText(session?.attribution?.utmCampaign).toLowerCase() || "-",
          keyword: normalizeText(session?.attribution?.utmTerm).toLowerCase() || "-",
          location:
            normalizeText(
              session?.location?.city ||
                session?.location?.state ||
                session?.location?.country ||
                session?.location?.pincode,
            ) || "Unknown",
          device:
            normalizeText(session?.visitor?.deviceType || session?.visitor?.os).toLowerCase() ||
            "unknown",
          firstSeenAt: session?.firstSeenAt ? new Date(session.firstSeenAt).toISOString() : "",
          lastSeenAt: session?.lastSeenAt ? new Date(session.lastSeenAt).toISOString() : "",
          pagesViewed: Math.max(0, Number(session?.metrics?.pageViews) || 0),
        },
        leadSummary: {
          total: Number(leadSummary?.[0]?.total) || 0,
          hot: Number(leadSummary?.[0]?.hot) || 0,
          warm: Number(leadSummary?.[0]?.warm) || 0,
          cold: Number(leadSummary?.[0]?.cold) || 0,
        },
        timeline: events.map((event) => ({
          at: event?.eventAt ? new Date(event.eventAt).toISOString() : "",
          eventType: mapEventType(event?.eventType),
          label: buildEventLabel(event),
          pagePath: normalizeText(event?.pagePath),
          metadata: event?.metadata && typeof event.metadata === "object" ? event.metadata : {},
        })),
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load session timeline.");
  }
}
