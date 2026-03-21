import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canConfigureSupportDesk } from "@/config/user-access";
import {
  DEFAULT_SUPPORT_SETTINGS,
  getSupportSettingsFromDoc,
  normalizeText,
  parsePositiveInt,
} from "@/utils/supportTicket";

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

function normalizeBool(value, fallback = false) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") {
      return true;
    }
    if (normalized === "false") {
      return false;
    }
  }
  return fallback;
}

function slugify(value = "") {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeTicketPrefix(value) {
  const cleaned = normalizeText(value)
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");
  if (!cleaned) {
    return DEFAULT_SUPPORT_SETTINGS.ticketPrefix;
  }
  return cleaned.endsWith("-") ? cleaned : `${cleaned}-`;
}

function normalizeExtensions(value) {
  const list = Array.isArray(value)
    ? value
    : String(value || "")
        .split(/[,\n]+/g)
        .map((item) => item.trim())
        .filter(Boolean);

  const normalized = [];
  for (const item of list) {
    let ext = normalizeText(item).toLowerCase();
    if (!ext) {
      continue;
    }
    if (!ext.startsWith(".")) {
      ext = `.${ext}`;
    }
    if (!/^\.[a-z0-9]+$/.test(ext)) {
      continue;
    }
    if (!normalized.includes(ext)) {
      normalized.push(ext);
    }
  }

  if (!normalized.length) {
    return [...DEFAULT_SUPPORT_SETTINGS.acceptedAttachmentExtensions];
  }

  return normalized;
}

function normalizeIssueCategories(value) {
  const raw = Array.isArray(value) ? value : [];
  const output = [];

  for (const item of raw) {
    const label = normalizeText(item?.label || item?.name);
    const slug = slugify(item?.value || item?.slug || label);
    if (!label || !slug) {
      continue;
    }
    if (output.some((entry) => entry.value === slug)) {
      continue;
    }
    output.push({ label, value: slug });
  }

  if (!output.length) {
    return [...DEFAULT_SUPPORT_SETTINGS.issueCategories];
  }
  return output;
}

function toAdminSettings(doc) {
  const settings = getSupportSettingsFromDoc(doc);
  const supportLastTicketNumber =
    Number.isFinite(Number(doc?.supportLastTicketNumber)) && Number(doc?.supportLastTicketNumber) > 0
      ? Number(doc.supportLastTicketNumber)
      : 2441;

  return {
    ...settings,
    supportLastTicketNumber,
  };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canConfigureSupportDesk(auth?.admin?.role || auth?.admin?.roleId)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to configure support settings." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();
    const doc = await Settings.findOne({})
      .select(
        "supportEnabled supportTicketPrefix supportIssueCategories supportMaxAttachmentsPerTicket supportMaxAttachmentSizeMb supportAcceptedAttachmentExtensions supportAutoAssignEnabled supportCustomerCanReopen supportLastTicketNumber",
      )
      .sort({ updatedAt: -1 })
      .lean();

    return NextResponse.json({
      success: true,
      settings: toAdminSettings(doc),
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to load support settings.");
  }
}

export async function PUT(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canConfigureSupportDesk(auth?.admin?.role || auth?.admin?.roleId)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to configure support settings." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json();
    const payload = {
      supportEnabled: normalizeBool(body?.enabled, true),
      supportTicketPrefix: normalizeTicketPrefix(body?.ticketPrefix),
      supportIssueCategories: normalizeIssueCategories(body?.issueCategories),
      supportMaxAttachmentsPerTicket: Math.min(
        10,
        Math.max(1, parsePositiveInt(body?.maxAttachmentsPerTicket, DEFAULT_SUPPORT_SETTINGS.maxAttachmentsPerTicket)),
      ),
      supportMaxAttachmentSizeMb: Math.min(
        20,
        Math.max(1, parsePositiveInt(body?.maxAttachmentSizeMb, DEFAULT_SUPPORT_SETTINGS.maxAttachmentSizeMb)),
      ),
      supportAcceptedAttachmentExtensions: normalizeExtensions(body?.acceptedAttachmentExtensions),
      supportAutoAssignEnabled: normalizeBool(body?.autoAssignEnabled, false),
      supportCustomerCanReopen: normalizeBool(body?.customerCanReopen, true),
    };

    await connectToDatabase();
    const doc = await Settings.findOneAndUpdate(
      {},
      { $set: payload },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    ).lean();

    return NextResponse.json({
      success: true,
      message: "Support settings updated successfully.",
      settings: toAdminSettings(doc),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to update support settings.");
  }
}
