import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import ContactLead from "@/models/ContactLead";
import CrmLead from "@/models/CrmLead";
import FormConfiguration from "@/models/FormConfiguration";
import { assignNextFormLead } from "@/utils/formSubmissionDistribution";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { createCrmLeadEntry } from "@/utils/crmLead";
import { readConsentFromRequest } from "@/utils/consentState";
import { normalizeCrmTrackingContext, recordVisitorEvent } from "@/utils/visitorTrackingServer";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";
import {
  cloneDefaultFormConfiguration,
  normalizeFormConfigurationKey,
} from "@/config/form-configurations-defaults";
import { normalizeFormConfigurationDoc } from "@/utils/formConfigurationPayload";
import { sendPopupLeadNotificationEmails } from "@/utils/popupLeadNotificationEmail";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function normalizePhone(value) {
  let digits = normalizeText(value).replace(/\D+/g, "");
  if (!digits) {
    return "";
  }

  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  if (digits.length === 10) {
    digits = `91${digits}`;
  }

  if (!/^\d{11,15}$/.test(digits)) {
    return "";
  }

  return digits;
}

function normalizePageUrl(value) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  return text.slice(0, 1024);
}

function normalizeRfid(value) {
  const text = normalizeText(value).toUpperCase();
  if (!text) {
    return "";
  }
  if (!/^LAPX-[A-Z0-9]{6,32}$/.test(text)) {
    return "";
  }
  return text;
}

function normalizeSource(value) {
  const text = normalizeText(value).toLowerCase();
  if (!text) {
    return "contact-page";
  }
  if (!/^[a-z0-9_-]{3,60}$/.test(text)) {
    return "contact-page";
  }
  return text;
}

function normalizeToken(value) {
  const text = normalizeText(value).toLowerCase();
  if (!text) {
    return "";
  }
  if (!/^[a-z0-9_-]{2,40}$/.test(text)) {
    return "";
  }
  return text;
}

function normalizeSlug(value) {
  const text = normalizeText(value).toLowerCase();
  if (!text) {
    return "";
  }
  return text
    .replace(/[^a-z0-9-_/]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-/]+|[-/]+$/g, "")
    .slice(0, 180);
}

function humanizeToken(value) {
  return normalizeText(value)
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeTimestamp(value) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  return parsed.toISOString();
}

function buildRolling24HourRange(value) {
  const parsed = new Date(normalizeTimestamp(value) || Date.now());
  const safeMs = parsed.getTime();
  const referenceMs = Number.isFinite(safeMs) ? safeMs : Date.now();
  const start = new Date(referenceMs - 24 * 60 * 60 * 1000);
  const end = new Date(referenceMs);
  return { start, end };
}

function normalizeCustomFields(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => ({
      key: normalizeText(item?.key).slice(0, 60),
      label: normalizeText(item?.label).slice(0, 120),
      value: normalizeText(item?.value).slice(0, 500),
    }))
    .filter((item) => item.key && item.value)
    .slice(0, 20);
}

function normalizeTrackingPayload(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return value;
}

function toObjectId(value) {
  const text = normalizeText(value);
  if (!text || !mongoose.Types.ObjectId.isValid(text)) {
    return null;
  }
  return new mongoose.Types.ObjectId(text);
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isValidPhone(value) {
  return Boolean(normalizePhone(value));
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

export async function POST(request) {
  try {
    const body = await request.json();

    const name = normalizeText(body?.name);
    const email = normalizeEmail(body?.email);
    const normalizedPhone = normalizePhone(body?.phone);
    const subject = normalizeText(body?.subject);
    const rawMessage = normalizeText(body?.message);
    const pageUrl = normalizePageUrl(body?.page_url || body?.pageUrl);
    const source = normalizeSource(body?.source);
    const formKey = normalizeFormConfigurationKey(body?.formKey);
    const lookingFor = normalizeToken(body?.looking_for || body?.lookingFor || "");
    const leadType = normalizeToken(body?.leadType || body?.lead_type || "");
    const productTitle = normalizeText(body?.product_title || body?.productTitle).slice(0, 240);
    const productSlug = normalizeSlug(body?.product_slug || body?.productSlug);
    const customFields = normalizeCustomFields(body?.custom_fields || body?.customFields);
    const rfid = normalizeRfid(body?.rfid);
    const clientTimestamp = normalizeTimestamp(body?.timestamp) || new Date().toISOString();
    const trackingPayload = normalizeTrackingPayload(body?.tracking);
    const recaptchaToken = normalizeText(body?.recaptchaToken || body?.captchaToken);
    const message = rawMessage || "Lead captured from website form.";

    const ip = getRequestIp(request);
    const limiter = consumeRateLimit({
      key: `contact-submit:${ip}:${rfid || email || normalizedPhone || "unknown"}`,
      limit: 20,
      windowMs: 60_000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests. Please try again shortly." },
        {
          status: 429,
          headers: { "Retry-After": String(limiter.retryAfterSeconds) },
        },
      );
    }

    const captchaError = await verifyRecaptchaToken({
      request,
      token: recaptchaToken,
      action: "contact_submit",
    });
    if (captchaError) {
      return captchaError;
    }

    if (!name) {
      return NextResponse.json({ success: false, message: "Name is required." }, { status: 400 });
    }
    if (email && !isValidEmail(email)) {
      return NextResponse.json(
        { success: false, message: "Please enter a valid email address." },
        { status: 400 },
      );
    }
    if (!normalizedPhone || !isValidPhone(normalizedPhone)) {
      return NextResponse.json(
        { success: false, message: "Valid phone number is required." },
        { status: 400 },
      );
    }
    await connectToDatabase();

    let targetFormConfiguration = null;
    if (formKey) {
      try {
        const formDoc = await FormConfiguration.findOne({ key: formKey }).lean();
        targetFormConfiguration = normalizeFormConfigurationDoc(
          formDoc || cloneDefaultFormConfiguration(formKey),
        );
      } catch {
        targetFormConfiguration = normalizeFormConfigurationDoc(
          cloneDefaultFormConfiguration(formKey),
        );
      }
    }

    const trackingContext = normalizeCrmTrackingContext(
      {
        ...(trackingPayload || {}),
        rfid,
        pageUrl,
        timestamp: clientTimestamp,
        location: body?.location || trackingPayload?.location || {},
      },
      request,
    );

    const normalizedTrackingRfid = normalizeRfid(trackingContext.rfid || rfid);
    if (normalizedTrackingRfid) {
      const rollingRange = buildRolling24HourRange(clientTimestamp);
      const [existingLead, existingCrmLead] = await Promise.all([
        ContactLead.findOne({
          rfid: normalizedTrackingRfid,
          createdAt: { $gte: rollingRange.start, $lte: rollingRange.end },
        })
          .sort({ createdAt: -1 })
          .select("_id")
          .lean(),
        CrmLead.findOne({
          rfid: normalizedTrackingRfid,
          source: { $in: ["form", "order"] },
          createdAt: { $gte: rollingRange.start, $lte: rollingRange.end },
        })
          .sort({ createdAt: -1 })
          .select("_id source")
          .lean(),
      ]);

      if (existingLead?._id || existingCrmLead?._id) {
        return NextResponse.json({
          success: true,
          duplicateSkipped: true,
          message:
            normalizeText(targetFormConfiguration?.successMessage) ||
            "Thank you. We have already received your message in the last 24 hours.",
        });
      }
    }

    let assignment = {
      leadAssignmentId: "",
      assignedUserId: "",
      assignedUserName: "",
      assignedUserEmail: "",
      assignedUserPhone: "",
      fallback: true,
    };

    try {
      assignment = await assignNextFormLead({
        rfid: trackingContext.rfid || rfid,
        pageUrl: trackingContext.pageUrl || pageUrl,
        timestamp: clientTimestamp,
        source,
        location: trackingContext.location,
        metadata: {
          leadType,
          lookingFor,
          productTitle,
          productSlug,
          contactEmail: email,
          contactPhone: normalizedPhone,
          customFields,
        },
      });
    } catch {
      // Do not block lead capture if assignment fails.
    }

    const createdLead = await ContactLead.create({
      name,
      email,
      phone: normalizedPhone,
      subject,
      message,
      source,
      assignedUserId: toObjectId(assignment?.assignedUserId),
      assignedUserName: normalizeText(assignment?.assignedUserName),
      assignedUserEmail: normalizeEmail(assignment?.assignedUserEmail),
      assignedUserPhone: normalizeText(assignment?.assignedUserPhone),
      distributionFallback: Boolean(assignment?.fallback),
      rfid: trackingContext.rfid || rfid,
      pageUrl: trackingContext.pageUrl || pageUrl,
      assignedAtClientTimestamp: new Date(clientTimestamp),
      metadata: {
        leadType,
        lookingFor,
        productTitle,
        productSlug,
        ip,
        customFields,
        attribution: trackingContext.attribution,
        visitorLocation: trackingContext.location,
        visitorSessionId: trackingContext.sessionId,
      },
    });

    try {
      await recordVisitorEvent({
        request,
        eventType: "form_submit",
        payload: {
          ...(trackingPayload || {}),
          rfid: trackingContext.rfid || rfid,
          pageUrl: trackingContext.pageUrl || pageUrl,
          sessionId: trackingContext.sessionId,
          timestamp: clientTimestamp,
          location: trackingContext.location,
          tracking: trackingContext.attribution,
          metadata: {
            source,
            formSource: source,
            leadType,
            lookingFor,
            productTitle,
            productSlug,
          },
        },
      });
    } catch {
      // Do not block lead submission on tracking failure.
    }

    try {
      await createCrmLeadEntry({
        source: "form",
        // Read from the request cookie, not from the posted body: the body is
        // attacker-controlled and consent is the one field where being talked
        // into a "yes" would matter.
        consent: readConsentFromRequest(request),
        sourceRefId: createdLead?._id?.toString?.() || "",
        leadAssignmentId: assignment?.leadAssignmentId || "",
        rfid: trackingContext.rfid || rfid,
        gclid: trackingContext.attribution?.gclid || "",
        sessionId: trackingContext.sessionId,
        name,
        mobile: normalizedPhone,
        email,
        pageUrl: trackingContext.pageUrl || pageUrl,
        location: trackingContext.location,
        attribution: trackingContext.attribution,
        assignedUserId: assignment?.assignedUserId || "",
        assignedUserName: assignment?.assignedUserName || "",
        assignedUserPhone: assignment?.assignedUserPhone || "",
        requirement: humanizeToken(leadType || lookingFor),
        metadata: {
          source,
          leadType,
          lookingFor,
          productTitle,
          productSlug,
          customFields,
          contactLeadId: createdLead?._id?.toString?.() || "",
        },
      });
    } catch {
      // Do not block lead submission on CRM failure.
    }

    try {
      if (targetFormConfiguration) {
        await sendPopupLeadNotificationEmails({
          formConfig: targetFormConfiguration,
          name,
          phone: normalizedPhone,
          email,
          subject,
          message,
          lookingFor,
          customFields,
          rfid: trackingContext.rfid || rfid,
          pageUrl: trackingContext.pageUrl || pageUrl,
          submittedAt: clientTimestamp,
          assignment,
        });
      }
    } catch {
      // Do not block lead submission on email notification failure.
    }

    return NextResponse.json({
      success: true,
      message:
        normalizeText(targetFormConfiguration?.successMessage) ||
        "Thank you. We have received your message.",
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return handleDatabaseError(error, "Failed to submit contact form.");
  }
}
