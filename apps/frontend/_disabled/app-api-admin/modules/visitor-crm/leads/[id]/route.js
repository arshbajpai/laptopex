import { NextResponse } from "next/server";
import mongoose from "mongoose";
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

function normalizeOrderValue(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
}

function toObjectId(value) {
  const text = normalizeText(value);
  if (!text || !mongoose.Types.ObjectId.isValid(text)) {
    return null;
  }
  return new mongoose.Types.ObjectId(text);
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

function resolveLeadId(params) {
  const id = normalizeText(params?.id);
  return mongoose.Types.ObjectId.isValid(id) ? id : "";
}

export async function PATCH(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }
  if (!canAccessVisitorCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to update CRM leads." },
      { status: 403 },
    );
  }

  try {
    const leadId = resolveLeadId(params);
    if (!leadId) {
      return NextResponse.json({ success: false, message: "Invalid lead id." }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const leadStatus = normalizeLeadStatus(body?.leadStatus);
    const notes = normalizeText(body?.notes).slice(0, 5000);
    const orderNumber = normalizeText(body?.orderNumber);
    const orderValue = normalizeOrderValue(body?.orderValue);
    const orderId = toObjectId(body?.orderId);

    if (!leadStatus) {
      return NextResponse.json(
        { success: false, message: "Invalid lead status." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const now = new Date();
    const conversionPayload =
      leadStatus === "converted"
        ? {
            isConverted: true,
            conversionType: orderNumber || orderId ? "order" : "manual",
            orderId,
            orderNumber,
            orderValue,
            convertedAt: now,
          }
        : {
            isConverted: false,
            conversionType: "",
            orderId: null,
            orderNumber: "",
            orderValue: 0,
            convertedAt: null,
          };

    const updated = await CrmLead.findByIdAndUpdate(
      leadId,
      {
        $set: {
          leadStatus,
          notes,
          conversion: conversionPayload,
          lastStatusUpdatedAt: now,
          lastStatusUpdatedBy: toObjectId(auth?.admin?.id),
        },
      },
      { returnDocument: "after" },
    ).lean();

    if (!updated) {
      return NextResponse.json({ success: false, message: "Lead not found." }, { status: 404 });
    }

    return NextResponse.json(
      {
        success: true,
        message: "Lead updated successfully.",
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to update lead.");
  }
}
